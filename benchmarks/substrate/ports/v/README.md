# V port

Pure V port of the substrate benchmark, 1,308 lines across six files.

- `workload.v`: the three workloads, fixed default seeds, CSV output.
- `ac.v`: Aho-Corasick automaton and overlapping scan.
- `hash.v`: aHash 0.8.12 and rustc-hash 2.1.3 FxHasher.
- `btree.v`: B+ tree map with the same operations as the Rust reference.
- `main.v`: CLI dispatch for `bench` and `verify`.
- `verify.v`: fixture replay for the port's golden tests.

## Build and run

```sh
v -prod -o /path/to/bin/v benchmarks/substrate/ports/v
/path/to/bin/v bench
```

The harness runs the binary as `v bench`.

## Seeds and caveats

- Seeds are fixed at the reference defaults; there are no seed options or environment variables.
- `workload.v` performs one untimed Aho-Corasick scan before the timed scans.
- `v verify` replays the files in `benchmarks/substrate/testdata/`. Run it from `benchmarks/substrate`, after you write the random vectors with the commands in [the testdata README](../../testdata/README.md). We have not run it again since we published those files.
