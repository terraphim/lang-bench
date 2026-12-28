#!/bin/bash
# probe.sh   Looks for false reuse. Each plant changes one input, so that exactly one test must fail.
# If Subrosa reports a pass under a plant, it reused a result that is no longer true.
# Cargo runs every test, so it is the control. A plant counts only if the test fails under Cargo.
# Exits with 1 if a plant gives no clear answer.
# Needs jq, git, and gcc with a static C library.
. "$(dirname "${BASH_SOURCE[0]}")/common.sh"
RUN=$(mktemp -d "$WORK/probe.XXXXXX")
caught=0 missed=0 unclear=0

prepare() { # CRATE
  crate=$1
  mkdir -p "$RUN/$crate"
  cp -r "$HERE/$crate/." "$RUN/$crate/"
  cd "$RUN/$crate" || exit 9
  mkdir -p inputs/dir
  for f in a b c h k; do echo good > "inputs/$f"; done
  touch inputs/dir/one
  gcc -static -O1 -o inputs/static-cat "$HERE/static-cat.c" || exit 3
  git init -q -b main
  printf 'target\n' > .gitignore
  sleep 3 # Subrosa does not reuse a result when an input changed a moment before the run
}

run() { # LABEL ARGS...
  local label=$1
  shift
  tool sr "$RUN/$crate" "$RUN/state-sr-$crate" --format json test "$@" > "$RUN/$crate-$label.jsonl" 2> "$RUN/$crate-$label.err"
  code=$?
}

cases() { # LABEL
  jq -r 'select(.type=="case")|"\(.name|sub("tests::";"")) \(.outcome)\(if .reused then " (reused)" else "" end)"' "$RUN/$crate-$1.jsonl" | sort
}

check() { # TEST   Runs both tools and compares the one test that must fail
  local sr cargo
  sleep 1
  run "plant-$1"
  sr=$(cases "plant-$1" | awk -v t="$1_" 'index($1, t) == 1 {sub(/^[^ ]+ /, ""); print}')
  cargo=$(tool cargo "$RUN/$crate" "$RUN/state-cargo-$crate" test 2> /dev/null | awk -v t="tests::$1_" '$1 == "test" && index($2, t) == 1 {print $4}')
  case "$cargo $sr" in
    "FAILED passed (reused)") missed=$((missed + 1)) ;;
    "FAILED failed") caught=$((caught + 1)) ;;
    *) unclear=$((unclear + 1)) ;;
  esac
  echo "plant $1: Subrosa ${sr:-no result}, exit $code. Cargo ${cargo:-no result}."
}

change() { # TEST FILE   The file holds another word
  echo bad > "$2"
  check "$1"
  echo good > "$2"
  sleep 1
}

create() { # TEST FILE   The file did not exist before
  touch "$2"
  check "$1"
  rm "$2"
  sleep 1
}

prepare probe
for i in 1 2 3; do run "run$i"; done
echo "== before the plants, exit $code"
cases run3
change a inputs/a
change b inputs/b
change c inputs/c
create e inputs/dir/two
create f inputs/absent
change h inputs/h
echo bad > inputs/h
sleep 1
run verify-h --verify-reuse
echo "plant h with --verify-reuse: exit $code"
echo good > inputs/h

prepare probe-rustix
for i in 1 2; do run "run$i"; done
echo "== rustix and environment, before the plants, exit $code"
cases run2
change k inputs/k
create l inputs/absent
export PROBE_MODE=bad
check d
unset PROBE_MODE

echo "== $caught caught, $missed missed, $unclear unclear. Logs: $RUN"
[ "$unclear" = 0 ]
