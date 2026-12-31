# Dewdrop port

Port of the four workloads to Dew, the own language of [Dewdrop](https://dewdrop.sh): 1,554 lines in six source files and 181 lines of tests. It uses only the Dewdrop standard library, with no foreign code and no `unsafe` block.

A coding agent (Claude Opus 5.6) wrote it on 31 December 2026 in about 15 minutes, with the tuning. It had the Rust reference, the method, the vector files and our Blood port. It follows the algorithms of the Blood port.

Dewdrop also has front ends for Rust, Zig, C99, Lean 4 and K1. We did not time those. [What its Rust front end does with our reference](#the-rust-front-end-of-dewdrop-080) is below.

## Files

- `src/main.dew`: benchmark, environment parsing and the command line.
- `src/ac.dew`: byte-class Aho-Corasick automaton with failure links, inherited outputs and overlapping matches.
- `src/hash.dew`: aHash 0.8.12 (folded-multiply path) and FxHasher of rustc-hash 2.1.3.
- `src/btree.dew`: B+ tree with fanout 64 and linked leaves, with borrow and merge.
- `src/lcg.dew`: the shared number generator.
- `src/verify.dew`: the `verify` mode.
- `tests/port_test.dew`: six unit tests.
- `rust-front-end/`: three small Rust programs for the last section.

## Build and run

You need Dewdrop 0.8.0 for x86-64 Linux. The archive that we used has the SHA-256 `9a2e6dc6ce149af5c21f10369ee90e9a9a5ed7907d88a7abb240a811d80c2e8f`.

```sh
dew test
cd src
dew build -o ../out/dewdrop main.dew lcg.dew hash.dew ac.dew btree.dew verify.dew
../out/dewdrop
```

Make the folder `out` first. The compiler optimises by default: `--opt release` gives the same file.

The program reads `WORD_SEED_MUL`, `AC_HAY_SEED`, `BT_SEED` and `RM_ITERS` as decimal numbers. A wrong value stops it with exit code 2.

A second build gave the same file, byte for byte. Its SHA-256 is `a9b1bc1d494c0241fbf446ebff67a4245f7d8a4e98c76bc403a22957d925c27e`, as in the raw files. We timed five builds by the clock, each after a code change in every file: 32.3, 31.7, 32.3, 28.3 and 33.5 ms. The machine also did other work, with a one-minute load of 3.3, so read this as a rough size. There is no raw file for these five.

## Replay the vectors

From `benchmarks/substrate`:

```sh
P=ports/dewdrop/out/dewdrop
$P verify ac testdata/ac_cases.tsv
$P verify hash testdata/hash_vectors.tsv
$P verify btree testdata/btree_ops.tsv
$P verify btree testdata/fuzz_btree_nodel.tsv
```

No row failed. The last group in `btree_ops.tsv` uses text keys. The benchmark map has integer keys, so `verify` skips those 89 rows and prints that number.

We froze the source and then replayed the six random files that `corpus/` writes. They have 37,349 rows, and we had not used them for the port. No row failed. Four more seed sets gave the same outputs as Rust. The agent that wrote the port also ran these checks.

## Faults planted in a copy

| Fault | Unit tests | Rows that failed in the published vectors |
|---|---|---|
| Matcher: the outputs of the failure link are lost | 1 failed | 47 of 457 |
| FxHash: the last rotation is 25 bits, not 26 | 1 failed | 61 of 124 |
| aHash: the block loop stops one byte early | none failed | 4 of 124 |
| B+ tree: a merge leaves a wrong link between leaves | 1 failed | none of 5,811 |
| B+ tree: a borrow writes a wrong separator key | 1 failed | none of 5,811 |

Neither check is enough alone. The unit tests miss the aHash fault. `btree_ops.tsv` misses both tree faults. Two of the random files find the borrow fault, in 89 of 20,000 rows and 53 of 9,000 rows. No vector file finds the merge fault.

## Differences from the Rust reference

- The port collects matches in one buffer that it clears before each scan. Rust allocates a new vector for each scan. There is no untimed scan.
- Keys and patterns are in flat byte buffers with tables of lengths.
- The map is a B+ tree, not `std::collections::BTreeMap`.
- Dewdrop uses AVX2 and BMI2 instructions by default. We compiled the Rust reference for the x86-64 baseline. Its crates can still choose AVX2 at run time.

## What we learnt about the compiler

These two changes were part of the port, before the freeze. The times are rough medians on a busy machine, not benchmark results.

- **Loads of eight bytes.** Eight byte loads joined as `U64` values stayed eight loads. Two `U32` halves joined with `u32_pair` became one checked load. aHash fell from about 7.0 to 4.1 ms, and FxHash from about 5.9 to 3.5 ms.
- **A `push` inside the scan loop.** With it, the program read the two tables through a runtime call for each byte. With the `push` in its own function, the scan fell from about 93 to 56 ms.

## Proofs

Dewdrop can prove statements about Dew code. This port has no such statement, so it proves nothing about itself.

- `dew build --prove` builds it with exit code 0. With `--prove-report json`, the report lists 808 functions of the standard library and none of the 83 in the port.
- `dew build --prove-strict` refuses it with exit code 4, because a function without a proof statement counts as unproven. The first one it names is `seed_or`.

## The Rust front end of Dewdrop 0.8.0

Dewdrop also compiles Rust, and takes a `Cargo.toml`. So we gave it our reference, unchanged:

```sh
cd benchmarks/substrate/reference/rust
dew build --cargo Cargo.toml -o bench src/bin/bench.rs
```

It stopped with exit code 1 and this message:

```text
dewdrop: operator unsupported for type
    --> crate_aho_corasick.rs:4914:43
     |
4914 |         sid <= self.special.max_special_id
```

`rust-front-end/newtype.rs` gives the same message in eight lines. It compares two structs with the order that Rust derives for them.

`rust-front-end/check.rs` has more things that the reference needs. Dewdrop builds it with exit code 0 and no warning:

```sh
cd benchmarks/substrate/ports/dewdrop/rust-front-end
dew build -o check check.rs && ./check
```

| Line | rustc 1.99.0 | Dewdrop 0.8.0 |
|---|---|---|
| Default of an environment variable that is not set, and `String::parse` | `seed 5 parse 9` | `seed 0 parse 0` |
| `collect()` as the result of a function, with a closure that changes a local variable | `word 99 102 120 104` | `word 99 0 0 0` |
| The same, through a typed `let` | `named 99 102 120 104` | `named 99 102 120 104` |
| `BTreeMap`: length and lookup | `map 3 20` | `map 3 20` |
| `BTreeMap`: walk | `walk 3 62` | `walk 0 0` |
| `Vec`: walk | `vec walk 4` | `vec walk 4` |

`--opt release` gives the same output.

`rust-front-end/limits.rs` shows more precisely when each fault occurs. We ran it with `SET=9`:

| What it does | rustc 1.99.0 | Dewdrop 0.8.0 |
|---|---|---|
| `collect()` as the result of a function, `u8`, the closure changes nothing | `plain u8 7 8 9 10` | `plain u8 7 8 9 10` |
| The same with `u64` | `plain u64 7 8 9 10` | `plain u64 7 8 9 10` |
| The closure changes a local variable, `u8` | `count u8 8 9 10 11` | `count u8 8 0 0 0` |
| The same with `u32` | `count u32 8 9 10 11` | `count u32 8 9 10 11` |
| The same with `u64` | `count u64 right` | `count u64 wrong` |
| `parse` on a text literal and on a `String` | `parse literal 9 String 9` | `parse literal 9 String 0` |
| An environment variable that is set | `SET is set` | `SET is not set` |
| `BTreeMap`: four kinds of walk over two entries | `walks 2 2 2 2` | `walks 0 0 0 0` |

`--opt release` gives the same output here too.

We also split the reference into its hash part and its map part. Both parts build. The hash part prints a wrong `hash_sink`. The map part prints `bt_sink,44380:0:0`: it runs with the seed 0 and without removals, and its walk visits nothing.

This is what one version did with our programs. The documents of Dewdrop name `Vec`, `String`, `Box` and `HashMap` in its Rust runtime. They do not name `BTreeMap`, but its source has one, with insert, lookup and removal. The project says that the top 500 Rust libraries compile and pass their tests. We did not check that claim.
