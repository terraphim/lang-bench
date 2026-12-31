// Variants of the lines of check.rs that go wrong. They show where each fault
// starts and stops. README.md has the output of rustc and of Dewdrop 0.8.0.
use std::collections::BTreeMap;

fn plain_u64(n: u64) -> Vec<u64> {
    (0..4).map(|i| n + i).collect()
}

fn plain_u8(n: u64) -> Vec<u8> {
    (0..4).map(|i| (n + i) as u8).collect()
}

// The closure changes a local variable of the function.
fn count_u8(n: u8) -> Vec<u8> {
    let mut c = n;
    (0..4)
        .map(|_| {
            c += 1;
            c
        })
        .collect()
}

fn count_u32(n: u32) -> Vec<u32> {
    let mut c = n;
    (0..4)
        .map(|_| {
            c += 1;
            c
        })
        .collect()
}

fn count_u64(n: u64) -> Vec<u64> {
    let mut c = n;
    (0..4)
        .map(|_| {
            c += 1;
            c
        })
        .collect()
}

fn main() {
    let v = plain_u8(7);
    println!("plain u8 {} {} {} {}", v[0], v[1], v[2], v[3]);
    let v = plain_u64(7);
    println!("plain u64 {} {} {} {}", v[0], v[1], v[2], v[3]);
    let v = count_u8(7);
    println!("count u8 {} {} {} {}", v[0], v[1], v[2], v[3]);
    let v = count_u32(7);
    println!("count u32 {} {} {} {}", v[0], v[1], v[2], v[3]);
    let v = count_u64(7);
    let right = v[0] == 8 && v[1] == 9 && v[2] == 10 && v[3] == 11;
    println!("count u64 {}", if right { "right" } else { "wrong" });

    let literal: u64 = "9".parse().unwrap();
    let string: u64 = String::from("9").parse().unwrap();
    println!("parse literal {} String {}", literal, string);

    // Run it with SET=9.
    match std::env::var("SET") {
        Ok(_) => println!("SET is set"),
        Err(_) => println!("SET is not set"),
    }

    let mut m: BTreeMap<i64, u64> = BTreeMap::new();
    m.insert(1, 10);
    m.insert(2, 20);
    let (mut a, mut b, mut c, mut d) = (0, 0, 0, 0);
    for _ in &m {
        a += 1;
    }
    for _ in m.iter() {
        b += 1;
    }
    for _ in m.values() {
        c += 1;
    }
    for _ in m {
        d += 1;
    }
    println!("walks {} {} {} {}", a, b, c, d);
}
