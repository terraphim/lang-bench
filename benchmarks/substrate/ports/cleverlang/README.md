# Cleverlang port

Pure Cleverlang port of the substrate benchmark in one file, `bench.clvr` (818 lines), with Cleverlang's overflow and bounds checks left on. Seeds are compile-time constants near the top of the file (`WORD_SEED_MUL`, `AC_HAY_SEED`, `BT_SEED`); changing them means editing the constants and the matching Rust reference seeds.

## Build and run

`clever` is the compiler built at the pinned commit (see `ENVIRONMENT.md`). Keep stdin closed for every invocation:

```sh
clever check bench.clvr </dev/null
clever c bench.clvr --exe -o bench_o2 </dev/null
clang -std=c11 -O3 -march=native -w bench_o2.c -o bench_o3 -lpthread -lm
```

- `bench_o2` is Cleverlang's default native build: its own generated C compiled by `cc -std=c11 -O2`.
- `bench_o3` is the same generated C compiled by clang with `-O3` (and `-march=native` on x86-64 hosts; use `-mcpu=native` on Apple Silicon or drop the flag).

Harness names: `Cleverlang-O2` runs `clever-o2`, `Cleverlang` runs `clever-o3`. Run the binary with no arguments; it prints the eight timings and three sink lines.

`clever c` also writes `bench_o2.c` and `bench.proofs.json` next to the source; they are build artefacts and are not committed.
