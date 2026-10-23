#!/usr/bin/env python3
"""
Rally MITM capture bridge.

Tails a real capture log (a bettercap `events.stream.output` file, an
ettercap text log, or a tshark `-T fields` export) and watches for the one
real event the dashboard's MITM Theatre cares about: a plaintext
POST /login body crossing the wire during the live attack.

It never fabricates a capture. If the source file does not exist yet, or no
matching line ever appears, this script sits idle and prints that it is
idle -- the dashboard's "CREDENTIALS INTERCEPTED" panel simply never lights
up. There is no demo/test mode that fakes a hit; the only way this script
emits an event is by reading one out of a real log line.

Usage:
  python3 mitm/capture_bridge.py --source /tmp/bettercap_events.log \
      --dashboard http://192.168.100.20:9090/api/mitm-events

  python3 mitm/capture_bridge.py --source /tmp/bettercap_events.log
      # (no --dashboard: just appends matches to mitm/events.jsonl)
"""
import argparse
import json
import re
import time
import urllib.request
import urllib.error
from datetime import datetime, timezone
from pathlib import Path

# Matches a JSON-ish {"username": "...", "password": "..."} fragment
# anywhere in a log line, in either field order, regardless of surrounding
# log formatting (bettercap/ettercap wrap the raw body in their own prefix).
USER_RE = re.compile(r'"username"\s*:\s*"([^"]*)"')
PASS_RE = re.compile(r'"password"\s*:\s*"([^"]*)"')
IP_RE = re.compile(r'\b(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})\b')
# Payment-body fields (the DEMO /pay route). A card number + CVV crossing the
# wire in plaintext is the same lesson as a plaintext password, so the bridge
# recognises it too and lights the same dashboard panel.
CARD_RE = re.compile(r'"card_number"\s*:\s*"([^"]*)"')
CVV_RE = re.compile(r'"cvv"\s*:\s*"([^"]*)"')
HOLDER_RE = re.compile(r'"cardholder"\s*:\s*"([^"]*)"')

DEBOUNCE_SECONDS = 5  # ignore a repeat of the same credential pair this soon


def _mask(secret: str) -> str:
    """Mask a secret for console/log output: '•••(8 chars)'. Confirms a value
    was captured without printing it. The real value still reaches the
    dashboard panel in the event dict -- this only affects console logging."""
    return f"•••({len(secret)} chars)" if secret else "•••(empty)"


def extract_event(line: str):
    """Return a capture event dict if `line` contains a real intercepted
    credential pair OR a plaintext payment body, else None. Pure/no side
    effects -- easy to unit-test by hand.

    Two shapes are recognised, both real log matches (never fabricated):
      - login:   {"username": "...", "password": "..."}
      - payment: {"card_number": "...", "cvv": "..."}  (the DEMO /pay route)
    A `kind` field tells the dashboard which panel/label to use. For a payment
    hit, `username`/`password` are filled with the cardholder + card number so
    the existing "CREDENTIALS INTERCEPTED" panel renders it with no UI change.
    """
    ip_match = IP_RE.search(line)
    base = {
        "timestamp": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "src_ip": ip_match.group(1) if ip_match else None,
        "raw": line.strip()[:300],
    }

    user_match = USER_RE.search(line)
    pass_match = PASS_RE.search(line)
    if user_match and pass_match:
        return {**base, "kind": "login",
                "username": user_match.group(1), "password": pass_match.group(1)}

    card_match = CARD_RE.search(line)
    cvv_match = CVV_RE.search(line)
    if card_match and cvv_match:
        holder = HOLDER_RE.search(line)
        return {**base, "kind": "payment",
                "username": holder.group(1) if holder else "(cardholder)",
                "password": card_match.group(1),   # the card number, on the wire
                "cvv": cvv_match.group(1)}

    return None


def tail(path: Path, from_start: bool, stop_event: "threading.Event | None" = None,
         ready_event: "threading.Event | None" = None):
    """Generator yielding new lines appended to `path`, like `tail -f`.
    Waits patiently for the file to even exist -- bettercap/ettercap may
    not have created it yet when this script starts.

    `stop_event` is an optional cooperative-cancellation hook: real CLI
    usage (main()) never sets it and the generator simply runs until the
    process is killed, same as always. Tests set it to get a clean,
    prompt exit (closing the file handle) instead of leaking a thread
    that polls a deleted temp file forever.

    `ready_event` is an optional readiness signal: it is set once the file
    is open and positioned (seeked to EOF when `from_start` is false), i.e.
    the moment after which any newly appended line is guaranteed to be seen.
    Real CLI usage never passes it; a caller driving tail() in a background
    thread (e.g. a test) can wait on it to avoid a startup race where a line
    appended before the seek lands ahead of the read position and is missed."""
    while not path.exists():
        if stop_event is not None and stop_event.is_set():
            return
        print(f"[capture_bridge] waiting for {path} to appear...")
        time.sleep(2)

    with path.open("r", encoding="utf-8", errors="replace") as f:
        if not from_start:
            f.seek(0, 2)  # start at end -- only new events, not old log history
        if ready_event is not None:
            ready_event.set()  # positioned: appends from here on will be seen
        while True:
            if stop_event is not None and stop_event.is_set():
                return
            line = f.readline()
            if line:
                yield line
            else:
                time.sleep(0.5)


def post_event(dashboard_url: str, event: dict):
    body = json.dumps(event).encode("utf-8")
    req = urllib.request.Request(
        dashboard_url, data=body, method="POST",
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=3):
            pass
        print(f"[capture_bridge] delivered event to dashboard: {event['username']}")
    except (urllib.error.URLError, OSError) as e:
        print(f"[capture_bridge] WARNING: could not reach dashboard ({e}); "
              f"event still recorded locally")


def append_event(out_path: Path, event: dict):
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("a", encoding="utf-8") as f:
        f.write(json.dumps(event) + "\n")


def is_duplicate(pair, now, last_pair, last_fire, debounce=DEBOUNCE_SECONDS):
    """True if `pair` is the same credential pair as `last_pair` and it
    fired within `debounce` seconds -- i.e. the log tool (bettercap/
    ettercap) logged the same real request more than once."""
    return pair == last_pair and (now - last_fire) < debounce


def watch(source: Path, out_path: Path, dashboard_url=None, from_start=False,
          stop_event=None, ready_event=None):
    """The actual watch loop: tail `source` forever, and for every real
    credential match (deduped via is_duplicate), record it to `out_path`
    and optionally forward it to `dashboard_url`. Runs until the process
    is killed (or `stop_event` is set) -- pulled out of main() so it can
    be driven directly (e.g. from a test, in a background thread)
    without going through argv/argparse.

    `ready_event` is forwarded to tail(): when set, it fires once the
    tailer is positioned at EOF, so an in-process caller can wait on it
    before appending and avoid a startup race."""
    last_pair = None
    last_fire = 0.0

    print(f"[capture_bridge] watching {source} for a real plaintext POST /login ...")
    if dashboard_url:
        print(f"[capture_bridge] will forward hits to {dashboard_url}")
    print("[capture_bridge] idle -- no fabricated events; only real log matches fire.")

    for line in tail(source, from_start, stop_event, ready_event):
        event = extract_event(line)
        if event is None:
            continue

        pair = (event["username"], event["password"])
        now = time.time()
        if is_duplicate(pair, now, last_pair, last_fire):
            continue  # same credential pair logged twice in quick succession
        last_pair, last_fire = pair, now

        # The captured password is the whole point of the demo, but it belongs
        # in the dashboard's "CREDENTIALS INTERCEPTED" panel (via the event dict
        # below), NOT in console scrollback that ends up in screenshots/logs.
        # Mask it here; the real value still rides in the event to the panel.
        print(f"[capture_bridge] CAPTURED: username={event['username']!r} "
              f"password={_mask(event['password'])} src_ip={event['src_ip']}")
        append_event(out_path, event)
        if dashboard_url:
            post_event(dashboard_url, event)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--source", required=True,
                     help="log file to tail (bettercap events.stream.output, "
                          "ettercap text log, or tshark fields export)")
    ap.add_argument("--dashboard", default=None,
                     help="dashboard ingestion URL, e.g. http://host:9090/api/mitm-events")
    ap.add_argument("--out", default="mitm/events.jsonl",
                     help="local JSON-lines file to append matches to")
    ap.add_argument("--from-start", action="store_true",
                     help="read the whole file, not just new lines (useful for replay)")
    args = ap.parse_args()
    watch(Path(args.source), Path(args.out), args.dashboard, args.from_start)


if __name__ == "__main__":
    main()
