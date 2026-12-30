"""Runs compare_programs.py and speed.py as a reader does, with small programs in place of the search programs.

Run: python3 benchmarks/search-ports/tests/test_scripts.py
"""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LISTS_FILES = "for last; do :; done; ls -a \"$last\" || exit 9\n"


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
        done = subprocess.run(command, cwd=self.at, capture_output=True, text=True)
        rows = json.loads((self.at / "out.json").read_text())["rows"] if (self.at / "out.json").exists() else None
        return done, rows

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
                              cwd=self.at, capture_output=True, text=True)
        return done, json.loads(out.read_text()) if out.exists() else None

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


if __name__ == "__main__":
    unittest.main()
