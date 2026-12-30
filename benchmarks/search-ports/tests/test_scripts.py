"""Runs the scripts as a reader does, with small programs in place of the search programs.

Also checks that the specification tables agree with the documents and the rows.

Run: python3 benchmarks/search-ports/tests/test_scripts.py
"""
import csv
import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LISTS_FILES = "for last; do :; done; ls -a \"$last\" || exit 9\n"


def read_json(path):
    """The content of a result file, or None if the script wrote no file."""
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text())
    except json.JSONDecodeError as error:
        raise AssertionError(f"{path.name} is not JSON: {error}") from error


class Scripts(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.at = Path(folder.name)

    def program(self, name, body):
        path = self.at / name
        path.write_text("#!/bin/sh\n" + body)
        path.chmod(0o755)
        return name

    def compare(self, port, work="work"):
        command = [sys.executable, str(ROOT / "new-inputs/compare_programs.py"), "--reference", "./reference", "--port", "./" + port,
                   "--work", work, "--seed", "1", "--cases", "4", "--trees", "2", "--out", "out.json"]
        done = subprocess.run(command, cwd=self.at, capture_output=True, text=True, timeout=60)
        result = read_json(self.at / "out.json")
        return done, result and result["rows"]

    def test_relative_paths_reach_the_generated_files(self):
        self.program("reference", LISTS_FILES)
        done, rows = self.compare(self.program("port", LISTS_FILES))
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual([row["exit"] for row in rows], [[0, 0]] * 4)
        self.assertTrue(all(row["reference_lines"] > 3 for row in rows))

    def test_a_port_that_differs_only_on_a_real_folder_is_found(self):
        self.program("reference", LISTS_FILES)
        done, rows = self.compare(self.program("port", LISTS_FILES + "echo more\n"))
        self.assertEqual(done.returncode, 1)
        self.assertEqual([row["same"] for row in rows], [False] * 4)

    def test_an_empty_work_folder_is_accepted_and_a_full_one_is_not(self):
        self.program("reference", LISTS_FILES)
        port = self.program("port", LISTS_FILES)
        (self.at / "empty").mkdir()
        self.assertEqual(self.compare(port, "empty")[0].returncode, 0)
        done, _ = self.compare(port, "empty")
        self.assertNotEqual(done.returncode, 0)
        self.assertIn("is not empty", done.stderr)

    def speed(self, port_body, compare=True):
        self.program("reference", "echo same\n")
        self.program("port", port_body)
        one = lambda name, check: {"content": [str(self.at / name)], "files": [], "compare": check}
        config = {"scratch": str(self.at), "trees": {"t": str(self.at)}, "queries": {"t": ["q"]},
                  "programs": {"original": one("reference", True), "port": one("port", compare)}}
        (self.at / "config.json").write_text(json.dumps(config))
        out = self.at / "speed.json"
        done = subprocess.run([sys.executable, str(ROOT / "speed/speed.py"), "config.json", "speed.json", "--rounds", "2"],
                              cwd=self.at, capture_output=True, text=True, timeout=60)
        return done, read_json(out)

    def test_timing_stops_when_output_or_exit_code_differs(self):
        for body in ("echo other\n", "echo same\nexit 1\n"):
            done, result = self.speed(body)
            self.assertNotEqual(done.returncode, 0)
            self.assertIn("output or exit code differs", done.stderr)
            self.assertIsNone(result)

    def test_timing_records_every_run_and_the_cores(self):
        done, result = self.speed("echo same\n")
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual(len(result["rows"]), 4)
        self.assertIn("cores", result)

    def test_timing_does_not_compare_an_excluded_program(self):
        self.assertEqual(self.speed("echo other\n", compare=False)[0].returncode, 0)


def table(name):
    with open(ROOT / "results" / name, encoding="utf-8", newline="") as lines:
        return list(csv.DictReader(lines, delimiter="\t", quoting=csv.QUOTE_NONE))


def requirements():
    """Document name to the requirement names that it defines. The ripgrep options are in a table."""
    defined = re.compile(r"^(?:- \*\*[A-Z]+-\d+\.\d+\.\d+-|\| RG-16\.0\.0-(?=OPT-))([A-Z]+-\d{3})\b", re.M)
    return {path.stem: defined.findall(path.read_text(encoding="utf-8"))
            for path in (ROOT / "specifications").glob("*.md") if path.stem != "README"}


class Specifications(unittest.TestCase):
    def test_the_script_writes_the_published_rows(self):
        with tempfile.TemporaryDirectory() as folder:
            out = Path(folder) / "rows.tsv"
            subprocess.run([sys.executable, str(ROOT / "spec-rows/make_rows.py"), str(out)],
                           check=True, capture_output=True, timeout=60)
            self.assertEqual(out.read_bytes(), (ROOT / "spec-rows/fff_score_twin.tsv").read_bytes())

    def test_each_document_defines_the_number_of_requirements_that_its_readme_states(self):
        stated = dict(re.findall(r"^\| \[.*?\]\((.*?)\.md\) \|.*\| (\d+) \|$", (ROOT / "specifications/README.md").read_text(), re.M))
        found = requirements()
        self.assertEqual({name: int(count) for name, count in stated.items()}, {name: len(names) for name, names in found.items()})
        self.assertEqual(sum(map(len, found.values())), 747)
        for names in found.values():
            self.assertEqual(len(names), len(set(names)))

    def test_every_wrong_requirement_exists_and_the_counts_are_those_of_the_post(self):
        found, wrong = requirements(), table("spec-check.tsv")
        self.assertEqual(len({(row["document"], row["requirement"]) for row in wrong}), len(wrong))
        for row in wrong:
            self.assertIn(row["requirement"], found[row["document"]])
        count = lambda column, value: sum(row[column].startswith(value) for row in wrong)
        self.assertEqual([len(wrong), count("fault", "text"), count("fault", "text silent"), count("fault", "program")], [33, 26, 3, 7])
        self.assertEqual([count("found_by", tool) for tool in ("run", "source", "Z3", "TLA+")], [26, 3, 2, 2])

    def test_the_results_name_every_row_and_the_requirement_behind_it(self):
        lines = (ROOT / "spec-rows/fff_score_twin.tsv").read_text(encoding="utf-8").splitlines()
        fixture = [line.split("\t") for line in lines if not line.startswith("#")]
        cases = [cells[0] for cells in fixture]
        rows = table("spec-rows.tsv")
        self.assertEqual([(row["case"], row["provenance"]) for row in rows], [(cells[0], cells[2]) for cells in fixture])
        for row in rows:
            self.assertEqual(row["original"], "same", row["case"])
            self.assertLessEqual({row["goose"], row["rattle"], row["blood"]}, {"same", "different"}, row["case"])
        names = requirements()["fff-search-0.11.0"]
        self.assertTrue(all(case.split(".")[1] in names for case in cases))
        different = {port: [row["case"].removeprefix("fff_spec.") for row in rows if row[port] == "different"]
                     for port in ("goose", "rattle", "blood")}
        # From the logs of the three ports, not from the table.
        self.assertEqual(different, {"goose": ["INDEX-010.001"],
                                     "rattle": ["SCORE-023.001", "SCORE-023.002", "GREP-012.001", "INDEX-010.001"],
                                     "blood": ["FUZZY-010.001", "INDEX-010.001"]})


if __name__ == "__main__":
    unittest.main()
