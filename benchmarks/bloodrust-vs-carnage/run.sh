#!/usr/bin/env bash
# Reproducible interleaved benchmark: plain Cargo vs bloodrust dev loop vs carnage on ripgrep 16.0.0.
# Records hardware, toolchain versions, load average, wall/user/sys time, exit codes, and correctness probes.
set -uo pipefail

WORKDIR="${WORKDIR:-./bench-run}"
BASE="${BASE:-./ripgrep-base}"
BR="${BR:-cargo-bloodrust}"
CARNAGE="${CARNAGE:-carnage}"
ROUNDS="${ROUNDS:-5}"
JOBS="${JOBS:-4}"

# Every command runs in another directory with an empty environment, so make all paths absolute.
die() { echo "run.sh: $*" >&2; exit 1; }
BASE=$(cd "$BASE" 2>/dev/null && pwd) || die "BASE is not a directory; set it to a ripgrep checkout"
mkdir -p "$WORKDIR" && WORKDIR=$(cd "$WORKDIR" && pwd) || die "cannot create WORKDIR"
BR=$(command -v "$BR") || die "cargo-bloodrust not found; set BR"
BR=$(realpath -s "$BR")
CARNAGE=$(command -v "$CARNAGE") || die "carnage not found; set CARNAGE"
CARNAGE=$(realpath -s "$CARNAGE")

TC197=$(dirname "$(rustup which --toolchain 1.97.1 cargo)")
TCNIGHTLY=$(dirname "$(rustup which --toolchain nightly cargo)")
OUT="$WORKDIR/results"
LOGS="$WORKDIR/logs"
mkdir -p "$OUT" "$LOGS"

RAW="$OUT/raw-timings.tsv"
PROBES="$OUT/correctness-probes.txt"
META="$OUT/environment.txt"

# Record environment
{
  echo "timestamp_utc=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "kernel=$(uname -sr)"
  echo "cpu=$(lscpu | awk -F: '/Model name/ {gsub(/^ +/, "", $2); print $2; exit}')"
  echo "cores=$(nproc)"
  echo "mem_total=$(free -h | awk '/^Mem:/ {print $2}')"
  echo "load_start=$(cat /proc/loadavg)"
  echo "rustc_197=$("$TC197/rustc" --version)"
  echo "rustc_nightly=$("$TCNIGHTLY/rustc" --version)"
  echo "carnage=$("$CARNAGE" --version)"
  echo "bloodrust=$("$BR" --version)"
  echo "lld=$(ld.lld --version | head -1)"
  echo "ripgrep_commit=$(git -C "$BASE" rev-parse HEAD)"
  echo "jobs=$JOBS"
  echo "rounds=$ROUNDS"
} > "$META"

# Fetch dependencies once offline-ready
env -i HOME="$HOME" USER="${USER:-bench}" LANG=C.UTF-8 RUSTC_WRAPPER= PATH="$TC197:/usr/bin:/bin"   "$TC197/cargo" fetch --locked --manifest-path "$BASE/Cargo.toml" >/dev/null 2>&1

# Helper: run command with /usr/bin/time -p or python monotonic timer
run_timed() {
  local round="$1" suite="$2" tool="$3" step="$4" dir="$5" tc="$6"
  shift 6
  local log="$LOGS/r${round}-${suite}-${tool}-${step}.log"
  local load_before=$(cut -d' ' -f1 /proc/loadavg)
  local t0 t1 rc
  t0=$(date +%s%N)
  (
    cd "$dir"
    env -i HOME="$HOME" USER="${USER:-bench}" LANG=C.UTF-8       TMPDIR="$WORKDIR/tmp" RUSTC_WRAPPER= CARGO_BUILD_JOBS="$JOBS"       CARGO_TERM_COLOR=never PATH="$tc:/usr/bin:/bin"       "$@"
  ) > "$log" 2>&1
  rc=$?
  t1=$(date +%s%N)
  local load_after=$(cut -d' ' -f1 /proc/loadavg)
  local ms=$(( (t1 - t0) / 1000000 ))
  local extra=""
  if [ "$tool" = "carnage" ]; then
    extra=$(grep -oE 'skipped_rdeps=[0-9]+' "$log" | tail -1 || true)
  fi
  local passed=""
  if [ "$step" = "test_body" ]; then
    passed=$(grep -oE '[0-9]+ passed' "$log" | awk '{s+=$1} END {print s+0}')
  elif [ "$step" = "recheck_body" ]; then
    # recheck --json prints one JSON object, not the plain test summary of Cargo
    passed=$(grep -oE '"passed":[0-9]+' "$log" | tail -1 | cut -d: -f2)
    passed=${passed:-unreadable}
  fi
  if [ -n "$passed" ]; then
    extra="${extra:+$extra,}passed=$passed"
  fi
  printf "%s	%s	%s	%s	%s	%s	%s	%s	%s
"     "$round" "$suite" "$tool" "$step" "$ms" "$rc" "$load_before" "$load_after" "$extra" >> "$RAW"
  echo "[r$round] $suite $tool $step: ${ms}ms rc=$rc load=$load_before $extra"
}

mkdir -p "$WORKDIR/tmp"
printf "round	suite	tool	step	wall_ms	exit_code	load_before	load_after	notes
" > "$RAW"

# Set up 4 persistent worktrees (one per tool config) so warm builds stay warm within each round's fresh edit
setup_tree() {
  local name="$1"
  local dir="$WORKDIR/trees/$name"
  git -C "$BASE" worktree remove --force "$dir" >/dev/null 2>&1 || rm -rf "$dir"
  mkdir -p "$WORKDIR/trees"
  git -C "$BASE" worktree add -q --detach "$dir"
}

apply_body_edit() {
  local dir="$1" n="$2"
  git -C "$dir" checkout -- crates/regex/src/matcher.rs
  sed -i "s/RegexMatcherBuilder::new()\.build(pattern)/{ let _bench_body_${n} = ${n}usize; RegexMatcherBuilder::new().build(pattern) }/" "$dir/crates/regex/src/matcher.rs"
}

apply_pub_edit() {
  local dir="$1" n="$2"
  git -C "$dir" checkout -- crates/regex/src/matcher.rs
  printf "
/// Benchmark public interface edit marker.
pub fn bench_pub_marker_${n}() -> usize { ${n} }
" >> "$dir/crates/regex/src/matcher.rs"
}

revert_edit() {
  local dir="$1"
  git -C "$dir" checkout -- crates/regex/src/matcher.rs
}

# Prepare worktrees
setup_tree "cargo"
setup_tree "carnage"
setup_tree "br_lld"
setup_tree "br_clif"

# Configure bloodrust worktrees using the real cargo-bloodrust init
"$BR" init --dir "$WORKDIR/trees/br_lld" --force --write-profiles --minimal-debug >/dev/null 2>&1 || true
git -C "$WORKDIR/trees/br_lld" add -A && git -C "$WORKDIR/trees/br_lld" -c user.name=bench -c user.email=bench@local commit -q -m "bloodrust init lld"

"$BR" init --dir "$WORKDIR/trees/br_clif" --force --write-profiles --cranelift --minimal-debug >/dev/null 2>&1 || true
git -C "$WORKDIR/trees/br_clif" add -A && git -C "$WORKDIR/trees/br_clif" -c user.name=bench -c user.email=bench@local commit -q -m "bloodrust init clif"

echo "=== COLD BUILD (1 round each, fresh target dirs) ==="
run_timed 0 "build" "cargo"   "cold_build" "$WORKDIR/trees/cargo"   "$TC197"     "$TC197/cargo" build --workspace --locked
run_timed 0 "build" "br_lld"  "cold_build" "$WORKDIR/trees/br_lld"  "$TC197"     "$TC197/cargo" build --workspace --locked
run_timed 0 "build" "br_clif" "cold_build" "$WORKDIR/trees/br_clif" "$TCNIGHTLY" "$TCNIGHTLY/cargo" clif --workspace --locked

# Warm check & test caches before interleaved rounds
run_timed 0 "warmup" "cargo"   "warm_check" "$WORKDIR/trees/cargo"   "$TC197" "$TC197/cargo" check --workspace --locked
run_timed 0 "warmup" "carnage" "warm_check" "$WORKDIR/trees/carnage" "$TC197" "$CARNAGE" check
run_timed 0 "warmup" "br_lld"  "warm_check" "$WORKDIR/trees/br_lld"  "$TC197" "$TC197/cargo" check --workspace --locked
run_timed 0 "warmup" "cargo"   "warm_test"  "$WORKDIR/trees/cargo"   "$TC197" "$TC197/cargo" test --workspace --locked --no-run
run_timed 0 "warmup" "br_lld"  "warm_test"  "$WORKDIR/trees/br_lld"  "$TC197" "$TC197/cargo" test --workspace --locked --no-run

echo "=== INTERLEAVED ROUNDS (1..$ROUNDS) ==="
# Rotated tool orders per round
ORDERS=(
  "cargo carnage br_lld br_clif"
  "carnage br_lld br_clif cargo"
  "br_lld br_clif cargo carnage"
  "br_clif cargo carnage br_lld"
  "cargo br_clif carnage br_lld"
)

for r in $(seq 1 "$ROUNDS"); do
  idx=$(( (r - 1) % ${#ORDERS[@]} ))
  order="${ORDERS[$idx]}"
  echo "--- Round $r order: $order ---"
  for tool in $order; do
    case "$tool" in
      cargo)
        apply_body_edit "$WORKDIR/trees/cargo" "$r"
        run_timed "$r" "check" "cargo" "body_edit" "$WORKDIR/trees/cargo" "$TC197" "$TC197/cargo" check --workspace --locked
        run_timed "$r" "build" "cargo" "body_edit" "$WORKDIR/trees/cargo" "$TC197" "$TC197/cargo" build --workspace --locked
        run_timed "$r" "test"  "cargo" "test_body" "$WORKDIR/trees/cargo" "$TC197" "$TC197/cargo" test --workspace --locked
        apply_pub_edit "$WORKDIR/trees/cargo" "$r"
        run_timed "$r" "check" "cargo" "pub_edit"  "$WORKDIR/trees/cargo" "$TC197" "$TC197/cargo" check --workspace --locked
        run_timed "$r" "build" "cargo" "pub_edit"  "$WORKDIR/trees/cargo" "$TC197" "$TC197/cargo" build --workspace --locked
        revert_edit "$WORKDIR/trees/cargo"
        ;;
      carnage)
        apply_body_edit "$WORKDIR/trees/carnage" "$r"
        run_timed "$r" "check" "carnage" "body_edit" "$WORKDIR/trees/carnage" "$TC197" "$CARNAGE" check -v
        run_timed "$r" "test"  "carnage" "test_body" "$WORKDIR/trees/carnage" "$TC197" "$CARNAGE" test -p grep-regex
        apply_pub_edit "$WORKDIR/trees/carnage" "$r"
        run_timed "$r" "check" "carnage" "pub_edit"  "$WORKDIR/trees/carnage" "$TC197" "$CARNAGE" check -v
        revert_edit "$WORKDIR/trees/carnage"
        ;;
      br_lld)
        apply_body_edit "$WORKDIR/trees/br_lld" "$r"
        run_timed "$r" "check" "br_lld" "body_edit"    "$WORKDIR/trees/br_lld" "$TC197" "$TC197/cargo" check --workspace --locked
        run_timed "$r" "build" "br_lld" "body_edit"    "$WORKDIR/trees/br_lld" "$TC197" "$TC197/cargo" build --workspace --locked
        run_timed "$r" "test"  "br_lld" "test_body"    "$WORKDIR/trees/br_lld" "$TC197" "$TC197/cargo" test --workspace --locked
        run_timed "$r" "test"  "br_lld" "recheck_body" "$WORKDIR/trees/br_lld" "$TC197" "$BR" recheck --json
        apply_pub_edit "$WORKDIR/trees/br_lld" "$r"
        run_timed "$r" "check" "br_lld" "pub_edit"     "$WORKDIR/trees/br_lld" "$TC197" "$TC197/cargo" check --workspace --locked
        run_timed "$r" "build" "br_lld" "pub_edit"     "$WORKDIR/trees/br_lld" "$TC197" "$TC197/cargo" build --workspace --locked
        revert_edit "$WORKDIR/trees/br_lld"
        ;;
      br_clif)
        apply_body_edit "$WORKDIR/trees/br_clif" "$r"
        run_timed "$r" "build" "br_clif" "body_edit" "$WORKDIR/trees/br_clif" "$TCNIGHTLY" "$TCNIGHTLY/cargo" clif --workspace --locked
        apply_pub_edit "$WORKDIR/trees/br_clif" "$r"
        run_timed "$r" "build" "br_clif" "pub_edit"  "$WORKDIR/trees/br_clif" "$TCNIGHTLY" "$TCNIGHTLY/cargo" clif --workspace --locked
        revert_edit "$WORKDIR/trees/br_clif"
        ;;
    esac
  done
done

echo "=== CORRECTNESS PROBES ==="
{
  echo "--- 1. Binary parity: rg (cargo 1.97.1) vs rg (bloodrust-lld) vs rg (bloodrust-clif) ---"
  H_CARGO=$("$WORKDIR/trees/cargo/target/debug/rg" --no-heading --line-number "pub fn new" "$BASE/crates" | sort | sha256sum | awk '{print $1}')
  H_LLD=$("$WORKDIR/trees/br_lld/target/debug/rg" --no-heading --line-number "pub fn new" "$BASE/crates" | sort | sha256sum | awk '{print $1}')
  H_CLIF=$("$WORKDIR/trees/br_clif/target/debug/rg" --no-heading --line-number "pub fn new" "$BASE/crates" | sort | sha256sum | awk '{print $1}')
  echo "sha256_cargo=$H_CARGO"
  echo "sha256_br_lld=$H_LLD"
  echo "sha256_br_clif=$H_CLIF"
  if [ "$H_CARGO" = "$H_LLD" ] && [ "$H_CARGO" = "$H_CLIF" ]; then echo "parity=MATCH"; else echo "parity=MISMATCH"; fi

  echo "--- 2. Cranelift unwind / should_panic probe on grep-searcher ---"
  (
    cd "$WORKDIR/trees/br_clif"
    env -i HOME="$HOME" USER="${USER:-bench}" LANG=C.UTF-8 RUSTC_WRAPPER= CARGO_BUILD_JOBS="$JOBS"       PATH="$TCNIGHTLY:/usr/bin:/bin"       "$TCNIGHTLY/cargo" test -p grep-searcher --locked --lib lines::tests -Zcodegen-backend --config 'profile.dev.codegen-backend="cranelift"'
  ) > "$LOGS/probe-cranelift-panic.log" 2>&1
  echo "cranelift_should_panic_exit=$?"
  tail -15 "$LOGS/probe-cranelift-panic.log"

  echo "--- 3. Carnage catches intentional type error in body edit ---"
  sed -i "s/RegexMatcherBuilder::new()\.build(pattern)/{ let _bad: usize = "oops"; RegexMatcherBuilder::new().build(pattern) }/" "$WORKDIR/trees/carnage/crates/regex/src/matcher.rs"
  (
    cd "$WORKDIR/trees/carnage"
    env -i HOME="$HOME" USER="${USER:-bench}" LANG=C.UTF-8 RUSTC_WRAPPER= CARGO_BUILD_JOBS="$JOBS"       PATH="$TC197:/usr/bin:/bin"       "$CARNAGE" check -v
  ) > "$LOGS/probe-carnage-typeerr.log" 2>&1
  echo "carnage_typeerr_exit=$?"
  tail -8 "$LOGS/probe-carnage-typeerr.log"
  revert_edit "$WORKDIR/trees/carnage"

  echo "--- 4. Bloodrust score & audit on ripgrep ---"
  (cd "$WORKDIR/trees/br_lld" && "$BR" score --dir . --json 2>&1 || true) | head -40
} > "$PROBES"

cat "$PROBES"
echo "load_end=$(cat /proc/loadavg)" >> "$META"
echo "DONE. Raw timings: $RAW"

