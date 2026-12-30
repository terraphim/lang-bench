"""Writes 400 small source files, the same on every run. Usage: make_small.py NEW_DIR"""
import os
import random
import sys
from pathlib import Path

rng = random.Random(400)
words = "error index parser buffer token render cache stream config handler queue record socket thread layout".split()
root = Path(sys.argv[1])
root.mkdir()
for n in range(400):
    ext = ["rs", "py", "md", "toml"][n % 4]
    stem = "needle" if n % 40 == 0 else f"{rng.choice(words)}_{rng.choice(words)}"
    p = root / f"dir{n % 20:02}" / f"{stem}_{n:03}.{ext}"
    p.parent.mkdir(exist_ok=True)
    lines = [f"fn {rng.choice(words)}_{rng.choice(words)}(x: i32) -> i32 {{ {rng.choice(words)}(x) + {rng.randrange(100)} }}" for _ in range(40)]
    if n % 25 == 0:
        lines[rng.randrange(40)] = "// needle: one marked line"
    p.write_text("\n".join(lines) + "\n")
for p in sorted(root.rglob("*")):
    os.utime(p, (1_700_000_000, 1_700_000_000))
