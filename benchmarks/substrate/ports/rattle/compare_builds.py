"""Checks whether the builds with and without proofs hold the same instructions for the code of the port.

Reads both programs with objdump and compares them function by function, on two levels:

- instructions: every instruction, constant, and jump or call target must be equal. A target is the name
  of the function and the distance from its start. For a reference to data, only the section is compared.
- data: as above, and the first 16 bytes behind every reference to read-only data must be equal too. The
  address of an empty object fails this level, because the bytes behind it belong to its neighbour.

A name that holds bench_proved or bench_unproved counts as the same name. The programs must be
position-independent, so that no constant is an address.

Exit code 0: the instructions of every function of the port are equal. Exit code 1: at least one function
differs or is missing. The data level does not change the exit code.

This compares code. It does not measure time, and it says nothing about where the code is in memory.

Usage: compare_builds.py PROVED UNPROVED
"""
import re
import subprocess
import sys
from collections import defaultdict
from pathlib import Path

PORT = re.compile(r"^(ac|btree|hash|lcg|bench)::")
SECTION = re.compile(r"^\s*\d+\s+(\S+)\s+([0-9a-f]+)\s+([0-9a-f]+)\s+[0-9a-f]+\s+([0-9a-f]+)\s+2\*\*\d+\s+(.*)$", re.M)


def objdump(*arguments):
    return subprocess.run(["objdump", *arguments], capture_output=True, text=True, check=True).stdout


def plain(name):
    """The function name without its hash and without the name of the build."""
    return re.sub(r"bench_(un)?proved", "bench", re.sub(r"#[0-9a-f]+", "", name))


def functions(program, data):
    """Maps each function name to the sorted list of its bodies. One name can have several bodies."""
    if "DYNAMIC" not in objdump("-f", program):
        raise SystemExit(f"{program} is not position-independent, so a constant can be an address")
    content = Path(program).read_bytes()
    sections = [(name, int(start, 16), int(size, 16), int(offset, 16), flags)
                for name, size, start, offset, flags in SECTION.findall(objdump("-h", "-w", program))]

    def target(address, symbol):
        for name, start, size, offset, flags in sections:
            if start <= address < start + size:
                if not data:
                    return name
                if "CODE" not in flags and "READONLY" in flags:
                    at = offset + address - start
                    return f"{name}[{content[at:at + 16].hex()}]"
                return name if re.search(r"[+-]0x", symbol) else plain(symbol)
        return f"{address:x}"  # data that objdump reads as code: left as it is, so it can only add a difference

    found, body = defaultdict(list), None
    for line in objdump("-d", "--no-show-raw-insn", "-C", program).splitlines():
        head = re.match(r"^[0-9a-f]+ <(.*)>:$", line)
        if head:
            body = []
            found[plain(head[1])].append(body)
        elif body is not None and "\t" in line:
            code, _, note = line.split("\t", 1)[1].partition(" # ")
            code = re.sub(r"\b(j\w+|call\w*)\s+[0-9a-f]+\s+<(.*)>", lambda m: f"{m[1]} {plain(m[2])}", code)
            place = re.match(r"\s*([0-9a-f]+)(?: <(.*)>)?", note)
            if "(%rip)" in code and place:
                value = target(int(place[1], 16), place[2] or "")
                code = re.sub(r"-?0x[0-9a-f]+\(%rip\)", lambda _: value, code)
            body.append(" ".join(code.split()))
    return {name: sorted(bodies) for name, bodies in found.items()}


def main():
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    first, second = functions(sys.argv[1], False), functions(sys.argv[2], False)
    first_data, second_data = functions(sys.argv[1], True), functions(sys.argv[2], True)
    port = sorted(name for name in first.keys() | second.keys() if PORT.match(name))
    if not port:
        raise SystemExit("no function of the port found, so there is nothing to compare")
    others = [name for name in first.keys() | second.keys() if not PORT.match(name)]
    different = [name for name in port if first.get(name) != second.get(name)]
    count = sum(len(body) for name in port for body in first.get(name, []))
    for label, names in (("port", port), ("library", others)):
        same = sum(first.get(n) == second.get(n) for n in names)
        same_data = sum(first_data.get(n) == second_data.get(n) for n in names)
        print(f"{label} functions={len(names)} same instructions={same} same data={same_data}")
    print(f"port instructions={count}")
    for name in different:
        print("differs:", name)
    raise SystemExit(1 if different else 0)


if __name__ == "__main__":
    main()
