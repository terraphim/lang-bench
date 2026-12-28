// Native part (ahashmap_c.c, ahashmap.build): __uint128_t folded multiply
// and unaligned loads for the same ahash/fxhash algorithms. The pure
// Goose paths stay as *_pure for cross-verification in test_hash.
namespace ahnative;

extern fn ah_bytes(d: const u8[:]) -> u64 = "ah_native_bytes";
extern fn ah_u64(v: u64) -> u64 = "ah_native_u64";
extern fn ah_str(s: const u8[:]) -> u64 = "ah_native_str";
extern fn fx_bytes(d: const u8[:]) -> u64 = "fx_native_bytes";
extern fn fx_u64(v: u64) -> u64 = "fx_native_u64";
extern fn fx_str(s: const u8[:]) -> u64 = "fx_native_str";
// Batch variants: XOR-folded sink over a whole slice in one call.
extern fn ah_u64s(vals: const i64[:]) -> u64 = "ah_native_u64s";
extern fn fx_u64s(vals: const i64[:]) -> u64 = "fx_native_u64s";
extern fn ah_bbytes(buf: const u8[:], lens: const i64[:]) -> u64 = "ah_native_bytes_batch";
extern fn fx_bbytes(buf: const u8[:], lens: const i64[:]) -> u64 = "fx_native_bytes_batch";
