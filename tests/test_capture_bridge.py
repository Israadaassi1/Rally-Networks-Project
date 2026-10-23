"""
Tests for mitm/capture_bridge.py: the pure logic (extract_event(),
is_duplicate()) plus an end-to-end test of watch() -- the actual
tail-a-real-file-and-forward-real-matches loop main() drives, run here
directly (bypassing argv) in a background thread against a real temp file
and a real receiving HTTP server.
"""
import http.server
import json
import shutil
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from helpers import LiveServer, load_module  # noqa: E402

cb = load_module("capture_bridge", "mitm/capture_bridge.py")


class TestMask(unittest.TestCase):
    """The console/log mask: a captured secret must never be printed verbatim.
    The real value still rides in the event dict to the dashboard panel (tested
    in TestWatchEndToEnd); this guards the *logging* path."""

    def test_mask_hides_value_but_confirms_length(self):
        self.assertEqual(cb._mask("rally2026"), "•••(9 chars)")
        self.assertNotIn("rally2026", cb._mask("rally2026"))

    def test_mask_handles_empty(self):
        self.assertEqual(cb._mask(""), "•••(empty)")


class TestExtractEvent(unittest.TestCase):

    def test_matches_bettercap_style_line_with_src_ip(self):
        line = ('[17:05:08] [http.sniffer] 192.168.100.101 > POST /login '
                '{"username":"official","password":"rally2026"}')
        event = cb.extract_event(line)
        self.assertIsNotNone(event)
        self.assertEqual(event["username"], "official")
        self.assertEqual(event["password"], "rally2026")
        self.assertEqual(event["src_ip"], "192.168.100.101")

    def test_matches_regardless_of_field_order(self):
        line = '{"password":"bike7","username":"rider7"}'
        event = cb.extract_event(line)
        self.assertIsNotNone(event)
        self.assertEqual(event["username"], "rider7")
        self.assertEqual(event["password"], "bike7")

    def test_no_src_ip_in_line_gives_none_not_a_crash(self):
        line = '{"username":"official","password":"rally2026"}'
        event = cb.extract_event(line)
        self.assertIsNotNone(event)
        self.assertIsNone(event["src_ip"])

    def test_plain_noise_line_does_not_match(self):
        self.assertIsNone(cb.extract_event("some bettercap startup noise"))
        self.assertIsNone(cb.extract_event("arp.spoof started on 192.168.100.101"))

    def test_only_username_present_does_not_match(self):
        # a partial/truncated log line must never fire a half-real event
        self.assertIsNone(cb.extract_event('{"username":"official"}'))

    def test_only_password_present_does_not_match(self):
        self.assertIsNone(cb.extract_event('{"password":"rally2026"}'))

    def test_raw_field_is_truncated_and_stripped(self):
        line = "  " + ("x" * 500) + '{"username":"a","password":"b"}'
        event = cb.extract_event(line)
        self.assertLessEqual(len(event["raw"]), 300)
        self.assertEqual(event["raw"], line.strip()[:300])

    def test_timestamp_is_iso8601_utc(self):
        event = cb.extract_event('{"username":"a","password":"b"}')
        # must parse back cleanly as an ISO timestamp
        from datetime import datetime
        datetime.fromisoformat(event["timestamp"])


class TestIsDuplicate(unittest.TestCase):

    def test_same_pair_within_debounce_window_is_duplicate(self):
        self.assertTrue(cb.is_duplicate(("a", "b"), now=100.0, last_pair=("a", "b"),
                                         last_fire=98.0, debounce=5))

    def test_same_pair_after_debounce_window_is_not_duplicate(self):
        self.assertFalse(cb.is_duplicate(("a", "b"), now=110.0, last_pair=("a", "b"),
                                          last_fire=98.0, debounce=5))

    def test_different_pair_is_never_a_duplicate(self):
        self.assertFalse(cb.is_duplicate(("a", "b"), now=100.0, last_pair=("x", "y"),
                                          last_fire=99.9, debounce=5))

    def test_no_prior_pair_is_not_a_duplicate(self):
        self.assertFalse(cb.is_duplicate(("a", "b"), now=100.0, last_pair=None,
                                          last_fire=0.0, debounce=5))


class _ReceivedEvents:
    """Thread-safe collector the fake dashboard receiver below appends
    into, so the test can poll it from the main thread."""
    def __init__(self):
        self.lock = threading.Lock()
        self.items = []

    def add(self, item):
        with self.lock:
            self.items.append(item)

    def snapshot(self):
        with self.lock:
            return list(self.items)


def _make_receiver_handler(received: _ReceivedEvents):
    class ReceiverHandler(http.server.BaseHTTPRequestHandler):
        def do_POST(self):
            length = int(self.headers.get("Content-Length", 0))
            body = self.rfile.read(length) if length else b""
            received.add(json.loads(body))
            self.send_response(200)
            self.end_headers()

        def log_message(self, *args):
            pass  # keep test output quiet

    return ReceiverHandler


def _wait_until(predicate, timeout=12, interval=0.1):
    # 12s, not the "should only need a second" that watch()'s own 0.5s
    # poll interval implies: on this dev machine, a burst of local socket
    # activity occasionally makes everything on the loopback interface
    # sluggish for a few seconds (see the retry note in tests/helpers.py).
    # A real regression (watch() never firing at all) still times out and
    # fails -- this just stops a slow-but-working system from reading as
    # a failure.
    deadline = time.time() + timeout
    while time.time() < deadline:
        if predicate():
            return True
        time.sleep(interval)
    return False


class TestWatchEndToEnd(unittest.TestCase):
    """Drives the real watch() loop (what main() calls) against a real
    file and a real HTTP receiver -- no mocking of capture_bridge itself.
    The watch() thread is a daemon: it's a `tail -f`-style infinite loop
    by design (main() only ever exits via Ctrl-C in real use), so the
    test lets it run for the few hundred ms it needs and then abandons
    it; the process exits normally when the test run ends."""

    def setUp(self):
        self.tmpdir = tempfile.mkdtemp()
        self.log_path = Path(self.tmpdir) / "capture.log"
        self.out_path = Path(self.tmpdir) / "events.jsonl"
        self.log_path.touch()  # exists but empty -- watch() should not wait on this

        self.received = _ReceivedEvents()
        self.receiver = LiveServer(http.server.ThreadingHTTPServer,
                                    _make_receiver_handler(self.received))
        self.receiver.__enter__()

        # watch() is a `tail -f` by design -- real CLI usage only ever
        # stops it via Ctrl-C/process kill. In-process, that would leak a
        # thread holding the log file open for the rest of the test run
        # (and on Windows, block deleting tmpdir). stop_event gives the
        # test a clean way to end it before tearDown continues.
        self.stop_event = threading.Event()
        # ready_event fires once tail() has opened the log and seeked to EOF.
        # Waiting on it here closes a startup race: without it, a test could
        # append its credential line before the tailer finishes seeking, so
        # the line lands ahead of the read position and is never seen --
        # which showed up as flaky timeouts only under full-suite load, when
        # thread startup is slow enough to lose the race.
        self.ready_event = threading.Event()
        self.watch_thread = threading.Thread(
            target=cb.watch,
            args=(self.log_path, self.out_path, f"http://{self.receiver.address}/"),
            kwargs={"stop_event": self.stop_event, "ready_event": self.ready_event},
            daemon=True,
        )
        self.watch_thread.start()
        if not self.ready_event.wait(timeout=10):
            self.fail("capture_bridge.watch() never became ready (tailer did "
                      "not reach EOF) -- a real hang, not the old flake")

    def tearDown(self):
        self.stop_event.set()
        self.watch_thread.join(timeout=3)
        self.receiver.__exit__()
        shutil.rmtree(self.tmpdir, ignore_errors=True)

    def _append_line(self, line):
        with self.log_path.open("a", encoding="utf-8") as f:
            f.write(line + "\n")

    def test_real_capture_line_is_forwarded_to_dashboard_and_recorded(self):
        self._append_line(
            '[http.sniffer] 192.168.100.101 > POST /login '
            '{"username":"official","password":"rally2026"}'
        )
        ok = _wait_until(lambda: len(self.received.snapshot()) >= 1)
        self.assertTrue(ok, "watch() never forwarded the real capture in time")

        event = self.received.snapshot()[0]
        self.assertEqual(event["username"], "official")
        self.assertEqual(event["password"], "rally2026")
        self.assertEqual(event["src_ip"], "192.168.100.101")

        # and it's durably recorded locally too, not just forwarded
        ok = _wait_until(lambda: self.out_path.exists() and self.out_path.read_text().strip())
        self.assertTrue(ok, "watch() never wrote the local events.jsonl")
        recorded = json.loads(self.out_path.read_text().strip().splitlines()[0])
        self.assertEqual(recorded["username"], "official")

    def test_captured_password_is_not_printed_to_console(self):
        # Phase 2.3: redact at the point the log is generated, not only in the
        # frontend. The raw password must never hit stdout, but the event that
        # reaches the dashboard must still carry it (that's the demonstrated
        # attack). Collect every print() line the bridge emits and check both.
        import builtins
        lines, real_print = [], builtins.print
        builtins.print = lambda *a, **k: lines.append(" ".join(str(x) for x in a))
        try:
            self._append_line(
                '[http.sniffer] 192.168.100.101 > POST /login '
                '{"username":"official","password":"supersecret99"}')
            ok = _wait_until(lambda: len(self.received.snapshot()) >= 1)
        finally:
            builtins.print = real_print
        self.assertTrue(ok, "watch() never forwarded the capture")
        console = "\n".join(lines)
        self.assertNotIn("supersecret99", console,
                          "raw password leaked into console/log output")
        self.assertIn("CAPTURED", console)  # it did log the capture, just masked
        # the event itself still carries the real secret for the dashboard panel
        self.assertEqual(self.received.snapshot()[0]["password"], "supersecret99")

    def test_noise_lines_never_produce_an_event(self):
        self._append_line("bettercap starting up")
        self._append_line("arp.spoof: targeting 192.168.100.101")
        time.sleep(1)  # give watch() every chance to (wrongly) fire
        self.assertEqual(self.received.snapshot(), [])
        self.assertFalse(self.out_path.exists(), "noise lines must never create events.jsonl")

    def test_repeated_identical_capture_is_debounced_to_one_forward(self):
        line = '{"username":"official","password":"rally2026"}'
        self._append_line(line)
        ok = _wait_until(lambda: len(self.received.snapshot()) >= 1)
        self.assertTrue(ok)
        self._append_line(line)  # the exact same real request logged twice
        time.sleep(1)
        self.assertEqual(len(self.received.snapshot()), 1,
                          "a duplicate log line within the debounce window "
                          "should not fire a second CREDENTIALS INTERCEPTED event")


if __name__ == "__main__":
    unittest.main()
