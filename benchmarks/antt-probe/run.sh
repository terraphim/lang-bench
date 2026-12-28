#!/bin/bash
# Usage: run.sh BIN_DIR ANTT_LIB
#   BIN_DIR   folder with the antt and antt-core programs
#   ANTT_LIB  the folder antt/lib of a Rattle checkout
# Runs every probe on a fresh copy of the projects, and compares each exit code
# and one line of output with the recorded result. Exits 1 if any of them differs.
set -u
if [ $# -ne 2 ]; then
  echo "usage: $0 BIN_DIR ANTT_LIB" >&2
  exit 2
fi
bin=$(cd "$1" && pwd) || exit 2
lib=$(cd "$2" && pwd) || exit 2
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d "${TMPDIR:-/tmp}/antt-probe.XXXXXX") || exit 2
cp -R "$here/projects/." "$work/"
# Escape the path for JSON first, then for the replacement of sed.
mount=$(printf '%s' "$lib" | sed 's/[\\"]/\\&/g' | sed 's/[\\&|]/\\&/g')
for file in "$work"/*/antt-project.json; do
  sed "s|@ANTT_LIB@|$mount|" "$file" > "$file.new" && mv "$file.new" "$file"
done
cd "$work" || exit 2
count=0
wrong=0

new_cache() { ANTT_CACHE_DIR=$(mktemp -d "$work/cache.XXXXXX"); export ANTT_CACHE_DIR; }

probe() { # NAME EXPECTED_EXIT EXPECTED_TEXT COMMAND...
  local name=$1 expected=$2 text=$3 out code verdict=ok
  shift 3
  out=$("$@" 2>&1)
  code=$?
  count=$((count + 1))
  if [ "$code" -ne "$expected" ] || [[ "$out" != *"$text"* ]]; then
    verdict=DIFFERENT
    wrong=$((wrong + 1))
    printf '%s\n' "$out" | tail -15
  fi
  printf '%-9s exit %s, expected %s  %s\n' "$verdict" "$code" "$expected" "$name"
}

"$bin/antt" --version 2>&1 | head -1

new_cache; probe 'true theorem' 0 '1 declaration(s) admitted' "$bin/antt" check p0/src
new_cache; probe 'true theorem, whole project' 0 '1 declaration(s) admitted' "$bin/antt" check p0
probe 'true theorem, proved kernel' 0 'axioms: none' "$bin/antt-core" --show p0.thm "$ANTT_CACHE_DIR"
probe 'true theorem, both kernels' 0 'axioms: none' "$bin/antt-core" --kernel both --show p0.thm "$ANTT_CACHE_DIR"

new_cache; probe 'hole' 1 '1 with holes' "$bin/antt" check p1/src
new_cache; probe 'hole, --allow-holes' 0 'admitted by their signatures: --allow-holes' "$bin/antt" check --allow-holes p1/src
new_cache; probe 'hole, whole project, --allow-holes' 0 'admitted by their signatures: --allow-holes' "$bin/antt" check --allow-holes p1
probe 'hole, proved kernel' 1 'p1.thm' "$bin/antt-core" --show p1.thm "$ANTT_CACHE_DIR"

new_cache; probe 'axiom, not listed' 1 'AxiomNotAccepted' "$bin/antt" check p3/src
new_cache; probe 'axiom, listed under a wrong name' 1 'AxiomNotAccepted' "$bin/antt" check p4-wrong-name/src
new_cache; probe 'axiom, listed' 0 'axiom: p4.bad' "$bin/antt" check p4/src
new_cache; probe 'axiom, listed, whole project' 0 'axiom: p4.bad' "$bin/antt" check p4
probe 'axiom, proved kernel, none allowed' 1 'p4.bad' "$bin/antt-core" --show p4.oops "$ANTT_CACHE_DIR"
probe 'axiom, proved kernel, allowed' 0 'p4.bad' "$bin/antt-core" --allow-axioms p4.bad --show p4.oops "$ANTT_CACHE_DIR"

new_cache; probe 'false theorem' 1 'TypeMismatch' "$bin/antt" check p5/src

new_cache; probe 'two modules, first check' 0 'admitted' "$bin/antt" check p6/src
sed 's/^k = zero/k = suc zero/; s/use zero/use suc, zero/' p6/src/A.antt > A.new && mv A.new p6/src/A.antt
probe 'lower module edited, same cache' 1 'TypeMismatch' "$bin/antt" check p6/src
probe 'lower module edited, no cache' 1 'TypeMismatch' "$bin/antt" check --no-cache p6/src

echo "$count probes, $wrong different from the recorded result"
echo "work folder: $work"
[ "$wrong" -eq 0 ]
