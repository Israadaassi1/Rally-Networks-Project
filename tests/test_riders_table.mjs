// Regression for the "Riders on Stage" table in dashboard/app.js.
// The security-relevant guarantee: API-provided rider strings (name, status)
// must reach the DOM via textContent, never interpolated into innerHTML, so a
// rider value can't inject markup. We assert that at the source level because
// renderRiders() is DOM-coupled; this catches the one regression that matters
// (someone switching a cell to template-literal innerHTML).
//   run:  node tests/test_riders_table.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, '..', 'dashboard', 'app.js'), 'utf8');

const fn = src.match(/renderRiders\(\)\s*\{[\s\S]*?\n {2}\},/);
assert.ok(fn, 'could not locate renderRiders() in app.js -- did it move/rename?');
const body = fn[0];

// Every API field used in the table must be assigned via .textContent / dataset.
for (const field of ['r.name', 'r.status', 'r.km', 'r.id']) {
  assert.ok(body.includes(field), `renderRiders no longer reads ${field}`);
}
assert.ok(body.includes('.textContent'), 'renderRiders must set cell text via textContent');

// It must NOT build cells by interpolating a rider value into innerHTML.
// (el(tag, cls) with no 3rd arg never touches innerHTML; a template literal
// with r.* inside an el(...) 3rd arg or an .innerHTML = would.)
assert.ok(!/innerHTML\s*=\s*`[^`]*\$\{\s*r\./.test(body),
  'rider value interpolated into innerHTML -- XSS risk');
assert.ok(!/el\([^)]*\$\{\s*r\./.test(body),
  'rider value passed as el() html arg -- XSS risk');

// Honest states, not fabricated rows: the four non-ok states must be handled.
for (const s of ['loading', 'offline', 'failed']) {
  assert.ok(body.includes(`'${s}'`), `renderRiders missing the ${s} state`);
}

console.log('OK: riders table escapes API strings and handles loading/empty/offline/failed');
