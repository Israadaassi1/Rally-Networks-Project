(function () {
  'use strict';
  var root = document.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  root.classList.add('js');

  var TOTAL = 7;
  var current = 1;
  var stages = [];
  for (var s = 1; s <= TOTAL; s++) stages[s] = document.getElementById('stage-' + s);
  var railBtns = Array.prototype.slice.call(document.querySelectorAll('.rail-btn'));
  var chevron = document.getElementById('chevron');

  /* ====================================================================
     STAGE 01 — Canvas dune field + pointer parallax (runs only when active)
     ==================================================================== */
  var bike = document.getElementById('bike');
  var numeral1 = stages[1].querySelector('.numeral');
  var canvas = document.getElementById('dunes');
  var ctx = canvas.getContext('2d');
  var target = { x: 0, y: 0 }, cur = { x: 0, y: 0 }, idle = 0;

  window.addEventListener('pointermove', function (e) {
    target.x = (e.clientX / innerWidth) * 2 - 1;
    target.y = (e.clientY / innerHeight) * 2 - 1;
    idle = 0;
  }, { passive: true });

  var W = 0, H = 0, dpr = 1, particles = [], t0 = performance.now();
  var MAX_PARTICLES = 60;
  var ridges = [
    { y: .58, amp: 26, f: .0032, sp: .00002, c: '#7a2a2c', par: 6 },
    { y: .68, amp: 34, f: .0026, sp: .00003, c: '#5e1f24', par: 12 },
    { y: .78, amp: 42, f: .0021, sp: .00004, c: '#3d151b', par: 20 },
    { y: .90, amp: 50, f: .0017, sp: .00005, c: '#1e0b10', par: 32 }
  ];
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    if (!W || !H) return;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    particles = [];
    for (var i = 0; i < MAX_PARTICLES; i++) particles.push(spawn(true));
  }
  function spawn(anywhere) {
    return { x: anywhere ? Math.random() * W : -10, y: H * (.35 + Math.random() * .5),
             r: .6 + Math.random() * 1.6, v: 18 + Math.random() * 40, a: .15 + Math.random() * .35 };
  }
  function ridgeY(r, x, t) {
    return H * r.y + Math.sin(x * r.f + t * r.sp * 1000) * r.amp + Math.sin(x * r.f * 2.3 + 1.7) * r.amp * .35;
  }
  function draw(now) {
    if (!W || !H) return;
    var t = (now - t0) / 1000;
    ctx.clearRect(0, 0, W, H);
    var sx = W * .72 + cur.x * -14, sy = H * .42 + cur.y * -8;
    var g = ctx.createRadialGradient(sx, sy, 0, sx, sy, H * .7);
    g.addColorStop(0, 'rgba(227,196,142,.34)');      /* dune-hi glow */
    g.addColorStop(.35, 'rgba(225,6,0,.10)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ridges.forEach(function (r, i) {
      var ox = cur.x * -r.par;
      ctx.beginPath(); ctx.moveTo(-20, H);
      for (var x = -20; x <= W + 20; x += 12) {
        var y = ridgeY(r, x - ox, t);
        if (i < 2) y += Math.sin(x * .05 + t * 2.2) * .6;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W + 20, H); ctx.closePath();
      ctx.fillStyle = r.c; ctx.fill();
      if (i === 1) {
        var rx = W * .30 - ox, ry = ridgeY(r, rx, t);
        ctx.save(); ctx.translate(rx, ry); ctx.fillStyle = '#0B0A0C';
        ctx.beginPath(); ctx.arc(-9, -3, 4.5, 0, 6.3); ctx.arc(9, -3, 4.5, 0, 6.3); ctx.fill();
        ctx.fillRect(-9, -9, 18, 3); ctx.fillRect(-2, -17, 5, 9);
        ctx.beginPath(); ctx.arc(1, -20, 3, 0, 6.3); ctx.fill(); ctx.restore();
      }
    });
    ctx.fillStyle = '#C19A6B';                        /* dune sand */
    for (var k = 0; k < particles.length; k++) {
      var p = particles[k];
      if (!reduce.matches) { p.x += p.v / 60; if (p.x > W + 10) particles[k] = p = spawn(false); }
      ctx.globalAlpha = p.a; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.3); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  var running = false;
  function frame(now) {
    idle += 1;
    if (idle > 180) { target.x = Math.sin(now / 2600) * .35; target.y = Math.cos(now / 3400) * .18; }
    cur.x += (target.x - cur.x) * .06;
    cur.y += (target.y - cur.y) * .06;
    bike.style.transform = 'translate3d(' + (cur.x * -22).toFixed(2) + 'px,' + (cur.y * -12).toFixed(2) + 'px,0)';
    numeral1.style.translate = (cur.x * 10).toFixed(2) + 'px ' + (cur.y * 6).toFixed(2) + 'px';
    draw(now);
    if (running) requestAnimationFrame(frame);
  }
  function stage1Start() {
    if (current !== 1 || document.hidden) { running = false; return; }
    if (reduce.matches) { running = false; draw(performance.now()); return; }
    if (!running) { running = true; requestAnimationFrame(frame); }
  }
  function stage1Stop() { running = false; }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stage1Stop(); else stage1Start();
  });
  reduce.addEventListener('change', stage1Start);
  window.addEventListener('resize', function () { resize(); if (!running) draw(performance.now()); });

  /* ====================================================================
     ROUTER — stage navigation with View-Transitions morph + fallback
     ==================================================================== */
  function moveChevron(n) {
    // slide the rail chevron down to the active button
    var btn = railBtns[n - 1];
    if (!btn || !chevron) return;
    var rail = btn.closest('.rail');
    var top = btn.getBoundingClientRect().top - rail.getBoundingClientRect().top;
    chevron.style.transform = 'translateY(' + top + 'px)';
  }

  function paint(n) {
    for (var i = 1; i <= TOTAL; i++) {
      var st = stages[i];
      var on = (i === n);
      st.hidden = !on;
      st.classList.toggle('is-active', on);
      st.classList.remove('go');
    }
    railBtns.forEach(function (b, idx) {
      var on = (idx + 1 === n);
      b.classList.toggle('is-active', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    // replay the incoming entrance on the next frame
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { stages[n].classList.add('go'); });
    });
    current = n;
    if (n === 1) { resize(); stage1Start(); } else stage1Stop();
    moveChevron(n);
  }

  function go(n) {
    n = Math.max(1, Math.min(TOTAL, n));
    if (n === current) return;
    if (!reduce.matches && document.startViewTransition) {
      document.startViewTransition(function () { paint(n); });
    } else {
      paint(n);
    }
  }

  railBtns.forEach(function (b) {
    b.addEventListener('click', function () { go(+b.getAttribute('data-go')); });
  });

  /* ---------- Stage 03: RUN ALL replay (visual only — not a live call) ---------- */
  var runBtn = document.getElementById('runAll');
  var towerRows = document.getElementById('towerRows');
  var runTimers = [];
  function runTower() {
    if (!towerRows) return;
    runTimers.forEach(clearTimeout); runTimers = [];
    var rows = towerRows.querySelectorAll('li');
    rows.forEach(function (r) { r.classList.remove('firing'); });
    if (reduce.matches) return;                 /* reduced motion: rows already shown, no flashing */
    rows.forEach(function (r, i) {
      runTimers.push(setTimeout(function () {
        r.classList.add('firing');
        runTimers.push(setTimeout(function () { r.classList.remove('firing'); }, 520));
      }, i * 180));
    });
  }
  if (runBtn) runBtn.addEventListener('click', runTower);
  var home = document.querySelector('.rail-home');
  if (home) home.addEventListener('click', function () { go(1); });

  /* ====================================================================
     INTRO handoff (unchanged) + keyboard
     ==================================================================== */
  function buildStage1() {
    stage1Start();
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        stages[1].classList.add('go');
        if (!reduce.matches && bike.animate) {
          bike.animate([{ translate: '18vw 0' }, { translate: '0 0' }],
            { duration: 1250, delay: 500, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
        }
        moveChevron(1);
      });
    });
  }

  var intro = document.getElementById('intro');
  var video = document.getElementById('introVideo');
  var skip = document.getElementById('introSkip');
  var began = false;
  function reveal() {
    if (began) return; began = true;
    intro.classList.add('is-done');
    setTimeout(function () { intro.style.display = 'none'; }, 700);
    buildStage1();
  }
  function noIntro() { if (began) return; began = true; root.classList.add('no-intro'); buildStage1(); }

  resize();
  var ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  ready.then(function () {
    if (reduce.matches || !video || !video.play) { noIntro(); return; }
    video.addEventListener('ended', reveal);
    video.addEventListener('error', noIntro);
    var p = video.play();
    if (p && p.catch) p.catch(noIntro);
    setTimeout(function () { if (!began && video.currentTime === 0) noIntro(); }, 2500);
  });
  if (skip) skip.addEventListener('click', reveal);

  document.addEventListener('keydown', function (e) {
    if (!began) {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); reveal(); }
      return;
    }
    if (e.key >= '1' && e.key <= '7') { go(+e.key); return; }
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); go(current + 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); go(current - 1); }
  });

  window.addEventListener('resize', function () { moveChevron(current); });
})();
