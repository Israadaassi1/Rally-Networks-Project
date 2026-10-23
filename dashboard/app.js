/* =====================================================================
   RALLY RACE-CONTROL — presentation layer (vanilla, zero dependencies)

   THE ONE RULE: this UI renders REAL traffic only. Every status code comes
   from the real race-control server through dashboard/server.py's proxy.
   The "CREDENTIALS INTERCEPTED" panel lights up ONLY when the real
   capture_bridge.py has posted a genuine captured login to /api/mitm-events.
   Nothing here is faked, hardcoded, or simulated as evidence. The MITM
   before/during/fix toggles are a presenter-driven *visualization* of the
   real attack you run live — clearly labelled as such — never a fake packet.
   ===================================================================== */
'use strict';

const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
const pad = n => String(n).padStart(2, '0');
const fam = code => code === 0 ? '0' : String(code)[0];

/* ---------------------------------------------------------------- state */
const state = {
  server: '127.0.0.1:8080',    // seeded from /api/config at boot; ?hq= overrides
  health: { code: null, body: null },      // live /health
  riders: [],                               // live /leaderboard
  ridersStatus: 'loading',                  // loading | ok | offline | failed
  events: [],                               // real MITM captures (from bridge)
  eventsStatus: 'loading',                  // loading | ok | offline | failed
  seenCodes: new Set(),                     // graded codes actually fired live
  page: 'stage',                            // id of the currently-mounted live module (if any)
  slide: 0,                                 // current slide index in the deck
  mitmState: 'before',
};
const GRADED = ['200', '400', '401', '403', '404', '405', '500'];

/* ---------------------------------------------------------------- data */
function base() { return `?server=${encodeURIComponent(state.server)}`; }

async function getJSON(url) {
  const r = await fetch(url, { cache: 'no-store' });
  return r.json();
}

async function pollHealth() {
  try {
    const d = await getJSON('/api/health' + base());
    state.health.code = d.status_code;
    state.health.body = d.body;
  } catch { state.health.code = 0; state.health.body = 'dashboard proxy unreachable'; }
  renderHealthEverywhere();
}

async function pollLeaderboard() {
  try {
    const d = await getJSON('/api/leaderboard' + base());
    if (d.status_code === 200) {
      const parsed = JSON.parse(d.body);
      state.riders = parsed.leaderboard || [];   // already km-desc from the API
      state.ridersStatus = 'ok';
    } else {
      // reached the proxy but the backend is down (status_code 0) or errored:
      // keep last-known riders, but mark offline so the table says so honestly.
      state.ridersStatus = 'offline';
    }
  } catch { state.ridersStatus = 'failed'; }  // dashboard proxy itself unreachable
  if (state.page === 'stage') hero.syncRiders();
  if (state.page === 'console') consolePage.renderRiders();
  if (state.page === 'briefing') { /* static */ }
}

let _eventsInFlight = false;   // drop overlapping polls so a slow feed can't stack
async function pollEvents() {
  if (_eventsInFlight) return;
  _eventsInFlight = true;
  try {
    const d = await getJSON('/api/mitm-events');
    // The proxy answered. A non-array `events` means a malformed feed; treat the
    // request as reachable but keep the last-known list rather than wiping it.
    if (Array.isArray(d.events)) state.events = d.events;
    state.eventsStatus = 'ok';
  } catch {
    // The dashboard itself is unreachable. Keep the last-known events (so a prior
    // real capture stays visible as history) but mark the feed disconnected so
    // the tab never shows a live indicator off a failed request.
    state.eventsStatus = 'failed';
  } finally {
    _eventsInFlight = false;
  }
  if (state.page === 'mitm') mitmPage.syncReveal();
  updateTier();
}

async function trigger(id) {
  const r = await fetch('/api/trigger' + base(), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
  });
  return r.json();   // {label, method, path, status_code, body}
}

/* Parameterized project API call (rider lookup / telemetry / login / crash),
   through the dashboard's /api/call allowlisted-op proxy. Returns the real
   {op, method, path, status_code, body}. A 10s abort guards a hung request so
   the inspector can show an honest timeout instead of spinning forever. */
async function call(op, params = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const r = await fetch('/api/call' + base(), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ op, ...params }), signal: ctrl.signal,
    });
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

/* Redact sensitive values out of a parsed response object before it is shown
   or logged. Keeps the key visible (so the jury sees a token WAS issued) but
   masks the value. The MITM Theatre's captured-credential panel is the ONE
   deliberate place a secret is shown -- that's the demonstrated attack, and it
   does not go through here. */
const SENSITIVE_KEYS = /^(token|password|secret|authorization|auth)$/i;
function redactSensitive(obj) {
  if (Array.isArray(obj)) return obj.map(redactSensitive);
  if (obj && typeof obj === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = SENSITIVE_KEYS.test(k) ? '••• redacted •••' : redactSensitive(v);
    }
    return out;
  }
  return obj;
}

/* ---------------------------------------------------------------- tier */
/* Honest tier: reflects what the jury has actually SEEN happen live.
   OFFLINE  — /health is down (no signal)
   PASS     — server up
   GOOD     — server up + >=3 distinct graded status codes fired live
   PRESTIGIOUS — server up + all 7 graded codes fired live             */
function tierOf() {
  if (state.health.code !== 200) return state.health.code === null ? 'unknown' : 'offline';
  const seen = GRADED.filter(c => state.seenCodes.has(c)).length;
  if (seen >= GRADED.length) return 'prestigious';
  if (seen >= 3) return 'good';
  return 'pass';
}
function updateTier() {
  const t = tierOf();
  const badge = $('#tier-badge'), val = $('#tier-value');
  badge.dataset.tier = t;
  val.textContent = { unknown: '—', offline: 'OFFLINE', pass: 'PASS', good: 'GOOD', prestigious: 'PRESTIGIOUS' }[t];
}

function renderHealthEverywhere() {
  const up = state.health.code === 200;
  const pill = $('#server-pill');
  pill.className = 'pill ' + (state.health.code === null ? 'pill--unknown' : up ? 'pill--up' : 'pill--down');
  pill.textContent = state.health.code === null ? 'SCANNING' : up ? 'HQ ONLINE' : 'NO SIGNAL';
  const rs = $('#rail-status');
  rs.className = 'rail-status ' + (state.health.code === null ? 'rail-status--unknown' : up ? 'rail-status--up' : 'rail-status--down');
  rs.textContent = up ? '● LINK' : state.health.code === null ? '● ····' : '● DOWN';
  updateTier();
  if (state.page === 'topology') topologyPage.syncHealth();
  if (state.page === 'stage') hero.healthGlow = up;
}

/* =================================================================== DECK
   The whole app is one keyboard-driven keynote. SLIDES is an ordered list;
   each slide names a section label and a mount() returning the slide root.
   A slide may be a LIVE application module (hero/console/topology/mitm —
   reused verbatim, with mount/unmount lifecycle + live polling) or a
   content slide built from the real project. Nav never reloads the page;
   one crossfade swap per move, no duplicate handlers (modules unmount).
   SLIDES is populated after the module + content-slide definitions below. */
const SLIDES = [];
const stageEl = $('#deck-stage');
let _current = null;   // the module/renderer whose unmount() we must call on leave

function goto(i, { push = true } = {}) {
  i = Math.max(0, Math.min(SLIDES.length - 1, i));   // clamp: no wrap past first/last
  if (i === state.slide && _current) return;
  const slide = SLIDES[i];
  const run = () => {
    if (_current && _current.unmount) _current.unmount();
    state.slide = i;
    state.page = slide.live || '__content__';   // live modules read this in pollers
    document.body.dataset.slide = String(i);
    stageEl.innerHTML = '';
    const mod = slide.mod || slide;
    stageEl.appendChild(mod.mount());
    _current = mod;
    syncChrome(slide);
    stageEl.focus({ preventScroll: true });
  };
  if (push) history.replaceState(null, '', '#' + i);
  if (!REDUCED && document.startViewTransition) document.startViewTransition(run);
  else run();
}
const next = () => goto(state.slide + 1);
const prev = () => goto(state.slide - 1);

function syncChrome(slide) {
  $('#deck-section').textContent = slide.section;
  $('#deck-cur').textContent = String(state.slide + 1);
  $('#deck-total').textContent = String(SLIDES.length);
  $('#deck-bar').style.width = (SLIDES.length < 2 ? 100 : (state.slide / (SLIDES.length - 1)) * 100) + '%';
  $('#nav-prev').disabled = state.slide === 0;
  $('#nav-next').disabled = state.slide === SLIDES.length - 1;
}

/* ============================================================== LIGHTBOX
   Opens an evidence/Wireshark image at full size. Esc (or click) closes. */
const lightbox = {
  open(src, cap) {
    const box = $('#lightbox'), img = $('#lightbox-img');
    img.src = src; img.alt = cap || 'Evidence screenshot';
    $('#lightbox-cap').textContent = cap || '';
    box.hidden = false; document.body.classList.add('lb-open');
  },
  close() {
    const box = $('#lightbox');
    box.hidden = true; $('#lightbox-img').src = ''; document.body.classList.remove('lb-open');
  },
  get isOpen() { return !$('#lightbox').hidden; },
};

/* ================================================================ TOAST */
let toastT;
function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms);
}

/* ================================================================ CLOCK */
function tickClock() {
  const d = new Date();
  $('#hud-clock').textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/* =====================================================================
   PAGE 1 — STAGE : Canvas 2D dune hero (parallax dunes, dusk sky, an
   ORIGINAL rally rider cresting a dune w/ dust, floating packet chevrons).
   Light, reliable, degrades on reduced motion to a static frame.
   ===================================================================== */
const hero = {
  canvas: null, ctx: null, raf: null, t: 0, healthGlow: false, riderCount: 1,
  dpr: Math.min(window.devicePixelRatio || 1, 2),
  dust: [],
  mount() {
    const page = el('div', 'page'); this.root = page;
    const cv = el('canvas'); cv.id = 'stage-canvas';
    page.appendChild(cv);

    const ov = el('div', 'stage-overlay');
    ov.innerHTML = `
      <div class="hero-badge-row">
        <span class="chip live">LIVE TELEMETRY</span>
        <span class="chip" id="hero-tier-chip">GRADE —</span>
      </div>
      <div class="hero-kicker">STAGE 07 · TUNISIAN SAHARA · DUSK</div>
      <h1 class="hero-title">THE FIELD,<br><span class="hl">LIVE</span></h1>
      <div class="hero-row">
        <div class="hero-stat"><span class="k">TEAM</span><span class="v">CHEVRON / 44</span></div>
        <div class="hero-stat"><span class="k">HQ LINK</span><span class="v lead" id="hero-link">· · ·</span></div>
        <div class="hero-stat"><span class="k">RIDERS ON STAGE</span><span class="v" id="hero-riders">0</span></div>
        <div class="hero-stat"><span class="k">LOCAL TIME</span><span class="v" id="hero-clock">--:--</span></div>
      </div>`;
    page.appendChild(ov);

    this.canvas = cv; this.ctx = cv.getContext('2d');
    this.resize(); this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    // During a View Transition the canvas can measure 0×0 while the transition
    // snapshot is up (rAF is frozen then, so retry on timers, which are not).
    [0, 60, 180, 360].forEach(ms => setTimeout(() => { if (this.canvas) this.resize(); }, ms));
    this.syncRiders();
    this._clockI = setInterval(() => this.updateOverlay(), 1000);
    this.updateOverlay();
    if (REDUCED) this.draw(0); else this.loop();
    return page;
  },
  unmount() {
    cancelAnimationFrame(this.raf); this.raf = null;
    clearInterval(this._clockI);
    window.removeEventListener('resize', this._onResize);
  },
  updateOverlay() {
    const r = this.root; if (!r) return;
    const up = state.health.code === 200;
    const link = $('#hero-link', r); if (link) link.textContent = up ? 'CLEAN' : state.health.code === null ? '· · ·' : 'NO SIGNAL';
    if (link) link.style.color = up ? 'var(--green)' : 'var(--red)';
    const rc = $('#hero-riders', r); if (rc) rc.textContent = state.riders.length;
    const hc = $('#hero-clock', r); if (hc) { const d = new Date(); hc.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
    const tc = $('#hero-tier-chip', r); if (tc) tc.textContent = 'GRADE ' + ($('#tier-value').textContent || '—');
  },
  syncRiders() {
    this.riderCount = Math.max(1, Math.min(3, state.riders.filter(r => r.status === 'racing').length || 1));
    this.updateOverlay();
  },
  resize() {
    let r = this.canvas.getBoundingClientRect();
    // Fall back to the slide box if the canvas hasn't been laid out yet (0×0).
    if (!r.width || !r.height) { const p = this.root && this.root.getBoundingClientRect(); if (p && p.width && p.height) r = p; else return; }
    this.canvas.width = r.width * this.dpr; this.canvas.height = r.height * this.dpr;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.W = r.width; this.H = r.height;
    if (REDUCED) this.draw(0);
  },
  loop() { if (!this.W) this.resize(); this.t += 1; this.draw(this.t); this.raf = requestAnimationFrame(() => this.loop()); },
  draw(t) {
    const { ctx, W, H } = this; if (!W) return;
    // --- dusk sky: ink -> deep bordeaux low glow (cover palette) ---
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0b0a0c'); sky.addColorStop(0.5, '#1a0a0e'); sky.addColorStop(1, '#2a0a10');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    // low dusk sun glow: warm gold core bleeding into signal red, on the horizon
    const sunX = W * 0.72, sunY = H * 0.58;
    const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, W * 0.5);
    glow.addColorStop(0, 'rgba(230,180,80,0.42)'); glow.addColorStop(0.35, 'rgba(225,6,0,0.22)'); glow.addColorStop(1, 'rgba(225,6,0,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(230,180,80,0.85)';
    ctx.beginPath(); ctx.arc(sunX, sunY, 30, 0, Math.PI * 2); ctx.fill();

    // --- parallax dune bands (back->front). Warm sand lit by the dusk sun,
    //     stepping down to ink at the foot so the overlay text stays readable. ---
    const bands = [
      { base: 0.60, amp: 18, col: '#5a4330', spd: 0.15, ph: 0 },
      { base: 0.70, amp: 26, col: '#c19a6b', spd: 0.28, ph: 1.6 },
      { base: 0.82, amp: 34, col: '#7a5c3e', spd: 0.45, ph: 3.1 },
      { base: 0.95, amp: 40, col: '#1a140e', spd: 0.7,  ph: 4.4 },
    ];
    const tt = t * 0.006;
    bands.forEach(b => {
      ctx.fillStyle = b.col; ctx.beginPath(); ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 8) {
        const y = H * b.base + Math.sin(x * 0.006 + b.ph + tt * b.spd) * b.amp
                + Math.sin(x * 0.013 + b.ph) * (b.amp * 0.4);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    });

    // --- rider(s) cresting the 2nd dune ---
    const creX = W * 0.30;
    const creY = H * 0.72 + Math.sin(creX * 0.006 + 1.6 + tt * 0.28) * 26;
    for (let i = 0; i < this.riderCount; i++) {
      this.drawRider(creX - i * 120, creY - i * 10, t, i);
    }

    // --- floating packet chevrons (data moving toward HQ) ---
    ctx.strokeStyle = 'rgba(244,241,234,0.5)'; ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const p = ((t * 0.004 * (REDUCED ? 0 : 1)) + i / 5) % 1;
      const x = W * 0.34 + p * (W * 0.34), y = H * 0.4 - p * (H * 0.18) + Math.sin(t * 0.04 + i) * 4;
      const s = 7;
      ctx.globalAlpha = 0.25 + 0.5 * Math.sin(p * Math.PI);
      ctx.strokeStyle = i % 2 ? 'rgba(225,6,0,0.8)' : 'rgba(216,195,165,0.7)';
      ctx.beginPath(); ctx.moveTo(x - s, y - s); ctx.lineTo(x, y); ctx.lineTo(x - s, y + s); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // vignette
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.9);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  },
  drawRider(x, y, t, idx) {
    const ctx = this.ctx;
    // dust kicked up behind the rear wheel
    if (!REDUCED) {
      if (t % 2 === 0) this.dust.push({ x: x - 26, y: y + 2, vx: -0.6 - Math.random(), vy: -0.3 - Math.random() * 0.8, life: 1, r: 2 + Math.random() * 3 });
      this.dust = this.dust.filter(d => d.life > 0);
      this.dust.forEach(d => { d.x += d.vx; d.y += d.vy; d.vy += 0.01; d.life -= 0.018; d.r += 0.25;
        ctx.fillStyle = `rgba(216,195,165,${d.life * 0.35})`;
        ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill(); });
    }
    // bike + rider silhouette (original geometric livery, red/black/bone)
    ctx.save(); ctx.translate(x, y);
    const lean = Math.sin(t * 0.03 + idx) * 0.04;
    ctx.rotate(-0.06 + lean);
    // wheels
    ctx.fillStyle = '#0a0a0b';
    for (const wx of [-22, 22]) { ctx.beginPath(); ctx.arc(wx, 0, 11, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 2; ctx.stroke(); }
    // body / tank
    ctx.fillStyle = idx === 0 ? '#E10600' : '#1c160f';
    ctx.beginPath(); ctx.moveTo(-20, -2); ctx.lineTo(16, -4); ctx.lineTo(22, 0); ctx.lineTo(-18, 2); ctx.closePath(); ctx.fill();
    // front fairing
    ctx.fillStyle = '#F4F1EA'; ctx.beginPath(); ctx.moveTo(16, -4); ctx.lineTo(28, -8); ctx.lineTo(24, 2); ctx.closePath(); ctx.fill();
    // rider
    ctx.fillStyle = '#121212';
    ctx.beginPath(); ctx.moveTo(-10, -2); ctx.quadraticCurveTo(-2, -24, 8, -16); ctx.lineTo(4, -4); ctx.closePath(); ctx.fill();
    // helmet
    ctx.fillStyle = idx === 0 ? '#F4F1EA' : '#E10600';
    ctx.beginPath(); ctx.arc(2, -22, 6, 0, Math.PI * 2); ctx.fill();
    // number plate accent
    ctx.fillStyle = '#E10600'; ctx.fillRect(-20, -6, 5, 6);
    ctx.restore();
  },
};

/* =====================================================================
   PAGE 2 — CONSOLE : rally timing tower. Real triggers, real codes.
   ===================================================================== */
const SCEN = [
  { id: '200', fam: '2', label: 'GET /riders/7 · rider exists' },
  { id: '404', fam: '4', label: 'GET /riders/999 · no such rider' },
  { id: '400', fam: '4', label: 'POST telemetry · broken JSON' },
  { id: '401', fam: '4', label: 'GET /admin · no token' },
  { id: '403', fam: '4', label: 'GET /admin · rider token' },
  { id: '405', fam: '4', label: 'DELETE /health · wrong verb' },
  { id: '500', fam: '5', label: 'GET /crash · deliberate 500' },
  { id: 'login', fam: 'login', label: 'POST /login · real plaintext creds (what MITM captures)' },
];

const consolePage = {
  rows: [],
  mount() {
    const page = el('div', 'page'); const pad = el('div', 'page-pad');
    pad.innerHTML = `
      <div class="eyebrow">THE HTTP LAYER</div>
      <h1 class="page-title">Race&#8209;Control Console</h1>
      <p class="page-lede">Each button fires a <b>real</b> request at the HQ server through the dashboard proxy — identical to <code>test_all.sh</code>. The status code you see is the genuine HTTP response off the wire.</p>
      <div class="console-grid">
        <div class="trigger-tower" id="trigger-tower"></div>
        <div>
          <div class="timing">
            <div class="timing-head"><span>TIME</span><span>METHOD</span><span>PATH</span><span>LAT</span><span>CODE</span></div>
            <div class="timing-rows" id="timing-rows"><div class="timing-empty">No requests fired yet — hit a scenario button to put real traffic on the wire.</div></div>
          </div>
          <div class="scoreboard" id="scoreboard"></div>
        </div>
      </div>

      <div class="riders">
        <div class="eyebrow" style="margin-top:14px">LIVE FIELD · FROM /leaderboard</div>
        <h2 class="page-title" style="font-size:clamp(1.6rem,3vw,2.2rem)">Riders on Stage</h2>
        <p class="page-lede">The current field as the HQ server reports it, furthest first. Updates live as telemetry lands — nothing here is hardcoded.</p>
        <div class="rtable" role="table" aria-label="Riders on stage, furthest first">
          <div class="rtable-head" role="row">
            <span role="columnheader">#</span>
            <span role="columnheader">RIDER</span>
            <span role="columnheader">KM</span>
            <span role="columnheader">STATUS</span>
          </div>
          <div class="rtable-body" id="riders-rows" aria-live="polite"></div>
        </div>
      </div>

      <div class="interactive">
        <div class="eyebrow" style="margin-top:14px">INTERACTIVE · REAL REQUESTS WITH YOUR OWN INPUT</div>
        <h2 class="page-title" style="font-size:clamp(1.6rem,3vw,2.2rem)">Operate the API</h2>
        <p class="page-lede">These forms send <b>real</b> requests built from what you type, through the same proxy. The response below is the genuine status code and body off the wire — nothing is faked.</p>
        <div class="io-grid">
          <div class="io-forms">
            <form class="iocard" id="form-rider" autocomplete="off">
              <div class="iocard-h">Rider lookup <span class="tag tag-get">GET</span></div>
              <div class="iocard-row">
                <label for="in-rider-id">rider id</label>
                <input id="in-rider-id" name="rider_id" inputmode="numeric" placeholder="7" value="7">
              </div>
              <button class="iobtn" type="submit">GET /riders/&lt;id&gt;</button>
              <p class="iohint">GET selects <b>one</b> rider by id in the URL. Compare with QUERY below, which filters the <b>whole field</b> via a JSON body.</p>
            </form>

            <form class="iocard" id="form-query" autocomplete="off">
              <div class="iocard-h">Filter riders <span class="tag tag-query">QUERY</span> <span class="tag tag-get">READ-ONLY</span></div>
              <div class="iocard-row">
                <label for="in-q-team">team</label>
                <input id="in-q-team" name="team" placeholder="Chevron (blank = any)" autocomplete="off">
              </div>
              <div class="iocard-row">
                <label for="in-q-status">status</label>
                <select id="in-q-status" name="status">
                  <option value="">any</option>
                  <option value="racing">racing</option>
                  <option value="retired">retired</option>
                </select>
              </div>
              <div class="iocard-row">
                <label for="in-q-minkm">min km</label>
                <input id="in-q-minkm" name="min_km" inputmode="numeric" placeholder="e.g. 150 (blank = any)">
              </div>
              <button class="iobtn" type="submit">QUERY /riders</button>
              <p class="iohint">Sends <code>QUERY /riders</code> with a JSON body. RFC-9110 safe method — read-only, never changes data. Run <code>POST /admin/seed-demo</code> first to see the synthetic field.</p>
            </form>

            <form class="iocard" id="form-login" autocomplete="off">
              <div class="iocard-h">Login <span class="tag tag-post">POST</span></div>
              <div class="iocard-row">
                <label for="in-user">username</label>
                <input id="in-user" name="username" placeholder="official" autocomplete="off">
              </div>
              <div class="iocard-row">
                <label for="in-pass">password</label>
                <input id="in-pass" name="password" type="password" placeholder="demo password" autocomplete="off">
              </div>
              <button class="iobtn" type="submit">POST /login</button>
              <p class="iohint">Use the demo accounts from the briefing. Nothing you type is stored or logged.</p>
            </form>

            <form class="iocard iocard-warn" id="form-telem" autocomplete="off">
              <div class="iocard-h">Telemetry <span class="tag tag-post">POST</span> <span class="tag tag-mut">MUTATES STATE</span></div>
              <div class="iocard-row">
                <label for="in-telem-id">rider id</label>
                <input id="in-telem-id" name="rider_id" inputmode="numeric" placeholder="12" value="12">
              </div>
              <div class="iocard-row">
                <label for="in-km">km</label>
                <input id="in-km" name="km" inputmode="decimal" placeholder="220" value="220">
              </div>
              <button class="iobtn iobtn-warn" type="submit">POST telemetry (updates the leaderboard)</button>
            </form>

            <form class="iocard iocard-danger" id="form-crash" autocomplete="off">
              <div class="iocard-h">Crash endpoint <span class="tag tag-danger">DISRUPTIVE · 500</span></div>
              <p class="iohint">Deliberately triggers a server-side 500 on <code>/crash</code>. For demonstrating the 500 path only. Requires explicit confirmation; never fires on its own.</p>
              <label class="iocheck"><input type="checkbox" id="crash-confirm"> I understand this forces a server error</label>
              <button class="iobtn iobtn-danger" type="submit" id="crash-btn" disabled>GET /crash</button>
            </form>
          </div>

          <div class="inspector" id="inspector" aria-live="polite">
            <div class="insp-head">RESPONSE INSPECTOR</div>
            <div class="insp-empty" id="insp-empty">Submit a form to see the real method, endpoint, status, duration, and response body.</div>
            <div class="insp-body" id="insp-body" hidden>
              <div class="insp-line"><span class="insp-k">REQUEST</span><span class="insp-v" id="insp-req">—</span></div>
              <div class="insp-line"><span class="insp-k">STATUS</span><span class="insp-v"><span class="insp-code" id="insp-code">—</span></span></div>
              <div class="insp-line"><span class="insp-k">DURATION</span><span class="insp-v" id="insp-dur">—</span></div>
              <div class="insp-k" style="margin-top:10px">BODY</div>
              <pre class="insp-pre" id="insp-pre">—</pre>
            </div>
          </div>
        </div>
      </div>`;
    page.appendChild(pad);
    this.wireForms(pad);
    const tower = $('#trigger-tower', pad);
    const all = el('button', 'trig trig-all');
    all.innerHTML = `<span class="trig-code">RUN ALL</span><span class="trig-label">Fire every graded scenario in sequence</span>`;
    all.onclick = () => this.runAll();
    tower.appendChild(all);
    SCEN.forEach(s => {
      const b = el('button', 'trig'); b.dataset.fam = s.fam; b.dataset.id = s.id;
      b.innerHTML = `<span class="trig-code">${s.id === 'login' ? 'LOGIN' : s.id}</span><span class="trig-label">${s.label}</span>`;
      b.onclick = () => this.fire(s.id, b);
      tower.appendChild(b);
    });
    this.root = page;
    this.renderScore();
    this.renderRiders();
    return page;
  },
  unmount() {},

  /* The live field from /leaderboard. API strings (name/status) go in via
     textContent, never innerHTML, so a rider value can't inject markup.
     Shows honest loading/empty/offline/failed states instead of fake rows. */
  renderRiders() {
    const body = $('#riders-rows', this.root); if (!body) return;
    body.innerHTML = '';
    const msg = (cls, text) => { const d = el('div', 'rtable-msg ' + cls); d.textContent = text; body.appendChild(d); };

    if (state.ridersStatus === 'loading' && !state.riders.length) return msg('is-loading', 'Loading the field…');
    if (state.ridersStatus === 'failed') return msg('is-offline', 'Dashboard proxy unreachable — no live field.');
    if (state.ridersStatus === 'offline' && !state.riders.length) return msg('is-offline', 'HQ server offline — no live field (NO SIGNAL).');
    if (!state.riders.length) return msg('is-empty', 'No riders reported by HQ yet.');

    if (state.ridersStatus === 'offline') msg('is-stale', 'HQ offline — showing last-known field.');
    state.riders.forEach((r, i) => {
      const row = el('div', 'rrow'); row.setAttribute('role', 'row');
      const rank = el('span', 'r-rank'); rank.textContent = String(i + 1);
      const name = el('span', 'r-name'); name.textContent = `${r.name ?? '—'}  ·  #${r.id ?? '?'}`;
      const km = el('span', 'r-km'); km.textContent = (typeof r.km === 'number') ? r.km : '—';
      const st = el('span', 'r-status'); st.textContent = r.status ?? '—';
      if (r.status) st.dataset.s = r.status;
      [rank, name, km, st].forEach(c => { c.setAttribute('role', 'cell'); row.appendChild(c); });
      body.appendChild(row);
    });
  },

  /* ---- interactive forms: real requests built from user input ---- */
  wireForms(root) {
    const rider = $('#form-rider', root);
    rider.addEventListener('submit', e => {
      e.preventDefault();
      const id = $('#in-rider-id', root).value.trim();
      this.runOp(rider, 'rider', { rider_id: id }, `GET /riders/${id || '?'}`);
    });

    const query = $('#form-query', root);
    query.addEventListener('submit', e => {
      e.preventDefault();
      // Build the filter object from only the fields the user actually filled,
      // so a blank field means "no filter" (not an empty-string match). min_km
      // is sent as a number; server.py does the authoritative validation.
      const filters = {};
      const team = $('#in-q-team', root).value.trim();
      const status = $('#in-q-status', root).value;
      const minkmRaw = $('#in-q-minkm', root).value.trim();
      if (team) filters.team = team;
      if (status) filters.status = status;
      if (minkmRaw !== '') {
        const n = Number(minkmRaw);
        if (Number.isNaN(n)) {
          return this.showInspector({ method: 'QUERY', path: '/riders',
            status_code: null, body: 'min km must be a number (nothing sent)' }, 0, true);
        }
        filters.min_km = n;
      }
      const desc = Object.keys(filters).length ? JSON.stringify(filters) : '{} (all riders)';
      this.runOp(query, 'query', { filters }, `QUERY /riders ${desc}`);
    });

    const login = $('#form-login', root);
    login.addEventListener('submit', e => {
      e.preventDefault();
      const username = $('#in-user', root).value;
      const password = $('#in-pass', root).value;
      // password goes straight into the request body and is never stored,
      // echoed into the inspector, or logged -- only username is shown.
      this.runOp(login, 'login', { username, password }, `POST /login (user=${username || '?'})`);
    });

    const telem = $('#form-telem', root);
    telem.addEventListener('submit', e => {
      e.preventDefault();
      const id = $('#in-telem-id', root).value.trim();
      const kmRaw = $('#in-km', root).value.trim();
      const km = Number(kmRaw);
      if (kmRaw === '' || Number.isNaN(km)) {
        return this.showInspector({ method: 'POST', path: `/riders/${id}/telemetry`,
          status_code: null, body: 'km must be a number (nothing sent)' }, 0, true);
      }
      this.runOp(telem, 'telemetry', { rider_id: id, km }, `POST /riders/${id || '?'}/telemetry (km=${km})`);
    });

    const crashForm = $('#form-crash', root);
    const crashChk = $('#crash-confirm', root);
    const crashBtn = $('#crash-btn', root);
    crashChk.addEventListener('change', () => { crashBtn.disabled = !crashChk.checked; });
    crashForm.addEventListener('submit', e => {
      e.preventDefault();
      if (!crashChk.checked) return;                 // belt-and-braces: never without consent
      this.runOp(crashForm, 'crash', {}, 'GET /crash (deliberate 500)');
      crashChk.checked = false; crashBtn.disabled = true;   // re-arm consent each time
    });
  },

  async runOp(form, op, params, reqLabel) {
    const btn = $('button[type="submit"]', form);
    if (btn.dataset.busy === '1') return;            // prevent duplicate in-flight requests
    btn.dataset.busy = '1'; btn.classList.add('busy'); const label = btn.textContent; btn.textContent = 'SENDING…';
    const t0 = performance.now();
    let res, err = null;
    try { res = await call(op, params); }
    catch (e) { err = e; }
    const lat = Math.round(performance.now() - t0);
    btn.dataset.busy = '0'; btn.classList.remove('busy'); btn.textContent = label;

    if (err) {
      const msg = err.name === 'AbortError' ? 'request timed out after 10s' : 'request failed (dashboard proxy unreachable)';
      return this.showInspector({ method: '—', path: reqLabel, status_code: 0, body: msg }, lat, true);
    }
    // mirror graded codes into the scoreboard, like fire() does
    if (res.status_code && res.status_code !== 0 && op !== 'login') {
      state.seenCodes.add(String(res.status_code)); updateTier(); this.renderScore();
    }
    this.showInspector({ ...res, path: res.path || reqLabel }, lat);
    // a telemetry mutation changes the leaderboard -> refresh live views
    if (op === 'telemetry' && res.status_code === 200) pollLeaderboard();
  },

  showInspector(res, lat, isError) {
    const r = this.root;
    $('#insp-empty', r).hidden = true;
    $('#insp-body', r).hidden = false;
    $('#insp-req', r).textContent = `${res.method || '—'}  ${res.path || '—'}`;
    const codeEl = $('#insp-code', r);
    const code = res.status_code;
    codeEl.textContent = (code === 0 || code == null) ? (isError ? 'ERROR' : 'NO·SIGNAL') : code;
    codeEl.dataset.fam = (code && code !== 0) ? fam(code) : '0';
    $('#insp-dur', r).textContent = lat != null ? `${lat} ms` : '—';
    const pre = $('#insp-pre', r);
    let body = res.body;
    // Redact sensitive fields (e.g. the auth token a /login 200 returns) before
    // they ever hit the screen. Status code and everything else are preserved;
    // only JSON bodies are parsed, so a plaintext body is shown as-is (it has
    // no token to leak). The real value never leaves the proxy response object.
    try { body = JSON.stringify(redactSensitive(JSON.parse(res.body)), null, 2); } catch { /* not JSON: show raw */ }
    pre.textContent = body || '(empty)';
  },

  async fire(id, btn) {
    if (btn) { btn.classList.remove('fired'); void btn.offsetWidth; btn.classList.add('fired'); }
    const t0 = performance.now();
    let res;
    try { res = await trigger(id); }
    catch { this.addRow({ method: '—', path: '(proxy error)', status_code: 0, lat: 0 }); return; }
    const lat = Math.round(performance.now() - t0);
    this.addRow({ method: res.method, path: res.path, status_code: res.status_code, lat });
    if (res.status_code && res.status_code !== 0 && id !== 'login') state.seenCodes.add(String(res.status_code));
    updateTier(); this.renderScore();
    if (id === 'login') toast('Real plaintext POST /login sent — this is the request the MITM attack captures off the wire.');
    return res;
  },
  async runAll() {
    for (const s of SCEN) { await this.fire(s.id, $(`.trig[data-id="${s.id}"]`, this.root)); await new Promise(r => setTimeout(r, 260)); }
    toast('All graded scenarios fired live. Tier reflects codes actually seen.');
  },
  addRow({ method, path, status_code, lat }) {
    const box = $('#timing-rows', this.root); const empty = $('.timing-empty', box); if (empty) empty.remove();
    const d = new Date(); const f = fam(status_code);
    const row = el('div', 'trow' + (f === '5' || f === '0' ? ' fail' : ''));
    row.innerHTML = `
      <span class="t-time">${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}</span>
      <span class="t-method">${method}</span>
      <span class="t-path">${path}</span>
      <span class="t-lat">${lat}ms</span>
      <span class="t-code" data-fam="${f}">${status_code === 0 ? 'NO·SIG' : status_code}</span>`;
    box.prepend(row);
    while (box.children.length > 40) box.lastChild.remove();
  },
  renderScore() {
    const sb = $('#scoreboard', this.root); if (!sb) return; sb.innerHTML = '';
    GRADED.forEach(c => {
      const d = el('div', 'sb' + (state.seenCodes.has(c) ? ' seen' : ''));
      d.innerHTML = `<span class="sb-n">${c}</span>${state.seenCodes.has(c) ? 'SEEN' : '—'}`;
      sb.appendChild(d);
    });
  },
};

/* =====================================================================
   PAGE 3 — TOPOLOGY : desert checkpoint map (shallow 3D feel via SVG).
   ===================================================================== */
const NODES = [
  { id: 'hq',  x: 390, y: 70,  w: 180, h: 92, title: 'HQ · RACE-CONTROL', ip: '192.168.100.10', role: 'SERVER · port 8080', nat: 'enp0s3 NAT + enp0s8 intnet', desc: 'The marshal tent. Serves /health, /leaderboard, /riders, /admin, /login.' },
  { id: 'v',   x: 70,  y: 230, w: 180, h: 92, title: 'RIDER 44 · VICTIM', ip: '192.168.100.101', role: 'CLIENT1 · intnet', nat: 'enp0s8 intnet · DHCP .101–.200', desc: 'Transmits telemetry to HQ. Its plaintext POST /login is the target. IP is a DHCP lease (.101 in the attack runbook) — confirm with ip a show enp0s8.' },
  { id: 'a',   x: 490, y: 230, w: 180, h: 92, title: 'RIDER 13 · ATTACKER', ip: '192.168.100.1xx', role: 'CLIENT2 · intnet', nat: 'enp0s8 intnet · DHCP .101–.200', desc: 'Runs bettercap ARP spoof + capture_bridge.py. Cuts between victim and HQ. IP is whatever DHCP lease (.101–.200) it holds.' },
];

const topologyPage = {
  mount() {
    const page = el('div', 'page'); const pad = el('div', 'page-pad');
    pad.innerHTML = `
      <div class="eyebrow">THE INFRA LAYER</div>
      <h1 class="page-title">Checkpoint Map</h1>
      <p class="page-lede">The lab network as a rally stage. Link health and latency are read live from <code>GET /health</code>. Hover a node for its real IP, adapter, and role.</p>
      <div class="topo-wrap">
        <svg id="topology-svg" viewBox="0 0 740 360"></svg>
        <div class="topo-tooltip" id="topo-tt"></div>
      </div>`;
    page.appendChild(pad);
    this.svg = $('#topology-svg', pad); this.tt = $('#topo-tt', pad); this.wrap = $('.topo-wrap', pad);
    this.build();
    this.syncHealth();
    return page;
  },
  unmount() {},
  build() {
    const NS = 'http://www.w3.org/2000/svg';
    const mk = (t, a) => { const n = document.createElementNS(NS, t); for (const k in a) n.setAttribute(k, a[k]); return n; };
    // sand floor hint
    const floor = mk('rect', { x: 0, y: 150, width: 740, height: 210, fill: 'rgba(138,115,85,0.05)' });
    this.svg.appendChild(floor);
    // links: victim->hq, attacker->hq
    this.links = {};
    [['v', 'hq'], ['a', 'hq']].forEach(([f, t]) => {
      const nf = NODES.find(n => n.id === f), nt = NODES.find(n => n.id === t);
      const line = mk('line', { x1: nf.x + nf.w / 2, y1: nf.y + nf.h / 2, x2: nt.x + nt.w / 2, y2: nt.y + nt.h / 2, class: 'link-line' });
      this.svg.appendChild(line); this.links[f] = line;
    });
    // nodes
    NODES.forEach(n => {
      const g = mk('g', { class: 'node-g' });
      g.appendChild(mk('rect', { x: n.x, y: n.y, width: n.w, height: n.h, rx: 6, class: 'node-rect' }));
      g.appendChild(mk('rect', { x: n.x, y: n.y, width: 4, height: n.h, fill: n.id === 'a' ? '#E10600' : n.id === 'hq' ? '#2fd08a' : '#D8C3A5' }));
      const title = mk('text', { x: n.x + 16, y: n.y + 28, class: 'node-title' }); title.textContent = n.title;
      const ip = mk('text', { x: n.x + 16, y: n.y + 52, class: 'node-ip' }); ip.textContent = n.ip;
      const role = mk('text', { x: n.x + 16, y: n.y + 72, class: 'node-role' }); role.textContent = n.role;
      g.append(title, ip, role);
      if (n.id === 'hq') { const beacon = mk('circle', { cx: n.x + n.w - 16, cy: n.y + n.h - 16, r: 6, fill: '#2fd08a' }); beacon.id = 'hq-beacon'; g.appendChild(beacon); }
      g.addEventListener('mousemove', e => this.showTip(e, n));
      g.addEventListener('mouseleave', () => this.tt.style.opacity = 0);
      this.svg.appendChild(g);
    });
  },
  showTip(e, n) {
    const r = this.wrap.getBoundingClientRect();
    this.tt.style.left = (e.clientX - r.left + 14) + 'px';
    this.tt.style.top = (e.clientY - r.top + 14) + 'px';
    this.tt.innerHTML = `<div class="tt-h">${n.title}</div>
      <div><span class="tt-k">IP </span>${n.ip}</div>
      <div><span class="tt-k">ADAPTER </span>${n.nat}</div>
      <div><span class="tt-k">ROLE </span>${n.role}</div>
      <div style="margin-top:6px;color:var(--ink-dim)">${n.desc}</div>`;
    this.tt.style.opacity = 1;
  },
  syncHealth() {
    if (!this.links) return;
    const up = state.health.code === 200;
    this.links.v.setAttribute('class', 'link-line ' + (up ? 'healthy' : 'dead'));
    this.links.a.setAttribute('class', 'link-line ' + (up ? 'healthy' : 'dead'));
    const b = $('#hq-beacon', this.svg); if (b) b.setAttribute('fill', up ? '#2fd08a' : '#E10600');
  },
};

/* =====================================================================
   PAGE 4 — MITM THEATRE : the showstopper. Presenter-driven visualization
   of the real attack, with a credential reveal wired ONLY to real captures.
   ===================================================================== */
const MITM_STATES = {
  before: { n: '01', label: 'Before', caption: '<strong>Clean link.</strong> Rider 44 talks straight to HQ. Green signal, nobody in the middle. This is the baseline you show first.' },
  during: { n: '02', label: 'During — ARP spoofed', caption: `<div class="arp-explainer"><div class="arp-kicker">THE WEAKNESS · ARP HAS NO AUTHENTICATION</div><p>Any machine on this network can broadcast <code>"I am 192.168.100.10"</code> — the server's address — and every other machine just believes it.</p><p class="arp-context">ARP was designed in 1982 for trusted networks. It has no way to recognize a hostile device sitting on the network.</p></div><p class="arp-action"><strong>IN THIS DEMO</strong> Rider 13's forged ARP message redirects Rider 44's traffic through the attacker, who forwards it to HQ. The credential panel stays ARMED until <code>capture_bridge.py</code> reports a real captured login.</p>` },
  fix:    { n: '03', label: 'The Fix — TLS', caption: '<strong>HTTPS/TLS.</strong> Same login, now encrypted. The attacker sees only ciphertext and the victim would get a certificate warning on a forged cert. The closing argument, made visual.' },
};

const mitmPage = {
  raf: null, t: 0,
  mount() {
    const page = el('div', 'page'); const pad = el('div', 'page-pad');
    pad.innerHTML = `
      <div class="eyebrow">THE ATTACK LAYER</div>
      <h1 class="page-title">MITM Theatre</h1>
      <p class="page-lede">A dramatization of the <b>real</b> ARP-spoof attack you run live with bettercap. These toggles are a presenter visualization — the credential reveal is the only thing that reads real data, and it fires <b>only</b> on a genuine capture.</p>
      <div class="mitm-states" id="mitm-states"></div>
      <div class="mitm-stage">
        <svg id="mitm-svg" viewBox="0 0 900 300"></svg>
        <div class="state-caption" id="mitm-caption"></div>
      </div>
      <div class="reveal armed" id="reveal">
        <div class="reveal-head"><span class="dot"></span><span id="reveal-title">CREDENTIAL CAPTURE · ARMED</span></div>
        <div class="reveal-body">
          <div class="reveal-cell"><span class="k">username</span><span class="v" id="rv-user">—</span></div>
          <div class="reveal-cell"><span class="k">password</span><span class="v" id="rv-pass">—</span></div>
          <div class="reveal-cell"><span class="k">source ip</span><span class="v" id="rv-ip">—</span></div>
          <div class="reveal-cell"><span class="k">captured at</span><span class="v" id="rv-ts">—</span></div>
        </div>
        <div class="reveal-foot" id="reveal-foot">Waiting for <code>mitm/capture_bridge.py</code> to post a real plaintext login off the wire. Nothing is shown until it does.</div>
        <div class="reveal-list" id="reveal-list"></div>
      </div>`;
    page.appendChild(pad);
    const sb = $('#mitm-states', pad);
    Object.entries(MITM_STATES).forEach(([k, v]) => {
      const b = el('button', 'state-btn'); b.dataset.state = k;
      b.setAttribute('aria-pressed', k === state.mitmState);
      b.innerHTML = `<span class="sn">STATE ${v.n}</span>${v.label}`;
      b.onclick = () => this.setState(k);
      sb.appendChild(b);
    });
    this.root = page;
    this.svg = $('#mitm-svg', pad);
    this.buildSVG();
    this.setState(state.mitmState, false);
    this.syncReveal();
    if (!REDUCED) this.loop();
    return page;
  },
  unmount() { cancelAnimationFrame(this.raf); this.raf = null; },
  buildSVG() {
    const NS = 'http://www.w3.org/2000/svg';
    const mk = (t, a, txt) => { const n = document.createElementNS(NS, t); for (const k in a) n.setAttribute(k, a[k]); if (txt) n.textContent = txt; return n; };
    const node = (x, y, label, sub, color) => {
      const g = mk('g', {});
      g.appendChild(mk('rect', { x: x - 60, y: y - 34, width: 120, height: 68, rx: 8, fill: '#151012', stroke: color, 'stroke-width': 2 }));
      g.appendChild(mk('text', { x, y: y - 4, 'text-anchor': 'middle', fill: '#F4F1EA', 'font-family': 'Bahnschrift, sans-serif', 'font-size': 15, 'font-weight': 700 }, label));
      g.appendChild(mk('text', { x, y: y + 16, 'text-anchor': 'middle', fill: '#b3a99c', 'font-family': 'Consolas, monospace', 'font-size': 11 }, sub));
      return g;
    };
    this.svg.innerHTML = '';
    // positions
    this.P = { victim: { x: 130, y: 150 }, hq: { x: 770, y: 150 }, attacker: { x: 450, y: 250 } };
    // signal line (gets re-pathed per state)
    this.sig = mk('path', { id: 'sig', fill: 'none', stroke: '#2fd08a', 'stroke-width': 3 });
    this.svg.appendChild(this.sig);
    // moving packet
    this.pkt = mk('g', { id: 'pkt' });
    this.pktBox = mk('rect', { x: -26, y: -11, width: 52, height: 22, rx: 3, fill: '#F4F1EA' });
    this.pktTxt = mk('text', { x: 0, y: 5, 'text-anchor': 'middle', fill: '#0A0A0B', 'font-family': 'Consolas, monospace', 'font-size': 11, 'font-weight': 700 }, 'LOGIN');
    this.pkt.append(this.pktBox, this.pktTxt); this.svg.appendChild(this.pkt);
    // nodes on top
    this.svg.appendChild(node(this.P.victim.x, this.P.victim.y, 'RIDER 44', 'VICTIM', '#D8C3A5'));
    this.svg.appendChild(node(this.P.hq.x, this.P.hq.y, 'HQ', 'RACE-CONTROL', '#2fd08a'));
    this.attackerG = node(this.P.attacker.x, this.P.attacker.y, 'RIDER 13', 'ATTACKER', '#E10600');
    this.svg.appendChild(this.attackerG);
  },
  setState(k) {
    state.mitmState = k;
    $$('.state-btn', this.root).forEach(b => b.setAttribute('aria-pressed', b.dataset.state === k));
    $('#mitm-caption', this.root).innerHTML = MITM_STATES[k].caption;
    const { victim: v, hq: h, attacker: a } = this.P;
    if (k === 'before') {
      this.sig.setAttribute('d', `M ${v.x + 60} ${v.y} L ${h.x - 60} ${h.y}`);
      this.sig.setAttribute('stroke', '#2fd08a'); this.sig.setAttribute('stroke-dasharray', '');
      this.attackerG.style.opacity = 0.3; this.pktTxt.textContent = 'LOGIN'; this.pktBox.setAttribute('fill', '#F4F1EA');
    } else if (k === 'during') {
      this.sig.setAttribute('d', `M ${v.x + 50} ${v.y + 20} Q ${a.x} ${a.y + 10} ${a.x} ${a.y - 34} M ${a.x} ${a.y - 34} Q ${a.x} ${a.y} ${h.x - 50} ${h.y + 20}`);
      this.sig.setAttribute('stroke', '#E10600'); this.sig.setAttribute('stroke-dasharray', '');
      this.attackerG.style.opacity = 1; this.pktTxt.textContent = 'LOGIN'; this.pktBox.setAttribute('fill', '#F4F1EA');
    } else {
      this.sig.setAttribute('d', `M ${v.x + 60} ${v.y} L ${h.x - 60} ${h.y}`);
      this.sig.setAttribute('stroke', '#2fd08a'); this.sig.setAttribute('stroke-dasharray', '4 6');
      this.attackerG.style.opacity = 0.3; this.pktTxt.textContent = '◆▊⬢◣▚'; this.pktBox.setAttribute('fill', '#2fd08a');
    }
  },
  loop() { this.t += 0.0045; this.animatePacket(); this.raf = requestAnimationFrame(() => this.loop()); },
  animatePacket() {
    const p = (this.t % 1);
    const { victim: v, hq: h, attacker: a } = this.P; let x, y;
    if (state.mitmState === 'during') {
      if (p < 0.5) { const q = p / 0.5; x = this.lerp(v.x + 50, a.x, q); y = this.lerp(v.y + 20, a.y - 34, q); }
      else { const q = (p - 0.5) / 0.5; x = this.lerp(a.x, h.x - 50, q); y = this.lerp(a.y - 34, h.y + 20, q); }
    } else { x = this.lerp(v.x + 60, h.x - 60, p); y = v.y; }
    this.pkt.setAttribute('transform', `translate(${x},${y})`);
    this.pkt.setAttribute('opacity', 0.35 + 0.65 * Math.sin(p * Math.PI));
  },
  lerp(a, b, t) { return a + (b - a) * t; },
  syncReveal() {
    const r = this.root; const reveal = $('#reveal', r); if (!reveal) return;
    const evs = state.events;
    const status = state.eventsStatus;        // loading | ok | offline | failed
    const reachable = status === 'ok';
    const setFoot = (txt) => { $('#reveal-foot', r).textContent = txt; };
    const clearLatest = () => {
      ['#rv-user', '#rv-pass', '#rv-ip', '#rv-ts'].forEach(s => { $(s, r).textContent = '—'; });
    };

    // Feed unreachable: never claim a live capture off a failed request. If we
    // have prior real events, keep them as (stale) history; otherwise blank.
    if (!reachable && status === 'failed') {
      reveal.className = 'reveal down';
      $('#reveal-title', r).textContent = 'CAPTURE FEED · DISCONNECTED';
      clearLatest();
      setFoot(evs.length
        ? 'Dashboard feed unreachable — showing last-known history, not live. Reconnecting…'
        : 'Dashboard feed unreachable. No connection to the capture feed. Reconnecting…');
      this.renderTimeline(evs, true);
      return;
    }

    // Reachable, no capture yet (or still loading the first poll): honest wait.
    if (!evs.length) {
      const loading = status === 'loading';
      reveal.className = loading ? 'reveal loading' : 'reveal armed';
      $('#reveal-title', r).textContent = loading
        ? 'CAPTURE FEED · CONNECTING…' : 'CREDENTIAL CAPTURE · ARMED';
      clearLatest();
      setFoot(loading
        ? 'Connecting to the capture feed…'
        : 'Armed and listening. capture_bridge.py posts a real plaintext login the moment one crosses the wire — nothing is shown until it does.');
      this.renderTimeline([], false);
      return;
    }

    // Reachable with at least one real capture: show the latest prominently.
    const e = evs[evs.length - 1];
    reveal.className = 'reveal hit';
    $('#reveal-title', r).textContent = 'CREDENTIALS INTERCEPTED';
    $('#rv-user', r).textContent = e.username ?? '—';
    $('#rv-pass', r).textContent = e.password ?? '—';
    $('#rv-ip', r).textContent = e.src_ip ?? 'unknown';
    $('#rv-ts', r).textContent = e.timestamp ?? '—';
    setFoot(`Captured off the wire by capture_bridge.py — real plaintext from the live ARP-spoofed link. ${evs.length} event(s) recorded.`);
    this.renderTimeline(evs, false);
  },

  /* Compact, safe event timeline (most-recent first). Every captured value is
     attacker-controlled plaintext, so each field is set via textContent — never
     innerHTML — and long values wrap/ellipsize via CSS rather than overflowing. */
  renderTimeline(evs, stale) {
    const list = $('#reveal-list', this.root); if (!list) return;
    list.innerHTML = '';
    if (!evs.length) return;
    evs.slice(-6).reverse().forEach((ev, i) => {
      const row = el('div', 'rl-item' + (i === 0 && !stale ? ' latest' : ''));
      const ts = el('span', 'rl-ts'); ts.textContent = ev.timestamp ?? '—';
      const who = el('span', 'rl-who'); who.textContent = ev.username ?? '—';
      const ip = el('span', 'rl-ip'); ip.textContent = ev.src_ip ? 'src ' + ev.src_ip : 'src ?';
      const tag = el('span', 'rl-tag');
      // kind is set by capture_bridge.py ("login" | "payment"); older events
      // without it fall back to the generic CAPTURED label.
      tag.textContent = stale ? 'STALE' : (ev.kind ? ev.kind.toUpperCase() : 'CAPTURED');
      row.append(ts, who, ip, tag);
      list.appendChild(row);
    });
  },
};

/* =====================================================================
   CONTENT SLIDES — built from the real project. These are static renderers
   (no polling), each returning a `.page` so they share the page scroll +
   padding system. `simple(section, html)` covers the text/diagram slides.
   ===================================================================== */
function simple(buildHTML) {
  return {
    mount() {
      const page = el('div', 'page'); const pad = el('div', 'page-pad slide-content');
      pad.innerHTML = typeof buildHTML === 'function' ? buildHTML() : buildHTML;
      page.appendChild(pad);
      return page;
    },
    unmount() {},
  };
}

/* 01 — TITLE (cover). Adapted from the teammate's Next.js/three.js cover in
   slide-1-source/: same photo, split-corner name, ink ground, grain and sand
   stream. The 3D bike is not ported (see dashboard/README.md); the sand stream
   is Canvas 2D, paused off-slide and absent under reduced motion. */
const titleSlide = {
  raf: null,
  mount() {
    const page = el('div', 'page cover');
    page.innerHTML = `
      <img class="cover-photo" src="assets/cover/sahara.jpg" alt="" aria-hidden="true">
      <div class="cover-shade" aria-hidden="true"></div>
      <canvas class="cover-dust" aria-hidden="true"></canvas>
      <div class="cover-ground" aria-hidden="true"></div>
      <div class="grain" aria-hidden="true"></div>
      <h1 class="cover-name">
        <span class="sr-only">Rally Race-Control</span>
        <span class="mask cover-race" aria-hidden="true"><span style="--d:80ms">Race</span></span>
        <span class="mask cover-control" aria-hidden="true"><span style="--d:200ms">Control</span></span>
      </h1>
      <p class="rise cover-course" style="--d:500ms">CS411 Computer Networks · Team Chevron / 44</p>
      <div class="cover-copy">
        <p class="rise cover-statement" style="--d:420ms">An HTTP server, a private network, and the attack that breaks plaintext login.</p>
        <button type="button" class="rise cover-start" style="--d:560ms">Start the race
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
      </div>
      <p class="rise cover-foot" style="--d:900ms">Every number in this keynote is read live from the real server. Press → to advance.</p>`;
    $('.cover-start', page).addEventListener('click', next);
    this.canvas = $('.cover-dust', page);
    if (!REDUCED) requestAnimationFrame(() => this.startDust());
    return page;
  },
  unmount() { cancelAnimationFrame(this.raf); this.raf = null; window.removeEventListener('resize', this._onResize); },
  // A thin stream of sand grains drifting right-to-left across the horizon.
  startDust() {
    const cv = this.canvas, ctx = cv.getContext('2d'), dpr = Math.min(window.devicePixelRatio || 1, 2);
    let W = 0, H = 0;
    const size = () => { W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    size(); this._onResize = size; window.addEventListener('resize', size);
    const grains = Array.from({ length: 140 }, () => ({
      x: Math.random(), y: 0.55 + Math.random() * 0.3, v: 0.0004 + Math.random() * 0.0009,
      r: 0.6 + Math.random() * 1.4, a: 0.2 + Math.random() * 0.5, p: Math.random() * 6,
    }));
    const tick = () => {
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#e3c48e';
      for (const g of grains) {
        g.x -= g.v; g.p += 0.02; if (g.x < -0.02) g.x = 1.02;
        ctx.globalAlpha = g.a;
        ctx.beginPath(); ctx.arc(g.x * W, (g.y + Math.sin(g.p) * 0.004) * H, g.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      this.raf = requestAnimationFrame(tick);
    };
    tick();
  },
};

/* 02 — SYSTEM OVERVIEW */
const overviewSlide = simple(() => `
  <div class="eyebrow">WHAT THIS IS</div>
  <h1 class="page-title">The System</h1>
  <p class="page-lede">A standard-library HTTP race-control server, a three-machine private lab, and a live man-in-the-middle attack against its plaintext login — demonstrated end to end, with real evidence.</p>
  <div class="ov-grid">
    <div class="card"><div class="card-h">The server</div><div class="ov-b">Pure-Python <code>server.py</code> on <code>0.0.0.0:8080</code>. Serves the race: <code>/health</code>, <code>/leaderboard</code>, <code>/riders</code>, <code>/admin</code>, <code>/login</code>. No framework — the whole thing is code-reviewable.</div></div>
    <div class="card"><div class="card-h">The network</div><div class="ov-b">Three machines on a VirtualBox <code>intnet</code> + NAT. Fixed server IP <code>192.168.100.10</code>. Victim and attacker take DHCP leases.</div></div>
    <div class="card"><div class="card-h">The attack</div><div class="ov-b">ARP spoofing puts the attacker between victim and HQ. The victim's plaintext <code>POST /login</code> is captured off the wire — then we show the fix.</div></div>
  </div>
  <p class="ov-covers">This keynote covers, in order: the live field · the 7 HTTP scenarios · the lab topology · packet evidence · the MITM pipeline · a live capture feed · test results · the fix.</p>`);

/* 05 — ARCHITECTURE (the real sequence from server.py + capture_bridge.py) */
const architectureSlide = simple(() => `
  <div class="eyebrow">HOW IT FITS TOGETHER</div>
  <h1 class="page-title">Architecture</h1>
  <p class="page-lede">Two VM adapters each: <code>enp0s3</code> NAT for the host, <code>enp0s8</code> on the isolated <code>intnet</code>. Standard-library Python only — no hidden framework behaviour.</p>
  <div class="arch-diagram">
    <div class="arch-row">
      <div class="arch-node victim"><span class="an-h">RIDER 44 · VICTIM</span><span class="an-ip">192.168.100.101</span><span class="an-sub">plaintext POST /login</span></div>
      <div class="arch-node attacker"><span class="an-h">RIDER 13 · ATTACKER</span><span class="an-ip">192.168.100.1xx</span><span class="an-sub">bettercap + capture_bridge.py</span></div>
    </div>
    <div class="arch-link">intnet · enp0s8 — ARP spoof re-routes victim traffic through attacker</div>
    <div class="arch-node hq"><span class="an-h">HQ · RACE-CONTROL</span><span class="an-ip">192.168.100.10 · server.py :8080</span><span class="an-sub">/health /leaderboard /riders /admin /login</span></div>
    <div class="arch-link thin">enp0s3 NAT</div>
    <div class="arch-node ui"><span class="an-h">DASHBOARD PROXY · server.py :9090</span><span class="an-sub">this keynote — same-origin proxy, reads every number live</span></div>
  </div>`);

/* 06 — WIRESHARK / PACKET EVIDENCE. Images live in dashboard/assets/evidence/,
   mirroring docs/screenshot-checklist.md. Each tile shows the real image when
   present, otherwise an honest "awaiting capture" placeholder with the exact
   filename to drop in. Present tiles open full-size in the lightbox. */
const EVIDENCE = [
  { file: '12-wireshark-filter.png',  title: 'HTTP filter on the capture',
    cap: 'Attacker Wireshark, filter http and ip.addr == 192.168.100.10 — the victim’s POST /login appears in the packet list. Shows the request was carried in cleartext HTTP.' },
  { file: '13-follow-http-stream.png', title: 'Follow HTTP Stream · the plaintext body',
    cap: 'Wireshark Follow → HTTP Stream on that POST, showing the request body {"username":"official","password":"rally2026"} in the clear. This is the credential, read directly off the wire.' },
  { file: '15-https-ciphertext.png',   title: 'The same login over TLS',
    cap: 'The identical login captured over HTTPS: the body is TLS ciphertext. The attacker still sees packets, but no credential. This is the closing argument, made visual.' },
];
const evidenceSlide = {
  mount() {
    const page = el('div', 'page'); const pad = el('div', 'page-pad');
    pad.innerHTML = `
      <div class="eyebrow">ATTACK 1 · ARP MITM — THE PROOF</div>
      <h1 class="page-title">Packet Evidence</h1>
      <p class="page-lede">What Wireshark actually recorded during the ARP-spoof MITM. A packet in a capture is not proof of a successful attack by itself — these three, read together, show a plaintext credential on the wire and its disappearance under TLS.</p>
      <div class="ev-grid" id="ev-grid"></div>
      <p class="ev-note">Captured locally on the loopback adapter (filter <code>http and tcp.port == 8080</code> for HTTP, <code>tls and tcp.port == 8443</code> for the TLS contrast). Real images live in <code>dashboard/assets/evidence/</code>; full checklist: <code>docs/screenshot-checklist.md</code>.</p>`;
    page.appendChild(pad);
    const grid = $('#ev-grid', pad);
    EVIDENCE.forEach((e, i) => {
      const fig = el('figure', 'ev-fig');
      const src = `assets/evidence/${e.file}`;
      const frame = el('div', 'ev-frame');
      const img = el('img', 'ev-img');
      img.alt = e.title; img.loading = 'lazy';
      // Show the image if it loads; otherwise fall back to an honest placeholder.
      img.onerror = () => { frame.classList.add('is-missing'); img.remove();
        frame.appendChild(el('div', 'ev-missing',
          `<span class="evm-tag">AWAITING CAPTURE</span><span class="evm-file">${src}</span><span class="evm-hint">Capture this and drop it here — see the checklist.</span>`)); };
      img.onload = () => { frame.classList.add('is-live');
        frame.style.cursor = 'zoom-in';
        frame.onclick = () => lightbox.open(src, e.cap); };
      img.src = src;
      frame.appendChild(img);
      const num = el('span', 'ev-num'); num.textContent = String(i + 1);
      frame.appendChild(num);
      const cap = el('figcaption', 'ev-cap');
      cap.innerHTML = `<span class="evc-t">${e.title}</span><span class="evc-d"></span>`;
      $('.evc-d', cap).textContent = e.cap;   // caption text is project copy, but keep it textContent-safe
      fig.append(frame, cap);
      grid.appendChild(fig);
    });
    return page;
  },
  unmount() {},
};

/* 07 — MITM PIPELINE : the real capture_bridge -> dashboard event flow,
   verified against mitm/capture_bridge.py + dashboard/server.py. */
const pipelineSlide = simple(() => `
  <div class="eyebrow">THE CAPTURE PIPELINE</div>
  <h1 class="page-title">From Wire to Screen</h1>
  <p class="page-lede">How a real captured login reaches the reveal on the next slide. Every hop here exists in the source — this is the implemented path, not an idealised one.</p>
  <div class="pipe">
    <div class="pipe-step"><span class="ps-n">1</span><div><span class="ps-h">Attacker captures</span><span class="ps-d">bettercap ARP-spoofs the victim; tshark/bettercap logs the plaintext <code>POST /login</code>.</span></div></div>
    <div class="pipe-arrow">▼</div>
    <div class="pipe-step"><span class="ps-n">2</span><div><span class="ps-h">capture_bridge.py reads the log</span><span class="ps-d">Parses a genuine captured credential out of the bettercap/ettercap/tshark log — it never invents one.</span></div></div>
    <div class="pipe-arrow">▼</div>
    <div class="pipe-step"><span class="ps-n">3</span><div><span class="ps-h">POST /api/mitm-events</span><span class="ps-d">The bridge posts the event (JSON object) to <code>dashboard/server.py</code>, which appends it to an in-memory + on-disk log.</span></div></div>
    <div class="pipe-arrow">▼</div>
    <div class="pipe-step"><span class="ps-n">4</span><div><span class="ps-h">The reveal lights up</span><span class="ps-d">This UI polls <code>GET /api/mitm-events</code>; the next slide shows the latest real capture. No capture → it stays armed and says so.</span></div></div>
  </div>
  <p class="pipe-note">The public-facing site runs the same server in <code>RALLY_PUBLIC_MODE</code>, where <code>/api/mitm-events</code> is hard-404’d for both GET and POST — the capture feed is never exposed publicly.</p>`);

/* 09 — VERIFICATION : honest status of the automated checks. These are the
   tests that exist in the repo; the live result (pass tier) is shown on the
   chrome. This slide states what the suite establishes, not a fake "all green". */
const verificationSlide = simple(() => `
  <div class="eyebrow">WHAT THE TESTS ESTABLISH</div>
  <h1 class="page-title">Verification</h1>
  <p class="page-lede">The evidence is only as good as what is actually checked. These are the automated checks in the repository and exactly what each one proves — and what it does not.</p>
  <div class="ver-grid">
    <div class="card"><div class="card-h">Server contract</div><div class="ver-d"><code>tests/test_server.py</code> — the 7 graded status codes come back from <code>server.py</code> for the exact requests in <code>test_all.sh</code>. Proves the HTTP layer, not the network.</div></div>
    <div class="card"><div class="card-h">Dashboard proxy</div><div class="ver-d"><code>tests/test_dashboard_server.py</code> — the proxy allowlist, the bad-server refusal, and <b>public mode blocking GET and POST on <code>/api/mitm-events</code></b>.</div></div>
    <div class="card"><div class="card-h">Capture bridge</div><div class="ver-d"><code>tests/test_capture_bridge.py</code> — the bridge parses a credential from a <i>synthetic</i> log and posts it. This exercises the pipeline; it is not proof of live ARP spoofing.</div></div>
    <div class="card"><div class="card-h">UI safety</div><div class="ver-d"><code>test_redaction</code> / <code>test_riders_table</code> / <code>test_mitm_reveal</code> — tokens never shown, and all wire/captured strings reach the DOM via <code>textContent</code> (no XSS).</div></div>
  </div>
  <p class="ver-honest"><strong>Integrity line.</strong> A Wireshark screenshot proves cleartext on the wire; a forged DNS answer in a capture proves the name was spoofed. A synthetic bridge test proves the pipeline. None of these, alone, proves live interception — the ARP MITM (Attack 1) and the DNS spoof (Attack 2) are each demonstrated live, on real machines.</p>`);

/* 10 — LIMITATIONS & CONCLUSION */
const conclusionSlide = simple(() => `
  <div class="eyebrow">SCOPE & THE FIX</div>
  <h1 class="page-title">Why It Works, and the Fix</h1>
  <div class="concl-grid">
    <div>
      <div class="card-h" style="margin-bottom:12px">The three-link chain</div>
      <ol class="concl-chain">
        <li><b>ARP has no authentication</b> — the victim believes the forged MAC.</li>
        <li><b>IP forwarding keeps the victim alive</b> — traffic still reaches HQ, so nothing looks wrong. Interception, not denial of service.</li>
        <li><b>HTTP is plaintext</b> — the login body is readable the moment it is captured.</li>
      </ol>
      <div class="concl-fix"><b>The fix:</b> require TLS and pin the server certificate. The body becomes ciphertext and the client detects the forged cert — the attacker keeps the packets but loses the credential.</div>
    </div>
    <div>
      <div class="card-h" style="margin-bottom:12px">Honest limitations</div>
      <ul class="concl-lim">
        <li>The lab is a controlled VirtualBox/hotspot <code>intnet</code>, not a hostile production network.</li>
        <li>The dashboard dramatises the attacks for the room; the <b>only</b> real-data element is the credential reveal, wired solely to genuine captures.</li>
        <li>Two attacks are shown: <b>ARP MITM</b> (captured — real Wireshark evidence) and <b>DNS spoofing</b> (run live in the demo; its screenshots are captured on the day, not pre-baked).</li>
      </ul>
      <div class="concl-take"><b>Takeaway:</b> on a shared link, trust in ARP and DNS is unauthenticated — one lie reroutes the victim, and plaintext hands over the credential. TLS is not optional.</div>
    </div>
  </div>`);

/* ============================================================ DEMO ROLES
   The live demo runs across four machines, one per person/role. This slide
   makes the room-setup explicit so the jury knows what each screen is. */
const demoRolesSlide = simple(() => `
  <div class="eyebrow">THE LIVE DEMO · WHO RUNS WHAT</div>
  <h1 class="page-title">Four Machines, Two Attacks</h1>
  <p class="page-lede">Every box below is a real, separate machine on the lab network. Nothing here is simulated — each attack is launched live from its own attacker seat against its own victim.</p>
  <div class="roles-grid">
    <div class="role-card role-hq"><span class="rc-tag">SERVER + PRESENTER</span><span class="rc-h">HQ Race-Control</span><span class="rc-d"><code>server.py :8080</code> + this keynote on the big screen. Fixed IP <code>192.168.100.10</code>.</span></div>
    <div class="role-card role-atk"><span class="rc-tag">ATTACKER (you)</span><span class="rc-h">ARP + DNS spoofer</span><span class="rc-d">bettercap on <code>enp0s8</code>. Runs <b>both</b> attacks from one seat: ARP poison against client A, DNS spoof against client B.</span></div>
    <div class="role-card role-cli"><span class="rc-tag">CLIENT A · VICTIM 1</span><span class="rc-h">ARP-MITM victim</span><span class="rc-d">Logs in by IP over plaintext HTTP. Its <code>POST /login</code> is intercepted — Attack 1.</span></div>
    <div class="role-card role-cli2"><span class="rc-tag">CLIENT B · VICTIM 2</span><span class="rc-h">DNS-spoof victim</span><span class="rc-d">Visits <code>race.hq.lab</code> by name. The forged DNS answer sends it to the attacker — Attack 2.</span></div>
  </div>
  <p class="roles-note">Attack 1 (ARP) is already captured — the Packet Evidence slide shows the real Wireshark stream. Attack 2 (DNS) is launched live; its evidence slide fills in from the capture taken on the day.</p>`);

/* ============================================================ DNS SPOOF
   Attack 2. A SEPARATE attack from the ARP MITM. Honest framing: the client
   must reach the server BY NAME for DNS spoofing to have a step to attack —
   see docs/dns-spoofing-decision.md. Runbook: mitm/dns-spoof-runbook.md. */
const dnsSpoofSlide = simple(() => `
  <div class="eyebrow">ATTACK 2 · DNS SPOOFING</div>
  <h1 class="page-title">Forging the Name</h1>
  <p class="page-lede">ARP spoofing lies about a <i>MAC address</i>; DNS spoofing lies about a <i>name</i>. When client B asks "what is <code>race.hq.lab</code>?", the attacker answers first with its own IP — and the victim connects to the attacker believing it is HQ.</p>
  <div class="pipe">
    <div class="pipe-step"><span class="ps-n">1</span><div><span class="ps-h">Attacker is on-path</span><span class="ps-d">bettercap ARP-poisons client B so its DNS queries pass through the attacker (same position as Attack 1, different payload).</span></div></div>
    <div class="pipe-arrow">▼</div>
    <div class="pipe-step"><span class="ps-n">2</span><div><span class="ps-h">bettercap <code>dns.spoof</code> answers the query</span><span class="ps-d">A forged A-record maps <code>race.hq.lab</code> → the attacker's IP, racing ahead of the real resolver. No authentication on DNS means the victim accepts it.</span></div></div>
    <div class="pipe-arrow">▼</div>
    <div class="pipe-step"><span class="ps-n">3</span><div><span class="ps-h">Victim connects to the attacker</span><span class="ps-d">Client B opens <code>http://race.hq.lab:8080</code> and lands on the attacker's listener — a classic phishing / credential-harvest position.</span></div></div>
    <div class="pipe-arrow">▼</div>
    <div class="pipe-step"><span class="ps-n">4</span><div><span class="ps-h">The fix is the same root</span><span class="ps-d">TLS + certificate validation: the attacker can forge the name but not a trusted certificate for it, so the victim's browser refuses. DNSSEC authenticates the answer itself.</span></div></div>
  </div>
  <p class="pipe-note">This attack needs the client to use a <b>hostname</b> (<code>race.hq.lab</code>), which the IP-only graded path does not — that is exactly why <code>docs/dns-spoofing-decision.md</code> scoped it out of the <i>core</i> rubric. It is shown here as a <b>separate, additional</b> attack on a name-using client, run live. Runbook: <code>mitm/dns-spoof-runbook.md</code>.</p>`);

/* DNS evidence — placeholders until captured live on demo day. Same honest
   pattern as the ARP evidence slide: shows "AWAITING CAPTURE" until the files
   land in dashboard/assets/evidence/. */
const DNS_EVIDENCE = [
  { file: '17-dns-spoof-answer.png', title: 'Forged DNS answer',
    cap: 'Attacker Wireshark/bettercap, filter dns and dns.qry.name == "race.hq.lab" — the forged A-record resolving race.hq.lab to the attacker’s IP, ahead of (or instead of) the real resolver.' },
  { file: '18-dns-redirect.png', title: 'Victim lands on the attacker',
    cap: 'Client B reaching http://race.hq.lab:8080 and connecting to the attacker’s IP instead of HQ — the redirect that DNS spoofing achieves. Confirms the name was successfully forged, not just queried.' },
];
const dnsEvidenceSlide = {
  mount() {
    const page = el('div', 'page'); const pad = el('div', 'page-pad');
    pad.innerHTML = `
      <div class="eyebrow">ATTACK 2 · DNS — THE PROOF</div>
      <h1 class="page-title">DNS Evidence</h1>
      <p class="page-lede">Captured live during the demo. A DNS query in a capture only shows a <i>question</i> was asked; these two together show the <b>forged answer</b> and the victim <b>landing on the attacker</b> — which is what makes it a spoof, not just a lookup.</p>
      <div class="ev-grid ev-grid-2" id="dns-ev-grid"></div>
      <p class="ev-note">Capture these on demo day with <code>mitm/dns-spoof-runbook.md</code> and drop them into <code>dashboard/assets/evidence/</code> — this slide picks them up with no code change, exactly like Attack 1's evidence.</p>`;
    page.appendChild(pad);
    const grid = $('#dns-ev-grid', pad);
    DNS_EVIDENCE.forEach((e, i) => {
      const fig = el('figure', 'ev-fig');
      const src = `assets/evidence/${e.file}`;
      const frame = el('div', 'ev-frame');
      const img = el('img', 'ev-img');
      img.alt = e.title; img.loading = 'lazy';
      img.onerror = () => { frame.classList.add('is-missing'); img.remove();
        frame.appendChild(el('div', 'ev-missing',
          `<span class="evm-tag">AWAITING CAPTURE</span><span class="evm-file">${src}</span><span class="evm-hint">Capture live on demo day — see the DNS runbook.</span>`)); };
      img.onload = () => { frame.classList.add('is-live');
        frame.style.cursor = 'zoom-in';
        frame.onclick = () => lightbox.open(src, e.cap); };
      img.src = src;
      frame.appendChild(img);
      const num = el('span', 'ev-num'); num.textContent = String(i + 1);
      frame.appendChild(num);
      const cap = el('figcaption', 'ev-cap');
      cap.innerHTML = `<span class="evc-t">${e.title}</span><span class="evc-d"></span>`;
      $('.evc-d', cap).textContent = e.cap;
      fig.append(frame, cap);
      grid.appendChild(fig);
    });
    return page;
  },
  unmount() {},
};

/* ============================================================ SLIDE LIST
   Live modules (hero/console/topology/mitm) keep mount/unmount + polling via
   `live`. Content slides are static. Order = the keynote narrative. */
SLIDES.push(
  { section: 'OPENING',            mod: titleSlide },
  { section: 'OVERVIEW',      mod: overviewSlide },
  { section: 'LIVE · THE STAGE',   mod: hero,          live: 'stage' },
  { section: 'LIVE · HTTP LAYER',  mod: consolePage,   live: 'console' },
  { section: 'ARCHITECTURE',  mod: architectureSlide },
  { section: 'INFRA · TOPOLOGY',   mod: topologyPage,  live: 'topology' },
  { section: 'ATTACK 1 · ARP EVIDENCE', mod: evidenceSlide },
  { section: 'ATTACK 1 · PIPELINE',     mod: pipelineSlide },
  { section: 'LIVE · MITM THEATRE',          mod: mitmPage,      live: 'mitm' },
  { section: 'LIVE DEMO · ROLES',       mod: demoRolesSlide },
  { section: 'ATTACK 2 · DNS SPOOF',    mod: dnsSpoofSlide },
  { section: 'ATTACK 2 · DNS EVIDENCE', mod: dnsEvidenceSlide },
  { section: 'VERIFICATION',            mod: verificationSlide },
  { section: 'CONCLUSION',              mod: conclusionSlide },
);

/* ================================================================ BOOT */
async function boot() {
  // HQ server address precedence: ?hq=ip:port deep-link wins; otherwise the
  // proxy's configured default (/api/config -- 127.0.0.1:8080 locally, or
  // RALLY_RACE_CONTROL in a lab); the hardcoded localhost in state is only a
  // fallback if /api/config can't be reached.
  const hq = new URLSearchParams(location.search).get('hq');
  if (hq) {
    state.server = hq.trim();
  } else {
    try {
      const cfg = await getJSON('/api/config');
      if (cfg.default_server) state.server = cfg.default_server;
    } catch { /* keep localhost fallback */ }
  }

  // server address input (lives in the keynote chrome). An INPUT swallows the
  // arrow keys itself (caret movement), and the global handler ignores it too,
  // so typing an IP never changes slides.
  const input = $('#server-addr');
  input.value = state.server;
  input.addEventListener('change', () => { state.server = input.value.trim() || state.server; pollHealth(); pollLeaderboard(); toast('HQ server set to ' + state.server); });

  // on-screen nav (shares the same deck state as the keyboard)
  $('#nav-prev').addEventListener('click', prev);
  $('#nav-next').addEventListener('click', next);
  $('#btn-fs').addEventListener('click', toggleFullscreen);
  $('#lightbox-close').addEventListener('click', () => lightbox.close());
  $('#lightbox').addEventListener('click', e => { if (e.target.id === 'lightbox') lightbox.close(); });

  // keyboard: arrows/space move slides; Home/End jump; F fullscreen; Esc
  // closes the lightbox or exits fullscreen. Never fires while a form control
  // (input/select/textarea/button) is focused, so controls keep working.
  const EDITABLE = new Set(['INPUT', 'SELECT', 'TEXTAREA']);
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (lightbox.isOpen) { lightbox.close(); e.preventDefault(); }
      else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      return;
    }
    if (lightbox.isOpen) return;                 // let no slide nav happen over the viewer
    const t = e.target;
    if (EDITABLE.has(t.tagName) || t.isContentEditable) return;   // don't hijack controls
    if (t.tagName === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return; // let buttons activate
    switch (e.key) {
      case 'ArrowRight': case 'ArrowDown': case 'PageDown': case ' ': next(); e.preventDefault(); break;
      case 'ArrowLeft':  case 'ArrowUp':   case 'PageUp':            prev(); e.preventDefault(); break;
      case 'Home': goto(0); e.preventDefault(); break;
      case 'End':  goto(SLIDES.length - 1); e.preventDefault(); break;
      case 'f': case 'F': toggleFullscreen(); break;
    }
  });

  // deep-link via hash (#<index>); default to the title slide.
  const h = parseInt((location.hash || '').slice(1), 10);
  const start = Number.isInteger(h) ? h : 0;
  goto(start, { push: false });

  // discoverable hint fades after a moment; any key/click dismisses it early.
  const hint = $('#deck-hint');
  const hideHint = () => hint.classList.add('gone');
  setTimeout(hideHint, 5200);
  window.addEventListener('keydown', hideHint, { once: true });
  stageEl.addEventListener('click', hideHint, { once: true });

  // clocks + polling (unchanged — every number stays live across slides)
  tickClock(); setInterval(tickClock, 1000);
  pollHealth(); pollLeaderboard(); pollEvents();
  setInterval(pollHealth, 2500);
  setInterval(pollLeaderboard, 3000);
  setInterval(pollEvents, 2000);

  if (REDUCED) toast('Reduced-motion on — ambient animation disabled, all data still live.', 4000);
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen().catch(() => toast('Fullscreen blocked by the browser — the keynote still works windowed.'));
}

document.addEventListener('DOMContentLoaded', boot);
