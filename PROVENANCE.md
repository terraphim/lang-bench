# Provenance

This file says where the benchmark files came from, what we changed before we published them, and what we have not checked.

The first version of this repository was made on 28 December 2026 from a private working copy. Every file came from a list of allowed files. No history was copied.

## Origin

| Component | Origin | Changes before publication |
|---|---|---|
| Rust reference | Written for this project | Removed one unused dependency from `Cargo.toml`, and made `Cargo.lock` again. We did not change the timed program `src/bin/bench.rs` |
| Blood port | Written for this project | None in the code. We wrote the README for this repository |
| Cleverlang port | Written for this project | None in the code. We corrected the names in the first comment |
| V port | Written for this project | None in the code |
| Goose ports and libraries | Written for this project | None in the first version, except that two package tests now exit with 1 after a failure. On 29 December 2026 we repaired the B+ tree, made the five programs read the seed variables, and added `test_btree_merge.goose` |
| Osprey port, C bridge and Lean proof | Written for this project | None in the code. We changed the paths in the proof README |
| Strata port | Written for this project | None in the code |
| Rattle port | Written for this project by a coding agent on 28 December 2026 | None in the code. The README replaces the notes of the agent |
| Dewdrop port | Written for this project by a coding agent on 31 December 2026 | None |
| Test vectors, `testdata/` | Written by `corpus/` with the real Rust crates | None. We did not keep the program that wrote `fuzz_btree_nodel.tsv` |
| Test vector program, `corpus/` | Written for this project. `ac_tests.rs` is a copy of the test tables of the aho-corasick crate | Removed the parts that do not belong to these ports |
| Subrosa scripts, `benchmarks/subrosa/` | Written for this project | Merged and cleaned. The folder README names the changes |
| Subrosa results | Recorded in December 2026 | In three `probe-*.jsonl` files we replaced our home folder with `<home>` |
| AnTT probes, `benchmarks/antt-probe/` | Written for this project | One script replaces two. In the logs we replaced the work folder with `<probe>` |
| Shared search rows, `benchmarks/search-ports/rows/` | Written for this project from the tests of `ignore` 0.4.26 and `fff-search` 0.11.0 | None in the rows. We changed paths in `FORMAT.md` |
| Search reference, `benchmarks/search-ports/reference/` | Written for this project | Moved to its own package. We added the option `--file` |
| Specifications, `benchmarks/search-ports/specifications/` | Written by coding agents in December 2026 from the source of the three programs. Copied from the terraphim-grep repository after our corrections | Removed links to our issue tracker, the notes on who checked each version, and one table row on a private check. `README.md` is new |
| Rows from the specification, `benchmarks/search-ports/spec-rows/` | Written for this project on 29 December 2026 | None |
| Search results | Recorded on 28 and 29 December 2026 | Written as tables from our private logs. The two `speed-*.json` files are as recorded |
| Harness | Written for this repository | It replaces the two scripts that recorded the first five sessions |
| Raw session files of Rattle and of the other seeds | Recorded by the harness on 28 December 2026 | Renamed. The content is as recorded |
| Raw session files of the repaired Goose tree | Recorded by the harness on 30 December 2026 | None |
| Raw session files of Dewdrop | Recorded by the harness on 31 December 2026 | None |
| The other raw session files | Recorded by those two scripts in December 2026 | Renamed. The content is byte for byte the recorded content |

The ports follow the behaviour of these Rust crates: aho-corasick 1.1.3, ahash 0.8.12 and rustc-hash 2.1.3. [THIRD_PARTY.md](THIRD_PARTY.md) lists their licences.

Some comments name a file in `bench/v/`. That is the old path of `benchmarks/substrate/ports/v/`.

## Checked on 28 December 2026

We built these from the files in this repository, on macOS arm64, with the compiler versions in `ENVIRONMENT.md`:

- **Rust reference.** Its outputs matched the three seed sets in `METHOD.md`.
- **Goose, Osprey and Strata ports.** Their outputs matched Rust on the default seeds.
- **Strata, both hash variants.** Its outputs also matched Rust with the seeds of sets A and B and the default removal count. The port has no option for that count.
- **Lean proof of the Osprey port.** Lean 4.25.0 accepted `ArenaBounds.lean` and reported no axioms. We did not run the Osprey proof kernel again.

Later that day we worked from a fresh clone of the public repository, on macOS arm64:

- **Goose, built from its public source at the pinned commit.** All five programs matched Rust on the default seeds. A session of three rounds with the harness finished without an error.
- **Goose B+ tree with other seeds.** It stops on three of the four seeds that we tried. On the fourth it prints a wrong result. See the Goose README.
- **Test vectors.** The program in `corpus/` wrote the three fixed files again, byte for byte. Every Goose package test passed.
- **Published tables.** Both `summarize.py` scripts give the numbers in the posts.

On Linux x86-64 we ran these from the files in this repository:

- **AnTT probes.** All 18 gave the recorded result.
- **Rattle port.** We built it again from its source. Both executables were equal, byte for byte, to the ones that we timed. All vector files passed.
- **Subrosa.** The probe, the habits test and one ripgrep round. The test counts and the one false pass are the same as in the post. One habit differs: the localhost socket test ran again in one run of the first record and was reused in ours.

## Checked on 29 December 2026

On Linux x86-64, with the Goose compiler at the pinned commit:

- **Repaired Goose B+ tree.** It matched Rust on all 128 inputs that we tried. The old tree crashed on 86 of them, gave a wrong result on 3 and matched on 39.
- **New package test.** It passes on the repaired tree and fails on the old one. All other Goose package tests pass too.
- **All five Goose programs.** They matched Rust on seed sets A and B in every round of the new sessions.
- **The commands for the old tree.** On a fresh clone the old tree stops on three of the four seeds and prints a wrong result on the fourth.

## Checked on 31 December 2026

On Linux x86-64, with Dewdrop 0.8.0 from its release archive:

- **Dewdrop port, outputs.** It matched Rust on the default seeds, on seed sets A and B, and on four more seed sets.
- **Dewdrop port, vectors.** All rows of the four published files passed, except 89 rows with text keys, which the port skips. All 37,349 rows of the random files passed too.
- **Dewdrop port, build.** A second build gave the same file, byte for byte.
- **Planted faults.** We planted five faults in copies of the port. The unit tests found four, and the vectors found the fifth.
- **Rust front end of Dewdrop.** The port README has the commands and the output.

## Not checked

- We have not recorded a Linux timing session from a fresh clone of this repository. The Rattle and Dewdrop sessions used the harness and the ports of this repository, on a private copy.
- We have not run the `verify` modes of the V and Osprey ports with the published test vectors.
- Only Blood, Dewdrop, Goose and Rattle have raw files with other seeds. The files of all other ports cover the default seeds only.
- We did not build the Blood, Cleverlang and V ports again on 28 December 2026.

## File hashes

SHA-256 of each source and raw file. Paths that begin with `subrosa/`, `antt-probe/` or `search-ports/` start at `benchmarks/`. All other paths start at `benchmarks/substrate/`.

| Path | SHA-256 |
|---|---|
| `reference/rust/Cargo.lock` | `3d9d623d5274740ded6dbe4feb45d7ef972681dd316c4e3bbca40fc28f76cd17` |
| `reference/rust/Cargo.toml` | `af4fd623fa33c585ea4df0ab7c71c3f0d684b289efb63eb3549e09c669910958` |
| `reference/rust/src/bin/bench.rs` | `7c35108e6f9bc9e4de1777884641129af1a9a4b5e04210a0e40f5995807c34a7` |
| `ports/blood/ac.blood` | `44ebb41b7d8e925cd3305fbc1dc98817866902e7dfd7b3907942a0235f98ba34` |
| `ports/blood/btree.blood` | `321c139e419fd4525c36ca13a576b7c0bb38575c04d94d821f20e5297c170c3e` |
| `ports/blood/hash.blood` | `fb74bc7a69fe5e83cea8cc17dc127e67cfb3662e0d5cd72920ea3e03b0d8f665` |
| `ports/blood/lcg.blood` | `fd034cf94f2e4c332414ff3603ace5e8b9049d04ff60aa321a1a677bdf6a8799` |
| `ports/blood/main.blood` | `44d844ed88ca2160efcb1ad398fcec67adf5c0f58c18311f9686b5975f9f81d7` |
| `ports/blood/package.blood` | `67af80ce9333f251494d5874adb1c32916e90acc46606f108674ceb783cdb03b` |
| `ports/cleverlang/bench.clvr` | `cb87de244326636b37858417b5622b3d3c1bc9b0a4a76caa34d39a86f78fefde` |
| `ports/goose/bench/bench_ac.goose` | `0133d39fb97dd0267a2ca97ff09b0e0f30fafb65c08e494d9f7fc74f0320a160` |
| `ports/goose/bench/bench_ac_pure.goose` | `c92623a52d398ca2962d9739aedf5e9aac39782ddbb1f34ee6d4a2e8136bf330` |
| `ports/goose/bench/bench_btree.goose` | `66090176579671d52014202042fc3250e9a4c56297b031cc95942b635ddafba9` |
| `ports/goose/bench/bench_hash.goose` | `bb5d220150cda4bc18b1e48969e37c343637dc2763bb38160c322a70c4458ec6` |
| `ports/goose/bench/bench_hash_pure.goose` | `577933f4e87367431af01216c3a3fcadb4b386942d300fb0637ae8f880e919a5` |
| `ports/goose/libs/ahashmap/ahash.goose` | `2ad3fa64aa4d599f3d6cec26994a4610ef733740b11d419c2c93df2ae3375d79` |
| `ports/goose/libs/ahashmap/ahashmap.build` | `3fb29f5e12e2dd70af192e9bf9b43e6a308f71f6cd938eefcdda2f3a84572b8e` |
| `ports/goose/libs/ahashmap/ahashmap.goose` | `2bd2143d7e7418121e62fcef74c0c75f5eb9f8237c6ae0f8dc05b47598bdfa9c` |
| `ports/goose/libs/ahashmap/ahashmap_c.c` | `5e0ac38c68b23bd39bf0a3df5991ad349072a1f42b2e44952836ad9fefc4344f` |
| `ports/goose/libs/ahashmap/ahnative.goose` | `eef7b866fe9c25c27933f9855d1098d2bd179b7d7028890e2027c7d6cab31265` |
| `ports/goose/libs/ahashmap/fxhash.goose` | `2e747831c57bc5f82e7c9ecbe0d45304aa4299b8bbe4462c8ae5365c97fe5969` |
| `ports/goose/libs/ahocorasick/acnative.goose` | `034990f9384285e5d7ef2e5818c8fef3211ec579d701aa5051a80d23c5fc7f0e` |
| `ports/goose/libs/ahocorasick/ahocorasick.build` | `70c84d296ede678e475252bc130449fc550b27c3c76dea20a365df3a21d3b03c` |
| `ports/goose/libs/ahocorasick/ahocorasick.goose` | `2a2560cd290a9b8331e09ee6eb68448d978bb5af79a4958127f7814b6f380427` |
| `ports/goose/libs/ahocorasick/ahocorasick_c.c` | `6957b66d63e95d7a2609dec93830d5627c576c0189d823bb2c8dc2ea2b4a58d0` |
| `ports/goose/libs/bbtree/bbtree.build` | `e09140867387d8e647ca6ce140a24f78e345d63065102b6926ba24ae00e75204` |
| `ports/goose/libs/bbtree/bbtree.goose` | `a747630b706a8ca70411e524beae1d2e23b2d0497b370911b6a75ee016179d0e` |
| `ports/goose/libs/bbtree/bbtree_c.c` | `76368343a8682f8befc87f3702602c6177563f7b2d240a2c81743c0641756e80` |
| `ports/goose/libs/bbtree/bmap64.goose` | `985d02d68317470c835defc0e5ba513e4d13e5d266b686a300389080dc0b0ed7` |
| `ports/goose/libs/bbtree/bn64.goose` | `b365876b6c17633e8da2491bfddcefc85067a73e4f7c5c1b77ab1f5a88316013` |
| `ports/osprey/bench_ac.osp` | `08c62f4e5040d780a3a6fc560dab7832b5c1b21519d4cc2caf55a92d9978d897` |
| `ports/osprey/bench_btree.osp` | `1a771bb7b61ac576f56187ee5ead50a19a33613e69cfaf054afa0aa1e102f9dc` |
| `ports/osprey/bench_hash.osp` | `ee63b7416506ffe499323d3f4aadb4f91b8264ade0988ba2c054123a3979a58d` |
| `ports/osprey/bridge.c` | `609081717e4fd526d728a433969f91098c35d638c8dbab0fe8d75f37a3c4de42` |
| `ports/osprey/proof/ArenaBounds.lean` | `8f529c390cb113a43db598b2943d0079a2147391a98360f3941aec968e8714f9` |
| `ports/osprey/proof/README.md` | `441ceb8b6ef52c8f4a56649ffe6b3ab3deea26e9fe7a8890b44ee0825a7abccd` |
| `ports/osprey/proof/lake-manifest.json` | `252d4d815eb926290df01ed4d66c9818ea92443fb9e9f27ccb04980d371c4540` |
| `ports/osprey/proof/lakefile.toml` | `c285460d1dda51a935d22a33bf482ffb63ffaf4a7e82e289046896712ee739bc` |
| `ports/osprey/proof/lean-toolchain` | `dbbf063fc415c8e718172605f23a8f86679a3c320eff6d3890cc009534452925` |
| `ports/strata/main.strata` | `21691d775a183f6ef15c8f63cdd8df0ddfc95a704f396ba3c999ccf440565e42` |
| `ports/strata/src/ac.st` | `08fc54a8c6fc771bbead5b7fbb5e4c70309276d7c5c82c678a9b849fd85f9511` |
| `ports/strata/src/btree.st` | `50c28e884c27e57cc8194638ff19b678beaf04ec15b966c4da7b4b9f9b3159b1` |
| `ports/strata/src/hash.st` | `a10c734ed5055ef2b6728016455c39cb3b135976ea054e704aaf22062996b129` |
| `ports/strata/src/hash_inlined.st` | `3d8cdcaae1bb5bc08ae050bbe317265f1b30cfabcd95b8bcc83521ea1a2502b7` |
| `ports/strata/src/workload.st` | `18e768aebebdf020a2777a0607548f2fe591a999845be66d15e4392ddfaf4a49` |
| `ports/strata/strata.toml` | `547f4f6ef1bafc25989052ec2e32c8ba4b6a45993369ee8e33f3185eef85de49` |
| `ports/v/ac.v` | `c95354af9775ea5adf87de69c33bf3774f665c28bd6d84204e72807f27354610` |
| `ports/v/btree.v` | `b87b75ba4f9250fe6cc5772bc0fd58e6daaa2e553afe22faefe0d09ab0240459` |
| `ports/v/hash.v` | `192752ea5435b78ca1882e9d8a1f3d38949954db3b6503258d727e62adb5968f` |
| `ports/v/main.v` | `41b96ce8a9d3c09443f9cb5bf55adb080e3fadbbc6745bdcf989a61fe1c59c24` |
| `ports/v/verify.v` | `f7787b63ae4d56ea952fd83580558e899e51002028100fcfc1ef1052f71e66f6` |
| `ports/v/workload.v` | `158b4321dff511d53b8cf57f38344dfea4579f3f7d3b760ce5a49998baf6e985` |
| `results/raw/interleave-blood-session1.json` | `6cc68fcd0880874d5ad3e611bfcefbce31e2eb62a2ac74e5edf7e3f24b6b0ee7` |
| `results/raw/interleave-blood-session2.json` | `714b199af359dce4138675798225aa4d1aaf949f142b0f542a9a49704a2e493e` |
| `results/raw/interleave-linux-session1.json` | `8a67733fe6d740a514d204bfb7d85441fdfe3c897bc7621d9ae62e3a7e9c9c33` |
| `results/raw/interleave-linux-session2.json` | `af27657a1c8bba613a241598d43697e734a85d046b62a07cff07e03b47a630b0` |
| `results/raw/interleave-macos-loaded.json` | `91e703776f612d5b509fc05e69f9f4552522308461fe9abd1c7f79d45c0862aa` |
| `results/raw/run-blood-session1.log` | `2c8de8cfde9a7d12c2a08a07762b1673e854b7d4561e0f994b24aa4217d1b59e` |
| `results/raw/run-blood-session2.log` | `9c02ef769dd466ecc8dea2748cc89fbd3b108106819840b94d4a5a550fbab3ed` |
| `results/raw/run-linux-session1.log` | `ecb3cbf63098102f17e0947804df4fc7de3244287f68ce7f886caed9a47c589c` |
| `results/raw/run-linux-session2.log` | `64e1e03caf5b04fdf6b2727dfa1c7a990e6d106ebdad93625bbbcdb6631b5687` |
| `antt-probe/projects/p0/antt-project.json` | `77258fcb2aa8840ede42ad110d890270f6827133d4ac996f623dee9d308eb15d` |
| `antt-probe/projects/p0/src/Lib.antt` | `ef0bfde6e8b2d273149cba31d45ca332a052603f710e7c1d881d1b34153fd09b` |
| `antt-probe/projects/p1/antt-project.json` | `8a92d14bcdbdba217685b7f7bd1429f5a59788a76ca77fc9bb3fa1fca699e8ca` |
| `antt-probe/projects/p1/src/Lib.antt` | `3986b7035d5026d8c4798dc45491a92ef4694a92f6a39ed3b32e05de4f96145c` |
| `antt-probe/projects/p3/antt-project.json` | `5a529ece305ea7900b2fa9b7dd946ef977b17df4409b7bf8bb023f482b7f4167` |
| `antt-probe/projects/p3/src/Lib.antt` | `9683c312fd5a7a2ffb653458509d87b2500b7158604bd9a131fbdf98664d2645` |
| `antt-probe/projects/p4-wrong-name/antt-project.json` | `b09bf84990ba3d82a2ed502347b897cc0d63c31781e943a31a9762073de0f70d` |
| `antt-probe/projects/p4-wrong-name/src/Lib.antt` | `9683c312fd5a7a2ffb653458509d87b2500b7158604bd9a131fbdf98664d2645` |
| `antt-probe/projects/p4/antt-project.json` | `fa80f4115c296b7f33d7c0ee255b46463b24f5d609baa03e30184ed0487dbf09` |
| `antt-probe/projects/p4/src/Lib.antt` | `9683c312fd5a7a2ffb653458509d87b2500b7158604bd9a131fbdf98664d2645` |
| `antt-probe/projects/p5/antt-project.json` | `9412facd79ce7b7606e13dd6face5425f15659200e287e76ac101ea93a028f0c` |
| `antt-probe/projects/p5/src/Lib.antt` | `7048b5592acf6c96b4eef61063e432fcf5acabaaaac40f2b0d6e951d8bf09812` |
| `antt-probe/projects/p6/antt-project.json` | `3b70ad32a4430edfc1c14912675c0cfecb17873e7ca5686d8184071d8a3a1d71` |
| `antt-probe/projects/p6/src/A.antt` | `439c9505bdfd2a043a63480decdba0a098266463b1be24b2cbf6d04a240d8337` |
| `antt-probe/projects/p6/src/B.antt` | `e0b9ed588c7626c7d8bccbd27fe79fd5c11b910b2796474108d0a76e7bff7ab7` |
| `antt-probe/projects/p6/src/Lib.antt` | `9f96f5522ad7c8b7ac62faa1f97d38ca8c75ff1db138769ee0cdd459ec3ec21c` |
| `antt-probe/results/2026-12-18-run1.log` | `02883c046d880b2cecc87e04301b27c48ab947f46530456c4b4af8c57dda9780` |
| `antt-probe/results/2026-12-18-run2.log` | `c2b5dea829f55bddefc38eedfa0066822c94fc3b5a3c074a83f927babecd71f9` |
| `antt-probe/run.sh` | `6366bff02cb5a3877a0dad6fdc16fc5e8ed064f7e9abf5a92251bbe93c8b659c` |
| `subrosa/common.sh` | `25d7c030de628d5e299ecf0c5cad7ed95d88e1e3851359529d900da8796168d4` |
| `subrosa/fixed-clock.sh` | `832bc96f1b443c0411f64251d7fd05d2cc8a1e4cb3161116435b414d2ca6402d` |
| `subrosa/habits.sh` | `89c4386b62e5f8b1ac172b1b102c9aacb729d7844a5507314d89b6b5ff722423` |
| `subrosa/habits/Cargo.toml` | `50c8f95d28e27609d5583585ac5eb4339ea59fe7a4fde8822d23852746beb167` |
| `subrosa/habits/src/lib.rs` | `3565088b32d4a2fc15d8125c4fa20ce405f0eac10055f5c0ee092257a7d2a485` |
| `subrosa/open-workspace.sh` | `fb112fbc24228fdc8478c4de908ff573fc085dbd3389fbac69b1ac53534f398d` |
| `subrosa/probe-rustix/Cargo.toml` | `bdc0c190e9edcb620dd83d178129eb7845356a10921eaa1810f1f0245379fe80` |
| `subrosa/probe-rustix/src/lib.rs` | `09d95412ab62f710aa1c7132ffbbac21e3ecc1ade3498811498ad169632fb1fd` |
| `subrosa/probe.sh` | `532f2dc8f4e6fe2f3348d4d370f90b3a850e22f457c242d473fa30512d570c86` |
| `subrosa/probe/Cargo.toml` | `85b273bc27cd7cbd06d6204b1143e1610d72c492652f26f6ac4a3b29679689be` |
| `subrosa/probe/src/lib.rs` | `3b1f40111af74c9be15b1886505611995cf4c08bbc7e562d63eb71f401c8cece` |
| `subrosa/results/2026-12-28-probe.txt` | `b7d7553d033431c96d0beea6afc767adf904977eed6bbac42857c575acf8ec93` |
| `subrosa/results/2026-12-28-ripgrep-round.txt` | `8d962986b4594b0e15ef14c528e5f7fd7e4f4c50b5024301046193fd73633698` |
| `subrosa/results/2026-12-29-terraphim-core-fixed-clock.txt` | `82720d0317dc8ae2e9271cd614f18f6ebf2370159ae49111e8e09140813c48d6` |
| `subrosa/results/2026-12-29-terraphim-core.txt` | `d2bcfceb4ca2302930804a3caff1335e174afe776bac641a91ef26b8dcadabc6` |
| `subrosa/results/cargo-control-plant-h.txt` | `36ea2e5e5cb3f3d386d8742a76f00366b9bf02ba656f3312c15a17ebcc5851e3` |
| `subrosa/results/habits-runs.txt` | `47c31cce804a402e1917609a919fb8d47455f26c41756cf5f11534a12eafc56b` |
| `subrosa/results/probe-plant-h.jsonl` | `7d9d16c248e4ee4fa2aead10cb914880bb5be281c2a1a43736441fe49d96b642` |
| `subrosa/results/probe-run3.jsonl` | `32c74154ce1750abb25f0e9b21dc9611cd4eb80a8792ebe5217c1d8a5ced35f7` |
| `subrosa/results/probe-verify-h.jsonl` | `e80a4bede4e024767b085b90ce23664e79f84f554721236aee1040ae26ab2e61` |
| `subrosa/results/ripgrep-pass-counts-11-15.txt` | `28568cb7b2829a9de296fdabbceab3105a7dcd9ab1d9c2fd0063d3b6874d79d2` |
| `subrosa/results/ripgrep-rounds-11-15.txt` | `c9991af1e889e9395c033ddc7763262e88ce54d2dab68ac83873581334eb6795` |
| `subrosa/ripgrep.sh` | `7a7b477f8cc22565d9ae16bcc079bb77aa9f23ce55343a75be62803bdd808d3a` |
| `subrosa/static-cat.c` | `1a25e9e1a00d98eb8b097215403f8123f0f247efe26d0f291fd3141fe15a4730` |
| `subrosa/summarize.py` | `12250793e16067f7464d114b102b60321e6a17b3feedaede97666cc48e5563a5` |
| `corpus/Cargo.lock` | `8a46f8a9fd3506301ba0720c622af57a3206ea88d145554c7fc7a8cca65184a0` |
| `corpus/Cargo.toml` | `9d24eb416cce0e4e167ad4cef3334e438c5618e53b7f2d3648f506c4ed7844fa` |
| `corpus/fuzzgen_btree.py` | `35476379d8572ee56057ca63dda48ebdbcd8c95b9a1c5d00d9a64da68acbf7c9` |
| `corpus/src/ac_tests.rs` | `6e7291d1c366f1ec1c66fe86740271ac5c70a3e2c7586ca29adf4b9042f9eabf` |
| `corpus/src/main.rs` | `799843643d901754f35baea75e75e1610bfd133af8d47417fe1ba18afb0bcaee` |
| `ports/goose/libs/ahashmap/test_hash.build` | `927f0c50bf32d30faeb149b9baffa24bb43113909d29cf94a254a5a6b83818cd` |
| `ports/goose/libs/ahashmap/test_hash.goose` | `fd1e0b41b2d6b8dd0488f2754eb91580e83f81636748aacebf16955a6e9f9442` |
| `ports/goose/libs/ahashmap/test_map.build` | `927f0c50bf32d30faeb149b9baffa24bb43113909d29cf94a254a5a6b83818cd` |
| `ports/goose/libs/ahashmap/test_map.goose` | `372ec4a7c04b46edd9838a8db79d8e505a526ad2c5bde91e480968d74db56902` |
| `ports/goose/libs/ahocorasick/test_ac.build` | `70c84d296ede678e475252bc130449fc550b27c3c76dea20a365df3a21d3b03c` |
| `ports/goose/libs/ahocorasick/test_ac.goose` | `98134e143882d136fb82cb3f34b8a03da280f4fc5b32103787d6fb295919ae0e` |
| `ports/goose/libs/bbtree/test_b64.build` | `ebda16fe24fe5b58615acf6c862ac5a63c480fe6d3ade11787c2ddb99fe57d70` |
| `ports/goose/libs/bbtree/test_b64.goose` | `72bec04b808bd0e7f7e23298a31d4d16d201a1730eeacee93ede7e85d114bb93` |
| `ports/goose/libs/bbtree/test_btree.goose` | `9c156a2cfab20e1195831cee3cd0ee2ddb48e6df48ea063d129a671d9574c314` |
| `testdata/ac_cases.tsv` | `24333fc86c93b19f900c0d9d71df6c40bad9416cc6ce96e8b3f53f75777b4a5e` |
| `testdata/btree_ops.tsv` | `6bf88fdbff23ceb25538a5c6518124276f58c0ab0ab97225a7d64d035d5776fb` |
| `testdata/fuzz_btree_nodel.tsv` | `14fb694f9f81c9d07845bd4485bfec92f9032322f716c2cf8f0bf9614fbed66a` |
| `testdata/hash_vectors.tsv` | `1e80b273bb8d1d9cfdd279e9972eaae5424538ba92788a4fab42bc548b6cdaea` |
| `testdata/regex_corpus.txt` | `35d6878341b51ffdb3869adeb8d8fb3f02df57286af57880bbcd9980a47e56e9` |
| `ports/rattle/BUILD.bazel` | `73188fd8d504dfb61486c622c442dd948874183cac43934a89f372a89fc99367` |
| `ports/rattle/MODULE.bazel` | `4555e9063a47da2cecd5528ab38865a8de887edf2169b848a806cdfaeb4cd31b` |
| `ports/rattle/MODULE.bazel.lock` | `d27c0baad0207070a6e24a86d7eca7ea514d02cc7938c37bd2981ca037b10665` |
| `ports/rattle/ac/BUILD.bazel` | `42616ca429d6749ebc8a06f8fdb36e4bbc130a87815df0974a7232ba34970b0c` |
| `ports/rattle/ac/src/lib.rs` | `de72234e04bd1f8d2ace4782a4c755c0eb4c0572f98a1e64bfe31c26f55e55ee` |
| `ports/rattle/btree/BUILD.bazel` | `54323b87caf87918ca3f975c24599ede4f3496f814c083aff857e452767aa626` |
| `ports/rattle/btree/src/lib.rs` | `0960bc3c4a47753385e06891e03c3cbce13e5d557b063c900731b56780a49fb1` |
| `ports/rattle/hash/BUILD.bazel` | `f0ec985324ddc5792a59279659af4e6c388b3cc1a56621ea1fd1b667511967ad` |
| `ports/rattle/hash/src/lib.rs` | `9cf8c9aec3afff508669594c2bfc21dba9429ae42dbd7e7fb5ce6a8a55a6710a` |
| `ports/rattle/lcg/BUILD.bazel` | `25ac77ddfe9b5179aadb1a5b0278ce437c81f8aaf66dc60e453e29841eb6a9d4` |
| `ports/rattle/lcg/src/lib.rs` | `e8d323fd491ba393d2214d8c9ecff4d48bb5cc667ce260dc20abbde76b882c81` |
| `ports/rattle/src/main.rs` | `61ece122616c8785617114800b79c5a381233e6cf8d24373675792ba696c9598` |
| `results/raw/interleave-rattle-session1.json` | `7eb11ce1306ce06e3770bd31005cb112b798e5521cefeaf7206e4cf309ae44f8` |
| `results/raw/interleave-rattle-session2.json` | `1d7ef83e2885161c9ea3097860efa5e0c958f0f8a0c4d613885b6c5c2ff64b3b` |
| `results/raw/interleave-seeds-a.json` | `edff21eda1646be3b83b305f4c9d308f4708cc7441fe2be675b1bc4eef5e13ae` |
| `results/raw/interleave-seeds-b.json` | `f9c69a1bead0d6a4ab59469b9b4412c7b6a32e97ae9a79305ded4fa2b633ee31` |
| `search-ports/new-inputs/compare_programs.py` | `8f09a84a0b259d9bb9d835d35320b45abb6c5dc1ac1f1da6d0f70aaf1ec56baf` |
| `search-ports/new-inputs/fff_score_twin.tsv` | `ed51530809426a712882690675130d342b5f45d2649e6ab6be9ac638ead50e5f` |
| `search-ports/new-inputs/score-pairs.tsv` | `bcf19d808b2c698781f0be541716c1ae2b584c34eb2d6064d7d560bd282ff17f` |
| `search-ports/reference/Cargo.lock` | `1e584b066d24b9c3513ce7772e4fb591e6f3e962ba54db3eebeb6f0736292a6d` |
| `search-ports/reference/Cargo.toml` | `34c8d58b01a1c17101a113290bcfd78c5229fbc015748a1435b6ef015ccbaf4e` |
| `search-ports/reference/src/main.rs` | `c1f8406cd4df40248d7a89c623e1282af0b941a1b96f408d163c6ee5919e90e5` |
| `search-ports/results/agent-work.tsv` | `215851a003a082afedbd61bc735c96a36f81d1eaa945c38b30e1e884a2641a7d` |
| `search-ports/results/new-inputs-goose.tsv` | `be3b7972075b837fc16f8d859a22539b0ec7d46fda53a102bf458b46eb143d07` |
| `search-ports/results/planted-faults.tsv` | `03b59806682dc56334b72521fbf591d2821e4173f15e9b8351379d606f0aadd1` |
| `search-ports/results/shared-rows.tsv` | `d5c31df5b9ebb0079f723b9c3a12a9158447b4c25eb97b7bc3a5a1779e3f0de5` |
| `search-ports/results/speed-one-core.json` | `e73711bdae1a1c3c94f9951df39c19ca2cd7febcd296654760cc677ebfef49d5` |
| `search-ports/results/speed-two-cores.json` | `de6151d0a2ce6b552c8a9b6782dda914966e29d6726dc7b5d6921330fe7a7d79` |
| `search-ports/rows/fff_grep_twin.tsv` | `69f6d79c90dc995302dbe7b325b233a6ee467e92aad267b6af7d39c2d4003dd9` |
| `search-ports/rows/fff_path_twin.tsv` | `f4624473c8bbeefe6bf0e0c5877eb1703388834177930b83e5c7a34b60cb31f4` |
| `search-ports/rows/fff_score_twin.tsv` | `49fc07154a595600c44ecd372e9a7e7c6ba7910daa66b5b50b1297573fd716fa` |
| `search-ports/rows/fixtures/matched_path_or_any_parents.gitignore` | `3895c935f76a57928cc12284dfff406693b7666c0ffce9b8676c6c1976debe2d` |
| `search-ports/rows/fixtures/skip_bom.gitignore` | `efe6f6479615a9f83b6c080e3fe9c55e4702e9d3c9ad2c49354c4b78fa79e64b` |
| `search-ports/rows/ignore_gitignore_twin.tsv` | `5b0a9482a553da96ac336e95dd814ccafa4f2fb0f70a40f5ffeec585a95ebc2a` |
| `search-ports/rows/ignore_override_twin.tsv` | `471d319b0d6bf54515f00ebcfe774b3e43e0dec02fbc589d601c0367d5ff5cfe` |
| `search-ports/rows/ignore_walk_twin.tsv` | `06963a28d192e37409bbdf53a35df2aa8abffdf88d91c9cad30aee01fea23c2b` |
| `search-ports/speed/make_small.py` | `f7662433b81f72f6207ca80719999264f01b5b1032ada19ba64369732ab086a2` |
| `search-ports/speed/speed.py` | `07f8ff695594dd5f6587c68944d4e99ed10e26f1d6d8c0df25b4f470f72e6e23` |
| `ports/rattle/compare_builds.py` | `bcbb7cc0e3e540d93966c9f3a3e4e918fec26a1a1c4a2c573309c4d321b9f9a5` |
| `search-ports/tests/test_scripts.py` | `95d8384e7800c7af74daab31382d154516a3b3a191d8422b78b5f9b538a8c58b` |
| `search-ports/spec-rows/fff_score_twin.tsv` | `457ed39ebc0609804ea39243813e86764183d12a3dc26940ba0d0904b8fc62c9` |
| `search-ports/spec-rows/make_rows.py` | `75e8152e6186fbdd3195fe9f4b48447b8b2ba46ed6d46a9766c7b127aae03731` |
| `search-ports/specifications/fff-search-0.11.0.md` | `206f93958e0bc0778c78e11a6a73802c00a06399ae57efcced77196bae9ec387` |
| `search-ports/specifications/ripgrep-16.0.0.md` | `bcbf558c15e6a62ed83276eaa672e268e0f3b5ef18b5a9261499c39a4af1a813` |
| `search-ports/specifications/terraphim-grep-3.1.3.md` | `6e91c14d4e81d3c3c886486c04845f4085d3160308f017c8cb47f5ba078e1e16` |
| `search-ports/specifications/terraphim-grep-current-main.md` | `b8ebf2010944aa7ff5543b52d2090207025277e05abd5d79cc9954444e785799` |
| `search-ports/results/spec-check.tsv` | `b05280ba4cbf0bd9cddc73b7126018c782e5e7ddc656cce5c00ad6766c6cac21` |
| `search-ports/results/spec-rows.tsv` | `4697dd3b8a40b3304a529839db1257192b5fb75b770cb11ac9cb9a7be4693d88` |
| `results/raw/interleave-goose-session1.json` | `7e43dd01e984cf6fa4190c7c05d4cf14d36f37fbd857ea2099ad357a8d69e337` |
| `results/raw/interleave-goose-session2.json` | `08e122a1e13894b6f60bc9b54e6ed90c8f020939edbd5b880da7333c8959e5a5` |
| `results/raw/interleave-goose-seeds-a.json` | `f09bd8f7f678c41747c424278bee72dddf280b5d8fd2ad4a9e1c9520116855bb` |
| `results/raw/interleave-goose-seeds-b.json` | `372cafbb351cefe7434e725cccfe1dbecc44e31ef13f33105ce3421aa14ab8c9` |
| `ports/goose/libs/bbtree/test_btree_merge.goose` | `3d2655dc5f192945a198325970e88f285dd8b56fa6fa18cb34542b794d713b19` |
| `ports/dewdrop/rust-front-end/check.rs` | `804d4d41c9c33f267f278e354c7fd8441860c60cb167957aa09b0e3c46761a0c` |
| `ports/dewdrop/rust-front-end/limits.rs` | `91af084e277772dc51eb03c8d1582abb947d3b4e64b9c64700cf722f2dff2168` |
| `ports/dewdrop/rust-front-end/newtype.rs` | `5dccdbc2e9c30baf975d1ee5cd59ae8773367a09fcb65503b1abe48b66839ea8` |
| `ports/dewdrop/src/ac.dew` | `62b2bdedb179425fb11164d4971d4bb0f25d514fb6532770f486aad0be21f135` |
| `ports/dewdrop/src/btree.dew` | `4a270d7ebd96c6b79b9ce2693ea3f653262dbc19e6ea5dc248340c9728859201` |
| `ports/dewdrop/src/hash.dew` | `4c4171e4ec446cea7c374434ef6049fb35c0fabc94f4b4a9fd9507c67c4a3297` |
| `ports/dewdrop/src/lcg.dew` | `6b1dd46db988cd108faced44f2a3db253aceb1492aeb068a9bbe171a69632ad2` |
| `ports/dewdrop/src/main.dew` | `6a9fedbc2a5f495496e4313927a4be0e4de02458da77725db4e0b767a91683d9` |
| `ports/dewdrop/src/verify.dew` | `05eef30e6a3e834d029e1b8d1ba7a9195873cd84cff5a4d8a1408da115375478` |
| `ports/dewdrop/tests/port_test.dew` | `01b1c6291804a468bfe8908127df04cde2b04672816c40b177613efcfb538ad4` |
| `results/raw/interleave-dewdrop-seeds-a.json` | `0e2fdf4a65c0c5e57e1063f20848e9501ae1f6a7697f1d835f8b3d4a867ceb77` |
| `results/raw/interleave-dewdrop-seeds-b.json` | `864df5fa75642c771d6c21ebbd24f989ed4e64d2198fcb3b04106e675704ef80` |
| `results/raw/interleave-dewdrop-session1.json` | `194221e7dde8ab6981c7d0b8ea1f285822b43438771db388cdc01a3504b80412` |
| `results/raw/interleave-dewdrop-session2.json` | `bbf5d0fdbfad8fa1a3248d43a7263dea3791ba7b9d75f10ed53c39c61a2f1023` |
