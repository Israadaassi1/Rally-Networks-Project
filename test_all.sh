#!/bin/bash
# Cross-machine smoke test for the race-control server. Run from ANY client
# machine (not necessarily the server). Pass the server's reachable IP and an
# optional port:
#
#   ./test_all.sh 192.168.100.10          # default port 8080
#   ./test_all.sh 192.168.100.10 9090     # custom port
#   SERVER=192.168.100.10 PORT=8080 ./test_all.sh   # or via env vars
#
# It asserts each documented status code, prints PASS/FAIL per check, and
# EXITS NONZERO if any check fails -- so CI or a wrapper can trust the result.
# This is a cross-machine smoke test, not a replacement for the Python unit
# suite (python -m unittest discover -s tests); it answers "is the real server
# reachable from THIS machine and behaving?", which the unit tests can't.
#
# Prereqs: bash + curl. On Windows use Git Bash or WSL (see docs). On
# Linux/macOS it runs as-is.
set -u

HOST="${1:-${SERVER:-192.168.100.10}}"
PORT="${2:-${PORT:-8080}}"
SRV="http://${HOST}:${PORT}"

pass=0; fail=0

# Reachability first: distinguish "can't reach the server at all" (transport /
# routing / firewall / wrong IP) from "reached it but got the wrong code".
echo "Checking reachability of $SRV ..."
if ! curl -s -o /dev/null --max-time 4 "$SRV/health"; then
  echo "  UNREACHABLE: no HTTP response from $SRV/health"
  echo "  -> check the IP, that 'python server.py' is running, the port, and"
  echo "     that both machines are on the same network (see docs/multi-machine)."
  exit 2
fi
echo "  reachable."
echo
echo "Testing race-control at $SRV"
echo

# check <label> <expected-code> <curl args...>
check () {
  local label="$1" want="$2"; shift 2
  local got
  got=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 "$@")
  if [ "$got" = "$want" ]; then
    printf "  PASS  %-38s -> %s\n" "$label" "$got"; pass=$((pass+1))
  else
    printf "  FAIL  %-38s -> %s (wanted %s)\n" "$label" "$got" "$want"; fail=$((fail+1))
  fi
}

echo "2xx success:"
check "GET /health"                 200 "$SRV/health"
check "GET /riders/7"               200 "$SRV/riders/7"
check "GET /leaderboard"            200 "$SRV/leaderboard"
echo
echo "4xx client errors:"
check "GET /riders/999 (404)"       404 "$SRV/riders/999"
check "POST /login bad json (400)"  400 -X POST --data 'oops' "$SRV/login"
check "POST /login wrong pw (401)"  401 -X POST --data '{"username":"official","password":"x"}' "$SRV/login"
check "GET /admin no token (401)"   401 "$SRV/admin"
check "GET /admin rider tok (403)"  403 -H "Authorization: Bearer token-rider7" "$SRV/admin"
check "DELETE /health (405)"        405 -X DELETE "$SRV/health"
echo
echo "5xx server error:"
check "GET /crash (500)"            500 "$SRV/crash"
echo

# The plaintext login the MITM demo captures. We send the real request (so the
# attack has something to intercept) but DON'T print the password here -- the
# whole point is that it's exposed ON THE WIRE, shown via Wireshark, not echoed
# by our own tooling.
echo "Plaintext login (the request the MITM attack targets on the wire):"
login_code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 \
  -X POST --data '{"username":"official","password":"rally2026"}' "$SRV/login")
if [ "$login_code" = "200" ]; then
  echo "  PASS  POST /login (real creds) -> 200 (token issued; password not printed)"; pass=$((pass+1))
else
  echo "  FAIL  POST /login (real creds) -> $login_code (wanted 200)"; fail=$((fail+1))
fi

echo
echo "-------------------------------------------"
echo "  $pass passed, $fail failed"
if [ "$fail" -ne 0 ]; then
  echo "  RESULT: FAIL"
  exit 1
fi
echo "  RESULT: PASS"
