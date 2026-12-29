# Osprey port

Osprey port of the substrate benchmark, 1,386 lines of Osprey plus a 171-line C bridge.

## Files

- `bench_ac.osp`: packed Aho-Corasick over byte classes; trie construction and matching run in Osprey.
- `bench_hash.osp`: aHash 0.8.12 and FxHash workloads.
- `bench_btree.osp`: B+ tree workload.
- `bridge.c`: the native bridge that owns cells, bytes and the clock, and provides the 128-bit multiply. Built into `libflashmap_bench.a`.
- `proof/`: a Lean 4 proof of the B+ tree arena index bound (`ArenaBounds.lean`), its README, lake files and toolchain pin. The proof covers natural-number arithmetic for valid node IDs and slots; machine-word overflow, the native bridge and tree invariants are outside the theorem.

## Build and run

```sh
clang -std=c11 -O3 -Wall -Wextra -Werror -c bridge.c -o /path/to/bin/bridge.o
ar rcs /path/to/bin/libflashmap_bench.a /path/to/bin/bridge.o
for b in ac hash btree; do
  OSPREY_OPT=-O3 LIBRARY_PATH=/path/to/bin osprey \
    bench_$b.osp --compile --quiet --warnings-as-errors \
    -o /path/to/bin/osprey-$b
done
```

Binaries are run with the `bench` subcommand (`osprey-ac bench`, and so on). `verify` mode replays the files in `benchmarks/substrate/testdata/`. Run it from `benchmarks/substrate`, after you write the random vectors with the commands in [the testdata README](../../testdata/README.md). We have not run it again since we published those files.

## Seeds and caveats

- Seeds are fixed at the reference defaults.
- `bench_ac.osp` performs one untimed scan before the timed scans.
- The C bridge is part of the port; a pure Osprey measurement is not claimed.
