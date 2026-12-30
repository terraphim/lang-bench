#!/bin/bash
# fixed-clock.sh DIR NEWDIR   Clones terraphim-core from DIR to NEWDIR. In the clone, each read of the wall clock in the
# crate terraphim_types becomes a fixed time. Then run open-workspace.sh on NEWDIR and compare the counts.
set -eu
[ $# -eq 2 ] || { echo "usage: $0 DIR NEWDIR" >&2; exit 2; }
[ ! -e "$2" ] || { echo "$2 exists already" >&2; exit 2; }
git clone -q "$1" "$2"
cd "$2/crates/terraphim_types"
FIXED='chrono::DateTime::<chrono::Utc>::UNIX_EPOCH'
find src tests -name '*.rs' -exec sed -i -E "s/(chrono::)?\bUtc::now\(\)/$FIXED/g; s/\bSystemTime::now\(\)/SystemTime::UNIX_EPOCH/g" {} +
git diff --stat | tail -1
if grep -rnE '(Utc|SystemTime)::now\(' src tests; then echo "clock reads are left" >&2; exit 1; fi
