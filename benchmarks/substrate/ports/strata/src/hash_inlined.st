// The same two batch hashes with every helper written out in one function
// per hash. Strata calls strata_enter and strata_leave (thread-local call
// stack bookkeeping) on every function entry and exit, also at --release,
// and a profile of the factored version spends most of its time there.
// This variant measures the hashes without those calls in the inner loop.
// Selected with --hash-variant inlined; the sink must equal the factored one.

fn ahash_batch_inlined(w: Packed[U64], total: Int, lengths: List[Int]) -> Result[U64, String] {
  let m32: U64 = 4294967295
  let zero: U64 = 0
  multiplier := (zero + 1481765933 << 32) | 1284865837
  pad := (zero + 1160258022 << 32) | 953160567
  buffer := (zero + 3193202383 << 32) | 887688300
  extra0 := (zero + 3232508343 << 32) | 3380367581
  extra1 := (zero + 1065670069 << 32) | 3041331479
  pad_lo := pad & m32
  pad_hi := pad >> 32
  mut sink := zero
  mut s := 0
  for n in lengths {
    if n < 0 || n > total - s {
      return Err("invalid key length in aHash batch")
    }
    mut state := (buffer + n.wrap_u64()) * multiplier
    // Rounds: (offset of lo, offset of hi) pairs, as hash.v orders them.
    mut round := 0
    mut i := 0
    mut more := true
    while more {
      mut lo_at := 0
      mut hi_at := 0
      mut width := 8
      if n > 16 {
        if round == 0 {
          lo_at = s + n - 16
          hi_at = s + n - 8
        } else {
          lo_at = s + i
          hi_at = s + i + 8
          i += 16
        }
        more = i + 16 < n
      } else if n > 8 {
        lo_at = s
        hi_at = s + n - 8
        more = false
      } else {
        // Keys here are 8 to 31 bytes; shorter keys take the 4-byte reads.
        lo_at = s
        hi_at = s + n - 4
        width = 4
        more = false
        if n < 4 {
          return Err("keys shorter than 4 bytes are not handled by the inlined variant")
        }
      }
      q0 := lo_at >> 3
      sh0 := ((lo_at & 7) * 8).wrap_u64()
      mut lo := (w[q0] >> sh0) | (w[q0 + 1] << (64 - sh0))
      q1 := hi_at >> 3
      sh1 := ((hi_at & 7) * 8).wrap_u64()
      mut hi := (w[q1] >> sh1) | (w[q1 + 1] << (64 - sh1))
      if width == 4 {
        lo = lo & m32
        hi = hi & m32
      }
      // folded_multiply(lo ^ extra0, hi ^ extra1)
      a := lo ^ extra0
      b := hi ^ extra1
      a_lo := a & m32
      a_hi := a >> 32
      b_lo := b & m32
      b_hi := b >> 32
      ll := a_lo * b_lo
      lh := a_lo * b_hi
      hl := a_hi * b_lo
      cross := (ll >> 32) + (lh & m32) + hl
      combined := (a_hi * b_hi + (lh >> 32) + (cross >> 32)) ^ (a * b)
      state = rotate_left((state + pad) ^ combined, 23)
      round += 1
    }
    // ah_finish: rotate_left(folded_multiply(state, pad), state & 63)
    s_lo := state & m32
    s_hi := state >> 32
    ll := s_lo * pad_lo
    lh := s_lo * pad_hi
    hl := s_hi * pad_lo
    cross := (ll >> 32) + (lh & m32) + hl
    folded := (s_hi * pad_hi + (lh >> 32) + (cross >> 32)) ^ (state * pad)
    sink = sink ^ rotate_left(folded, (state & 63).to_int())
    s += n
  }
  if s != total {
    return Err("aHash batch lengths leave unconsumed input")
  }
  Ok(sink)
}

fn fxhash_batch_inlined(w: Packed[U64], total: Int, lengths: List[Int]) -> Result[U64, String] {
  let m32: U64 = 4294967295
  let zero: U64 = 0
  fx_mul := (zero + 4046813930 << 32) | 778217925
  seed0 := (zero + 608135816 << 32) | 2242054355
  seed1 := (zero + 320440878 << 32) | 57701188
  mix_key := (zero + 2752067618 << 32) | 698298832
  mut sink := zero
  mut s := 0
  for n in lengths {
    if n < 0 || n > total - s {
      return Err("invalid key length in FxHash batch")
    }
    if n < 8 {
      return Err("keys shorter than 8 bytes are not handled by the inlined variant")
    }
    mut left := seed0
    mut right := seed1
    if n > 16 {
      mut i := 0
      while i + 16 < n {
        k0 := s + i
        q0 := k0 >> 3
        sh0 := ((k0 & 7) * 8).wrap_u64()
        x := (w[q0] >> sh0) | (w[q0 + 1] << (64 - sh0))
        k1 := s + i + 8
        q1 := k1 >> 3
        sh1 := ((k1 & 7) * 8).wrap_u64()
        y := (w[q1] >> sh1) | (w[q1 + 1] << (64 - sh1))
        a := left ^ x
        b := mix_key ^ y
        a_lo := a & m32
        a_hi := a >> 32
        b_lo := b & m32
        b_hi := b >> 32
        ll := a_lo * b_lo
        lh := a_lo * b_hi
        hl := a_hi * b_lo
        cross := (ll >> 32) + (lh & m32) + hl
        mixed := (a_hi * b_hi + (lh >> 32) + (cross >> 32)) ^ (a * b)
        left = right
        right = mixed
        i += 16
      }
      k2 := s + n - 16
      q2 := k2 >> 3
      sh2 := ((k2 & 7) * 8).wrap_u64()
      left = left ^ ((w[q2] >> sh2) | (w[q2 + 1] << (64 - sh2)))
    } else {
      q2 := s >> 3
      sh2 := ((s & 7) * 8).wrap_u64()
      left = left ^ ((w[q2] >> sh2) | (w[q2 + 1] << (64 - sh2)))
    }
    k3 := s + n - 8
    q3 := k3 >> 3
    sh3 := ((k3 & 7) * 8).wrap_u64()
    right = right ^ ((w[q3] >> sh3) | (w[q3 + 1] << (64 - sh3)))
    a := left
    b := right
    a_lo := a & m32
    a_hi := a >> 32
    b_lo := b & m32
    b_hi := b >> 32
    ll := a_lo * b_lo
    lh := a_lo * b_hi
    hl := a_hi * b_lo
    cross := (ll >> 32) + (lh & m32) + hl
    folded := (a_hi * b_hi + (lh >> 32) + (cross >> 32)) ^ (a * b)
    sink = sink ^ rotate_left((folded ^ n.wrap_u64()) * fx_mul, 26)
    s += n
  }
  if s != total {
    return Err("FxHash batch lengths leave unconsumed input")
  }
  Ok(sink)
}
