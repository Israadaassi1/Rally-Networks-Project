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
  server: '192.168.100.10:8080',
  health: { code: null, body: null },      // live /health
  riders: [],                               // live /leaderboard
  events: [],                               // real MITM captures (from bridge)
  seenCodes: new Set(),                     // graded codes actually fired live
  page: 'stage',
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
      state.riders = parsed.leaderboard || [];
    }
  } catch { /* keep last-known; hero reads live anyway */ }
  if (state.page === 'stage') hero.syncRiders();
  if (state.page === 'briefing') { /* static */ }
}

async function pollEvents() {
  try {
    const d = await getJSON('/api/mitm-events');
    state.events = d.events || [];
  } catch { /* keep last */ }
  if (state.page === 'mitm') pages.mitm.syncReveal();
  updateTier();
}

async function trigger(id) {
  const r = await fetch('/api/trigger' + base(), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
  });
  return r.json();   // {label, method, path, status_code, body}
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
  if (state.page === 'topology') pages.topology.syncHealth();
  if (state.page === 'stage') hero.healthGlow = up;
}

/* ================================================================ ROUTER
   Shared-element morph via the View Transitions API. The red chevron rail
   persists in the DOM across swaps (continuous red); the routed content
   crossfades. Reduced motion / unsupported → instant swap.               */
const view = $('#view');
function navigate(name, { push = true } = {}) {
  if (!pages[name] || name === state.page) { if (name === state.page) return; }
  const prev = state.page;
  const run = () => {
    if (pages[prev] && pages[prev].unmount) pages[prev].unmount();
    state.page = name;
    document.body.dataset.page = name;
    view.innerHTML = '';
    view.appendChild(pages[name].mount());
    $$('.rail-btn').forEach(b => b.setAttribute('aria-current', b.dataset.nav === name ? 'page' : 'false'));
    view.focus({ preventScroll: true });
  };
  if (push) history.replaceState(null, '', '#' + name);
  if (!REDUCED && document.startViewTransition) document.startViewTransition(run);
  else run();
}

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
      <h1 class="hero-title">RALLY<br><span class="hl">RACE&#8209;CONTROL</span></h1>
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
    const r = this.canvas.getBoundingClientRect();
    this.canvas.width = r.width * this.dpr; this.canvas.height = r.height * this.dpr;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.W = r.width; this.H = r.height;
    if (REDUCED) this.draw(0);
  },
  loop() { this.t += 1; this.draw(this.t); this.raf = requestAnimationFrame(() => this.loop()); },
  draw(t) {
    const { ctx, W, H } = this; if (!W) return;
    // --- dusk sky: black -> deep red low glow ---
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0A0A0B'); sky.addColorStop(0.55, '#140708'); sky.addColorStop(1, '#2a0a08');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    // low dusk sun glow
    const sunX = W * 0.72, sunY = H * 0.52;
    const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, W * 0.4);
    glow.addColorStop(0, 'rgba(225,6,0,0.28)'); glow.addColorStop(1, 'rgba(225,6,0,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(225,6,0,0.5)';
    ctx.beginPath(); ctx.arc(sunX, sunY, 26, 0, Math.PI * 2); ctx.fill();

    // --- parallax dune bands (back->front, darker & taller to front) ---
    const bands = [
      { base: 0.62, amp: 18, col: '#3a2f22', spd: 0.15, ph: 0 },
      { base: 0.72, amp: 26, col: '#8A7355', spd: 0.28, ph: 1.6 },
      { base: 0.84, amp: 34, col: '#5a4a36', spd: 0.45, ph: 3.1 },
      { base: 0.96, amp: 40, col: '#1c160f', spd: 0.7,  ph: 4.4 },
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
      <div class="eyebrow">THE HTTP LAYER · 02</div>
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
      </div>`;
    page.appendChild(pad);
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
    return page;
  },
  unmount() {},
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
      <div class="eyebrow">THE INFRA LAYER · 03</div>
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
      g.appendChild(mk('rect', { x: n.x, y: n.y, width: 4, height: n.h, fill: n.id === 'a' ? '#E10600' : n.id === 'hq' ? '#19C37D' : '#D8C3A5' }));
      const title = mk('text', { x: n.x + 16, y: n.y + 28, class: 'node-title' }); title.textContent = n.title;
      const ip = mk('text', { x: n.x + 16, y: n.y + 52, class: 'node-ip' }); ip.textContent = n.ip;
      const role = mk('text', { x: n.x + 16, y: n.y + 72, class: 'node-role' }); role.textContent = n.role;
      g.append(title, ip, role);
      if (n.id === 'hq') { const beacon = mk('circle', { cx: n.x + n.w - 16, cy: n.y + n.h - 16, r: 6, fill: '#19C37D' }); beacon.id = 'hq-beacon'; g.appendChild(beacon); }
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
    const b = $('#hq-beacon', this.svg); if (b) b.setAttribute('fill', up ? '#19C37D' : '#E10600');
  },
};

/* =====================================================================
   PAGE 4 — MITM THEATRE : the showstopper. Presenter-driven visualization
   of the real attack, with a credential reveal wired ONLY to real captures.
   ===================================================================== */
const MITM_STATES = {
  before: { n: '01', label: 'Before', caption: '<strong>Clean link.</strong> Rider 44 talks straight to HQ. Green signal, nobody in the middle. This is the baseline you show first.' },
  during: { n: '02', label: 'During — ARP spoofed', caption: '<strong>Attacker in the middle.</strong> Rider 13 poisons ARP so the victim\'s traffic re-routes through it (red), then forwards to HQ — the victim notices nothing. The credential panel below stays ARMED until <code>capture_bridge.py</code> reports a <b>real</b> captured login.' },
  fix:    { n: '03', label: 'The Fix — TLS', caption: '<strong>HTTPS/TLS.</strong> Same login, now encrypted. The attacker sees only ciphertext and the victim would get a certificate warning on a forged cert. The closing argument, made visual.' },
};

const mitmPage = {
  raf: null, t: 0,
  mount() {
    const page = el('div', 'page'); const pad = el('div', 'page-pad');
    pad.innerHTML = `
      <div class="eyebrow">THE ATTACK LAYER · 04</div>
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
      g.appendChild(mk('rect', { x: x - 60, y: y - 34, width: 120, height: 68, rx: 8, fill: '#141418', stroke: color, 'stroke-width': 2 }));
      g.appendChild(mk('text', { x, y: y - 4, 'text-anchor': 'middle', fill: '#F4F1EA', 'font-family': 'Bahnschrift, sans-serif', 'font-size': 15, 'font-weight': 700 }, label));
      g.appendChild(mk('text', { x, y: y + 16, 'text-anchor': 'middle', fill: '#8d8a82', 'font-family': 'Consolas, monospace', 'font-size': 11 }, sub));
      return g;
    };
    this.svg.innerHTML = '';
    // positions
    this.P = { victim: { x: 130, y: 150 }, hq: { x: 770, y: 150 }, attacker: { x: 450, y: 250 } };
    // signal line (gets re-pathed per state)
    this.sig = mk('path', { id: 'sig', fill: 'none', stroke: '#19C37D', 'stroke-width': 3 });
    this.svg.appendChild(this.sig);
    // moving packet
    this.pkt = mk('g', { id: 'pkt' });
    this.pktBox = mk('rect', { x: -26, y: -11, width: 52, height: 22, rx: 3, fill: '#F4F1EA' });
    this.pktTxt = mk('text', { x: 0, y: 5, 'text-anchor': 'middle', fill: '#0A0A0B', 'font-family': 'Consolas, monospace', 'font-size': 11, 'font-weight': 700 }, 'LOGIN');
    this.pkt.append(this.pktBox, this.pktTxt); this.svg.appendChild(this.pkt);
    // nodes on top
    this.svg.appendChild(node(this.P.victim.x, this.P.victim.y, 'RIDER 44', 'VICTIM', '#D8C3A5'));
    this.svg.appendChild(node(this.P.hq.x, this.P.hq.y, 'HQ', 'RACE-CONTROL', '#19C37D'));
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
      this.sig.setAttribute('stroke', '#19C37D'); this.sig.setAttribute('stroke-dasharray', '');
      this.attackerG.style.opacity = 0.3; this.pktTxt.textContent = 'LOGIN'; this.pktBox.setAttribute('fill', '#F4F1EA');
    } else if (k === 'during') {
      this.sig.setAttribute('d', `M ${v.x + 50} ${v.y + 20} Q ${a.x} ${a.y + 10} ${a.x} ${a.y - 34} M ${a.x} ${a.y - 34} Q ${a.x} ${a.y} ${h.x - 50} ${h.y + 20}`);
      this.sig.setAttribute('stroke', '#E10600'); this.sig.setAttribute('stroke-dasharray', '');
      this.attackerG.style.opacity = 1; this.pktTxt.textContent = 'LOGIN'; this.pktBox.setAttribute('fill', '#F4F1EA');
    } else {
      this.sig.setAttribute('d', `M ${v.x + 60} ${v.y} L ${h.x - 60} ${h.y}`);
      this.sig.setAttribute('stroke', '#19C37D'); this.sig.setAttribute('stroke-dasharray', '4 6');
      this.attackerG.style.opacity = 0.3; this.pktTxt.textContent = '◆▊⬢◣▚'; this.pktBox.setAttribute('fill', '#19C37D');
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
    if (!evs.length) {
      reveal.className = 'reveal armed';
      $('#reveal-title', r).textContent = 'CREDENTIAL CAPTURE · ARMED';
      return;
    }
    const e = evs[evs.length - 1];
    reveal.className = 'reveal hit';
    $('#reveal-title', r).textContent = 'CREDENTIALS INTERCEPTED';
    $('#rv-user', r).textContent = e.username ?? '—';
    $('#rv-pass', r).textContent = e.password ?? '—';
    $('#rv-ip', r).textContent = e.src_ip ?? 'unknown';
    $('#rv-ts', r).textContent = e.timestamp ?? '—';
    $('#reveal-foot', r).innerHTML = `Captured off the wire by <code>capture_bridge.py</code> — real plaintext from the live ARP-spoofed link. ${evs.length} event(s) recorded.`;
    const list = $('#reveal-list', r); list.innerHTML = '';
    evs.slice(-5).reverse().forEach(ev => {
      const r = el('div', 'rl-item', `${ev.timestamp} · ${ev.username} / ${ev.password} · src ${ev.src_ip || '?'}`);
      list.appendChild(r);
    });
  },
};

/* =====================================================================
   PAGE 5 — BRIEFING : text-sparse recap / fallback slide.
   ===================================================================== */
const briefScen = [
  ['200', '2', 'Success', 'GET /riders/7 returns the rider record.'],
  ['400', '4', 'Bad request', 'Malformed JSON body or non-numeric id.'],
  ['401', '4', 'Unauthorized', 'GET /admin with no / invalid bearer token.'],
  ['403', '4', 'Forbidden', 'Valid rider token, but not the admin role.'],
  ['404', '4', 'Not found', 'Unknown rider id or unknown route.'],
  ['405', '4', 'Method not allowed', 'DELETE on a GET-only route.'],
  ['500', '5', 'Server error', '/crash raises; handler maps it to a clean 500.'],
];
const briefingPage = {
  mount() {
    const page = el('div', 'page'); const pad = el('div', 'page-pad');
    pad.innerHTML = `
      <div class="eyebrow">THE CLOSING ARGUMENT · 05</div>
      <h1 class="page-title">Briefing</h1>
      <p class="page-lede">Everything the jury needs on one screen. Doubles as the fallback if the live link hiccups.</p>
      <div class="brief-grid">
        <div class="card">
          <div class="card-h">The 7 graded status codes</div>
          <div class="card-sub">Each is a real response from <code>server.py</code> on port 8080.</div>
          <ul class="brief-list">
            ${briefScen.map(([c, f, t, d]) => `<li><span class="bl-code" data-fam="${f}">${c}</span><span class="bl-desc"><b>${t}.</b> ${d}</span></li>`).join('')}
          </ul>
        </div>
        <div class="card">
          <div class="card-h">Architecture</div>
          <div class="card-sub">VirtualBox lab · intnet + NAT · std-lib Python only.</div>
          <div class="brief-arch">  RIDER 44 (victim)        RIDER 13 (attacker)
  .101  (DHCP lease)       .1xx  (DHCP lease)
        │                        │
        │   enp0s8 intnet        │  bettercap ARP spoof
        └───────────┬────────────┘  + capture_bridge.py
                    │
            ┌───────┴────────┐
            │  HQ RACE-CTRL  │  server.py :8080
            │ 192.168.100.10 │  /health /leaderboard
            │  enp0s3 NAT    │  /riders /admin /login
            └───────┬────────┘
                    │
            dashboard/server.py :9090
            (this UI — proxies real traffic)</div>
          <div class="brief-fix"><b>The fix:</b> the attack works because <code>POST /login</code> is plaintext HTTP. Wrap the link in TLS and the intercepted body becomes ciphertext — the attacker keeps the packets but loses the credentials.</div>
        </div>
      </div>`;
    page.appendChild(pad);
    return page;
  },
  unmount() {},
};

/* ---------------------------------------------------------------- pages */
const pages = { stage: hero, console: consolePage, topology: topologyPage, mitm: mitmPage, briefing: briefingPage };

/* ================================================================ BOOT */
function boot() {
  // optional ?hq=ip:port to seed the HQ server address (handy for a deep link
  // or a local preview); falls back to the default lab address otherwise.
  const hq = new URLSearchParams(location.search).get('hq');
  if (hq) state.server = hq.trim();

  // server address input
  const input = $('#server-addr');
  input.value = state.server;
  input.addEventListener('change', () => { state.server = input.value.trim() || state.server; pollHealth(); pollLeaderboard(); toast('HQ server set to ' + state.server); });

  // rail nav + keyboard 1-5
  $$('.rail-btn').forEach(b => b.addEventListener('click', () => navigate(b.dataset.nav)));
  window.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    const map = { '1': 'stage', '2': 'console', '3': 'topology', '4': 'mitm', '5': 'briefing' };
    if (map[e.key]) navigate(map[e.key]);
  });

  // deep-link via hash
  const start = (location.hash || '#stage').slice(1);
  state.page = pages[start] ? start : 'stage';
  document.body.dataset.page = state.page;
  view.appendChild(pages[state.page].mount());
  $$('.rail-btn').forEach(b => b.setAttribute('aria-current', b.dataset.nav === state.page ? 'page' : 'false'));

  // clocks + polling
  tickClock(); setInterval(tickClock, 1000);
  pollHealth(); pollLeaderboard(); pollEvents();
  setInterval(pollHealth, 2500);
  setInterval(pollLeaderboard, 3000);
  setInterval(pollEvents, 2000);

  if (REDUCED) toast('Reduced-motion on — ambient animation disabled, all data still live.', 4000);
}
document.addEventListener('DOMContentLoaded', boot);
