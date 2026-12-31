---
title: Method
description: How the benchmark of search building blocks defines workloads, checks output and calculates ratios.
---

Every port runs the same three bench programs. Each program prints CSV lines with the same keys.

## Workloads

The matcher builds an Aho-Corasick automaton from 500 generated patterns. It scans a one MiB haystack ten times. It counts overlapping matches.

The hashing workload hashes one million generated keys. It uses aHash 0.8.12 and FxHasher from rustc-hash 2.1.3.

The ordered map workload inserts, reads and removes integer keys. It then walks the map in key order.

## Output checks

The sink lines are `ac_hits`, `hash_sink` and `bt_sink`. The harness compares them with the Rust reference for every run.

Any difference aborts the whole session, and the harness writes no output file. A non-zero exit, a timeout or a missing output row does the same.

## Verdicts

Each port has one verdict for each workload.

- **Cleared**: the output matches Rust on the default seeds and on other seeds. The raw files record all of those runs.
- **Warming up**: the output matches Rust on the default seeds. The raw files do not record other seeds yet.
- **Benched**: the output was wrong, or the port crashed, on a seed that we tried. The results tables, the charts and the data file show no timing for that workload. A post is a dated record. It can keep an older timing, below a notice. A session that timed defective code stays benched after the repair, and a new session times the repaired code.

[Reproduce](/reproduce/) has the code and the commands. A verdict says nothing about speed. [The bench](/the-bench/) lists the benched ports and says how a port leaves it.

## Seeds

The Rust reference and the Blood, Dewdrop, Goose and Rattle ports read the four seed environment variables. V, Osprey and Cleverlang use fixed default seeds.

Strata accepts three of the seed values as command-line options. The harness sets them from the environment variables. Strata has no option for the number of removals.

## Sessions

One process runs for each language in a round. The order is shuffled from a recorded seed. The harness runs no warm-up and adds no repeats.

In the published Linux sessions the harness pinned every run to one core. Individual ports can still differ. The language pages record those differences.

## Ratios

Each ratio is the port median runtime divided by the Rust median runtime for the same metric and session.

Below 1.00 the port ran faster than our Rust reference code. That does not mean the language beat Rust.

The Rust reference calls its crates the way an application does. The ports are single tuned programs.

## Limits

The published Linux timings come from one x86-64 machine type. They use one pinned core and one compiler build per language.

The loaded macOS session ran on Apple Silicon. It is kept because Strata 0.5.8 ships for macOS arm64 only. Its figures must not be compared with the Linux sessions.

Compiler, LLVM or libc changes can move the numbers.
