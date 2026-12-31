// Short uses of the Rust standard library, as in our Rust reference.
// README.md has the output of rustc and of Dewdrop 0.8.0.
use std::collections::BTreeMap;

struct Lcg(u64);

impl Lcg {
    fn next(&mut self) -> u64 {
        self.0 = self
            .0
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        self.0 >> 33
    }
}

// The reference makes its words and keys in this way.
fn word(seed: u64) -> Vec<u8> {
    let mut g = Lcg(seed);
    (0..4).map(|_| b'a' + (g.next() % 26) as u8).collect()
}

// The same code, with a name and a type for the result.
fn named(seed: u64) -> Vec<u8> {
    let mut g = Lcg(seed);
    let v: Vec<u8> = (0..4).map(|_| b'a' + (g.next() % 26) as u8).collect();
    v
}

// The reference reads its seeds in this way.
fn env_u64(k: &str, d: u64) -> u64 {
    std::env::var(k).ok().map(|v| v.parse().unwrap()).unwrap_or(d)
}

fn main() {
    let text = String::from("9");
    let nine: u64 = text.parse().unwrap();
    println!("seed {} parse {}", env_u64("NAME_THAT_IS_NOT_SET", 5), nine);

    let w = word(7);
    println!("word {} {} {} {}", w[0], w[1], w[2], w[3]);
    let w = named(7);
    println!("named {} {} {} {}", w[0], w[1], w[2], w[3]);

    // An ordered map: its length, a lookup and a walk.
    let mut m: BTreeMap<i64, u64> = BTreeMap::new();
    m.insert(3, 30);
    m.insert(1, 10);
    m.insert(2, 20);
    println!("map {} {}", m.len(), *m.get(&2).unwrap());
    let mut steps = 0;
    let mut sum = 0u64;
    for (k, x) in &m {
        steps += 1;
        sum += (*k as u64) ^ *x;
    }
    println!("walk {} {}", steps, sum);

    // A walk over a vector, as a control.
    let mut steps = 0;
    for _ in &w {
        steps += 1;
    }
    println!("vec walk {}", steps);
}
