// A comparison of two structs, with the order that Rust derives for them.
#[derive(Clone, Copy, PartialEq, PartialOrd)]
struct StateId(u32);

fn main() {
    let max = StateId(7);
    println!("{} {}", StateId(3) <= max, StateId(9) <= max);
}
