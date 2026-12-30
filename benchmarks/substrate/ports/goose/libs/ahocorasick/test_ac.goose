// test_ac.goose — replays testdata/ac_cases.tsv (the aho-corasick crate's
// own SearchTest tables, emitted by reference/ with 0 mismatches) plus the
// package's structural self-test. Anchored cases are tagged and skipped:
// the port implements unanchored semantics only, as terraphim uses.
// Run from benchmarks/substrate: goose ports/goose/libs/ahocorasick/test_ac.goose

import std;
import os;
import ahocorasick;
import acnative;

fn hex_nib(c: u8) -> u8 {
    if c >= '0' && c <= '9' { return c - '0'; }
    if c >= 'a' && c <= 'f' { return c - 'a' + 10; }
    if c >= 'A' && c <= 'F' { return c - 'A' + 10; }
    return 0;
}
fn unhex(s: const u8[:], out: u8[>..]&) {
    var i = 0;
    while i + 1 < s.len { out.push(hex_nib(s[i]) * 16 + hex_nib(s[i + 1])); i += 2; }
}
fn fields(line: const u8[:], fs: const u8[:][>..]&) {
    var st = 0;
    for i in 0..line.len {
        if line[i] == '\t' { fs.push(line[st..i]); st = i + 1; }
    }
    fs.push(line[st..line.len]);
}
fn atoi(s: const u8[:]) -> i64 {
    var v: i64 = 0;
    for c in s { v = v * 10 + ((c - '0') as i64); }
    return v;
}

var n_pass = 0;
var n_fail = 0;
fn ok(name: const u8[:], cond: bool) {
    if cond { n_pass += 1; } else { n_fail += 1; print("FAIL ", name, "\n"); }
}

fn scan_kind(m: const i64[:], kind: const u8[:], text: const u8[:], hits: ahocorasick::Hit[>..]&) -> i64 {
    if kind == "overlap" || kind == "ci" || kind == "ci_ov" {
        let r = ahocorasick::ac_scan(m, text, hits);
        // Cross-check the native scan: same pairs, same order.
        var buf: i64[>..] = [];
        buf.resize(2 * hits.len + 16, 0);
        let nc = acnative::scan(m, text, buf[0..buf.len]);
        if nc != hits.len { print("NATIVE MISMATCH count ", nc, " vs ", hits.len, "\n"); return -99; }
        for i in hits.len {
            if buf[2 * i] != hits[i].pos || buf[2 * i + 1] != hits[i].pat {
                print("NATIVE MISMATCH hit ", i, "\n"); return -99;
            }
        }
        return r;
    }
    if kind == "lml" { return ahocorasick::ac_scan_leftmost(m, text, hits); }
    if kind == "std" || kind == "ci_no" { return ahocorasick::ac_scan_standard(m, text, hits); }
    return ahocorasick::ac_scan_leftmost_first(m, text, hits);
}

fn replay(data: const u8[:]) {
    var st = 0;
    var n_skip = 0;
    while st <= data.len {
        var e = st;
        while e < data.len && data[e] != '\n' { e++; }
        let line = data[st..e];
        st = e + 1;
        if line.len == 0 { continue; }
        var fs: const u8[:][>..] = [];
        fields(line, fs);
        if fs.len < 5 { continue; }
        let name = fs[0]; let kind = fs[1];
        if kind[0] == 'a' { n_skip += 1; continue; }   // anchored: out of scope
        let ci: i64 = 0;
        var flags: i64 = 0;
        if kind[0] == 'c' { flags = 1; }
        var b, lg = ahocorasick::ac_new(flags);
        var npat: i64 = 0;
        if fs[2] == "-" {
            npat = 0;
        } else {
            var p0 = 0;
            var done = false;
            for i in 0..fs[2].len {
                if fs[2][i] == ',' {
                    var pat: u8[>..] = [];
                    unhex(fs[2][p0..i], pat);
                    ahocorasick::ac_insert(b, lg, pat, npat);
                    npat += 1;
                    p0 = i + 1;
                }
            }
            var pat: u8[>..] = [];
            unhex(fs[2][p0..fs[2].len], pat);
            ahocorasick::ac_insert(b, lg, pat, npat);
            npat += 1;
        }
        let m = ahocorasick::ac_finish(b, lg);
        var text: u8[>..] = [];
        unhex(fs[3], text);
        var hits: ahocorasick::Hit[>..] = [];
        let n = scan_kind(m, kind, text, hits);

        // expected triples: p,s,e separated by ';'
        var expc = 0;
        var exp_ok = true;
        if fs[4].len > 0 {
            var mst = 0;
            for i in 0..fs[4].len {
                if fs[4][i] == ';' || i == fs[4].len - 1 {
                    let e2 = if fs[4][i] == ';' { i } else { i + 1 };
                    let tri = fs[4][mst..e2];
                    // parse "p,s,e"
                    var c1 = 0; var c2 = 0;
                    for j in 0..tri.len {
                        if tri[j] == ',' { if c1 == 0 { c1 = j; } else { c2 = j; } }
                    }
                    let ep = atoi(tri[0..c1]);
                    let es = atoi(tri[c1 + 1..c2]);
                    let ee = atoi(tri[c2 + 1..tri.len]);
                    if expc >= hits.len { exp_ok = false; }
                    else {
                        let h = hits[expc];
                        let hend = h.pos + ahocorasick::ac_pat_len(m, h.pat);
                        if h.pat != ep || h.pos != es || hend != ee { exp_ok = false; }
                    }
                    expc += 1;
                    mst = i + 1;
                }
            }
        }
        if expc != hits.len { exp_ok = false; }
        if !exp_ok {
            print("\nDBG ", name, " kind=", kind, " got ", hits.len, " hits:");
            for h in hits { print(" (", h.pat, ",", h.pos, ",", h.pos + ahocorasick::ac_pat_len(m, h.pat), ")"); }
            print(" exp ", expc);
        }
        ok(name, exp_ok && n >= 0);
    }
    print(n_skip, " anchored cases skipped\n");
}

fn ::main() {
    var data: u8[>..] = [];
    var path: u8[>..] = [];
    if arg_count() > 1 { arg(1, path); } else { path.append("testdata/ac_cases.tsv"); }
    guard read_file(path, data) else { print("cannot read ", path); exit(1); }
    replay(data);
    ac_selftest();
    print("---\n", n_pass, " pass, ", n_fail, " fail\n");
    if n_fail > 0 { exit(1); }
}

fn expect(name: const u8[:], ok: bool) {
    if ok { n_pass += 1; print("PASS  ", name); }
    else { n_fail += 1; print("FAIL  ", name); }
}

// hits as "pos:id pos:id ..." for comparison and printing
fn hits_text(hits: ahocorasick::Hit[:]) -> u8[>..] {
    var o: u8[>..] = [];
    for h, i in hits {
        if i > 0 { o.push(' '); }
        format(o, h.pos, ":", h.pat);
    }
    return o;
}

fn ac_selftest() {
    // Classic AC corpus: overlapping suffixes exercise the failure links.
    var b, lg = ahocorasick::ac_new(0);
    ahocorasick::ac_insert(b, lg, "us", 7);
    ahocorasick::ac_insert(b, lg, "s", 9);
    ahocorasick::ac_insert(b, lg, "she", 2);
    ahocorasick::ac_insert(b, lg, "he", 1);
    ahocorasick::ac_insert(b, lg, "her", 8);
    ahocorasick::ac_insert(b, lg, "hers", 4);
    ahocorasick::ac_insert(b, lg, "hi", 6);
    ahocorasick::ac_insert(b, lg, "i", 5);
    ahocorasick::ac_insert(b, lg, "his", 3);
    ahocorasick::ac_insert(b, lg, "herb", 10);       // present in the trie, never matched
    let m = ahocorasick::ac_finish(b, lg);
    print("states ", ahocorasick::ac_states(m), " patterns ", ahocorasick::ac_patterns(m), " max len ", m[3]);
    expect("state count", ahocorasick::ac_states(m) == 14);
    expect("pattern count", ahocorasick::ac_patterns(m) == 10);
    expect("valid machine", ahocorasick::ac_validate(m));

    let text = "ushers his";
    var hits: ahocorasick::Hit[>..] = [];
    ahocorasick::ac_scan(m, text, hits);
    print("all:      ", hits_text(hits));
    expect("all matches", hits_text(hits) == "0:7 1:9 1:2 2:1 2:8 2:4 5:9 7:6 8:5 7:3 9:9");

    var lm: ahocorasick::Hit[>..] = [];
    ahocorasick::ac_scan_leftmost(m, text, lm);
    print("leftmost: ", hits_text(lm));
    expect("leftmost-longest", hits_text(lm) == "0:7 2:4 7:3");

    // ASCII case insensitivity, as terraphim_automata builds with.
    var bb, lb = ahocorasick::ac_new(1);
    ahocorasick::ac_insert(bb, lb, "ushers", 42);
    var ci = ahocorasick::ac_finish(bb, lb);
    var ch: ahocorasick::Hit[>..] = [];
    ahocorasick::ac_scan(ci, "xxUSHERSxx", ch);
    print("ci:       ", hits_text(ch));
    expect("case-insensitive", hits_text(ch) == "2:42");

    // Prefixes of a longer word still report every suffix match.
    var b2, l2 = ahocorasick::ac_new(0);
    ahocorasick::ac_insert(b2, l2, "a", 1);
    ahocorasick::ac_insert(b2, l2, "aa", 2);
    ahocorasick::ac_insert(b2, l2, "aaa", 3);
    let m2 = ahocorasick::ac_finish(b2, l2);
    var ah: ahocorasick::Hit[>..] = [];
    ahocorasick::ac_scan(m2, "aaaa", ah);
    print("nested:   ", hits_text(ah));
    expect("nested suffixes", hits_text(ah) == "0:1 0:2 1:1 0:3 1:2 2:1 1:3 2:2 3:1");
    var alm: ahocorasick::Hit[>..] = [];
    ahocorasick::ac_scan_leftmost(m2, "aaaa", alm);
    expect("nested leftmost", hits_text(alm) == "0:3 3:1");

    // Duplicate patterns and ASCII-fold collisions report every id, in
    // insertion order; leftmost-longest keeps the earliest inserted.
    var b3, l3 = ahocorasick::ac_new(0);
    ahocorasick::ac_insert(b3, l3, "he", 1);
    ahocorasick::ac_insert(b3, l3, "he", 100);       // same bytes, second id
    ahocorasick::ac_insert(b3, l3, "she", 2);
    let m3 = ahocorasick::ac_finish(b3, l3);
    var dh: ahocorasick::Hit[>..] = [];
    ahocorasick::ac_scan(m3, "she", dh);
    print("dups:     ", hits_text(dh));
    expect("duplicate patterns", hits_text(dh) == "0:2 1:1 1:100");
    var dlm: ahocorasick::Hit[>..] = [];
    ahocorasick::ac_scan_leftmost(m3, "she", dlm);
    expect("dup leftmost", hits_text(dlm) == "0:2");

    var b4, l4 = ahocorasick::ac_new(1);
    ahocorasick::ac_insert(b4, l4, "She", 50);
    ahocorasick::ac_insert(b4, l4, "she", 51);       // folds to the same bytes
    let m4 = ahocorasick::ac_finish(b4, l4);
    var fh: ahocorasick::Hit[>..] = [];
    ahocorasick::ac_scan(m4, "SHE", fh);
    print("fold dup: ", hits_text(fh));
    expect("fold collision", hits_text(fh) == "0:50 0:51");
    var flm: ahocorasick::Hit[>..] = [];
    ahocorasick::ac_scan_leftmost(m4, "SHE", flm);
    expect("fold tie-break", hits_text(flm) == "0:50");

    // A long match that swallows short ones still wins leftmost-longest
    // even when it only shows up after they were seen.
    var b5, l5 = ahocorasick::ac_new(0);
    ahocorasick::ac_insert(b5, l5, "a", 1);
    ahocorasick::ac_insert(b5, l5, "bc", 2);
    ahocorasick::ac_insert(b5, l5, "abcd", 3);
    let m5 = ahocorasick::ac_finish(b5, l5);
    var wh: ahocorasick::Hit[>..] = [];
    ahocorasick::ac_scan_leftmost(m5, "abcd", wh);
    expect("swallowing match", hits_text(wh) == "0:3");

    // A huge maxlen must not starve later non-overlapping matches.
    var b6, l6 = ahocorasick::ac_new(0);
    ahocorasick::ac_insert(b6, l6, "xxxxxxxxxx", 10);
    ahocorasick::ac_insert(b6, l6, "a", 1);
    ahocorasick::ac_insert(b6, l6, "bc", 2);
    ahocorasick::ac_insert(b6, l6, "d", 3);
    let m6 = ahocorasick::ac_finish(b6, l6);
    var xh: ahocorasick::Hit[>..] = [];
    ahocorasick::ac_scan_leftmost(m6, "abcd", xh);
    expect("post-window matches", hits_text(xh) == "0:1 1:2 3:3");

    // Malformed blobs are rejected, not indexed into.
    var junk: ahocorasick::Hit[>..] = [];
    var empty: i64[>..] = [];
    expect("empty blob", ahocorasick::ac_scan(empty, "x", junk) == -1);
    expect("empty states", ahocorasick::ac_states(empty) == -1);
    var bad: i64[>..] = [];
    bad.append(m);
    bad[0] = 0;                                       // wrong magic
    expect("bad magic", ahocorasick::ac_scan(bad, text, junk) == -1);
    var bad2: i64[>..] = [];
    bad2.append(m);
    bad2[m[5]] = m[1];                                // transition out of range
    expect("bad transition", ahocorasick::ac_scan_leftmost(bad2, text, junk) == -1);
    var bad3: i64[>..] = [];
    bad3.append(m[..m.len - 1]);                      // truncated table
    expect("truncated", ahocorasick::ac_patterns(bad3) == -1);
    var bad4: i64[>..] = [];
    bad4.append(m);
    bad4[6] = bad4[5] + 1;                            // link offset misplaced
    expect("bad offsets", ahocorasick::ac_states(bad4) == -1);
    var bad5: i64[>..] = [];
    bad5.append(m);
    bad5[1] = 4611686018427387904;                    // 2^62 states
    expect("overflow states", ahocorasick::ac_scan(bad5, text, junk) == -1);
    var bad6: i64[>..] = [];
    bad6.append(m);
    bad6[m[7] + 1] = 9223372036854775807;             // i64::MAX output offset
    bad6[m[8] + 1] = 1;                               // count 1: a + c used to wrap
    expect("overflow outoff", ahocorasick::ac_scan(bad6, text, junk) == -1);
    var bad7: i64[>..] = [];
    bad7.append(m);
    bad7[1] = 0;                                      // zero states
    expect("zero states", ahocorasick::ac_states(bad7) == -1);

    // Committed chain entries are compacted away: a long run emits one
    // leftmost match per few bytes while the chain stays small. 1000 a's
    // against a/aa/aaa gives 333 "aaa" matches then a lone "a".
    var long: u8[>..] = [];
    for i in 1000 { long.push('a'); }
    var lh: ahocorasick::Hit[>..] = [];
    let nl = ahocorasick::ac_scan_leftmost(m2, long, lh);
    expect("stream count", nl == 334 && lh[333].pos == 999 && lh[0].pat == 3);
    // Same stream against a/aa: 500 "aa" matches, exercising compaction
    // of hundreds of committed entries.
    var b7, l7 = ahocorasick::ac_new(0);
    ahocorasick::ac_insert(b7, l7, "a", 1);
    ahocorasick::ac_insert(b7, l7, "aa", 2);
    let m7 = ahocorasick::ac_finish(b7, l7);
    var lh2: ahocorasick::Hit[>..] = [];
    let nl2 = ahocorasick::ac_scan_leftmost(m7, long, lh2);
    expect("stream aa", nl2 == 500 && lh2[499].pos == 998 && lh2[0].pat == 2);

    print("---");
    print(n_pass, " pass, ", n_fail, " fail");
    if n_fail > 0 { exit(1); }
}

// The entry point for `goose automata.goose`; ignored when imported.