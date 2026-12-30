---
title: "747 Requirements for Three Search Tools, and 33 That Were Wrong"
description: "Coding agents wrote specifications of ripgrep, fff-search and terraphim-grep. We asked the real programs and three formal tools whether the text is true. 33 of 747 requirements were wrong. In 7 of them, the program breaks a sensible rule. Then 22 new rows went to the Goose, Rattle and Blood ports."
---

Our [port comparison](/posts/three-ports-one-shared-mistake/) uses 664 shared rows. Each row is one small case with a recorded result. Rows tell you that a port differs. They do not tell you what the program is meant to do.

So we now have written specifications of the three original programs. Coding agents wrote them from the source code. This post asks two questions. Is the text true? And do the ports follow it?

## The short version

- **33 of 747 requirements were wrong.** We found them by running the real programs, reading the cited source and building formal models.
- **26 were faults of the text. In 7, the program breaks a sensible rule.** We corrected the text of the 26. For the 7, the document now names the difference.
- **Every document had passed its format check.** That check counts and compares names. It cannot see whether a sentence is true.
- **Formal models found four faults before any test run did.** One of them shows that a sentence in our own row format is wrong.
- **We made 22 new rows from the requirements.** Seventeen give the same result in the original and in all three ports. The other five differ in at least one port.

## What we checked

| Document | Requirements | Wrong | Fault of the text | Fault of the program |
|---|---|---|---|---|
| terraphim-grep 3.1.3 | 115 | 5 | 3 | 2 |
| terraphim-grep, the new `--rule` option | 13 | 3 | 1 | 2 |
| fff-search 0.11.0 | 274 | 11 | 8 | 3 |
| ripgrep 16.0.0 | 345 | 14 | 14 | 0 |
| All | 747 | 33 | 26 | 7 |

**"Wrong" has one meaning here:** a check that we made from the text gave another result on the program, in the source or in a model. In 3 of the 26 the text said nothing false, but it was silent on a point that changes the result. The full list is in [spec-check.tsv](https://github.com/terraphim/lang-bench/blob/main/benchmarks/search-ports/results/spec-check.tsv).

terraphim-grep is our own search program. It uses fff-search, and fff-search uses the file walker of ripgrep. The authors of ripgrep and fff-search did not write or review these documents. A wrong sentence here says nothing about the quality of their work.

We have a verdict for 683 of the 747. The other 64 have none: 46 of ripgrep, 11 of terraphim-grep and 7 of fff-search. Most of them need Windows, a special build or a look inside a running program.

## How we checked

**First, the programs.** Where a run can show the answer, we wrote down the expected result from the text first. Then we ran the program. Coding agents wrote most of these checks.

**Second, the source.** Nearly every requirement of fff-search names lines of source code. We read all 274 and compared them with the lines that they name. Six name none, because they say how to run a conformance test.

**Third, formal models.** We used three tools, each for the kind of question that it answers well:

- **Z3** looks for one set of numbers that breaks a rule. We gave it the ranking formulas and the index filter.
- **TLA+** walks through every order of steps in a small system. We gave it the background scan, the file watcher and the paging of results.
- **Lean 4** checks a proof. We gave it the sort order and the rounding of the average score.

Each kind of model also had wrong copies that we planted, and the tools rejected all of them. A model that accepts everything proves nothing.

The three steps together reported 60 requirements as wrong. We repeated every one, and 32 held. The repeats also found one more.

| Found by | Wrong requirements |
|---|---|
| Running the program | 26 |
| Reading the source | 3 |
| Z3 | 2 |
| TLA+ | 2 |

Z3 also confirmed one of the 26. Lean found no fault that the runs had missed. It did prove that the average score is never higher than the true average, which no number of test runs can show.

## Three faults worth knowing

### A search index that changes the result

fff-search can build an index of letter pairs. The index says which files are worth reading. The text said that it only saves time. It allowed exceptions for recorded defects, but this one was not recorded.

Fuzzy search allows two typing errors in a word such as `platform`. Z3 looked for a word that the search accepts and the index rejects. It found that each error can break two letter pairs, but the filter allows for only one. We then ran it:

| Query `platform`, file with `plxtfxrm` | Result |
|---|---|
| Without the index | the file is found |
| With the index | the file is missing |

Our own [row format](https://github.com/terraphim/lang-bench/blob/main/benchmarks/search-ports/rows/FORMAT.md) had made the same mistake. It left the index out of the shared rows with the reason "results must be equal without it". They are not always equal. We have corrected that line.

### Two scans at the same time

A program can ask fff-search to scan a folder again. If a scan is already running, the request should wait and follow later. In the TLA+ model, two scans can overlap, and a request can be forgotten until the next one.

The source allows both, because the check and the start are two separate steps. **We have not seen either in a real run.** The claim rests on the source and on the model.

### A rule with a hole

The new `--rule` option of terraphim-grep finds banned calls in test code, for example `sleep(1)`. The text said that it reports every such call. It does not find `sleep::<u8>(1)`, which is the same call in another spelling. A tool that reports nothing looks the same as a clean result, so this kind of fault is easy to miss.

## Does a format check help?

Each document passed an automatic check before we started. It reads the requirement names, the code blocks and the counts, and it reported no error. After our corrections it still reports no error. It gave the same answer for a text with 33 wrong requirements and for the corrected one.

We also scored the documents by hand on six qualities, such as structure, clarity and truth. Three of the four passed the first time. fff-search did not: it scored 3.17, and the pass mark is 3.50. After the corrections all four pass. We wrote the corrections and also gave the second score, so treat it as our own opinion.

A different model, gpt-6.2-sol, reviewed the corrections. It sent the first eight versions back. Several of its findings were new mistakes in our corrections, mostly about how ripgrep counts matches over several lines. The ninth version had no findings.

## Do the ports follow the specification?

First we compared the 664 shared rows with the requirements. The rows touch 46 of the 274 requirements of fff-search and 16 of the 345 of ripgrep. They touch none of terraphim-grep, because the rows test the libraries and not the program.

Then we wrote 22 new rows from the text of the fff-search document. The original gives the expected result in all 22. Each port ran all 22 as well.

| | Goose | Rattle | Blood |
|---|---|---|---|
| Same as the original | 21 | 18 | 20 |
| Different | 1 | 4 | 2 |

**"Different" is not the same as "wrong".** Six of these seven results come from behaviour of the original that the specification lists as a defect:

| Case | The original | The port |
|---|---|---|
| Fuzzy search with the index | misses a matching file | Goose, Rattle and Blood find it. They have no index |
| An offset, with a limit that covers every result (2 rows) | ignores the offset | Rattle applies it |
| Two words of one letter each | finds no file | Blood finds two files |
| A match over three lines | gives the later lines as context | Rattle leaves them out |

Only the last one is a gap in a port. A bug-for-bug port of the other three is possible. Whether you want one depends on what you need the port for.

## What we take from this

- **Run the text.** A specification is a claim about a program. Until somebody runs it, it is a guess with good formatting.
- **Decide who is wrong.** When the text and the program differ, one of them has a fault. We decided this for each of the 33, and did not simply copy what the program does.
- **Use a model where a test cannot go.** Overlapping scans need exact timing. A model needs only the order of the steps.
- **Read your own excuses again.** "Results must be equal without it" was the reason not to test the index. It was also wrong.

## What we did not check

- **64 requirements.** They have no verdict.
- **Everything that the text does not mention.** We checked whether the sentences are true, not whether any are missing.
- **The real program behind the models.** A model is our own reading of the source. The TLA+ models have at most a few requests and files.
- **Other systems.** We ran the original programs on a Mac with an Apple processor.
- **Newer versions.** The documents describe ripgrep 16.0.0, fff-search 0.11.0 and terraphim-grep 3.1.3, plus one commit with the `--rule` option that is not released yet.
- **Every row in every port on one machine.** Goose and Rattle ran on Linux, and Blood ran on a Mac.
