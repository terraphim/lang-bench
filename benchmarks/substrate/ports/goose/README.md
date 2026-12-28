# Goose ports

Goose ports of the substrate benchmark, both the C tier and the pure Goose variants.

## Files

`bench/`:

- `bench_ac.goose`: Aho-Corasick build and overlapping scan. Calls the C scan through `libs/ahocorasick` (`acnative`). Reports `ac_build_ns`, `ac_scan_ns`, `ac_packed_ns` and `ac_hits` as `dense:packed`.
- `bench_ac_pure.goose`: same workload with the Goose scan; `ac_packed_ns` equals `ac_scan_ns`.
- `bench_hash.goose`: 1M keys hashed through the C batch helpers in `libs/ahashmap` (`ahnative`).
- `bench_hash_pure.goose`: same workload hashed in pure Goose.
- `bench_btree.goose`: B+ tree workload, shared by the C tier and the pure variant.

`libs/` holds the files those bench files import, and the package tests:

- `ahocorasick`: `ahocorasick.goose`, `acnative.goose`, `ahocorasick_c.c`, `ahocorasick.build`. Test: `test_ac.goose`.
- `ahashmap`: `ahash.goose`, `ahashmap.goose`, `ahashmap_c.c`, `ahnative.goose`, `fxhash.goose`, `ahashmap.build`. Tests: `test_hash.goose`, `test_map.goose`.
- `bbtree`: `bbtree.goose`, `bbtree_c.c`, `bmap64.goose`, `bn64.goose`, `bbtree.build`. Tests: `test_btree.goose`, `test_b64.goose`.

The bench files import `../libs/<package>`, so keep `bench/` and `libs/` side by side. The `.build` files set `c_sources`; without them the C tier fails to link.

## Build and run

With the Goose compiler (v2026.5) and `GOOSE_STDLIB` pointing to the checkout's `stdlib`:

```sh
export GOOSE_STDLIB=/path/to/goose/stdlib
for b in ac hash btree ac_pure hash_pure; do
  goose build -o /path/to/bin/goose-$b bench/bench_$b.goose
done
```

Binaries used by the harness: `goose-ac`, `goose-hash`, `goose-btree` for `Goose`; `goose-ac_pure`, `goose-hash_pure`, `goose-btree` for `Goose-pure`. Run each binary directly with no arguments.

## Run the package tests

The tests replay vectors from the real Rust crates. [The testdata README](../../testdata/README.md) has the commands and our results.

## Make the B+ tree fail

The B+ tree matches Rust on the default seed and fails on others. Change the seed in the benchmark, from `benchmarks/substrate`:

```sh
sed 's/0x9e3779b97f4a7c15/42/' ports/goose/bench/bench_btree.goose > ports/goose/bench/seed42.goose
goose build -o seed42 ports/goose/bench/seed42.goose
./seed42
BT_SEED=42 /path/to/bin/rust | grep bt_sink
```

| Seed | Goose | Rust `bt_sink` |
|---|---|---|
| default | the same as Rust | `44189:20760:1993056232726732516` |
| 42 | stops: index -1 out of bounds at `bbtree.goose:78`, exit code 1 | `44383:20658:4132281690717406748` |
| 987654321 | stops, same place | `43876:20906:2027887058393056517` |
| 7 | stops, same place | `44314:20716:935273169551160979` |
| 1 | **exit code 0, wrong result** `44474:20680:3336299714703688378` | `44474:20696:3266298573662807631` |

We ran these on 28 December 2026 on macOS arm64 with the pinned compiler. We do not know the cause. It may be our library or the generated C.

## Seeds and caveats

- All Goose ports use the default seeds; they do not read the seed environment variables or accept seed options. The harness compares their sinks with Rust for the same child environment, so select `Goose` only on the default seeds or with Rust at matching defaults.
- The C tier moves only Aho-Corasick scanning and hashing to C. The pure variants keep those in Goose and share `goose-btree`.
- The published timings of the Goose B+ tree use the default seeds only.
