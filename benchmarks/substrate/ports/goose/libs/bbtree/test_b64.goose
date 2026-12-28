import std;
import bmap64;
import bn64;

var n_pass = 0;
var n_fail = 0;
fn ok(c: bool, nm: const u8[:]) { if c { n_pass += 1; } else { n_fail += 1; print("FAIL ", nm, "\n"); } }

fn ::main() {
    var m = bmap64::bm64_new();
    // ordered + scrambled inserts
    for i in 0..10000 { bmap64::bm64_insert(m, i, i * 3); }
    ok(bmap64::bm64_len(m) == 10000, "insert ordered");
    var all_hit = true;
    for i in 0..10000 { let v = bmap64::bm64_get(m, i); if v { if v != i * 3 { all_hit = false; } } else { all_hit = false; } }
    ok(all_hit, "get ordered");
    var no_hit = true;
    for i in 0..50 { if bmap64::bm64_get(m, -7 - i) != null || bmap64::bm64_get(m, 10000 + i) != null { no_hit = false; } }
    ok(no_hit, "misses");

    // reverse-order insert into a second tree + value overwrite on the first
    var m2 = bmap64::bm64_new();
    for i in 0..10000 { bmap64::bm64_insert(m2, 9999 - i, i); }
    var all_hit2 = true;
    for i in 0..10000 { let v = bmap64::bm64_get(m2, i); if v { if v != 9999 - i { all_hit2 = false; } } else { all_hit2 = false; } }
    ok(all_hit2, "get reversed");
    bmap64::bm64_insert(m, 42, 777);
    let v42 = bmap64::bm64_get(m, 42);
    var hit = false;
    if v42 { hit = v42 == 777; }
    ok(hit && bmap64::bm64_len(m) == 10000, "overwrite in place");
    var prev = -1; var sorted = true; var cnt = 0;
    bmap64::bm64_each(m[0..m.len]) { k, v =>
        if k <= prev { sorted = false; }
        prev = k; cnt += 1;
    };
    ok(sorted && cnt == 10000, "ordered walk");

    // native get cross-check: same hit/miss decisions and values
    var f: i64 = 0;
    var nat_ok = true;
    for i in 0..10000 {
        var want = 3 * i;
        if i == 42 { want = 777; }
        if bn64::get(m, i, f) != want || f != 1 { nat_ok = false; }
    }
    for i in 0..50 { bn64::get(m, -7 - i, f); if f != 0 { nat_ok = false; } }
    ok(nat_ok, "native get matches");
    print("\n", n_pass, " pass, ", n_fail, " fail\n---\n");
    if n_fail > 0 { exit(1); }
}
