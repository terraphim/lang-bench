// bench_ac.goose — AC build + overlapping scan, same workload as
// reference/src/bin/bench.rs::bench_ac (500 patterns, 1MiB haystack, 10 scans).
import std;
import os;
import ahocorasick from "../libs/ahocorasick";

fn lcg_next(s: u64&) -> u64 {
    s = s * 6364136223846793005 + 1442695040888963407;
    return s >> 11;
}
fn word(i: u64, len: i64, out: u8[>..]&) {
    var g: u64 = i * 2654435761;
    for j in 0..len { out.push('a' + (lcg_next(g) % 26) as u8); }
}
fn ::main() {
    var pats: u8[:][>..] = [];
    var patbuf: u8[>..] = [];
    for i in 0..500 {
        let st = patbuf.len;
        word(i as u64, 4 + i % 12, patbuf);
        pats.push(patbuf[st..patbuf.len]);
    }
    let t0 = clock_ns();
    var b, lg = ahocorasick::ac_new(0);
    for i in 0..500 { ahocorasick::ac_insert(b, lg, pats[i], i); }
    let m = ahocorasick::ac_finish(b, lg);
    let build_ns = clock_ns() - t0;

    var hay: u8[>..] = [];
    var g: u64 = 7;
    while hay.len < 1048576 {
        if lcg_next(g) % 4 == 0 {
            hay.append(pats[lcg_next(g) % 500]);
        } else { hay.push('x'); }
    }
    var hits: ahocorasick::Hit[>..] = [];
    ahocorasick::ac_scan(m, hay, hits);
    var nhit: i64 = 0;
    let t1 = clock_ns();
    for r in 0..10 { hits.resize(0, ahocorasick::Hit { 0, 0 }); nhit += ahocorasick::ac_scan(m, hay, hits); }
    let scan_ns = clock_ns() - t1;
    let pscan_ns = scan_ns; let nhit2 = nhit;
    print("ac_build_ns,", build_ns, "\nac_scan_ns,", scan_ns, "\nac_packed_ns,", pscan_ns, "\nac_hits,", nhit, ":", nhit2, "\n");
}
