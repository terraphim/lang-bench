---
title: "Dewdrop, Timed: a 30 ms Build, and a Rust Front End That Gave Wrong Results"
description: "Dewdrop compiles six languages without LLVM. Our four workloads in Dew take 0.18x to 1.75x of our Rust reference. Its Rust front end refused the reference, and built parts of it that print wrong results without an error."
---

[Dewdrop](https://dewdrop.sh) is a new compiler for six languages: its own language Dew, and Rust, Zig, C99, Lean 4 and K1. It uses no LLVM, and on Linux its programs need no C library. Version 0.8.0 came out on 29 December.

We did two things with it. We ported our four workloads to Dew and timed them. Then we gave it our Rust reference, because the project says that it compiles Rust.

## The short version

- **Dew code takes 0.18 to 1.75 times as long as our Rust reference.** It takes longer on seven of the eight workloads. The ordered walk is the exception.
- **It is slower than our Blood and Rattle ports** on the same seven workloads. All three have the same design.
- **The build is very fast.** The whole port compiles in about 30 ms.
- **The outputs match Rust on three seed sets,** and the raw files record every run. Dewdrop is **cleared** for all three workload groups.
- **The Rust front end did not compile our reference.** It built two parts of it without an error, and both printed wrong results.

Below 1.00 the port ran faster than our Rust reference code. That does not mean the language beat Rust. The reference calls its crates the way an application does, and each port is one tuned program.

## The port

A coding agent wrote the port: Claude Opus 5.6, in about 15 minutes with the tuning. It had the Rust reference, the test vectors and our Blood port, and it followed the algorithms of the Blood port.

The result is 1,554 lines of Dew in six files, and six unit tests. It has no foreign code and no `unsafe` block.

Then we froze the source and gave it inputs that were not used before:

- **37,349 rows of random vectors:** no row failed.
- **Four new seed sets:** the outputs were the same as Rust.

The agent that wrote the port also ran these checks. For Rattle, the two were separate.

We also planted five faults in copies of the port. The unit tests found four of them. They missed a wrong block loop in aHash, and the hash vectors found that one. The published map vectors missed both faults in the B+ tree, and the random rows found one of the two. One kind of check was not enough.

## The timings

We timed all programs in the same rounds, in a new shuffled order for each round. Each cell shows session 1 / session 2, as a ratio to the Rust median.

| Workload | Rust, ms | Dewdrop | Blood | Rattle |
|---|---|---|---|---|
| Matcher build | 0.42 | 1.75 / 1.75 | 1.16 / 1.18 | 1.38 / 1.36 |
| Matcher scan | 45.80 | 1.21 / 1.22 | 0.83 / 0.84 | 0.89 / 0.90 |
| aHash | 2.65 | 1.58 / 1.57 | 0.77 / 0.75 | 0.86 / 0.86 |
| FxHash | 2.57 | 1.38 / 1.37 | 0.86 / 0.84 | 0.87 / 0.88 |
| Map insert | 23.20 | 1.13 / 1.13 | 0.78 / 0.78 | 0.69 / 0.69 |
| Map read | 16.69 | 1.18 / 1.18 | 0.88 / 0.89 | 0.82 / 0.83 |
| Map remove | 8.86 | 1.26 / 1.26 | 0.93 / 0.95 | 0.85 / 0.86 |
| Ordered walk | 0.46 | 0.18 / 0.18 | 0.20 / 0.20 | 0.36 / 0.35 |

Read the table by group:

- **Map changes and reads:** Dewdrop takes 13 to 26 per cent longer than Rust. This is its closest group.
- **Matcher and hashes:** it takes 21 to 75 per cent longer than Rust. The Blood port takes about half the time of Dewdrop for aHash.
- **Ordered walk:** it takes about as long as Blood, and half as long as Rattle.

The sessions with seed sets A and B give similar ratios, from 0.17 to 1.77. They are on [the results page](/results/substrate/).

The project publishes its own figures over 131 programs. There, Dew takes 1.05 times as long as Clang `-O3`, and 0.97 times as long as Blood. We did not repeat them. On our workloads Dew took longer than Blood on seven of eight. The programs, the processor and the version of Blood are not the same, so both results can be right.

## The build

We changed code in every file and built the port, five times. The builds took 28 to 34 ms. The machine also did other work, so read this as a rough size. The five times are in [the notes of the port](https://github.com/terraphim/lang-bench/blob/main/benchmarks/substrate/ports/dewdrop/README.md).

A second build of the same source gave the same file, byte for byte.

For comparison, our Rattle port builds in about 0.8 seconds without proofs. We measured that on another day, and it includes the build tool Bazel.

## What the tuning showed

The first version was right, but slower. Two changes made most of the difference. Both are in the timed port.

- **Loads of eight bytes.** The hashes read eight bytes at a time. When we joined eight bytes as 64-bit values, the program did eight loads. When we joined them as two 32-bit halves, it did one load. aHash fell from about 7.0 to 4.1 ms.
- **A growing list inside the scan loop.** When the loop added a match to a list, each byte of the text cost a call to read the tables. With that step in its own function, the scan fell from about 93 to 56 ms.

These times are rough medians from the work, not from the recorded sessions. There is no raw file for them. They show that small changes in the source matter a lot for this version of the compiler.

## Our Rust reference through Dewdrop

The project says that the top 500 Rust libraries compile and pass their tests. So we gave it the unchanged reference, with the command from its documents. It stopped in the `aho-corasick` crate:

```text
dewdrop: operator unsupported for type
    --> crate_aho_corasick.rs:4914:43
     |
4914 |         sid <= self.special.max_special_id
```

The cause is small. Rust can derive the order of a struct, and Dewdrop did not compile a comparison that uses it. A program of eight lines gives the same message. An error like this is safe, because nobody gets a program.

The next result is not safe. We split the reference into its hash part and its map part. Both parts compiled with exit code 0 and no warning. Both printed wrong results.

One short program shows the causes:

| What the program does | rustc 1.99.0 | Dewdrop 0.8.0 |
|---|---|---|
| Default 5 for a variable that is not set | 5 | 0 |
| `parse` on a `String` that holds "9" | 9 | 0 |
| `collect()` as the result of a function, with a closure that changes a local variable | 99 102 120 104 | 99 0 0 0 |
| The same, through a typed `let` | 99 102 120 104 | 99 102 120 104 |
| Walk over a `BTreeMap` with three entries | 3 steps | 0 steps |
| Walk over a `Vec` with four entries | 4 steps | 4 steps |

Two of these faults are narrow. `parse` on a text literal is right, and so is `collect()` when the closure changes nothing. The other two are wider. A variable that is set also counts as not set. We tried four kinds of walk over a `BTreeMap`, and none visits an entry.

The optimised build gives the same results. The programs are in [the notes of the port](https://github.com/terraphim/lang-bench/blob/main/benchmarks/substrate/ports/dewdrop/README.md), so anyone can run them on a later version.

This is what one version did with our programs. It says nothing about the 500 libraries, and we did not run their tests. The first version came out on 9 December and nine more followed in three weeks, so this can change fast. For now, compare the output of each Rust program with `rustc` before you trust it.

## How we timed it

- **Host and core:** the same machine as our other Linux sessions, on CPU 12.
- **The control:** we kept a session only if Rust and Blood were within 10 per cent of an older published session, on all eight workloads. The rule is from 30 December, and it does not look at Dewdrop.
- **Sessions that we threw away:** five sessions failed the control while we recorded the four that we kept.
- **Load:** the one-minute load average was between 7.3 and 13.5, from work on the other cores. That is higher than in our older sessions.
- **Instructions:** Dewdrop uses AVX2 and BMI2 instructions by default. We compiled the Rust reference for the x86-64 baseline. Its crates can still choose AVX2 at run time.

Do not compare the milliseconds here with those of our older sessions. Compare ports inside one session.

## What we did not check

- **Proofs.** Dewdrop can prove statements about Dew code, and says that it does this much faster than other tools, Blood included. Our port has no proof statement, so it proves nothing about itself.
- **The other front ends.** We did not run Zig, C99, Lean 4 or K1.
- **The 500 Rust libraries and the 500 Zig libraries.**
- **Other machines.** Dewdrop also has targets for ARM, RISC-V and WebAssembly. We used x86-64 Linux only.
- **Memory use.**

## Our view now

Dew is a small language with a very fast compiler. The port was right on every input that we tried, and the short build is a real advantage for an edit loop. The code it makes is not yet as fast as that of our other ports.

We would not use its Rust front end now. A compiler that refuses a program costs time. A compiler that builds a wrong program without a message costs trust, and only a comparison of outputs finds it. That is why this site checks the bits before it shows a time.

**On this site:** [the Dewdrop page](/languages/dewdrop/) with all four sessions, and [the Rattle post](/posts/rattle-timed/) with the port of the same design.
