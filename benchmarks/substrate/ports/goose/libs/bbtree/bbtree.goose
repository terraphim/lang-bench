// bbtree: ordered map over a B+ tree, drop-in shape of Rust's
// BTreeMap / AlexMikhalev's bbtree (unsync): insert, get, remove,
// first, last, range scan and ordered iteration.
//
// Keys define order through `key.compare(other) -> i64`, the same
// contract as dictionary's `key.hash()`: looked up in the key type's
// namespace first, then globally. std provides compare for u8[:];
// integer-keyed consumers declare it once, e.g.
//     fn compare(a: i64, b: i64) -> i64 { a - b }
//
// Layout: flat parallel arrays indexed by node id, stride FAN.
// Interior node: cnt keys + cnt+1 children. Leaf: cnt entries and the
// doubly-linked leaf chain (next/prev). Parent links make rebalancing
// iterative. FAN = 64 matches the reference btree's dense nodes.

namespace bbtree;

import std;

let FAN = 64;
// minimum keys/entries before underflow handling (root exempt)
let LMIN = 32;          // leaf: ceil(FAN/2)
let IMIN = 31;          // interior keys: ceil(FAN/2) - 1 (32 children)

struct bnode<K, V> {
    // +1 slot: a node transiently holds FAN+1 entries between insert and split.
    keys: K[FAN + 1],
    children: i64[FAN + 2],
    vals: V[FAN + 1],
    cnt: i64,
    leaf: u8,
    next: i64,
    prev: i64,
    parent: i64,
}
struct bmap<K, V> {
    root: i64,
    len: i64,
    nodes: bnode<K, V>[>..],
}


fn bm_new<K, V>() -> bmap<K, V> {
    var m = bmap<K, V> { -1, 0, [] };
    m.root = bm_node(m, 1, -1);
    return m;
}

fn bm_node<K, V>(m: bmap<K, V>&, leaf: i64, par: i64) -> i64 {
    let id = m.nodes.len;
    var nd = default<bnode<K, V>>();
    for i in FAN + 2 { nd.children[i] = -1; }
    nd.leaf = leaf as u8;
    nd.next = -1;
    nd.prev = -1;
    nd.parent = par;
    m.nodes.push(nd);
    return id;
}

fn kcmp<K>(a: K, b: K) -> i64 { a.compare(b) }

// Leftmost leaf (start of the ordered chain).
fn bm_leftmost<K, V>(m: bmap<K, V>&) -> i64 {
    var s = m.root;
    while m.nodes[s].leaf == 0 { s = m.nodes[s].children[0]; }
    return s;
}
fn bm_rightmost<K, V>(m: bmap<K, V>&) -> i64 {
    var s = m.root;
    while m.nodes[s].leaf == 0 { s = m.nodes[s].children[m.nodes[s].cnt]; }
    return s;
}

// Leaf that k belongs to (insertion point or home).
fn bm_leaf<K, V>(m: bmap<K, V>&, k: K) -> i64 {
    var s = m.root;
    while m.nodes[s].leaf == 0 {
        var i = 0;
        while i < m.nodes[s].cnt && kcmp(k, m.nodes[s].keys[i]) >= 0 { i++; }
        s = m.nodes[s].children[i];
    }
    return s;
}

// First index >= k inside leaf s's entries (linear scan).
fn leaf_pos<K, V>(m: bmap<K, V>&, s: i64, k: K) -> i64 {
    var i = 0;
    while i < m.nodes[s].cnt && kcmp(m.nodes[s].keys[i], k) < 0 { i++; }
    return i;
}

fn bm_get<K, V>(m: bmap<K, V>&, k: K) -> V? {
    let s = bm_leaf(m, k);
    let i = leaf_pos(m, s, k);
    if i < m.nodes[s].cnt && kcmp(m.nodes[s].keys[i], k) == 0 {
        return m.nodes[s].vals[i];
    }
    return null;
}

fn bm_len<K, V>(m: bmap<K, V>&) -> i64 { m.len }
fn bm_contains<K, V>(m: bmap<K, V>&, k: K) -> bool { bm_get(m, k) != null }

// (key&, val&) of the first/last entry; null, null when empty.
fn bm_first<K, V>(m: bmap<K, V>&) -> K?, V? {
    if m.len == 0 { return null, null; }
    let s = bm_leftmost(m);
    return m.nodes[s].keys[0], m.nodes[s].vals[0];
}
fn bm_last<K, V>(m: bmap<K, V>&) -> K?, V? {
    if m.len == 0 { return null, null; }
    let s = bm_rightmost(m);
    return m.nodes[s].keys[m.nodes[s].cnt - 1], m.nodes[s].vals[m.nodes[s].cnt - 1];
}

// ---------------------------------------------------------------- insert --

// Insert sep with right child `rc` into parent of `lc` after lc's slot;
// splits interior nodes and creates a new root as needed.
recursive fn parent_insert<K, V>(m: bmap<K, V>&, lc: i64, sep: K, rc: i64) {
    if lc == m.root {
        let nr = bm_node(m, 0, -1);
        m.nodes[nr].keys[0] = sep;
        m.nodes[nr].children[0] = lc;
        m.nodes[nr].children[1] = rc;
        m.nodes[nr].cnt = 1;
        m.nodes[lc].parent = nr;
        m.nodes[rc].parent = nr;
        m.root = nr;
        return;
    }
    let p = m.nodes[lc].parent;
    // find lc's child index in p: first child index > the left sibling's
    // key range -- locate by scanning children for lc.
    var ci = 0;
    while ci <= m.nodes[p].cnt && m.nodes[p].children[ci] != lc { ci++; }
    // insert sep at key index ci (keys before lc's child index stay)
    var i = m.nodes[p].cnt;
    while i > ci { m.nodes[p].keys[i] = m.nodes[p].keys[i - 1]; i--; }
    i = m.nodes[p].cnt + 1;
    while i > ci + 1 { m.nodes[p].children[i] = m.nodes[p].children[i - 1]; i--; }
    m.nodes[p].keys[ci] = sep;
    m.nodes[p].children[ci + 1] = rc;
    m.nodes[rc].parent = p;
    m.nodes[p].cnt += 1;
    if m.nodes[p].cnt <= FAN - 1 { return; }
    // interior split: promote keys[FAN/2]; right gets the upper half.
    let rn = bm_node(m, 0, m.nodes[p].parent);
    let mid = FAN / 2;
    let up = m.nodes[p].keys[mid];
    var rcnt = 0;
    for j in mid + 1..FAN {
        m.nodes[rn].keys[rcnt] = m.nodes[p].keys[j];
        rcnt++;
    }
    for j in mid + 1..FAN + 1 {
        let ch = m.nodes[p].children[j];
        m.nodes[rn].children[(j - mid - 1)] = ch;
        m.nodes[ch].parent = rn;
    }
    m.nodes[rn].cnt = rcnt;
    m.nodes[p].cnt = mid;
    parent_insert(m, p, up, rn);
}

fn bm_insert<K, V>(m: bmap<K, V>&, k: K, v: V) -> bool {
    let s = bm_leaf(m, k);
    let i = leaf_pos(m, s, k);
    if i < m.nodes[s].cnt && kcmp(m.nodes[s].keys[i], k) == 0 {
        m.nodes[s].vals[i] = v;
        return false;
    }
    var j = m.nodes[s].cnt;
    while j > i {
        m.nodes[s].keys[j] = m.nodes[s].keys[j - 1];
        m.nodes[s].vals[j] = m.nodes[s].vals[j - 1];
        j--;
    }
    m.nodes[s].keys[i] = k;
    m.nodes[s].vals[i] = v;
    m.nodes[s].cnt += 1;
    m.len += 1;
    if m.nodes[s].cnt <= FAN { return true; }
    // leaf split: right gets the upper half, sep = its first key.
    let rn = bm_node(m, 1, m.nodes[s].parent);
    let half = FAN / 2;
    var rcnt = 0;
    for j in half..FAN + 1 {
        m.nodes[rn].keys[rcnt] = m.nodes[s].keys[j];
        m.nodes[rn].vals[rcnt] = m.nodes[s].vals[j];
        rcnt++;
    }
    m.nodes[rn].cnt = rcnt;
    m.nodes[s].cnt = half;
    let nx = m.nodes[s].next;
    m.nodes[rn].next = nx;
    m.nodes[rn].prev = s;
    m.nodes[s].next = rn;
    if nx >= 0 { m.nodes[nx].prev = rn; }
    parent_insert(m, s, m.nodes[rn].keys[0], rn);
    return true;
}

// ---------------------------------------------------------------- remove --

// Drop key index i (and child i+1 for interior) from node s.
fn interior_delete<K, V>(m: bmap<K, V>&, s: i64, i: i64) {
    var j = i;
    while j + 1 < m.nodes[s].cnt {
        m.nodes[s].keys[j] = m.nodes[s].keys[j + 1];
        j++;
    }
    j = i + 1;
    while j < m.nodes[s].cnt {
        m.nodes[s].children[j] = m.nodes[s].children[j + 1];
        j++;
    }
    m.nodes[s].cnt -= 1;
}

// After deletion, node s may underflow. Borrow or merge via the parent;
// recurses up when an interior node loses a child.
recursive fn rebalance<K, V>(m: bmap<K, V>&, s: i64) {
    if s == m.root {
        // root can hold zero keys while still having one child
        if m.nodes[s].leaf == 0 && m.nodes[s].cnt == 0 {
            m.root = m.nodes[s].children[0];
            m.nodes[m.root].parent = -1;
        }
        return;
    }
    let mn = if m.nodes[s].leaf == 1 { LMIN } else { IMIN };
    if m.nodes[s].cnt >= mn { return; }
    let p = m.nodes[s].parent;
    var ci = 0;
    while m.nodes[p].children[ci] != s { ci++; }
    let ls = if ci > 0 { m.nodes[p].children[ci - 1] } else { -1 };
    let rs = if ci < m.nodes[p].cnt { m.nodes[p].children[ci + 1] } else { -1 };
    if m.nodes[s].leaf == 1 {
        if ls >= 0 && m.nodes[ls].cnt > LMIN {
            // rotate leftmost borrow: move ls's last entry to front of s
            var j = m.nodes[s].cnt;
            while j > 0 {
                m.nodes[s].keys[j] = m.nodes[s].keys[j - 1];
                m.nodes[s].vals[j] = m.nodes[s].vals[j - 1];
                j--;
            }
            m.nodes[s].keys[0] = m.nodes[ls].keys[m.nodes[ls].cnt - 1];
            m.nodes[s].vals[0] = m.nodes[ls].vals[m.nodes[ls].cnt - 1];
            m.nodes[ls].cnt -= 1;
            m.nodes[s].cnt += 1;
            m.nodes[p].keys[ci - 1] = m.nodes[s].keys[0];
            return;
        }
        if rs >= 0 && m.nodes[rs].cnt > LMIN {
            m.nodes[s].keys[m.nodes[s].cnt] = m.nodes[rs].keys[0];
            m.nodes[s].vals[m.nodes[s].cnt] = m.nodes[rs].vals[0];
            m.nodes[s].cnt += 1;
            var j = 0;
            while j + 1 < m.nodes[rs].cnt {
                m.nodes[rs].keys[j] = m.nodes[rs].keys[j + 1];
                m.nodes[rs].vals[j] = m.nodes[rs].vals[j + 1];
                j++;
            }
            m.nodes[rs].cnt -= 1;
            m.nodes[p].keys[ci] = m.nodes[rs].keys[0];
            return;
        }
        // merge: prefer folding into ls; else fold rs into s.
        if ls >= 0 {
            for j in 0..m.nodes[s].cnt {
                m.nodes[ls].keys[m.nodes[ls].cnt] = m.nodes[s].keys[j];
                m.nodes[ls].vals[m.nodes[ls].cnt] = m.nodes[s].vals[j];
                m.nodes[ls].cnt += 1;
            }
            m.nodes[ls].next = m.nodes[s].next;
            if m.nodes[s].next >= 0 { m.nodes[m.nodes[s].next].prev = ls; }
            interior_delete(m, p, ci - 1);
        } else {
            for j in 0..m.nodes[rs].cnt {
                m.nodes[s].keys[m.nodes[s].cnt] = m.nodes[rs].keys[j];
                m.nodes[s].vals[m.nodes[s].cnt] = m.nodes[rs].vals[j];
                m.nodes[s].cnt += 1;
            }
            m.nodes[s].next = m.nodes[rs].next;
            if m.nodes[rs].next >= 0 { m.nodes[m.nodes[rs].next].prev = s; }
            interior_delete(m, p, ci);
        }
        rebalance(m, p);
        return;
    }
    // interior node s: children count = cnt + 1
    if ls >= 0 && m.nodes[ls].cnt > IMIN {
        // borrow through parent: parent's sep goes to front of s's keys,
        // ls's last key rises to parent, ls's last child moves to front.
        var j = m.nodes[s].cnt;
        while j > 0 { m.nodes[s].keys[j] = m.nodes[s].keys[j - 1]; j--; }
        j = m.nodes[s].cnt + 1;
        while j > 0 { m.nodes[s].children[j] = m.nodes[s].children[j - 1]; j--; }
        m.nodes[s].keys[0] = m.nodes[p].keys[ci - 1];
        let lc = m.nodes[ls].children[m.nodes[ls].cnt];
        m.nodes[s].children[0] = lc;
        m.nodes[lc].parent = s;
        m.nodes[p].keys[ci - 1] = m.nodes[ls].keys[m.nodes[ls].cnt - 1];
        m.nodes[ls].cnt -= 1;
        m.nodes[s].cnt += 1;
        return;
    }
    if rs >= 0 && m.nodes[rs].cnt > IMIN {
        m.nodes[s].keys[m.nodes[s].cnt] = m.nodes[p].keys[ci];
        let fc = m.nodes[rs].children[0];
        m.nodes[s].children[m.nodes[s].cnt + 1] = fc;
        m.nodes[fc].parent = s;
        m.nodes[s].cnt += 1;
        m.nodes[p].keys[ci] = m.nodes[rs].keys[0];
        var j = 0;
        while j + 1 < m.nodes[rs].cnt {
            m.nodes[rs].keys[j] = m.nodes[rs].keys[j + 1];
            j++;
        }
        j = 0;
        while j + 1 < m.nodes[rs].cnt + 1 {
            m.nodes[rs].children[j] = m.nodes[rs].children[j + 1];
            j++;
        }
        m.nodes[rs].cnt -= 1;
        return;
    }
    // interior merge into ls (always exists when underflowing below root:
    // ci > 0 guaranteed by the parent-delete path that got us here, but
    // fall back to merging rs into s when s is the first child).
    if ls >= 0 {
        m.nodes[ls].keys[m.nodes[ls].cnt] = m.nodes[p].keys[ci - 1];
        m.nodes[ls].cnt += 1;
        let child_offset = m.nodes[ls].cnt;
        for j in 0..m.nodes[s].cnt {
            m.nodes[ls].keys[m.nodes[ls].cnt] = m.nodes[s].keys[j];
            m.nodes[ls].cnt += 1;
        }
        for j in 0..m.nodes[s].cnt + 1 {
            let ch = m.nodes[s].children[j];
            m.nodes[ls].children[child_offset + j] = ch;
            m.nodes[ch].parent = ls;
        }
        interior_delete(m, p, ci - 1);
    } else {
        m.nodes[s].keys[m.nodes[s].cnt] = m.nodes[p].keys[ci];
        m.nodes[s].cnt += 1;
        let child_offset = m.nodes[s].cnt;
        for j in 0..m.nodes[rs].cnt {
            m.nodes[s].keys[m.nodes[s].cnt] = m.nodes[rs].keys[j];
            m.nodes[s].cnt += 1;
        }
        for j in 0..m.nodes[rs].cnt + 1 {
            let ch = m.nodes[rs].children[j];
            m.nodes[s].children[child_offset + j] = ch;
            m.nodes[ch].parent = s;
        }
        interior_delete(m, p, ci);
    }
    rebalance(m, p);
}

fn bm_remove<K, V>(m: bmap<K, V>&, k: K) -> bool {
    let s = bm_leaf(m, k);
    let i = leaf_pos(m, s, k);
    if i >= m.nodes[s].cnt || kcmp(m.nodes[s].keys[i], k) != 0 { return false; }
    var j = i;
    while j + 1 < m.nodes[s].cnt {
        m.nodes[s].keys[j] = m.nodes[s].keys[j + 1];
        m.nodes[s].vals[j] = m.nodes[s].vals[j + 1];
        j++;
    }
    m.nodes[s].cnt -= 1;
    m.len -= 1;
    if s == m.root { return true; }
    // after the delete, if the leaf's first key changed the parent's
    // separator may be stale: refresh it when this leaf is a right child.
    if m.nodes[s].cnt > 0 && i == 0 {
        let p = m.nodes[s].parent;
        var ci = 0;
        while m.nodes[p].children[ci] != s { ci++; }
        if ci > 0 { m.nodes[p].keys[ci - 1] = m.nodes[s].keys[0]; }
    }
    rebalance(m, s);
    return true;
}

// ------------------------------------------------------------- iteration --

// F(key, val&) for every entry in key order.
fn bm_each<K, V, F>(m: bmap<K, V>&) {
    var s = bm_leftmost(m);
    while s >= 0 {
        for i in 0..m.nodes[s].cnt { F(m.nodes[s].keys[i], &m.nodes[s].vals[i]); }
        s = m.nodes[s].next;
    }
}

// F(key, val&) for entries with lo <= key < hi.
fn bm_range_each<K, V, F>(m: bmap<K, V>&, lo: K, hi: K) {
    var s = bm_leaf(m, lo);
    var i = leaf_pos(m, s, lo);
    while s >= 0 {
        while i < m.nodes[s].cnt {
            let k = m.nodes[s].keys[i];
            if kcmp(k, hi) >= 0 { return; }
            F(k, &m.nodes[s].vals[i]);
            i++;
        }
        s = m.nodes[s].next;
        i = 0;
    }
}
