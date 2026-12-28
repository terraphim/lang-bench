#!/bin/bash
# habits.sh   Runs the habits crate four times, then in a second folder. Prints which tests ran and which were reused.
# Needs jq.
. "$(dirname "${BASH_SOURCE[0]}")/common.sh"
RUN=$(mktemp -d "$WORK/habits.XXXXXX")
for d in one two; do mkdir -p "$RUN/$d"; cp -r "$HERE/habits/." "$RUN/$d/"; done
"$TOOLCHAIN/cargo" generate-lockfile --manifest-path "$RUN/one/Cargo.toml"
cp "$RUN/one/Cargo.lock" "$RUN/two/Cargo.lock"
sleep 3 # Subrosa does not reuse a result when an input changed a moment before the run
run() { # LABEL FOLDER ARGS...
  local label=$1 dir=$2
  shift 2
  tool sr "$RUN/$dir" "$RUN/state" --format json test --locked "$@" > "$RUN/$label.jsonl" 2> "$RUN/$label.err"
  echo "== $label exit=$?"
  jq -r 'select(.type=="case")|"\(if .reused then "reused" else "ran   " end) \(.outcome) \(.name)"' "$RUN/$label.jsonl" | sort -k3
}
run first one
run second one
run third one
run fourth one
run otherdir two
run otherdir-again two
run verify one --verify-reuse
