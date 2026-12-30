#!/usr/bin/env python3
"""Unit tests for results/summarize.py (no network, stdlib only).

Run with: python3 benchmarks/substrate/harness/tests/test_summarize.py
"""
from __future__ import annotations

import hashlib
import importlib.util
import json
import re
import tempfile
import unittest
from pathlib import Path

SUBSTRATE = Path(__file__).resolve().parents[2]
SUMMARIZE = SUBSTRATE / "results" / "summarize.py"
RAW_DIR = SUBSTRATE / "results" / "raw"
RESULTS_MD = SUBSTRATE / "results" / "RESULTS.md"


def load_summarize():
    spec = importlib.util.spec_from_file_location("substrate_summarize", SUMMARIZE)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


def make_schema_v1_session(rows: list[dict]) -> dict:
    return {
        "schema_version": 1,
        "config": {
            "rounds": len({row["round"] for row in rows}),
            "shuffle_seed": 1,
            "languages": sorted({row["lang"] for row in rows}),
            "seed_env": {},
            "commands": {},
        },
        "environment": {"platform": "linux", "machine": "x86_64", "python": "3.11.0"},
        "rows": rows,
    }


def make_row(round_idx: int, lang: str, scale: int, sinks: dict | None = None) -> dict:
    return {
        "round": round_idx,
        "lang": lang,
        "load1": 1.0,
        "load1_after": 1.1,
        "metrics_ns": {
            "ac_build_ns": 1_000_000 * scale,
            "ac_scan_ns": 2_000_000 * scale,
            "ahash_ns": 3_000_000 * scale,
            "fxhash_ns": 4_000_000 * scale,
            "bt_insert_ns": 5_000_000 * scale,
            "bt_get_ns": 6_000_000 * scale,
            "bt_remove_ns": 7_000_000 * scale,
            "bt_iter_ns": 8_000_000 * scale,
        },
        "sinks": sinks
        or {"ac_hits": [841350], "hash_sink": [10, 20], "bt_sink": [1, 2, 3]},
    }


class SummarizeTests(unittest.TestCase):
    def setUp(self) -> None:
        self.mod = load_summarize()
        self.temp = tempfile.TemporaryDirectory(prefix="summarize-test-")
        self.root = Path(self.temp.name)

    def tearDown(self) -> None:
        self.temp.cleanup()

    def test_all_published_raw_sessions_pass_sink_checks_and_match_results_md(self) -> None:
        results_text = RESULTS_MD.read_text(encoding="utf-8")
        raw_files = sorted(RAW_DIR.glob("*.json"))
        self.assertGreaterEqual(len(raw_files), 5)
        for path in raw_files:
            rendered = self.mod.render(path)
            self.assertIn(rendered, results_text, f"RESULTS.md out of sync with {path.name}")

    def test_every_recorded_hash_is_the_hash_of_its_file(self) -> None:
        repo = SUBSTRATE.parents[1]
        rows = re.findall(r"^\| `([^`]+)` \| `([0-9a-f]{64})` \|$", (repo / "PROVENANCE.md").read_text(encoding="utf-8"), re.M)
        listed = {}
        for name, recorded in rows:
            base = repo / "benchmarks" if name.split("/")[0] in ("subrosa", "antt-probe", "search-ports") else SUBSTRATE
            with self.subTest(name):
                self.assertNotIn(name, listed)
                self.assertEqual(hashlib.sha256((base / name).read_bytes()).hexdigest(), recorded)
            listed[name] = recorded
        sessions = re.findall(r"^\| `(raw/[^`]+)` \|.*\| `([0-9a-f]{64})` \|$", RESULTS_MD.read_text(encoding="utf-8"), re.M)
        self.assertEqual({name for name, _ in sessions}, {f"raw/{path.name}" for path in RAW_DIR.glob("*.json")})
        for name, recorded in sessions:
            self.assertEqual(listed[f"results/{name}"], recorded)

    def test_spread_includes_min_max_range(self) -> None:
        session = self.root / "s.json"
        rows = [
            make_row(0, "Rust", 2),
            make_row(1, "Rust", 4),
            make_row(0, "Blood", 1),
            make_row(1, "Blood", 3),
        ]
        session.write_text(json.dumps(make_schema_v1_session(rows)), encoding="utf-8")
        out = self.mod.render(session, spread=True)
        self.assertIn("3.00 [2.00-4.00]", out)
        self.assertIn("2.00 [1.00-3.00] (0.67x)", out)

    def test_rust_only_session_renders_clean_table(self) -> None:
        session = self.root / "rust_only.json"
        rows = [make_row(0, "Rust", 1)]
        session.write_text(json.dumps(make_schema_v1_session(rows)), encoding="utf-8")
        out = self.mod.render(session)
        self.assertIn("| Metric | Rust ms |", out)
        self.assertNotIn("|  |", out)

    def test_verify_sinks_rejects_mismatch(self) -> None:
        session = self.root / "bad.json"
        rows = [
            make_row(0, "Rust", 1),
            make_row(
                0,
                "Blood",
                1,
                sinks={"ac_hits": [999], "hash_sink": [10, 20], "bt_sink": [1, 2, 3]},
            ),
        ]
        session.write_text(json.dumps(make_schema_v1_session(rows)), encoding="utf-8")
        with self.assertRaises(SystemExit) as ctx:
            self.mod.render(session)
        self.assertIn("sink check failed", str(ctx.exception))
        # --no-check-sinks bypasses verification when explicitly requested.
        out = self.mod.render(session, check_sinks=False)
        self.assertIn("### bad.json", out)

    def render_changed(self, change) -> str:
        rows = [make_row(r, lang, 1) for r in range(2) for lang in ("Rust", "Blood")]
        session = make_schema_v1_session(rows)
        change(session)
        path = self.root / "changed.json"
        path.write_text(json.dumps(session), encoding="utf-8")
        return self.mod.render(path)

    def test_rejects_malformed_sinks(self) -> None:
        def every(sink, value):
            def change(session):
                for row in session["rows"]:
                    row["sinks"] = {**row["sinks"], sink: value}
            return change

        def one(sink, value):
            return lambda session: session["rows"][1].update(sinks={**session["rows"][1]["sinks"], sink: value})

        self.assertIn("### changed.json", self.render_changed(lambda session: None))
        for change in (
            every("bt_sink", []),
            every("hash_sink", ["10", "20"]),
            every("bt_sink", [1, 2, -3]),
            one("ac_hits", [841350] * 3),
            one("ac_hits", [841350] * 2),
        ):
            with self.assertRaises(SystemExit) as ctx:
                self.render_changed(change)
            self.assertIn("malformed", str(ctx.exception))

    def test_rejects_incomplete_or_invalid_runs(self) -> None:
        for change, message in (
            (lambda s: s["rows"].pop(), "Blood has 0 runs in round 1"),
            (lambda s: s["rows"].append(s["rows"][1]), "Blood has 2 runs in round 0"),
            (lambda s: s["config"].update(rounds=3), "expected 3 from 0"),
            (lambda s: s["config"].update(languages=["Rust", "V"]), "are not the declared"),
            (lambda s: s["rows"][1]["metrics_ns"].update(bt_remove_ns=-10), "bt_remove_ns of Blood round 0 is -10"),
            (lambda s: s["rows"][1]["metrics_ns"].pop("bt_get_ns"), "bt_get_ns of Blood round 0 is None"),
            (lambda s: s["rows"][1]["metrics_ns"].update(ac_packed_ns=5), "ac_packed_ns of Blood round 1 is None"),
        ):
            with self.assertRaises(SystemExit) as ctx:
                self.render_changed(change)
            self.assertIn(message, str(ctx.exception))


if __name__ == "__main__":
    unittest.main()
