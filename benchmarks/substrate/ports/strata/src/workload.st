// The workload driver, ported from bench/v/workload.v. Every seed is a
// command-line option whose default is the reference workload's value.

from std.cli use CommandLine
from std.time use SystemClock, Clock

/// The fixed benchmark workload: Aho-Corasick, aHash/FxHash, B+ tree.
derive CommandLine for
type Options = {
  /// Multiplier applied to a word's index to seed its LCG.
  word_mul: Int where 0 <= it && it <= 18446744073709551615 = 2654435761,
  /// LCG seed for the Aho-Corasick haystack.
  hay_seed: Int where 0 <= it && it <= 18446744073709551615 = 7,
  /// LCG seed for the B+ tree operations.
  bt_seed: Int where 0 <= it && it <= 18446744073709551615 = 11400714819323198485,
  /// Which workloads to run: all, ac, hash or btree.
  only: String = "all",
  /// Hash code to time: factored (helpers as in hash.v) or inlined (one function per hash).
  hash_variant: String = "factored",
}

/// The LCG shared by every workload: wrapping U64 arithmetic, output state >> 11.
fn lcg_next(mut state: U64) -> U64 {
  state = state * u64_of(1481765933, 1284865837) + u64_of(335903614, 4150755663)
  state >> 11
}

/// Appends n lowercase letters, deterministic per seed, to bytes.
fn append_word(word_mul: U64, seed: Int, n: Int, mut bytes: List[U8]) {
  mut rng := seed.wrap_u64() * word_mul
  mut k := 0
  while k < n {
    c := (lcg_next(mut rng) % 26).to_int()
    mut bytes.push((97 + c).wrap_u8())
    k += 1
  }
}

/// The bytes as little-endian words, with one spare zero word at the end
/// so that a load starting in the last word reads no further.
fn pack_words(bytes: List[U8]) -> Packed[U64] {
  nwords := len(bytes) / 8 + 2
  mut w := packed(nwords, u64_of(0, 0))
  mut k := 0
  for b in bytes {
    q := k >> 3
    w[q] = w[q] | (b.to_int().wrap_u64() << ((k & 7) * 8).wrap_u64())
    k += 1
  }
  w
}

fn bench_hash(opts: Options, clock: SystemClock) -> Result[(), String] {
  word_mul := opts.word_mul.to_u64()
  mut bytes: List[U8] = []
  mut bytes.grow(31000000)
  mut lengths: List[Int] = []
  mut lengths.grow(1000000)
  mut i := 0
  while i < 1000000 {
    n := 8 + i % 24
    append_word(word_mul, i, n, mut bytes)
    mut lengths.push(n)
    i += 1
  }
  data := pack_words(bytes)
  total := len(bytes)

  t0 := clock.now()
  inlined := opts.hash_variant == "inlined"
  ah_sink := if inlined { ahash_batch_inlined(data, total, lengths)! } else { ahash_batch(data, total, lengths)! }
  t1 := clock.now()
  fx_sink := if inlined { fxhash_batch_inlined(data, total, lengths)! } else { fxhash_batch(data, total, lengths)! }
  t2 := clock.now()
  print(f"ahash_ns,{t1.value - t0.value}")
  print(f"fxhash_ns,{t2.value - t1.value}")
  print(f"hash_sink,{ah_sink}:{fx_sink}")
  Ok(())
}

fn bench_ac(opts: Options, clock: SystemClock) {
  word_mul := opts.word_mul.to_u64()
  mut patterns: List[List[U8]] = []
  mut i := 0
  while i < 500 {
    n := 4 + i % 12
    mut pattern: List[U8] = []
    append_word(word_mul, i, n, mut pattern)
    mut patterns.push(pattern)
    i += 1
  }

  t0 := clock.now()
  ac := new_ac(patterns)
  build_ns := clock.now().value - t0.value

  mut bytes: List[U8] = []
  mut bytes.grow(1048576 + 15)
  mut rng := opts.hay_seed.to_u64()
  while len(bytes) < 1048576 {
    if lcg_next(mut rng) % 4 == 0 {
      bytes += patterns[(lcg_next(mut rng) % 500).to_int()]
    } else {
      mut bytes.push(120)
    }
  }
  haystack := to_packed(bytes)
  // One untimed scan first, as the V port does (Rust's bench has none).
  mut matches: List[AcHit] = []
  ac_scan_overlap(ac, haystack, mut matches)
  mut hits := 0
  t1 := clock.now()
  mut k := 0
  while k < 10 {
    mut matches.clear()
    ac_scan_overlap(ac, haystack, mut matches)
    hits += len(matches)
    k += 1
  }
  scan_ns := clock.now().value - t1.value
  print(f"ac_build_ns,{build_ns}")
  print(f"ac_scan_ns,{scan_ns}")
  print(f"ac_hits,{hits}")
}

fn bench_btree(opts: Options, clock: SystemClock) {
  n := 200000
  bound := (n * 4).wrap_u64()
  mut tree := new_tree()
  mut rng := opts.bt_seed.to_u64()
  t0 := clock.now()
  mut k := 0
  while k < n {
    key := (lcg_next(mut rng) % bound).to_int()
    _ := tree_insert(mut tree, key, lcg_next(mut rng))
    k += 1
  }
  insert_ns := clock.now().value - t0.value

  mut hits := 0
  t1 := clock.now()
  k = 0
  while k < n {
    if tree_get(tree, (lcg_next(mut rng) % bound).to_int()) is Some {
      hits += 1
    }
    k += 1
  }
  get_ns := clock.now().value - t1.value

  mut removed := 0
  t2 := clock.now()
  k = 0
  while k < n / 2
    invariant removed <= k {
    if tree_remove(mut tree, (lcg_next(mut rng) % bound).to_int()) {
      removed += 1
    }
    k += 1
  }
  remove_ns := clock.now().value - t2.value

  mut sum := u64_of(0, 0)
  t3 := clock.now()
  mut leaf := leftmost(tree)
  while leaf >= 0 {
    base := leaf * 65
    mut i := 0
    while i < tree.cnt[leaf] {
      sum = sum + (tree.keys[base + i].wrap_u64() ^ tree.vals[base + i])
      i += 1
    }
    leaf = tree.next[leaf]
  }
  iter_ns := clock.now().value - t3.value
  print(f"bt_insert_ns,{insert_ns}")
  print(f"bt_get_ns,{get_ns}")
  print(f"bt_remove_ns,{remove_ns}")
  print(f"bt_iter_ns,{iter_ns}")
  print(f"bt_sink,{hits}:{removed}:{sum}")
}

fn main(opts: Options, clock: SystemClock) -> Result[(), String] {
  if opts.only == "all" || opts.only == "ac" {
    bench_ac(opts, clock)
  }
  if opts.only == "all" || opts.only == "hash" {
    bench_hash(opts, clock)!
  }
  if opts.only == "all" || opts.only == "btree" {
    bench_btree(opts, clock)
  }
  Ok(())
}
