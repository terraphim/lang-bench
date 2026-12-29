// Bit-exact check: every row of testdata/hash_vectors.tsv (emitted by the
// real ahash 0.8.12 / rustc-hash 2.1.3 crates) must reproduce exactly.
// Run from benchmarks/substrate: goose ports/goose/libs/ahashmap/test_hash.goose
//                     [path/to/hash_vectors.tsv]

import std;
import os;
import ahash;
import fxhash;

fn hex_nib(c: u8) -> u8 {
    if c >= '0' && c <= '9' { return c - '0'; }
    if c >= 'a' && c <= 'f' { return c - 'a' + 10; }
    if c >= 'A' && c <= 'F' { return c - 'A' + 10; }
    return 0;
}

fn unhex(s: const u8[:], out: u8[>..]&) {
    var i = 0;
    while i + 1 < s.len {
        out.push(hex_nib(s[i]) * 16 + hex_nib(s[i + 1]));
        i += 2;
    }
}

fn hex_u64(s: const u8[:]) -> u64 {
    var v: u64 = 0;
    for c in s { v = v * 16 + (hex_nib(c) as u64); }
    return v;
}

fn le64v(d: const u8[:]) -> u64 {
    var v: u64 = 0;
    for k in 0..8 { v |= (d[k] as u64) << ((k * 8) as u64); }
    return v;
}

fn fields(line: const u8[:], fs: const u8[:][>..]&) {
    var st = 0;
    for i in 0..line.len {
        if line[i] == '\t' { fs.push(line[st..i]); st = i + 1; }
    }
    fs.push(line[st..line.len]);
}

fn put_hex64(v: u64) {
    var out: u8[>..] = [];
    var i = 0;
    while i < 16 {
        let nib = ((v >> ((60 - i * 4) as u64)) & 15) as u8;
        var ch = nib + '0';
        if nib >= 10 { ch = nib - 10 + 'a'; }
        out.push(ch);
        i++;
    }
    print(out);
}

fn ::main() {
    var path: u8[>..] = [];
    if arg_count() > 1 { arg(1, path); } else { path.append("testdata/hash_vectors.tsv"); }
    var data: u8[>..] = [];
    guard read_file(path, data) else { print("cannot read ", path); exit(1); }

    var pass = 0;
    var fail = 0;
    var st = 0;
    while st <= data.len {
        var e = st;
        while e < data.len && data[e] != '\n' { e++; }
        let line = data[st..e];
        st = e + 1;
        if line.len == 0 { continue; }
        var fs: const u8[:][>..] = [];
        fields(line, fs);
        if fs.len < 4 { continue; }
        var inp: u8[>..] = [];
        unhex(fs[2], inp);
        let exp = hex_u64(fs[3]);
        var got: u64 = 0;
        let is_ah = fs[0] == "ahash";
        let kind = fs[1];
        if kind == "u64" {
            let v = le64v(inp);
            if is_ah { got = ahash::ahash_u64(v); } else { got = fxhash::fxhash_u64(v); }
        } else if kind == "bytes" {
            if is_ah { got = ahash::ahash_bytes(inp); } else { got = fxhash::fxhash_bytes(inp); }
        } else {
            if is_ah { got = ahash::ahash_str(inp); } else { got = fxhash::fxhash_str(inp); }
        }
        if got == exp { pass++; }
        else {
            fail++;
            print("\nFAIL ", fs[0], " ", kind, " in=", fs[2], " exp=");
            put_hex64(exp);
            print(" got=");
            put_hex64(got);
            print("");
        }
    }
    print("\n---");
    print(pass, " pass, ", fail, " fail\n");
    if fail > 0 { exit(1); }
}
