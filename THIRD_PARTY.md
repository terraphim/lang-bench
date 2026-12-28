# Third party notices

This file records upstream projects and dependencies used by the benchmark. It is not a licence grant for this repository. [NOTICE](NOTICE) holds that.

## Not distributed here

No compiler, runtime, toolchain, downloaded archive or third-party binary is included in this repository. Build instructions in `benchmarks/substrate/ENVIRONMENT.md` refer to separately installed tools.

| Upstream project | Used for | Licence recorded during the benchmarks | Bundled here? |
|---|---|---|---|
| Rust, rustc and cargo | Rust reference build | MIT OR Apache-2.0 | no |
| Blood | running the Blood port | MIT | no |
| Goose | building the Goose ports | Apache-2.0 | no |
| V | building the V port | MIT | no |
| Osprey | building the Osprey port | not checked | no |
| Lean 4 and lean4export | checking the Osprey port's proof | Apache-2.0 | no |
| Cleverlang | building the Cleverlang port | Apache-2.0 WITH LLVM-exception | no |
| Strata | building and running the Strata port | no licence file in the 0.5.8 snapshot | no |
| Rattle | design comparison, and probes of its proof checker AnTT | Apache-2.0 | no; the Rattle compiler was not built or benchmarked |
| Subrosa | the build tool post | Apache-2.0 | no |
| mbx (mr boxington) | the build tool post | MIT | no |
| ripgrep | workload of the build tool post | Unlicense OR MIT | no |

## Copied test data

| File | From | Licence |
|---|---|---|
| `benchmarks/substrate/corpus/src/ac_tests.rs`, and the texts in `testdata/ac_cases.tsv` | the test tables of aho-corasick 1.1.3 by Andrew Gallant | Unlicense OR MIT. We use them under the Unlicense |
| `benchmarks/substrate/testdata/regex_corpus.txt` | strings from the test data of the regex crate, by The Rust Project Developers | MIT OR Apache-2.0. We use them under Apache-2.0. [LICENSE](LICENSE) has the text |

## Rust crates

The Rust reference resolves these crates from crates.io; they are not vendored. Names, versions and licence strings are taken from `reference/rust/Cargo.lock` and each crate's `Cargo.toml` metadata.

| Crate | Version | Licence declared by the crate |
|---|---|---|
| aho-corasick | 1.1.3 | Unlicense OR MIT |
| ahash | 0.8.12 | MIT OR Apache-2.0 |
| rustc-hash | 2.1.3 | Apache-2.0 OR MIT |
| cfg-if | 1.0.5 | MIT OR Apache-2.0 |
| getrandom | 0.3.4 | MIT OR Apache-2.0 |
| libc | 0.2.192 | MIT OR Apache-2.0 |
| memchr | 2.8.4 | Unlicense OR MIT |
| once_cell | 1.21.4 | MIT OR Apache-2.0 |
| proc-macro2 | 1.0.107 | MIT OR Apache-2.0 |
| quote | 1.0.47 | MIT OR Apache-2.0 |
| r-efi | 5.3.0 | MIT OR Apache-2.0 OR LGPL-2.1-or-later |
| syn | 2.0.119 | MIT OR Apache-2.0 |
| unicode-ident | 1.0.27 | (MIT OR Apache-2.0) AND Unicode-3.0 |
| version_check | 0.9.5 | MIT/Apache-2.0 |
| wasip2 | 1.0.4+wasi-0.2.12 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT |
| wit-bindgen | 0.57.1 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT |
| zerocopy | 0.8.66 | BSD-2-Clause OR Apache-2.0 OR MIT |
| zerocopy-derive | 0.8.66 | BSD-2-Clause OR Apache-2.0 OR MIT |

`substrate_ref` is the project's own Cargo package.

## Site

`site/bun.lock` pins every package that the site installs. The packages are not in this repository. These are the direct ones, with the licence that each package declares.

| Package | Version | Licence | In the built site? |
|---|---|---|---|
| astro | 7.5.3 | MIT | small scripts and styles |
| @astrojs/starlight | 0.43.4 | MIT | components, scripts and styles |
| @astrojs/rss | 4.0.20 | MIT | no |
| sharp | 0.35.6 | Apache-2.0 | no |
| Onest, Space Grotesk and JetBrains Mono, from Fontsource | 6.0.1 | OFL-1.1 | font files |

The three verdict icons in `site/src/components/VerdictBadge.astro` are from Font Awesome Free 6.7.2 by Fonticons, Inc. Their licence is CC BY 4.0.

## Port sources

We wrote the files under `benchmarks/substrate/ports/`, `benchmarks/subrosa/` and `benchmarks/antt-probe/`. The licences in the first table cover the compilers and their own code. They do not cover the port files.
