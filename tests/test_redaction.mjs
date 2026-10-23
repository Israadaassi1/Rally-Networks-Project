// Regression: the response inspector must never display a sensitive value
// (auth token, password) while preserving status and non-sensitive fields.
// Runs the REAL redactSensitive() out of dashboard/app.js (extracted by source,
// so a change there is actually tested) under plain Node -- no browser, no deps.
//   run:  node tests/test_redaction.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, '..', 'dashboard', 'app.js'), 'utf8');

// Pull out the SENSITIVE_KEYS const + redactSensitive function verbatim.
const keys = src.match(/const SENSITIVE_KEYS =[\s\S]*?;/);
const fn = src.match(/function redactSensitive\(obj\)\s*\{[\s\S]*?\n\}/);
assert.ok(keys && fn, 'could not locate redactSensitive in app.js -- did it move/rename?');
const redactSensitive = new Function(`${keys[0]}\n${fn[0]}\nreturn redactSensitive;`)();

// A real /login 200 body: token must be gone, role must stay.
const login = redactSensitive({ token: 'token-official', role: 'admin' });
assert.ok(!JSON.stringify(login).includes('token-official'), 'auth token leaked to inspector');
assert.equal(login.role, 'admin', 'non-sensitive role field was dropped');

// Nested + password + a kept numeric field.
const nested = redactSensitive({ data: { password: 'rally2026' }, km: 222 });
assert.ok(!JSON.stringify(nested).includes('rally2026'), 'password leaked to inspector');
assert.equal(nested.km, 222, 'non-sensitive km field was dropped');

// Case-insensitive key match, array passthrough.
assert.ok(!JSON.stringify(redactSensitive({ Authorization: 'Bearer x' })).includes('Bearer x'));
assert.deepEqual(redactSensitive([{ token: 't' }, 1]), [{ token: '••• redacted •••' }, 1]);

console.log('OK: redactSensitive hides token/password, keeps status-relevant fields');
