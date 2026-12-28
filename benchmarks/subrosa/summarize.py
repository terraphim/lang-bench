#!/usr/bin/env python3
"""Compute the two tables of the Subrosa article from the lines of ripgrep.sh.

Usage: summarize.py results/ripgrep-rounds-11-15.txt
"""
import sys
from statistics import median

TOOLS = ["cargo", "mbx", "sr"]
STEPS = ["cold", "repeat", "second", "edit"]


def read(path):
    runs = {}
    with open(path, encoding="utf-8") as lines:
        for line in lines:
            if line.startswith("#") or not line.strip():
                continue
            _store, tool, step, wall, user, system, code = line.split()[:7]
            if code != "x0":
                sys.exit(f"a run failed, so there is no table: {line.strip()}")
            runs.setdefault((step, tool), []).append((float(wall), float(user) + float(system)))
    return runs


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    runs = read(sys.argv[1])
    tools = [tool for tool in TOOLS if any(key[1] == tool for key in runs)]
    head = f"| Step | {' | '.join(tools)} |\n|---|{'---|' * len(tools)}"
    counts = sorted({len(values) for values in runs.values()})
    print(f"Runs in each cell: {', '.join(map(str, counts))}\n")
    print(f"Median wall time in seconds, with the range\n\n{head}")
    for step in STEPS:
        cells = []
        for tool in tools:
            wall = [run[0] for run in runs[step, tool]]
            cells.append(f"{median(wall):.1f} ({min(wall):.1f} to {max(wall):.1f})")
        print(f"| {step} | {' | '.join(cells)} |")
    print(f"\nMedian CPU seconds, user plus system\n\n{head}")
    for step in STEPS:
        print(f"| {step} | {' | '.join(f'{median(run[1] for run in runs[step, tool]):.1f}' for tool in tools)} |")


if __name__ == "__main__":
    main()
