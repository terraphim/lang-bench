# Method

## Workloads

Every port runs the same three bench programs and prints CSV lines of `key,value`.

**Aho-Corasick** (`ac_build_ns`, `ac_scan_ns`, `ac_hits`)

- 500 patterns of 4 to 15 lowercase letters, generated deterministically from pattern index `i` via an LCG seeded with `i * WORD_SEED_MUL`.
- A 1 MiB haystack built with an LCG seeded with `AC_HAY_SEED`: one in four draws appends a random pattern, otherwise an `x` filler byte.
- Build the automaton from the 500 patterns, then scan the haystack 10 times reporting overlapping matches and summing their count.
- Timed values are automaton build and the 10 scans. `ac_hits` is the sum of match counts over the 10 scans.
- Goose additionally reports `ac_packed_ns` (a scan that counts hits without materialising matches) and prints `ac_hits` as `dense:packed`. Rust and the other ports have no packed scan; the summariser reports Goose's packed time against Rust's ordinary scan.

**Hashing** (`ahash_ns`, `fxhash_ns`, `hash_sink`)

- One million keys of 8 to 31 lowercase letters, generated from key index `i` with the same LCG and `WORD_SEED_MUL`.
- aHash 0.8.12 with `RandomState::with_seeds(0, 0, 0, 0)` over each key, XOR folded into a sink.
- FxHasher from rustc-hash 2.1.3 over each key, XOR folded into a second sink.
- `hash_sink` is `ahash_sink:fxhash_sink`.

**Ordered map** (`bt_insert_ns`, `bt_get_ns`, `bt_remove_ns`, `bt_iter_ns`, `bt_sink`)

- Map from `i64` to `u64`; 200,000 inserts, 200,000 lookups, 100,000 removals and an ordered walk, with keys and values drawn from an LCG seeded with `BT_SEED`. `RM_ITERS` overrides the removal count.
- `bt_sink` is `hits:removed:sum`, where `sum` is the wrapping sum of `key ^ value` along the ordered walk.

## Sinks and seeds

Defaults: `WORD_SEED_MUL=2654435761`, `AC_HAY_SEED=7`, `BT_SEED=11400714819323198485` (`0x9e3779b97f4a7c15`), `RM_ITERS=100000`. The Rust reference and the Blood, Dewdrop, Goose and Rattle ports parse these from the environment. The harness gives Strata the first three as command-line options. The other ports use the default values (see the seed column in [README.md](README.md)).

Rust reference sink values for the three seed sets used in verification:

| Seed set | `WORD_SEED_MUL` | `AC_HAY_SEED` | `BT_SEED` | `RM_ITERS` | `ac_hits` | `hash_sink` (aHash : FxHash) | `bt_sink` (hit : removed : sum) |
|---|---|---|---|---|---|---|---|
| Default | 2654435761 | 7 | 11400714819323198485 | 100000 | 841350 | 11301470468987156445 : 564254278625338495 | 44189 : 20760 : 1993056232726732516 |
| A | 12345 | 99 | 42 | 70000 | 841920 | 10051075873315552006 : 300594504347704601 | 44383 : 14626 : 13089318882954355711 |
| B | 99991 | 4242 | 987654321 | 50000 | 843700 | 16841788470046538033 : 11850651856068733779 | 43876 : 10797 : 10978404095042816444 |

These three rows were reproduced from the Rust reference in this repository while preparing it. Every round of every recorded timing session checked the default sinks; no session recorded a mismatch.

## Session protocol

- One process per language run; each round runs every selected language once in a shuffled order drawn from the recorded shuffle seed.
- On Linux the harness pins every run to one core with `taskset -c N` ([ENVIRONMENT.md](ENVIRONMENT.md) names the core of each session). It refuses `--pin-cpu` on platforms without taskset.
- The harness records the one-minute load average before and after each run. With `--load-gate` set, a round does not start above the gate. The sessions of the first posts used a gate of 4. The Rattle sessions, the sessions with other seeds, the Goose sessions of 30 December 2026 and the Dewdrop sessions used none, because they ran on a core that the host keeps free. A free core alone is not enough: other cores share the cache and the memory with it. So the Goose and Dewdrop sessions had to pass a control, which [RESULTS.md](results/RESULTS.md) describes.
- The harness stops the whole session and writes no file if any sink differs from the Rust reference. When multiple languages are selected, they share the same child environment, so an alternate seed assignment is only valid for ports that honour those seeds.
- The harness runs no warm-up and adds no repeats beyond the rounds. Individual ports differ: Rust, Blood, Dewdrop and Rattle have no untimed scan. Goose, V, Osprey, Cleverlang and Strata each do one untimed Aho-Corasick scan before the timed scans. Goose uses it to size its match buffer.

## Ratio definition

For a session and a metric, the ratio of a language is its **median runtime divided by the Rust median runtime** for the same metric and session.

- Lower is faster than the Rust reference; below 1.0 means the port ran faster than the Rust reference code, not that the language beat Rust.
- The Blood article range is **0.21x to 1.11x** across its two sessions (session 1: 0.21x to 1.09x; session 2: 0.21x to 1.11x), taken over all eight timed workloads. The lower bound is the ordered walk (0.21x); the upper bound is the Aho-Corasick build (1.09x then 1.11x).
- **0.74x is only the aHash row in session 1.** It is not the lower bound and must not be quoted as one.
- The Rust side calls the crates the way an application does: it collects overlapping matches into a fresh vector on every scan, hashes each key through the `Hasher` API, and uses `std::collections::BTreeMap`. The ports are single tuned programs, so a ratio below 1.0 compares an idiomatic reference with a specialised implementation.

## Port differences and known caveats

- **Blood:** reuses one match buffer across the 10 timed scans and clears it (Rust allocates a fresh `Vec<Match>` per scan); uses a hand-written B+ tree with fanout 64 instead of `BTreeMap`; stores keys in one flat byte buffer with a length table instead of one `Vec` per key; reproduces the folded-multiply path of ahash 0.8.12 that the reference build takes (no AES path on that Rust build); no untimed warm-up. Pure Blood, standard library only, no FFI.
- **Goose C tier:** Aho-Corasick scanning and hashing call C helpers in `libs/ahocorasick` and `libs/ahashmap`, enabled by the package `.build` files. The pure Goose variants use the Goose implementations for scanning and hashing; the B+ tree binary is shared. One untimed scan. The B+ tree had a defect until 29 December 2026: it crashed or gave a wrong output on most other seeds. The sessions `interleave-blood-*`, `interleave-linux-*`, `interleave-rattle-*` and `interleave-macos-loaded` timed that old tree. The sessions `interleave-goose-*` timed the repaired one. [The Goose README](ports/goose/README.md#the-b-tree-defect) names the cause and shows how to repeat the failure.
- **V:** fixed default seeds; one untimed Aho-Corasick scan before the timed scans.
- **Osprey:** Aho-Corasick states, buffers and the clock live behind a C bridge (`bridge.c`, 171 lines), including the 128-bit multiply; the tree and automaton logic run in Osprey. Fixed default seeds; one untimed scan; `verify` replays the files in `testdata/`.
- **Cleverlang:** seed constants are compile time values in `bench.clvr`. `Cleverlang` is the binary built from the compiler's generated C with `clang -O3 -march=native`; `Cleverlang-O2` is the compiler's default C build (`cc -O2`). Overflow and bounds checks stay on in both.
- **Strata:** 0.5.8 ships for macOS arm64 only, so its rows exist only in the loaded Mac session. The faithful port calls `strata_enter`/`strata_leave` on every function entry and exit, which dominates its hashing rows (about 85x Rust); `Strata-inlined` narrows the hash code and lands near 10x to 13x. Seeds are CLI options `--word-mul`, `--hay-seed`, `--bt-seed`; there is no removal-count option. One untimed scan.
- **Rattle:** follows the design of the Blood port: one reused match buffer, flat key buffers and a B+ tree with fanout 64. `Rattle` is the build with memory safety proofs and `Rattle-unproved` is the same source without them. No foreign code. The proofs do not cover the correctness of the results. No untimed scan.
- **Dewdrop:** follows the design of the Blood port: one reused match buffer, flat key buffers and a B+ tree with fanout 64. It is written in Dew, the own language of Dewdrop. No foreign code and no proof statement. The program uses AVX2 and BMI2 instructions, which is the default of the compiler. No untimed scan.

## Limits of the evidence

- The published Linux timings come from one x86-64 host type with one pinned core and one compiler build per language. They are not a survey across machines.
- The loaded Mac session (`interleave-macos-loaded.json`) ran with load averages between 32 and 45 and must not be compared numerically with the Linux sessions; it is kept because Strata only exists there.
- Compiler and library versions are pinned in [ENVIRONMENT.md](ENVIRONMENT.md). Changes in compilers, LLVM or libc can move the numbers.
