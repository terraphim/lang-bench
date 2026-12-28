# Subrosa, mbx and Cargo

This folder holds the scripts and the raw results behind the post [Subrosa against mbx and Cargo](https://lang-bench.dev/posts/subrosa-vs-mbx-vs-cargo/). It is a separate experiment. It has nothing to do with the substrate benchmark.

## Make the article tables from our raw data

```sh
python3 benchmarks/subrosa/summarize.py benchmarks/subrosa/results/ripgrep-rounds-11-15.txt
```

The output holds both tables of the article: wall time and CPU time.

## Run the experiments

You need Linux x86-64, Rust 1.97.1 from rustup, `git`, `jq`, and `gcc` with a static C library. You also need these two programs:

- [Subrosa 0.3.0](https://github.com/rebasedinc/subrosa/releases/tag/subrosa-v0.3.0)
- [mbx 2.6.1](https://github.com/jdx/mr-boxington/releases/tag/v2.6.1), only for the timings

```sh
export WORK=$HOME/subrosa-work   # a short path, because Subrosa limits the length of its socket path
export SR=/path/to/sr
export MBX=/path/to/mbx

cd benchmarks/subrosa
bash probe.sh                       # nine changed inputs, about 30 seconds
bash habits.sh                      # eleven test habits, about 30 seconds
bash ripgrep.sh setup
bash ripgrep.sh round 1 cargo mbx sr | tee my-rounds.txt    # about two minutes
python3 summarize.py my-rounds.txt
```

`bash ripgrep.sh rounds` runs the five rounds of the article in the same rotated order.

Your times will differ from ours. These results must not differ:

- All three tools report 1,388 passing tests.
- The repeat run of Subrosa reuses 1,384 passes, and the run after the edit reuses 811.
- `probe.sh` ends with `8 caught, 1 missed, 0 unclear`. We added the third count after we recorded `results/2026-12-28-probe.txt`, so that file has the first two only. Subrosa misses plant `h`, which reads its file with a `syscall` instruction.

## Files

| Path | Content |
|---|---|
| `common.sh` | Runs one tool with a clean environment, four jobs and its own store |
| `ripgrep.sh` | The timings on ripgrep 16.0.0 |
| `probe.sh`, `probe/`, `probe-rustix/`, `static-cat.c` | The search for false reuse. The `unsafe` system call in `probe/` is deliberate |
| `habits.sh`, `habits/` | The eleven test habits |
| `summarize.py` | The tables |
| `results/` | The raw results |

## Results

| File | Content |
|---|---|
| `ripgrep-rounds-11-15.txt` | The timings of the article. Columns: store, tool, step, wall, user, system, exit code, load |
| `ripgrep-pass-counts-11-15.txt` | The passes in each of those runs |
| `habits-runs.txt` | Each habit test, as run or reused |
| `probe-run3.jsonl` | The state before any change |
| `probe-plant-h.jsonl` | The false pass |
| `probe-verify-h.jsonl` | The same change with `--verify-reuse`, which finds it |
| `cargo-control-plant-h.txt` | Cargo fails on the same change |
| `2026-12-28-probe.txt` | A new run of `probe.sh` from this folder |
| `2026-12-28-ripgrep-round.txt` | One new round of `ripgrep.sh` from this folder |

In the three `probe-*.jsonl` files we replaced our home folder with `<home>`.

## What is different from the first runs

- We merged our first scripts into these four, and made the paths into variables.
- We did not keep the output of the first run for the other eight plants. `2026-12-28-probe.txt` holds them all.
- For the new run we built both programs from their release tags. The toolchain that Subrosa pins was not available to us, so we built it with `nightly-2026-11-18`.
- The article also gives three figures from a private workspace: 156 tests, 66 reused and 112 reused. You cannot reproduce those.
