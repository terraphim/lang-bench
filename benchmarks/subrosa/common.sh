# Shared by ripgrep.sh, probe.sh and habits.sh. Linux x86-64 only.
#
# Set before you start:
#   WORK       a folder for all work files, with a short path, on a disk with a few GB free
#   SR         the Subrosa binary, 0.3.0
#   MBX        the mbx binary, 2.6.1 (ripgrep.sh only)
#   TOOLCHAIN  optional: the bin folder of the Rust toolchain. Default: Rust 1.97.1 from rustup.
set -u
: "${WORK:?set WORK to a folder for the work files}" "${SR:?set SR to the Subrosa binary}"
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
TOOLCHAIN=${TOOLCHAIN:-$(dirname "$(rustup which --toolchain 1.97.1 cargo)")}
[ -x "$TOOLCHAIN/cargo" ] || { echo "no cargo in $TOOLCHAIN" >&2; exit 9; }
[ -x "$SR" ] || { echo "no Subrosa binary at $SR" >&2; exit 9; }
mkdir -p "$WORK"
WORK=$(cd "$WORK" && pwd)
# Subrosa opens a socket in this folder, and allows a path of at most 54 bytes.
ADMISSION=$WORK/adm
[ ${#ADMISSION} -le 54 ] || { echo "WORK is too long: Subrosa allows at most 54 bytes for $ADMISSION" >&2; exit 9; }

# tool TOOL DIR STATE ARGS...
# Runs one tool in DIR with a clean environment, four jobs and its own store below STATE.
tool() {
  local name=$1 dir=$2 state=$3
  shift 3
  mkdir -p "$state/tmp" "$state/cfg"
  local env=(HOME="$HOME" USER="${USER:-user}" LANG=C.UTF-8 TMPDIR="$state/tmp" XDG_CONFIG_HOME="$state/cfg"
    RUSTC_WRAPPER= CARGO_BUILD_JOBS=4 CARGO_TERM_COLOR=never PATH="$TOOLCHAIN:/usr/bin:/bin"
    ${PROBE_MODE:+PROBE_MODE="$PROBE_MODE"})
  cd "$dir" || exit 9
  case $name in
    sr) env -i "${env[@]}" SUBROSA_STORE="$state/store" SUBROSA_ADMISSION="$ADMISSION" "$SR" -j 4 "$@" ;;
    mbx) env -i "${env[@]}" MBX_CACHE_DIR="$state/store" MBX_STATS_REPORT="$state/report.json" "${MBX:?set MBX to the mbx binary}" "$@" ;;
    cargo) env -i "${env[@]}" "$TOOLCHAIN/cargo" "$@" ;;
    *) echo "unknown tool: $name" >&2; exit 2 ;;
  esac
}
