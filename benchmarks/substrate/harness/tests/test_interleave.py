#!/usr/bin/env python3
"""Unit tests for the substrate benchmark harness (no network, stdlib only).

Run with: python3 benchmarks/substrate/harness/tests/test_interleave.py
"""
from __future__ import annotations

import hashlib
import importlib.util
import json
import os
import stat
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HARNESS = Path(__file__).resolve().parents[1] / "interleave.py"


def load_harness():
    spec = importlib.util.spec_from_file_location("interleave_harness", HARNESS)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


def write_script(directory: Path, name: str, body: str) -> None:
    path = directory / name
    path.write_text("#!/bin/sh\nset -e\n" + body, encoding="utf-8")
    path.chmod(path.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)


OK_BODY = """
v=${WORD_SEED_MUL:-2654435761}
cat <<EOF
ac_build_ns,1000
ac_scan_ns,2000
ac_hits,$v
ahash_ns,3000
fxhash_ns,4000
hash_sink,10:20
bt_insert_ns,5000
bt_get_ns,6000
bt_remove_ns,7000
bt_iter_ns,8000
bt_sink,1:2:3
EOF
"""

WRONG_SINK_BODY = OK_BODY.replace("ac_hits,$v", "ac_hits,999999")


def run_harness(
    args: list[str],
    env_extra: dict[str, str] | None = None,
    cwd: Path | None = None,
) -> subprocess.CompletedProcess:
    env = {
        key: value
        for key, value in os.environ.items()
        if key not in ("WORD_SEED_MUL", "AC_HAY_SEED", "BT_SEED", "RM_ITERS")
    }
    if env_extra:
        env.update(env_extra)
    return subprocess.run(
        [sys.executable, str(HARNESS), *args],
        capture_output=True,
        text=True,
        env=env,
        cwd=cwd,
        timeout=120,
    )


class HarnessTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory(prefix="harness-test-")
        self.root = Path(self.temp.name)
        self.bin_dir = self.root / "bin"
        self.bin_dir.mkdir()
        self.out = self.root / "session.json"

    def tearDown(self) -> None:
        self.temp.cleanup()

    def test_seed_env_forwarded_and_order_deterministic(self) -> None:
        write_script(self.bin_dir, "rust", OK_BODY)
        write_script(self.bin_dir, "blood", OK_BODY)
        result = run_harness(
            [
                "--bin-dir", str(self.bin_dir),
                "--languages", "Rust,Blood",
                "--rounds", "3",
                "--seed", "7",
                "--out", str(self.out),
            ],
            {"WORD_SEED_MUL": "841350"},
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        payload = json.loads(self.out.read_text(encoding="utf-8"))
        self.assertEqual(payload["schema_version"], 1)
        self.assertEqual(payload["config"]["seed_env"], {"WORD_SEED_MUL": "841350"})
        self.assertEqual(payload["config"]["languages"], ["Rust", "Blood"])
        self.assertEqual(payload["config"]["rounds"], 3)
        self.assertEqual(len(payload["rows"]), 6)
        for row in payload["rows"]:
            self.assertEqual(row["sinks"]["ac_hits"], [841350])
        harness = load_harness()
        expected_order = harness.round_orders(["Rust", "Blood"], 3, 7)
        actual_order = []
        for round_index in range(3):
            actual_order.append([
                row["lang"] for row in payload["rows"] if row["round"] == round_index
            ])
        self.assertEqual(actual_order, expected_order)

    def test_round_orders_are_deterministic_and_permutations(self) -> None:
        harness = load_harness()
        languages = ["Rust", "Blood", "Goose", "Goose-pure"]
        first = harness.round_orders(languages, 5, 42)
        second = harness.round_orders(languages, 5, 42)
        self.assertEqual(first, second)
        for order in first:
            self.assertEqual(sorted(order), sorted(languages))
        self.assertNotEqual(first, harness.round_orders(languages, 5, 43))

    def test_missing_binary_fails_without_allow_missing(self) -> None:
        result = run_harness([
            "--bin-dir", str(self.bin_dir),
            "--languages", "Rust,Blood",
            "--out", str(self.out),
        ])
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("missing benchmark binaries", result.stderr)
        self.assertFalse(self.out.exists())

    def test_allow_missing_requires_rust(self) -> None:
        empty = run_harness([
            "--bin-dir", str(self.bin_dir),
            "--languages", "Rust,Blood",
            "--allow-missing",
            "--out", str(self.out),
        ])
        self.assertNotEqual(empty.returncode, 0)
        self.assertIn("Rust", empty.stderr)

        write_script(self.bin_dir, "rust", OK_BODY)
        partial = run_harness([
            "--bin-dir", str(self.bin_dir),
            "--languages", "Rust,Blood",
            "--rounds", "1",
            "--seed", "3",
            "--allow-missing",
            "--out", str(self.out),
        ])
        self.assertEqual(partial.returncode, 0, partial.stderr)
        payload = json.loads(self.out.read_text(encoding="utf-8"))
        self.assertEqual(payload["config"]["languages"], ["Rust"])

    def test_sink_mismatch_fails_and_writes_nothing(self) -> None:
        write_script(self.bin_dir, "rust", OK_BODY)
        write_script(self.bin_dir, "blood", WRONG_SINK_BODY)
        result = run_harness([
            "--bin-dir", str(self.bin_dir),
            "--languages", "Rust,Blood",
            "--rounds", "2",
            "--seed", "11",
            "--out", str(self.out),
        ])
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("sink check failed", result.stderr)
        self.assertIn("ac_hits mismatch", result.stderr)
        self.assertFalse(self.out.exists())
        self.assertNotIn("median ms", result.stdout)

    def test_parse_output_goose_dense_and_packed_counts(self) -> None:
        harness = load_harness()
        metrics, sinks = harness.parse_output(
            "ac_build_ns,10\nac_scan_ns,20\nac_packed_ns,30\nac_hits,841350:841350\n",
            "Goose",
        )
        self.assertEqual(sinks["ac_hits"], [841350, 841350])
        self.assertEqual(metrics["ac_packed_ns"], 30)
        with self.assertRaises(harness.HarnessError):
            harness.parse_output("ac_hits,841350:841350\n", "Rust")
        with self.assertRaises(harness.HarnessError):
            harness.parse_output("ac_build_ns,-1\n", "Rust")

    def test_relative_bin_dir_is_resolved(self) -> None:
        write_script(self.bin_dir, "rust", OK_BODY)
        write_script(self.bin_dir, "blood", OK_BODY)
        result = run_harness(
            [
                "--bin-dir", "bin",
                "--languages", "Rust,Blood",
                "--rounds", "1",
                "--seed", "4",
                "--out", str(self.out),
            ],
            cwd=self.root,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        payload = json.loads(self.out.read_text(encoding="utf-8"))
        self.assertEqual(payload["config"]["languages"], ["Rust", "Blood"])

    def test_records_the_hash_of_every_program(self) -> None:
        write_script(self.bin_dir, "rust", OK_BODY)
        write_script(self.bin_dir, "blood", OK_BODY + "# another file\n")
        args = ["--bin-dir", str(self.bin_dir), "--languages", "Rust,Blood", "--rounds", "1", "--out", str(self.out)]
        self.assertEqual(run_harness(args).returncode, 0)
        programs = json.loads(self.out.read_text(encoding="utf-8"))["config"]["programs"]
        want = {name: hashlib.sha256((self.bin_dir / name).read_bytes()).hexdigest() for name in ("rust", "blood")}
        self.assertEqual(programs, {"Rust": {"rust": want["rust"]}, "Blood": {"blood": want["blood"]}})
        self.assertNotEqual(want["rust"], want["blood"])

    def test_a_program_that_changes_during_the_session_fails(self) -> None:
        blood = self.bin_dir / "blood"
        write_script(self.bin_dir, "rust", OK_BODY + f"echo '# changed' >> '{blood}'\n")
        write_script(self.bin_dir, "blood", OK_BODY)
        args = ["--bin-dir", str(self.bin_dir), "--languages", "Rust,Blood", "--rounds", "1", "--out", str(self.out)]
        result = run_harness(args)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("a program file changed", result.stderr)
        self.assertFalse(self.out.exists())

    def test_median_and_ratio(self) -> None:
        harness = load_harness()
        rows = []
        for index, (rust, blood) in enumerate([(100, 50), (200, 150), (300, 100)]):
            rows.append({
                "round": index, "lang": "Rust", "load1": 0.0, "load1_after": 0.0,
                "metrics_ns": {"ac_scan_ns": rust}, "sinks": {},
            })
            rows.append({
                "round": index, "lang": "Blood", "load1": 0.0, "load1_after": 0.0,
                "metrics_ns": {"ac_scan_ns": blood}, "sinks": {},
            })
        self.assertEqual(harness.median_metrics(rows, "Rust")["ac_scan_ns"], 200.0)
        self.assertEqual(harness.median_metrics(rows, "Blood")["ac_scan_ns"], 100.0)
        self.assertAlmostEqual(harness.ratio_vs_rust(rows, "Blood", "ac_scan_ns"), 0.5)
        self.assertIsNone(harness.ratio_vs_rust(rows, "Blood", "bt_iter_ns"))

    def test_sink_mismatch_fails_fast_after_first_round(self) -> None:
        counter = self.root / "rust_runs.txt"
        write_script(self.bin_dir, "rust", f"echo x >> {counter}\n" + OK_BODY)
        write_script(self.bin_dir, "blood", WRONG_SINK_BODY)
        result = run_harness([
            "--bin-dir", str(self.bin_dir),
            "--languages", "Rust,Blood",
            "--rounds", "5",
            "--seed", "11",
            "--out", str(self.out),
        ])
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("sink check failed", result.stderr)
        self.assertFalse(self.out.exists())
        self.assertEqual(len(counter.read_text(encoding="utf-8").splitlines()), 1)

    def test_strata_seed_flags_forwarded(self) -> None:
        args_log = self.root / "strata_args.txt"
        strata_body = f"""
printf '%s\\n' "$*" > {args_log}
v=2654435761
while [ $# -gt 0 ]; do
  if [ "$1" = "--word-mul" ]; then
    v="$2"
    shift 2
  else
    shift
  fi
done
cat <<EOF
ac_build_ns,1000
ac_scan_ns,2000
ac_hits,$v
ahash_ns,3000
fxhash_ns,4000
hash_sink,10:20
bt_insert_ns,5000
bt_get_ns,6000
bt_remove_ns,7000
bt_iter_ns,8000
bt_sink,1:2:3
EOF
"""
        write_script(self.bin_dir, "rust", OK_BODY)
        write_script(self.bin_dir, "strata", strata_body)
        result = run_harness(
            [
                "--bin-dir", str(self.bin_dir),
                "--languages", "Rust,Strata,Strata-inlined",
                "--rounds", "1",
                "--seed", "9",
                "--out", str(self.out),
            ],
            {"WORD_SEED_MUL": "12345", "AC_HAY_SEED": "99", "BT_SEED": "42"},
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        payload = json.loads(self.out.read_text(encoding="utf-8"))
        self.assertEqual(
            payload["config"]["commands"]["Strata"],
            [["strata", "--word-mul", "12345", "--hay-seed", "99", "--bt-seed", "42"]],
        )
        self.assertEqual(
            payload["config"]["commands"]["Strata-inlined"],
            [[
                "strata", "--hash-variant", "inlined",
                "--word-mul", "12345", "--hay-seed", "99", "--bt-seed", "42",
            ]],
        )

    def test_check_sinks_catches_rust_drift_and_goose_packed_mismatch(self) -> None:
        harness = load_harness()
        base_sinks = {"ac_hits": [10], "hash_sink": [1, 2], "bt_sink": [3, 4, 5]}
        drift_rows = [
            {"round": 0, "lang": "Rust", "sinks": base_sinks},
            {"round": 1, "lang": "Rust", "sinks": {**base_sinks, "ac_hits": [11]}},
        ]
        with self.assertRaises(harness.HarnessError):
            harness.check_sinks(drift_rows)

        goose_bad = [
            {"round": 0, "lang": "Rust", "sinks": base_sinks},
            {"round": 0, "lang": "Goose", "sinks": {**base_sinks, "ac_hits": [10, 11]}},
        ]
        with self.assertRaises(harness.HarnessError):
            harness.check_sinks(goose_bad)

        goose_ok = [
            {"round": 0, "lang": "Rust", "sinks": base_sinks},
            {"round": 0, "lang": "Goose", "sinks": {**base_sinks, "ac_hits": [10, 10]}},
        ]
        self.assertEqual(harness.check_sinks(goose_ok), base_sinks)

    def test_invalid_cli_and_env_rejected(self) -> None:
        write_script(self.bin_dir, "rust", OK_BODY)
        bad_seed = run_harness(
            ["--bin-dir", str(self.bin_dir), "--languages", "Rust", "--out", str(self.out)],
            {"WORD_SEED_MUL": "abc"},
        )
        self.assertNotEqual(bad_seed.returncode, 0)
        self.assertIn("decimal integer", bad_seed.stderr)

        bad_gate = run_harness([
            "--bin-dir", str(self.bin_dir),
            "--languages", "Rust",
            "--load-gate", "0",
            "--out", str(self.out),
        ])
        self.assertNotEqual(bad_gate.returncode, 0)
        self.assertIn("--load-gate must be positive", bad_gate.stderr)

        bad_cpu = run_harness([
            "--bin-dir", str(self.bin_dir),
            "--languages", "Rust",
            "--pin-cpu", "-1",
            "--out", str(self.out),
        ])
        self.assertNotEqual(bad_cpu.returncode, 0)
        self.assertIn("--pin-cpu must be non-negative", bad_cpu.stderr)


if __name__ == "__main__":
    unittest.main()
