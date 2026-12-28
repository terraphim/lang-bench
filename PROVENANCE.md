# Provenance

This file says where the benchmark files came from, what we changed before we published them, and what we have not checked.

The first version of this repository was made on 28 December 2026 from a private working copy. Every file came from a list of allowed files. No history was copied.

## Origin

| Component | Origin | Changes before publication |
|---|---|---|
| Rust reference | Written for this project | Removed one unused dependency from `Cargo.toml`, and made `Cargo.lock` again. We did not change the timed program `src/bin/bench.rs` |
| Blood port | Written for this project | None in the code. We wrote the README for this repository |
| Cleverlang port | Written for this project | None in the code |
| V port | Written for this project | None in the code. `verify.v` expects test fixtures that are not published |
| Harness | Written for this repository | It replaces the two scripts that recorded the published sessions |
| Raw session files | Recorded by those two scripts in December 2026 | Renamed. The content is byte for byte the recorded content |

The ports follow the behaviour of these Rust crates: aho-corasick 1.1.3, ahash 0.8.12 and rustc-hash 2.1.3. [THIRD_PARTY.md](THIRD_PARTY.md) lists their licences.

## Not published

- **Goose ports** and the Goose libraries that they use.
- **Osprey port**, its C bridge and its Lean proof.
- **Strata port.**

We measured all three. Their results are in the raw files. We have not finished the check of the rights and licences for their source.

## Not checked

- We have not recorded a new timing session from a fresh clone of this repository. The published timings come from the sessions of December 2026.
- Every published raw file covers the default seeds only.
- On 28 December 2026 we built the Rust reference from this tree. Its outputs matched the three seed sets in `METHOD.md`. We did not build the ports again on that day.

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
| `ports/cleverlang/bench.clvr` | `665fe5d253211b3a61c9c10c09ed16cfa8e8aa138493b90ffd7451c62a8e890f` |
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
