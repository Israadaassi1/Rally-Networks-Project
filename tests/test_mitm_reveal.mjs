// Regression for the MITM "CREDENTIALS INTERCEPTED" reveal in dashboard/app.js.
// The security-relevant guarantee: captured credential strings (username,
// password, src_ip) are attacker-controlled plaintext pulled off the wire by
// capture_bridge.py, so they MUST reach the DOM via textContent, never via an
// el() innerHTML interpolation -- otherwise a captured username like
// <img src=x onerror=...> executes inside the race-control dashboard.
// We assert this at the source level because syncReveal() is DOM-coupled
// (same approach as test_riders_table.mjs).
//   run:  node tests/test_mitm_reveal.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, '..', 'dashboard', 'app.js'), 'utf8');

const fn = src.match(/syncReveal\(\)\s*\{[\s\S]*?\n {2}\},/);
assert.ok(fn, 'could not locate syncReveal() in app.js -- did it move/rename?');
const body = fn[0];

// Every captured field used in the reveal must reach the DOM via textContent.
for (const field of ['e.username', 'e.password', 'e.src_ip']) {
  assert.ok(body.includes(field), `syncReveal no longer reads ${field}`);
}
assert.ok(body.includes('.textContent'), 'syncReveal must set captured values via textContent');

// It must NOT interpolate a captured value into innerHTML -- directly, or via
// el(tag, cls, html) whose 3rd arg is assigned to innerHTML. The event-log
// list row is the one that historically did this (el('div','rl-item', `...${ev.*}`)).
assert.ok(!/innerHTML\s*=\s*`[^`]*\$\{\s*ev?\./.test(body),
  'captured value interpolated into innerHTML -- XSS risk');
assert.ok(!/el\([^)]*,[^)]*,[^)]*\$\{\s*ev?\./.test(body),
  'captured value passed as el() html (innerHTML) arg -- XSS risk');

// Honest states: the armed (no-capture) state must still be handled, so an
// empty feed never fabricates a "CREDENTIALS INTERCEPTED" hit, and a failed
// feed must have a disconnected/down state (never a live indicator off failure).
assert.ok(/armed/i.test(body) && body.includes('evs.length'),
  'syncReveal must keep the armed/empty state (no fabricated capture)');
assert.ok(/down|disconnect/i.test(body),
  'syncReveal must have a disconnected state for an unreachable feed');

// The per-event timeline (renderTimeline) now renders captured fields, so it is
// held to the same no-innerHTML-interpolation bar as syncReveal.
const tl = src.match(/renderTimeline\([^)]*\)\s*\{[\s\S]*?\n {2}\},/);
assert.ok(tl, 'could not locate renderTimeline() in app.js -- did it move/rename?');
const tlBody = tl[0];
for (const field of ['ev.username', 'ev.src_ip', 'ev.timestamp']) {
  assert.ok(tlBody.includes(field), `renderTimeline no longer reads ${field}`);
}
assert.ok(tlBody.includes('.textContent'), 'renderTimeline must set captured values via textContent');
assert.ok(!/innerHTML\s*=\s*`[^`]*\$\{\s*ev?\./.test(tlBody),
  'renderTimeline interpolates a captured value into innerHTML -- XSS risk');
assert.ok(!/el\([^)]*,[^)]*,[^)]*\$\{\s*ev?\./.test(tlBody),
  'renderTimeline passes a captured value as el() html (innerHTML) arg -- XSS risk');

console.log('OK: MITM reveal + timeline escape captured strings, keep armed + disconnected states');
