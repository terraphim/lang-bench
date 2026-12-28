/* ahocorasick_c.c -- the native part of the ahocorasick package
 * (ahocorasick.build): the ac_scan hot loop, same machine blob and same
 * emission order as the Goose code (state outputs, then zero-width
 * patterns, at each end position). Premultiplied-state transitions make
 * each byte one table read.
 *
 * ABI (goose spec 7.10): const i64[:] and const u8[:] cross as
 * { data, len }; the i64[:] out slice hands C its data pointer directly,
 * so pairs land in the caller's storage. */
#include <stdint.h>
#include "goose.h"

typedef struct { const int64_t *data; int64_t len; } sl_i64;
typedef struct { int64_t *data; int64_t len; } sl_i64_mut;
typedef struct { const uint8_t *data; int64_t len; } sl_bytes;

/* Emit at most cap/2 (pos, pat) pairs; always returns the full count so a
 * short buffer can be sized and retried. Order matches ac_scan exactly:
 * at position 0 all zero-width patterns, then per byte the destination
 * state's outputs (op0/pio/plo regions), then the zero-width hits. */
int64_t ac_native_scan(sl_i64 m, sl_bytes t, sl_i64_mut out) {
    const int64_t *b = m.data;
    int64_t npat = b[2];
    int ci = (int)(b[4] & 1);
    int64_t go = b[5], oof = b[7], ocnt = b[8], op0 = b[9], pio = b[10], plo = b[11];
    /* Zero-width patterns once, like ac_zero_pats: report at every
     * position, so precompute the pattern list. */
    int64_t zp[4096];
    int64_t nzp = 0;
    for (int64_t p = 0; p < npat; p++)
        if (b[plo + p] == 0) {
            if (nzp == 4096) return -2;   /* caller falls back to the pure scan */
            zp[nzp++] = b[pio + p];
        }
    int64_t cnt = 0;
    #define EMIT(pos, pat) do { if (2 * cnt + 1 < out.len) { \
        out.data[2 * cnt] = (pos); out.data[2 * cnt + 1] = (pat); } cnt++; } while (0)
    for (int64_t z = 0; z < nzp; z++) EMIT(0, zp[z]);
    int64_t s = 0;
    for (int64_t i = 0; i < t.len; i++) {
        int64_t c = t.data[i];
        if (ci && c >= 'A' && c <= 'Z') c += 32;
        s = b[go + s + c];                     /* premultiplied dest */
        int64_t en = i + 1;
        int64_t r = s / 256;
        int64_t a = b[oof + r];
        for (int64_t j = 0; j < b[ocnt + r]; j++) {
            int64_t p = b[op0 + a + j];
            EMIT(en - b[plo + p], b[pio + p]);
        }
        for (int64_t z = 0; z < nzp; z++) EMIT(en, zp[z]);
    }
    return cnt;
    #undef EMIT
}

/* Packed-table scan: transitions via byte classes (ac_finish packs
   dest*ncls into t2). Same emission order as ac_native_scan. */
int64_t ac_native_scan_packed(sl_i64 m, sl_bytes t, sl_i64_mut out) {
    const int64_t *b = m.data;
    if (m.len < 16 || b[0] != 1162101057LL) return -1;
    int64_t npat = b[2];
    int ci = (int)(b[4] & 1);
    int64_t oof = b[7], ocnt = b[8], op0 = b[9], pio = b[10], plo = b[11];
    int64_t clso = b[12], ncls = b[13], t2o = b[14];
    int64_t zp[4096];
    int64_t nzp = 0;
    for (int64_t p = 0; p < npat; p++)
        if (b[plo + p] == 0) {
            if (nzp == 4096) return -2;
            zp[nzp++] = b[pio + p];
        }
    int64_t cnt = 0;
    #define EMIT(pos, pat) do { if (2 * cnt + 1 < out.len) { \
        out.data[2 * cnt] = (pos); out.data[2 * cnt + 1] = (pat); } cnt++; } while (0)
    for (int64_t z = 0; z < nzp; z++) EMIT(0, zp[z]);
    int64_t s = 0;
    for (int64_t i = 0; i < t.len; i++) {
        int64_t c = t.data[i];
        if (ci && c >= 'A' && c <= 'Z') c += 32;
        s = b[t2o + s + b[clso + c]];          /* packed transition */
        int64_t en = i + 1;
        int64_t r = s / ncls;
        int64_t a = b[oof + r];
        for (int64_t j = 0; j < b[ocnt + r]; j++) {
            int64_t p = b[op0 + a + j];
            EMIT(en - b[plo + p], b[pio + p]);
        }
        for (int64_t z = 0; z < nzp; z++) EMIT(en, zp[z]);
    }
    return cnt;
    #undef EMIT
}
