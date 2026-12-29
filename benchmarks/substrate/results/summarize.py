#!/usr/bin/env python3
"""Summarise substrate benchmark session files as Markdown tables.

Reads the legacy session arrays in results/raw (flat string values) and the
object format written by harness/interleave.py. Ratios are median runtime of a
language divided by the median runtime of the Rust reference for the same
metric; a ratio below 1.0 means the port ran faster than the Rust reference
code, not that the language beat Rust.

Usage: python3 summarize.py [SESSION.json ...]
"""
from __future__ import annotations

import json
import statistics
import sys
from pathlib import Path

METRICS = (
    "ac_build_ns",
    "ac_scan_ns",
    "ahash_ns",
    "fxhash_ns",
    "bt_insert_ns",
    "bt_get_ns",
    "bt_remove_ns",
    "bt_iter_ns",
)
METRIC_LABELS = {
    "ac_build_ns": "AC build",
    "ac_scan_ns": "AC scan",
    "ahash_ns": "aHash",
    "fxhash_ns": "FxHash",
    "bt_insert_ns": "Map insert",
    "bt_get_ns": "Map get",
    "bt_remove_ns": "Map remove",
    "bt_iter_ns": "Ordered walk",
}
SINKS = ("ac_hits", "hash_sink", "bt_sink")


def normalize(path: Path) -> tuple[list[dict], dict]:
    data = json.loads(path.read_text(encoding="utf-8"))
    if isinstance(data, list):
        rows = []
        for raw in data:
            metrics = {}
            for metric in METRICS:
                if metric in raw:
                    metrics[metric] = int(raw[metric])
            if "ac_packed_ns" in raw:
                metrics["ac_packed_ns"] = int(raw["ac_packed_ns"])
            sinks = {
                sink: [int(part) for part in str(raw[sink]).split(":")]
                for sink in SINKS
                if sink in raw
            }
            rows.append(
                {
                    "round": int(raw["round"]),
                    "lang": str(raw["lang"]),
                    "load1": raw.get("load1"),
                    "load1_after": raw.get("load1_after", raw.get("load1")),
                    "metrics_ns": metrics,
                    "sinks": sinks,
                }
            )
        meta = {"legacy": True, "config": {}}
    elif isinstance(data, dict) and isinstance(data.get("rows"), list):
        rows = data["rows"]
        meta = {"legacy": False, "config": data.get("config", {})}
    else:
        raise SystemExit(f"{path}: unrecognised session format")
    return rows, meta


CANONICAL_LANGUAGES = (
    "Rust",
    "Blood",
    "Goose",
    "Goose-pure",
    "V",
    "Osprey",
    "Rattle",
    "Rattle-unproved",
    "Cleverlang",
    "Cleverlang-O2",
    "Strata",
    "Strata-inlined",
)


def language_order(rows: list[dict]) -> list[str]:
    seen: list[str] = []
    for row in rows:
        if row["lang"] not in seen:
            seen.append(row["lang"])
    ordered = [name for name in CANONICAL_LANGUAGES if name in seen]
    ordered.extend(name for name in seen if name not in ordered)
    return ordered


def median(rows: list[dict], language: str, metric: str) -> float | None:
    values = [
        row["metrics_ns"][metric]
        for row in rows
        if row["lang"] == language and metric in row.get("metrics_ns", {})
    ]
    if not values:
        return None
    return float(statistics.median(values))


def render(path: Path) -> str:
    rows, meta = normalize(path)
    languages = language_order(rows)
    rounds = len({row["round"] for row in rows})
    loads = [row["load1"] for row in rows if row.get("load1") is not None]
    lines = [f"### {path.name}", ""]
    detail = [f"{rounds} rounds", "languages: " + ", ".join(languages)]
    if loads:
        detail.append(f"load1 {min(loads):.2f} to {max(loads):.2f}")
    if meta["legacy"]:
        detail.append("legacy row array format")
    lines.append("; ".join(detail) + ".")
    lines.append("")
    header = "| Metric | Rust ms | " + " | ".join(
        name for name in languages if name != "Rust"
    ) + " |"
    rule = "|---|---|" + "---|" * (len(languages) - 1)
    lines.extend([header, rule])
    for metric in METRICS:
        rust_median = median(rows, "Rust", metric)
        cells = [f"{METRIC_LABELS[metric]} ({metric})"]
        cells.append("n/a" if rust_median is None else f"{rust_median / 1e6:.2f}")
        for name in languages:
            if name == "Rust":
                continue
            value = median(rows, name, metric)
            if value is None or rust_median in (None, 0):
                cells.append("n/a")
            else:
                cells.append(f"{value / 1e6:.2f} ({value / rust_median:.2f}x)")
        lines.append("| " + " | ".join(cells) + " |")
    if any("ac_packed_ns" in row.get("metrics_ns", {}) for row in rows):
        rust_scan = median(rows, "Rust", "ac_scan_ns")
        packed = []
        for name in languages:
            value = median(rows, name, "ac_packed_ns")
            if value is None:
                continue
            ratio = f", {value / rust_scan:.2f}x of Rust AC scan" if rust_scan else ""
            packed.append(f"{name} {value / 1e6:.2f} ms{ratio}")
        lines.append("")
        lines.append("Packed scan (ac_packed_ns): " + "; ".join(packed) + ".")
    return "\n".join(lines)


def main(argv: list[str]) -> int:
    if argv:
        paths = [Path(arg) for arg in argv]
    else:
        raw_dir = Path(__file__).resolve().parent / "raw"
        paths = sorted(raw_dir.glob("*.json"))
    for path in paths:
        print(render(path))
        print()
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
