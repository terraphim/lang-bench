"""Compare two builds of the same command-line program on generated trees and queries.

A case passes when the exit code and the whole standard output are equal, after the line or key that
holds the search time is removed. Every generated case counts. Nothing is retried or left out.

The work folder must be new or empty.

Usage: compare_programs.py --reference PROGRAM --port PROGRAM --work EMPTY_DIR --seed N --cases N --out FILE
"""
import argparse
import json
import os
import random
import re
import subprocess
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

SYLLABLES = "ba ke lo mi nu ra se ti vo zu dar fen gol hes jor kup lim pra sto wex".split()
ACCENTED = ["Straße", "école", "naïve", "Привет", "日本語", "ÉCOLE", "Ångström"]
CODE = ["fn {a}(x: i32) -> i32 {{", "let {a} = {b}.{c}();", "if ({a} != {b}) return;", "// TODO: {a} {b} {c}",
        "{a}[{b}] += 1;", "struct {A} {{ {b}: u8 }}", "\"{a} {b}\" => {c},", "{a}::{b}::<{A}>"]
PROSE = ["The {a} of the {b} is {c}.", "# {A} and {b}", "- {a}: {b} {c}", "How does {a} change the {b}?", "{a} {b} {c} {a}"]
EXTENSIONS = {"rs": CODE, "py": CODE, "js": CODE, "toml": CODE, "md": PROSE, "txt": PROSE, "html": PROSE, "zig": CODE}


def words_for(rng, count):
    return ["".join(rng.choice(SYLLABLES) for _ in range(rng.randint(2, 4))) for _ in range(count)]


def line(rng, templates, words):
    a, b, c = (rng.choice(words) for _ in range(3))
    text = rng.choice(templates).format(a=a, b=b, c=c, A=a.capitalize())
    if rng.random() < 0.04:
        text += " " + rng.choice(ACCENTED)
    if rng.random() < 0.05:
        text = text.upper()
    return " " * rng.choice([0, 0, 0, 2, 4, 8]) + text


def make_tree(rng, root, words, kind):
    folders = [Path(".")]
    for _ in range(rng.randint(6, 12)):
        name = rng.choice(["src", "docs", "tests", "build", "target", ".hidden", "node_modules", rng.choice(words), rng.choice(words)])
        folders.append(rng.choice(folders) / name)
    files = []
    for _ in range(rng.randint(60, 110)):
        extension = rng.choice(list(EXTENSIONS))
        name = "_".join(rng.sample(words, rng.randint(1, 2))) + "." + extension
        if rng.random() < 0.05:
            name = "." + name
        path = rng.choice(folders) / name
        body = [line(rng, EXTENSIONS[extension], words) for _ in range(rng.randint(1, 60))]
        end = rng.choice(["\n", "\n", "\n", ""])
        data = rng.choice(["\n", "\n", "\n", "\r\n"]).join(body).encode() + end.encode()
        roll = rng.random()
        if roll < 0.03:
            data = data[:20] + b"\x00" + data[20:]
        elif roll < 0.05:
            data = data[:30] + b"\xff\xfe" + data[30:]
        elif roll < 0.06:
            data = b"\xef\xbb\xbf" + data
        elif roll < 0.07:
            data = b""
        files.append((path, data))
    if kind == "repository":
        (root / ".git/objects").mkdir(parents=True)
        (root / ".git/refs/heads").mkdir(parents=True)
        (root / ".git/HEAD").write_text("ref: refs/heads/main\n")
    for path, data in files:
        full = root / path
        full.parent.mkdir(parents=True, exist_ok=True)
        full.write_bytes(data)
    rules = [rng.choice(words) + "*", "*.toml", "/build", "!" + rng.choice(words) + "*.md", "docs/**/*.txt", "# note", "target/"]
    rng.shuffle(rules)
    (root / ".gitignore").write_text("\n".join(rules[:5]) + "\n")
    if rng.random() < 0.5:
        (root / ".ignore").write_text(rng.choice(words) + "*.py\n")
    names = sorted({p.name for p, _ in files})
    for full in sorted(root.rglob("*")):
        os.utime(full, (1_700_000_000, 1_700_000_000))
    return names, sorted({p.parts[0] for p, _ in files if len(p.parts) > 1})


def one_case(rng, words, names, tops):
    a, b, c = (rng.choice(words) for _ in range(3))
    kind = rng.choice(["word", "part", "capital", "phrase", "code", "accent", "absent", "question", "constraint",
                       "limit", "context", "haystack", "exact", "files", "files-typo", "json"])
    q, options = a, []
    if kind == "part":
        q = a[1:-1]
    elif kind == "capital":
        q = rng.choice([a.capitalize(), a.upper()])
    elif kind == "phrase":
        q = f"the {a}" if rng.random() < 0.5 else f"{a} of the {b}"
    elif kind == "code":
        q = rng.choice([f"fn {a}(", f"{a}.{b}", f"{a}[", f"let {a} =", "-> i32 {", f"::{a}", ".*", "TODO:", "+= 1"])
    elif kind == "accent":
        q = rng.choice(ACCENTED + ["cole", "stra"])
    elif kind == "absent":
        q = "qqxxyy" + a
    elif kind == "question":
        q = rng.choice([f"how does {a} change {b}", f"what is the {a} of {b} and {c}", f"where is {a} {b} {c} used"])
    elif kind == "constraint":
        q = rng.choice(["*.rs", "*.md", "!*.md", "src/", "!docs/", "*.{rs,py}", rng.choice(tops or ["src"]) + "/"]) + " " + a
    elif kind == "limit":
        options = ["-n", str(rng.choice([1, 2, 5, 10, 200]))]
        q = rng.choice([a, "the", "a"])
    elif kind == "context":
        options = ["-C", str(rng.choice([1, 2, 5]))]
    elif kind == "haystack":
        options = ["-H", rng.choice(["code", "docs"])]
    elif kind == "exact":
        options = ["--exact"]
        q = f"{a} {b} {c}"
    elif kind == "files":
        options = ["--files"]
        q = rng.choice([a, a[:4], rng.choice(names), rng.choice(names).split(".")[0]])
    elif kind == "files-typo":
        options = ["--files"]
        q = rng.choice(names).split(".")[0].lstrip("_")
        if len(q) > 4:
            i = rng.randrange(1, len(q) - 1)
            q = rng.choice([q[:i] + q[i + 1:], q[:i] + "x" + q[i + 1:], q[:i] + q[i + 1] + q[i] + q[i + 2:]])
    elif kind == "json":
        options = ["--json"]
        q = rng.choice([a, f"the {a}", f"how does {a} change {b}"])
    return kind, [q, "--search-only", *options]


TIME_LINE = re.compile(rb"^Search latency.*\n?", re.M)
TIME_KEY = re.compile(rb'"[a-z_]*(?:latency|elapsed|duration)[a-z_]*"\s*:\s*[0-9.]+')


def run(program, arguments, root, home):
    env = {"PATH": "/usr/bin:/bin", "HOME": str(home), "LANG": "C.UTF-8", "TMPDIR": str(home)}
    done = subprocess.run([program, *arguments, "--paths", str(root)], cwd=home, env=env, capture_output=True, timeout=30)
    return done.returncode, TIME_KEY.sub(b'"time": 0', TIME_LINE.sub(b"", done.stdout)), done.stderr


def lacks(want, have, path=""):
    """Paths where the port's JSON misses a key of the reference or holds another value. Extra keys are not listed."""
    if isinstance(want, dict) and isinstance(have, dict):
        return [x for k in want for x in (lacks(want[k], have[k], f"{path}/{k}") if k in have else [f"{path}/{k} missing"])]
    if isinstance(want, list) and isinstance(have, list) and len(want) == len(have):
        return [x for i, (w, h) in enumerate(zip(want, have)) for x in lacks(w, h, f"{path}[{i}]")]
    return [] if want == have and type(want) is type(have) else [f"{path}: {str(want)[:80]} / {str(have)[:80]}"]


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--reference", required=True)
    p.add_argument("--port", required=True)
    p.add_argument("--work", required=True, type=Path)
    p.add_argument("--seed", required=True, type=int)
    p.add_argument("--cases", required=True, type=int)
    p.add_argument("--trees", default=12, type=int)
    p.add_argument("--jobs", default=6, type=int)
    p.add_argument("--out", required=True, type=Path)
    a = p.parse_args()
    # Every run starts in another folder, so a relative path would point to nothing there.
    a.work = a.work.resolve()
    a.reference, a.port = (str(Path(x).resolve()) if "/" in x else x for x in (a.reference, a.port))
    for parent in [a.work, *a.work.parents]:
        if (parent / ".git").exists():
            raise SystemExit(f"{parent} is a git repository. That changes the ignore rules. Choose another folder.")
    rng = random.Random(a.seed)
    a.work.mkdir(parents=True, exist_ok=True)
    if any(a.work.iterdir()):
        raise SystemExit(f"{a.work} is not empty. Choose another folder.")
    trees = []
    for i in range(a.trees):
        words = words_for(rng, 40)
        kind = "repository" if i % 2 else "folder"
        root = a.work / f"tree{i}"
        root.mkdir()
        names, tops = make_tree(rng, root, words, kind)
        trees.append((root, words, names, tops, kind))
    home = a.work / "home"
    home.mkdir()
    cases = []
    for i in range(a.cases):
        root, words, names, tops, tree_kind = trees[i % len(trees)]
        kind, arguments = one_case(rng, words, names, tops)
        cases.append((i, tree_kind, kind, root, arguments))

    def compare(case):
        i, tree_kind, kind, root, arguments = case
        r = run(a.reference, arguments, root, home)
        g = run(a.port, arguments, root, home)
        lines = r[1].count(b"\n")
        same = r[:2] == g[:2]
        again = run(a.reference, arguments, root, home)
        row = {"case": i, "tree": root.name, "tree_kind": tree_kind, "kind": kind, "arguments": arguments,
               "same": same, "exit": [r[0], g[0]], "reference_lines": lines, "reference_stable": r[:2] == again[:2]}
        if "--json" in arguments:
            want, have = json.loads(r[1]), json.loads(g[1])
            row["json_differences"] = lacks(want, have)
            row["json_extra_keys"] = sorted(have.keys() - want.keys())
        if not same:
            one, two = (x[1].decode("utf-8", "replace").splitlines() for x in (r, g))
            row["lines"] = [len(one), len(two)]
            row["same_lines_other_order"] = sorted(one) == sorted(two)
            row["first_differences"] = [[n + 1, x, y] for n, (x, y) in enumerate(zip(one, two)) if x != y][:4] if "--json" not in arguments else []
            row["port_errors"] = g[2].decode("utf-8", "replace")[:500]
        return row

    with ThreadPoolExecutor(a.jobs) as pool:
        rows = list(pool.map(compare, cases))
    a.out.write_text(json.dumps({"seed": a.seed, "trees": a.trees, "cases": len(rows), "rows": rows}, indent=1))
    total, good = Counter(r["kind"] for r in rows), Counter(r["kind"] for r in rows if r["same"])
    print(f"seed {a.seed}: {sum(good.values())} of {len(rows)} cases equal, "
          f"{sum(1 for r in rows if r['reference_lines'] > 8)} with more than 8 lines of output")
    print("reference gave another output on a second run:", sum(1 for r in rows if not r["reference_stable"]))
    print("same lines in another order:", sum(1 for r in rows if r.get("same_lines_other_order")))
    parsed = [r for r in rows if "json_differences" in r]
    print(f"JSON, every key of the reference has the same value: {sum(1 for r in parsed if not r['json_differences'])} of {len(parsed)}")
    for kind in sorted(total):
        print(f"  {kind:12} {good[kind]:4} of {total[kind]:4}")
    raise SystemExit(0 if len(rows) == sum(good.values()) else 1)


if __name__ == "__main__":
    main()
