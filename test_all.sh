#!/bin/bash
# Run from a CLIENT machine. Pass the server IP (and optional port) as args.
# Usage:  ./test_all.sh 192.168.100.10 [port]
SRV="http://${1:-192.168.100.10}:${2:-8080}"
echo "Testing race-control at $SRV"
echo

show () {  # $1 = label, rest = curl args
  label="$1"; shift
  code=$(curl -s -o /dev/null -w "%{http_code}" "$@")
  printf "  %-34s -> %s\n" "$label" "$code"
}

echo "2xx success:"
show "GET /health"                 "$SRV/health"
show "GET /riders/7"               "$SRV/riders/7"
show "GET /leaderboard"            "$SRV/leaderboard"
echo
echo "4xx client errors:"
show "GET /riders/999 (404)"       "$SRV/riders/999"
show "POST /login bad json (400)"  -X POST --data 'oops' "$SRV/login"
show "POST /login wrong pw (401)"  -X POST --data '{"username":"official","password":"x"}' "$SRV/login"
show "GET /admin no token (401)"   "$SRV/admin"
show "GET /admin rider tok (403)"  -H "Authorization: Bearer token-rider7" "$SRV/admin"
show "DELETE /health (405)"        -X DELETE "$SRV/health"
echo
echo "5xx server error:"
show "GET /crash (500)"            "$SRV/crash"
echo
echo "the money shot (plaintext login the attacker will steal):"
curl -s -X POST --data '{"username":"official","password":"rally2026"}' "$SRV/login"; echo
