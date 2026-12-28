// Native bm64_get (bbtree_c.c): descend + leaf scan in C. Returns the
// value and writes 1/0 to found — the i64? API can't be fabricated from
// a value copy, so the hot path uses this raw form directly.
namespace bn64;

extern fn get(m: const i64[:], k: i64, found: i64&) -> i64 = "b64_native_get";
// Batch get: keys[i] -> out[i], found[i] flags. One call, interleaved lanes.
extern fn get_batch(m: const i64[:], keys: const i64[:], out: i64[:], found: u8[:], n: i64) -> i64 = "b64_native_get_batch";
