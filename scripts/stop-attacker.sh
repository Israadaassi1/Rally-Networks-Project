#!/usr/bin/env bash
# Cleanup after the live demo (run on the ATTACKER machine). Idempotent.
# Stops any bettercap, disables IP forwarding, and reminds you to revert any
# resolver change made on client B for the DNS demo.
set -uo pipefail
echo "[*] Stopping bettercap (if running)"; sudo pkill -x bettercap 2>/dev/null || true
echo "[*] Disabling IP forwarding"; sudo sysctl -w net.ipv4.ip_forward=0 >/dev/null || true
echo "[*] Done. Verify the victim's ARP table recovers (ip neigh) and that"
echo "    client B resolves $ {HOSTNAME_SPOOF:-race.hq.lab} to the REAL server again"
echo "    (revert any /etc/resolv.conf or lab-resolver change you made on it)."
