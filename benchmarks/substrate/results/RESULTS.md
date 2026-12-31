# Results

All numbers below are recomputed from the raw session files by `summarize.py`. Do not edit the raw files; add new sessions next to them.

## Ratio definition

For each session and metric, a language's ratio is its **median runtime divided by the Rust reference median** for the same metric and session.

- A ratio below 1.0 means the port ran faster than the Rust reference code, not that the language beat Rust.
- Across the eight timed workloads the Blood port spans **0.21x to 1.11x** of the Rust reference: session 1 runs from 0.21x (ordered walk) to 1.09x (AC build), and session 2 runs from 0.21x (ordered walk) to 1.11x (AC build).
- **0.74x is only the aHash row in session 1.** It is not the lower bound.

## Published table: Blood against Goose

From the two Blood sessions (Rust, Blood, Goose C tier, Goose pure). Cell values are the language ratio, session 1 / session 2; the Rust median is in milliseconds.

| Workload | Rust median (ms) | Blood | Goose, C tier | Goose, pure |
|---|---|---|---|---|
| AC build | 0.42 | 1.09 / 1.11 | 21.73 / 22.69 | 21.46 / 22.28 |
| AC scan | 46.19 | 0.82 / 0.82 | 1.71 / 1.72 | 1.78 / 1.79 |
| aHash | 2.70 | 0.74 / 0.75 | 0.81 / 0.81 | 1.84 / 1.85 |
| FxHash | 2.53 | 0.86 / 0.85 | 0.66 / 0.65 | 1.77 / 1.73 |
| Map insert | 22.66 | 0.79 / 0.81 | 0.74 / 0.74 | 0.74 / 0.73 |
| Map get | 16.49 | 0.89 / 0.90 | 0.90 / 0.90 | 0.89 / 0.89 |
| Map remove | 8.40 | 0.98 / 0.99 | 0.90 / 0.88 | 0.89 / 0.88 |
| Ordered walk | 0.43 | 0.21 / 0.21 | 0.30 / 0.30 | 0.30 / 0.30 |

These sessions timed the old Goose B+ tree, which failed on other seeds, so its rows are **benched**. The Goose rows for map insert, get, remove and walk are the record of the default-seed run. Do not use them as a result. The table of the repaired tree is below.

Goose C tier packed scan (`ac_packed_ns`, no match materialisation): 42.76 ms in session 1 (0.93x of Rust AC scan) and 42.83 ms in session 2 (0.93x).

## Published table: Rattle

From the two Rattle sessions. Cell values are the ratio, session 1 / session 2. The Rust median is from session 1.

| Workload | Rust median (ms) | Rattle | Rattle-unproved | Blood |
|---|---|---|---|---|
| AC build | 0.42 | 1.36 / 1.36 | 1.33 / 1.39 | 1.12 / 1.19 |
| AC scan | 47.24 | 0.87 / 0.87 | 0.87 / 0.87 | 0.81 / 0.81 |
| aHash | 2.51 | 0.89 / 0.88 | 0.89 / 0.86 | 0.79 / 0.78 |
| FxHash | 2.34 | 0.95 / 0.95 | 0.94 / 0.92 | 0.92 / 0.90 |
| Map insert | 22.76 | 0.71 / 0.70 | 0.71 / 0.70 | 0.79 / 0.78 |
| Map get | 16.36 | 0.85 / 0.82 | 0.85 / 0.83 | 0.90 / 0.88 |
| Map remove | 8.69 | 0.87 / 0.86 | 0.87 / 0.86 | 0.95 / 0.93 |
| Ordered walk | 0.43 | 0.37 / 0.37 | 0.38 / 0.36 | 0.21 / 0.19 |

The same sessions hold Goose and Goose-pure.

## Published table: Goose with the repaired B+ tree

From the two Goose sessions of 30 December 2026. Cell values are the ratio, session 1 / session 2. The Rust median is from session 1.

| Workload | Rust median (ms) | Goose, C tier | Goose, pure | Blood |
|---|---|---|---|---|
| AC build | 0.41 | 21.13 / 20.95 | 21.35 / 21.13 | 1.15 / 1.09 |
| AC scan | 44.75 | 1.72 / 1.78 | 1.81 / 1.84 | 0.84 / 0.84 |
| aHash | 2.49 | 0.85 / 0.81 | 1.98 / 1.87 | 0.79 / 0.76 |
| FxHash | 2.39 | 0.68 / 0.64 | 1.80 / 1.72 | 0.89 / 0.86 |
| Map insert | 22.59 | 0.76 / 0.75 | 0.76 / 0.75 | 0.78 / 0.77 |
| Map get | 16.18 | 0.87 / 0.87 | 0.87 / 0.87 | 0.89 / 0.89 |
| Map remove | 8.51 | 0.90 / 0.88 | 0.89 / 0.88 | 0.95 / 0.94 |
| Ordered walk | 0.42 | 0.28 / 0.28 | 0.28 / 0.28 | 0.20 / 0.20 |

**The control.** We kept a session only if the medians of Rust and Blood were within 10 % of the published session on the same core with the same seeds, on all eight workloads. We set that rule before we recorded these sessions, and it does not look at Goose. A session began only when at most six threads ran on the host. While we recorded these four, 27 other sessions failed the control. Four sessions of 29 December ran before the rule existed, at a load of about 50. They fail it too. We do not publish the sessions that failed.

## Published table: Dewdrop

From the two Dewdrop sessions of 31 December 2026. Cell values are the ratio, session 1 / session 2. The Rust median is from session 1.

| Workload | Rust median (ms) | Dewdrop | Blood | Rattle |
|---|---|---|---|---|
| AC build | 0.42 | 1.75 / 1.75 | 1.16 / 1.18 | 1.38 / 1.36 |
| AC scan | 45.80 | 1.21 / 1.22 | 0.83 / 0.84 | 0.89 / 0.90 |
| aHash | 2.65 | 1.58 / 1.57 | 0.77 / 0.75 | 0.86 / 0.86 |
| FxHash | 2.57 | 1.38 / 1.37 | 0.86 / 0.84 | 0.87 / 0.88 |
| Map insert | 23.20 | 1.13 / 1.13 | 0.78 / 0.78 | 0.69 / 0.69 |
| Map get | 16.69 | 1.18 / 1.18 | 0.88 / 0.89 | 0.82 / 0.83 |
| Map remove | 8.86 | 1.26 / 1.26 | 0.93 / 0.95 | 0.85 / 0.86 |
| Ordered walk | 0.46 | 0.18 / 0.18 | 0.20 / 0.20 | 0.36 / 0.35 |

These sessions had to pass the control above, and began under the same condition: at most six threads ran on the host. We compared each one with an older published session on the same core and seeds:

| Dewdrop session | Compared with |
|---|---|
| `interleave-dewdrop-session1` | `interleave-rattle-session1` |
| `interleave-dewdrop-session2` | `interleave-rattle-session2` |
| `interleave-dewdrop-seeds-a` | `interleave-seeds-a` |
| `interleave-dewdrop-seeds-b` | `interleave-seeds-b` |

While we recorded the four, five other sessions failed it: four of session 1 and one of seed set B. The load on the other cores was higher than in the older sessions, between 7.31 and 13.46.

We built the Rust reference and Rattle again for these sessions, with the versions in [ENVIRONMENT.md](../ENVIRONMENT.md). The Blood program is the same file as in the Goose sessions.

## Sink verification

| Seed set | `ac_hits` | `hash_sink` (aHash : FxHash) | `bt_sink` (hit : removed : sum) |
|---|---|---|---|
| Default | 841350 | 11301470468987156445 : 564254278625338495 | 44189 : 20760 : 1993056232726732516 |
| A | 841920 | 10051075873315552006 : 300594504347704601 | 44383 : 14626 : 13089318882954355711 |
| B | 843700 | 16841788470046538033 : 11850651856068733779 | 43876 : 10797 : 10978404095042816444 |

Every round of the timing sessions checked the default sinks against Rust; no mismatch was recorded. The three rows above were reproduced from the Rust reference and the Blood port from the private working copy (Blood was checked on the default and A sets through the harness, and the Rust reference on default, A and B).

The sessions `interleave-seeds-a` and `interleave-seeds-b` record sets A and B for Rust, Blood and both Rattle builds. The sessions `interleave-goose-seeds-a` and `interleave-goose-seeds-b` record them for Rust, Blood and both Goose builds. The sessions `interleave-dewdrop-seeds-a` and `interleave-dewdrop-seeds-b` record them for Rust, Blood, Rattle and Dewdrop. Every output matched in every round.

## Session records

| Raw file | Session | Languages | Rounds | load1 range | SHA-256 of content |
|---|---|---|---|---|---|
| `raw/interleave-blood-session1.json` | Blood, Linux, session 1 | Rust, Blood, Goose, Goose-pure | 31 | 1.03 to 1.38 | `6cc68fcd0880874d5ad3e611bfcefbce31e2eb62a2ac74e5edf7e3f24b6b0ee7` |
| `raw/interleave-blood-session2.json` | Blood, Linux, session 2 | Rust, Blood, Goose, Goose-pure | 11 | 1.38 to 1.56 | `714b199af359dce4138675798225aa4d1aaf949f142b0f542a9a49704a2e493e` |
| `raw/interleave-linux-session1.json` | Six languages, Linux, session 1 | Rust, Goose, Goose-pure, V, Osprey, Cleverlang, Cleverlang-O2 | 11 | 3.16 to 3.30 | `8a67733fe6d740a514d204bfb7d85441fdfe3c897bc7621d9ae62e3a7e9c9c33` |
| `raw/interleave-linux-session2.json` | Six languages, Linux, session 2 | Rust, Goose, Goose-pure, V, Osprey, Cleverlang, Cleverlang-O2 | 11 | 3.67 to 4.00 | `af27657a1c8bba613a241598d43697e734a85d046b62a07cff07e03b47a630b0` |
| `raw/interleave-rattle-session1.json` | Rattle, Linux, session 1 | Rust, Blood, Goose, Goose-pure, Rattle, Rattle-unproved | 31 | 3.91 to 4.55 | `7eb11ce1306ce06e3770bd31005cb112b798e5521cefeaf7206e4cf309ae44f8` |
| `raw/interleave-rattle-session2.json` | Rattle, Linux, session 2 | Rust, Blood, Goose, Goose-pure, Rattle, Rattle-unproved | 11 | 4.46 to 4.51 | `1d7ef83e2885161c9ea3097860efa5e0c958f0f8a0c4d613885b6c5c2ff64b3b` |
| `raw/interleave-seeds-a.json` | Seed set A, Linux | Rust, Blood, Rattle, Rattle-unproved | 11 | 4.10 to 4.17 | `edff21eda1646be3b83b305f4c9d308f4708cc7441fe2be675b1bc4eef5e13ae` |
| `raw/interleave-seeds-b.json` | Seed set B, Linux | Rust, Blood, Rattle, Rattle-unproved | 11 | 4.08 to 4.17 | `f9c69a1bead0d6a4ab59469b9b4412c7b6a32e97ae9a79305ded4fa2b633ee31` |
| `raw/interleave-goose-session1.json` | Goose with the repaired tree, Linux, session 1 | Rust, Blood, Goose, Goose-pure | 31 | 6.47 to 7.94 | `7e43dd01e984cf6fa4190c7c05d4cf14d36f37fbd857ea2099ad357a8d69e337` |
| `raw/interleave-goose-session2.json` | Goose with the repaired tree, Linux, session 2 | Rust, Blood, Goose, Goose-pure | 11 | 3.87 to 4.04 | `08e122a1e13894b6f60bc9b54e6ed90c8f020939edbd5b880da7333c8959e5a5` |
| `raw/interleave-goose-seeds-a.json` | Goose with the repaired tree, seed set A | Rust, Blood, Goose, Goose-pure | 11 | 3.21 to 3.43 | `f09bd8f7f678c41747c424278bee72dddf280b5d8fd2ad4a9e1c9520116855bb` |
| `raw/interleave-goose-seeds-b.json` | Goose with the repaired tree, seed set B | Rust, Blood, Goose, Goose-pure | 11 | 1.69 to 1.72 | `372cafbb351cefe7434e725cccfe1dbecc44e31ef13f33105ce3421aa14ab8c9` |
| `raw/interleave-dewdrop-session1.json` | Dewdrop, Linux, session 1 | Rust, Blood, Rattle, Dewdrop | 31 | 10.99 to 13.46. | `194221e7dde8ab6981c7d0b8ea1f285822b43438771db388cdc01a3504b80412` |
| `raw/interleave-dewdrop-session2.json` | Dewdrop, Linux, session 2 | Rust, Blood, Rattle, Dewdrop | 11 | 9.68 to 10.35. | `bbf5d0fdbfad8fa1a3248d43a7263dea3791ba7b9d75f10ed53c39c61a2f1023` |
| `raw/interleave-dewdrop-seeds-a.json` | Dewdrop, seed set A | Rust, Blood, Rattle, Dewdrop | 11 | 8.50 to 8.98. | `0e2fdf4a65c0c5e57e1063f20848e9501ae1f6a7697f1d835f8b3d4a867ceb77` |
| `raw/interleave-dewdrop-seeds-b.json` | Dewdrop, seed set B | Rust, Blood, Rattle, Dewdrop | 11 | 7.31 to 8.40. | `864df5fa75642c771d6c21ebbd24f989ed4e64d2198fcb3b04106e675704ef80` |
| `raw/interleave-macos-loaded.json` | Loaded Mac, indicative only | Rust, Goose, Goose-pure, V, Osprey, Cleverlang, Strata, Strata-inlined | 7 | 32.01 to 44.85 | `91e703776f612d5b509fc05e69f9f4552522308461fe9abd1c7f79d45c0862aa` |

The companion `raw/run-*.log` files are the original run logs of the first four Linux sessions. The newer files need no log, because the harness writes the configuration, the order and the load into the JSON file. The macOS session ran under heavy load and is not comparable numerically with the Linux sessions; it is kept because Strata 0.5.8 ships for macOS arm64 only.

## Generated session tables

These are the exact tables printed by `python3 benchmarks/substrate/results/summarize.py`. Each language cell is `median ms (ratio of Rust median)`. `Rust` shows its median in ms. The packed scan line compares Goose's packed scan with Rust's ordinary AC scan.

### interleave-blood-session1.json

31 rounds; languages: Rust, Blood, Goose, Goose-pure; load1 1.03 to 1.38; legacy row array format.

| Metric | Rust ms | Blood | Goose | Goose-pure |
|---|---|---|---|---|
| AC build (ac_build_ns) | 0.42 | 0.45 (1.09x) | 9.06 (21.73x) | 8.94 (21.46x) |
| AC scan (ac_scan_ns) | 46.19 | 38.01 (0.82x) | 79.20 (1.71x) | 82.44 (1.78x) |
| aHash (ahash_ns) | 2.70 | 2.01 (0.74x) | 2.20 (0.81x) | 4.98 (1.84x) |
| FxHash (fxhash_ns) | 2.53 | 2.18 (0.86x) | 1.68 (0.66x) | 4.49 (1.77x) |
| Map insert (bt_insert_ns) | 22.66 | 17.84 (0.79x) | 16.76 (0.74x) | 16.78 (0.74x) |
| Map get (bt_get_ns) | 16.49 | 14.61 (0.89x) | 14.78 (0.90x) | 14.75 (0.89x) |
| Map remove (bt_remove_ns) | 8.40 | 8.20 (0.98x) | 7.52 (0.90x) | 7.48 (0.89x) |
| Ordered walk (bt_iter_ns) | 0.43 | 0.09 (0.21x) | 0.13 (0.30x) | 0.13 (0.30x) |

Packed scan (ac_packed_ns): Goose 42.76 ms, 0.93x of Rust AC scan; Goose-pure 82.44 ms, 1.78x of Rust AC scan.

### interleave-blood-session2.json

11 rounds; languages: Rust, Blood, Goose, Goose-pure; load1 1.38 to 1.56; legacy row array format.

| Metric | Rust ms | Blood | Goose | Goose-pure |
|---|---|---|---|---|
| AC build (ac_build_ns) | 0.41 | 0.45 (1.11x) | 9.31 (22.69x) | 9.14 (22.28x) |
| AC scan (ac_scan_ns) | 46.01 | 37.86 (0.82x) | 78.93 (1.72x) | 82.26 (1.79x) |
| aHash (ahash_ns) | 2.68 | 2.02 (0.75x) | 2.18 (0.81x) | 4.96 (1.85x) |
| FxHash (fxhash_ns) | 2.60 | 2.21 (0.85x) | 1.70 (0.65x) | 4.51 (1.73x) |
| Map insert (bt_insert_ns) | 22.75 | 18.36 (0.81x) | 16.87 (0.74x) | 16.70 (0.73x) |
| Map get (bt_get_ns) | 16.46 | 14.81 (0.90x) | 14.75 (0.90x) | 14.69 (0.89x) |
| Map remove (bt_remove_ns) | 8.47 | 8.35 (0.99x) | 7.49 (0.88x) | 7.48 (0.88x) |
| Ordered walk (bt_iter_ns) | 0.43 | 0.09 (0.21x) | 0.13 (0.30x) | 0.13 (0.30x) |

Packed scan (ac_packed_ns): Goose 42.83 ms, 0.93x of Rust AC scan; Goose-pure 82.26 ms, 1.79x of Rust AC scan.

### interleave-dewdrop-seeds-a.json

11 rounds; languages: Rust, Blood, Rattle, Dewdrop; load1 8.50 to 8.98.

| Metric | Rust ms | Blood | Rattle | Dewdrop |
|---|---|---|---|---|
| AC build (ac_build_ns) | 0.41 | 0.46 (1.12x) | 0.55 (1.34x) | 0.71 (1.73x) |
| AC scan (ac_scan_ns) | 45.35 | 37.94 (0.84x) | 40.42 (0.89x) | 54.74 (1.21x) |
| aHash (ahash_ns) | 2.75 | 2.02 (0.74x) | 2.29 (0.83x) | 4.16 (1.51x) |
| FxHash (fxhash_ns) | 2.68 | 2.21 (0.83x) | 2.24 (0.84x) | 3.48 (1.30x) |
| Map insert (bt_insert_ns) | 23.30 | 18.17 (0.78x) | 15.98 (0.69x) | 26.16 (1.12x) |
| Map get (bt_get_ns) | 16.61 | 14.66 (0.88x) | 13.67 (0.82x) | 19.55 (1.18x) |
| Map remove (bt_remove_ns) | 6.19 | 5.81 (0.94x) | 5.24 (0.85x) | 7.77 (1.26x) |
| Ordered walk (bt_iter_ns) | 0.47 | 0.09 (0.20x) | 0.17 (0.37x) | 0.08 (0.17x) |

### interleave-dewdrop-seeds-b.json

11 rounds; languages: Rust, Blood, Rattle, Dewdrop; load1 7.31 to 8.40.

| Metric | Rust ms | Blood | Rattle | Dewdrop |
|---|---|---|---|---|
| AC build (ac_build_ns) | 0.40 | 0.46 (1.16x) | 0.54 (1.37x) | 0.70 (1.77x) |
| AC scan (ac_scan_ns) | 45.10 | 37.49 (0.83x) | 40.39 (0.90x) | 54.80 (1.22x) |
| aHash (ahash_ns) | 2.69 | 2.00 (0.74x) | 2.24 (0.83x) | 4.16 (1.55x) |
| FxHash (fxhash_ns) | 2.60 | 2.17 (0.84x) | 2.23 (0.86x) | 3.59 (1.38x) |
| Map insert (bt_insert_ns) | 23.33 | 18.02 (0.77x) | 15.86 (0.68x) | 26.18 (1.12x) |
| Map get (bt_get_ns) | 16.56 | 14.57 (0.88x) | 13.70 (0.83x) | 19.47 (1.18x) |
| Map remove (bt_remove_ns) | 4.49 | 4.17 (0.93x) | 3.74 (0.83x) | 5.51 (1.23x) |
| Ordered walk (bt_iter_ns) | 0.48 | 0.10 (0.21x) | 0.17 (0.36x) | 0.09 (0.18x) |

### interleave-dewdrop-session1.json

31 rounds; languages: Rust, Blood, Rattle, Dewdrop; load1 10.99 to 13.46.

| Metric | Rust ms | Blood | Rattle | Dewdrop |
|---|---|---|---|---|
| AC build (ac_build_ns) | 0.42 | 0.49 (1.16x) | 0.58 (1.38x) | 0.74 (1.75x) |
| AC scan (ac_scan_ns) | 45.80 | 38.20 (0.83x) | 40.97 (0.89x) | 55.55 (1.21x) |
| aHash (ahash_ns) | 2.65 | 2.03 (0.77x) | 2.27 (0.86x) | 4.18 (1.58x) |
| FxHash (fxhash_ns) | 2.57 | 2.20 (0.86x) | 2.24 (0.87x) | 3.54 (1.38x) |
| Map insert (bt_insert_ns) | 23.20 | 18.15 (0.78x) | 16.04 (0.69x) | 26.20 (1.13x) |
| Map get (bt_get_ns) | 16.69 | 14.76 (0.88x) | 13.71 (0.82x) | 19.70 (1.18x) |
| Map remove (bt_remove_ns) | 8.86 | 8.26 (0.93x) | 7.52 (0.85x) | 11.17 (1.26x) |
| Ordered walk (bt_iter_ns) | 0.46 | 0.09 (0.20x) | 0.17 (0.36x) | 0.08 (0.18x) |

### interleave-dewdrop-session2.json

11 rounds; languages: Rust, Blood, Rattle, Dewdrop; load1 9.68 to 10.35.

| Metric | Rust ms | Blood | Rattle | Dewdrop |
|---|---|---|---|---|
| AC build (ac_build_ns) | 0.42 | 0.49 (1.18x) | 0.57 (1.36x) | 0.73 (1.75x) |
| AC scan (ac_scan_ns) | 45.15 | 37.78 (0.84x) | 40.74 (0.90x) | 55.22 (1.22x) |
| aHash (ahash_ns) | 2.64 | 1.99 (0.75x) | 2.26 (0.86x) | 4.15 (1.57x) |
| FxHash (fxhash_ns) | 2.56 | 2.16 (0.84x) | 2.24 (0.88x) | 3.51 (1.37x) |
| Map insert (bt_insert_ns) | 23.10 | 18.04 (0.78x) | 16.04 (0.69x) | 26.07 (1.13x) |
| Map get (bt_get_ns) | 16.45 | 14.64 (0.89x) | 13.65 (0.83x) | 19.45 (1.18x) |
| Map remove (bt_remove_ns) | 8.71 | 8.25 (0.95x) | 7.48 (0.86x) | 10.98 (1.26x) |
| Ordered walk (bt_iter_ns) | 0.44 | 0.09 (0.20x) | 0.15 (0.35x) | 0.08 (0.18x) |

### interleave-goose-seeds-a.json

11 rounds; languages: Rust, Blood, Goose, Goose-pure; load1 3.21 to 3.43.

| Metric | Rust ms | Blood | Goose | Goose-pure |
|---|---|---|---|---|
| AC build (ac_build_ns) | 0.40 | 0.46 (1.16x) | 8.49 (21.45x) | 8.52 (21.52x) |
| AC scan (ac_scan_ns) | 44.93 | 37.66 (0.84x) | 77.15 (1.72x) | 80.51 (1.79x) |
| aHash (ahash_ns) | 2.74 | 1.99 (0.73x) | 2.12 (0.77x) | 4.97 (1.82x) |
| FxHash (fxhash_ns) | 2.61 | 2.23 (0.85x) | 1.66 (0.64x) | 4.34 (1.67x) |
| Map insert (bt_insert_ns) | 23.25 | 18.13 (0.78x) | 17.32 (0.75x) | 17.37 (0.75x) |
| Map get (bt_get_ns) | 16.31 | 14.62 (0.90x) | 14.16 (0.87x) | 14.10 (0.86x) |
| Map remove (bt_remove_ns) | 6.12 | 5.80 (0.95x) | 5.35 (0.88x) | 5.35 (0.88x) |
| Ordered walk (bt_iter_ns) | 0.47 | 0.09 (0.20x) | 0.12 (0.25x) | 0.12 (0.25x) |

Packed scan (ac_packed_ns): Goose 42.21 ms, 0.94x of Rust AC scan; Goose-pure 80.51 ms, 1.79x of Rust AC scan.

### interleave-goose-seeds-b.json

11 rounds; languages: Rust, Blood, Goose, Goose-pure; load1 1.69 to 1.72.

| Metric | Rust ms | Blood | Goose | Goose-pure |
|---|---|---|---|---|
| AC build (ac_build_ns) | 0.38 | 0.42 (1.10x) | 8.15 (21.42x) | 8.06 (21.18x) |
| AC scan (ac_scan_ns) | 43.98 | 36.47 (0.83x) | 73.61 (1.67x) | 77.33 (1.76x) |
| aHash (ahash_ns) | 2.52 | 1.94 (0.77x) | 2.03 (0.81x) | 4.92 (1.96x) |
| FxHash (fxhash_ns) | 2.41 | 2.09 (0.87x) | 1.54 (0.64x) | 4.28 (1.77x) |
| Map insert (bt_insert_ns) | 22.41 | 17.50 (0.78x) | 17.14 (0.76x) | 17.11 (0.76x) |
| Map get (bt_get_ns) | 15.81 | 14.19 (0.90x) | 13.94 (0.88x) | 13.81 (0.87x) |
| Map remove (bt_remove_ns) | 4.21 | 3.97 (0.94x) | 3.79 (0.90x) | 3.76 (0.89x) |
| Ordered walk (bt_iter_ns) | 0.44 | 0.09 (0.21x) | 0.12 (0.28x) | 0.12 (0.27x) |

Packed scan (ac_packed_ns): Goose 41.19 ms, 0.94x of Rust AC scan; Goose-pure 77.33 ms, 1.76x of Rust AC scan.

### interleave-goose-session1.json

31 rounds; languages: Rust, Blood, Goose, Goose-pure; load1 6.47 to 7.94.

| Metric | Rust ms | Blood | Goose | Goose-pure |
|---|---|---|---|---|
| AC build (ac_build_ns) | 0.41 | 0.47 (1.15x) | 8.63 (21.13x) | 8.72 (21.35x) |
| AC scan (ac_scan_ns) | 44.75 | 37.37 (0.84x) | 77.18 (1.72x) | 81.04 (1.81x) |
| aHash (ahash_ns) | 2.49 | 1.98 (0.79x) | 2.11 (0.85x) | 4.92 (1.98x) |
| FxHash (fxhash_ns) | 2.39 | 2.13 (0.89x) | 1.62 (0.68x) | 4.30 (1.80x) |
| Map insert (bt_insert_ns) | 22.59 | 17.62 (0.78x) | 17.13 (0.76x) | 17.24 (0.76x) |
| Map get (bt_get_ns) | 16.18 | 14.41 (0.89x) | 14.13 (0.87x) | 14.03 (0.87x) |
| Map remove (bt_remove_ns) | 8.51 | 8.08 (0.95x) | 7.66 (0.90x) | 7.61 (0.89x) |
| Ordered walk (bt_iter_ns) | 0.42 | 0.08 (0.20x) | 0.12 (0.28x) | 0.12 (0.28x) |

Packed scan (ac_packed_ns): Goose 42.24 ms, 0.94x of Rust AC scan; Goose-pure 81.04 ms, 1.81x of Rust AC scan.

### interleave-goose-session2.json

11 rounds; languages: Rust, Blood, Goose, Goose-pure; load1 3.87 to 4.04.

| Metric | Rust ms | Blood | Goose | Goose-pure |
|---|---|---|---|---|
| AC build (ac_build_ns) | 0.42 | 0.46 (1.09x) | 8.84 (20.95x) | 8.92 (21.13x) |
| AC scan (ac_scan_ns) | 45.83 | 38.40 (0.84x) | 81.61 (1.78x) | 84.35 (1.84x) |
| aHash (ahash_ns) | 2.68 | 2.03 (0.76x) | 2.18 (0.81x) | 5.02 (1.87x) |
| FxHash (fxhash_ns) | 2.56 | 2.20 (0.86x) | 1.64 (0.64x) | 4.41 (1.72x) |
| Map insert (bt_insert_ns) | 23.66 | 18.25 (0.77x) | 17.75 (0.75x) | 17.66 (0.75x) |
| Map get (bt_get_ns) | 16.63 | 14.82 (0.89x) | 14.55 (0.87x) | 14.43 (0.87x) |
| Map remove (bt_remove_ns) | 8.88 | 8.38 (0.94x) | 7.85 (0.88x) | 7.79 (0.88x) |
| Ordered walk (bt_iter_ns) | 0.46 | 0.09 (0.20x) | 0.13 (0.28x) | 0.13 (0.28x) |

Packed scan (ac_packed_ns): Goose 43.29 ms, 0.94x of Rust AC scan; Goose-pure 84.35 ms, 1.84x of Rust AC scan.

### interleave-linux-session1.json

11 rounds; languages: Rust, Goose, Goose-pure, V, Osprey, Cleverlang, Cleverlang-O2; load1 3.16 to 3.30; legacy row array format.

| Metric | Rust ms | Goose | Goose-pure | V | Osprey | Cleverlang | Cleverlang-O2 |
|---|---|---|---|---|---|---|---|
| AC build (ac_build_ns) | 0.41 | 8.92 (21.51x) | 8.54 (20.62x) | 1.64 (3.95x) | 1.50 (3.61x) | 0.61 (1.47x) | 0.67 (1.63x) |
| AC scan (ac_scan_ns) | 45.82 | 83.69 (1.83x) | 86.11 (1.88x) | 43.03 (0.94x) | 184.57 (4.03x) | 37.71 (0.82x) | 38.44 (0.84x) |
| aHash (ahash_ns) | 2.62 | 2.19 (0.83x) | 4.96 (1.89x) | 8.36 (3.19x) | 14.00 (5.35x) | 2.16 (0.82x) | 2.22 (0.85x) |
| FxHash (fxhash_ns) | 2.46 | 1.64 (0.66x) | 4.50 (1.82x) | 4.24 (1.72x) | 12.58 (5.11x) | 2.34 (0.95x) | 1.99 (0.81x) |
| Map insert (bt_insert_ns) | 22.68 | 16.90 (0.75x) | 16.65 (0.73x) | 42.37 (1.87x) | 38.65 (1.70x) | 20.99 (0.93x) | 22.78 (1.00x) |
| Map get (bt_get_ns) | 16.87 | 14.93 (0.89x) | 14.89 (0.88x) | 23.41 (1.39x) | 39.74 (2.36x) | 14.82 (0.88x) | 15.73 (0.93x) |
| Map remove (bt_remove_ns) | 8.67 | 7.63 (0.88x) | 7.52 (0.87x) | 14.62 (1.69x) | 17.86 (2.06x) | 8.50 (0.98x) | 9.01 (1.04x) |
| Ordered walk (bt_iter_ns) | 0.45 | 0.13 (0.28x) | 0.13 (0.28x) | 0.36 (0.79x) | 0.36 (0.80x) | 0.09 (0.19x) | 0.14 (0.32x) |

Packed scan (ac_packed_ns): Goose 42.90 ms, 0.94x of Rust AC scan; Goose-pure 86.11 ms, 1.88x of Rust AC scan.

### interleave-linux-session2.json

11 rounds; languages: Rust, Goose, Goose-pure, V, Osprey, Cleverlang, Cleverlang-O2; load1 3.67 to 4.00; legacy row array format.

| Metric | Rust ms | Goose | Goose-pure | V | Osprey | Cleverlang | Cleverlang-O2 |
|---|---|---|---|---|---|---|---|
| AC build (ac_build_ns) | 0.42 | 9.27 (22.09x) | 8.98 (21.40x) | 1.73 (4.13x) | 1.59 (3.79x) | 0.62 (1.48x) | 0.71 (1.68x) |
| AC scan (ac_scan_ns) | 46.61 | 84.82 (1.82x) | 88.51 (1.90x) | 43.47 (0.93x) | 200.67 (4.31x) | 37.85 (0.81x) | 38.63 (0.83x) |
| aHash (ahash_ns) | 2.74 | 2.15 (0.78x) | 5.05 (1.84x) | 8.43 (3.07x) | 14.35 (5.23x) | 2.25 (0.82x) | 2.25 (0.82x) |
| FxHash (fxhash_ns) | 2.56 | 1.73 (0.67x) | 4.56 (1.78x) | 4.21 (1.64x) | 12.82 (5.00x) | 2.39 (0.93x) | 2.03 (0.79x) |
| Map insert (bt_insert_ns) | 23.40 | 16.96 (0.72x) | 17.04 (0.73x) | 42.72 (1.83x) | 38.69 (1.65x) | 21.51 (0.92x) | 23.24 (0.99x) |
| Map get (bt_get_ns) | 17.13 | 15.05 (0.88x) | 15.00 (0.88x) | 23.69 (1.38x) | 40.64 (2.37x) | 14.99 (0.88x) | 15.94 (0.93x) |
| Map remove (bt_remove_ns) | 8.80 | 7.65 (0.87x) | 7.63 (0.87x) | 14.87 (1.69x) | 19.86 (2.26x) | 8.72 (0.99x) | 9.20 (1.05x) |
| Ordered walk (bt_iter_ns) | 0.46 | 0.13 (0.28x) | 0.13 (0.28x) | 0.36 (0.79x) | 0.49 (1.05x) | 0.10 (0.21x) | 0.15 (0.33x) |

Packed scan (ac_packed_ns): Goose 43.42 ms, 0.93x of Rust AC scan; Goose-pure 88.51 ms, 1.90x of Rust AC scan.

### interleave-macos-loaded.json

7 rounds; languages: Rust, Goose, Goose-pure, V, Osprey, Cleverlang, Strata, Strata-inlined; load1 32.01 to 44.85; legacy row array format.

| Metric | Rust ms | Goose | Goose-pure | V | Osprey | Cleverlang | Strata | Strata-inlined |
|---|---|---|---|---|---|---|---|---|
| AC build (ac_build_ns) | 0.39 | 5.69 (14.53x) | 4.65 (11.88x) | 1.52 (3.88x) | 1.59 (4.05x) | 0.43 (1.09x) | 3.66 (9.34x) | 4.14 (10.59x) |
| AC scan (ac_scan_ns) | 48.29 | 79.87 (1.65x) | 83.32 (1.73x) | 70.53 (1.46x) | 261.87 (5.42x) | 63.52 (1.32x) | 83.50 (1.73x) | 83.58 (1.73x) |
| aHash (ahash_ns) | 2.17 | 2.38 (1.10x) | 4.26 (1.96x) | 6.14 (2.82x) | 17.08 (7.86x) | 2.45 (1.13x) | 193.15 (88.84x) | 23.02 (10.59x) |
| FxHash (fxhash_ns) | 1.32 | 1.16 (0.88x) | 3.24 (2.46x) | 3.80 (2.88x) | 13.97 (10.60x) | 2.15 (1.63x) | 112.87 (85.63x) | 17.76 (13.47x) |
| Map insert (bt_insert_ns) | 23.23 | 19.41 (0.84x) | 19.68 (0.85x) | 46.76 (2.01x) | 42.83 (1.84x) | 26.77 (1.15x) | 171.38 (7.38x) | 181.61 (7.82x) |
| Map get (bt_get_ns) | 21.45 | 15.05 (0.70x) | 16.09 (0.75x) | 31.61 (1.47x) | 49.38 (2.30x) | 16.58 (0.77x) | 54.63 (2.55x) | 55.86 (2.60x) |
| Map remove (bt_remove_ns) | 11.18 | 9.03 (0.81x) | 8.63 (0.77x) | 21.13 (1.89x) | 28.44 (2.54x) | 12.29 (1.10x) | 38.47 (3.44x) | 41.34 (3.70x) |
| Ordered walk (bt_iter_ns) | 0.56 | 0.14 (0.25x) | 0.13 (0.23x) | 0.81 (1.43x) | 0.94 (1.66x) | 0.20 (0.35x) | 0.57 (1.01x) | 0.60 (1.07x) |

Packed scan (ac_packed_ns): Goose 63.01 ms, 1.30x of Rust AC scan; Goose-pure 83.32 ms, 1.73x of Rust AC scan.

### interleave-rattle-session1.json

31 rounds; languages: Rust, Blood, Goose, Goose-pure, Rattle, Rattle-unproved; load1 3.91 to 4.55.

| Metric | Rust ms | Blood | Goose | Goose-pure | Rattle | Rattle-unproved |
|---|---|---|---|---|---|---|
| AC build (ac_build_ns) | 0.42 | 0.47 (1.12x) | 8.54 (20.21x) | 8.53 (20.18x) | 0.57 (1.36x) | 0.56 (1.33x) |
| AC scan (ac_scan_ns) | 47.24 | 38.32 (0.81x) | 80.06 (1.69x) | 82.70 (1.75x) | 41.11 (0.87x) | 41.22 (0.87x) |
| aHash (ahash_ns) | 2.51 | 1.99 (0.79x) | 2.13 (0.85x) | 5.06 (2.02x) | 2.24 (0.89x) | 2.23 (0.89x) |
| FxHash (fxhash_ns) | 2.34 | 2.17 (0.92x) | 1.58 (0.67x) | 4.55 (1.94x) | 2.24 (0.95x) | 2.20 (0.94x) |
| Map insert (bt_insert_ns) | 22.76 | 17.97 (0.79x) | 16.76 (0.74x) | 16.74 (0.74x) | 16.13 (0.71x) | 16.07 (0.71x) |
| Map get (bt_get_ns) | 16.36 | 14.79 (0.90x) | 14.86 (0.91x) | 14.90 (0.91x) | 13.84 (0.85x) | 13.86 (0.85x) |
| Map remove (bt_remove_ns) | 8.69 | 8.24 (0.95x) | 7.52 (0.87x) | 7.52 (0.87x) | 7.55 (0.87x) | 7.54 (0.87x) |
| Ordered walk (bt_iter_ns) | 0.43 | 0.09 (0.21x) | 0.12 (0.29x) | 0.13 (0.29x) | 0.16 (0.37x) | 0.16 (0.38x) |

Packed scan (ac_packed_ns): Goose 43.20 ms, 0.91x of Rust AC scan; Goose-pure 82.70 ms, 1.75x of Rust AC scan.

### interleave-rattle-session2.json

11 rounds; languages: Rust, Blood, Goose, Goose-pure, Rattle, Rattle-unproved; load1 4.46 to 4.51.

| Metric | Rust ms | Blood | Goose | Goose-pure | Rattle | Rattle-unproved |
|---|---|---|---|---|---|---|
| AC build (ac_build_ns) | 0.42 | 0.49 (1.19x) | 8.56 (20.55x) | 8.65 (20.78x) | 0.57 (1.36x) | 0.58 (1.39x) |
| AC scan (ac_scan_ns) | 47.12 | 38.32 (0.81x) | 79.87 (1.69x) | 82.81 (1.76x) | 41.21 (0.87x) | 41.15 (0.87x) |
| aHash (ahash_ns) | 2.57 | 2.00 (0.78x) | 2.14 (0.84x) | 5.04 (1.97x) | 2.26 (0.88x) | 2.21 (0.86x) |
| FxHash (fxhash_ns) | 2.40 | 2.16 (0.90x) | 1.62 (0.68x) | 4.56 (1.90x) | 2.27 (0.95x) | 2.20 (0.92x) |
| Map insert (bt_insert_ns) | 23.05 | 18.00 (0.78x) | 16.80 (0.73x) | 16.62 (0.72x) | 16.06 (0.70x) | 16.10 (0.70x) |
| Map get (bt_get_ns) | 16.81 | 14.78 (0.88x) | 15.01 (0.89x) | 14.81 (0.88x) | 13.86 (0.82x) | 13.90 (0.83x) |
| Map remove (bt_remove_ns) | 8.79 | 8.22 (0.93x) | 7.61 (0.87x) | 7.50 (0.85x) | 7.56 (0.86x) | 7.60 (0.86x) |
| Ordered walk (bt_iter_ns) | 0.46 | 0.09 (0.19x) | 0.13 (0.29x) | 0.12 (0.27x) | 0.17 (0.37x) | 0.16 (0.36x) |

Packed scan (ac_packed_ns): Goose 43.05 ms, 0.91x of Rust AC scan; Goose-pure 82.81 ms, 1.76x of Rust AC scan.

### interleave-seeds-a.json

11 rounds; languages: Rust, Blood, Rattle, Rattle-unproved; load1 4.10 to 4.17.

| Metric | Rust ms | Blood | Rattle | Rattle-unproved |
|---|---|---|---|---|
| AC build (ac_build_ns) | 0.41 | 0.46 (1.12x) | 0.54 (1.32x) | 0.54 (1.32x) |
| AC scan (ac_scan_ns) | 46.80 | 37.93 (0.81x) | 40.98 (0.88x) | 41.02 (0.88x) |
| aHash (ahash_ns) | 2.75 | 2.01 (0.73x) | 2.26 (0.82x) | 2.27 (0.82x) |
| FxHash (fxhash_ns) | 2.60 | 2.22 (0.85x) | 2.26 (0.87x) | 2.23 (0.86x) |
| Map insert (bt_insert_ns) | 23.15 | 18.10 (0.78x) | 16.08 (0.69x) | 16.08 (0.69x) |
| Map get (bt_get_ns) | 16.59 | 14.76 (0.89x) | 13.81 (0.83x) | 13.86 (0.84x) |
| Map remove (bt_remove_ns) | 6.20 | 5.87 (0.95x) | 5.26 (0.85x) | 5.32 (0.86x) |
| Ordered walk (bt_iter_ns) | 0.47 | 0.10 (0.21x) | 0.18 (0.39x) | 0.17 (0.37x) |

### interleave-seeds-b.json

11 rounds; languages: Rust, Blood, Rattle, Rattle-unproved; load1 4.08 to 4.17.

| Metric | Rust ms | Blood | Rattle | Rattle-unproved |
|---|---|---|---|---|
| AC build (ac_build_ns) | 0.40 | 0.46 (1.16x) | 0.53 (1.33x) | 0.54 (1.35x) |
| AC scan (ac_scan_ns) | 46.42 | 37.70 (0.81x) | 40.46 (0.87x) | 40.53 (0.87x) |
| aHash (ahash_ns) | 2.68 | 2.01 (0.75x) | 2.25 (0.84x) | 2.23 (0.83x) |
| FxHash (fxhash_ns) | 2.52 | 2.18 (0.87x) | 2.24 (0.89x) | 2.25 (0.89x) |
| Map insert (bt_insert_ns) | 23.11 | 18.15 (0.79x) | 16.09 (0.70x) | 16.06 (0.69x) |
| Map get (bt_get_ns) | 16.65 | 14.70 (0.88x) | 13.79 (0.83x) | 13.74 (0.82x) |
| Map remove (bt_remove_ns) | 4.44 | 4.18 (0.94x) | 3.81 (0.86x) | 3.76 (0.85x) |
| Ordered walk (bt_iter_ns) | 0.48 | 0.10 (0.21x) | 0.18 (0.37x) | 0.17 (0.35x) |

## Caveats that belong with these numbers

- One host type, one pinned core, one compiler build per language; these are not cross-machine surveys.
- Ratios compare a tuned single-purpose port with Rust crate calls made the way an application would call them. Several rows, including Blood's match buffer reuse and its own B+ tree, differ from the Rust reference in implementation strategy.
- Goose C tier differs from Goose-pure only in Aho-Corasick scanning and hashing; the B+ tree binary is shared. The Goose B+ tree had a defect in every session before `interleave-goose-*`. [The Goose README](../ports/goose/README.md#the-b-tree-defect) has the cause.
- Osprey depends on a C bridge; Strata exists only on macOS arm64; Cleverlang's two rows differ only in the C compiler flags applied to the compiler's generated C.
- Dewdrop ran on x86-64 Linux only. We did not test its other targets. The port has no proof statement.
- Rattle ran on x86-64 Linux only. Its proofs cover memory safety, not the correctness of the results.
