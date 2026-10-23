#!/usr/bin/env bash
# Run every automated check in one go. Exit non-zero if any fails.
# Usage: bash scripts/verify.sh
set -uo pipefail
cd "$(dirname "$0")/.."
fail=0
run() { echo "=== $* ==="; "$@" || { echo "   ^ FAILED"; fail=1; }; echo; }

run node --check dashboard/app.js
[ -f public-site/app.js ] && run node --check public-site/app.js
run node tests/test_redaction.mjs
run node tests/test_riders_table.mjs
run node tests/test_mitm_reveal.mjs
run python -m unittest discover -s tests

if [ "$fail" -eq 0 ]; then echo "ALL CHECKS PASSED"; else echo "SOME CHECKS FAILED"; fi
exit $fail
