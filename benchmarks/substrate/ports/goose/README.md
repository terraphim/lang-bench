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
- `bbtree`: `bbtree.goose`, `bbtree_c.c`, `bmap64.goose`, `bn64.goose`, `bbtree.build`. Tests: `test_btree.goose`, `test_btree_merge.goose`, `test_b64.goose`.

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

## The B+ tree defect

Until 29 December 2026 the B+ tree matched Rust on the default seed and failed on others. A merge of two interior nodes copied the keys first, and that moved the count that the child copy used as its offset. So the children went to the wrong slots, and a later search followed a wrong link.

The repair in `libs/bbtree/bbtree.goose` keeps the offset from before the key copy. The same change lowers `IMIN` from 32 to 31, the usual minimum for an interior node with 32 children. The outputs do not need that second part.

`test_btree_merge.goose` removes keys until interior nodes merge. It fails on the old tree and passes on the repaired one. The recorded map operations in `testdata/` keep the tree too small for such a merge, so they never found the defect.

To see the old tree fail, take it from the last commit that had it. Run this from this folder:

```sh
git show df17c73:./libs/bbtree/bbtree.goose > libs/bbtree/bbtree.goose
goose build -o old-btree bench/bench_btree.goose
git checkout libs/bbtree/bbtree.goose
BT_SEED=42 ./old-btree
BT_SEED=42 /path/to/bin/rust | grep bt_sink
```

| Seed | Old tree | Rust `bt_sink`, and the repaired tree |
|---|---|---|
| default | the same as Rust | `44189:20760:1993056232726732516` |
| 42 | stops: index -1 out of bounds at `bbtree.goose:78`, exit code 1 | `44383:20658:4132281690717406748` |
| 987654321 | stops, same place | `43876:20906:2027887058393056517` |
| 7 | stops, same place | `44314:20716:935273169551160979` |
| 1 | **exit code 0, wrong result** `44474:20680:3336299714703688378` | `44474:20696:3266298573662807631` |

On 29 December 2026 we also ran 128 combinations of seeds and removal counts on Linux. The old tree crashed on 86, gave a wrong output on 3 and matched on 39. The repaired tree matched on all 128.

## Seeds and caveats

- All Goose bench binaries read the optional decimal environment variables `WORD_SEED_MUL`, `AC_HAY_SEED`, `BT_SEED` and `RM_ITERS`, falling back to the reference defaults when unset.
- The C tier moves only Aho-Corasick scanning and hashing to C. The pure variants keep those in Goose and share `goose-btree`.
- The timing sessions `interleave-goose-*` use the repaired B+ tree. All older sessions timed the old tree, on the default seeds.
