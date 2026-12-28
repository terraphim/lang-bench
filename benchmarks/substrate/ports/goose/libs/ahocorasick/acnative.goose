// Native part (ahocorasick_c.c): the ac_scan hot loop in C. Callers pass
// a preallocated i64[:]; the call returns the hit count and fills
// (pos, pat) pairs for the first out.len/2 of them.
namespace acnative;

extern fn scan(m: const i64[:], text: const u8[:], out: i64[:]) -> i64 = "ac_native_scan";
extern fn scan_packed(m: const i64[:], text: const u8[:], out: i64[:]) -> i64 = "ac_native_scan_packed";
