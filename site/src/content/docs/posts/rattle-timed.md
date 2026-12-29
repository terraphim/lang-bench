---
title: "Rattle, Timed: Fast Code, and Proofs That Cost Ten Seconds per Build"
description: "We left Rattle out of our December benchmark because its compiler takes hours to build. That was a poor reason. Now it is timed: 0.37x to 1.36x of our Rust reference over eight workloads, with outputs that match on three seed sets."
---

On 23 December we published [Blood against Goose and Rattle](/posts/blood-vs-goose-rattle/) with no timing for Rattle. The reason we gave was the long build of its compiler. Then we were asked why we did not just run it, because we had a whole machine for it. There was no technical reason. We took the cheap option.

So we did the work. We built the compiler, got a Rattle port of the same four workloads, checked it with inputs that its author had not seen, and timed it.

## The short version

- **Rattle takes 0.37 to 1.36 times as long as our Rust reference.** It takes less time on seven of the eight workloads. The matcher build is the exception.
- **With and without proofs, the times are close.** The ratios differ by at most 0.03. The instruction listings of the port match in both builds, once the addresses of data are masked.
- **The proofs cost build time.** The port builds in about 0.8 seconds without them and in 8 to 13 seconds with them.
- **The outputs match Rust on three seed sets,** and the raw files record every run. Rattle and Blood are the first two languages here with a **cleared** verdict.
- **The proofs cover memory safety only.** They do not say that a hash is the right hash.

Below 1.00 the port ran faster than our Rust reference code. That does not mean the language beat Rust. The reference calls its crates the way an application does, and each port is one tuned program.

## The port

A coding agent wrote the port: Kimi K3.1 Pro, in one session of 11.7 minutes. It had the Rust reference, the test vectors and our Blood port, and it followed the algorithms of the Blood port. This makes Blood the closest comparison here, because both programs have the same design.

The result is 1,504 lines of Rattle. It has no foreign code, no `unsafe` block, no contract and no axiom. That surprised us. Rattle is known for its contracts, but this code needed none for the memory safety proofs. The programmer writes ordinary code, and the build proves it or fails.

We kept part of the test data back from the agent:

- **37,349 rows of random vectors:** every row passed.
- **Four new seed sets:** the outputs were the same as Rust, with and without proofs.

The agent also met one real mistake. Its first matcher reported an empty match directly after a longer one. The test table of the Rust crate caught it in 21 rows.

## The timings

We timed all ports again in the same rounds, in a new shuffled order for each round. Each cell shows session 1 / session 2, as a ratio to the Rust median.

| Workload | Rust, ms | Rattle | Rattle without proofs | Blood |
|---|---|---|---|---|
| Matcher build | 0.42 | 1.36 / 1.36 | 1.33 / 1.39 | 1.12 / 1.19 |
| Matcher scan | 47.24 | 0.87 / 0.87 | 0.87 / 0.87 | 0.81 / 0.81 |
| aHash | 2.51 | 0.89 / 0.88 | 0.89 / 0.86 | 0.79 / 0.78 |
| FxHash | 2.34 | 0.95 / 0.95 | 0.94 / 0.92 | 0.92 / 0.90 |
| Map insert | 22.76 | 0.71 / 0.70 | 0.71 / 0.70 | 0.79 / 0.78 |
| Map read | 16.36 | 0.85 / 0.82 | 0.85 / 0.83 | 0.90 / 0.88 |
| Map remove | 8.69 | 0.87 / 0.86 | 0.87 / 0.86 | 0.95 / 0.93 |
| Ordered walk | 0.43 | 0.37 / 0.37 | 0.38 / 0.36 | 0.21 / 0.19 |

Read the table by group:

- **Matcher and hashes:** Blood takes less time than Rattle on all four rows.
- **Map changes and reads:** Rattle takes less time than Blood on insert, read and remove.
- **Ordered walk:** both take far less time than Rust, and Blood takes about half the time of Rattle.

The Rust times in the table are the medians of session 1. The sessions have 31 and 11 rounds. Goose ran in the same rounds, and its figures are on [the results page](/results/substrate/).

## Other seeds

A match on one seed is weak evidence. Our Goose B+ tree matched Rust on the default seed and failed on every other seed that we tried.

So we recorded two more sessions of 11 rounds, with seed sets A and B. Rust, Blood and both Rattle builds ran in each round. The harness compares every output with Rust on every run, and writes no file when one differs. Both files exist, so every output matched.

This closes a gap in our own rules. A verdict of **cleared** needs matches on other seeds that are in the raw files. Until now no language had that. Blood had matched on other seeds, but we had not kept those runs. Now Blood and Rattle are both cleared for all three workload groups.

## What the proofs cost

### Run time

The timings show small gaps between the two builds. FxHash took longer in the build with proofs in 42 of 64 rounds. The median gap in the four sessions was between 0.4 per cent less and 2.4 per cent more. We do not know the cause. The place of the code in memory can have such an effect, but we did not test that.

We also compared the machine code of the two timed programs, function by function:

- **Instructions:** the listings of all 31 functions of the port match, 19,003 instructions in total. Constants and direct call targets are part of the comparison. The addresses of data are masked, because they move.
- **Data:** in 21 functions, the first 16 bytes behind each address of read-only data match too. In the other ten, one address has other bytes behind it. We traced it to the allocator object, which is empty.
- **Test of the comparison:** we changed one bit of a hash constant in a copy, and the target of one call in another. It found both.

This check compares listings. It does not measure speed, and it does not prove that the proofs are free.

### Build time

We built the port three times with proofs and three times without. Before each build we changed code in every file, so that the build tool could not reuse a result. The compiler was already built.

| Build | Run 1 | Run 2 | Run 3 |
|---|---|---|---|
| Without proofs | 0.80 s | 0.74 s | 0.77 s |
| With proofs | 8.49 s | 13.18 s | 9.38 s |

The machine also did other work at that time, so read this as a rough size. A proof that adds about ten seconds to 1,504 lines is a cost that a developer will notice in each edit, and that a build server will not.

The first build is another matter. The Rattle compiler took us 1 hour and 56 minutes on 20 threads. The project says 4 to 6 hours on 12 cores. You pay it once for each compiler version.

## How we timed it

- **Host:** the same machine as our other Linux sessions.
- **Core:** CPU 12, one of two cores that this machine keeps free for benchmarks. Our earlier sessions used CPU 10.
- **A run that we threw away:** our first session used CPU 10 again. Rust was 30 to 45 per cent slower than in December, and the ratios had moved. Another process was stuck on that core. We moved to the free core and recorded both sessions again. The files here are from the free core only.
- **Load:** the one-minute load average was between 3.9 and 4.5, from work on the other cores.

Do not compare the milliseconds here with those of our older sessions. Compare ports inside one session.

## What we did not check

- **The proof system.** In our [post of 18 December](/posts/rattle-vs-goose-proofs-that-reach-the-bytes/) we tested its proof checker with 18 probes. We did not check that the Rattle compiler passes it the right claims.
- **Contracts.** This port proves memory safety. We have not tried to prove that a map returns what was put into it.
- **Run-time checks.** We have not looked at which bounds checks remain in the machine code of either build.
- **Other machines.** Rattle runs on x86-64 Linux only, and we have one such host.
- **Memory use and the size of the executables.**

## Our view now

The two posts of December said that Rattle stays a design comparison until someone pays for the bootstrap. The price was two hours of machine time and 12 minutes of agent time. We should have paid it before we published.

For our search tools, Rattle is now a measured option on Linux. It has the speed of our other fast ports, and a build that refuses unsafe memory use. Its limits have not changed: one platform, and a research preview without support.

**On this site:** [the Rattle page](/languages/rattle/) with all four sessions, and [the design comparison of Rattle and Goose](/compared/rattle/).
