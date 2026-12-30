# Specifications of the original search programs

Four documents describe what the original programs do. Coding agents wrote them from the source code. The post [747 requirements for three search tools](https://lang-bench.dev/posts/747-requirements-33-wrong/) says how we checked them.

| Document | Version | Requirements |
|---|---|---|
| [terraphim-grep-3.1.3.md](terraphim-grep-3.1.3.md) | [terraphim-grep](https://github.com/terraphim/terraphim-clients) 3.1.3 | 115 |
| [terraphim-grep-current-main.md](terraphim-grep-current-main.md) | the new `--rule` option, not released yet | 13 |
| [fff-search-0.11.0.md](fff-search-0.11.0.md) | the crate [fff-search](https://crates.io/crates/fff-search/0.11.0) 0.11.0 | 274 |
| [ripgrep-16.0.0.md](ripgrep-16.0.0.md) | [ripgrep](https://github.com/BurntSushi/ripgrep) 16.0.0 | 345 |

**These are the corrected texts.** `../results/spec-check.tsv` lists the 33 requirements that were wrong. For each one it says what the first text said, what the program does and how we found it.

## Before you use them

- **The program decides.** When a document and the source of the pinned version disagree, the document is wrong. Please open an issue.
- **They are not official.** The authors of ripgrep and fff-search did not write or review them.
- **They are copies.** The originals belong to the repository of terraphim-grep. We removed the links to our issue tracker, and the notes on who checked each version of the terraphim-grep document.
- **Some names lead nowhere.** The documents name tests and commits of terraphim-grep. The commit of the `--rule` option is not public yet.
- **64 requirements have no verdict.** Most of them need Windows, a special build or a look inside a running program.
