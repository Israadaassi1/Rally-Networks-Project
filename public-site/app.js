/* Rally Tunisia — public site (GUI 2). Read-only: it talks to the same
   dashboard proxy as the showcase, but only the public-safe routes. No login,
   no admin, no telemetry writes, no MITM/capture data is ever requested here.
   All rendering uses textContent, so API strings can't inject markup.

   Data model (the only fields the backend actually returns, server.py):
     rider = { id:int, name:str, km:number, status:"racing"|"retired" }
   Everything shown is derived from those four fields. No teams, stage times,
   or gaps are invented -- the one derived metric, "km behind", is real
   arithmetic on the leader's km. */
'use strict';

const $ = (s) => document.querySelector(s);
const setText = (sel, v) => { const n = $(sel); if (n) n.textContent = v; };

async function getJSON(url) {
  const r = await fetch(url, { cache: 'no-store' });
  return r.json();
}

/* conn pill: distinguishes site-up (we rendered) from results-feed state. */
function setConn(state) {
  const n = $('#conn');
  const map = { ok: 'results live', offline: 'results feed offline', failed: 'results unavailable', loading: 'connecting…' };
  n.textContent = map[state] || state;
  n.dataset.s = state;
}

/* Single source of truth for a render pass: parse the proxied leaderboard
   response into a board array, or throw/signal so callers pick a state. */
function boardFrom(d) {
  if (d.status_code !== 200) return null;          // reached proxy, backend down
  return (JSON.parse(d.body).leaderboard) || [];
}

function paint(board) {
  renderStandings(board);
  renderFacts(board);
  renderRiders(board);
  setConn('ok');
  setText('#stamp', '· updated ' + new Date().toLocaleTimeString());
}

function showFeed(state) {
  setConn(state);
  const msg = state === 'offline'
    ? 'Results feed is offline. Standings will return shortly.'
    : 'Results are temporarily unavailable.';
  $('#standings-body').replaceChildren(stateRow(msg));
  $('#rider-grid').replaceChildren(stateEl(msg));
  ['#fact-riders', '#fact-leader', '#fact-km', '#fact-field'].forEach((s) => setText(s, '—'));
}

async function refresh() {
  try {
    const board = boardFrom(await getJSON('/api/leaderboard'));
    if (board === null) return showFeed('offline');
    paint(board);
  } catch {
    showFeed('failed');
  }
}

/* ---- event summary (all derived from real fields) ---- */
function renderFacts(board) {
  setText('#fact-riders', board.length || '—');
  const leader = board[0];
  setText('#fact-leader', leader ? `${leader.name} · #${leader.id}` : '—');
  setText('#fact-km', leader && typeof leader.km === 'number' ? `${leader.km} km` : '—');
  const racing = board.filter((r) => r.status === 'racing').length;
  setText('#fact-field', board.length ? `${racing} / ${board.length}` : '—');
}

/* ---- standings: the page's centrepiece ----
   Updates in place by rank so a 5s refresh doesn't rebuild every row (no
   flicker, hover and focus survive). Rows are keyed by position; only
   changed cells are rewritten. */
function renderStandings(board) {
  const body = $('#standings-body');
  if (!board.length) { body.replaceChildren(stateRow('No riders on course yet.')); return; }

  const leaderKm = typeof board[0].km === 'number' ? board[0].km : null;
  // If the body currently holds a state row (or wrong count), rebuild once.
  const existing = [...body.querySelectorAll('tr.row')];
  if (existing.length !== board.length) {
    body.replaceChildren(...board.map((r, i) => standingsRow(r, i, leaderKm)));
    return;
  }
  board.forEach((r, i) => updateRow(existing[i], r, i, leaderKm));
}

function standingsRow(r, i, leaderKm) {
  const tr = document.createElement('tr');
  tr.className = 'row';
  if (i === 0) tr.classList.add('lead');
  tr.append(
    cell('c-rank', String(i + 1)),
    posCell(),
    numCell('c-num', typeof r.km === 'number' ? String(r.km) : '—'),
    numCell('c-gap', gapText(r.km, leaderKm, i)),
    statusTd(r.status),
  );
  updateRow(tr, r, i, leaderKm);
  return tr;
}

/* The driver cell carries name + number; built once, text updated in place. */
function posCell() {
  const td = document.createElement('td');
  td.className = 'c-driver';
  const name = document.createElement('span'); name.className = 'd-name';
  const num = document.createElement('span'); num.className = 'd-num';
  td.append(name, num);
  return td;
}

function updateRow(tr, r, i, leaderKm) {
  tr.classList.toggle('lead', i === 0);
  const [rank, driver, km, gap, status] = tr.children;
  rank.textContent = String(i + 1);
  driver.querySelector('.d-name').textContent = r.name ?? '—';
  driver.querySelector('.d-num').textContent = '#' + (r.id ?? '?');
  km.textContent = typeof r.km === 'number' ? String(r.km) : '—';
  gap.textContent = gapText(r.km, leaderKm, i);
  const badge = status.querySelector('.badge');
  badge.textContent = r.status ?? '—';
  if (r.status) badge.dataset.s = r.status; else delete badge.dataset.s;
}

/* Real arithmetic only: leader shows "—", others show how far back they are
   in km. Never a fabricated time or stage gap. */
function gapText(km, leaderKm, i) {
  if (i === 0) return '—';
  if (typeof km !== 'number' || leaderKm === null) return '—';
  return '+' + (leaderKm - km) + ' km';
}

function renderRiders(board) {
  const grid = $('#rider-grid');
  if (!board.length) { grid.replaceChildren(stateEl('No riders to show yet.')); return; }
  const cards = board.map((r) => {
    const card = document.createElement('article');
    card.className = 'rider-card';
    const num = document.createElement('span'); num.className = 'rnum'; num.textContent = '#' + (r.id ?? '?');
    const h = document.createElement('h3'); h.textContent = r.name ?? 'Unknown rider';
    const meta = document.createElement('p'); meta.className = 'rmeta';
    meta.textContent = `${typeof r.km === 'number' ? r.km : '—'} km`;
    const st = statusEl(r.status, 'rstatus');
    card.append(num, h, meta, st);
    return card;
  });
  grid.replaceChildren(...cards);
}

/* ---- small DOM helpers (all textContent, never innerHTML) ---- */
function cell(cls, text) { const c = document.createElement('td'); if (cls) c.className = cls; if (text != null) c.textContent = text; return c; }
function numCell(cls, text) { return cell(cls, text); }
function statusTd(status) { const c = document.createElement('td'); c.className = 'c-status'; c.append(statusEl(status)); return c; }
function statusEl(status, cls) {
  const s = document.createElement('span');
  s.className = 'badge' + (cls ? ' ' + cls : '');
  s.textContent = status ?? '—';
  if (status) s.dataset.s = status;           // style hook; not color-alone (text present)
  return s;
}
function stateRow(text) { const tr = document.createElement('tr'); const c = cell('state', text); c.colSpan = 5; tr.append(c); return tr; }
function stateEl(text) { const p = document.createElement('p'); p.className = 'state'; p.textContent = text; return p; }

/* ============================ DEMO payment flow ============================
   The checkout posts card details to the race-control server's /pay route in
   PLAINTEXT over HTTP, ON PURPOSE: this is the lab target the MITM attack
   intercepts, exactly like the login demo. No real payment is taken. The form
   validates locally for a friendly UX, but the server re-validates (/pay
   returns 422 on bad input) -- the client check is never trusted alone.

   Why :8080 directly (not the /api proxy): the proxy is 404'd in public mode,
   and the whole teaching point is that the card data crosses the wire to the
   backend where the attacker is positioned. The server sends CORS for /pay. */

/* The backend lives on the same host as this site, port 8080. In the lab the
   client reaches it by the server's LAN IP; on a single laptop it's localhost.
   Derived from the page's own hostname so nothing is hardcoded to one machine. */
const PAY_ENDPOINT = `${location.protocol}//${location.hostname}:8080/pay`;

function ticketAmount() {
  const sel = document.querySelector('input[name="ticket"]:checked');
  return sel ? Number(sel.value) : 40;
}

function refreshSummary() {
  const amt = ticketAmount();
  setText('#sum-subtotal', amt + ' TND');
  setText('#sum-total', amt + ' TND');
  setText('#pay-amount', amt + ' TND');
}

/* Local validation -- mirrors server.py _validate_payment so the user sees a
   clear inline error before a round-trip. The server is still the authority. */
function luhnOk(digits) {
  if (!/^\d{12,19}$/.test(digits)) return false;
  let sum = 0, alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (alt) { d *= 2; if (d > 9) d -= 9; }
    sum += d; alt = !alt;
  }
  return sum % 10 === 0;
}

function validatePayment(v) {
  const errs = {};
  if (v.cardholder.trim().length < 2) errs.name = 'Enter the name on the card.';
  if (!luhnOk(v.card_number.replace(/\s/g, ''))) errs.card = 'That card number is not valid.';
  if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(v.expiry.trim())) errs.exp = 'Use MM/YY (e.g. 12/28).';
  if (!/^\d{3,4}$/.test(v.cvv.trim())) errs.cvv = 'CVV is 3 or 4 digits.';
  return errs;
}

function showFieldErrors(errs) {
  setText('#err-name', errs.name || '');
  setText('#err-card', errs.card || '');
  setText('#err-exp', errs.exp || '');
  setText('#err-cvv', errs.cvv || '');
  [['#pf-name', errs.name], ['#pf-card', errs.card], ['#pf-exp', errs.exp], ['#pf-cvv', errs.cvv]]
    .forEach(([sel, e]) => { const n = $(sel); if (n) n.setAttribute('aria-invalid', e ? 'true' : 'false'); });
}

function setPayState(state, msg) {
  const form = $('#pay-form'), btn = $('#pay-btn'), status = $('#pay-status');
  if (!form) return;
  form.dataset.state = state;                 // idle | loading | success | failed
  btn.disabled = (state === 'loading' || state === 'success');
  status.dataset.s = state;
  status.textContent = msg || '';
}

async function submitPayment(e) {
  e.preventDefault();
  const v = {
    cardholder: $('#pf-name').value,
    card_number: $('#pf-card').value,
    expiry: $('#pf-exp').value,
    cvv: $('#pf-cvv').value,
    amount: ticketAmount(),
  };
  const errs = validatePayment(v);
  showFieldErrors(errs);
  if (Object.keys(errs).length) {
    setPayState('failed', 'Please fix the highlighted fields.');
    const first = $('#pf-name[aria-invalid="true"], #pf-card[aria-invalid="true"], #pf-exp[aria-invalid="true"], #pf-cvv[aria-invalid="true"]');
    if (first) first.focus();
    return;
  }

  setPayState('loading', 'Contacting payment server…');
  try {
    const r = await fetch(PAY_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(v),               // plaintext on the wire -- the demo's point
    });
    const data = await r.json().catch(() => ({}));
    if (r.ok && data.paid) {
      // Honest success: show the server's own reference, never claim more.
      setPayState('success',
        `Payment confirmed (DEMO). Reference ${data.reference}, ` +
        `${data.amount} ${data.currency}, card ending ${data.card_last4}. No real charge was made.`);
    } else {
      // 422 (bad input the client missed) or any non-paid response: report it.
      setPayState('failed', data.error
        ? `Payment declined: ${data.error}`
        : `Payment failed (server returned ${r.status}).`);
    }
  } catch {
    // Network/CORS/backend-down -- never pretend it succeeded.
    setPayState('failed',
      'Could not reach the payment server. Is the race-control backend running on :8080?');
  }
}

function initPayment() {
  const form = $('#pay-form');
  if (!form) return;
  document.querySelectorAll('input[name="ticket"]').forEach((el) =>
    el.addEventListener('change', () => { refreshSummary(); if (form.dataset.state) setPayState('idle', ''); }));
  form.addEventListener('submit', submitPayment);
  refreshSummary();
  setPayState('idle', '');
}

async function boot() {
  setConn('loading');
  initPayment();
  // one leaderboard read drives standings, facts, and the rider grid -- no
  // per-rider fetch storm (the leaderboard already carries every rider).
  await refresh();
  // Light refresh so standings stay current during a stage, without hammering.
  // refresh() updates rows in place, so this does not flicker or drop hover.
  setInterval(refresh, 5000);
}

document.addEventListener('DOMContentLoaded', boot);
