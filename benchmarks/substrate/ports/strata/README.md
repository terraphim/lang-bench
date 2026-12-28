# Strata port

Strata 0.5.8 port of the substrate benchmark: 983 lines in the faithful version and 1,157 with the narrowed fast-hash variant.

## Files

- `main.strata`: the native Strata module (binary syntax tree). Strata stores code as syntax-tree module files, and this is the package source the compiler reads.
- `strata.toml`: package name (`strata-port`).
- `src/ac.st`, `src/hash.st`, `src/hash_inlined.st`, `src/btree.st`, `src/workload.st`: readable text renderings of the same code, kept for review. A directory with only these `.st` files checks as zero definitions; the build needs `main.strata`.

## Build and run

With the Strata 0.5.8 compiler (macOS arm64 only):

```sh
mkdir -p out
strata build --release -o out/bench
./out/bench
```

A clean build from this directory verified the code first (the compiler printed 65 proven, 3 fuzzed and 18 counterexample entries for the changed definitions, then built a 402,448 byte binary) and the binary matched the default Rust sinks. The compiler needs clang for code generation (`STRATA_CC` selects another C compiler).

## Options

```text
--word-mul <Int>         default 2654435761
--hay-seed <Int>         default 7
--bt-seed <Int>          default 11400714819323198485
--only <String>          all, ac, hash or btree (default all)
--hash-variant <String>  factored (default) or inlined
```

The harness runs `strata` for `Strata` and `strata --hash-variant inlined` for `Strata-inlined`.

## Seeds and caveats

- Seeds are CLI options, not environment variables, so the harness does not forward `WORD_SEED_MUL`, `AC_HAY_SEED` or `BT_SEED` here. Run the binary directly to check alternate seeds against the Rust reference.
- There is no removal-count option; the tree always removes `n / 2` keys, which equals the default `RM_ITERS` of 100,000 for `n = 200000`.
- The port performs one untimed Aho-Corasick scan before the timed scans.
- Strata 0.5.8 ships for macOS arm64 only. No Linux measurement exists in the recorded sessions.
- The faithful hash code calls `strata_enter` and `strata_leave` on every function entry and exit, even at `--release`, which makes its hashing about 85x the Rust reference. `--hash-variant inlined` narrows the hash helpers and lands around 10x to 13x on the loaded Mac session.
- The build writes its output to `out/`. The linker fails if that directory does not exist. Do not commit it.
