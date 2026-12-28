# Provenance

This file says where the benchmark files came from, what we changed before we published them, and what we have not checked.

The first version of this repository was made on 28 December 2026 from a private working copy. Every file came from a list of allowed files. No history was copied.

## Origin

| Component | Origin | Changes before publication |
|---|---|---|
| Rust reference | Written for this project | Removed one unused dependency from `Cargo.toml`, and made `Cargo.lock` again. We did not change the timed program `src/bin/bench.rs` |
| Blood port | Written for this project | None in the code. We wrote the README for this repository |
| Cleverlang port | Written for this project | None in the code. We corrected the names in the first comment |
| V port | Written for this project | None in the code. `verify.v` expects test fixtures that are not published |
| Goose ports and libraries | Written for this project | None in the code. We left out the package tests and the test fixtures |
| Osprey port, C bridge and Lean proof | Written for this project | None in the code. `verify` expects test fixtures that are not published. We changed the paths in the proof README |
| Strata port | Written for this project | None in the code |
| Harness | Written for this repository | It replaces the two scripts that recorded the published sessions |
| Raw session files | Recorded by those two scripts in December 2026 | Renamed. The content is byte for byte the recorded content |

The ports follow the behaviour of these Rust crates: aho-corasick 1.1.3, ahash 0.8.12 and rustc-hash 2.1.3. [THIRD_PARTY.md](THIRD_PARTY.md) lists their licences.

Some comments name a file in `bench/v/`. That is the old path of `benchmarks/substrate/ports/v/`.

## Checked on 28 December 2026

We built these from the files in this repository, on macOS arm64, with the compiler versions in `ENVIRONMENT.md`:

- **Rust reference.** Its outputs matched the three seed sets in `METHOD.md`.
- **Goose, Osprey and Strata ports.** Their outputs matched Rust on the default seeds.
- **Strata, both hash variants.** Its outputs also matched Rust with the seeds of sets A and B and the default removal count. The port has no option for that count.
- **Lean proof of the Osprey port.** Lean 4.25.0 accepted `ArenaBounds.lean` and reported no axioms. We did not run the Osprey proof kernel again.

## Not checked

- We have not recorded a new timing session from a fresh clone of this repository. The published timings come from the sessions of December 2026.
- Every published raw file covers the default seeds only.
- We did not build the Blood, Cleverlang and V ports again on 28 December 2026.

## File hashes

SHA-256 of each source and raw file. The paths start at `benchmarks/substrate/`.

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
| `ports/goose/bench/bench_ac.goose` | `51c931512ea5793284d5f3bc434f3f577d92203af3abd47a01efb8f699181cb2` |
| `ports/goose/bench/bench_ac_pure.goose` | `ff6f8d02086bd33471a8b936063acec1b70110af70b1fde10794a3767eee4d02` |
| `ports/goose/bench/bench_btree.goose` | `b7a8f98c135814eaeaa63484037d131d2d9ed3909272a4c0c0ca46ba52f10e0d` |
| `ports/goose/bench/bench_hash.goose` | `37e3f96122e8ddcc5d5591b5fa553203cd7fe156e70a2f468884d5c88cb2ee10` |
| `ports/goose/bench/bench_hash_pure.goose` | `73272722d7e08588e7590bae68381b535d4e72dfcef2dd46db2e2c639550c9a8` |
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
| `ports/goose/libs/bbtree/bbtree.goose` | `eaf51a28cb224477089aabee07104310ea846e5f8eb20a640107ed7fce4a367a` |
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
