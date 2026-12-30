// Map semantics: ahashmap<K,V> vs an inline oracle array, on i64 and
// u8[:] keys. Run from benchmarks/substrate: goose ports/goose/libs/ahashmap/test_map.goose

import std;
import ahashmap;

var n_fail = 0;
fn expect(name: const u8[:], ok: bool) {
    if ok { print("PASS  ", name, "\n"); } else { n_fail += 1; print("FAIL  ", name, "\n"); }
}

fn geti(m: ahashmap::ahashmap<i64, i64>&, k: i64) -> i64 {
    let v = ahashmap::am_get(m, k);
    guard v else { return -999999; }
    return v;
}

fn gets(m: ahashmap::ahashmap<u8[:], i64>&, k: const u8[:]) -> i64 {
    let v = ahashmap::am_get(m, k);
    guard v else { return -999999; }
    return v;
}

fn ::main() {
    // The map operations with an i64 as the key
    var m = ahashmap::am_new<i64, i64>();
    expect("new len 0", ahashmap::am_len(m) == 0);
    expect("ins 1 new", ahashmap::am_insert(m, 1, 10));
    expect("ins 2 new", ahashmap::am_insert(m, 2, 20));
    expect("ins 1 dup", !ahashmap::am_insert(m, 1, 11));
    expect("len 2", ahashmap::am_len(m) == 2);
    expect("get 1 = 11", geti(m, 1) == 11);
    expect("get 2 = 20", geti(m, 2) == 20);
    expect("get 3 null", geti(m, 3) == -999999);
    expect("contains 2", ahashmap::am_contains(m, 2));
    expect("!contains 9", !ahashmap::am_contains(m, 9));
    ahashmap::am_get_or_insert(m, 4, 40);
    expect("goi 4 = 40", geti(m, 4) == 40);
    ahashmap::am_update(m, 4, 0) { it += 1; };
    expect("update 4 -> 41", geti(m, 4) == 41);
    var seen = 0;
    ahashmap::am_each(m) { k, v => seen += 1; };
    expect("each visits all", seen == ahashmap::am_len(m));
    expect("rm 4", ahashmap::am_remove(m, 4));
    expect("!rm 4", !ahashmap::am_remove(m, 4));
    ahashmap::am_clear(m);
    expect("clear len 0", ahashmap::am_len(m) == 0);

    // churn: 5000 inserts over 200-key space + oracle array compare
    var mo = ahashmap::am_new<i64, i64>();
    var oracle: i64[>..] = [];
    for i in 0..200 { oracle.push(-1); }
    var seed: u64 = 0x9e3779b97f4a7c15;
    for i in 0..5000 {
        seed = seed * 6364136223846793005 + 1442695040888963407;
        let k = ((seed >> 33) % 200) as i64;
        if (seed >> 8) % 5 == 0 {
            ahashmap::am_remove(mo, k);
            oracle[k] = -1;
        } else {
            ahashmap::am_insert(mo, k, (seed >> 17) as i64);
            oracle[k] = (seed >> 17) as i64;
        }
    }
    var ok = true;
    for k in 0..200 {
        let got = ahashmap::am_get(mo, k);
        if oracle[k] < 0 { if got != null { ok = false; } }
        else { guard got else { ok = false; continue; } if got != oracle[k] { ok = false; } }
    }
    expect("churn oracle", ok);

    // u8[:] keys into caller-owned text
    var text: u8[>..] = [];
    text.append("alpha beta gamma delta");
    let w0 = text[0..5]; let w1 = text[6..10]; let w2 = text[11..16]; let w3 = text[17..22];
    var ms = ahashmap::am_new<u8[:], i64>();
    ahashmap::am_insert(ms, w0, 1);
    ahashmap::am_insert(ms, w1, 2);
    ahashmap::am_insert(ms, w2, 3);
    expect("str get", gets(ms, w1) == 2 && gets(ms, w2) == 3);
    expect("str miss", gets(ms, w3) == -999999);
    expect("str eq key", gets(ms, "beta") == 2);

    print("done\n");
    if n_fail > 0 { exit(1); }
}
