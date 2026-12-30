# bloodrust, carnage and Cargo

This folder holds the script and the recorded results behind the post [bloodrust Against carnage and Cargo](https://lang-bench.dev/posts/bloodrust-vs-carnage/). It is a separate experiment. It has nothing to do with the substrate benchmark.

## What you need

- Linux x86-64, `git`, `bash` and LLD (`ld.lld`; we had Ubuntu LLD 18.1.3, which the script records but the builds did not use)
- Rust 1.97.1 from rustup
- A nightly toolchain with Cranelift. The script uses whatever `nightly` is on your machine. We had `rustc 1.100.0-nightly (67eda617e 2026-09-10)`.
- [bloodrust](https://github.com/bloodrustdev/bloodrust) 0.4.0, from commit `7dcbd7f`
- carnage 0.1.0. This repository does not hold it, and we give no public link.
- [ripgrep](https://github.com/BurntSushi/ripgrep) at commit `669cb4c755db20b26c3af3d923c042ae224c7496` (16.0.0)

```sh
rustup toolchain install 1.97.1
rustup toolchain install nightly
rustup component add rustc-codegen-cranelift-preview --toolchain nightly
```

## Run it

Run these from the root of this repository.

```sh
export WORK=$HOME/bloodrust-bench

git clone https://github.com/BurntSushi/ripgrep "$WORK/ripgrep-base"
git -C "$WORK/ripgrep-base" checkout 669cb4c755db20b26c3af3d923c042ae224c7496

git clone https://github.com/bloodrustdev/bloodrust "$WORK/bloodrust"
git -C "$WORK/bloodrust" checkout 7dcbd7fb7d57ebf2c5ad65c4e4e71e384f1a8e0c
cargo build --release -p cargo-bloodrust \
  --manifest-path "$WORK/bloodrust/Cargo.toml" --target-dir "$WORK/bloodrust-target"

WORKDIR="$WORK/run" \
BASE="$WORK/ripgrep-base" \
BR="$WORK/bloodrust-target/release/cargo-bloodrust" \
CARNAGE=/path/to/carnage \
ROUNDS=5 JOBS=4 \
  bash benchmarks/bloodrust-vs-carnage/run.sh
```

The script deletes and recreates its four worktrees under `$WORKDIR/trees`, so give it a folder of its own. It writes `raw-timings.tsv`, `environment.txt` and `correctness-probes.txt` to `$WORKDIR/results`, and one log for each step to `$WORKDIR/logs`.

Without these variables, the script uses `./bench-run`, `./ripgrep-base`, and the `cargo-bloodrust` and `carnage` that it finds on your `PATH`.

## How it measures

Every timed command starts from a clean environment:

```sh
env -i HOME="$HOME" USER="$USER" LANG=C.UTF-8 TMPDIR="$WORKDIR/tmp" \
  RUSTC_WRAPPER= CARGO_BUILD_JOBS=4 CARGO_TERM_COLOR=never \
  PATH="$TOOLCHAIN_BIN:/usr/bin:/bin" <command>
```

The recorded run also had `$HOME/.local/bin`, the folder of carnage, on this `PATH`.

`HOME` stays, so your `~/.cargo/config.toml` still applies. Ours set no compiler wrapper, linker or profile.

There are four worktrees, one for each configuration. Cold builds run once each, in this order: Cargo, bloodrust with LLD, bloodrust with Cranelift. Then come five rounds, and the order of the configurations changes between rounds. The time is wall time only.

| Configuration | Toolchain | Set up by | Steps in each round |
|---|---|---|---|
| `cargo` | 1.97.1 | nothing | check, build, test, then check and build after the second edit |
| `carnage` | 1.97.1 | nothing | `carnage check -v`, `carnage test -p grep-regex`, then check after the second edit |
| `br_lld` | 1.97.1 | `cargo-bloodrust init --force --write-profiles --minimal-debug` | as `cargo`, plus `cargo bloodrust recheck --json` |
| `br_clif` | nightly | the same, plus `--cranelift` | `cargo clif` (build) after each edit |

`init --force` replaces the `.cargo/config.toml` of ripgrep. The new file links with `-fuse-ld=lld`, sets `target-cpu=native`, sets `debug = 0` and sets `split-debuginfo = "unpacked"`. The run does not separate the effect of these settings.

The linker did not change. `readelf -p .comment target/debug/rg` shows `Linker: LLD 22.1.6`, the copy that comes with Rust 1.97.1, for the `cargo` and `br_lld` builds alike. The `br_clif` build shows `LLD 23.1.1`, the copy that comes with that nightly. The name `br_lld` is only a label.

The two edits, both in `crates/regex/src/matcher.rs`:

- `body_edit` adds a local variable inside one function body.
- `pub_edit` appends a new `pub fn`. The module is private, so the function does not reach the public API of the crate.

## Make the medians again

Round 0 (cold builds and warm-up) is shown as single values in the file. This prints the count, median, minimum and maximum of rounds 1 to 5, and leaves out any step with a non-zero exit code:

```sh
python3 -I - benchmarks/bloodrust-vs-carnage/results/raw-timings.tsv <<'EOF'
import collections, csv, statistics, sys
times = collections.defaultdict(list)
for row in csv.DictReader(open(sys.argv[1]), delimiter="\t"):
    if row["round"] != "0" and row["exit_code"] == "0":
        times[row["suite"], row["step"], row["tool"]].append(int(row["wall_ms"]))
for key, values in sorted(times.items()):
    print(*key, len(values), statistics.median(values), min(values), max(values))
EOF
```

## Check why `recheck` ran everything

This uses the TOML parser of bloodrust on each manifest of ripgrep:

```sh
cat > "$WORK/parse.rs" <<EOF
#[allow(dead_code)]
#[path = "$WORK/bloodrust/crates/cargo-bloodrust/src/toml.rs"]
mod toml;
fn main() {
    for p in std::env::args().skip(1) {
        match toml::parse(&std::fs::read_to_string(&p).unwrap()) {
            Ok(_) => println!("ok   {p}"),
            Err(e) => println!("ERR  {p}: {e:?}"),
        }
    }
}
EOF
rustc --edition 2024 "$WORK/parse.rs" -o "$WORK/parse"
(cd "$WORK/ripgrep-base" && "$WORK/parse" Cargo.toml crates/*/Cargo.toml fuzz/Cargo.toml)
```

## Read the results with these notes

- Round 2: `feature::f1414_no_require_git` failed for both `cargo` and `br_lld` (exit 101). Those two rows are in the raw file and not in the test medians.
- The script of the run could not read the JSON of `recheck`, and wrote `passed=0`. We corrected the five `recheck_body` rows of the raw file to 1,388 from the JSON in each log.
- The parity probe compares the sorted **output** of one `rg` search from the three builds. It does not compare the binaries.
- The type error probe was meant to assign a string to a `usize`. The shell removed the quotes, so it tested an unknown name (`E0425`) instead.
- `run.sh` was changed after the run: its default paths, its `PATH` and how it reads the `recheck` count. The timed commands are the same.

## Files

| Path | Content |
|---|---|
| `run.sh` | The benchmark and the four probes |
| `results/raw-timings.tsv` | Every timed step, with exit code and load average |
| `results/environment.txt` | Processor, kernel and tool versions |
| `results/correctness-probes.txt` | Output of the probes |
| `results/log-excerpts.txt` | The log lines behind the failed test, `recheck`, the check paths and the warnings |
