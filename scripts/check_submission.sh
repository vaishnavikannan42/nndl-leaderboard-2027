#!/usr/bin/env bash
# Score a predictions CSV locally, exactly as the site will.
#   scripts/check_submission.sh predictions.csv path/to/test_data.csv
set -euo pipefail
abs() { echo "$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"; }
preds="$(abs "$1")"; truth="$(abs "$2")"
cd "$(dirname "$0")/../grader"
python3 -I grading.py "$preds" "$truth"
