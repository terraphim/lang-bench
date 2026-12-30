# Rattle port

Rattle port of the four workloads: 1,504 lines in five source files, on the Rattle standard library. No foreign code, no `unsafe` block, no contract and no axiom.

A coding agent (Kimi K3.1 Pro) wrote it on 28 December 2026 in one session of 11.7 minutes. It had the Rust reference, the method, the vector files and our Blood port. It follows the algorithms of the Blood port.

## Files

- `src/main.rs`: benchmark, environment parsing and the `verify` mode.
- `ac/`: byte-class Aho-Corasick automaton with failure links, inherited outputs and overlapping matches.
- `hash/`: aHash 0.8.12 (folded-multiply path) and FxHasher of rustc-hash 2.1.3.
- `btree/`: B+ tree with fanout 64 and linked leaves, with borrow and merge.
- `lcg/`: the shared number generator.

## Build and run

You need x86-64 Linux, Bazel and a checkout of [Rattle](https://github.com/anthropics/rattle) at commit `3237c149`. Set the path of its `rattle` folder in `MODULE.bazel`. The first build also builds the Rattle compiler. That took us 1 hour and 56 minutes on 20 threads.

```sh
bazel build --jobs=8 //:bench_unproved //:bench_proved
bazel test --jobs=8 //lcg:lcg_test //ac:ac_test //hash:hash_test //btree:btree_test
./bazel-bin/bench_proved
```

`bench_proved` fails to build if a proof fails. `bench_unproved` is the same source without the proofs. The harness calls them `Rattle` (binary `rattle`) and `Rattle-unproved` (binary `rattle-unproved`).

The program reads `WORD_SEED_MUL`, `AC_HAY_SEED`, `BT_SEED` and `RM_ITERS` as decimal numbers. A wrong value stops it with exit code 2.

## Replay the vectors

From `benchmarks/substrate`:

```sh
P=ports/rattle/bazel-bin/bench_proved
$P verify ac testdata/ac_cases.tsv
$P verify hash testdata/hash_vectors.tsv
$P verify btree testdata/btree_ops.tsv
$P verify btree testdata/fuzz_btree_nodel.tsv
```

Every row passed. We then replayed the six random files that `corpus/` writes, 37,349 rows that the agent had not seen. Every row passed. Four more seed sets, also new to the agent, gave the same outputs as Rust.

## What the proofs cover

The proofs cover memory safety only. They do not say that the matcher, the hashes or the map compute the right result. The outputs, the unit tests and the vectors check that. The Rattle project lists what a verified build still trusts, for example its front end.

## What the proofs cost

**Run time.** The ratios to Rust with and without proofs differ by at most 0.03. The instruction listings of the port match, once the addresses of data are masked. After you build both programs, compare them from `benchmarks/substrate`. You need `objdump`:

```sh
python3 ports/rattle/compare_builds.py ports/rattle/bazel-bin/bench_proved ports/rattle/bazel-bin/bench_unproved
```

For the two programs that we timed, it printed:

```text
port functions=31 same instructions=31 same data=21
library functions=309 same instructions=293 same data=281
port instructions=19003
```

- **Port, instructions:** the listings of all 31 functions match. Constants and direct call targets are compared. A reference to data is compared by section only, so this level does not see a reference that moves inside one section.
- **Port, data:** 21 functions also have the same first 16 bytes behind each reference to read-only data. Ten functions refer to one address with other bytes behind it. It is the address of the allocator object. The object is empty, and `allocate` does not read the address.
- **Library:** 16 functions differ. In those that we looked at, `objdump` reads the data after a function as code.

This compares listings. It does not measure speed, and it does not prove that the proofs are free.

**Build time.** We changed code in every file before each build, so that Bazel could not reuse a result of the port. The compiler was already built.

| Build | Run 1 | Run 2 | Run 3 |
|---|---|---|---|
| Without proofs | 0.80 s | 0.74 s | 0.77 s |
| With proofs | 8.49 s | 13.18 s | 9.38 s |

These ran on 28 December 2026 with 8 jobs, on a machine that also did other work. Read them as a rough size, not as a benchmark.

## Differences from the Rust reference

- The port collects matches in one buffer that it clears before each scan. Rust allocates a new vector for each scan. There is no untimed scan.
- Keys and patterns are in flat byte buffers with tables of lengths.
- The map is a B+ tree, not `std::collections::BTreeMap`.
- The last group in `btree_ops.tsv` uses text keys. The benchmark map has integer keys, so `verify` uses a small sorted list for that group. All other rows use the B+ tree.

## Mistakes found on the way

- The first version reported an empty match directly after a longer one. `ac_cases.tsv` found it in 21 rows.
- The agent then planted one fault in the matcher, one in FxHash and one in the B+ tree. The unit tests caught all three.
