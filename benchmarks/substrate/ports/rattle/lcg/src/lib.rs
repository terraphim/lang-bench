//! Deterministic pseudo-words and the shared linear congruential generator.

pub const LCG_MUL: u64 = 6_364_136_223_846_793_005;
pub const LCG_INC: u64 = 1_442_695_040_888_963_407;

pub struct Lcg(pub u64);

impl Lcg {
    #[inline]
    pub fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_mul(LCG_MUL).wrapping_add(LCG_INC);
        self.0 >> 11
    }
}

/// Appends the deterministic lower-case pseudo-word for `seed` to `bytes`.
pub fn append_word(seed: u64, len: usize, seed_mul: u64, bytes: &mut Vec<u8>) {
    let mut rng = Lcg(seed.wrapping_mul(seed_mul));
    for _ in 0..len {
        bytes.push(b'a' + (rng.next() % 26) as u8);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn first_values_are_stable() {
        let mut rng = Lcg(7);
        assert_eq!(rng.next(), 4_442_461_162_303_423);
        assert_eq!(rng.0, 9_098_160_460_397_411_210);
    }

    #[test]
    fn words_depend_only_on_their_seed() {
        let mut a = Vec::new();
        let mut b = Vec::new();
        append_word(19, 15, 2_654_435_761, &mut a);
        append_word(19, 15, 2_654_435_761, &mut b);
        assert_eq!(a, b);
        assert_eq!(a.len(), 15);
        assert!(a.iter().all(|&byte| byte.is_ascii_lowercase()));
    }
}
