// bmap64: a concrete i64->i64 B+ tree on a flat i64 blob, same algorithm
// as the generic bbtree (FAN=64, parent links, leaf links, split on
// insert) but with the nodes inside one resizable array so the hot
// descend/get path can also run in native C via bn64::get (see
// bbtree_c.c / bbtree.build). Header + node layout below is fixed; the
// C side mirrors it.
namespace bmap64;

import std;

let B64_MAGIC: i64 = 0x626d3634;
let HDR: i64 = 8;
let FAN: i64 = 16;
let STRIDE: i64 = 38;
// node fields (offsets inside a node slot):
//   0 leaf  1 cnt  2 next  3 prev  4 parent
//   5..68    keys[0..63]              (both node kinds)
//   69..132  leaf: vals[0..63] | interior: children[0..63]
//   133      interior: rightmost child (children[64])
// m[0]=magic m[1]=cap m[2]=nxt m[3]=root m[4]=free m[5]=nkeys m[6]=leftmost

fn bm64_new() -> i64[>..] {
    var m: i64[>..] = [];
    m.resize(HDR + STRIDE, 0);
    m[0] = B64_MAGIC;
    m[1] = 1;                        // node capacity
    m[2] = 1;                        // next node id
    m[3] = 0;                        // root = node 0
    m[4] = -1;                       // free list
    m[5] = 0;                        // key count
    m[6] = 0;                        // leftmost leaf
    let r = HDR;                     // node 0 = empty leaf root
    m[r] = 1; m[r + 1] = 0; m[r + 2] = -1; m[r + 3] = -1; m[r + 4] = -1;
    return m;
}

fn alloc(m: i64[>..]&) -> i64 {
    if m[4] >= 0 {
        let i = m[4];
        m[4] = m[HDR + i * STRIDE + 2];
        return i;
    }
    let i = m[2];
    m[2] = i + 1;
    if i >= m[1] { m[1] = 2 * m[1]; m.resize(HDR + m[1] * STRIDE, 0); }
    return i;
}

fn bm64_len(m: const i64[:]) -> i64 { m[5] }

fn leaf_find(m: const i64[:], s: i64, k: i64) -> i64 {
    let r = HDR + s * STRIDE;
    var i = 0;
    while i < m[r + 1] && m[r + 5 + i] < k { i++; }
    return i;
}

fn descend(m: const i64[:], k: i64) -> i64 {
    var s = m[3];
    var r = HDR + s * STRIDE;
    while m[r] == 0 {
        var i = 0;
        while i < m[r + 1] && m[r + 5 + i] <= k { i++; }
        s = m[r + 21 + i];
        r = HDR + s * STRIDE;
    }
    return s;
}

fn bm64_get(m: const i64[:], k: i64) -> i64? {
    if m[0] != B64_MAGIC { return null; }
    let s = descend(m, k);
    let r = HDR + s * STRIDE;
    let i = leaf_find(m, s, k);
    if i < m[r + 1] && m[r + 5 + i] == k { return &m[r + 21 + i]; }
    return null;
}
fn bm64_contains(m: const i64[:], k: i64) -> bool { bm64_get(m, k) != null }

// Insert k into leaf s at child index i, splitting at FAN.
fn leaf_insert(m: i64[>..]&, s: i64, k: i64, v: i64) -> i64, i64 {
    let r = HDR + s * STRIDE;
    let i = leaf_find(m, s, k);
    if i < m[r + 1] && m[r + 5 + i] == k { m[r + 21 + i] = v; return 0, -1; }
    // shift right, drop k,v at i (transient capacity FAN+1 via scratch)
    let n2 = m[r + 1] + 1;
    if n2 <= FAN {
        // in-place backward shift: no scratch copies on the common path
        var j = m[r + 1];
        while j > i { m[r + 5 + j] = m[r + 5 + j - 1]; m[r + 21 + j] = m[r + 21 + j - 1]; j -= 1; }
        m[r + 5 + i] = k; m[r + 21 + i] = v;
        m[r + 1] = n2;
        m[7] = -1;
        return 1, -1;
    }
    var keys: i64[18]; var vals: i64[18];
    for j in i { keys[j] = m[r + 5 + j]; vals[j] = m[r + 21 + j]; }
    keys[i] = k; vals[i] = v;
    for j in i..m[r + 1] { keys[j + 1] = m[r + 5 + j]; vals[j + 1] = m[r + 21 + j]; }
    // split: left gets 32, right gets 33
    let half = n2 / 2;
    let t = alloc(m);
    let rt = HDR + t * STRIDE;
    m[rt] = 1; m[rt + 1] = n2 - half; m[rt + 4] = m[r + 4];
    m[rt + 2] = m[r + 2]; m[rt + 3] = s;
    if m[r + 2] >= 0 { m[HDR + m[r + 2] * STRIDE + 3] = t; }
    m[r + 2] = t;
    for j in half { m[r + 5 + j] = keys[j]; m[r + 21 + j] = vals[j]; }
    for j in n2 - half { m[rt + 5 + j] = keys[half + j]; m[rt + 21 + j] = vals[half + j]; }
    m[r + 1] = half;
    m[7] = t;                        // scratch: new right node id for parent_insert
    return 1, m[rt + 5];             // separator = first key of right leaf
}

// Child-index of c inside interior node s.
fn child_ix(m: const i64[:], s: i64, c: i64) -> i64 {
    let r = HDR + s * STRIDE;
    for i in m[r + 1] + 1 { if m[r + 21 + i] == c { return i; } }
    return -1;
}

// Push sep/child up; returns 1 and possibly a new separator via parent_insert.
recursive fn parent_insert(m: i64[>..]&, s: i64, sep: i64, right: i64) {
    let p = m[HDR + s * STRIDE + 4];
    if p < 0 {
        // new root
        let nr = alloc(m);
        let rr = HDR + nr * STRIDE;
        m[rr] = 0; m[rr + 1] = 1; m[rr + 2] = -1; m[rr + 3] = -1; m[rr + 4] = -1;
        m[rr + 5] = sep;
        m[rr + 21] = s; m[rr + 22] = right;
        m[HDR + s * STRIDE + 4] = nr;
        m[HDR + right * STRIDE + 4] = nr;
        m[3] = nr;
        return;
    }
    let pr = HDR + p * STRIDE;
    let pos = child_ix(m, p, s);
    let n2 = m[pr + 1] + 1;
    if n2 <= FAN {
        var j = m[pr + 1];
        while j > pos { m[pr + 5 + j] = m[pr + 5 + j - 1]; m[pr + 21 + j + 1] = m[pr + 21 + j]; j -= 1; }
        m[pr + 5 + pos] = sep; m[pr + 21 + pos + 1] = right;
        m[pr + 1] = n2;
        m[HDR + right * STRIDE + 4] = p;
        return;
    }
    var keys: i64[18]; var kids: i64[19];
    for j in pos { keys[j] = m[pr + 5 + j]; kids[j] = m[pr + 21 + j]; }
    keys[pos] = sep; kids[pos] = m[pr + 21 + pos]; kids[pos + 1] = right;
    for j in pos..m[pr + 1] { keys[j + 1] = m[pr + 5 + j]; kids[j + 2] = m[pr + 21 + j + 1]; }
    let half = n2 / 2;
    let t = alloc(m);
    let rt = HDR + t * STRIDE;
    m[rt] = 0; m[rt + 1] = n2 - half - 1; m[rt + 2] = -1; m[rt + 3] = -1;
    m[rt + 4] = m[pr + 4];
    for j in half { m[pr + 5 + j] = keys[j]; m[pr + 21 + j] = kids[j]; }
    m[pr + 21 + half] = kids[half];
    m[pr + 1] = half;
    for j in n2 - half - 1 {
        m[rt + 5 + j] = keys[half + 1 + j];
        m[rt + 21 + j] = kids[half + 1 + j];
        m[HDR + kids[half + 1 + j] * STRIDE + 4] = t;
    }
    m[rt + 21 + n2 - half - 1] = kids[n2];
    m[HDR + kids[n2] * STRIDE + 4] = t;
    parent_insert(m, p, keys[half], t);
}

fn bm64_insert(m: i64[>..]&, k: i64, v: i64) {
    let s = descend(m, k);
    let ins, sep = leaf_insert(m, s, k, v);
    if ins == 1 { m[5] = m[5] + 1; }
    if sep >= 0 { parent_insert(m, s, sep, m[7]); }
}

// leaf_insert stashes the new right node id in m[7] scratch (-1 when it
// did not split).

// Ordered walk over leaf chain: calls F(k, v) in key order.
fn bm64_each<F>(m: const i64[:]) {
    var s = m[6];
    while s >= 0 {
        let r = HDR + s * STRIDE;
        for i in m[r + 1] { F(m[r + 5 + i], m[r + 21 + i]); }
        s = m[r + 2];
    }
}
