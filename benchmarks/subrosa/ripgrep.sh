#!/bin/bash
# ripgrep.sh setup | round N TOOL... | rounds
# Times Cargo, mbx and Subrosa on ripgrep 16.0.0. Each round uses new worktrees and an empty store.
#   setup             clones ripgrep and fetches its crates
#   round 1 cargo sr  one round with the tools in this order
#   rounds            the five rounds of the article, numbered 11 to 15, in rotated order
# Each result line: STORE TOOL STEP WALL USER SYSTEM EXIT LOAD. Feed the lines to summarize.py.
. "$(dirname "${BASH_SOURCE[0]}")/common.sh"
TIMEFORMAT='%R %U %S'
EDIT=crates/matcher/src/lib.rs

timed() { # TOOL STEP TREE STORE
  local load out log=$WORK/logs/$4-$2
  load=$(cut -d' ' -f1 /proc/loadavg)
  out=$( { time tool "$1" "$WORK/trees/$3" "$WORK/state/$4" test --workspace --locked > "$log.out" 2> "$log.err"; echo "x$?" >&2; } 2>&1 | tr '\n' ' ')
  echo "$4 $1 $2 $out load=$load $(awk '/^test  /' "$log.err" | tr -s ' ')"
}

round() { # N TOOL...
  local n=$1 a t
  shift
  for a in "$@"; do
    for t in 1 2; do git -C "$WORK/base" worktree add -q --detach "$WORK/trees/r$n-$a$t" || exit 9; done
    timed "$a" cold "r$n-${a}1" "r$n-$a"
    timed "$a" repeat "r$n-${a}1" "r$n-$a"
    timed "$a" second "r$n-${a}2" "r$n-$a"
    printf "/// Trial marker.\npub fn trial_marker_%s() -> u32 {\n    %s\n}\n" "$n" "$n" >> "$WORK/trees/r$n-${a}1/$EDIT"
    timed "$a" edit "r$n-${a}1" "r$n-$a"
  done
}

quiet() { # waits up to eight minutes for a load below 12
  for _ in $(seq 48); do
    awk '{exit !($1 < 12)}' /proc/loadavg && return
    sleep 10
  done
  echo "# round started without a quiet host"
}

mkdir -p "$WORK/trees" "$WORK/logs" "$WORK/state"
case ${1:-} in
  setup)
    [ -d "$WORK/base" ] || git clone -q --depth 1 --branch 16.0.0 https://github.com/BurntSushi/ripgrep "$WORK/base"
    git -C "$WORK/base" log -1 --format='ripgrep %H %cs'
    "$TOOLCHAIN/cargo" fetch --locked --manifest-path "$WORK/base/Cargo.toml"
    ;;
  round) shift; round "$@" ;;
  rounds)
    quiet; round 11 cargo mbx sr
    quiet; round 12 mbx sr cargo
    quiet; round 13 sr cargo mbx
    quiet; round 14 cargo sr mbx
    quiet; round 15 mbx cargo sr
    ;;
  *) echo "usage: $0 setup | round N TOOL... | rounds" >&2; exit 2 ;;
esac
