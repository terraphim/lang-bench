"""Times the original search program, the Goose port and ripgrep on the same trees and queries.

Every round runs every program in a shuffled order. The port's output must equal the original's output
on every run, or the script stops. ripgrep does other work (it prints every matching line and does not
rank), so its output is not compared. Standard library only.

Usage: speed.py CONFIG.json OUT.json --rounds N [--cpu N]
"""
import argparse
import json
import os
import random
import re
import statistics
import subprocess
import tempfile
import time
from pathlib import Path

LATENCY = re.compile(rb"^Search latency.*\n?", re.M)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("config")
    p.add_argument("out")
    p.add_argument("--rounds", type=int, required=True)
    p.add_argument("--cpu", type=int)
    p.add_argument("--seed", type=int, default=20261229)
    a = p.parse_args()
    config = json.loads(Path(a.config).read_text())
    rng = random.Random(a.seed)
    home = tempfile.mkdtemp(prefix="speed-home-", dir=config["scratch"])
    env = {"PATH": "/usr/bin:/bin", "HOME": home, "TMPDIR": home, "LANG": "C.UTF-8", **config.get("env", {})}
    pin = ["taskset", "-c", str(a.cpu)] if a.cpu is not None else []
    cases = [(t, q) for t in config["trees"] for q in config["queries"][t]]
    rows, load_start = [], os.getloadavg()
    for r in range(-1, a.rounds):  # round -1 fills the caches and is not recorded
        order = [(name, t, q) for name in config["programs"] for t, q in cases]
        rng.shuffle(order)
        outputs = {}
        for name, tree, query in order:
            files = query.startswith("--files ")
            text = query.removeprefix("--files ")
            template = config["programs"][name]["files" if files else "content"]
            command = pin + [x.replace("{q}", text).replace("{tree}", config["trees"][tree]) for x in template]
            t0 = time.perf_counter_ns()
            done = subprocess.run(command, cwd=home, env=env, capture_output=True)
            elapsed = time.perf_counter_ns() - t0
            if done.returncode not in (0, 1) or (config["programs"][name]["compare"] and not done.stdout):
                raise SystemExit(f"{name} {tree} {query}: exit {done.returncode} {done.stderr[:300]}")
            if config["programs"][name]["compare"]:
                outputs.setdefault((tree, query), {})[name] = LATENCY.sub(b"", done.stdout)
            if r >= 0:
                rows.append({"round": r, "program": name, "tree": tree, "query": query, "ns": elapsed})
        for case, seen in outputs.items():
            if len(set(seen.values())) != 1:
                raise SystemExit(f"output differs for {case}: { {k: v[:200] for k, v in seen.items()} }")
    summary = {}
    for name in config["programs"]:
        for tree, query in cases:
            v = [x["ns"] / 1e6 for x in rows if (x["program"], x["tree"], x["query"]) == (name, tree, query)]
            summary[f"{tree} | {query} | {name}"] = {"median_ms": round(statistics.median(v), 3), "min_ms": round(min(v), 3), "max_ms": round(max(v), 3)}
    Path(a.out).write_text(json.dumps({"rounds": a.rounds, "cpu": a.cpu, "load_start": load_start, "load_end": os.getloadavg(), "summary": summary, "rows": rows}, indent=1))
    print("load", load_start, os.getloadavg())
    for k, v in summary.items():
        print(k, v)


main()
