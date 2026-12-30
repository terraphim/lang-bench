"""New shared rows from the fff-search 0.11.0 specification.

Each expected value comes from the text of one requirement. The reference program
judges the row afterwards. Usage: make_rows.py OUT.tsv
"""
import json
import sys

SPEC = "fff-search-0.11.0 specification"
rows = []


def scored(path, distance, base, name_bonus):
    """All parts of one result. Only the distance comes from the text, so these rows are "observed"."""
    return {"count": 1, "scores": [{
        "path": path, "total": base + name_bonus + distance, "base": base, "filename": name_bonus, "special": 0,
        "frecency": 0, "git_status": 0, "git_recency": 0, "combo": 0, "distance": distance, "current_file": 0,
        "alignment": 0, "exact": False, "type": "fuzzy_filename"}]}


def row(req, name, op_input, expected, prov="assert"):
    n = sum(1 for r in rows if r[0].startswith(f"fff_spec.{req}.")) + 1
    rows.append((f"fff_spec.{req}.{n:03}", f"{SPEC} {req} {name}", prov, op_input, expected))


def files(*names):
    return [{"p": n} for n in names]


five = files("apple1.txt", "apple2.txt", "apple3.txt", "apple4.txt", "apple5.txt")


def search(tree, query, **more):
    return {"op": "search", "tree": tree, "query": query, **more}


def grep(tree, query, mode="plain", **more):
    return {"op": "grep", "tree": tree, "mode": mode, "query": query, **more}


# SCORE-020: limit 0 means all, an offset at or beyond the total is empty, the total stays.
row("SCORE-020", "limit zero", search(five, "apple", limit=0), {"count": 5, "total_matched": 5})
row("SCORE-020", "offset equals total", search(five, "apple", offset=5, limit=2), {"count": 0, "total_matched": 5})
row("SCORE-020", "last page is short", search(five, "apple", offset=4, limit=2), {"count": 1, "total_matched": 5})
# SCORE-023: 0 < offset < total and limit >= total: the offset is ignored.
row("SCORE-023", "limit equals total", search(five, "apple", offset=2, limit=5), {"count": 5, "total_matched": 5})
row("SCORE-023", "limit above total", search(five, "apple", offset=4, limit=200), {"count": 5, "total_matched": 5})
row("SCORE-023", "limit one below total", search(five, "apple", offset=2, limit=4), {"count": 3, "total_matched": 5})
# SCORE-004: distance is minus the directories of the current file below the common prefix, at most 20.
deep = "/".join(["d"] * 25)
row("SCORE-004", "candidate depth does not count", search(files("a/b/c/target.rs", "cur.rs"), "target", current_file="cur.rs"),
    scored("a/b/c/target.rs", 0, 76, 12), "observed")
row("SCORE-004", "one directory below the prefix", search(files("a/target.rs", "a/x/cur.rs"), "target", current_file="a/x/cur.rs"),
    scored("a/target.rs", -1, 76, 12), "observed")
row("SCORE-004", "no common prefix", search(files("z/target.rs", "a/b/c/cur.rs"), "target", current_file="a/b/c/cur.rs"),
    scored("z/target.rs", -3, 76, 12), "observed")
row("SCORE-004", "cap of twenty", search(files("target.rs", deep + "/cur.rs"), "target", current_file=deep + "/cur.rs"),
    scored("target.rs", -20, 84, 14), "observed")
# FUZZY-003: parts under two bytes are removed, every other part must match the same path.
pair = files("alpha_beta.rs", "alpha.rs", "beta.rs")
row("FUZZY-003", "every part must match", search(pair, "alpha beta"), {"count": 1, "first": "alpha_beta.rs"})
row("FUZZY-003", "a short part is removed", search(pair, "alpha q"), {"count": 2, "sorted_paths": ["alpha.rs", "alpha_beta.rs"]})
# FUZZY-010: only short parts give no file.
row("FUZZY-010", "two short parts", search(files("ab.rs", "a_b.rs"), "a b"), {"count": 0, "total_matched": 0})
# GREP-021: fuzzy mode has no context lines.
ctx = [{"p": "a.txt", "content": "before line\nneedle_word here\nafter line\n"}]
row("GREP-021", "fuzzy has no context", grep(ctx, "needle_word", "fuzzy", opts={"before_context": 1, "after_context": 1}),
    {"count": 1, "lines": [2], "before": [[]], "after": [[]]})
row("GREP-021", "plain has context", grep(ctx, "needle_word", opts={"before_context": 1, "after_context": 1}),
    {"count": 1, "lines": [2], "before": [["before line"]], "after": [["after line"]]})
# GREP-035: page_limit 0 stops after the first file with a match.
three = [{"p": f"f{i}.txt", "content": "needle one\nneedle two\n"} for i in range(3)]
row("GREP-035", "page limit zero", grep(three, "needle", opts={"page_limit": 0}), {"count": 2, "file_count": 1})
# GREP-026: a per-file limit of 0 is unlimited.
many = [{"p": "m.txt", "content": "needle\n" * 300}]
row("GREP-026", "per-file limit zero", grep(many, "needle", opts={"max_matches_per_file": 0, "page_limit": 1000}), {"count": 300})
# GREP-012: a match over several lines keeps the first line, the rest is context after it.
blob = [{"p": "b.txt", "content": "zero\nstart one\nmiddle\nend two\nlast\n"}]
row("GREP-012", "match over three lines", grep(blob, r"start one\nmiddle\nend two", "regex"),
    {"count": 1, "lines": [2], "contents": ["start one"], "after": [["middle", "end two"]]})
# GREP-020: a line that is not valid UTF-8 is skipped in fuzzy mode. The tree holds text only, so the
# row covers the other half: the file needs at least (distinct letters minus typos) letters.
row("GREP-020", "too few letters", grep([{"p": "a.txt", "content": "xyz\n"}], "needle", "fuzzy"), {"count": 0})

# INDEX-010: with the content index on, the fuzzy filter needs n - max_typos of its probe pairs. It then
# drops a file whose only line has two changed letters far apart. Without the index the line is found.
# The values are recorded from the crate, so the rows are "observed".
def typo_tree(line):
    return [{"p": "a.txt", "content": line + "\n"}, {"p": "p0.txt", "content": "platform\n"},
            {"p": "p1.txt", "content": "platform\n"}, {"p": "z.txt", "content": "quick brown dog\n"}]


row("INDEX-010", "two typos with the index", grep(typo_tree("plxtfxrm"), "platform", "fuzzy", scan="shared"),
    {"count": 2, "files": ["p0.txt", "p1.txt"]}, "observed")
row("INDEX-010", "two typos without the index", grep(typo_tree("plxtfxrm"), "platform", "fuzzy"),
    {"count": 3, "files": ["a.txt", "p0.txt", "p1.txt"]}, "observed")
row("INDEX-010", "one typo with the index", grep(typo_tree("platfxrm"), "platform", "fuzzy", scan="shared"),
    {"count": 3, "files": ["a.txt", "p0.txt", "p1.txt"]}, "observed")

with open(sys.argv[1], "w", encoding="utf-8", newline="\n") as out:
    out.write("# fff_spec: rows from the fff-search 0.11.0 specification; format in FORMAT.md\n")
    out.write("# case_id\tsource\tprovenance\tinput\texpected\n")
    for case, source, prov, inp, exp in rows:
        out.write("\t".join([case, source, prov, json.dumps(inp), json.dumps(exp)]) + "\n")
print(len(rows), "rows")
