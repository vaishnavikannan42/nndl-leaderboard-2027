#!/usr/bin/env bash
# Put the hidden test labels in the database, where only the grader can read them.
#   scripts/upload_labels.sh path/to/test_data.csv
# Uses your own `firebase login`, which bypasses the security rules.
set -euo pipefail
csv="$1"
head -1 "$csv" | grep -q 'superclass_index' || { echo "That doesn't look like the labels file" >&2; exit 1; }
tmp="$(mktemp)"; trap 'rm -f "$tmp"' EXIT
python3 -I -c 'import json,sys; print(json.dumps(open(sys.argv[1]).read()))' "$csv" > "$tmp"
cd "$(dirname "$0")/.."
firebase database:set /hidden/test_labels "$tmp" --force --project nndl-leaderboard-2027
python3 -I -c 'import sys,csv; print("Uploaded", sum(1 for _ in csv.reader(open(sys.argv[1]))) - 1, "labels.")' "$csv"
