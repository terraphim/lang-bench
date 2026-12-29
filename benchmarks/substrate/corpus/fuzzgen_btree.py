#!/usr/bin/env python3
"""Python-oracle btree fuzz vectors: random op sequences with expected
results computed by Python's dict + sorted view (the same ordered-map
semantics as std::BTreeMap and bmap64). Same TSV shape as dump_btree:
seq\top\tkey_hex\tval_hex\tresult."""
import random, bisect, sys

def emit(seq, op, a="", b="", res=""):
    print(f"{seq}\t{op}\t{a}\t{b}\t{res}")

r = random.Random(0xC0FFEE)
for e in range(6):
    seq = f"py{e}"
    keys = []          # sorted key list (bisect-insorted)
    vals = {}          # key -> val
    span = r.randint(100, 5000)
    for i in range(1500):
        k = r.randrange(span)
        u = r.random()
        if u < 0.6:
            v = r.getrandbits(60)
            was = k not in vals
            vals[k] = v
            if was: bisect.insort(keys, k)
            emit(seq, "i", f"{k:016x}", f"{v:016x}", "1" if was else "0")
        elif u < 0.8:
            emit(seq, "g", f"{k:016x}", "", f"{vals[k]:016x}" if k in vals else "-")
        elif u < 0.95:
            was = k in vals
            if was:
                del vals[k]
                keys.pop(bisect.bisect_left(keys, k))
            emit(seq, "r", f"{k:016x}", "", "1" if was else "0")
        else:
            emit(seq, "c", "", "", str(len(vals)))
