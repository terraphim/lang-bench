# Test vectors for the ports

These files hold inputs and the output that the real Rust crates give for them. The package tests of the Goose port replay them. The `verify` modes of the V and Osprey ports read the same files.

## Files in the repository

| File | Rows | Content |
|---|---|---|
| `ac_cases.tsv` | 457 | The test tables of the aho-corasick crate, with the matches that the crate returns |
| `hash_vectors.tsv` | 124 | Inputs and hashes from ahash 0.8.12 and rustc-hash 2.1.3 |
| `btree_ops.tsv` | 5,900 | Map operations and the results of `std::collections::BTreeMap` |
| `fuzz_btree_nodel.tsv` | 6,000 | Random inserts, reads and length checks, without removals |
| `regex_corpus.txt` | 149 | Test strings from the regex crate |

Keys, patterns and texts are in hexadecimal.

We did not keep the program that wrote `fuzz_btree_nodel.tsv`. A plain Python dictionary gives the same result for all 6,000 rows.

## Write the vectors again

You need Rust. Run this from `benchmarks/substrate/corpus`:

```sh
cargo run --release --locked
git diff --exit-code ../testdata
```

The program writes the first three files with the real crates. `git diff` must print nothing.

## Write the random vectors

These files are larger, so they are not in the repository. Run this from `benchmarks/substrate/corpus`:

```sh
cargo run --release --locked -- fuzz
python3 fuzzgen_btree.py > ../testdata/fuzz_btree_py.tsv
```

| File | Rows | Content |
|---|---|---|
| `fuzz_ac.tsv`, `fuzz_ac_regex.tsv` | 51 cases | Random patterns, and the strings of the regex crate |
| `fuzz_hash.tsv`, `fuzz_hash_regex.tsv` | 8,298 | Random inputs, and the strings of the regex crate |
| `fuzz_btree.tsv` | 20,000 | Random map operations, with the results of `BTreeMap` |
| `fuzz_btree_py.tsv` | 9,000 | Random map operations, with the results of a Python dictionary |

The seeds are fixed, so each run writes the same bytes.

## Run the Goose package tests

You need the Goose compiler and `GOOSE_STDLIB`. See [ENVIRONMENT.md](../ENVIRONMENT.md). Run this from `benchmarks/substrate`:

```sh
goose ports/goose/libs/ahashmap/test_hash.goose
goose ports/goose/libs/ahashmap/test_map.goose
goose ports/goose/libs/ahocorasick/test_ac.goose
goose ports/goose/libs/bbtree/test_btree.goose
goose ports/goose/libs/bbtree/test_b64.goose
goose ports/goose/libs/bbtree/test_btree_merge.goose
```

To replay another file, build the test first and give it the path:

```sh
goose build -o test_btree ports/goose/libs/bbtree/test_btree.goose
./test_btree testdata/fuzz_btree.tsv
```

We ran all of this on 28 December 2026 with the pinned compiler, on macOS arm64. Every row passed:

| Test | Result |
|---|---|
| Hash vectors | 124 fixed and 8,298 random |
| Matcher | 340 checks: 315 cases from the crate and 25 of our own. 51 random cases |
| B+ tree | 5,900 fixed operations and 35,000 random ones |

The matcher test skips the other 142 rows of `ac_cases.tsv`. They test anchored search, which the port does not have.

**These vectors never found the B+ tree defect** that we repaired on 29 December 2026. They keep the tree too small. `test_btree_merge.goose` needs no file and finds it. [The Goose README](../ports/goose/README.md#the-b-tree-defect) has the details.
