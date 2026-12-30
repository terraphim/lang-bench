# Upstream twin: `ignore` 0.4.26 and `fff-search` 0.11.0

The twin is a set of portable test vectors. A language port replays the rows and compares its own results with them. The program in `reference/` replays the same rows against the real Rust crates.

## Contract

- A port passes a row when its result satisfies every key in `expected`. A port ignores keys that `expected` does not name.
- A port must report a skipped row as skipped, not as passed.
- Do not edit `expected` to make a port pass. Change a row only when the upstream source or the pinned crate shows that the row is wrong.

## File format

Each file is UTF-8 with LF line ends. Lines that start with `#` are comments. Each data row has five columns, separated by one tab:

| Column | Content |
|---|---|
| `case_id` | `<corpus>.<test or group>.<number>`, unique across all files |
| `source` | `<crate>-<version>/<path>:<line> <upstream test name>` |
| `provenance` | `assert`, `adapted` or `observed` |
| `input` | one JSON object |
| `expected` | one JSON object |

JSON escapes carry tabs, newlines, NUL bytes and non-ASCII text, so a cell never holds a raw tab or newline.

### Provenance

| Value | Meaning |
|---|---|
| `assert` | The expected value restates an upstream assertion, made through the same public behaviour. |
| `adapted` | Upstream asserts it on a private API or a different entry point. The row states the same rule through a public entry point. |
| `observed` | No upstream assertion exists. The value was recorded from the pinned crate on macOS (aarch64). Such a row detects a difference from the crate. It cannot show that the crate is right. |

For an `observed` row, `source` names the nearest upstream test of the same feature. It is a pointer, not a source of the expected value.

### Citation

`ignore-0.4.26/src/gitignore.rs:711 ig2` means line 711 of that file in the published crate, test `ig2`. For assertion tables and `matched_path_or_any_parents`, the line is the assertion. For other rows it is the `fn` line of the test.

### Matchers in `expected`

A value is compared for equality, unless it is an object whose keys all start with `$`. Then every matcher in it must pass:

| Matcher | Passes when the actual value |
|---|---|
| `{"$ge": n}`, `{"$le": n}` | is at least, or at most, `n` |
| `{"$ne": v}` | is not `v` |
| `{"$has": [..]}` | contains every item (list items, or substrings of a string) |
| `{"$lacks": [..]}` | contains none of the items |
| `{"$each_contains": s}` | is a list whose items all contain `s` |
| `{"$some_contains": s}` | is a list with an item that contains `s` |
| `{"$none_contains": s}` | is a list with no item that contains `s` |

### Operations (`input.op`)

| `op` | Inputs | Result keys |
|---|---|---|
| `gitignore` | `root`, `text` or `file` (relative to this folder), `case_insensitive`, `path`, `is_dir`, `parents` (use `matched_path_or_any_parents`) | `match` (`ignore`, `whitelist`, `none`), `ignored`, `add_error`, `panic` |
| `excludes_path` | `home_gitconfig`, `xdg_gitconfig` (file contents) | `path` with `$HOME` and `$XDG_CONFIG_HOME` in place of the real directories |
| `override` | `root`, `globs`, `case_insensitive`, `path`, `is_dir` | `match`, `ignored` |
| `types` | `defs`, `select`, `negate`, `path`, or `bad_def` | `ignored`, or `error` and `unchanged` |
| `walk` | `tree`, `root`, `opts` | `paths` (sorted, relative, without the root), `parallel_agrees`, `errors`, `add_ignore_errors`, `root_is_symlink` |
| `grep` | `tree`, `mode`, `query` or `patterns` and `constraints`, `parser` (`ai`), `opts`, `paginate`, `scan`, `git_repo` | `count`, `files`, `lines`, `contents`, `offsets`, `cols`, `before`, `after`, `fuzzy_scores`, `literal_fallback`, `regex_error`, `next_file_offset`, `filtered_file_count` and others |
| `casing` | `smart_case`, `casing` | `effective` |
| `search` | `tree`, `query`, `current_file`, `offset`, `limit`, `git_repo` | `paths` in rank order, `scores` (per path: all score components and `type`), `total_matched` |
| `files` | `tree`, `scan`, `git_repo` | `paths`, `files` (path, directory, file name, file name offset, binary), `binary`, `dirs` |
| `distance_penalty`, `swap_case`, `memmem`, `memmem_random`, `cache_budget` | direct arguments | `penalty`, `byte`, `index`, `mismatches`, `max_files` and others |

The file name offset in `files`, and `cols` and `offsets` in `grep`, count UTF-8 bytes, not characters.

A `search` result also has `totals_descending`.

Matches in a `grep` result are sorted by path and then line number. The crate's own file order depends on modification time, so a port must sort before it compares.

### Fixture trees

`tree` is a list of entries. `$ROOT` in `content` stands for the absolute fixture directory.

| Entry | Meaning |
|---|---|
| `{"p": "a/b", "content": "x"}` | a file, with parent directories |
| `{"p": "a", "kind": "dir"}` | a directory |
| `{"p": "z", "kind": "symlink", "target": "a"}` | a symbolic link to `$ROOT/a` |
| `{"p": .., "gen": [{"text": "a", "times": n}]}` | generated content; with `"numbered": true`, `{i}` in `text` counts from 0 |
| `{"p": "f-{i}", "many": n, .., "tail_at": i, "tail": "x"}` | `n` numbered files; `tail` is appended to file `tail_at` |
| `{"hex": "ff78/61", ..}` | a path given as bytes, `/`-separated |
| `"mtime": s` | modification time in Unix seconds; the default is 1600000000 |

`"git_repo": true` adds `.git/HEAD` (`ref: refs/heads/main`), `.git/objects` and `.git/refs/heads`. A `walk` row writes its own `.git` directory when it needs one.

`"requires"` is `unix`, `macos`, `windows` or `non_utf8_names`. A host that does not meet it skips the row.

## Determinism rules

1. Set `HOME` and `USERPROFILE` to an empty temporary directory.
2. Set `XDG_CONFIG_HOME` to a path inside it.
3. Set `GIT_CONFIG_GLOBAL=/dev/null` and `GIT_CONFIG_NOSYSTEM=1`.
4. Use no git state. Do not run `git`. A fixture repository has an unborn `HEAD` and no index.
5. Create each fixture in a new temporary directory outside any repository.
6. Set every fixture file to a fixed modification time.
7. Run searches on one thread, without watcher, frecency or query history.
8. Print no temporary paths and no timings.

The validator applies rules 1 to 3 itself, at the start of `main`.

Run it from `benchmarks/search-ports/reference`:

```bash
cargo run --locked --release
```

## Scope

| Out of scope | Reason |
|---|---|
| watcher, watch subscriptions | the ports have no live file-system events |
| frecency, `query_tracker`, `lmdb`, `dbs` | the ports keep no history database |
| `index`, bigram prefilter | a speed structure. We took its results to be equal without it. For a fuzzy search that is not always so, see `../spec-rows/` |
| rescan, live file-picker state | the ports search a fresh scan |
| `src/file_picker.rs`, `src/git.rs` and other files not listed below | not in the list of files for this twin; their behaviour is reached only through the public calls above |

## Limits of this twin

- Rows marked `observed` are recordings. A defect in the crate would be recorded as expected behaviour.
- The rows were recorded on macOS. The three Windows rows never ran. The macOS file system rejects invalid UTF-8 names, so three other rows ran on Linux only.
- No row exercises a global gitignore during a walk. The `excludes_path` rows cover how the path is found.
- The crate does not expose its 8-lane Smith-Waterman matcher. The score rows record its results through `fuzzy_search`; no row tests a lane in isolation.
- Score values come from the build that recorded them. A processor with wider vector units can give another score for some inputs.
- No row reaches the padding case that the post describes. The file `new-inputs/score-pairs.tsv` has 20 pairs that do.

## Counts

| Corpus | Rows | assert | adapted | observed |
|---|---|---|---|---|
| `ignore_gitignore_twin.tsv` | 243 | 234 | 5 | 4 |
| `ignore_override_twin.tsv` | 63 | 63 | 0 | 0 |
| `ignore_walk_twin.tsv` | 65 | 29 | 29 | 7 |
| `fff_grep_twin.tsv` | 131 | 97 | 15 | 19 |
| `fff_score_twin.tsv` | 74 | 9 | 18 | 47 |
| `fff_path_twin.tsv` | 88 | 49 | 36 | 3 |
| total | 664 | 481 | 103 | 80 |

Upstream tests in the in-scope files: 290. twin-covered: 236, partial: 36, not run: 4, out of scope: 14.


## Coverage map

`partial` means that a row checks only part of what the upstream test asserts. `not run` means that no host used so far could execute the row.

Every upstream `#[test]` in the in-scope files, including tests that `ignored!`, `not_ignored!` and `matched!` generate.

### ignore-0.4.26/src/gitignore.rs (74 tests)

| Test | Line | Status |
|---|---|---|
| `ig1` | 710 | twin-covered (assert): ignore_gitignore_twin |
| `ig2` | 711 | twin-covered (assert): ignore_gitignore_twin |
| `ig3` | 712 | twin-covered (assert): ignore_gitignore_twin |
| `ig4` | 713 | twin-covered (assert): ignore_gitignore_twin |
| `ig5` | 714 | twin-covered (assert): ignore_gitignore_twin |
| `ig6` | 715 | twin-covered (assert): ignore_gitignore_twin |
| `ig7` | 716 | twin-covered (assert): ignore_gitignore_twin |
| `ig8` | 717 | twin-covered (assert): ignore_gitignore_twin |
| `ig9` | 718 | twin-covered (assert): ignore_gitignore_twin |
| `ig10` | 719 | twin-covered (assert): ignore_gitignore_twin |
| `ig11` | 720 | twin-covered (assert): ignore_gitignore_twin |
| `ig12` | 721 | twin-covered (assert): ignore_gitignore_twin |
| `ig13` | 722 | twin-covered (assert): ignore_gitignore_twin |
| `ig14` | 723 | twin-covered (assert): ignore_gitignore_twin |
| `ig15` | 724 | twin-covered (assert): ignore_gitignore_twin |
| `ig16` | 725 | twin-covered (assert): ignore_gitignore_twin |
| `ig17` | 726 | twin-covered (assert): ignore_gitignore_twin |
| `ig18` | 727 | twin-covered (assert): ignore_gitignore_twin |
| `ig19` | 728 | twin-covered (assert): ignore_gitignore_twin |
| `ig20` | 729 | twin-covered (assert): ignore_gitignore_twin |
| `ig21` | 730 | twin-covered (assert): ignore_gitignore_twin |
| `ig22` | 731 | twin-covered (assert): ignore_gitignore_twin |
| `ig23` | 732 | twin-covered (assert): ignore_gitignore_twin |
| `ig24` | 733 | twin-covered (assert): ignore_gitignore_twin |
| `ig25` | 734 | twin-covered (assert): ignore_gitignore_twin |
| `ig26` | 735 | twin-covered (assert): ignore_gitignore_twin |
| `ig27` | 736 | twin-covered (assert): ignore_gitignore_twin |
| `ig28` | 737 | twin-covered (assert): ignore_gitignore_twin |
| `ig29` | 738 | twin-covered (assert): ignore_gitignore_twin |
| `ig30` | 739 | twin-covered (assert): ignore_gitignore_twin |
| `ig31` | 740 | twin-covered (assert): ignore_gitignore_twin |
| `ig32` | 741 | twin-covered (assert): ignore_gitignore_twin |
| `ig33` | 742 | twin-covered (assert): ignore_gitignore_twin |
| `ig34` | 743 | twin-covered (assert): ignore_gitignore_twin |
| `ig35` | 744 | twin-covered (assert): ignore_gitignore_twin |
| `ig36` | 745 | twin-covered (assert): ignore_gitignore_twin |
| `ig37` | 746 | twin-covered (assert): ignore_gitignore_twin |
| `ig38` | 747 | twin-covered (assert): ignore_gitignore_twin |
| `ig39` | 748 | twin-covered (assert): ignore_gitignore_twin |
| `ig40` | 749 | twin-covered (assert): ignore_gitignore_twin |
| `ig41` | 750 | twin-covered (assert): ignore_gitignore_twin |
| `ig42` | 751 | twin-covered (assert): ignore_gitignore_twin |
| `ig43` | 752 | twin-covered (assert): ignore_gitignore_twin |
| `ig44` | 753 | twin-covered (assert): ignore_gitignore_twin |
| `ignot1` | 755 | twin-covered (assert): ignore_gitignore_twin |
| `ignot2` | 756 | twin-covered (assert): ignore_gitignore_twin |
| `ignot3` | 757 | twin-covered (assert): ignore_gitignore_twin |
| `ignot4` | 758 | twin-covered (assert): ignore_gitignore_twin |
| `ignot5` | 759 | twin-covered (assert): ignore_gitignore_twin |
| `ignot6` | 760 | twin-covered (assert): ignore_gitignore_twin |
| `ignot7` | 761 | twin-covered (assert): ignore_gitignore_twin |
| `ignot8` | 762 | twin-covered (assert): ignore_gitignore_twin |
| `ignot9` | 763 | twin-covered (assert): ignore_gitignore_twin |
| `ignot10` | 764 | twin-covered (assert): ignore_gitignore_twin |
| `ignot11` | 765 | twin-covered (assert): ignore_gitignore_twin |
| `ignot12` | 766 | twin-covered (assert): ignore_gitignore_twin |
| `ignot13` | 767 | twin-covered (assert): ignore_gitignore_twin |
| `ignot14` | 768 | twin-covered (assert): ignore_gitignore_twin |
| `ignot15` | 774 | twin-covered (assert): ignore_gitignore_twin |
| `ignot16` | 775 | twin-covered (assert): ignore_gitignore_twin |
| `ignot17` | 776 | twin-covered (assert): ignore_gitignore_twin |
| `ignot18` | 777 | twin-covered (assert): ignore_gitignore_twin |
| `ignot19` | 778 | twin-covered (assert): ignore_gitignore_twin |
| `parse_excludes_file1` | 789 | twin-covered (adapted/observed): ignore_gitignore_twin |
| `parse_excludes_file2` | 796 | twin-covered (adapted): ignore_gitignore_twin |
| `parse_excludes_file3` | 803 | twin-covered (adapted): ignore_gitignore_twin |
| `parse_excludes_file4` | 809 | twin-covered (adapted): ignore_gitignore_twin |
| `parse_excludes_file5` | 819 | twin-covered (adapted): ignore_gitignore_twin |
| `regression_106` | 826 | twin-covered (assert): ignore_gitignore_twin |
| `case_insensitive` | 831 | twin-covered (assert): ignore_gitignore_twin |
| `cs1` | 845 | twin-covered (assert): ignore_gitignore_twin |
| `cs2` | 846 | twin-covered (assert): ignore_gitignore_twin |
| `cs3` | 847 | twin-covered (assert): ignore_gitignore_twin |
| `cs4` | 848 | twin-covered (assert): ignore_gitignore_twin |

### ignore-0.4.26/src/overrides.rs (9 tests)

| Test | Line | Status |
|---|---|---|
| `empty` | 201 | twin-covered (assert): ignore_override_twin |
| `simple` | 209 | twin-covered (assert): ignore_override_twin |
| `only_ignores` | 220 | twin-covered (assert): ignore_override_twin |
| `precedence` | 229 | twin-covered (assert): ignore_override_twin |
| `gitignore` | 237 | twin-covered (assert): ignore_override_twin |
| `allow_directories` | 250 | twin-covered (assert): ignore_override_twin |
| `absolute_path` | 264 | twin-covered (assert): ignore_override_twin |
| `case_insensitive` | 270 | twin-covered (assert): ignore_override_twin |
| `default_case_sensitive` | 285 | twin-covered (assert): ignore_override_twin |

### ignore-0.4.26/src/walk.rs (16 tests)

| Test | Line | Status |
|---|---|---|
| `no_ignores` | 2149 | twin-covered (assert): ignore_walk_twin |
| `custom_ignore` | 2164 | twin-covered (assert): ignore_walk_twin |
| `custom_ignore_exclusive_use` | 2180 | twin-covered (assert): ignore_walk_twin |
| `gitignore` | 2200 | twin-covered (assert/observed): ignore_walk_twin |
| `explicit_ignore` | 2218 | twin-covered (assert): ignore_walk_twin |
| `explicit_ignore_exclusive_use` | 2234 | twin-covered (assert): ignore_walk_twin |
| `gitignore_parent` | 2255 | twin-covered (assert): ignore_walk_twin |
| `max_depth` | 2268 | twin-covered (assert): ignore_walk_twin |
| `min_depth` | 2292 | twin-covered (assert): ignore_walk_twin |
| `max_filesize` | 2337 | twin-covered (assert): ignore_walk_twin |
| `symlinks` | 2372 | twin-covered (assert): ignore_walk_twin |
| `first_path_not_symlink` | 2389 | twin-covered (assert): ignore_walk_twin |
| `symlink_loop` | 2410 | twin-covered (assert): ignore_walk_twin |
| `same_file_system` | 2426 | out of scope: Linux only (`#[cfg(target_os = "linux")]`); needs a second filesystem at /sys |
| `no_read_permissions` | 2456 | out of scope: Linux only; needs an unreadable /root and a non-root user |
| `filter` | 2474 | twin-covered (assert): ignore_walk_twin |

### ignore-0.4.26/src/dir.rs (22 tests)

| Test | Line | Status |
|---|---|---|
| `explicit_ignore` | 1025 | partial, a walk shows that the file is not ignored, but cannot tell `whitelist` from `none` (adapted): ignore_walk_twin |
| `git_exclude` | 1040 | partial, a walk shows that the file is not ignored, but cannot tell `whitelist` from `none` (adapted): ignore_walk_twin |
| `gitignore` | 1053 | partial, a walk shows that the file is not ignored, but cannot tell `whitelist` from `none` (adapted): ignore_walk_twin |
| `gitignore_with_jj` | 1066 | partial, a walk shows that the file is not ignored, but cannot tell `whitelist` from `none` (adapted): ignore_walk_twin |
| `gitignore_no_git` | 1079 | twin-covered (adapted): ignore_walk_twin |
| `gitignore_allowed_no_git` | 1091 | partial, a walk shows that the file is not ignored, but cannot tell `whitelist` from `none` (adapted): ignore_walk_twin |
| `ignore` | 1106 | partial, a walk shows that the file is not ignored, but cannot tell `whitelist` from `none` (adapted): ignore_walk_twin |
| `custom_ignore` | 1118 | partial, a walk shows that the file is not ignored, but cannot tell `whitelist` from `none` (adapted): ignore_walk_twin |
| `custom_ignore_over_ignore` | 1135 | partial, a walk shows that the file is not ignored, but cannot tell `whitelist` from `none` (adapted): ignore_walk_twin |
| `custom_ignore_precedence` | 1151 | partial, a walk shows that the file is not ignored, but cannot tell `whitelist` from `none` (adapted): ignore_walk_twin |
| `ignore_over_gitignore` | 1169 | partial, a walk shows that the file is not ignored, but cannot tell `whitelist` from `none` (adapted): ignore_walk_twin |
| `exclude_lowest` | 1181 | partial, a walk shows that the file is not ignored, but cannot tell `whitelist` from `none` (adapted): ignore_walk_twin |
| `errored` | 1196 | twin-covered (adapted): ignore_walk_twin |
| `errored_both` | 1205 | twin-covered (adapted): ignore_walk_twin |
| `errored_partial` | 1215 | twin-covered (adapted): ignore_walk_twin |
| `errored_partial_and_ignore` | 1226 | partial, a walk shows that the file is not ignored, but cannot tell `whitelist` from `none` (adapted): ignore_walk_twin |
| `not_present_empty` | 1237 | twin-covered (adapted): ignore_walk_twin |
| `stops_at_git_dir` | 1245 | twin-covered (adapted): ignore_walk_twin |
| `absolute_parent` | 1268 | twin-covered (adapted): ignore_walk_twin |
| `absolute_parent_anchored` | 1291 | twin-covered (adapted): ignore_walk_twin |
| `absolute_parent_matchers_are_cached_across_roots` | 1311 | partial, checks the matching result, not that the parent matcher is shared (adapted): ignore_walk_twin |
| `git_info_exclude_in_linked_worktree` | 1334 | twin-covered (adapted): ignore_walk_twin |

### ignore-0.4.26/src/types.rs (20 tests)

| Test | Line | Status |
|---|---|---|
| `match1` | 542 | twin-covered (assert): ignore_override_twin |
| `match2` | 543 | twin-covered (assert): ignore_override_twin |
| `match3` | 544 | twin-covered (assert): ignore_override_twin |
| `match4` | 545 | twin-covered (assert): ignore_override_twin |
| `match5` | 546 | twin-covered (assert): ignore_override_twin |
| `match6` | 547 | twin-covered (assert): ignore_override_twin |
| `match7` | 548 | twin-covered (assert): ignore_override_twin |
| `match8` | 549 | twin-covered (assert): ignore_override_twin |
| `match9` | 550 | twin-covered (assert): ignore_override_twin |
| `match10` | 551 | twin-covered (assert): ignore_override_twin |
| `match11` | 552 | twin-covered (assert): ignore_override_twin |
| `matchnot1` | 554 | twin-covered (assert): ignore_override_twin |
| `matchnot2` | 555 | twin-covered (assert): ignore_override_twin |
| `matchnot3` | 556 | twin-covered (assert): ignore_override_twin |
| `matchnot4` | 557 | twin-covered (assert): ignore_override_twin |
| `matchnot5` | 558 | twin-covered (assert): ignore_override_twin |
| `matchnot6` | 559 | twin-covered (assert): ignore_override_twin |
| `matchnot7` | 560 | twin-covered (assert): ignore_override_twin |
| `matchnot8` | 561 | twin-covered (assert): ignore_override_twin |
| `test_invalid_defs` | 564 | twin-covered (assert): ignore_override_twin |

### ignore-0.4.26/tests/gitignore_matched_path_or_any_parents_tests.rs (5 tests)

| Test | Line | Status |
|---|---|---|
| `test_path_should_be_under_root` | 17 | twin-covered (assert): ignore_gitignore_twin |
| `test_files_in_root` | 25 | twin-covered (assert): ignore_gitignore_twin |
| `test_files_in_deep` | 57 | twin-covered (assert): ignore_gitignore_twin |
| `test_dirs_in_root` | 89 | twin-covered (assert): ignore_gitignore_twin |
| `test_dirs_in_deep` | 193 | twin-covered (assert): ignore_gitignore_twin |

### ignore-0.4.26/tests/gitignore_skip_bom.rs (1 tests)

| Test | Line | Status |
|---|---|---|
| `gitignore_skip_bom` | 10 | twin-covered (assert/observed): ignore_gitignore_twin |

### fff-search-0.11.0/src/grep/grep_tests.rs (6 tests)

| Test | Line | Status |
|---|---|---|
| `test_replace_newline_escapes` | 10 | partial, checks search behaviour, not the returned string and newline position (adapted): fff_grep_twin |
| `test_fuzzy_typo_scoring` | 43 | partial, upstream calls `neo_frizbee` with its own filter; the rows use the crate's fuzzy grep (adapted): fff_grep_twin |
| `test_multi_grep_search` | 101 | twin-covered (adapted): fff_grep_twin |
| `test_grep_multiline_and_escaped_newline_e2e` | 248 | twin-covered (assert): fff_grep_twin |
| `test_grep_no_duplicates_with_overflow_trailing_bits` | 340 | out of scope: index/bigram and overflow arena internals (`set_bigram_index` is crate-private) |
| `regex_fallback_keeps_file_path_scope_issue_756` | 476 | twin-covered (assert): fff_grep_twin |

### fff-search-0.11.0/tests/grep_integration.rs (74 tests)

| Test | Line | Status |
|---|---|---|
| `plain_text_finds_exact_literal` | 90 | twin-covered (assert/observed): fff_grep_twin |
| `plain_text_smart_case_insensitive` | 106 | twin-covered (assert): fff_grep_twin |
| `plain_text_smart_case_sensitive_with_uppercase` | 125 | twin-covered (assert): fff_grep_twin |
| `plain_text_regex_metacharacters_are_literal` | 145 | twin-covered (assert): fff_grep_twin |
| `plain_text_dot_is_literal` | 170 | twin-covered (assert): fff_grep_twin |
| `plain_text_asterisk_is_literal` | 193 | twin-covered (assert): fff_grep_twin |
| `plain_text_backslash_is_literal` | 210 | twin-covered (assert): fff_grep_twin |
| `plain_text_across_multiple_files` | 223 | twin-covered (assert): fff_grep_twin |
| `plain_text_highlight_offsets_are_correct` | 243 | twin-covered (assert): fff_grep_twin |
| `plain_text_empty_query_returns_no_content_matches` | 261 | twin-covered (assert): fff_grep_twin |
| `plain_text_binary_files_are_skipped` | 274 | twin-covered (assert): fff_grep_twin |
| `binary_payload_after_long_ascii_header_is_detected` | 312 | twin-covered (assert): fff_grep_twin |
| `unknown_extension_binary_added_after_scan_is_reclassified` | 400 | out of scope: live picker state: classification on the watcher entry point `handle_create_or_modify` |
| `text_file_modified_to_binary_is_reclassified` | 481 | out of scope: live picker state: reclassification after a write, through the watcher entry point |
| `large_unknown_extension_binary_is_classified_at_scan_time` | 573 | twin-covered (assert): fff_grep_twin |
| `large_binary_with_nuls_past_header_is_classified` | 664 | twin-covered (assert): fff_grep_twin |
| `plain_text_max_matches_per_file` | 751 | twin-covered (assert): fff_grep_twin |
| `plain_text_page_limit` | 774 | twin-covered (assert): fff_grep_twin |
| `plain_text_file_offset_pagination` | 807 | twin-covered (assert): fff_grep_twin |
| `plain_text_line_numbers_are_correct` | 877 | twin-covered (assert): fff_grep_twin |
| `plain_text_max_file_size_filter` | 895 | twin-covered (assert): fff_grep_twin |
| `regex_basic_pattern` | 915 | twin-covered (assert): fff_grep_twin |
| `regex_capture_group_matching` | 931 | twin-covered (assert): fff_grep_twin |
| `regex_dot_matches_any_char` | 950 | twin-covered (assert): fff_grep_twin |
| `regex_alternation` | 966 | twin-covered (assert): fff_grep_twin |
| `regex_character_class` | 980 | twin-covered (assert): fff_grep_twin |
| `regex_quantifiers` | 999 | twin-covered (assert): fff_grep_twin |
| `regex_anchors` | 1010 | twin-covered (assert): fff_grep_twin |
| `regex_anchors_multiword` | 1025 | twin-covered (assert): fff_grep_twin |
| `regex_highlight_offsets_variable_length` | 1049 | twin-covered (assert): fff_grep_twin |
| `regex_invalid_pattern_falls_back_to_literal` | 1067 | twin-covered (assert): fff_grep_twin |
| `regex_smart_case` | 1095 | twin-covered (assert): fff_grep_twin |
| `regex_across_multiple_files` | 1111 | twin-covered (assert): fff_grep_twin |
| `plain_text_and_regex_agree_on_simple_literal` | 1136 | twin-covered (adapted): fff_grep_twin |
| `plain_text_escapes_what_regex_does_not` | 1155 | twin-covered (assert): fff_grep_twin |
| `grep_with_extension_constraint` | 1179 | twin-covered (assert): fff_grep_twin |
| `plain_text_bracket_is_literal` | 1210 | twin-covered (assert): fff_grep_twin |
| `grep_backslash_escapes_extension_filter` | 1234 | twin-covered (assert): fff_grep_twin |
| `grep_backslash_escapes_path_segment` | 1264 | twin-covered (assert): fff_grep_twin |
| `grep_backslash_escapes_negation` | 1285 | twin-covered (assert): fff_grep_twin |
| `grep_with_path_constraint` | 1297 | twin-covered (assert): fff_grep_twin |
| `grep_with_negated_extension_constraint` | 1319 | twin-covered (assert): fff_grep_twin |
| `grep_with_negated_path_constraint` | 1348 | twin-covered (assert): fff_grep_twin |
| `grep_with_negated_text_constraint` | 1380 | twin-covered (assert): fff_grep_twin |
| `grep_empty_file_is_skipped` | 1414 | twin-covered (assert): fff_grep_twin |
| `grep_single_line_no_trailing_newline` | 1425 | twin-covered (assert): fff_grep_twin |
| `grep_unicode_content` | 1437 | twin-covered (assert): fff_grep_twin |
| `grep_long_line_is_truncated` | 1456 | twin-covered (assert): fff_grep_twin |
| `regex_word_boundary` | 1475 | twin-covered (assert): fff_grep_twin |
| `plain_text_question_mark_is_literal` | 1491 | twin-covered (assert): fff_grep_twin |
| `plain_text_query_with_question_mark_in_word` | 1512 | twin-covered (assert): fff_grep_twin |
| `regex_question_mark_is_quantifier` | 1533 | twin-covered (assert): fff_grep_twin |
| `fuzzy_finds_exact_substring` | 1551 | twin-covered (assert): fff_grep_twin |
| `fuzzy_finds_scattered_characters` | 1571 | twin-covered (assert): fff_grep_twin |
| `fuzzy_highlight_offsets_correct` | 1593 | twin-covered (assert): fff_grep_twin |
| `fuzzy_unicode_char_indices` | 1612 | twin-covered (assert): fff_grep_twin |
| `fuzzy_empty_query_returns_empty` | 1631 | twin-covered (assert): fff_grep_twin |
| `fuzzy_with_extension_constraint` | 1643 | twin-covered (assert): fff_grep_twin |
| `fuzzy_respects_page_limit` | 1668 | twin-covered (assert): fff_grep_twin |
| `fuzzy_respects_max_matches_per_file` | 1706 | twin-covered (assert): fff_grep_twin |
| `fuzzy_filters_low_quality_matches` | 1729 | twin-covered (assert): fff_grep_twin |
| `fuzzy_exact_match_always_passes` | 1762 | twin-covered (assert): fff_grep_twin |
| `fuzzy_score_is_captured` | 1782 | twin-covered (assert): fff_grep_twin |
| `fuzzy_score_is_none_in_plain_mode` | 1804 | twin-covered (assert): fff_grep_twin |
| `plain_text_smart_case_finds_uppercase_content_with_lowercase_query` | 1825 | twin-covered (assert): fff_grep_twin |
| `plain_text_not_equals_operator_is_literal` | 1848 | twin-covered (assert): fff_grep_twin |
| `literal_fallback_when_constraints_find_nothing` | 1871 | twin-covered (assert): fff_grep_twin |
| `literal_fallback_not_triggered_when_constraints_match` | 1889 | twin-covered (assert): fff_grep_twin |
| `casing_overrides_legacy_smart_case` | 1919 | twin-covered (assert): fff_grep_twin |
| `plain_text_casing_insensitive_matches_all_with_uppercase_query` | 1941 | twin-covered (assert): fff_grep_twin |
| `plain_text_casing_sensitive_with_lowercase_query` | 1950 | twin-covered (assert): fff_grep_twin |
| `plain_text_legacy_smart_case_false_is_sensitive` | 1961 | twin-covered (assert): fff_grep_twin |
| `regex_casing_insensitive_and_sensitive` | 1971 | twin-covered (assert): fff_grep_twin |
| `multi_grep_casing_insensitive_and_sensitive` | 1987 | twin-covered (assert): fff_grep_twin |

### fff-search-0.11.0/tests/grep_overflow_path_constraint_segfault.rs (1 tests)

| Test | Line | Status |
|---|---|---|
| `grep_path_constraint_on_overflow_file_does_not_segfault` | 10 | partial, uses a normal scan; the overflow arena and the crash it guards are not exercised (adapted): fff_grep_twin |

### fff-search-0.11.0/tests/grep_time_budget_zero_match.rs (4 tests)

| Test | Line | Status |
|---|---|---|
| `zero_match_search_stops_at_enforced_time_budget` | 15 | out of scope: wall-clock dependent: asserts that a 5 ms budget expires before the scan ends |
| `zero_match_search_ignores_unenforced_time_budget` | 38 | twin-covered (assert): fff_grep_twin |
| `zero_match_fuzzy_search_stops_at_time_budget` | 51 | out of scope: wall-clock dependent: asserts that a 5 ms budget expires before the scan ends |
| `budget_resume_cursor_does_not_skip_files` | 73 | twin-covered (assert): fff_grep_twin |

### fff-search-0.11.0/tests/path_separator_constraint_test.rs (6 tests)

| Test | Line | Status |
|---|---|---|
| `grep_with_path_segment_constraint_nested` | 85 | twin-covered (assert): fff_grep_twin |
| `multi_grep_with_path_segment_constraint` | 119 | twin-covered (assert): fff_grep_twin |
| `fuzzy_search_with_path_segment_constraint` | 160 | twin-covered (assert): fff_score_twin |
| `multi_grep_with_file_path_suffix_constraint` | 192 | twin-covered (assert): fff_grep_twin |
| `multi_grep_with_missing_file_path_constraint_returns_no_matches` | 228 | twin-covered (assert): fff_grep_twin |
| `fuzzy_search_with_glob_constraint_matches_on_windows_paths` | 241 | twin-covered (assert): fff_score_twin |

### fff-search-0.11.0/tests/dotdir_glob_constraint_test.rs (1 tests)

| Test | Line | Status |
|---|---|---|
| `glob_constraints_match_under_dot_directories` | 63 | twin-covered (assert): fff_score_twin |

### fff-search-0.11.0/tests/invalid_utf8_paths.rs (3 tests)

| Test | Line | Status |
|---|---|---|
| `scans_invalid_utf8_corpus_without_panicking` | 52 | not run, needs a filesystem that accepts invalid UTF-8 names (assert): fff_path_twin |
| `scans_mixed_encoding_corpus_without_panicking` | 72 | not run, needs a filesystem that accepts invalid UTF-8 names (adapted/assert): fff_path_twin |
| `searches_across_invalid_utf8_parents` | 100 | not run, needs a filesystem that accepts invalid UTF-8 names (assert): fff_path_twin |

### fff-search-0.11.0/src/score.rs (16 tests)

| Test | Line | Status |
|---|---|---|
| `test_partial_sort_descending` | 1108 | partial, upstream injects scores; the row checks only that real totals do not increase (adapted): fff_score_twin |
| `test_partial_sort_with_same_scores` | 1165 | twin-covered (adapted): fff_score_twin |
| `test_no_partial_sort_for_small_results` | 1216 | partial, checks the first result only, not the whole order (adapted): fff_score_twin |
| `test_filename_match_ranks_above_path_only_match` | 1344 | twin-covered (adapted): fff_score_twin |
| `test_exact_filename_beats_fuzzy_filename` | 1369 | twin-covered (adapted/observed): fff_score_twin |
| `test_same_length_filename_no_false_exact` | 1384 | twin-covered (adapted): fff_score_twin |
| `test_path_separator_disables_filename_bonus` | 1399 | twin-covered (adapted): fff_score_twin |
| `test_full_path_query_prefers_closer_filename_match` | 1414 | partial, no frecency score on the competing file (adapted): fff_score_twin |
| `test_path_longer_than_512_bytes_does_not_panic_and_matches` | 1467 | twin-covered (adapted): fff_score_twin |
| `test_single_path_matching` | 1488 | twin-covered (adapted): fff_score_twin |
| `test_lowercase_path_matching` | 1512 | twin-covered (adapted): fff_score_twin |
| `recency_boost_breaks_ties_between_equal_fuzzy_matches` | 1586 | out of scope: git recency needs commit history; the determinism rules forbid git state |
| `recency_boost_ranks_files_in_frecency_only_mode` | 1605 | out of scope: git recency needs commit history; the determinism rules forbid git state |
| `test_typo_resistant_long_query` | 1670 | partial, `fuzzy_search` computes the typo budget, which differs from upstream's for three of the four queries (adapted/observed): fff_score_twin |
| `constraint_only_git_status_query_returns_filtered_files` | 1735 | out of scope: needs a git status; upstream injects it into a private field |
| `constraint_only_status_modified_alias_returns_filtered_files` | 1786 | out of scope: needs a git status; upstream injects it into a private field |

### fff-search-0.11.0/src/simd_path.rs (14 tests)

| Test | Line | Status |
|---|---|---|
| `test_chunked_store_empty` | 417 | partial, path round trip only; chunk counts, pointer resolution and private comparisons are not checked (adapted): fff_path_twin |
| `test_chunked_store_basic` | 424 | partial, path round trip only; chunk counts, pointer resolution and private comparisons are not checked (adapted): fff_path_twin |
| `test_chunked_string_full_path` | 444 | partial, path round trip only; chunk counts, pointer resolution and private comparisons are not checked (adapted): fff_path_twin |
| `test_chunked_string_dir_and_filename` | 468 | partial, path round trip only; chunk counts, pointer resolution and private comparisons are not checked (adapted): fff_path_twin |
| `test_chunked_string_root_file` | 481 | partial, path round trip only; chunk counts, pointer resolution and private comparisons are not checked (adapted): fff_path_twin |
| `test_chunked_string_resolve_ptrs` | 496 | partial, path round trip only; chunk counts, pointer resolution and private comparisons are not checked (adapted): fff_path_twin |
| `test_resolve_ptrs_path_exceeding_512_bytes` | 520 | partial, path round trip only; chunk counts, pointer resolution and private comparisons are not checked (adapted): fff_path_twin |
| `test_relative_path_eq_path_exceeding_512_bytes` | 557 | partial, path round trip only; chunk counts, pointer resolution and private comparisons are not checked (adapted): fff_path_twin |
| `test_filename_cow_mid_chunk` | 580 | partial, path round trip only; chunk counts, pointer resolution and private comparisons are not checked (adapted): fff_path_twin |
| `test_filename_cow_chunk_aligned` | 593 | partial, path round trip only; chunk counts, pointer resolution and private comparisons are not checked (adapted): fff_path_twin |
| `test_filename_cow_root_file` | 605 | partial, path round trip only; chunk counts, pointer resolution and private comparisons are not checked (adapted): fff_path_twin |
| `test_chunked_string_long_path` | 616 | partial, path round trip only; chunk counts, pointer resolution and private comparisons are not checked (adapted): fff_path_twin |
| `test_chunked_string_clone` | 628 | out of scope: Rust `Clone` of a private type; no observable behaviour to port |
| `test_chunked_string_full_path_roundtrip` | 643 | partial, path round trip only; chunk counts, pointer resolution and private comparisons are not checked (adapted): fff_path_twin |

### fff-search-0.11.0/src/path_utils.rs (2 tests)

| Test | Line | Status |
|---|---|---|
| `test_calculate_distance_penalty` | 139 | twin-covered (assert/observed): fff_path_twin |
| `distance_penalty_works_on_windows` | 188 | not run, needs Windows (assert): fff_path_twin |

### fff-search-0.11.0/src/types.rs (3 tests)

| Test | Line | Status |
|---|---|---|
| `with_max_files_applies_the_cap_verbatim` | 1056 | twin-covered (assert): fff_path_twin |
| `with_max_files_zero_disables_persistent_caching_but_keeps_grep` | 1068 | twin-covered (assert): fff_path_twin |
| `with_max_files_keeps_default_byte_caps` | 1078 | twin-covered (assert): fff_path_twin |

### fff-search-0.11.0/src/walk/mod.rs (3 tests)

| Test | Line | Status |
|---|---|---|
| `collects_files_respecting_gitignore` | 83 | partial, does not check the synced file counter (adapted): fff_path_twin |
| `prunes_non_code_dirs_for_non_git_root` | 112 | twin-covered (adapted): fff_path_twin |
| `surfaces_reusable_ignore_rules` | 131 | out of scope: `zlob` feature only; the pinned build uses the `ripgrep` walker |

### fff-search-0.11.0/src/ignore.rs (1 tests)

| Test | Line | Status |
|---|---|---|
| `home_machine_state_is_excluded_but_source_trees_are_not` | 104 | partial, the `.cargo/registry` and `.local/state` rows pass through the hidden rule, so they do not test `IGNORED_DIRS` (adapted/observed): fff_path_twin |

### fff-search-0.11.0/src/simd_string_utils/case.rs (2 tests)

| Test | Line | Status |
|---|---|---|
| `swap_case_toggles_letters` | 146 | twin-covered (assert): fff_path_twin |
| `eq_matches_std_semantics` | 153 | partial, uses `memmem::find`, not the private `eq_lowered_case` (adapted): fff_path_twin |

### fff-search-0.11.0/src/simd_string_utils/memmem.rs (7 tests)

| Test | Line | Status |
|---|---|---|
| `basic_case_insensitive` | 385 | twin-covered (assert): fff_path_twin |
| `edge_cases` | 394 | twin-covered (assert): fff_path_twin |
| `returns_leftmost_match` | 405 | twin-covered (assert): fff_path_twin |
| `non_letter_bytes_do_not_case_fold` | 414 | twin-covered (assert): fff_path_twin |
| `matches_reference_on_random_inputs` | 424 | twin-covered (assert): fff_path_twin |
| `long_haystack_simd_paths` | 457 | twin-covered (assert): fff_path_twin |
| `rare_pair_selection` | 484 | out of scope: private `select_rare_pair`: an internal speed heuristic with no observable result |
