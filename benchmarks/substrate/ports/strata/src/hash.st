// aHash 0.8.12 (fallback, RandomState::with_seeds(0, 0, 0, 0)) and
// rustc-hash 2.1.3 FxHasher over byte slices, ported from bench/v/hash.v.
// Constants are written in decimal: Strata has no hex literals.

// Each constant is built from 32-bit halves: a literal of 2^62 or more is
// an arbitrary-precision Int, parsed from text each time it is evaluated.
fn ah_multiplier() -> U64 { u64_of(1481765933, 1284865837) }  // 0x5851f42d4c957f2d
fn ah_pad() -> U64 { u64_of(1160258022, 953160567) }  // 0x452821e638d01377
fn ah_buffer() -> U64 { u64_of(3193202383, 887688300) }  // 0xbe5466cf34e90c6c
fn ah_extra0() -> U64 { u64_of(3232508343, 3380367581) }  // 0xc0ac29b7c97c50dd
fn ah_extra1() -> U64 { u64_of(1065670069, 3041331479) }  // 0x3f84d5b5b5470917
fn fx_multiplier() -> U64 { u64_of(4046813930, 778217925) }  // 0xf1357aea2e62a9c5
fn fx_seed0() -> U64 { u64_of(608135816, 2242054355) }  // 0x243f6a8885a308d3
fn fx_seed1() -> U64 { u64_of(320440878, 57701188) }  // 0x13198a2e03707344
fn fx_mix_key() -> U64 { u64_of(2752067618, 698298832) }  // 0xa4093822299f31d0

fn u64_of(hi: U64, lo: U64) -> U64 { (hi << 32) | lo }

/// The high 64 bits of the 128-bit product, from 32-bit limbs: Strata has
/// no U128 and no multiply-high builtin.
fn mul_hi(a: U64, b: U64) -> U64 {
  let m: U64 = 4294967295
  a_lo := a & m
  a_hi := a >> 32
  b_lo := b & m
  b_hi := b >> 32
  ll := a_lo * b_lo
  lh := a_lo * b_hi
  hl := a_hi * b_lo
  hh := a_hi * b_hi
  cross := (ll >> 32) + (lh & m) + hl
  hh + (lh >> 32) + (cross >> 32)
}

fn folded_multiply(a: U64, b: U64) -> U64 {
  mul_hi(a, b) ^ (a * b)
}

// The keys are read as little-endian words: byte k of the data is bits
// 8 * (k % 8) .. of w[k / 8], and w has one spare word past the last byte,
// so an unaligned 8-byte load is two aligned word reads and two shifts.
// A U64 shift by 64 or more gives 0, which covers the aligned case.

fn load_le64(w: Packed[U64], k: Int) -> U64 {
  q := k >> 3
  sh := ((k & 7) * 8).wrap_u64()
  (w[q] >> sh) | (w[q + 1] << (64 - sh))
}

fn load_le32(w: Packed[U64], k: Int) -> U64 {
  load_le64(w, k) & 4294967295
}

fn load_le16(w: Packed[U64], k: Int) -> U64 {
  load_le64(w, k) & 65535
}

fn byte64(w: Packed[U64], k: Int) -> U64 {
  load_le64(w, k) & 255
}

fn ah_large_update(state: U64, lo: U64, hi: U64) -> U64 {
  combined := folded_multiply(lo ^ ah_extra0(), hi ^ ah_extra1())
  rotate_left((state + ah_pad()) ^ combined, 23)
}

fn ah_finish(state: U64) -> U64 {
  rotate_left(folded_multiply(state, ah_pad()), (state & 63).to_int())
}

/// The key is d[s .. s + n].
fn ah_bytes_state(d: Packed[U64], s: Int, n: Int) -> U64 {
  mut state := (ah_buffer() + n.wrap_u64()) * ah_multiplier()
  if n > 16 {
    state = ah_large_update(state, load_le64(d, s + n - 16), load_le64(d, s + n - 8))
    mut i := 0
    while i + 16 < n {
      state = ah_large_update(state, load_le64(d, s + i), load_le64(d, s + i + 8))
      i += 16
    }
  } else if n > 8 {
    state = ah_large_update(state, load_le64(d, s), load_le64(d, s + n - 8))
  } else if n >= 4 {
    state = ah_large_update(state, load_le32(d, s), load_le32(d, s + n - 4))
  } else if n >= 2 {
    state = ah_large_update(state, load_le16(d, s), byte64(d, s + n - 1))
  } else if n == 1 {
    state = ah_large_update(state, byte64(d, s), byte64(d, s))
  } else {
    state = ah_large_update(state, 0, 0)
  }
  state
}

/// rustc-hash 2.1.3 folds byte slices into two lanes before adding the
/// result to the FxHasher state (which starts at zero).
fn fx_bytes_state(d: Packed[U64], s: Int, n: Int) -> U64 {
  mut left := fx_seed0()
  mut right := fx_seed1()
  if n <= 16 {
    if n >= 8 {
      left = left ^ load_le64(d, s)
      right = right ^ load_le64(d, s + n - 8)
    } else if n >= 4 {
      left = left ^ load_le32(d, s)
      right = right ^ load_le32(d, s + n - 4)
    } else if n > 0 {
      left = left ^ byte64(d, s)
      right = right ^ ((byte64(d, s + n - 1) << 8) | byte64(d, s + n / 2))
    }
  } else {
    mut i := 0
    while i + 16 < n {
      x := load_le64(d, s + i)
      y := load_le64(d, s + i + 8)
      mixed := folded_multiply(left ^ x, fx_mix_key() ^ y)
      left = right
      right = mixed
      i += 16
    }
    left = left ^ load_le64(d, s + n - 16)
    right = right ^ load_le64(d, s + n - 8)
  }
  (folded_multiply(left, right) ^ n.wrap_u64()) * fx_multiplier()
}

/// Lengths describe consecutive keys in the first `total` bytes of d.
fn ahash_batch(d: Packed[U64], total: Int, lengths: List[Int]) -> Result[U64, String] {
  mut sink: U64 = 0
  mut start := 0
  for n in lengths {
    if n < 0 || n > total - start {
      return Err("invalid key length in aHash batch")
    }
    sink = sink ^ ah_finish(ah_bytes_state(d, start, n))
    start += n
  }
  if start != total {
    return Err("aHash batch lengths leave unconsumed input")
  }
  Ok(sink)
}

fn fxhash_batch(d: Packed[U64], total: Int, lengths: List[Int]) -> Result[U64, String] {
  mut sink: U64 = 0
  mut start := 0
  for n in lengths {
    if n < 0 || n > total - start {
      return Err("invalid key length in FxHash batch")
    }
    sink = sink ^ rotate_left(fx_bytes_state(d, start, n), 26)
    start += n
  }
  if start != total {
    return Err("FxHash batch lengths leave unconsumed input")
  }
  Ok(sink)
}
