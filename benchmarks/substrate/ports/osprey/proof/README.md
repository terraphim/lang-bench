# B+ tree arena index proof

`arena_index_lt_capacity` models the address calculation in
`bench_btree.osp`. The arena reserves four header cells and 200 cells per node.
For a natural-number node ID below the allocated node capacity and a slot
below 200, the theorem places the resulting index below the arena length.
The proof assumes valid node IDs and slots. Its scope is natural-number
arithmetic. Machine-word overflow, the native storage bridge and the tree's
search and mutation invariants are outside the theorem. Oracle replay
exercises the compiled tree separately.

Lean 4.25.0 reported no axiom dependencies. The Osprey 0.31.1 proof kernel
accepted the exported theorem and rejected a control that replaced the proof
term with its proposition. The pinned exporter uses NDJSON format 3.1.0.

## Reproduce

Run from the repository root with Osprey 0.31.1, Elan and the matching Osprey
source checkout. The release tag resolves to
`71781d3a56c46e79e4c0da5b2f9fe41c61e081bd`.

```bash
arena_run="$(mktemp -d)"
arena_export="$arena_run/ArenaBounds.ndjson"
osprey_source=/path/to/osprey-source-v0.31.1

(
  cd benchmarks/substrate/ports/osprey/proof
  lake build ArenaBounds lean4export
  lake exe lean4export ArenaBounds -- arena_index_lt_capacity > "$arena_export"
)

osprey "$osprey_source/src/osprey/examples/proof/batch" \
  --compile --quiet --no-warnings -o "$arena_run/check-batch"

printf '%s\t%s\n' "$arena_export" arena_index_lt_capacity | "$arena_run/check-batch"
```

The expected kernel verdict is `PASS arena_index_lt_capacity | axioms: none`.
