/* =====================================================================
   ACER Innovation Symposium 2027 — UI layer
   Countdown, navigation, intro, animated logo, reveals, counters,
   zone map, project jumper, lightbox, programme timeline.
   Everything animates from ONE requestAnimationFrame loop (ACER.ticker).
   ===================================================================== */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ------------------------------------------------------------------
     Shared namespace: state, event bus, single RAF ticker
     ------------------------------------------------------------------ */
  var ACER = window.ACER = {
    reduced: reduceMQ.matches,
    state: {
      scrollY: window.pageYOffset || 0,
      scrollVel: 0,            // px per second (smoothed)
      vw: window.innerWidth,
      vh: window.innerHeight,
      docH: 1,
      pointer: { x: 0, y: 0, active: false },
      dragYaw: 0,              // accumulated horizontal drag (radians-ish)
      warp: 0,                 // 0..1 intro warp intensity
      projectFocus: [],        // 0..1 per project, how centred its stage is
      projectSide: [],         // +1 planet on right, -1 planet on left (desktop)
      activeProject: 0,
      projectsVis: 0,          // 0..1 how much the project journey fills the view
      anchors: [],             // section boundary positions (px) for ring gates
      mobile: window.innerWidth < 861
    },
    bus: {
      _h: {},
      on: function (n, f) { (this._h[n] = this._h[n] || []).push(f); },
      emit: function (n, d) { (this._h[n] || []).forEach(function (f) { f(d); }); }
    },
    ticker: {
      _fns: [],
      add: function (f) { this._fns.push(f); },
      remove: function (f) { var i = this._fns.indexOf(f); if (i > -1) this._fns.splice(i, 1); }
    }
  };
  var S = ACER.state;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeOutExpo(t) { return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t); }
  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }

  /* ------------------------------------------------------------------
     The single animation loop
     ------------------------------------------------------------------ */
  var lastT = 0, lastScroll = S.scrollY;
  function frame(now) {
    var t = now / 1000;
    var dt = lastT ? Math.min(0.1, t - lastT) : 0.016;
    lastT = t;
    // smoothed scroll velocity
    var y = window.pageYOffset || 0;
    S.scrollY = y;
    var v = (y - lastScroll) / Math.max(dt, 0.001);
    lastScroll = y;
    S.scrollVel = lerp(S.scrollVel, v, 0.18);
    var fns = ACER.ticker._fns;
    for (var i = 0; i < fns.length; i++) {
      try { fns[i](t, dt); } catch (e) { fns.splice(i, 1); i--; if (window.console) console.warn(e); }
    }
    requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------
     Layout cache (positions measured on resize, used every frame)
     ------------------------------------------------------------------ */
  var stages = [], sections = [], navLinks = [];
  var layout = { stages: [], chapters: [], snaps: [], journeyTop: 0, journeyBottom: 0, sections: [] };

  function pageTop(el) { var r = el.getBoundingClientRect(); return r.top + (window.pageYOffset || 0); }

  function measure() {
    S.vw = window.innerWidth;
    S.vh = window.innerHeight;
    S.mobile = S.vw < 861;
    S.docH = Math.max(1, doc.documentElement.scrollHeight - S.vh);
    layout.stages = stages.map(function (st) { return { top: pageTop(st), h: st.offsetHeight }; });
    layout.chapters = chapters.map(function (c) { return { top: pageTop(c), h: c.offsetHeight }; });
    layout.snaps = snapEls.map(function (e) { return pageTop(e) + e.offsetHeight / 2; });
    var j = $('.journey');
    if (j) { layout.journeyTop = pageTop(j); layout.journeyBottom = layout.journeyTop + j.offsetHeight; }
    layout.sections = sections.map(function (s) { return { id: s.id, top: pageTop(s), h: s.offsetHeight }; });
    S.anchors = layout.sections.slice(1).map(function (s) { return s.top; });
    S.projectSide = stages.map(function (st) { return st.getAttribute('data-side') === 'right' ? -1 : 1; });
    layoutTimeline();
    ACER.bus.emit('layout');
  }
  var measureQueued = false;
  function queueMeasure() {
    if (measureQueued) return;
    measureQueued = true;
    requestAnimationFrame(function () { measureQueued = false; measure(); });
  }

  /* ------------------------------------------------------------------
     Navigation
     ------------------------------------------------------------------ */
  function initNav() {
    var toggle = $('#nav-toggle'), menu = $('#nav-menu');
    navLinks = $$('#nav-menu a');
    function setOpen(open) {
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      menu.classList.toggle('is-open', open);
    }
    toggle.addEventListener('click', function () { setOpen(toggle.getAttribute('aria-expanded') !== 'true'); });
    navLinks.forEach(function (a) { a.addEventListener('click', function () { setOpen(false); }); });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') { setOpen(false); toggle.focus(); }
    });
    doc.addEventListener('click', function (e) {
      if (menu.classList.contains('is-open') && !menu.contains(e.target) && !toggle.contains(e.target)) setOpen(false);
    });
    // Move focus to the target section for keyboard users after anchor jumps
    $$('a[href^="#"]').forEach(function (a) {
      a.addEventListener('click', function () {
        var id = a.getAttribute('href').slice(1);
        var target = id && doc.getElementById(id);
        if (!target) return;
        if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        setTimeout(function () { target.focus({ preventScroll: true }); }, ACER.reduced ? 0 : 700);
      });
    });
  }
  var activeNavId = '', navHidden = null;
  function updateNavVisibility() {
    // nav stays hidden on the landing section; appears once the next section is reached
    var next = layout.sections[1];
    var hide = next ? S.scrollY < next.top - S.vh * 0.5 : false;
    if (hide === navHidden) return;
    navHidden = hide;
    root.classList.toggle('nav-hidden', hide);
    if (hide) { var t = $('#nav-toggle'); if (t && t.getAttribute('aria-expanded') === 'true') t.click(); }
  }
  function updateNavActive() {
    updateNavVisibility();
    var probe = S.scrollY + S.vh * 0.35, id = '';
    for (var i = 0; i < layout.sections.length; i++) if (layout.sections[i].top <= probe) id = layout.sections[i].id;
    if (id === activeNavId) return;
    activeNavId = id;
    navLinks.forEach(function (a) {
      var on = a.getAttribute('href') === '#' + id;
      a.classList.toggle('is-active', on);
      if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
  }

  /* ------------------------------------------------------------------
     Countdown (reads EVENT_START / EVENT_END from js/config.js)
     ------------------------------------------------------------------ */
  var cd = {};
  function parseEventDate(v) {
    if (typeof v !== 'string' || /MM|DD/.test(v)) return null;
    var d = new Date(v);
    return isNaN(d.getTime()) ? null : d;
  }
  function sgParts(date) {
    var parts = {};
    try {
      new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Singapore', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
        .formatToParts(date).forEach(function (p) { parts[p.type] = p.value; });
    } catch (e) {
      var u = new Date(date.getTime() + 8 * 3600e3);
      parts = { year: String(u.getUTCFullYear()), month: ('0' + (u.getUTCMonth() + 1)).slice(-2), day: ('0' + u.getUTCDate()).slice(-2), hour: ('0' + u.getUTCHours()).slice(-2), minute: ('0' + u.getUTCMinutes()).slice(-2) };
    }
    return parts;
  }
  function initCountdown() {
    cd.start = parseEventDate(typeof EVENT_START !== 'undefined' ? EVENT_START : null);
    cd.end = parseEventDate(typeof EVENT_END !== 'undefined' ? EVENT_END : null);
    if (cd.start && (!cd.end || cd.end <= cd.start)) cd.end = new Date(cd.start.getTime() + 3 * 3600e3);
    cd.grid = $('#countdown-grid');
    cd.status = $('#countdown-status');
    cd.dateEl = $('#countdown-date');
    cd.units = {};
    $$('.cd-digits', cd.grid).forEach(function (el) { cd.units[el.getAttribute('data-unit')] = { el: el, val: null }; });
    cd.lastSec = -1;
    cd.mode = '';
    if (cd.start) {
      var p = sgParts(cd.start);
      var label;
      try {
        label = new Intl.DateTimeFormat('en-SG', { timeZone: 'Asia/Singapore', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(cd.start);
      } catch (e) { label = p.day + '/' + p.month + '/' + p.year; }
      cd.dateEl.textContent = label + ' · ' + p.hour + p.minute + 'H';
    }
    tickCountdown();
    updateProgrammeNow();
  }
  function setDigits(unit, value) {
    var u = cd.units[unit];
    var str = value < 10 ? '0' + value : String(value);
    if (u.val === str) return;
    var prev = u.val || '';
    if (!u.spans || u.spans.length !== str.length) {
      u.el.innerHTML = '';
      u.spans = [];
      for (var i = 0; i < str.length; i++) { var s = doc.createElement('span'); s.className = 'd'; u.el.appendChild(s); u.spans.push(s); }
      prev = '';
    }
    for (var k = 0; k < str.length; k++) {
      if (prev.charAt(k) !== str.charAt(k)) {
        var sp = u.spans[k];
        sp.textContent = str.charAt(k);
        if (!ACER.reduced) { sp.classList.remove('flip'); void sp.offsetWidth; sp.classList.add('flip'); }
      }
    }
    u.val = str;
  }
  function setMode(mode, text) {
    if (cd.mode === mode) return;
    cd.mode = mode;
    if (mode === 'count') { cd.grid.hidden = false; cd.status.hidden = true; }
    else { cd.grid.hidden = true; cd.status.hidden = false; cd.status.textContent = text; }
  }
  function tickCountdown() {
    var now = Date.now();
    var sec = Math.floor(now / 1000);
    if (sec === cd.lastSec) return;
    cd.lastSec = sec;
    if (!cd.start) { setMode('tba', 'Date to be announced'); return; }
    if (now < cd.start.getTime()) {
      setMode('count');
      var diff = Math.floor((cd.start.getTime() - now) / 1000);
      setDigits('d', Math.floor(diff / 86400));
      setDigits('h', Math.floor(diff % 86400 / 3600));
      setDigits('m', Math.floor(diff % 3600 / 60));
      setDigits('s', diff % 60);
      cd.grid.setAttribute('aria-label', 'Countdown to the symposium: ' + Math.floor(diff / 86400) + ' days');
    } else if (now < cd.end.getTime()) {
      setMode('live', 'Happening Now');
    } else {
      setMode('done', 'Thank you for joining us');
    }
    if (sec % 30 === 0) updateProgrammeNow();
  }

  /* ------------------------------------------------------------------
     Hero logo: tilt, float, orbital rings, star flare, chrome glint
     ------------------------------------------------------------------ */
  // Positions inside the logo image, as fractions of its width / height
  var LOGO = {
    star: { x: 0.5015, y: 0.203 },       // top star inside the porthole
    horizon: { x: 0.5015, y: 0.445 },    // sunburst on the planet horizon
    lowStar: { x: 0.5015, y: 0.902 },    // small star under "2027"
    text: { x0: 0.12, x1: 0.895, y0: 0.655, y1: 0.815 } // "SYMPOSIUM" band
  };
  var fx = { ring: 1, flare: 1, text: 1, visible: true, glintAt: 2.2 };
  var tilt = { tx: 0, ty: 0, x: 0, y: 0, orient: false };

  function initLogo() {
    var stage = $('#logo-stage'), floatEl = $('#logo-float'), img = $('#logo-img'), cvs = $('#logo-fx');
    var ctx = cvs.getContext('2d');
    var off = doc.createElement('canvas'), octx = off.getContext('2d');
    var W = 0, H = 0, dpr = 1;
    function size() {
      var r = cvs.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, S.mobile ? 1.5 : 2);
      W = Math.max(1, Math.round(r.width * dpr)); H = Math.max(1, Math.round(r.height * dpr));
      cvs.width = W; cvs.height = H;
    }
    size();
    if (window.ResizeObserver) new ResizeObserver(size).observe(cvs); else window.addEventListener('resize', size);

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { fx.visible = en[0].isIntersecting; }, { rootMargin: '80px' }).observe(stage);
    }

    // Pointer tilt (desktop) ------------------------------------------
    window.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch' || tilt.orient) return;
      tilt.tx = (e.clientX / S.vw) * 2 - 1;
      tilt.ty = (e.clientY / S.vh) * 2 - 1;
    }, { passive: true });

    // Device orientation tilt (mobile). iOS needs explicit permission.
    var btn = $('#tilt-btn');
    function onOrient(e) {
      if (e.gamma == null) return;
      tilt.orient = true;
      tilt.tx = clamp(e.gamma / 30, -1, 1);
      tilt.ty = clamp((e.beta - 45) / 30, -1, 1);
    }
    var coarse = window.matchMedia('(pointer: coarse)').matches;
    if (coarse && window.DeviceOrientationEvent && !ACER.reduced) {
      if (typeof DeviceOrientationEvent.requestPermission === 'function') {
        btn.hidden = false;
        btn.addEventListener('click', function () {
          DeviceOrientationEvent.requestPermission().then(function (res) {
            if (res === 'granted') window.addEventListener('deviceorientation', onOrient, { passive: true });
            btn.hidden = true;
          }).catch(function () { btn.hidden = true; });
        });
      } else {
        window.addEventListener('deviceorientation', onOrient, { passive: true });
      }
    }

    // Orbital rings: 3D circles around the logo centre
    var rings = [
      { r: 0.47, tiltX: 1.30, tiltZ: -0.10, spin: 0.22, prec: 0.05, col: [245, 185, 65], w: 1.6, phase: 0 },
      { r: 0.42, tiltX: 1.18, tiltZ: 0.22, spin: -0.16, prec: -0.04, col: [255, 217, 138], w: 1.1, phase: 2.1 },
      { r: 0.36, tiltX: 1.42, tiltZ: -0.32, spin: 0.30, prec: 0.07, col: [124, 196, 255], w: 1.0, phase: 4.2 }
    ];
    var SEG = 120;

    function draw(t) {
      if (!fx.visible) return;
      // Tilt + float on the DOM layer
      tilt.x = lerp(tilt.x, tilt.tx, 0.06);
      tilt.y = lerp(tilt.y, tilt.ty, 0.06);
      var fl = ACER.reduced ? 0 : Math.sin(t * 0.9) * 8;
      var ry = ACER.reduced ? 0 : tilt.x * 9, rx = ACER.reduced ? 0 : -tilt.y * 6;
      floatEl.style.transform = 'translate3d(0,' + fl.toFixed(2) + 'px,0) rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg)';

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      // logo rect inside the canvas (canvas is 130% x 150% of the logo, offset -15% / -25%)
      var lw = W / 1.3, lh = H / 1.5, lx = W * 0.15 / 1.3, ly = H * 0.25 / 1.5;
      var cx = lx + lw * 0.5, cy = ly + lh * 0.47;
      ctx.globalCompositeOperation = 'lighter';

      // --- rings
      for (var k = 0; k < rings.length; k++) {
        var R = rings[k];
        var prog = clamp(fx.ring * 1.25 - k * 0.12, 0, 1);
        if (prog <= 0) continue;
        var rad = R.r * lw;
        var ang = R.tiltX + (ACER.reduced ? 0 : Math.sin(t * R.prec * 3 + R.phase) * 0.06);
        var rotZ = R.tiltZ + (ACER.reduced ? 0 : Math.sin(t * R.prec * 2 + R.phase) * 0.05);
        var spin = ACER.reduced ? R.phase : t * R.spin + R.phase;
        var cosA = Math.cos(ang), sinA = Math.sin(ang), cosZ = Math.cos(rotZ), sinZ = Math.sin(rotZ);
        var n = Math.floor(SEG * prog);
        var px0 = 0, py0 = 0;
        for (var s = 0; s <= n; s++) {
          var th = (s / SEG) * Math.PI * 2 + spin;
          var x = Math.cos(th) * rad, y0 = Math.sin(th) * rad;
          var y = y0 * cosA, z = y0 * sinA;               // tilt around X
          var X = x * cosZ - y * sinZ, Y = x * sinZ + y * cosZ; // roll around Z
          var px = cx + X, py = cy + Y;
          if (s > 0) {
            var front = z > 0 ? 1 : 0.28;                   // back half dimmer (behind the logo)
            var a = front * (0.35 + 0.65 * (s / SEG)) * 0.75;
            ctx.strokeStyle = 'rgba(' + R.col[0] + ',' + R.col[1] + ',' + R.col[2] + ',' + a.toFixed(3) + ')';
            ctx.lineWidth = R.w * dpr * (z > 0 ? 1.3 : 0.8);
            ctx.beginPath(); ctx.moveTo(px0, py0); ctx.lineTo(px, py); ctx.stroke();
          }
          px0 = px; py0 = py;
        }
        // travelling bead
        if (prog >= 1) {
          var bth = t * R.spin * 3.2 + R.phase * 2;
          var bx = Math.cos(bth) * rad, by0 = Math.sin(bth) * rad;
          var by = by0 * cosA, bz = by0 * sinA;
          var BX = cx + bx * cosZ - by * sinZ, BY = cy + bx * sinZ + by * cosZ;
          glow(BX, BY, (bz > 0 ? 9 : 5) * dpr, R.col, bz > 0 ? 0.9 : 0.35);
        }
      }

      // --- star flare + lens streaks
      var f = fx.flare;
      if (f > 0) {
        var sx = lx + lw * LOGO.star.x, sy = ly + lh * LOGO.star.y;
        var pulse = ACER.reduced ? 1 : 0.82 + 0.18 * Math.sin(t * 2.4) + 0.06 * Math.sin(t * 7.3);
        var ig = f < 1 ? Math.sin(f * Math.PI) * 1.6 + f : 1;   // ignition overshoot
        var s1 = lw * 0.05 * pulse * ig;
        glow(sx, sy, s1, [255, 236, 190], 0.9 * f);
        glow(sx, sy, s1 * 2.4, [245, 185, 65], 0.25 * f);
        // spikes
        spike(sx, sy, lw * 0.16 * pulse * ig, 1.6 * dpr, 0, [255, 230, 170], 0.85 * f);
        spike(sx, sy, lh * 0.20 * pulse * ig, 1.6 * dpr, Math.PI / 2, [255, 230, 170], 0.85 * f);
        spike(sx, sy, lw * 0.06 * pulse, 1.1 * dpr, Math.PI / 4 + (ACER.reduced ? 0 : t * 0.15), [255, 255, 255], 0.5 * f);
        spike(sx, sy, lw * 0.06 * pulse, 1.1 * dpr, -Math.PI / 4 + (ACER.reduced ? 0 : t * 0.15), [255, 255, 255], 0.5 * f);
        // anamorphic streak (blue)
        spike(sx, sy, lw * 0.42 * pulse * ig, 2.2 * dpr, 0, [124, 196, 255], 0.35 * f);
        // horizon sunburst
        var hx = lx + lw * LOGO.horizon.x, hy = ly + lh * LOGO.horizon.y;
        glow(hx, hy, lw * 0.07 * (0.9 + 0.1 * Math.sin(t * 1.7)), [255, 200, 120], 0.35 * f);
        spike(hx, hy, lw * 0.30 * pulse, 1.4 * dpr, 0, [255, 190, 110], 0.4 * f);
        // lower star twinkle
        var lsx = lx + lw * LOGO.lowStar.x, lsy = ly + lh * LOGO.lowStar.y;
        var tw = ACER.reduced ? 0.8 : 0.6 + 0.4 * Math.sin(t * 3.1 + 1);
        spike(lsx, lsy, lw * 0.05 * tw, 1.2 * dpr, 0, [255, 220, 150], 0.6 * f);
        spike(lsx, lsy, lh * 0.07 * tw, 1.2 * dpr, Math.PI / 2, [255, 220, 150], 0.6 * f);
        // ghosts along the line from the star through the centre, opposite the pointer
        if (!ACER.reduced) {
          var gx = cx - tilt.x * lw * 0.25, gy = cy + lh * 0.25 - tilt.y * lh * 0.2;
          var cols = [[63, 240, 255], [192, 76, 255], [255, 115, 0]];
          for (var g = 1; g <= 3; g++) {
            var tt = g * 0.45;
            ghost(lerp(sx, gx, tt), lerp(sy, gy, tt), lw * (0.012 + g * 0.008), cols[g - 1], 0.14 * f * pulse);
          }
        }
      }

      // --- chrome glint across "SYMPOSIUM"
      if (!ACER.reduced && fx.text >= 1 && img.complete && img.naturalWidth) {
        var period = 4.6, gt = ((t - fx.glintAt) % period + period) % period;
        if (t > fx.glintAt && gt < 1.0) {
          var p = easeOutCubic(gt / 1.0);
          var tx0 = lw * LOGO.text.x0, tx1 = lw * LOGO.text.x1, ty0 = lh * LOGO.text.y0, ty1 = lh * LOGO.text.y1;
          var bw = Math.ceil(tx1 - tx0), bh = Math.ceil(ty1 - ty0);
          if (off.width !== bw || off.height !== bh) { off.width = bw; off.height = bh; }
          octx.globalCompositeOperation = 'source-over';
          octx.clearRect(0, 0, bw, bh);
          var bandX = lerp(-bw * 0.25, bw * 1.25, p), band = bw * 0.12;
          var grd = octx.createLinearGradient(bandX - band, 0, bandX + band, bh * 0.4);
          grd.addColorStop(0, 'rgba(255,255,255,0)');
          grd.addColorStop(0.5, 'rgba(255,255,255,0.95)');
          grd.addColorStop(1, 'rgba(255,255,255,0)');
          octx.fillStyle = grd;
          octx.fillRect(0, 0, bw, bh);
          octx.globalCompositeOperation = 'destination-in';
          var iw = img.naturalWidth, ih = img.naturalHeight;
          octx.drawImage(img, iw * LOGO.text.x0, ih * LOGO.text.y0, iw * (LOGO.text.x1 - LOGO.text.x0), ih * (LOGO.text.y1 - LOGO.text.y0), 0, 0, bw, bh);
          ctx.globalAlpha = Math.sin(p * Math.PI) * 0.9;
          ctx.drawImage(off, lx + tx0, ly + ty0);
          ctx.globalAlpha = 1;
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    function glow(x, y, r, c, a) {
      if (r <= 0 || a <= 0) return;
      var g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')');
      g.addColorStop(0.35, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a * 0.35) + ')');
      g.addColorStop(1, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    function spike(x, y, len, w, ang, c, a) {
      if (len <= 0 || a <= 0) return;
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      var g = ctx.createLinearGradient(-len, 0, len, 0);
      var col = c[0] + ',' + c[1] + ',' + c[2];
      g.addColorStop(0, 'rgba(' + col + ',0)');
      g.addColorStop(0.5, 'rgba(' + col + ',' + a + ')');
      g.addColorStop(1, 'rgba(' + col + ',0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(0, 0, len, w, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    function ghost(x, y, r, c, a) {
      ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
      ctx.lineWidth = 1.2 * dpr;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
      glow(x, y, r, c, a * 0.6);
    }
    ACER.ticker.add(draw);
  }

  /* ------------------------------------------------------------------
     Intro: warp streak → rings draw in → flare ignites → text → countdown
     Under 3 s, skippable by tap / click / any key.
     ------------------------------------------------------------------ */
  function initIntro() {
    var intro = $('#intro');
    if (!root.classList.contains('is-intro')) {
      fx.ring = fx.flare = fx.text = 1;
      root.classList.add('show-logo', 'show-theme', 'show-cd');
      intro.classList.add('is-done');
      return;
    }
    fx.ring = 0; fx.flare = 0; fx.text = 0;
    var t0 = -1, done = false, flashed = false;
    S.warp = 1;
    function finish() {
      if (done) return;
      done = true;
      S.warp = 0; fx.ring = 1; fx.flare = 1; fx.text = 1;
      fx.glintAt = (performance.now() / 1000) + 0.6;
      root.classList.add('show-logo', 'show-theme', 'show-cd');
      root.classList.remove('is-intro');
      intro.classList.add('is-done');
      ACER.ticker.remove(step);
      doc.removeEventListener('keydown', finish);
    }
    function step(t) {
      if (t0 < 0) t0 = t;
      var e = t - t0;
      S.warp = e < 0.9 ? 1 : clamp(1 - (e - 0.9) / 0.6, 0, 1);
      if (e > 0.95 && !flashed) { flashed = true; intro.classList.add('is-flash'); }
      fx.ring = clamp((e - 0.95) / 0.9, 0, 1);
      fx.flare = clamp((e - 1.25) / 0.55, 0, 1);
      if (e > 1.05) root.classList.add('show-logo');
      if (e > 1.75) { root.classList.add('show-theme'); fx.text = 1; }
      if (e > 2.15) root.classList.add('show-cd');
      if (e > 2.8) finish();
    }
    ACER.ticker.add(step);
    intro.addEventListener('pointerdown', finish);
    doc.addEventListener('keydown', finish);
  }

  /* ------------------------------------------------------------------
     Scroll reveals + booth counters
     ------------------------------------------------------------------ */
  function initJourney() {
    var list = $('.steps'), steps = $$('.step');
    if (!list || !steps.length) return;
    var cur = -1, timer = null, userTouched = false;
    function set(i) {
      cur = i;
      steps.forEach(function (st, k) {
        st.classList.toggle('is-lit', k <= i);
        st.classList.toggle('is-current', k === i);
        st.setAttribute('aria-pressed', k === i ? 'true' : 'false');
      });
      list.style.setProperty('--p', steps.length > 1 ? Math.max(0, i) / (steps.length - 1) : 0);
    }
    steps.forEach(function (st, k) {
      st.setAttribute('tabindex', '0');
      st.setAttribute('role', 'button');
      function pick() { userTouched = true; clearInterval(timer); set(k); }
      st.addEventListener('click', pick);
      st.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); }
        else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); steps[Math.min(k + 1, steps.length - 1)].focus(); }
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); steps[Math.max(k - 1, 0)].focus(); }
      });
    });
    set(-1);
    function play() {
      if (ACER.reduced) { set(steps.length - 1); return; }
      var i = 0; set(0);
      timer = setInterval(function () {
        if (userTouched) { clearInterval(timer); return; }
        i++; if (i >= steps.length) { clearInterval(timer); return; }
        set(i);
      }, 1300);
    }
    if (!('IntersectionObserver' in window)) { set(steps.length - 1); return; }
    var io = new IntersectionObserver(function (en) {
      if (en[0].isIntersecting) { io.disconnect(); play(); }
    }, { threshold: 0.5 });
    io.observe(list);
  }

  function initReveals() {
    var items = $$('.reveal');
    if (!('IntersectionObserver' in window)) { items.forEach(function (el) { el.classList.add('in'); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add('in');
        io.unobserve(en.target);
        var c = $('.counter', en.target);
        if (c) runCounter(c, en.target);
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.12 });
    items.forEach(function (el) { io.observe(el); });
  }
  function runCounter(el, card) {
    var target = parseInt(el.getAttribute('data-target'), 10) || 0;
    var delay = (parseInt(getComputedStyle(card).getPropertyValue('--i'), 10) || 0) * 160 + 250;
    setTimeout(function () {
      // a passing star ignites the counter
      var r = card.getBoundingClientRect();
      ACER.bus.emit('flare', { x: r.left + r.width / 2, y: r.top + r.height / 2 });
      card.classList.remove('is-ignited'); void card.offsetWidth; card.classList.add('is-ignited');
      if (ACER.reduced) { el.textContent = String(target); return; }
      var start = -1, dur = 1.3;
      function step(t) {
        if (start < 0) start = t;
        var p = clamp((t - start) / dur, 0, 1);
        if (target === 0) {
          // scramble briefly, then settle on 0
          el.textContent = p < 0.6 ? String(Math.floor(Math.random() * 10)) : '0';
        } else {
          el.textContent = String(Math.round(easeOutExpo(p) * target));
        }
        if (p >= 1) { el.textContent = String(target); ACER.ticker.remove(step); }
      }
      ACER.ticker.add(step);
    }, delay);
  }

  /* ------------------------------------------------------------------
     Exhibition zone map
     ------------------------------------------------------------------ */
  function initZones() {
    var btns = $$('.zone');
    var panels = $$('[data-zone-panel]');
    function select(z) {
      btns.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-zone') === z ? 'true' : 'false'); });
      panels.forEach(function (p) { p.hidden = p.getAttribute('data-zone-panel') !== z; });
    }
    btns.forEach(function (b) {
      b.addEventListener('click', function () { select(b.getAttribute('data-zone')); });
      b.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          var i = btns.indexOf(b), n = btns[(i + 1) % btns.length];
          n.focus(); select(n.getAttribute('data-zone'));
        }
      });
    });
  }

  /* ------------------------------------------------------------------
     Projects: focus tracking + jumper (progress + mini orbit map)
     ------------------------------------------------------------------ */
  var jumper, jumperCur, jumperBtns = [], projectsActive = -1;
  var chapters = [], chapterOn = [], snapEls = [];
  function initProjects() {
    stages = $$('.stage');
    chapters = $$('.chapter');
    chapterOn = chapters.map(function () { return false; });
    snapEls = $$('.chapter, .stage');
    initSnap();
    jumper = $('#jumper');
    jumperCur = $('#jumper-current');
    jumperBtns = $$('#jumper-orbit button');
    jumperBtns.forEach(function (b, i) {
      b.addEventListener('click', function () { jumpTo(i); });
    });
    stages.forEach(function (st) { $('.pcard', st).setAttribute('tabindex', '-1'); });
    S.projectFocus = stages.map(function () { return 0; });
    // label manifest cells for the stacked mobile table view
    $$('.manifest table').forEach(function (tbl) {
      var heads = $$('thead th', tbl).map(function (th) { return th.textContent; });
      $$('tbody tr', tbl).forEach(function (tr) {
        $$('td', tr).forEach(function (td, i) { td.setAttribute('data-label', heads[i] || ''); });
      });
    });
  }
  /* ------------------------------------------------------------------
     Project snap controller
     Chapters and stages are mandatory snap points (CSS), so one wheel
     notch / swipe / key press moves exactly one planet. Mandatory snapping
     is only switched on (html.snap-journey) while the journey fills the
     view, so the rest of the page scrolls freely. At the first or last
     stop, scrolling outward releases the snap so the user can leave.
     ------------------------------------------------------------------ */
  var snapOn = false, snapEscape = 0, snapSuspended = false, snapIndex = -1, idleTimer = 0;
  var stepLockUntil = 0, lastWheelT = 0, lastWheelDir = 0;
  function setSnap(on) {
    if (on === snapOn) return;
    snapOn = on;
    root.classList.toggle('snap-journey', on);
  }
  // Pause snapping during programmatic smooth scrolls (nav links, jumper)
  function suspendSnap() {
    snapSuspended = true;
    setSnap(false);
    clearTimeout(idleTimer);
    idleTimer = setTimeout(function () { snapSuspended = false; }, 400);
  }
  function release(dir) {
    snapEscape = dir;
    setSnap(false);
  }
  // Move exactly one stop up (-1) or down (+1); past either end, release the snap
  function step(dir) {
    var now = performance.now();
    if (now < stepLockUntil) return;
    stepLockUntil = now + (ACER.reduced ? 150 : 700);
    var behavior = ACER.reduced ? 'auto' : 'smooth';
    var target = snapIndex + dir;
    if (target < 0 || target >= layout.snaps.length) {
      release(dir);
      window.scrollBy({ top: dir * S.vh * 0.6, behavior: behavior });
      return;
    }
    window.scrollTo({ top: layout.snaps[target] - S.vh / 2, behavior: behavior });
  }
  function initSnap() {
    if (!snapEls.length) return;
    window.addEventListener('scroll', function () {
      if (!snapSuspended) return;
      clearTimeout(idleTimer);
      idleTimer = setTimeout(function () { snapSuspended = false; }, 180);
    }, { passive: true });
    // Mouse wheel / trackpad: one stop per gesture (a gesture ends after a
    // short pause, so trackpad momentum never skips planets)
    window.addEventListener('wheel', function (e) {
      if (e.ctrlKey || !e.deltaY || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
      var dir = e.deltaY > 0 ? 1 : -1, now = performance.now();
      var newGesture = now - lastWheelT > 200 || dir !== lastWheelDir;
      lastWheelT = now; lastWheelDir = dir;
      if (snapEscape) { if (dir !== snapEscape) snapEscape = 0; return; }
      if (!snapOn) return;
      e.preventDefault();
      if (newGesture) step(dir);
    }, { passive: false });
    // Keyboard: arrows, Page Up/Down and Space step one stop
    doc.addEventListener('keydown', function (e) {
      var t = e.target;
      if (e.altKey || e.ctrlKey || e.metaKey || (t && t.closest && t.closest('input,textarea,select,[contenteditable]'))) return;
      var k = e.key, dir = 0;
      if (k === 'ArrowDown' || k === 'PageDown' || (k === ' ' && !e.shiftKey)) dir = 1;
      else if (k === 'ArrowUp' || k === 'PageUp' || (k === ' ' && e.shiftKey)) dir = -1;
      else if (k === 'Home' || k === 'End') { suspendSnap(); return; }
      if (!dir) return;
      if (snapEscape) { if (dir !== snapEscape) snapEscape = 0; return; }
      if (!snapOn) return;
      e.preventDefault();
      step(dir);
    });
    // Touch: native mandatory snapping (scroll-snap-stop) steps one stop per
    // swipe; only the release at either end needs help
    var touchY = null;
    window.addEventListener('touchstart', function (e) { touchY = e.touches[0].clientY; }, { passive: true });
    window.addEventListener('touchmove', function (e) {
      if (touchY == null) return;
      var dy = touchY - e.touches[0].clientY;
      if (Math.abs(dy) < 12) return;
      var dir = dy > 0 ? 1 : -1;
      touchY = null;
      if (snapEscape) { if (dir !== snapEscape) snapEscape = 0; return; }
      if (snapOn && ((dir < 0 && snapIndex <= 0) || (dir > 0 && snapIndex >= layout.snaps.length - 1))) release(dir);
    }, { passive: true });
    $$('a[href^="#"]').forEach(function (a) { a.addEventListener('click', suspendSnap); });
  }
  function updateSnap() {
    var n = layout.snaps.length;
    if (!n) return;
    var vc = S.scrollY + S.vh / 2, best = 0, bestD = Infinity;
    for (var i = 0; i < n; i++) {
      var d = Math.abs(layout.snaps[i] - vc);
      if (d < bestD) { bestD = d; best = i; }
    }
    snapIndex = best;
    var inRange = vc > layout.snaps[0] - S.vh * 0.5 && vc < layout.snaps[n - 1] + S.vh * 0.5;
    if (!inRange) snapEscape = 0;
    setSnap(inRange && !snapEscape && !snapSuspended);
    // Chapter titles animate in while their chapter is centred
    for (var c = 0; c < chapters.length; c++) {
      var L = layout.chapters[c];
      var on = Math.abs(L.top + L.h / 2 - vc) < S.vh * 0.3;
      if (on !== chapterOn[c]) { chapterOn[c] = on; chapters[c].classList.toggle('is-active', on); }
    }
  }

  function jumpTo(i) {
    var st = stages[i]; if (!st) return;
    suspendSnap();
    var L = layout.stages[i];
    var y = L ? L.top + L.h / 2 - S.vh / 2 : pageTop(st);
    window.scrollTo({ top: y, behavior: ACER.reduced ? 'auto' : 'smooth' });
    var card = $('.pcard', st);
    setTimeout(function () { card.focus({ preventScroll: true }); }, ACER.reduced ? 0 : 650);
  }
  function updateProjects() {
    var vc = S.scrollY + S.vh / 2, best = -1, bestF = 0;
    for (var i = 0; i < layout.stages.length; i++) {
      var L = layout.stages[i];
      var d = (L.top + L.h / 2 - vc) / S.vh;
      var f = clamp(1 - Math.abs(d) * 1.35, 0, 1);
      S.projectFocus[i] = f;
      if (f > bestF) { bestF = f; best = i; }
    }
    // how much the journey occupies the viewport
    var top = layout.journeyTop - S.scrollY, bot = layout.journeyBottom - S.scrollY;
    var vis = clamp(Math.min(bot, S.vh) - Math.max(top, 0), 0, S.vh) / S.vh;
    S.projectsVis = vis;
    var show = top < S.vh * 0.55 && bot > S.vh * 0.45;
    jumper.classList.toggle('is-visible', show);
    if (best < 0) best = S.activeProject;
    if (best !== projectsActive) {
      projectsActive = best;
      S.activeProject = best;
      stages.forEach(function (st, k) { st.classList.toggle('is-active', k === best); });
      jumperBtns.forEach(function (b, k) {
        b.classList.toggle('is-active', k === best);
        if (k === best) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
      });
      jumperCur.textContent = (best + 1 < 10 ? '0' : '') + (best + 1);
    }
  }

  /* ------------------------------------------------------------------
     Certificate lightbox
     ------------------------------------------------------------------ */
  function initLightbox() {
    var openBtn = $('#cert-open'), certImg = $('#certificate-image');
    var box = $('#lightbox'), boxImg = $('#lightbox-img'), close = $('#lightbox-close');
    var lastFocus = null;
    function open() {
      // Use whatever the page's certificate <img> currently shows (single source of truth)
      boxImg.src = certImg.currentSrc || certImg.src;
      lastFocus = doc.activeElement;
      box.hidden = false;
      doc.body.style.overflow = 'hidden';
      close.focus();
    }
    function shut() {
      if (box.hidden) return;
      box.hidden = true;
      doc.body.style.overflow = '';
      if (lastFocus) lastFocus.focus();
    }
    openBtn.addEventListener('click', open);
    close.addEventListener('click', shut);
    box.addEventListener('click', function (e) { if (e.target !== boxImg) shut(); });
    doc.addEventListener('keydown', function (e) {
      if (box.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); shut(); }
      if (e.key === 'Tab') { e.preventDefault(); close.focus(); } // focus trap (only one control)
    });
  }

  /* ------------------------------------------------------------------
     Programme timeline: arc path (desktop) / rail (mobile) + comet
     ------------------------------------------------------------------ */
  var tl = {};
  function initTimeline() {
    tl.box = $('#timeline');
    tl.comet = $('#timeline-comet');
    tl.lit = $('#arc-lit');
    tl.rail = $('#rail-lit');
    tl.slots = $$('.slot', tl.box);
    tl.lit.setAttribute('pathLength', '1');
    tl.nodes = tl.slots.map(function () {
      var n = doc.createElement('i'); n.className = 'node'; n.setAttribute('aria-hidden', 'true'); tl.box.appendChild(n);
      var l = doc.createElement('i'); l.className = 'node-link'; l.setAttribute('aria-hidden', 'true'); tl.box.appendChild(l);
      return { el: n, link: l, u: 0, lit: false };
    });
    tl.p = 0; tl.shown = 0;
    updateProgrammeNow();
  }
  function arcY(u) { // quadratic bezier y for viewBox 0 0 1000 220 (x is linear in t)
    return (1 - u) * (1 - u) * 200 + 2 * u * (1 - u) * -40 + u * u * 200;
  }
  function layoutTimeline() {
    if (!tl.box) return;
    var box = tl.box.getBoundingClientRect();
    tl.w = box.width; tl.h = box.height; tl.top = box.top + S.scrollY;
    tl.desktop = S.vw > 960;
    tl.nodes.forEach(function (n, i) {
      var r = tl.slots[i].getBoundingClientRect();
      if (tl.desktop) {
        var x = r.left + r.width / 2 - box.left;
        n.u = clamp(x / box.width, 0, 1);
        var y = arcY(n.u);
        n.el.style.left = x + 'px'; n.el.style.top = y + 'px';
        n.link.style.left = x + 'px'; n.link.style.top = (y + 8) + 'px'; n.link.style.height = Math.max(0, r.top - box.top - y - 8) + 'px';
        n.el.style.display = ''; n.link.style.display = '';
      } else {
        var yy = r.top + 24 - box.top;
        n.u = clamp(yy / box.height, 0, 1);
        n.el.style.left = '15px'; n.el.style.top = yy + 'px';
        n.link.style.display = 'none';
      }
    });
  }
  function updateTimeline() {
    if (!tl.box || !tl.w) return;
    var top = tl.top - S.scrollY;
    var p = clamp((S.vh * 0.72 - top) / (tl.h + S.vh * 0.05), 0, 1);
    if (ACER.reduced) tl.shown = p; else tl.shown = lerp(tl.shown, p, 0.12);
    var q = tl.shown, x, y, ang;
    if (tl.desktop) {
      x = q * tl.w; y = arcY(q);
      var dy = 480 * (2 * q - 1), dx = 1000 * (tl.w / 1000);
      ang = Math.atan2(dy, dx) * 180 / Math.PI;
      tl.lit.style.strokeDasharray = q.toFixed(4) + ' 1';
    } else {
      x = 15; y = q * tl.h; ang = 90;
      tl.rail.style.height = (q * 100).toFixed(2) + '%';
    }
    tl.comet.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
    tl.comet.style.setProperty('--ang', ang.toFixed(1) + 'deg');
    tl.comet.style.opacity = q > 0.002 ? '1' : '0';
    tl.nodes.forEach(function (n) {
      var on = q >= n.u - 0.005;
      if (on !== n.lit) {
        n.lit = on;
        n.el.classList.toggle('is-lit', on);
        if (on) {
          var r = n.el.getBoundingClientRect();
          ACER.bus.emit('spark', { x: r.left + 8, y: r.top + 8 });
        }
      }
    });
  }
  // Highlight the current programme segment when the event is today (Singapore time)
  function updateProgrammeNow() {
    if (!tl.slots) return;
    tl.slots.forEach(function (s) { s.classList.remove('is-now', 'is-passed'); });
    if (!cd.start) return;
    var today = sgParts(new Date()), ev = sgParts(cd.start);
    if (today.year !== ev.year || today.month !== ev.month || today.day !== ev.day) return;
    var hm = parseInt(today.hour + today.minute, 10), cur = -1;
    tl.slots.forEach(function (s, i) { if (parseInt(s.getAttribute('data-time'), 10) <= hm) cur = i; });
    tl.slots.forEach(function (s, i) {
      if (i < cur) s.classList.add('is-passed');
      if (i === cur) s.classList.add('is-now');
    });
  }

  /* ------------------------------------------------------------------
     Universe interaction: pointer orbit, touch drag, tap for stardust
     ------------------------------------------------------------------ */
  function initInteraction() {
    var down = null;
    var interactive = 'a,button,input,select,textarea,label,table,.hud,.pcard,.zone,.jumper,.lightbox,.site-header,#keychain-canvas,.countdown,.logo-stage';
    window.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'mouse') {
        S.pointer.x = (e.clientX / S.vw) * 2 - 1;
        S.pointer.y = (e.clientY / S.vh) * 2 - 1;
        S.pointer.active = true;
        if (down && e.buttons) S.dragYaw += e.movementX * 0.004;
      }
    }, { passive: true });
    window.addEventListener('pointerdown', function (e) {
      down = { x: e.clientX, y: e.clientY, t: performance.now(), target: e.target };
    }, { passive: true });
    window.addEventListener('pointerup', function (e) {
      if (!down) return;
      var dx = e.clientX - down.x, dy = e.clientY - down.y, dt = performance.now() - down.t;
      var tgt = down.target;
      down = null;
      if (dx * dx + dy * dy > 100 || dt > 450) return;
      if (tgt && tgt.closest && tgt.closest(interactive)) return;
      ACER.bus.emit('stardust', { x: e.clientX, y: e.clientY });
    }, { passive: true });
    // Touch: horizontal finger movement gently orbits the camera; vertical scroll stays native
    var lastTouchX = null;
    window.addEventListener('touchstart', function (e) { lastTouchX = e.touches[0].clientX; }, { passive: true });
    window.addEventListener('touchmove', function (e) {
      if (lastTouchX == null) return;
      var x = e.touches[0].clientX;
      S.dragYaw += (x - lastTouchX) * 0.003;
      lastTouchX = x;
    }, { passive: true });
    window.addEventListener('touchend', function () { lastTouchX = null; }, { passive: true });
  }

  /* ------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------ */
  function init() {
    sections = $$('main > section[id]');
    initNav();
    initProjects();
    initTimeline();
    initCountdown();
    initLogo();
    initIntro();
    initReveals();
    initJourney();
    initZones();
    initLightbox();
    initInteraction();
    measure();

    window.addEventListener('resize', queueMeasure, { passive: true });
    window.addEventListener('orientationchange', queueMeasure, { passive: true });
    window.addEventListener('load', queueMeasure);
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(queueMeasure);
    if (window.ResizeObserver) new ResizeObserver(queueMeasure).observe(doc.body);
    reduceMQ.addEventListener && reduceMQ.addEventListener('change', function () { location.reload(); });

    ACER.ticker.add(function () {
      tickCountdown();
      updateNavActive();
      updateProjects();
      updateSnap();
      updateTimeline();
    });
    requestAnimationFrame(frame);
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})();
