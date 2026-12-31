#!/usr/bin/env python3
"""Summarise substrate benchmark session files as Markdown tables.

Reads the legacy session arrays in results/raw (flat string values) and the
object format written by harness/interleave.py. Ratios are median runtime of a
language divided by the median runtime of the Rust reference for the same
metric; a ratio below 1.0 means the port ran faster than the Rust reference
code, not that the language beat Rust.

Usage: python3 summarize.py [--spread] [--no-check-sinks] [SESSION.json ...]
"""
from __future__ import annotations

import argparse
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
# The same rules as in harness/interleave.py. Goose reports two scan counts.
SINK_PARTS = {"ac_hits": 1, "hash_sink": 2, "bt_sink": 3}
TWO_PART_AC_HITS = ("Goose", "Goose-pure")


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
    "Dewdrop",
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


def metric_values(rows: list[dict], language: str, metric: str) -> list[int]:
    return [
        row["metrics_ns"][metric]
        for row in rows
        if row["lang"] == language and metric in row.get("metrics_ns", {})
    ]


def median(rows: list[dict], language: str, metric: str) -> float | None:
    values = metric_values(rows, language, metric)
    if not values:
        return None
    return float(statistics.median(values))


def is_count(value: object, minimum: int) -> bool:
    return type(value) is int and value >= minimum


def verify_runs(rows: list[dict], config: dict, label: str) -> None:
    """Every round must hold every language once, with a positive time for every metric.

    A metric that only some languages have must be in every round of those languages.
    """
    problems: list[str] = []
    languages = {row["lang"] for row in rows}
    rounds = {row["round"] for row in rows}
    if "languages" in config and languages != set(config["languages"]):
        problems.append(f"languages {sorted(languages)} are not the declared {sorted(config['languages'])}")
    expected_rounds = config.get("rounds", len(rounds))
    if not rows or rounds != set(range(expected_rounds)):
        problems.append(f"found rounds {sorted(rounds)}, expected {expected_rounds} from 0")
    seen = [(row["round"], row["lang"]) for row in rows]
    for run in sorted((r, l) for r in rounds for l in languages):
        if seen.count(run) != 1:
            problems.append(f"{run[1]} has {seen.count(run)} runs in round {run[0]}")
    extra: dict[str, set[str]] = {language: set() for language in languages}
    for row in rows:
        extra[row["lang"]].update(name for name in row.get("metrics_ns", {}) if name not in METRICS)
    for row in rows:
        metrics = row.get("metrics_ns", {})
        for metric in (*METRICS, *sorted(extra[row["lang"]])):
            if not is_count(metrics.get(metric), 1):
                problems.append(f"{metric} of {row['lang']} round {row['round']} is {metrics.get(metric)!r}")
    if problems:
        raise SystemExit(f"{label}: run check failed:\n" + "\n".join(problems))


def verify_sinks(rows: list[dict], label: str) -> None:
    """Verify every row's sinks match the Rust reference (matching harness rules)."""
    malformed = []
    for row in rows:
        for sink, parts in row.get("sinks", {}).items():
            sizes = (1, 2) if sink == "ac_hits" and row["lang"] in TWO_PART_AC_HITS else (SINK_PARTS.get(sink),)
            if not isinstance(parts, list) or len(parts) not in sizes or not all(is_count(p, 0) for p in parts):
                malformed.append(f"{sink} malformed: {row['lang']} round {row['round']} got {parts!r}")
    if malformed:
        raise SystemExit(f"{label}: sink check failed:\n" + "\n".join(malformed))
    rust_rows = [row for row in rows if row["lang"] == "Rust"]
    if not rust_rows:
        raise SystemExit(f"{label}: sink check failed: no Rust reference row")
    reference = rust_rows[0].get("sinks", {})
    mismatches: list[str] = []
    for sink in SINKS:
        if sink not in reference:
            mismatches.append(f"Rust reference missing sink {sink}")
    if mismatches:
        raise SystemExit(f"{label}: sink check failed:\n" + "\n".join(mismatches))
    for row in rust_rows[1:]:
        if row.get("sinks") != reference:
            mismatches.append(
                f"Rust reference changed at round {row['round']}: {row.get('sinks')} != {reference}"
            )
    for row in rows:
        if row["lang"] == "Rust":
            continue
        row_sinks = row.get("sinks", {})
        for sink in SINKS:
            if sink not in row_sinks:
                mismatches.append(
                    f"{sink} missing: {row['lang']} round {row['round']}"
                )
                continue
            want = reference[sink]
            got = row_sinks[sink]
            if sink == "ac_hits":
                ok = bool(got) and got[0] == want[0] and all(part == got[0] for part in got)
            else:
                ok = got == want
            if not ok:
                mismatches.append(
                    f"{sink} mismatch: {row['lang']} round {row['round']} got {got} want {want}"
                )
    if mismatches:
        raise SystemExit(f"{label}: sink check failed:\n" + "\n".join(mismatches))


def format_cell(values: list[int], rust_median: float | None, spread: bool, is_rust: bool) -> str:
    if not values:
        return "n/a"
    med = float(statistics.median(values))
    if is_rust:
        if spread:
            return f"{med / 1e6:.2f} [{min(values) / 1e6:.2f}-{max(values) / 1e6:.2f}]"
        return f"{med / 1e6:.2f}"
    if rust_median in (None, 0):
        return "n/a"
    if spread:
        return f"{med / 1e6:.2f} [{min(values) / 1e6:.2f}-{max(values) / 1e6:.2f}] ({med / rust_median:.2f}x)"
    return f"{med / 1e6:.2f} ({med / rust_median:.2f}x)"


def render(path: Path, *, spread: bool = False, check_sinks: bool = True) -> str:
    rows, meta = normalize(path)
    verify_runs(rows, meta["config"], path.name)
    if check_sinks:
        verify_sinks(rows, path.name)
    languages = language_order(rows)
    other_languages = [name for name in languages if name != "Rust"]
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
    if other_languages:
        header = "| Metric | Rust ms | " + " | ".join(other_languages) + " |"
        rule = "|---|---|" + "---|" * len(other_languages)
    else:
        header = "| Metric | Rust ms |"
        rule = "|---|---|"
    lines.extend([header, rule])
    for metric in METRICS:
        rust_values = metric_values(rows, "Rust", metric)
        rust_median = float(statistics.median(rust_values)) if rust_values else None
        cells = [
            f"{METRIC_LABELS[metric]} ({metric})",
            format_cell(rust_values, rust_median, spread, is_rust=True),
        ]
        for name in other_languages:
            values = metric_values(rows, name, metric)
            cells.append(format_cell(values, rust_median, spread, is_rust=False))
        lines.append("| " + " | ".join(cells) + " |")
    if any("ac_packed_ns" in row.get("metrics_ns", {}) for row in rows):
        rust_scan = median(rows, "Rust", "ac_scan_ns")
        packed = []
        for name in languages:
            values = metric_values(rows, name, "ac_packed_ns")
            if not values:
                continue
            value = float(statistics.median(values))
            ratio = f", {value / rust_scan:.2f}x of Rust AC scan" if rust_scan else ""
            if spread:
                packed.append(
                    f"{name} {value / 1e6:.2f} ms [{min(values) / 1e6:.2f}-{max(values) / 1e6:.2f}]{ratio}"
                )
            else:
                packed.append(f"{name} {value / 1e6:.2f} ms{ratio}")
        lines.append("")
        lines.append("Packed scan (ac_packed_ns): " + "; ".join(packed) + ".")
    return "\n".join(lines)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--spread",
        action="store_true",
        help="include [min-max] ms next to each median",
    )
    parser.add_argument(
        "--no-check-sinks",
        action="store_true",
        help="skip sink consistency verification against Rust",
    )
    parser.add_argument(
        "sessions",
        nargs="*",
        help="session JSON files (default: all files in results/raw/*.json)",
    )
    return parser


def main(argv: list[str]) -> int:
    args = build_parser().parse_args(argv)
    if args.sessions:
        paths = [Path(arg) for arg in args.sessions]
    else:
        raw_dir = Path(__file__).resolve().parent / "raw"
        paths = sorted(raw_dir.glob("*.json"))
    for path in paths:
        print(render(path, spread=args.spread, check_sinks=not args.no_check_sinks))
        print()
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
