/* ahashmap_c.c -- the native part of the ahashmap package (ahashmap.build):
 * ahash 0.8.12 fallback and rustc-hash 2.1.3 FxHasher, bit-exact with the
 * Rust crates. The Goose port (ahash.goose/fxhash.goose) emulates the
 * 128-bit folded multiply with 32-bit partial products; here __uint128_t
 * does it in one multiply, and the word gathers are real unaligned loads.
 *
 * ABI (goose spec 7.10): `const u8[:]` crosses as { data, len }. */
#include <stdint.h>
#include <string.h>
#include "goose.h"

typedef struct { const uint8_t *data; int64_t len; } sl_bytes;
typedef struct { const int64_t *data; int64_t len; } sl_i64;

static uint64_t ld64(const uint8_t *p) { uint64_t v; memcpy(&v, p, 8); return v; }
static uint64_t ld32(const uint8_t *p) { uint32_t v; memcpy(&v, p, 4); return v; }
static uint64_t ld16(const uint8_t *p) { uint16_t v; memcpy(&v, p, 2); return v; }
static uint64_t rotl(uint64_t x, uint64_t k) { return (x << k) | (x >> (64 - k)); }
static uint64_t foldmul(uint64_t x, uint64_t y) {
    __uint128_t p = (__uint128_t)x * y;
    return (uint64_t)p ^ (uint64_t)(p >> 64);
}

/* ---- ahash 0.8.12 fallback, with_seeds(0,0,0,0) => keys = PI2 ---- */
#define AH_MUL 6364136223846793005ULL
#define AH_ROT 23
static const uint64_t PK  = 0x452821e638d01377ULL;   /* k0: pad   */
static const uint64_t BUF = 0xbe5466cf34e90c6cULL;   /* k1: buf   */
static const uint64_t EK0 = 0xc0ac29b7c97c50ddULL;   /* k2        */
static const uint64_t EK1 = 0x3f84d5b5b5470917ULL;   /* k3        */

typedef struct { uint64_t buf, pk, ek0, ek1; } ahasher_t;

static void ah_large(ahasher_t *h, uint64_t lo, uint64_t hi) {
    uint64_t combined = foldmul(lo ^ h->ek0, hi ^ h->ek1);
    h->buf = rotl((h->buf + h->pk) ^ combined, AH_ROT);
}
static void ah_write(ahasher_t *h, const uint8_t *d, int64_t n) {
    h->buf = (h->buf + (uint64_t)n) * AH_MUL;
    if (n > 16) {
        ah_large(h, ld64(d + n - 16), ld64(d + n - 8));
        int64_t i = 0;
        while (n - i > 16) { ah_large(h, ld64(d + i), ld64(d + i + 8)); i += 16; }
    } else if (n > 8) {
        ah_large(h, ld64(d), ld64(d + n - 8));
    } else {
        uint64_t lo = 0, hi = 0;
        if (n >= 4)      { lo = ld32(d); hi = ld32(d + n - 4); }
        else if (n >= 2) { lo = ld16(d); hi = d[n - 1]; }
        else if (n == 1) { lo = d[0]; hi = lo; }
        ah_large(h, lo, hi);
    }
}
static uint64_t ah_finish(const ahasher_t *h) {
    return rotl(foldmul(h->buf, h->pk), h->buf & 63);
}

uint64_t ah_native_bytes(sl_bytes d) {
    ahasher_t h = { BUF, PK, EK0, EK1 };
    ah_write(&h, d.data, d.len);
    return ah_finish(&h);
}
uint64_t ah_native_u64(uint64_t v) {
    ahasher_t h = { BUF, PK, EK0, EK1 };
    h.buf = foldmul(v ^ h.buf, AH_MUL);
    return ah_finish(&h);
}
uint64_t ah_native_str(sl_bytes d) {
    ahasher_t h = { BUF, PK, EK0, EK1 };
    ah_write(&h, d.data, d.len);
    h.buf = foldmul(0xffULL ^ h.buf, AH_MUL);   /* write_u8(0xff) */
    return ah_finish(&h);
}

/* ---- rustc-hash 2.1.3 FxHasher (64-bit) ---- */
#define FX_K 0xf1357aea2e62a9c5ULL
static const uint64_t SEED1 = 0x243f6a8885a308d3ULL;
static const uint64_t SEED2 = 0x13198a2e03707344ULL;
static const uint64_t PTZC  = 0xa4093822299f31d0ULL;

static uint64_t fx_hash_bytes(const uint8_t *d, int64_t n) {
    uint64_t s0 = SEED1, s1 = SEED2;
    if (n <= 16) {
        if (n >= 8)      { s0 ^= ld64(d); s1 ^= ld64(d + n - 8); }
        else if (n >= 4) { s0 ^= ld32(d); s1 ^= ld32(d + n - 4); }
        else if (n > 0)  { s0 ^= d[0];    s1 ^= ((uint64_t)d[n - 1] << 8) | d[n / 2]; }
    } else {
        int64_t i = 0;
        while (i + 16 <= n - 1) {
            uint64_t t = foldmul(s0 ^ ld64(d + i), PTZC ^ ld64(d + i + 8));
            s0 = s1; s1 = t; i += 16;
        }
        s0 ^= ld64(d + n - 16); s1 ^= ld64(d + n - 8);
    }
    return foldmul(s0, s1) ^ (uint64_t)n;
}
uint64_t fx_native_bytes(sl_bytes d) {
    uint64_t h = fx_hash_bytes(d.data, d.len) * FX_K;
    return rotl(h, 26);
}
uint64_t fx_native_u64(uint64_t v) { return rotl(v * FX_K, 26); }
uint64_t fx_native_str(sl_bytes d) {
    uint64_t h = fx_hash_bytes(d.data, d.len) * FX_K;
    h = (h + 0xffULL) * FX_K;
    return rotl(h, 26);
}

/* Batch hashing: one call for a whole key set, returning the XOR-folded
   sink -- amortises the per-key ABI cost that dominates single calls.
   Byte keys arrive flattened: buf holds every key concatenated, lens
   holds one length each. */
uint64_t ah_native_u64s(sl_i64 vals) {
    uint64_t sink = 0;
    for (int64_t i = 0; i < vals.len; i++) {
        ahasher_t h = { BUF, PK, EK0, EK1 };
        h.buf = foldmul((uint64_t)vals.data[i] ^ h.buf, AH_MUL);
        sink ^= ah_finish(&h);
    }
    return sink;
}
uint64_t fx_native_u64s(sl_i64 vals) {
    uint64_t sink = 0;
    for (int64_t i = 0; i < vals.len; i++)
        sink ^= rotl((uint64_t)vals.data[i] * FX_K, 26);
    return sink;
}

uint64_t ah_native_bytes_batch(sl_bytes buf, sl_i64 lens) {
    uint64_t sink = 0;
    int64_t off = 0;
    for (int64_t i = 0; i < lens.len; i++) {
        ahasher_t h = { BUF, PK, EK0, EK1 };
        ah_write(&h, buf.data + off, lens.data[i]);
        sink ^= ah_finish(&h);
        off += lens.data[i];
    }
    return sink;
}
uint64_t fx_native_bytes_batch(sl_bytes buf, sl_i64 lens) {
    uint64_t sink = 0;
    int64_t off = 0;
    for (int64_t i = 0; i < lens.len; i++) {
        uint64_t h = fx_hash_bytes(buf.data + off, lens.data[i]) * FX_K;
        sink ^= rotl(h, 26);
        off += lens.data[i];
    }
    return sink;
}
