#!/usr/bin/env bash
# Let a staff member see scores and the leaderboard tab.
#   scripts/add_staff.sh someone@columbia.edu
set -euo pipefail
email="$(echo "$1" | tr 'A-Z' 'a-z')"
[[ "$email" == *@columbia.edu || "$email" == *@barnard.edu ]] || { echo "Use their @columbia.edu or @barnard.edu address" >&2; exit 1; }
key="${email//./,}"
tmp="$(mktemp)"; trap 'rm -f "$tmp"' EXIT; echo true > "$tmp"
cd "$(dirname "$0")/.."
firebase database:set "/staff/$key" "$tmp" --force >/dev/null
echo "Added $email as staff. They may need to reload the site."
