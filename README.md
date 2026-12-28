# lang-bench

Same bits, or no score.

We port real Rust library code to other languages. A port gets a timing only when its output matches the Rust reference, bit for bit. This repository holds the site [lang-bench.dev](https://lang-bench.dev), the benchmark code and the raw measurements behind it.

The first suite measures four **building blocks of a search tool**: Aho-Corasick, aHash, FxHash and an ordered map. Its folder is called `substrate`, which was our working name for them.

## What is here

| Path | Content |
|---|---|
| `benchmarks/substrate/reference/rust/` | The Rust reference that defines the expected output |
| `benchmarks/substrate/ports/` | Source of the Blood, Cleverlang, Goose, Osprey, Strata and V ports, each with a build note |
| `benchmarks/substrate/harness/` | The timing harness, its schema and its tests. Python standard library only |
| `benchmarks/substrate/results/` | Five recorded sessions, their run logs and the script that makes the tables |
| `benchmarks/substrate/METHOD.md` | Workloads, output checks, ratio definition and port differences |
| `benchmarks/substrate/ENVIRONMENT.md` | Tool versions and build commands |
| `benchmarks/substrate/testdata/`, `benchmarks/substrate/corpus/` | Test vectors from the real Rust crates, and the program that writes them |
| `benchmarks/search-ports/` | Shared rows, new inputs and results for the ports of the search libraries |
| `benchmarks/subrosa/` | Scripts and raw results of the Subrosa, mbx and Cargo post |
| `benchmarks/antt-probe/` | The probes of the Rattle proof checker, and their logs |
| `site/` | The Astro site. It builds its tables from the raw files |
| `redirect/` | The redirect from language-benchmarks.dev to the same path on lang-bench.dev |
| `LICENSE`, `LICENSE-CC-BY-4.0.txt`, `NOTICE` | The licences, and what each one covers |
| `PROVENANCE.md`, `THIRD_PARTY.md` | Where each file came from, and the licences of other projects |

## What is not here

- **A Rattle port of these four workloads.** We compared its design and probed its proof checker. We built the Rattle compiler on 25 December 2026, after the two posts about it. The port exists since 28 December 2026 and is not in this repository. We have no timing yet.
- **The source of the search ports.** `benchmarks/search-ports/` has the rows and the results. It can run the original crates, not the ports.
- **Compilers and binaries.** Install the compilers from their own projects.
- **The private workspace** behind three figures of the Subrosa post: 156 tests, 66 reused and 112 reused.

## How to read a ratio

The ratio is the median time of the port divided by the median time of the Rust reference, in the same session. Below 1.00 the port ran faster than our Rust reference code. That does not mean that the language beat Rust. The reference calls its crates the way an application does, and each port is one tuned program.

The results tables, the charts and the data file give no timing for a **benched** port, because its output was wrong or it crashed on a seed that we tested. The Goose B+ tree is benched. Its default-seed timings stay in the raw files and in `RESULTS.md`, because those are the record of what we ran. The posts in `site/src/content/docs/posts/` are dated records too, so they keep the timings that we published, below a correction notice.

## Reproduce a post

[lang-bench.dev/reproduce](https://lang-bench.dev/reproduce/) lists the code, the raw files and the commands for each post, and what you cannot reproduce.

## Run it

Build the Rust reference:

```sh
mkdir -p /tmp/lang-bench-bin
cd benchmarks/substrate/reference/rust
cargo build --release --locked --bin bench
cp target/release/bench /tmp/lang-bench-bin/rust
cd -
```

Build the ports that you want with the commands in [ENVIRONMENT.md](benchmarks/substrate/ENVIRONMENT.md). Then run a session:

```sh
python3 benchmarks/substrate/harness/interleave.py \
  --bin-dir /tmp/lang-bench-bin \
  --languages Rust,Blood,Cleverlang,V \
  --rounds 11 --seed 12345 \
  --out my-session.json
```

The harness compares every output with Rust on every run. If one differs, it stops and writes no file. On Linux, add `--pin-cpu N` to keep every run on one core.

Check the harness, and make the tables again from the raw files:

```sh
python3 benchmarks/substrate/harness/tests/test_interleave.py
python3 benchmarks/substrate/results/summarize.py
```

## Build the site

You need [bun](https://bun.sh), Node 22.12 or later, and Python 3.9 or later.

```sh
cd site
bun ci
bun test tests
bun run build
```

The build reads the raw files and checks every output against Rust. It stops when an output, a port or a round is missing. It also stops on a wrong output, unless that workload is benched.

The site and the redirect are two Cloudflare Workers that serve static files. Each folder has a `wrangler.jsonc`.

## Report an error, or send a better port

Open an issue. A correction needs the raw output, the seeds and the compiler version. A port must print the same output lines as the Rust reference on the default seeds and on seed sets A and B in [METHOD.md](benchmarks/substrate/METHOD.md). Say who wrote it and under which licence.

## Licence

The code is under the [Apache License 2.0](LICENSE). The text and the data are under [CC BY 4.0](LICENSE-CC-BY-4.0.txt). [NOTICE](NOTICE) says what each licence covers.
