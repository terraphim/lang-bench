---
title: Architecture
description: The concepts, functions, modules, services and components of the lang-bench benchmarks, with diagrams.
---

This page shows how the benchmarks are built: what they compare, which parts do the work, and where a wrong result stops. Every path is in the [public repository](https://github.com/terraphim/lang-bench).

The main idea is one rule. A port gets a timing only when the values that it reports equal those of the Rust reference, bit for bit.

```mermaid
flowchart TB
  %% title: From Rust code to a published result
  rust["Rust library code"] --> port["Port in another language"]
  rust --> expected["Values from Rust"]
  port --> actual["Values from the port"]
  expected --> same{"Same bits?"}
  actual --> same
  same -->|no| stop["No timing is published"]
  same -->|yes| raw["Raw file with outputs and times"]
  raw --> build["Site build checks it again"]
  build --> page["Table, chart and verdict"]
```

## Concepts

| Concept | Meaning |
|---|---|
| Reference | The Rust program that defines the right output |
| Port | The same work, written in another language |
| Workload | One kind of work, for example the ordered map |
| Sink | A value that a program calculates from its results and reports, for example the number of matches. Different sinks prove a mistake. Equal sinks do not prove that every single result is equal |
| Test vector | One input for one part, with the exact result of the real crate |
| Seed | A number from which a program generates its input |
| Round | One run of every language, in a shuffled order |
| Session | All rounds of one timing run, in one raw file |
| Ratio | Median time of the port divided by the median time of Rust, in one session |
| Verdict | Cleared, warming up or benched. It speaks about output, never about speed |
| Shared row | One input with its expected output, for the ports of the search libraries. A port skips the few rows that do not apply to it |
| Planted fault | A known mistake that we put back, to see whether the checks catch it |

```mermaid
flowchart TB
  %% title: How the concepts of the timing suite belong together
  seed["Seed"] --> workload["Workload"]
  workload --> reference["Reference"]
  workload --> port["Port"]
  reference --> round["Round"]
  port --> round
  round -->|many| session["Session"]
  session -->|evidence| verdict["Verdict on the output"]
  session -->|calculated| ratio["Ratio of the times"]
```

The build calculates each ratio from a session file. It does not calculate a verdict: we record each verdict in `site/src/data/verdicts.ts`, with a link to the evidence. The build checks the evidence for each cleared workload. It needs a raw file with other seeds, a session in our list that names this file, and an output that differs from the output of the default seeds. These sessions must hold each port of the language. A new session does not change a verdict.

A port that is benched gets no ratio on the site. [Method](/method/) defines each term in full.

## What each benchmark does

There are four independent experiments. They share the site, but no code and no results.

| Experiment | Question | Input | Output |
|---|---|---|---|
| Search building blocks | Does a port give the same bits, and how fast is it? | Seeds | Session files |
| Search library ports | Do larger ports behave like the original crates? | 664 shared rows, new inputs, and rows from a specification | Pass counts, differences and timings |
| Build tools | Does Subrosa reuse a test result that is no longer true, and what does it save? | ripgrep 16.0.0, and small crates with planted changes | Timings and probe results |
| Proof checker | Does the checker of Rattle accept a claim without a proof? | Seven small projects | 18 exit codes |

### Search building blocks

Each port runs three workloads. In most languages one program runs all three. Goose and Osprey have a separate program for each. Each workload prints its times and one sink. The sinks are counts, sums and combined hashes, so they do not show each single result.

- **Matcher:** builds an Aho-Corasick automaton from 500 words, then finds every match in 1 MiB of text, ten times.
- **Hashes:** hashes one million keys with aHash and with FxHash.
- **Ordered map:** inserts, finds and removes integer keys, then walks the map in order.

```mermaid
flowchart TB
  %% title: Components of the benchmark programs of one port
  seeds["Seeds"] --> lcg["Number generator"]
  subgraph program["One program, or one for each workload"]
    lcg --> matcher["Matcher<br/>build, scan"]
    lcg --> hashes["Hashes<br/>aHash, FxHash"]
    lcg --> map["Ordered map<br/>insert, get, remove, walk"]
  end
  matcher --> ac["ac_hits"]
  hashes --> hash["hash_sink"]
  map --> bt["bt_sink"]
```

The Rust reference takes the matcher from `aho-corasick`, the hashes from `ahash` and `rustc-hash`, and the map from the standard library. A port writes these parts again. Goose has a version that calls C code and a version without it. Osprey uses a C bridge.

So a second path checks single results. A small Rust program writes test vectors with the real crates, and the port tests replay them.

```mermaid
flowchart TB
  %% title: The parts of the search building blocks suite
  subgraph suite["benchmarks/substrate"]
    corpus["Vector writer<br/>corpus"] --> vectors["Test vectors<br/>testdata"]
    vectors --> ports["Eight ports<br/>ports"]
    reference["Rust reference<br/>reference/rust"] --> harness["Timing harness<br/>harness/interleave.py"]
    ports --> harness
    harness --> raw["Session files<br/>results/raw"]
    raw --> tables["Table script<br/>results/summarize.py"]
  end
```

### One timing session

The harness starts each program as a separate process, with a clean environment and an empty home folder. It keeps all times in memory, and compares the sinks after the last round. One wrong sink in one round means that no file exists. The load limit is an option. Without it, the first question is always answered with "no".

```mermaid
flowchart TB
  %% title: What the timing harness does in one session
  subgraph round["Repeated for every round"]
    load{"Load too high?"} -->|no| run["Run every language once"]
    run --> ok{"All rows?"}
  end
  order["Shuffle the order for each round"] --> load
  ok -->|yes, after the last round| sinks{"Same sinks?"}
  sinks -->|yes| write["Write the session file"]
  load -->|yes| stop["Stop. Write no file"]
  ok -->|no| stop
  sinks -->|no| stop
```

### Search library ports

This suite asks the same question for much larger code. The original is a stack of three layers.

```mermaid
flowchart TB
  %% title: The original search stack
  user["Query and folder"] --> cli["terraphim-grep<br/>command line, ranking"]
  subgraph fff["fff-search 0.11.0"]
    grep["Line search"]
    score["File name score"]
    paths["Path rules"]
  end
  subgraph ignore["ignore 0.4.26"]
    walk["Folder walk"]
    rules["Ignore rules and overrides"]
  end
  cli --> grep
  cli --> score
  grep --> paths
  score --> paths
  paths --> walk
  walk --> rules
```

Goose has all three layers. Rattle and Blood have the two libraries. **The source of these ports is not public**, so the diagram marks them. The folders are in `benchmarks/search-ports`.

```mermaid
flowchart TB
  %% title: How the search ports are checked
  rows["Shared rows<br/>rows"] --> reference["Original crates<br/>reference"]
  rows --> ports["Three ports<br/>not public"]
  fresh["New inputs<br/>new-inputs"] --> reference
  fresh --> ports
  text["Specifications<br/>specifications"] --> made["Rows from the text<br/>spec-rows"]
  made --> reference
  made --> ports
  reference --> same{"Same output?"}
  ports --> same
  same --> results["Counts and differences<br/>results"]
```

The shared rows show known behaviour. The new inputs look for behaviour that no row covers. They found [one mistake that all three ports share](/posts/three-ports-one-shared-mistake/). The third set comes from written specifications of the original programs. We [checked those texts first](/posts/747-requirements-33-wrong/), because a wrong text gives wrong rows.

A separate script, `speed/speed.py`, times the Goose port, the original program and ripgrep. It stops when the port and the original print different output.

### Build tools

This experiment compares Subrosa, mbx and Cargo. Every tool gets a clean environment, four jobs and its own store, so that no tool can use the work of another. The scripts are in `benchmarks/subrosa`.

```mermaid
flowchart TB
  %% title: The parts of the build tool experiment
  timing["Timings<br/>ripgrep.sh"] --> common["Clean environment<br/>common.sh"]
  probe["Search for false reuse<br/>probe.sh"] --> common
  habits["Eleven test habits<br/>habits.sh"] --> common
  common --> tools["Subrosa, mbx or Cargo"]
  tools --> results["Raw results<br/>results"]
```

Cargo is the control of the false reuse probe. A planted change counts only when Cargo fails on it.

### Proof checker

The probe gives small projects to AnTT, the proof checker of Rattle. Some hold a true theorem, others a hole, a hidden assumption or a false theorem. A script in `benchmarks/antt-probe` checks each exit code, and whether the output holds a recorded piece of text.

```mermaid
flowchart TB
  %% title: The parts of the proof checker probe
  projects["Small projects<br/>projects"] --> script["Probe script<br/>run.sh"]
  script --> checker["AnTT checker and kernel"]
  checker --> compare{"As recorded?"}
  compare -->|yes| ok["Prints ok"]
  compare -->|no| different["Prints DIFFERENT, exits 1"]
```

## Modules

The repository has three top folders. Only the site reads from another folder, and it reads data, never code. A dotted line is a link, not an import.

```mermaid
flowchart TB
  %% title: Modules of the repository and what reads what
  subgraph benchmarks["benchmarks"]
    substrate["Building blocks<br/>substrate"]
    search["Search ports<br/>search-ports"]
    subrosa["Build tools<br/>subrosa"]
    antt["Proof checker<br/>antt-probe"]
  end
  substrate -->|raw files| site["Website<br/>site"]
  search -.-> site
  subrosa -.-> site
  antt -.-> site
  redirect["Second domain<br/>redirect"] -.-> site
```

| Module | Language | Needs |
|---|---|---|
| `benchmarks/substrate/reference/rust` | Rust | Three pinned crates |
| `benchmarks/substrate/ports` | Eight languages | The compiler of each language |
| `benchmarks/substrate/harness` | Python | The standard library |
| `benchmarks/search-ports/reference` | Rust | The two original crates |
| `benchmarks/subrosa` | Shell and Rust | Linux, Subrosa and mbx |
| `benchmarks/antt-probe` | Shell and AnTT | A build of the Rattle checker |
| `site` | TypeScript, Astro | bun |
| `redirect` | One rule file | Nothing |

## Services

Nothing here runs on a server of ours. There is no database, no account and no program that answers requests. The site is a folder of files.

```mermaid
flowchart TB
  %% title: Services and who talks to whom
  author["Author"] -->|pull request| github["GitHub<br/>code and raw data"]
  github --> ci["GitHub Actions<br/>build and tests"]
  host["Timing host"] -->|session files| author
  author -->|deploys by hand| main["Cloudflare Worker<br/>lang-bench.dev"]
  author -->|deploys by hand| second["Cloudflare Worker<br/>language-benchmarks.dev"]
  reader["Reader"] --> main
  reader --> second
  second -->|redirect 301| main
```

- **GitHub** holds the code, the raw data and the history.
- **GitHub Actions** builds the site and runs the tests for every pull request. It measures no speed, because its machines are shared.
- **The timing host** is a Linux machine with cores that we keep free. [Environment](/environment/) describes it. One older session comes from a loaded Mac.
- **Two Cloudflare Workers** serve static files. The second one only redirects.

## Components of the site

The site does not trust the raw files. Its build reads them again, repeats the checks and calculates every median itself. If one check fails, there is no build.

```mermaid
flowchart TB
  %% title: From the raw files to the pages
  subgraph src["site/src"]
    reader["Reader<br/>integrations/substrate-data.ts"] --> checks["Checks and medians<br/>data/summarise.ts"]
    verdicts["Verdicts<br/>data/verdicts.ts"] --> checks
    sessions["Sessions<br/>data/sessions.ts"] --> checks
    checks --> tables["Table<br/>components/ResultsTable.astro"]
    checks --> charts["Chart<br/>components/RatioChart.astro"]
  end
  raw["Session files<br/>benchmarks/substrate/results/raw"] --> reader
  tables --> html["HTML pages"]
  charts --> html
  html --> twin["Markdown copies<br/>site/src/integrations/markdown-pages.ts"]
```

The tests compare every published cell with the output of the Python table script. So two programs in two languages must agree on each number.

## Where a wrong result stops

| Stage | What it refuses |
|---|---|
| Port tests | A part that differs from the test vectors |
| Timing harness | A wrong sink, a crash, a timeout or a missing row, in any round |
| Site build | A missing round, an unknown file, or a wrong output that is not benched |
| Verdict check | "Cleared" without a recorded run on other seeds |
| Site tests | A number on a page that differs from the table script |
| Review | A claim that the raw files do not support |

These stages did not catch everything. [Corrections](/corrections/) lists what we published that was wrong.
