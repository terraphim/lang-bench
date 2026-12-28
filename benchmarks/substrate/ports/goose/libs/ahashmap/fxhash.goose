// rustc-hash 2.1.3 FxHasher, bit-exact on 64-bit targets. write(bytes)
// folds the slice via hash_bytes() then one add_to_hash; finish rotates
// left 26. Reference: rustc-hash-2.1.3/src/lib.rs.

namespace fxhash;

import std;
import ahash;
import ahnative;

let FX_K: u64 = 0xf1357aea2e62a9c5;
let SEED1: u64 = 0x243f6a8885a308d3;
let SEED2: u64 = 0x13198a2e03707344;
let PTZC: u64 = 0xa4093822299f31d0;
let FX_ROT: u64 = 26;

struct fxhasher { h: u64 }

fn fx_new() -> fxhasher { fxhasher { 0 } }

fn fx_add(h: fxhasher&, i: u64) { h.h = (h.h + i) * FX_K; }

fn multiply_mix(x: u64, y: u64) -> u64 { (x * y) ^ ahash::mulhi64(x, y) }

// hash_bytes(): two-lane mix; returns multiply_mix(s0,s1) ^ len.
fn fx_hash_bytes(d: const u8[:]) -> u64 {
    let n = d.len;
    var s0: u64 = SEED1;
    var s1: u64 = SEED2;
    if n <= 16 {
        if n >= 8 {
            s0 ^= ahash::le64(d, 0); s1 ^= ahash::le64(d, n - 8);
        } else if n >= 4 {
            s0 ^= ahash::le32(d, 0); s1 ^= ahash::le32(d, n - 4);
        } else if n > 0 {
            s0 ^= d[0];
            s1 ^= ((d[n - 1] as u64) << 8) | (d[n / 2]);
        }
    } else {
        var i = 0;
        while i + 16 <= n - 1 {
            let x = ahash::le64(d, i);
            let y = ahash::le64(d, i + 8);
            let t = multiply_mix(s0 ^ x, PTZC ^ y);
            s0 = s1; s1 = t;
            i += 16;
        }
        s0 ^= ahash::le64(d, n - 16);
        s1 ^= ahash::le64(d, n - 8);
    }
    return multiply_mix(s0, s1) ^ (n as u64);
}

fn fx_write(h: fxhasher&, d: const u8[:]) { fx_add(h, fx_hash_bytes(d)); }
fn fx_write_u64(h: fxhasher&, v: u64) { fx_add(h, v); }
fn fx_write_u8(h: fxhasher&, v: u8) { fx_add(h, v as u64); }
fn fx_finish(h: const fxhasher) -> u64 { return ahash::rotl64(h.h, FX_ROT); }

fn fxhash_u64_pure(v: u64) -> u64 { var h = fx_new(); fx_write_u64(h, v); return fx_finish(h); }
fn fxhash_bytes_pure(d: const u8[:]) -> u64 { var h = fx_new(); fx_write(h, d); return fx_finish(h); }
fn fxhash_str_pure(s: const u8[:]) -> u64 {
    var h = fx_new(); fx_write(h, s); fx_write_u8(h, 0xff); return fx_finish(h);
}
fn fxhash_u64(v: u64) -> u64 { ahnative::fx_u64(v) }
fn fxhash_bytes(d: const u8[:]) -> u64 { ahnative::fx_bytes(d) }
// str::hash == write(bytes) + write_u8(0xff), for String-keyed maps.
fn fxhash_str(s: const u8[:]) -> u64 { ahnative::fx_str(s) }
