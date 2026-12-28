# Blood port

Pure Blood port of the substrate benchmark: 957 lines across six `.blood` files, standard library only. No `extern`, no FFI, no linked C objects, no `std.Unsafe`.

## Files

- `main.blood`: entry point, environment parsing, CSV output.
- `ac.blood`: byte-class Aho-Corasick DFA with failure links and inherited outputs, overlapping matches in end-position order.
- `hash.blood`: aHash 0.8.12 (folded-multiply path) and rustc-hash 2.1.3 FxHasher.
- `btree.blood`: B+ tree with fanout 64, doubly linked leaves, insert with overwrite, get, remove with borrow and merge rebalance, ordered leaf walk.
- `lcg.blood`: the shared linear congruential generator.
- `package.blood`: package metadata (`name: "bench"`, entry `bench.main`).

## Build and run

```sh
blood check
blood lint
blood test
blood build --release
./bench
```

`blood build --release` writes the executable as `bench` in this directory. The published Linux timings used Blood 0.0.20 (build `#46d1449e`) with a release build. A clean build of this directory was checked with Blood 0.0.23 (build `#d1b78d0b`) on macOS arm64: `blood check` ok, `blood test` 6 of 6 passed, `blood build --release` produced the binary and the default sinks matched the Rust reference.

## Configuration

The program reads these optional decimal environment variables:

- `WORD_SEED_MUL`, default `2654435761`
- `AC_HAY_SEED`, default `7`
- `BT_SEED`, default `0x9e3779b97f4a7c15` as the decimal value `11400714819323198485`
- `RM_ITERS`, default `100000`

Malformed or overflowing values make the program fail, matching the reference parser's rejection of invalid decimal input.

## Sink values

Default seeds:

```text
ac_hits,841350
hash_sink,11301470468987156445:564254278625338495
bt_sink,44189:20760:1993056232726732516
```

Alternate seed set `WORD_SEED_MUL=123456789 AC_HAY_SEED=42 BT_SEED=123456789012345 RM_ITERS=37777` (checked against an independent Python oracle):

```text
ac_hits,842420
hash_sink,5616967110149092873:2152978060837557949
bt_sink,44270:8256:3830956242632602878
```

## Implementation notes and deviations from the Rust reference

- aHash reproduces the ahash 0.8.12 folded-multiply fallback path that the reference Rust build takes; on that build the crate does not take an AES path.
- FxHasher reproduces rustc-hash 2.1.3, including the final rotate left by 26 bits.
- The Aho-Corasick automaton is a real byte-class DFA with failure links and flattened per-state outputs, not a naive substring scan.
- Rust materialises overlapping matches with `collect::<Vec<_>>()`. This port records the same match triples in a reusable `Vec<AcHit>` and clears it before each scan. The first timed scan still grows the buffer; later scans reuse its allocation. No untimed warm-up scan is performed.
- Keys and patterns are stored in flat concatenated byte buffers with offset or length side tables. Their byte contents and generation order match the Rust reference and the other ports; the per-key allocation layout does not.
- The ordered map is a flat struct-of-arrays B+ tree with fanout 64 and linked leaves, not `std::collections::BTreeMap`.
