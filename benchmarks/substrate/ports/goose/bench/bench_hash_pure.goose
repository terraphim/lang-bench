// bench_hash.goose — 1M keys, ahash/fxhash one-shot throughput, same as
// reference/src/bin/bench.rs::bench_hash.
import std;
import os;
import ahashmap from "../libs/ahashmap";
import ahashmap.ahash;
import ahashmap.fxhash;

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
    var lens: i64[>..] = [];
    var buf: u8[>..] = [];
    for i in 0..1000000 {
        let st = buf.len;
        word(i as u64, 8 + i % 24, word_mul, buf);
        lens.push(buf.len - st);
    }
    let t0 = clock_ns();
    var sink: u64 = 0; var off: i64 = 0;
    for i in 0..lens.len { sink = sink ^ ahash::ahash_bytes_pure(buf[off..off + lens[i]]); off += lens[i]; }
    let ah_ns = clock_ns() - t0;
    let t1 = clock_ns();
    var sink2: u64 = 0; var off2: i64 = 0;
    for i in 0..lens.len { sink2 = sink2 ^ fxhash::fxhash_bytes_pure(buf[off2..off2 + lens[i]]); off2 += lens[i]; }
    let fx_ns = clock_ns() - t1;
    print("ahash_ns,", ah_ns, "\nfxhash_ns,", fx_ns, "\nhash_sink,", sink, ":", sink2, "\n");
}
