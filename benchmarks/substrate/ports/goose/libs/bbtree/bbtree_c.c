/* bbtree_c.c -- the native part of the bbtree package: bm64_get's
 * descend + leaf scan in C over the flat i64 blob (bmap64.goose).
 * Layout mirror: node i at HDR + i*STRIDE; [0]=leaf [1]=cnt [2]=next
 * [3]=prev [4]=parent [5..68]=keys; leaf vals [69..132], interior
 * children [69..133]. */
#include <stdint.h>
#include "goose.h"

typedef struct { const int64_t *data; int64_t len; } sl_i64;

#define B64_MAGIC 0x626d3634LL
#define HDR 8
#define STRIDE 38

int64_t b64_native_get(sl_i64 m, int64_t k, int64_t *found) {
    const int64_t *b = m.data;
    if (m.len < HDR || b[0] != B64_MAGIC) return -1;
    int64_t s = b[3];
    int64_t r = HDR + s * STRIDE;
    while (b[r] == 0) {
        int64_t i = 0;
        while (i < b[r + 1] && b[r + 5 + i] <= k) i++;
        s = b[r + 21 + i];
        r = HDR + s * STRIDE;
    }
    int64_t i = 0;
    while (i < b[r + 1] && b[r + 5 + i] < k) i++;
    if (i < b[r + 1] && b[r + 5 + i] == k) { *found = 1; return b[r + 21 + i]; }
    *found = 0;
    return 0;
}

/* Batch get: descend all keys one level at a time so the memory system
   overlaps the per-level dependent loads of every lane (the batch-lane
   pattern; no explicit prefetch -- the overlap itself hides latency). */
#define LANES 16
typedef struct { int64_t *data; int64_t len; } sl_i64_mut;
typedef struct { uint8_t *data; int64_t len; } sl_u8_mut;

int64_t b64_native_get_batch(sl_i64 m, sl_i64 keys, sl_i64_mut out,
                             sl_u8_mut found, int64_t n) {
    const int64_t *b = m.data;
    if (m.len < HDR || b[0] != B64_MAGIC) { for (int64_t i = 0; i < n; i++) found.data[i] = 0; return 0; }
    for (int64_t base = 0; base < n; base += LANES) {
        int64_t nlanes = n - base < LANES ? n - base : LANES;
        int64_t st[LANES];
        for (int64_t i = 0; i < nlanes; i++) st[i] = b[3];
        int64_t live = nlanes;
        while (live > 0) {
            live = 0;
            for (int64_t i = 0; i < nlanes; i++) {
                int64_t s = st[i];
                if (s < 0) continue;
                int64_t r = HDR + s * STRIDE;
                if (b[r] == 0) {              /* interior: one level */
                    int64_t k = keys.data[base + i];
                    int64_t x = 0;
                    while (x < b[r + 1] && b[r + 5 + x] <= k) x++;
                    st[i] = b[r + 21 + x];
                    live++;
                } else {                       /* leaf: scan now */
                    int64_t k = keys.data[base + i];
                    int64_t x = 0;
                    while (x < b[r + 1] && b[r + 5 + x] < k) x++;
                    if (x < b[r + 1] && b[r + 5 + x] == k) {
                        out.data[base + i] = b[r + 21 + x]; found.data[base + i] = 1;
                    } else { found.data[base + i] = 0; }
                    st[i] = -1;
                }
            }
        }
    }
    return n;
}
