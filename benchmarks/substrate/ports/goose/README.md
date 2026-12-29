# Goose ports

Goose ports of the substrate benchmark, both the C tier and the pure Goose variants.

## Files

`bench/`:

- `bench_ac.goose`: Aho-Corasick build and overlapping scan. Calls the C scan through `libs/ahocorasick` (`acnative`). Reports `ac_build_ns`, `ac_scan_ns`, `ac_packed_ns` and `ac_hits` as `dense:packed`.
- `bench_ac_pure.goose`: same workload with the Goose scan; `ac_packed_ns` equals `ac_scan_ns`.
- `bench_hash.goose`: 1M keys hashed through the C batch helpers in `libs/ahashmap` (`ahnative`).
- `bench_hash_pure.goose`: same workload hashed in pure Goose.
- `bench_btree.goose`: B+ tree workload, shared by the C tier and the pure variant.

`libs/` holds only the files those bench files import:

- `ahocorasick`: `ahocorasick.goose`, `acnative.goose`, `ahocorasick_c.c`, `ahocorasick.build`.
- `ahashmap`: `ahash.goose`, `ahashmap.goose`, `ahashmap_c.c`, `ahnative.goose`, `fxhash.goose`, `ahashmap.build`.
- `bbtree`: `bbtree.goose`, `bbtree_c.c`, `bmap64.goose`, `bn64.goose`, `bbtree.build`.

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

## Seeds and caveats

- All Goose bench binaries read the optional decimal environment variables `WORD_SEED_MUL`, `AC_HAY_SEED`, `BT_SEED` and `RM_ITERS`, falling back to the reference defaults when unset.
- The C tier moves only Aho-Corasick scanning and hashing to C. The pure variants keep those in Goose and share `goose-btree`.
- The published December 2026 Goose timings were recorded on the default seeds before an interior-merge child-offset and `IMIN` underflow bug in `libs/bbtree/bbtree.goose` was fixed. The current tree fixes that bug and matches the Rust reference sinks on the default, A, B and heavy-delete seed sets.
- The package tests, the golden fixtures (`testdata/*.tsv`) and the rest of the package tree are not in this repository.
