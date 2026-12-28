// ahash 0.8.12 fallback hasher, bit-exact with the Rust crate when seeded
// through RandomState::with_seeds(0,0,0,0) (k_i = PI2[i], buffer=k1,
// pad=k0, extra_keys=[k2,k3]). No u128 in Goose: the folded multiply is
// emulated with a 32-bit-decomposition mulhi64.
// Reference: ahash-0.8.12/src/{fallback_hash,operations,random_state}.rs

namespace ahash;

import std;
import ahnative;

let MULTIPLE: u64 = 6364136223846793005;
let AH_ROT: u64 = 23;
let PI2_0: u64 = 0x452821e638d01377;
let PI2_1: u64 = 0xbe5466cf34e90c6c;
let PI2_2: u64 = 0xc0ac29b7c97c50dd;
let PI2_3: u64 = 0x3f84d5b5b5470917;

struct ahasher { buf: u64, pk: u64, ek0: u64, ek1: u64 }

fn ah_new() -> ahasher { ahasher { PI2_1, PI2_0, PI2_2, PI2_3 } }

// High 64 bits of a*b via 32-bit partial products (no u128 in Goose).
fn mulhi64(a: u64, b: u64) -> u64 {
    let al = a & 0xffffffff; let ah = a >> 32;
    let bl = b & 0xffffffff; let bh = b >> 32;
    let ll = al * bl; let lh = al * bh;
    let hl = ah * bl; let hh = ah * bh;
    let m1 = lh + hl;
    var c: u64 = 0;
    if m1 < lh { c += 1; }
    let m2 = m1 + (ll >> 32);
    if m2 < m1 { c += 1; }
    return hh + (m2 >> 32) + (c << 32);
}

// lo64 ^ hi64 of the 128-bit product (folded_multiply cfg in the crate).
fn folded_multiply(s: u64, by: u64) -> u64 { (s * by) ^ mulhi64(s, by) }

fn rotl64(x: u64, k: u64) -> u64 {
    if k == 0 { return x; }
    return (x << k) | (x >> (64 - k));
}

fn ah_update(h: ahasher&, v: u64) {
    h.buf = folded_multiply(v ^ h.buf, MULTIPLE);
}

fn ah_large_update(h: ahasher&, lo: u64, hi: u64) {
    let combined = folded_multiply(lo ^ h.ek0, hi ^ h.ek1);
    h.buf = rotl64((h.buf + h.pk) ^ combined, AH_ROT);
}

// Gather words the way std::hash_le64 does: a fixed-width sub-slice plus
// explicit byte-ORs, the shape the codegen folds into gs_ld64/gs_ld32
// (memcpy unaligned loads) instead of eight bounds-checked byte reads.
fn le64(d: const u8[:], i: i64) -> u64 {
    let c = d[i..i + 8];
    return c[0] | (c[1] as u64) << 8 | (c[2] as u64) << 16 | (c[3] as u64) << 24 |
        (c[4] as u64) << 32 | (c[5] as u64) << 40 | (c[6] as u64) << 48 | (c[7] as u64) << 56;
}
fn le32(d: const u8[:], i: i64) -> u64 {
    let c = d[i..i + 4];
    return c[0] | (c[1] as u64) << 8 | (c[2] as u64) << 16 | (c[3] as u64) << 24;
}
fn le16(d: const u8[:], i: i64) -> u64 {
    let c = d[i..i + 2];
    return c[0] | (c[1] as u64) << 8;
}

// Hasher::write(&[u8]): len premix, then tail-then-head large_updates.
fn ah_write(h: ahasher&, d: const u8[:]) {
    h.buf = (h.buf + (d.len as u64)) * MULTIPLE;
    let n = d.len;
    if n > 16 {
        ah_large_update(h, le64(d, n - 16), le64(d, n - 8));
        var i = 0;
        while n - i > 16 { ah_large_update(h, le64(d, i), le64(d, i + 8)); i += 16; }
    } else if n > 8 {
        ah_large_update(h, le64(d, 0), le64(d, n - 8));
    } else {
        var lo: u64 = 0; var hi: u64 = 0;
        if n >= 4 { lo = le32(d, 0); hi = le32(d, n - 4); }
        else if n >= 2 { lo = le16(d, 0); hi = d[n - 1]; }
        else if n == 1 { lo = d[0]; hi = lo; }
        ah_large_update(h, lo, hi);
    }
}

fn ah_write_u8(h: ahasher&, v: u8) { ah_update(h, v as u64); }
fn ah_write_u64(h: ahasher&, v: u64) { ah_update(h, v); }

fn ah_finish(h: const ahasher) -> u64 {
    return rotl64(folded_multiply(h.buf, h.pk), h.buf & 63);
}

// One-shots: native __uint128_t path by default, pure Goose kept for
// cross-verification (*_pure). Both are bit-exact with the crate.
fn ahash_u64_pure(v: u64) -> u64 { var h = ah_new(); ah_write_u64(h, v); return ah_finish(h); }
fn ahash_bytes_pure(d: const u8[:]) -> u64 { var h = ah_new(); ah_write(h, d); return ah_finish(h); }
fn ahash_str_pure(s: const u8[:]) -> u64 {
    var h = ah_new(); ah_write(h, s); ah_write_u8(h, 0xff); return ah_finish(h);
}
fn ahash_u64(v: u64) -> u64 { ahnative::ah_u64(v) }
fn ahash_bytes(d: const u8[:]) -> u64 { ahnative::ah_bytes(d) }
// str::hash == write(bytes) + write_u8(0xff), for String-keyed maps.
fn ahash_str(s: const u8[:]) -> u64 { ahnative::ah_str(s) }
