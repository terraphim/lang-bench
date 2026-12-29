#!/bin/bash
# open-workspace.sh DIR LABEL   Runs the tests of an open Cargo workspace three times with Subrosa, with no change between.
# Counts the test cases and the reused passes, then names each test that ran again in run 3. It measures no time.
# DIR is a fresh clone. Set TOOLCHAIN when the workspace needs another Rust than common.sh. Needs jq.
. "$(dirname "${BASH_SOURCE[0]}")/common.sh"
[ $# -eq 2 ] || { echo "usage: $0 DIR LABEL" >&2; exit 2; }
DIR=$(cd "$1" && pwd) || exit 2
RUN=$(mktemp -d "$WORK/$2.XXXXXX")
echo "$2: commit $(git -C "$DIR" rev-parse HEAD), $(git -C "$DIR" diff --name-only | wc -l) changed files, $("$TOOLCHAIN/rustc" --version)"
sleep 3 # Subrosa does not reuse a result when an input changed a moment before the run
for i in 1 2 3; do
  tool sr "$DIR" "$RUN/state" --format json test --workspace --locked > "$RUN/run$i.jsonl" 2> "$RUN/run$i.err"
  code=$?
  jq -es 'any(.[]; .type == "case")' "$RUN/run$i.jsonl" > "$RUN/check.txt" || { echo "run $i: exit $code and no test case. See $RUN/run$i.err" >&2; exit 1; }
  jq -rs --arg run "run $i" --arg code "$code" '[.[] | select(.type == "case")] as $c
    | "\($run): exit \($code), \($c | length) cases, \([$c[] | select(.reused)] | length) reused, \([$c[] | select(.outcome == "failed")] | length) failed"' "$RUN/run$i.jsonl"
done
echo "== not reused in run 3"
jq -r 'select(.type == "case" and (.reused | not)) | "\(.outcome) \(.package) \(.crate) \(.name)"' "$RUN/run3.jsonl" | sort
echo "Logs: $RUN" >&2
