# Ports of the search libraries

Rows, new inputs, specifications and results for two posts: [Three ports of a search engine](https://lang-bench.dev/posts/three-ports-one-shared-mistake/) and [747 requirements for three search tools](https://lang-bench.dev/posts/747-requirements-33-wrong/).

Coding agents ported `ignore` 0.4.26 and `fff-search` 0.11.0 from Rust to Goose, Rattle and Blood. The Goose port also has the command-line program `terraphim-grep` 3.1.3.

**The source of the three ports is not in this repository.** You can repeat the original side of every comparison here. You cannot run the ports.

| Path | Content |
|---|---|
| `rows/` | The 664 shared rows, with the format in `FORMAT.md` |
| `reference/` | A Rust program that replays rows against the two original crates |
| `new-inputs/fff_score_twin.tsv` | 500 score rows that no port had seen, with the values of the original on an Apple processor |
| `new-inputs/score-pairs.tsv` | 15,480 pairs of query and path: original score, Blood score, Blood score with the wrong condition removed, and Rattle score |
| `new-inputs/compare_programs.py` | Generates folders and queries, and compares two builds of the search program |
| `specifications/` | What the three original programs do, in 747 requirements |
| `spec-rows/fff_score_twin.tsv` | 22 rows that we made from the fff-search requirements |
| `spec-rows/make_rows.py` | Writes that file |
| `results/spec-check.tsv` | The 33 requirements that were wrong, and what the program does |
| `results/spec-rows.tsv` | What each port gives for the 22 rows |
| `results/shared-rows.tsv` | Rows that each port passes and skips |
| `results/planted-faults.tsv` | What happens when an old mistake is put back |
| `results/new-inputs-goose.tsv` | All 10,000 cases of the Goose program against the original |
| `results/speed-one-core.json`, `results/speed-two-cores.json` | 31 timed rounds of the search programs, on one core and on two |
| `speed/` | The timing script, and the script that writes the small folder |
| `tests/` | Tests of the Python scripts and of the specification tables: `python3 tests/test_scripts.py` |
| `results/agent-work.tsv` | Changes, lines, review findings and tokens for each port |

## Repeat the original side

You need Rust 1.97 or later and a C compiler. Start in this folder.

```sh
cd reference
cargo run --locked --release
```

The last line is `rows=664 pass=658 fail=0 skipped=6` on macOS. On Linux it is `rows=664 pass=646 fail=0 skipped=18`, because 15 rows need macOS and 3 need Windows.

Check the 500 new rows:

```sh
cargo run --locked --release -- --dir ../new-inputs --file fff_score_twin.tsv
```

All 500 pass on an Apple processor. On an x86-64 processor with AVX2, 6 of them differ. The original gives other scores there.

Check the 22 rows from the specification:

```sh
cargo run --locked --release -- --dir ../spec-rows --file fff_score_twin.tsv
```

All 22 pass on an Apple processor. In this file, `assert` means that the expected value comes from the text of a requirement. An `observed` value was recorded from the crate.

Count the pairs that differ:

```sh
awk -F '\t' 'NR > 1 && $3 != $4 { n++; q[$1] } END { print n, length(q) }' ../new-inputs/score-pairs.tsv
```

It prints `20 5`: 20 pairs from 5 queries. That is Blood. For Rattle, use `$6` in place of `$4`. The result is the same.

## Compare two programs

`compare_programs.py` needs two builds of a program with the command line of `terraphim-grep`. Our seeds were 20261228, 1, 2, 3 and 4, with 2,000 cases each.

```sh
python3 new-inputs/compare_programs.py --reference ORIGINAL --port PORT \
  --work EMPTY_FOLDER --seed 1 --cases 2000 --out result.json
```

The work folder must be new or empty, and it must not be inside a Git repository.

## The timing

The page [Search tools](https://lang-bench.dev/results/search-tools/) shows the results. In the result files, `Rust` is the original `terraphim-grep`.

`speed/speed.py` runs every program once in each round, in a shuffled order. It stops when the output or the exit code of a port differs from the original. It reads the commands from a JSON file with the keys `scratch`, `programs`, `trees` and `queries`.

- **small:** 400 files, 0.8 MB, written by `speed/make_small.py`.
- **large:** the 4,961 files of the Goose repository at commit `3fcfb2f`, 25 MB.
- **ripgrep 14.1.0:** it prints every matching line and does not rank files, so the script does not compare its output.
- **Host:** the machine of the other Linux sessions, on CPU 12 for one core and CPU 12 and 14 for two. The machine keeps these cores free for benchmarks. The result files name the cores in `cores`.
- **Date and load:** 29 December 2026. The other cores were busy, and the one-minute load average rose from 2.8 to 15.7.

The programs run on the cores that the script may use, so choose them when you start it:

```sh
taskset -c 12 python3 speed/speed.py CONFIG.json one-core.json --rounds 31
taskset -c 12,14 python3 speed/speed.py CONFIG.json two-cores.json --rounds 31
```

## How we made the results

- **Shared rows:** one run of every port at a fixed revision on 28 December 2026. Goose and Rattle ran on Linux x86-64. Blood ran on macOS.
- **Planted faults:** one change at a time in a private copy of each port, then the shared score rows. Each port has a control run without a change. Rattle stops at its first wrong value, so its log does not list every row.
- **Rows from the specification:** one run of every port on 29 December 2026, at the same revisions as the shared rows. Goose and Rattle ran on Linux x86-64. Blood ran on macOS.
- **Specification check:** runs of the original programs, a comparison with the source, and models in Z3, TLA+ and Lean 4. The models are not in this repository.
- **Agent work:** counts from our private repositories up to the same revisions. We read the review comments and decided which findings held. A few cases are open to argument.
- **Tokens:** only changes that we could match to a record by branch name: 33 of 63. The totals are lower bounds.

## Known limits

- `observed` rows record what the original did. 47 of the 74 score rows are of this kind.
- `test_lines` counts test data that is written as code. Each language does this in a different way.
- The corrected Blood score comes from a private copy. We have not run the other tests of Blood on it.
