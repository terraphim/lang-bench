//! aHash 0.8.12's folded-multiply path and rustc-hash 2.1.3's FxHasher.

pub const AH_MULTIPLIER: u64 = 6_364_136_223_846_793_005;
pub const AH_PAD: u64 = 0x4528_21e6_38d0_1377;
pub const AH_BUFFER: u64 = 0xbe54_66cf_34e9_0c6c;
pub const AH_EXTRA0: u64 = 0xc0ac_29b7_c97c_50dd;
pub const AH_EXTRA1: u64 = 0x3f84_d5b5_b547_0917;
pub const FX_MULTIPLIER: u64 = 0xf135_7aea_2e62_a9c5;
pub const FX_SEED0: u64 = 0x243f_6a88_85a3_08d3;
pub const FX_SEED1: u64 = 0x1319_8a2e_0370_7344;
pub const FX_MIX_KEY: u64 = 0xa409_3822_299f_31d0;

/// XOR of the high and low halves of the 128-bit product.
#[inline]
pub fn folded_multiply(a: u64, b: u64) -> u64 {
    let product = (a as u128) * (b as u128);
    (product as u64) ^ ((product >> 64) as u64)
}

#[inline]
fn load_u64_le(src: &[u8], at: usize) -> u64 {
    (src[at] as u64)
        | ((src[at + 1] as u64) << 8)
        | ((src[at + 2] as u64) << 16)
        | ((src[at + 3] as u64) << 24)
        | ((src[at + 4] as u64) << 32)
        | ((src[at + 5] as u64) << 40)
        | ((src[at + 6] as u64) << 48)
        | ((src[at + 7] as u64) << 56)
}

#[inline]
fn load_u32_le(src: &[u8], at: usize) -> u64 {
    (src[at] as u64)
        | ((src[at + 1] as u64) << 8)
        | ((src[at + 2] as u64) << 16)
        | ((src[at + 3] as u64) << 24)
}

#[inline]
fn load_u16_le(src: &[u8], at: usize) -> u64 {
    (src[at] as u64) | ((src[at + 1] as u64) << 8)
}

#[inline]
pub fn ah_large_update(state: u64, lo: u64, hi: u64) -> u64 {
    let combined = folded_multiply(lo ^ AH_EXTRA0, hi ^ AH_EXTRA1);
    (state.wrapping_add(AH_PAD) ^ combined).rotate_left(23)
}

#[inline]
pub fn ah_finish(state: u64) -> u64 {
    folded_multiply(state, AH_PAD).rotate_left((state & 63) as u32)
}

/// aHash's state after `Hasher::write(src)`, before `finish`.
pub fn ah_bytes_state(src: &[u8]) -> u64 {
    let n = src.len();
    let mut state = AH_BUFFER.wrapping_add(n as u64).wrapping_mul(AH_MULTIPLIER);
    if n > 16 {
        state = ah_large_update(state, load_u64_le(src, n - 16), load_u64_le(src, n - 8));
        let mut i = 0;
        while i + 16 < n {
            state = ah_large_update(state, load_u64_le(src, i), load_u64_le(src, i + 8));
            i += 16;
        }
    } else if n > 8 {
        state = ah_large_update(state, load_u64_le(src, 0), load_u64_le(src, n - 8));
    } else {
        let mut lo = 0;
        let mut hi = 0;
        if n >= 4 {
            lo = load_u32_le(src, 0);
            hi = load_u32_le(src, n - 4);
        } else if n >= 2 {
            lo = load_u16_le(src, 0);
            hi = src[n - 1] as u64;
        } else if n == 1 {
            lo = src[0] as u64;
            hi = lo;
        }
        state = ah_large_update(state, lo, hi);
    }
    state
}

pub fn ahash_bytes(src: &[u8]) -> u64 {
    ah_finish(ah_bytes_state(src))
}

/// `write_u64` uses the scalar update rather than the byte-slice path.
pub fn ahash_u64(value: u64) -> u64 {
    ah_finish(folded_multiply(value ^ AH_BUFFER, AH_MULTIPLIER))
}

/// Rust's `Hash for str`: write the bytes, then a `0xff` terminator.
pub fn ahash_str(src: &[u8]) -> u64 {
    ah_finish(folded_multiply(ah_bytes_state(src) ^ 0xff, AH_MULTIPLIER))
}

/// FxHasher's state after `Hasher::write(src)`, before `finish`.
pub fn fx_bytes_state(src: &[u8]) -> u64 {
    let n = src.len();
    let mut left = FX_SEED0;
    let mut right = FX_SEED1;
    if n <= 16 {
        if n >= 8 {
            left ^= load_u64_le(src, 0);
            right ^= load_u64_le(src, n - 8);
        } else if n >= 4 {
            left ^= load_u32_le(src, 0);
            right ^= load_u32_le(src, n - 4);
        } else if n > 0 {
            left ^= src[0] as u64;
            right ^= ((src[n - 1] as u64) << 8) | (src[n / 2] as u64);
        }
    } else {
        let mut i = 0;
        while i + 16 < n {
            let x = load_u64_le(src, i);
            let y = load_u64_le(src, i + 8);
            let mixed = folded_multiply(left ^ x, FX_MIX_KEY ^ y);
            left = right;
            right = mixed;
            i += 16;
        }
        left ^= load_u64_le(src, n - 16);
        right ^= load_u64_le(src, n - 8);
    }
    folded_multiply(left, right) ^ (n as u64)
}

#[inline]
pub fn fx_finish(state: u64) -> u64 {
    state.wrapping_mul(FX_MULTIPLIER).rotate_left(26)
}

pub fn fxhash_bytes(src: &[u8]) -> u64 {
    fx_finish(fx_bytes_state(src))
}

/// The scalar update is `state * multiplier + value`; the initial state is zero.
pub fn fxhash_u64(value: u64) -> u64 {
    fx_finish(value)
}

pub fn fxhash_str(src: &[u8]) -> u64 {
    fx_finish(fx_bytes_state(src).wrapping_mul(FX_MULTIPLIER).wrapping_add(0xff))
}

pub fn ahash_batch(src: &[u8], lengths: &[usize]) -> u64 {
    let mut sink = 0;
    let mut start = 0;
    for &n in lengths {
        sink ^= ahash_bytes(&src[start..start + n]);
        start += n;
    }
    sink
}

pub fn fxhash_batch(src: &[u8], lengths: &[usize]) -> u64 {
    let mut sink = 0;
    let mut start = 0;
    for &n in lengths {
        sink ^= fxhash_bytes(&src[start..start + n]);
        start += n;
    }
    sink
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reference_byte_vectors_cover_every_length_path() {
        let bytes: Vec<u8> = (0..=32).collect();
        assert_eq!(ahash_bytes(b""), 0x6354_fdac_89c6_6b55);
        assert_eq!(ahash_bytes(b"a"), 0x95ae_82a4_0cab_b40c);
        assert_eq!(ahash_bytes(b"abcd"), 0x3367_efad_0424_f968);
        assert_eq!(ahash_bytes(b"abcdefghi"), 0xaf53_6179_5d4b_7efd);
        assert_eq!(ahash_bytes(&bytes[..16]), 0xaefc_b557_f8a9_c5c5);
        assert_eq!(ahash_bytes(&bytes[..17]), 0x6d85_4b38_dac6_66cf);
        assert_eq!(fxhash_bytes(b""), 0xf456_d268_76d7_2d91);
        assert_eq!(fxhash_bytes(b"a"), 0xbd8e_8067_b4be_2f50);
        assert_eq!(fxhash_bytes(b"abcd"), 0x129d_90d0_160e_c9ca);
        assert_eq!(fxhash_bytes(&bytes[..17]), 0x1562_c3ee_cc9a_6631);
    }

    #[test]
    fn scalar_and_string_writes_match_the_crates() {
        assert_eq!(ahash_u64(0), 0x8f1f_401c_fb78_3995);
        assert_eq!(ahash_u64(1), 0xa212_58d0_88c8_7a13);
        assert_eq!(fxhash_u64(0), 0);
        assert_eq!(fxhash_u64(1), 0xa8b9_8aa7_17c4_d5eb);
        assert_eq!(ahash_str(b""), 0x18df_c837_b373_a2fc);
        assert_eq!(fxhash_str(b""), 0xc15c_6362_31f9_c328);
        assert_eq!(ahash_str(b"abc"), 0x30c2_fca2_d110_c36a);
        assert_eq!(fxhash_str(b"abc"), 0x4698_4880_e150_7cc2);
    }
}
