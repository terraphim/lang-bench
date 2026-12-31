# Environment and build notes

## Timing host used for the published Linux sessions

- Intel i9-12900K, Ubuntu 24.04, Linux kernel 6.8, CPU governor `performance`.
- Every benchmark process pinned to one core with `taskset`: CPU 10 in the four sessions of the first posts, and CPU 12 in the Rattle sessions, the sessions with other seeds, the Goose sessions of 30 December 2026 and the Dewdrop sessions of 31 December 2026. CPU 12 is one of two cores that the host keeps free for benchmarks.
- One-minute load average stayed between 1.0 and 1.4 in the Blood session 1, 1.4 and 1.6 in the Blood session 2, 3.16 and 3.30 in the six-language session 1, and 3.67 and 4.00 in the six-language session 2 (gate 4). It was between 3.91 and 4.55 in the Rattle sessions and between 4.08 and 4.17 in the sessions with other seeds, from work on other cores (no gate). It was between 1.69 and 7.94 in the Goose sessions of 30 December 2026, and between 7.31 and 13.46 in the Dewdrop sessions. A control decided which of those sessions count: see [RESULTS.md](results/RESULTS.md).
- The macOS session (`results/raw/interleave-macos-loaded.json`) ran on an Apple Silicon Mac with load averages 32 to 45; it is kept because Strata 0.5.8 ships for macOS arm64 only.

## Toolchain versions

| Language | Version and revision | Notes |
|---|---|---|
| Rust | rustc and cargo 1.99.0 | release profile, no LTO; crates pinned in `reference/rust/Cargo.lock` |
| Blood | 0.0.20, build `#46d1449e` on Linux | the December timing sessions; the article also records `#9858feae` on macOS. A clean build of this tree was checked with 0.0.23, build `#d1b78d0b`, on macOS arm64 |
| Rattle | commit `3237c149` | built from source with Bazel, 1 hour 56 minutes on 20 threads; x86-64 Linux only |
| Dewdrop | 0.8.0, commit `f3488c99088d0a06550117cc831f30ed58cc9069` | release archive for x86-64 Linux; no LLVM, no libc and no linker needed |
| Goose | v2026.5, commit `3fcfb2fd38d8b96d21d7e6baa32c666ce0d60d22` | built with CMake and clang; set `GOOSE_STDLIB` to the Goose checkout's `stdlib` |
| V | 0.5.2, commit `76042b0c152d387ee9e26f8e42758b5412eb033c` | `v -prod` |
| Osprey | 0.31.1, commit `71781d3a` | release tarball for the host platform; clang builds the C bridge |
| Cleverlang | commit `fb453e7a21f1c388cfe776cdb9aeacfe43217e1c` | compiler built with `lake build`; clang builds the generated C |
| Strata | 0.5.8 | macOS arm64 only; includes its own LLVM, runtime, stdlib and Z3 |

The published Linux timings were produced during December 2026 with the versions above. Where we ran a build again from the clean private copy, before publication, it was checked on macOS arm64 or Linux x86-64 as noted; the Rust reference, Goose, V, Osprey, Cleverlang, Blood and Strata builds all ran and matched the default sinks.

## Binary names the harness expects

Put the built binaries in one directory and pass it as `--bin-dir`. Names and arguments are fixed in `harness/interleave.py`:

| Harness language | Binary and arguments |
|---|---|
| `Rust` | `rust` |
| `Blood` | `blood` |
| `Rattle` | `rattle` |
| `Rattle-unproved` | `rattle-unproved` |
| `Dewdrop` | `dewdrop` |
| `Goose` | `goose-ac`, `goose-hash`, `goose-btree` |
| `Goose-pure` | `goose-ac_pure`, `goose-hash_pure`, `goose-btree` |
| `V` | `v bench` |
| `Osprey` | `osprey-ac bench`, `osprey-hash bench`, `osprey-btree bench` |
| `Cleverlang` | `clever-o3` |
| `Cleverlang-O2` | `clever-o2` |
| `Strata` | `strata` |
| `Strata-inlined` | `strata --hash-variant inlined` |

All commands below are relative to the repository root. Set the binary directory once:

```sh
BIN=/absolute/path/to/bin
mkdir -p "$BIN"
```

## Rust reference

```sh
cd benchmarks/substrate/reference/rust
cargo build --release --locked --bin bench
cp target/release/bench "$BIN/rust"
```

## Blood

```sh
cd benchmarks/substrate/ports/blood
blood check
blood lint
blood test
blood build --release
cp bench "$BIN/blood"
```

`blood build --release` writes the executable as `bench` in the package directory (the package name in `package.blood` is `bench`). Do not commit it.

## Rattle

Set the path of your Rattle checkout in `MODULE.bazel` first. [The port README](ports/rattle/README.md) has the details.

```sh
cd benchmarks/substrate/ports/rattle
bazel build --jobs=8 //:bench_unproved //:bench_proved
cp -L bazel-bin/bench_proved "$BIN/rattle"
cp -L bazel-bin/bench_unproved "$BIN/rattle-unproved"
```

## Dewdrop

```sh
cd benchmarks/substrate/ports/dewdrop
dew test
cd src
dew build -o "$BIN/dewdrop" main.dew lcg.dew hash.dew ac.dew btree.dew verify.dew
```

The compiler optimises by default. `--opt release` gives the same file.

## Goose

```sh
export GOOSE_STDLIB=/path/to/goose/stdlib
for b in ac hash btree ac_pure hash_pure; do
  goose build -o "$BIN/goose-$b" \
    benchmarks/substrate/ports/goose/bench/bench_$b.goose
done
```

The three `libs/*/*.build` files tell Goose to compile and link the package C sources (`ahocorasick_c.c`, `ahashmap_c.c`, `bbtree_c.c`). Without them the C-tier Aho-Corasick and hashing binaries fail to link with undefined `ac_native_scan`, `ah_native_bytes_batch` and `fx_native_bytes_batch`. The `bench` files import `../libs/<package>`, so keep the `bench/` and `libs/` directories side by side. Goose writes its build cache under `$HOME/.goose`.

## V

```sh
v -prod -o "$BIN/v" benchmarks/substrate/ports/v
```

`v` takes the directory `ports/v`; the binary is run as `v bench`. `v verify` replays the files in `testdata/`. Run it from `benchmarks/substrate`, after you write the random vectors with the commands in [testdata/README.md](testdata/README.md).

## Osprey

```sh
clang -std=c11 -O3 -Wall -Wextra -Werror \
  -c benchmarks/substrate/ports/osprey/bridge.c -o "$BIN/bridge.o"
ar rcs "$BIN/libflashmap_bench.a" "$BIN/bridge.o"
for b in ac hash btree; do
  OSPREY_OPT=-O3 LIBRARY_PATH="$BIN" osprey \
    benchmarks/substrate/ports/osprey/bench_$b.osp \
    --compile --quiet --warnings-as-errors -o "$BIN/osprey-$b"
done
```

Each Osprey binary is run with `bench`. Its `verify` mode replays the files in `testdata/`. Run it from `benchmarks/substrate`, after you write the random vectors with the commands in [testdata/README.md](testdata/README.md). `ports/osprey/proof/` holds the Lean proof used for the B+ tree arena index bound; see its README.

## Cleverlang

```sh
cd benchmarks/substrate/ports/cleverlang
clever check bench.clvr </dev/null
clever c bench.clvr --exe -o bench_o2 </dev/null
cp bench_o2 "$BIN/clever-o2"
clang -std=c11 -O3 -march=native -w bench_o2.c -o bench_o3 -lpthread -lm
cp bench_o3 "$BIN/clever-o3"
```

`clever` must be the compiler built at the pinned commit; keep stdin closed (hence `</dev/null`). `clever c` writes `bench_o2.c`, which the `clang` line compiles into the faster `clever-o3` binary. Both keep Cleverlang's runtime checks on. On a non-x86 host use `-mcpu=native` or drop `-march=native`.

## Strata

```sh
cd benchmarks/substrate/ports/strata
mkdir -p out
strata build --release -o out/bench
cp out/bench "$BIN/strata"
```

Strata 0.5.8 stores code as binary syntax-tree modules: `main.strata` is the package source the compiler reads, and the files in `src/*.st` are its readable text renderings. Building reads `main.strata` and `strata.toml`; a directory containing only `src/*.st` checks as zero definitions. The build verifies first and prints the proof counts; a clean build from this tree produced a 402,448 byte binary that matched the default sinks. It runs on macOS arm64 only. Pass `--hash-variant inlined` for the Strata-inlined rows.

## Other requirements

- Harness: Python 3.9 or later, POSIX system, standard library only, no network. `--pin-cpu` needs Linux and `taskset`. `--load-gate` uses the POSIX one-minute load average.
- Optional seed variables: `WORD_SEED_MUL`, `AC_HAY_SEED`, `BT_SEED`, `RM_ITERS` are parsed by the Rust reference and the Blood, Dewdrop, Goose and Rattle ports. The harness forwards them to every child process and refuses non-decimal values.
