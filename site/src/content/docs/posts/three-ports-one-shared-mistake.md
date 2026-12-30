---
title: "Three Ports of a Search Engine, 664 Shared Checks and One Shared Mistake"
description: "Coding agents ported ripgrep's file walker and the fff-search engine from Rust to Goose, Rattle and Blood. No port fails any of the 664 shared rows. New inputs then showed one wrong condition that all three ports share. With the checks, the timings, the agent work and the limits."
---

Coding agents ported the same Rust search code to three new languages: Goose, Rattle and Blood. Every port passed its checks. Then we gave the ports inputs that nobody had used before, and all three gave the same wrong answer.

This post compares the ports in four ways: how well they match the original, what the checks can and cannot see, what the agents did, and how fast the one complete program is.

## The short version

- **No port fails a shared row.** Of 664 rows, Goose and Rattle pass 661 and Blood passes 658. The other rows are skipped, not failed.
- **All three ports share one wrong condition.** It changes the score of a few file names by 1 to 4 points. None of the 664 rows shows it.
- **Content search held up.** The Goose program gave the same text and exit code as the Rust program in every content search we generated.
- **An agent had seen the mistake.** It recorded one score of 134 where the original gives 135, with the note "cause not identified". The reviews let that note through.
- **Our lesson:** three ports that agree are not three independent checks. Later ports learn from earlier ones, and they can learn the same mistake.

## What was ported

| Rust original | What it does | Goose | Rattle | Blood |
|---|---|---|---|---|
| `ignore` 0.4.26 | the file walker of [ripgrep](https://github.com/BurntSushi/ripgrep), with its ignore rules | yes | yes | yes |
| `fff-search` 0.11.0 | line search, file name score and path rules | yes | yes | yes |
| `terraphim-grep` 3.1.3 | our command-line search program, built on both | yes | no | no |

**This is not a port of ripgrep.** We ported the library that ripgrep uses to walk folders. The search engine of ripgrep is not part of this work.

Only Goose has the whole program. Rattle and Blood have the libraries, so we compare them with the original at library level.

## Check 1: the same rows for every port

We ran the original crates on 664 small cases and recorded each result. Every port replays the same rows. This is the only number here that means the same thing for all three.

| | Goose | Rattle | Blood |
|---|---|---|---|
| Pass | 661 | 661 | 658 |
| Skipped | 3 | 3 | 6 |
| Fail | 0 | 0 | 0 |

We ran this again for this post, on private copies at fixed revisions. Goose and Rattle ran on Linux, and Blood ran on a Mac. Three rows need Windows. The Mac also refuses three file names that Linux accepts.

**Where the rows come from:**

- 481 repeat an assertion from the tests of the original crates.
- 103 adapt such a test to a form that a port can replay.
- 80 record what the original did. No person decided that the result is right.

Each port also has its own tests. We do not show those counts side by side, because each language counts tests in a different unit.

## Check 2: do the rows catch a known mistake?

A check that never fails proves little. So we put two old mistakes back into each port and ran the score rows. Both are mistakes that the ports really had, and that the agents fixed.

| Mistake put back | Goose | Rattle | Blood |
|---|---|---|---|
| None (control) | pass | pass | pass |
| Gaps in a match are scored in one step, not three | caught | caught | caught |
| The score always uses 8 lanes, never 16 | caught | caught | caught |

The second mistake is caught by a single row in each port. That is a thin margin.

## Check 3: inputs that no port had seen

We generated new folders and 10,000 new cases, and ran the Goose program beside the Rust program. The rule was simple: report every difference.

- **Content search:** the text output and the exit code were equal in all 8,094 cases.
- **JSON output:** in all 629 cases, every field of the original had the same value. The port adds fields of its own. We set this rule after we saw the extra fields.
- **File name search:** 11 of 1,277 cases differ. Ten differ in the order of the list, and one differs in the files that it returns.

For the same 1,277 file name queries we also compared the scores. In 17 of them, at least one score differs. There are two causes:

- **Processor width, 12 queries.** The original gives different scores on processors with different vector widths. The ports copy the narrow version. We ran the original in an emulator without the wide instructions, and these 12 differences went away. One new difference appeared in their place.
- **A mistake in the ports, 5 queries.** These differ at every width.

## The shared mistake

The file name score comes from a grid. The columns are the letters of the file name, and the rows are the letters of the query. The original works on blocks of letters. A file name rarely fills its last block, so the block ends with padding.

The original takes the best score over the whole block, padding included. The ports skip the padding:

```text
original:  if row[l] > best               { best = row[l] }
ports:     if col < length && row[l] > best { best = row[l] }
```

The extra condition looks like good care. It is wrong here, because the original lets a gap run into the padding and still counts the result. For the query `gollo` and the file `docs/limragol.py`, the original gives 33 points and the ports give 30.

We then compared 15,480 pairs of query and path with the original:

| | Pairs that differ | Queries |
|---|---|---|
| Rattle | 20 | 5 |
| Blood | 20 | 5 |
| Blood, with the condition removed | 0 | 0 |

Goose differs on the same five queries. We made the change in a private copy of Blood only. We have not run the other tests of Blood on that copy, and the three ports still have the mistake today.

### Why did three ports make the same mistake?

The Goose port came first. The Rattle and Blood ports came later, and the agents had the Goose work and the list of known mistakes. All three have the same condition in the same place. We cannot prove that one was copied from another, but the ports are not independent.

There was also a warning. The agent that worked on the Rattle score ran 42,621 queries against the original and reported one difference. It also listed an open case: 134 points where the original gives 135. It wrote "cause not identified" in its report. The change was reviewed and merged. We ran the open case again. With the condition removed, the score is 135.

## What the agents did

Agents wrote all three ports between 25 and 28 December 2026. Every token record that we found for this work names one model, claude-sonnet-5-6. A different model, gpt-5.6-sol, reviewed the changes before each merge.

| | Goose | Rattle | Blood |
|---|---|---|---|
| Merged changes | 34 | 16 | 13 |
| Lines of library code | 10,244 | 8,152 | 5,787 |
| Lines of program code | 3,279 | none | none |
| Lines of generated tables | 2,248 | 1,029 | 1,054 |
| Lines of tests and test data in code | 19,283 | 7,328 | 14,818 |
| Changes with a serious review finding that held | 12 of 34 | 6 of 16 | 6 of 13 |
| Serious findings that held | 19 | 10 | 7 |
| of these, wrong behaviour | 9 | 7 | 4 |
| Changes with a token record | 20 of 34 | 9 of 16 | 4 of 13 |
| Output tokens in those records | 1.64 million | 0.68 million | 0.20 million |

**How to read this table:**

- It is a record of what happened, not an experiment. Goose came first and includes the program. The later ports had more help.
- Do not rank the languages by it. Fewer lines or tokens can mean less work, less scope or a missing record.
- The review counts are our own reading of the review comments. A few cases are open to argument.
- We could match only 33 of the 63 changes to a token record. The totals are lower bounds.

**What review found and what it missed.** Reviews found 36 serious problems that held, in 24 of 63 changes. Of these, 20 were wrong behaviour in the port. Reviewers withdrew four more, because the original behaves in the same surprising way. No review found the shared mistake.


## Speed of the one complete program

Only Goose has a program that we can time beside the original. We ran 31 rounds in a shuffled order. In every run, the Goose program gave the same output and exit code as the Rust program. Times are medians in milliseconds, on one core / on two cores. The raw files name the cores.

| Folder and query | terraphim-grep (Rust) | terraphim-grep (Goose) | ripgrep |
|---|---|---|---|
| small, content: `needle` | 5.5 / 5.4 | 4.4 / 4.5 | 2.8 / 3.8 |
| small, content: `error` | 7.0 / 6.7 | 5.4 / 5.3 | 4.2 / 5.3 |
| small, content: `fn` | 10.6 / 9.4 | 5.1 / 5.1 | 7.2 / 7.1 |
| small, file names: `needle` | 3.4 / 3.6 | 2.8 / 2.8 | 1.7 / 2.6 |
| small, file names: `error` | 3.4 / 3.7 | 3.1 / 3.1 | 1.7 / 2.7 |
| large, content: `error` | 22.6 / 16.7 | 74.3 / 74.6 | 27.2 / 20.4 |
| large, content: `allocator` | 20.8 / 15.7 | 63.1 / 63.7 | 19.1 / 13.3 |
| large, content: `fn` | 21.6 / 16.8 | 74.5 / 74.4 | 31.3 / 28.0 |
| large, file names: `parser` | 22.2 / 19.2 | 29.9 / 29.8 | 5.2 / 5.2 |

The small folder has 400 files. The large one is the source of the Goose compiler, with 4,961 files.

- **Small folder:** the Goose program takes 0.5 to 0.9 times as long as Rust, on one core and on two. Much of such a short run is the start of the program.
- **Large folder, content search:** the Goose program takes 3.0 to 3.4 times as long as Rust on one core, and 4.1 to 4.5 times on two. Rust was faster in the session on two cores, and the Goose times hardly changed. The other cores were also busier in that session.
- **Large folder, file names:** the Goose program takes 1.3 times as long as Rust on one core, and 1.6 times on two.
- **ripgrep does other work.** It prints every matching line and does not rank files. We show it as a familiar reference, not as an opponent.

These are times of the compiled Goose program. If Goose compiles the program at each start, a search takes 0.7 to 0.9 seconds.

The two sessions ran one after the other. An earlier pair gave ratios within 0.2 of these. It did not record its cores, so we did not publish it.

## What we take from this

- **Test with new inputs after the ports agree.** The shared rows were good at old mistakes. A new set of random inputs found the new one.
- **Never close a difference with an unknown cause.** One point in one score was the only visible sign of the shared mistake.
- **Compare each port with the original, not with another port.** Agreement between ports only shows that they agree.
- **Record the processor.** The same version of the original gives different scores on different machines.

## What we did not check

- **Speed of the Rattle and Blood libraries on this search code.** Neither has a program that we can time beside the original.
- **A corrected Goose or Rattle.** We tested the correction in Blood only.
- **Everything outside the rows and the generated inputs.** "No port fails a shared row" does not mean that the ports are correct. We later made 22 more rows from a written specification, and [five of them give a different result in a port](/posts/747-requirements-33-wrong/).
- **Windows.** Three rows need it, and every port skips them.
- **A fair race between agents.** That needs the same task, the same start and several runs for each language.
