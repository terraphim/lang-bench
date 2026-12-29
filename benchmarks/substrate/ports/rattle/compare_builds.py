"""Checks whether the builds with and without proofs hold the same instructions for the code of the port.

Reads both programs with objdump and compares them function by function. These parts are masked, because
they move when anything else in the program moves: offsets from the instruction pointer, and constants
that are an address inside the program. A jump or call must have a target with the same name and the same
distance from its start. Every other constant must be equal.
The names bench_proved and bench_unproved count as one name.

Exit code 0: every function of the port is equal. Exit code 1: at least one differs or is missing.

Usage: compare_builds.py PROVED UNPROVED
"""
import re
import subprocess
import sys
from collections import defaultdict

PORT = re.compile(r"^(ac|btree|hash|lcg|bench)::")


def objdump(*arguments):
    return subprocess.run(["objdump", *arguments], capture_output=True, text=True, check=True).stdout


def plain(name):
    """The function name without its hash and without the name of the build."""
    return re.sub(r"bench_(un)?proved", "bench", re.sub(r"#[0-9a-f]+", "", name))


def functions(program):
    """Maps each function name to the sorted list of its bodies. One name can have several bodies."""
    sections = re.findall(r"^\s*\d+\s+\S+\s+([0-9a-f]+)\s+([0-9a-f]+)\s", objdump("-h", program), re.M)
    ranges = [(int(start, 16), int(start, 16) + int(size, 16)) for size, start in sections if int(start, 16)]

    def constant(match):
        value = int(match[1], 16)
        return "$ADDRESS" if any(low <= value < high for low, high in ranges) else match[0]

    found, body = defaultdict(list), None
    for line in objdump("-d", "--no-show-raw-insn", "-C", program).splitlines():
        head = re.match(r"^[0-9a-f]+ <(.*)>:$", line)
        if head:
            name = plain(head[1])
            body = []
            found[name].append(body)
        elif body is not None and "\t" in line:
            code = line.split("\t", 1)[1].split(" # ")[0]
            code = re.sub(r"\b(j\w+|call\w*)\s+[0-9a-f]+\s+<(.*)>", lambda m: f"{m[1]} {plain(m[2])}", code)
            code = re.sub(r"-?0x[0-9a-f]+\(%rip\)", "OFFSET(%rip)", code)
            code = re.sub(r"\$0x([0-9a-f]+)", constant, code)
            body.append(" ".join(code.split()))
    return {name: sorted(bodies) for name, bodies in found.items()}


def main():
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    first, second = functions(sys.argv[1]), functions(sys.argv[2])
    port = sorted(name for name in first.keys() | second.keys() if PORT.match(name))
    if not port:
        raise SystemExit("no function of the port found, so there is nothing to compare")
    different = [name for name in port if first.get(name) != second.get(name)]
    count = sum(len(body) for name in port for body in first.get(name, []))
    others = [name for name in first.keys() | second.keys() if not PORT.match(name)]
    print(f"port functions={len(port)} equal={len(port) - len(different)} instructions={count}")
    print(f"library functions={len(others)} equal={sum(first.get(n) == second.get(n) for n in others)}")
    for name in different:
        print("differs:", name)
    raise SystemExit(1 if different else 0)


if __name__ == "__main__":
    main()
