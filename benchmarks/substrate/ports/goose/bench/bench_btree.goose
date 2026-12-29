// bench_btree.goose — 200k insert / 200k get / 100k remove / ordered walk,
// same as reference/src/bin/bench.rs::bench_btree.
import std;
import os;
import bbtree from "../libs/bbtree";

fn compare(a: i64, b: i64) -> i64 { a - b }
fn lcg_next(s: u64&) -> u64 {
    s = s * 6364136223846793005 + 1442695040888963407;
    return s >> 11;
}
fn env_u64(name: const u8[:], fallback: u64) -> u64 {
    var buf: u8[>..] = [];
    if !env(name, buf) { return fallback; }
    assert(buf.len > 0);
    var acc: u64 = 0;
    for b in buf {
        assert(b >= '0' && b <= '9');
        let d = (b - '0') as u64;
        assert(acc <= (0xffffffffffffffff - d) / 10);
        acc = acc * 10 + d;
    }
    return acc;
}
fn ::main() {
    let n: u64 = 200000;
    let bt_seed = env_u64("BT_SEED", 0x9e3779b97f4a7c15);
    let rm_iters = env_u64("RM_ITERS", 100000) as i64;
    var m = bbtree::bm_new<i64, u64>();
    var g: u64 = bt_seed;
    let t0 = clock_ns();
    for i in 0..200000 {
        let k = (lcg_next(g) % (n * 4)) as i64;
        let v = lcg_next(g);
        bbtree::bm_insert(m, k, v);
    }
    let ins_ns = clock_ns() - t0;
    var hit = 0;
    let t1 = clock_ns();
    for i in 0..200000 {
        if bbtree::bm_contains(m, (lcg_next(g) % (n * 4)) as i64) { hit += 1; }
    }
    let get_ns = clock_ns() - t1;
    var rm = 0;
    let t2 = clock_ns();
    for i in 0..rm_iters {
        if bbtree::bm_remove(m, (lcg_next(g) % (n * 4)) as i64) { rm += 1; }
    }
    let rm_ns = clock_ns() - t2;
    var sum: u64 = 0;
    let t3 = clock_ns();
    m.bm_each() { k, v => sum = sum + (k as u64 ^ v); };
    let it_ns = clock_ns() - t3;
    print("bt_insert_ns,", ins_ns, "\nbt_get_ns,", get_ns,
          "\nbt_remove_ns,", rm_ns, "\nbt_iter_ns,", it_ns,
          "\nbt_sink,", hit, ":", rm, ":", sum, "\n");
}
