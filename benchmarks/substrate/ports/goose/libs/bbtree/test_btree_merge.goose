// test_btree_merge.goose — removes keys until interior nodes merge, and compares
// the tree with a plain array after every step.
//
// The recorded map operations in testdata/ keep the tree too small for such a
// merge. So they passed while the merge wrote child links to the wrong slots.
// Run from benchmarks/substrate: goose ports/goose/libs/bbtree/test_btree_merge.goose

import std;
import os;
import bbtree;

fn compare(a: i64, b: i64) -> i64 {
    if a < b { return -1; }
    if a > b { return 1; }
    return 0;
}

let N = 30000;       // enough keys for a tree of three levels
let STEP = 3000;     // compare the whole tree after this many removals

// The place of the i-th key. 7919 has no common factor with N.
fn pick(order: i64, i: i64) -> i64 {
    if order == 0 { return i; }
    if order == 1 { return N - 1 - i; }
    return (i * 7919 + 13) % N;
}

fn same(m: bbtree::bmap<i64, i64>&, model: i64[>..]&) -> bool {
    var live = 0;
    for k in 0..N {
        let v = bbtree::bm_get(m, k);
        if model[k] < 0 {
            if v { return false; }
        } else {
            live += 1;
            if !v { return false; }
            if v != model[k] { return false; }
        }
    }
    if bbtree::bm_len(m) != live { return false; }
    // The ordered walk must give each live key once, in rising order.
    var seen = 0;
    var last = -1;
    var ok = true;
    bbtree::bm_each(m) { k, v =>
        if k <= last || model[k] != v { ok = false; }
        last = k;
        seen += 1;
    };
    return ok && seen == live;
}

fn ::main() {
    var checks = 0;
    for ins in 0..3 {
        for del in 0..3 {
            var m = bbtree::bm_new<i64, i64>();
            var model: i64[>..] = [];
            model.resize(N, 0);
            for i in 0..N {
                let k = pick(ins, i);
                bbtree::bm_insert(m, k, k * 3);
                model[k] = k * 3;
            }
            for i in 0..N {
                let k = pick(del, i);
                if !bbtree::bm_remove(m, k) {
                    print("FAIL insert order ", ins, ", removal order ", del, ": key ", k, " is missing\n");
                    exit(1);
                }
                model[k] = -1;
                if (i + 1) % STEP == 0 {
                    if !same(m, model) {
                        print("FAIL insert order ", ins, ", removal order ", del, ": wrong tree after ", i + 1, " removals\n");
                        exit(1);
                    }
                    checks += 1;
                }
            }
        }
    }
    print("---\n", checks, " pass, 0 fail\n");
}
