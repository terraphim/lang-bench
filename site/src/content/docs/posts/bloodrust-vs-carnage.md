---
title: "bloodrust Against carnage and Cargo: Two Different Speedups for the Rust Loop"
description: "On ripgrep, carnage 0.1.0 cuts a warm check after a body edit from 884 ms to 493 ms. The dev settings of bloodrust 0.4.0 leave that check alone and cut the warm build from 2,060 ms to 1,697 ms. They solve different problems. Includes what broke and what we did not test."
---

A Rust edit loop has two slow parts. `cargo check` waits for the compiler to look at your code and at the code that depends on it. `cargo build` and `cargo test` also wait for machine code and for the linker.

Two tools each go after one part. [bloodrust](https://github.com/bloodrustdev/bloodrust) 0.4.0 changes the build settings of Cargo. carnage 0.1.0 keeps a compiler running and checks fewer crates. We timed both beside plain Cargo, and looked for places where the speed costs something. You can get bloodrust and check what we did with it. For carnage we give no link, so you cannot repeat its figures from this post.

## The short version

- **For a warm check, carnage was faster.** After a body edit it took 493 ms. Cargo took 884 ms.
- **For a warm build, bloodrust was faster.** It took 1,697 ms where Cargo took 2,060 ms.
- **They are not rivals.** bloodrust did not speed up the check after a body edit. We timed no build with carnage.
- **Both have rough edges.** carnage printed warnings that Cargo did not. One command of bloodrust could not read the manifests of ripgrep.
- **Our view:** use the bloodrust settings if you wait for builds, and try carnage if you wait for checks. Before a merge, run plain Cargo.

## Two tools, two jobs

| Aspect | carnage 0.1.0 | bloodrust 0.4.0 |
|---|---|---|
| Main job | a faster check | faster builds |
| How | a resident compiler driver for exactly Rust 1.97.1, which skips downstream crates | settings for Cargo, and a set of extra commands |
| What we timed | check, and the tests of one crate | check, build, test and `recheck` |

The bloodrust settings that we timed come from one command, `cargo bloodrust init`. It wrote a Cargo config that links with LLD, sets `target-cpu=native`, turns debug information off (`debug = 0`) and sets `split-debuginfo = "unpacked"`. It replaced the config file of ripgrep to do so.

**The linker did not change between Cargo and bloodrust.** Both `rg` binaries record LLD 22.1.6, which comes with Rust 1.97.1. The machine also has a system LLD, 18.1.3, which no build used. So the gains below do not come from a new linker. They come from the other settings, and we did not separate those.

We also timed the same settings with Cranelift, a second code generator. That needs a nightly compiler, so it differs from the Cargo baseline in two ways. It also brings its own linker: that build records LLD 23.1.1.

## What we measured

The workload is [ripgrep 16.0.0](https://github.com/BurntSushi/ripgrep/releases/tag/16.0.0) at commit `669cb4c7`, with four build jobs on Linux x86-64. The stable toolchain is Rust 1.97.1 and the nightly is 1.100.0 of 10 September 2026. Every command started from an empty environment.

The machine has an Intel Core i9-12900K with 24 logical cores and 125 GiB of RAM, on Linux 6.8. It was busy with other work, with a load average between 50 and 75.

We ran five rounds and changed the order of the configurations between rounds. We made two kinds of edit in the crate `grep-regex`. A **body edit** changes the inside of one function. A **pub edit** adds a new `pub fn` in a private module, so nothing outside the crate can see it.

Times are medians of the five rounds, wall time only. The factor is the Cargo time divided by the other time, so a factor above 1 is faster than Cargo.

### Warm check

| Step | Cargo | carnage | bloodrust |
|---|---:|---:|---:|
| After a body edit | 884 ms | **493 ms** (1.79x) | 890 ms (0.99x) |
| After a pub edit | 849 ms | **471 ms** (1.80x) | 772 ms (1.10x) |

carnage reported that it skipped 4 downstream crates after the body edit and 9 after the pub edit.

Its log also names the path that each check took. After a body edit, round 1 took the path `body-only` and rounds 2 to 5 took `daemon-driver-targeted`. The median covers both.

bloodrust did not move the body edit, and this is what we expected. `cargo check` produces no machine code for your crates and links none of them. Its pub edit median is lower than that of Cargo, but the two ranges overlap (674 to 827 ms against 727 to 924 ms). We draw no conclusion from it.

### Warm build

| Step | Cargo | bloodrust | bloodrust, Cranelift |
|---|---:|---:|---:|
| After a body edit | 2,060 ms | 1,697 ms (1.21x) | **1,483 ms** (1.39x) |
| After a pub edit | 1,888 ms | 1,559 ms (1.21x) | 1,557 ms (1.21x) |

Cranelift was ahead after the body edit. After the pub edit, the two bloodrust configurations tied.

### Cold build and tests

| Step | Cargo | bloodrust | bloodrust, Cranelift |
|---|---:|---:|---:|
| Cold build, one run | 30.77 s | 24.31 s (1.27x) | 20.97 s (1.47x) |
| Full test after a body edit, four runs | 13.21 s | 10.63 s (1.24x) | not timed |

**The cold builds are one run each.** They ran in a fixed order, while the load average was between 66 and 75 (74.89 down to 66.27). Treat those factors as a hint.

The test row has four runs, not five. In round 2, `feature::f1414_no_require_git` failed for Cargo and for bloodrust alike. We left those two runs out of the medians and kept them in the raw file. Every other full run passed 1,388 tests. The ranges overlap here too: Cargo took 10.80 to 15.86 s and bloodrust 10.06 to 12.16 s.

### The carnage test command does less

`carnage test -p grep-regex` took a median of 5.30 s. Its first round took 22.39 s, when it had to build the tests.

Do not set that beside the 13.21 s of Cargo. It ran the 26 tests of one crate, not the 1,388 tests of the workspace.

## Did the speed cost anything?

### What held up

- **Same search output.** We ran one search with the `rg` that each build produced: Cargo, bloodrust and bloodrust with Cranelift. The sorted output had the same SHA-256 hash, `72601e62...d26a`. This compares what one command printed, not the binaries.
- **carnage refused broken code.** We put a name that does not exist into a function body. carnage exited with 1 and reported error `E0425` in 101.5 ms.
- **Cranelift passed one panic test.** The tests `lines::tests` of `grep-searcher` include one marked `#[should_panic]`. With the Cranelift of nightly 1.100.0, all 13 passed.

That last result is narrower than it looks. `cargo bloodrust init` still warns that stock nightly Cranelift does not unwind, so `Drop` is skipped after a panic and `catch_unwind` does not return an error. One passing test does not disprove that. Keep LLVM for tests of code that relies on unwinding.

### carnage warned where Cargo did not

In rounds 2 to 5, the carnage check after a body edit printed six warnings about unused imports in `grep-regex`. Plain Cargo printed none for the same edit. Round 1 printed none either.

These are the four rounds that took the `daemon-driver-targeted` path. We did not find the cause. The check succeeded each time, but a check whose warnings differ from those of Cargo is not a full substitute for it. If your CI turns warnings into errors, do not judge a change by these.

### recheck ran everything

bloodrust has a command, `cargo bloodrust recheck`, that runs only the tests that a change can affect. We edited `crates/regex/src/matcher.rs`. It reported one affected crate, `fuzz`, and then ran the tests of the whole workspace. All 1,388 passed. The median was 8,443 ms.

The reason is in its own TOML parser. In 0.4.0, that parser rejects a basic string that spans lines, written with `"""`. The root manifest of ripgrep and every crate under `crates/` use one for text such as the description. Only `fuzz/Cargo.toml` could be read, so the edited file seemed to belong to no crate.

The fallback is the safe direction: it ran more tests, not fewer. But on this workspace the command saves no test selection at all. Do not compare its time with our test row, because it ran straight after a full test, with everything built.

## What else bloodrust does

The dev settings are a small part of bloodrust, and carnage has no counterpart for most of the rest. We did not time or check any of these:

- release builds with thin or fat link-time optimisation, profile-guided optimisation and BOLT
- `hot-audit`, `cache-audit` and `gate --json`, which report on machine code, memory layout and proof commands
- library parts such as `BumpArena`, a single-producer queue, `io_uring` helpers and the `bloodrust-jit` crate
- optional hot kernels written in [Blood](https://blood-lang.org) and called through C, and an experimental backend in `backends/blood-llvm`

## Which one should you use?

- **You wait for builds or test binaries:** try the bloodrust dev settings. They stay inside Cargo. Read the diff that `init` makes first, because `--force` replaces your Cargo config, and `debug = 0` removes the debug information that a debugger needs.
- **You wait for `cargo check` in a workspace with many dependent crates:** try carnage, if you can use Rust 1.97.1.
- **You want both:** they work on different parts of the loop. We did not run them together, so we have no figure for that.
- **You need evidence before a merge:** run plain Cargo over the whole workspace.

`--dry-run` shows what bloodrust would write before it writes anything:

```sh
cargo install --git https://github.com/bloodrustdev/bloodrust cargo-bloodrust
cargo bloodrust init --dry-run --write-profiles --json
```

## What we did not check

- **One workspace on one busy Linux machine.** We did not test macOS or Windows.
- **A change to a public API.** Our pub edit never left its crate. A change that other crates can see may give carnage far less to skip.
- **Which setting gives the gain.** `target-cpu=native` and the two debug settings changed together.
- **CPU time and memory.** We recorded wall time only, and we did not count the cost of the resident carnage process.
- **Release performance.** Every build here is a development build.

**On this site:** [every post in this series](/posts/), and our language benchmarks. These measurements are only in this post.

An AI coding agent, Claude, drafted this post from the recorded timings and logs.
