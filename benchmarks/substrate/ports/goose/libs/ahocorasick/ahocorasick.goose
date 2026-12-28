// Aho-Corasick string matching over bytes, ported to Goose's data-stack
// model: no heap, no maps, everything is flat arrays of i64.
//
// The machine itself is ONE grow-only i64 array (a struct may hold at most
// one resizable field, so the parts are packed into a blob with a header):
//
//   m[0]  magic tag                       m[4]  flags (bit 0: ASCII fold)
//   m[1]  nstates                         m[5]  offset of go table
//   m[2]  npatterns                       m[6]  offset of link table
//   m[3]  longest pattern length          m[7]  offset of out-offsets
//                                         m[8]  offset of out-counts
//   m[9]  offset of output pattern ids    m[10] offset of pattern ids
//   m[11] offset of pattern lengths
//
// Regions, in order after the 16-word header:
//   go[n*256]    dense transition table; every cell resolved, no -1 left
//   link[n]      failure link of each state
//   outoff[n]    start of state s's output list inside the outpats region
//   outcnt[n]    its length
//   outpats[*]   output lists: pattern indices, own outputs (insert order)
//                then the failure chain's, per state
//   pid[npat]    pattern index -> caller's pattern id
//   plen[npat]   pattern index -> pattern byte length
//
// The builder is TWO flat arrays (one blob can't grow two tails): the rows
// blob b, header then nstates rows of 256 raw transitions (-1 for absent),
// and an insertion log lg of (state, id) pairs, one pair per ac_insert.
// The log gives duplicate patterns a list per state for free and makes
// pattern index == insertion order, which is also the leftmost tie-break.
//
// Usage: b, lg = ac_new(flags); ac_insert(b, lg, bytes, id); ... ;
//        m = ac_finish(b, lg);
// then ac_scan(m, text, hits) or ac_scan_leftmost(m, text, hits).
// ac_validate(m) checks a blob before use; the scanners call it and
// return -1 on a malformed machine.
//
// `goose automata.goose` runs the self-test.

namespace ahocorasick;

import std;
import os;

struct Hit { pos: i64, pat: i64 }   // pos: start offset of the match

let MHDR: i64 = 16;                 // machine header size, in i64s
let BHDR: i64 = 8;                  // builder header size, in i64s
let STRIDE: i64 = 256;              // transitions per state row
let AC_MAGIC: i64 = 1162101057;     // arbitrary tag, endianness-safe value

// ASCII case fold for the case_insensitive flag.
fn fold(c: u8, ci: bool) -> u8 {
    if ci && c >= 'A' && c <= 'Z' { return c + 32; }
    return c;
}

// ----------------------------------------------------------------- builder --

// A fresh builder: the rows blob holding just the root state, and an empty
// insertion log. flags bit 0 folds A-Z to a-z on insert and on scan.
fn ac_new(flags: i64) -> i64[>..], i64[>..] {
    var b: i64[>..] = [];
    for i in BHDR { b.push(0); }
    for i in STRIDE { b.push(-1); }
    b[0] = 1;                       // state 0 is the root
    b[3] = flags;
    var lg: i64[>..] = [];
    return b, lg;
}

// Insert pat as a pattern that reports id. Empty patterns are ignored.
// Duplicates (including ASCII-fold collisions under flag 1) are all kept:
// each insert appends (state, id) to the log, so a state ending several
// patterns reports them all, in insertion order.
fn ac_insert(b: i64[>..]&, lg: i64[>..]&, pat: const u8[:], id: i64) {
    // Zero-width pattern: sentinel state -1 marks it in the log; it is
    // registered in pid/plen but joins no state's output list -- the scans
    // report it at every position, matching crate semantics.
    if pat.len == 0 { lg.push(-1); lg.push(id); return; }
    let ci = (b[3] & 1) == 1;
    var s = 0;
    for c in pat {
        let e = BHDR + s * STRIDE + fold(c, ci);
        var v = b[e];
        if v < 0 {
            v = b[0];
            b[e] = v;
            b[0] = v + 1;
            for i in STRIDE { b.push(-1); }
        }
        s = v;
    }
    lg.push(s);
    lg.push(id);
    if pat.len > b[2] { b[2] = pat.len; }
}

// Freeze the builder into a machine. The log becomes the pattern table
// (index p = insertion order, pid[p] = caller id, plen[p] = terminal
// state's depth) and per-state own-output lists in insert order; BFS then
// computes failure links, resolves every missing transition to its
// failure destination (scanning is one table read per byte, no
// fall-through loop) and merges each state's outputs with its link's,
// own outputs first.
fn ac_finish(b: const i64[:], lg: const i64[:]) -> i64[>..] {
    let n = b[0];
    let go = MHDR;
    let lnk = go + n * 256;
    let oof = lnk + n;
    let ocnt = oof + n;
    let opat0 = ocnt + n;           // outpats region starts here
    var m: i64[>..] = [];
    m.resize(opat0, 0);
    m[0] = AC_MAGIC;
    m[1] = n;
    m[3] = b[2];
    m[4] = b[3];

    // Per-state own outputs: count, prefix-sum, then fill from the log so
    // each state's list is in insertion order (and p IS insertion order).
    let npat = lg.len / 2;
    var ownoff: i64[>..] = [];
    ownoff.resize(n + 1, 0);
    for p in npat { if lg[2 * p] >= 0 { ownoff[lg[2 * p] + 1]++; } }
    for s in n { ownoff[s + 1] += ownoff[s]; }
    var ownpats: i64[>..] = [];
    var nreal = 0;
    for p in npat { if lg[2 * p] >= 0 { nreal += 1; } }
    ownpats.resize(nreal, 0);
    var fill: i64[>..] = [];
    fill.resize(n, 0);
    for p in npat {
        let s = lg[2 * p];
        if s >= 0 { ownpats[ownoff[s] + fill[s]] = p; fill[s]++; }
    }

    var q: i64[>..] = [];           // BFS queue, consumed through `head`
    var head = 0;
    var depth: i64[>..] = [];
    depth.resize(n, 0);

    // Depth-1 states: link to root, root's missing transitions fall back to it.
    m[lnk] = 0;
    for c in 256 {
        let v = b[BHDR + c];
        if v >= 0 {
            m[go + c] = v * 256;
            m[lnk + v] = 0;
            depth[v] = 1;
            q.push(v);
        }
        // else stays 0: root loops on itself for bytes that start no pattern
    }

    while head < q.len {
        let s = q[head];
        head++;
        let ls = m[lnk + s];        // already fully resolved: BFS is by depth
        m[oof + s] = m.len - opat0;
        var cnt = 0;
        for j in ownoff[s]..ownoff[s + 1] {
            m.push(ownpats[j]);
            cnt++;
        }
        for j in m[oof + ls]..m[oof + ls] + m[ocnt + ls] {
            m.push(m[opat0 + j]);
            cnt++;
        }
        m[ocnt + s] = cnt;
        for c in 256 {
            let v = b[BHDR + s * STRIDE + c];
            if v >= 0 {
                m[go + s * 256 + c] = v * 256;
                m[lnk + v] = m[go + ls * 256 + c] / 256;
                depth[v] = depth[s] + 1;
                q.push(v);
            } else {
                m[go + s * 256 + c] = m[go + ls * 256 + c];
            }
        }
    }
    // Byte-class packing (the crate's dense-DFA shape): bytes whose
    // transition column is identical share a class, so the packed
    // table is n*nclass (~n*30 typical) instead of n*256 -- same
    // semantics, far better cache residency per transition read.
    let clso = m.len;
    m.resize(clso + 256, 0);
    var clsrep: i64[>..] = [];
    var ncls = 0;
    for c in 256 {
        var hit = -1;
        for j in ncls {
            let r = clsrep[j];
            var same = true;
            for s in n {
                if m[go + s * 256 + c] != m[go + s * 256 + r] { same = false; break; }
            }
            if same { hit = j; break; }
        }
        if hit < 0 { hit = ncls; clsrep.push(c); ncls += 1; }
        m[clso + c] = hit;
    }
    let t2o = m.len;
    m.resize(t2o + n * ncls, 0);
    for s in n {
        for c in 256 {
            m[t2o + s * ncls + m[clso + c]] = m[go + s * 256 + c] / 256 * ncls;
        }
    }
    m[12] = clso; m[13] = ncls; m[14] = t2o;

    m[2] = npat;
    let pido = m.len;
    for p in npat { m.push(lg[2 * p + 1]); }
    let pleno = m.len;
    for p in npat { if lg[2 * p] < 0 { m.push(0); } else { m.push(depth[lg[2 * p]]); } }
    m[5] = go; m[6] = lnk; m[7] = oof; m[8] = ocnt;
    m[9] = opat0; m[10] = pido; m[11] = pleno;
    return m;
}

// -------------------------------------------------------------- validation --

// Whether m is a well-formed machine: magic, header and every region offset
// and every index inside it in range. ac_scan, ac_scan_leftmost, ac_states
// and ac_patterns call this and fail with -1 on a malformed blob rather
// than indexing arbitrary offsets.
fn ac_validate(m: const i64[:]) -> bool {
    if m.len < MHDR { return false; }
    if m[0] != AC_MAGIC { return false; }
    let n = m[1];
    // Bound n against the blob before any offset arithmetic: the layout
    // needs 256 cells plus three i64s per state after the header, so
    // 259n + MHDR <= m.len must hold -- this keeps n * 256 and every
    // region offset from ever wrapping.
    if n < 1 || n > (m.len - MHDR) / 259 { return false; }
    let npat = m[2];
    if npat < 0 || npat > m.len || m[3] < 0 || m[3] > m.len { return false; }
    let go = m[5]; let lnk = m[6]; let oof = m[7]; let ocnt = m[8];
    let op0 = m[9]; let pio = m[10]; let plo = m[11];
    // Fixed layout: the regions sit exactly where ac_finish put them, so
    // each offset is compared to a computed constant -- the blob's own
    // numbers never feed an addition that could wrap.
    if go != MHDR || lnk != MHDR + n * 256 || oof != MHDR + 257 * n ||
       ocnt != MHDR + 258 * n || op0 != MHDR + 259 * n { return false; }
    if pio < op0 || plo < pio || plo > m.len { return false; }
    // pio and plo are now both in [0, m.len]; the subtractions below fit.
    if plo - pio != npat || m.len - plo != npat { return false; }
    let nout = pio - op0;
    for i in n * 256 {
        let v = m[go + i];
        if v < 0 || v >= n * 256 || v % 256 != 0 { return false; }
    }
    for s in n {
        let v = m[lnk + s];
        if v < 0 || v >= n { return false; }
        let a = m[oof + s];
        let c = m[ocnt + s];
        // subtraction form: c <= nout - a holds exactly when 0 <= a and
        // a + c <= nout would, with no sum that could wrap.
        if a < 0 || a > nout || c < 0 || c > nout - a { return false; }
        for j in 0..c {
            let p = m[op0 + a + j];
            if p < 0 || p >= npat { return false; }
        }
    }
    return true;
}

// ------------------------------------------------------------------- scan --

// Every match in text appended to hits as {pos: start offset, pat: caller id}.
// Returns how many hits were appended, or -1 if m is malformed.
fn ac_scan(m: const i64[:], text: const u8[:], hits: Hit[>..]&) -> i64 {
    guard ac_validate(m) else { return -1; }
    let n0 = hits.len;
    let ci = (m[4] & 1) == 1;
    let go = m[5]; let oof = m[7]; let ocnt = m[8];
    let op0 = m[9]; let pio = m[10]; let plo = m[11];
    var foldt: i64[>..] = [];
    foldt.resize(256, 0);
    for fc in 256 { foldt[fc] = fold(fc as u8, ci); }
    var zp: i64[>..] = [];
    ac_zero_pats(m, zp);
    var s = 0;
    for z in zp { hits.push(Hit { pos: 0, pat: ac_zid(m, z) }); }
    for c, i in text {
        s = m[go + s + foldt[c]];
        let en = i + 1;
        let a = m[oof + s / 256];
        for j in 0..m[ocnt + s / 256] {
            let p = m[op0 + a + j];
            hits.push(Hit { pos: en - m[plo + p], pat: m[pio + p] });
        }
        for z in zp { hits.push(Hit { pos: en, pat: ac_zid(m, z) }); }
    }
    return hits.len - n0;
}

// Standard semantics: the match that ends earliest wins; after it commits,
// scanning resumes past its end. At a shared end position, zero-width
// matches yield first, then the state's output list (own match first,
// i.e. the longest/leftmost-start of that end) -- the order the crate's
// iterator yields and standard040 in the corpus pins.
fn ac_scan_standard(m: const i64[:], text: const u8[:], hits: Hit[>..]&) -> i64 {
    guard ac_validate(m) else { return -1; }
    let n0 = hits.len;
    let ci = (m[4] & 1) == 1;
    let go = m[5]; let oof = m[7]; let ocnt = m[8];
    let op0 = m[9]; let pio = m[10]; let plo = m[11];
    var foldt: i64[>..] = [];
    foldt.resize(256, 0);
    for fc in 256 { foldt[fc] = fold(fc as u8, ci); }
    var zp: i64[>..] = [];
    ac_zero_pats(m, zp);
    var floor = 0;
    var s = 0;
    var committed = false;
    for z in zp { hits.push(Hit { pos: 0, pat: ac_zid(m, z) }); committed = true; break; }
    for c, i in text {
        s = m[go + s + foldt[c]];
        let en = i + 1;
        committed = false;
        for z in zp {
            if en < floor { break; }
            hits.push(Hit { pos: en, pat: ac_zid(m, z) });
            committed = true;
            break;
        }
        if committed { floor = en; continue; }
        let a = m[oof + s / 256];
        for j in 0..m[ocnt + s / 256] {
            let p = m[op0 + a + j];
            let st = en - m[plo + p];
            if st < floor { continue; }
            hits.push(Hit { pos: st, pat: m[pio + p] });
            floor = en;
            break;
        }
    }
    return hits.len - n0;
}

// Leftmost-longest matching, the MatchKind terraphim_automata selects:
// the earliest-starting match wins, equal spans take the earliest inserted
// pattern, equal starts take the longest, and nothing starting inside a
// committed match is live.
//
// Streaming, no hit buffering: a chain of candidates is kept sorted by
// start and non-overlapping -- chain[k] is the earliest-starting,
// then-longest match seen so far that starts at or after chain[k-1].end
// (chain[qh] uses the emitted frontier `floor` instead). A new hit goes to
// the first entry whose start it beats or equals: it strictly covers that
// entry (its end is no smaller -- hits arrive in end order) plus every
// later entry it covers, and takes the slot. A hit starting inside an
// entry dies; a hit starting past every entry appends.
//
// The front commits once it can no longer be displaced: hits still to come
// end at position i + 2 or later, so their starts are at or after
// i + 2 - (longest pattern); once that passes the front's start the front
// is final and scanning resumes past its end.
fn ac_scan_leftmost(m: const i64[:], text: const u8[:], hits: Hit[>..]&) -> i64 {
    return ac_scan_leftmost_kind(m, text, hits, 0);
}

// Leftmost-first: at an equal start the earliest-INSERTED pattern wins
// (MatchKind::LeftmostFirst) rather than the longest.
fn ac_scan_leftmost_first(m: const i64[:], text: const u8[:], hits: Hit[>..]&) -> i64 {
    return ac_scan_leftmost_kind(m, text, hits, 1);
}

fn ac_scan_leftmost_kind(m: const i64[:], text: const u8[:], hits: Hit[>..]&, first: i64) -> i64 {
    guard ac_validate(m) else { return -1; }
    let n0 = hits.len;
    let ci = (m[4] & 1) == 1;
    let go = m[5]; let oof = m[7]; let ocnt = m[8];
    let op0 = m[9]; let pio = m[10]; let plo = m[11];
    let maxl = m[3];
    var foldt: i64[>..] = [];
    foldt.resize(256, 0);
    for fc in 256 { foldt[fc] = fold(fc as u8, ci); }
    var zp: i64[>..] = [];
    ac_zero_pats(m, zp);
    var s = 0;
    var floor = 0;
    var last_zw = false;            // last committed hit was zero-width
    var qst: i64[>..] = [];         // the candidate chain, four columns
    var qen: i64[>..] = [];
    var qpat: i64[>..] = [];
    var qpi: i64[>..] = [];          // insertion index, the leftmost-first key
    var qh = 0;                     // head: the first uncommitted entry
    for z in zp {                   // position-0 zero-width candidate:
        qst.push(0); qen.push(0); qpat.push(ac_zid(m, z)); qpi.push(z);
        break;                      // earliest p wins any same-span race
    }
    for c, i in text {
        s = m[go + s + foldt[c]];
        let a = m[oof + s / 256];
        var jtot = m[ocnt + s / 256] + zp.len;
        for j in 0..jtot {
            var p = -1;
            var en = i + 1;
            var st = en;
            var zw = false;
            if j < zp.len { p = zp[j]; zw = true; }
            else {
                p = m[op0 + a + j - zp.len];
                st = en - m[plo + p];
            }
            var id = ac_zid(m, p);
            // Boundary rule, verified against leftmost010/leftfirst010:
            // after a real commit, a zero-width needs st > floor while a
            // real one needs st >= floor; after a zero-width commit the
            // next match must start strictly past it.
            if st < floor || (st == floor && (zw || last_zw)) { continue; }
            var k = qh;
            loop {
                if k >= qst.len {
                    qst.push(st); qen.push(en); qpat.push(id); qpi.push(p);
                    break;
                }
                let better = (first == 0 && en > qen[k]) || (first == 1 && p < qpi[k]);
                if st < qst[k] && en <= qst[k] {
                    // h ends at or before the entry's start: it does not
                    // cover it -- swap so the chain stays sorted and the
                    // displaced entry re-enters at a later slot. Zero-width
                    // entries sitting on h's end survive this way; whether
                    // they live is decided by the commit boundary rule.
                    var t0 = qst[k]; qst[k] = st; st = t0;
                    t0 = qen[k]; qen[k] = en; en = t0;
                    t0 = qpat[k]; qpat[k] = id; id = t0;
                    t0 = qpi[k]; qpi[k] = p; p = t0;
                    k++;
                    continue;
                }
                if st < qst[k] || (st == qst[k] && better) {
                    // h covers the entry at k and everything starting
                    // inside its span; keep the rest, compacted down.
                    qst[k] = st; qen[k] = en; qpat[k] = id; qpi[k] = p;
                    var t = k + 1;
                    while t < qst.len && qst[t] < en { t++; }
                    var w = k + 1;
                    while t < qst.len {
                        qst[w] = qst[t]; qen[w] = qen[t]; qpat[w] = qpat[t]; qpi[w] = qpi[t];
                        w++;
                        t++;
                    }
                    while qst.len > w { qst.pop(); qen.pop(); qpat.pop(); qpi.pop(); }
                    break;
                }
                if st < qen[k] { break; }   // inside the entry: drop h
                if st == qst[k] && en == qen[k] { break; }  // same span, earlier p won
                k++;
            }
        }
        while qh < qst.len && i + 2 - maxl > qst[qh] {
            hits.push(Hit { pos: qst[qh], pat: qpat[qh] });
            floor = qen[qh];
            last_zw = qen[qh] == qst[qh];
            qh++;
            while qh < qst.len && qst[qh] <= floor {
                let zent = qen[qh] == qst[qh];
                if qst[qh] < floor || zent || last_zw { qh++; } else { break; }
            }
        }
        // Committed entries are dead weight: once enough have piled up,
        // slide the live tail down so the chain holds pending candidates
        // only, O(pending) rather than O(matches seen).
        if qh >= 64 {
            var w = 0;
            for t in qh..qst.len {
                qst[w] = qst[t]; qen[w] = qen[t]; qpat[w] = qpat[t]; qpi[w] = qpi[t];
                w++;
            }
            while qst.len > w { qst.pop(); qen.pop(); qpat.pop(); qpi.pop(); }
            qh = 0;
        }
    }
    while qh < qst.len {
        hits.push(Hit { pos: qst[qh], pat: qpat[qh] });
        qh++;
    }
    return hits.len - n0;
}


// Byte length of pattern i (insertion index) -- end = pos + ac_pat_len.
fn ac_pat_len(m: const i64[:], i: i64) -> i64 {
    if i < 0 || i >= m[2] { return 0; }
    return m[m[11] + i];
}

// Caller id for pattern index p; index 0 stands in for the empty machine.
fn ac_zid(m: const i64[:], p: i64) -> i64 {
    if m[2] == 0 { return 0; }
    return m[m[10] + p];
}

// Indices of zero-width patterns (plen == 0), in insertion order. An
// automaton with no patterns at all reports nothing -- basic000.
fn ac_zero_pats(m: const i64[:], out: i64[>..]&) {
    let npat = m[2];
    if npat == 0 { return; }
    let plo = m[11];
    for p in npat { if m[plo + p] == 0 { out.push(p); } }
}

fn ac_states(m: const i64[:]) -> i64 {
    guard ac_validate(m) else { return -1; }
    return m[1];
}
fn ac_patterns(m: const i64[:]) -> i64 {
    guard ac_validate(m) else { return -1; }
    return m[2];
}

// --------------------------------------------------------------- self-test --

