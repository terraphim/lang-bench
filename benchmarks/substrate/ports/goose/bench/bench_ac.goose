// bench_ac.goose — AC build + overlapping scan, same workload as
// reference/src/bin/bench.rs::bench_ac (500 patterns, 1MiB haystack, 10 scans).
import std;
import os;
import ahocorasick from "../libs/ahocorasick";
import ahocorasick.acnative;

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
fn word(i: u64, len: i64, word_mul: u64, out: u8[>..]&) {
    var g: u64 = i * word_mul;
    for j in 0..len { out.push('a' + (lcg_next(g) % 26) as u8); }
}
fn ::main() {
    let word_mul = env_u64("WORD_SEED_MUL", 2654435761);
    let hay_seed = env_u64("AC_HAY_SEED", 7);
    var pats: u8[:][>..] = [];
    var patbuf: u8[>..] = [];
    for i in 0..500 {
        let st = patbuf.len;
        word(i as u64, 4 + i % 12, word_mul, patbuf);
        pats.push(patbuf[st..patbuf.len]);
    }
    let t0 = clock_ns();
    var b, lg = ahocorasick::ac_new(0);
    for i in 0..500 { ahocorasick::ac_insert(b, lg, pats[i], i); }
    let m = ahocorasick::ac_finish(b, lg);
    let build_ns = clock_ns() - t0;

    var hay: u8[>..] = [];
    var g: u64 = hay_seed;
    while hay.len < 1048576 {
        if lcg_next(g) % 4 == 0 {
            hay.append(pats[lcg_next(g) % 500]);
        } else { hay.push('x'); }
    }
    var hits: i64[>..] = [];
    hits.resize(2 * acnative::scan(m, hay, hits[0..0]) + 16, 0);
    var nhit: i64 = 0;
    let t1 = clock_ns();
    for r in 0..10 { nhit += acnative::scan(m, hay, hits[0..hits.len]); }
    let scan_ns = clock_ns() - t1;
    let t2 = clock_ns();
    var nhit2: i64 = 0;
    for r in 0..10 { nhit2 += acnative::scan_packed(m, hay, hits[0..hits.len]); }
    let pscan_ns = clock_ns() - t2;
    print("ac_build_ns,", build_ns, "\nac_scan_ns,", scan_ns, "\nac_packed_ns,", pscan_ns, "\nac_hits,", nhit, ":", nhit2, "\n");
}
