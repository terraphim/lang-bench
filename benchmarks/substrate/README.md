# Benchmark of search building blocks

The folder is called `substrate` because that was our working name for the parts below our search tools.

Four workloads (Aho-Corasick, aHash, FxHash, an ordered map) written once in Rust and ported to other languages so that every implementation prints the same checksum sinks. A session runs every language once per round in shuffled order, compares the sinks with Rust on every run, and reports median runtimes and ratios.

Read [METHOD.md](METHOD.md) for the workload definition, the ratio rules and the known port differences. Read [ENVIRONMENT.md](ENVIRONMENT.md) for pinned toolchains and build commands. The published numbers and their raw files are in [results/RESULTS.md](results/RESULTS.md).

## Layout

```text
benchmarks/substrate/
  reference/rust/       Cargo.toml, Cargo.lock, src/bin/bench.rs
  ports/
    blood/              six .blood sources, standard library only
    cleverlang/         bench.clvr
    dewdrop/            six .dew sources, unit tests and two Rust programs for its Rust front end
    goose/              five .goose benchmarks and the libraries they import
    osprey/             three .osp sources, a C bridge and a Lean proof
    rattle/             five .rs files and the Bazel build, standard library only
    strata/             main.strata and its readable .st text
    v/                  six .v sources
  harness/
    interleave.py       portable timing harness
    schema.json         output schema
    tests/              unit tests (standard library only)
  results/
    raw/                session JSON and run logs behind the published tables
    summarize.py        generates the Markdown tables from raw JSON
    RESULTS.md          published tables and how they are derived
  corpus/               writes the test vectors with the real Rust crates
  testdata/             test vectors for the ports, with their own README
```

## Languages, binaries and seed support

The harness resolves binaries by name inside the directory given to `--bin-dir`. The commands it runs are fixed per language:

| Harness name | Port | Binaries in `--bin-dir` | Seeds |
|---|---|---|---|
| `Rust` | `reference/rust` | `rust` | environment variables `WORD_SEED_MUL`, `AC_HAY_SEED`, `BT_SEED`, `RM_ITERS` |
| `Blood` | `ports/blood` | `blood` | same four environment variables |
| `Rattle` | `ports/rattle` | `rattle` | same four environment variables |
| `Rattle-unproved` | `ports/rattle` | `rattle-unproved` (the same source, built without proofs) | same four environment variables |
| `Dewdrop` | `ports/dewdrop` | `dewdrop` | same four environment variables |
| `Goose` | `ports/goose` | `goose-ac`, `goose-hash`, `goose-btree` | same four environment variables |
| `Goose-pure` | `ports/goose` | `goose-ac_pure`, `goose-hash_pure`, `goose-btree` | same four environment variables |
| `V` | `ports/v` | `v` (run with `bench`) | fixed default seeds |
| `Osprey` | `ports/osprey` | `osprey-ac`, `osprey-hash`, `osprey-btree` (each run with `bench`) | fixed default seeds |
| `Cleverlang` | `ports/cleverlang` | `clever-o3` | fixed at compile time |
| `Cleverlang-O2` | `ports/cleverlang` | `clever-o2` | fixed at compile time |
| `Strata` | `ports/strata` | `strata` | CLI options `--word-mul`, `--hay-seed`, `--bt-seed` (forwarded by the harness from `WORD_SEED_MUL`, `AC_HAY_SEED`, `BT_SEED`) |
| `Strata-inlined` | `ports/strata` | `strata` (run with `--hash-variant inlined`) | same as Strata |

Goose C tier and Goose-pure share the `goose-btree` binary because the B+ tree port is the same code in both; the C tier differs in the Aho-Corasick scan and hashing.

## Running the harness

```sh
python3 harness/interleave.py \
  --bin-dir /path/to/bin \
  --languages Rust,Blood,Cleverlang,V \
  --rounds 31 \
  --pin-cpu 10 \
  --load-gate 4 \
  --seed 12345 \
  --out session.json
```

Options:

| Option | Meaning |
|---|---|
| `--bin-dir` | required; directory holding the built benchmark binaries |
| `--languages` | comma separated harness names; default `Rust,Blood,Goose,Goose-pure` |
| `--rounds` | rounds per session, default 7; each round runs every language once in shuffled order |
| `--seed` | shuffle seed recorded in the output; use a fixed value to repeat the order |
| `--pin-cpu` | Linux only; prefixes every run with `taskset -c N` |
| `--load-gate` | optional; abort before a round when the one-minute load average exceeds this value |
| `--timeout` | seconds allowed per binary run, default 600 |
| `--allow-missing` | run only the languages whose binaries exist; Rust is always required |
| `--out` | JSON output path |

Behaviour:

- A requested binary that is missing or not executable is an error unless `--allow-missing` is given.
- Each run gets a minimal environment: `PATH`, a fresh temporary `HOME` and `TMPDIR`, `LANG=C`, and any of the four seed variables that are set on the harness.
- The sink lines `ac_hits`, `hash_sink` and `bt_sink` are compared with Rust after every round (fail-fast). Any mismatch, any non-zero exit, any timeout and any missing output row aborts the run, prints no timings and writes no output file.
- For Goose and Goose-pure, `ac_hits` is printed as `dense:packed`; the harness requires the dense count to equal Rust and the packed count to equal the dense count.
- The JSON contains the configuration, shuffle seed, seed variables, per-row timings, load averages and the SHA-256 of every program file. The site uses the hashes: a repaired port must run the same files with the default seeds as with the other seeds. It contains no absolute paths or host names. See `harness/schema.json`.

Alternate seeds: set the seed variables in the environment of the harness. Rust, Blood, Rattle, Dewdrop and Goose accept all four. Strata and Strata-inlined receive `WORD_SEED_MUL`, `AC_HAY_SEED` and `BT_SEED` as command-line options, and have no option for `RM_ITERS`. Fixed-seed ports intentionally fail the sink check under alternate seeds; run e.g. `--languages Rust,Blood,Rattle,Dewdrop,Goose,Goose-pure` for an alternate-seed session.

## Results

`results/raw/` holds 17 recorded sessions:

- `interleave-blood-session1.json` and `interleave-blood-session2.json`: the two Linux sessions behind the Blood against Goose article (Rust, Blood, Goose, Goose-pure; 31 and 11 rounds).
- `interleave-linux-session1.json` and `interleave-linux-session2.json`: the two Linux sessions behind the six-language article (Rust, Goose, Goose-pure, V, Osprey, Cleverlang, Cleverlang-O2; 11 rounds each).
- `interleave-rattle-session1.json` and `interleave-rattle-session2.json`: the two Linux sessions behind the Rattle timings (Rust, Blood, Goose, Goose-pure, Rattle, Rattle-unproved; 31 and 11 rounds).
- `interleave-seeds-a.json` and `interleave-seeds-b.json`: the same host with seed sets A and B of [METHOD.md](METHOD.md) (Rust, Blood, Rattle, Rattle-unproved; 11 rounds each).
- `interleave-goose-session1.json` and `interleave-goose-session2.json`: the two Linux sessions with the repaired Goose B+ tree (Rust, Blood, Goose, Goose-pure; 31 and 11 rounds).
- `interleave-goose-seeds-a.json` and `interleave-goose-seeds-b.json`: the same ports with seed sets A and B of [METHOD.md](METHOD.md) (11 rounds each).
- `interleave-dewdrop-session1.json` and `interleave-dewdrop-session2.json`: the two Linux sessions behind the Dewdrop timings (Rust, Blood, Rattle, Dewdrop; 31 and 11 rounds).
- `interleave-dewdrop-seeds-a.json` and `interleave-dewdrop-seeds-b.json`: the same programs with seed sets A and B (11 rounds each).
- `interleave-macos-loaded.json`: an earlier seven-round session on a loaded Mac, kept for Strata (macOS arm64 only), with load averages between 32 and 45. Treat it as indicative only.

Run `python3 results/summarize.py` to verify sinks and regenerate the median and ratio tables from the raw files (pass `--spread` to include `[min-max]` ranges). Do not edit raw files; add new sessions next to them.
