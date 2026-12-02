/* =====================================================================
   ACER Innovation Symposium 2027 — rocket cursor
   Replaces the mouse pointer with an animated rocket: the nose is the
   exact click point, it banks toward the direction of travel, its flame
   grows with speed and it leaves an exhaust trail. A targeting reticle
   locks on over clickable things. Mouse / trackpad only: touch and pen
   input keep the native behaviour. Runs on the shared ACER.ticker.
   ===================================================================== */
(function () {
  'use strict';

  var doc = document, root = doc.documentElement;
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)');
  if (!fine.matches || !window.ACER) return;
  var ACER = window.ACER, reduced = ACER.reduced;

  var IDLE_ANGLE = -32;          // degrees from straight up, like a normal arrow
  var NOSE_TO_NOZZLE = 34;       // px, where the exhaust leaves the ship
  var CLICKABLE = 'a,button,[role="button"],label,summary,select,.zone,.cert__open,#keychain-canvas';

  var SHIP_SVG =
    '<svg viewBox="0 0 32 56" width="22" height="38.5" focusable="false">' +
    '<defs>' +
    '<linearGradient id="rk-body" x1="0" x2="1"><stop offset="0" stop-color="#8fa3cf"/><stop offset=".45" stop-color="#fff"/><stop offset="1" stop-color="#4c5d86"/></linearGradient>' +
    '<linearGradient id="rk-fin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFB36B"/><stop offset="1" stop-color="#FF7300"/></linearGradient>' +
    '<radialGradient id="rk-win" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#eaffff"/><stop offset=".45" stop-color="#3FF0FF"/><stop offset="1" stop-color="#1747d6"/></radialGradient>' +
    '</defs>' +
    '<path d="M9.5 28 L1 45 L2.2 50 L10.5 44 Z" fill="url(#rk-fin)"/>' +
    '<path d="M22.5 28 L31 45 L29.8 50 L21.5 44 Z" fill="url(#rk-fin)"/>' +
    '<path d="M11.5 44 L20.5 44 L19.2 48.5 L12.8 48.5 Z" fill="#2b3456"/>' +
    '<path d="M16 0 C24 8 25.2 22 23 44 L9 44 C6.8 22 8 8 16 0 Z" fill="url(#rk-body)" stroke="#0A1230" stroke-width=".8"/>' +
    '<path d="M16 0 C19.6 3.4 21 6.4 21.6 9 L10.4 9 C11 6.4 12.4 3.4 16 0 Z" fill="#FF7300"/>' +
    '<circle cx="16" cy="19.5" r="4.3" fill="url(#rk-win)" stroke="#0A1230" stroke-width="1"/>' +
    '<rect x="9.4" y="30" width="13.2" height="1.8" fill="#2F8BFF"/>' +
    '<rect x="9.2" y="33.4" width="13.6" height="1" fill="#3FF0FF" opacity=".8"/>' +
    '<path d="M16 34 L14.6 47 L16 50.5 L17.4 47 Z" fill="url(#rk-fin)"/>' +
    '</svg>';

  // ---- DOM ----
  var rocket = doc.createElement('div');
  rocket.className = 'rocket';
  rocket.setAttribute('aria-hidden', 'true');
  rocket.innerHTML =
    '<div class="rocket__reticle"></div>' +
    '<div class="rocket__rot"><div class="rocket__ship">' +
    '<div class="rocket__thrust"><div class="rocket__flame"></div></div>' + SHIP_SVG +
    '</div></div>';
  var rot = rocket.querySelector('.rocket__rot');

  var trail = doc.createElement('div');
  trail.className = 'rocket-trail';
  trail.setAttribute('aria-hidden', 'true');
  var parts = [], PARTICLES = reduced ? 0 : 32;
  for (var i = 0; i < PARTICLES; i++) {
    var sp = doc.createElement('span');
    trail.appendChild(sp);
    parts.push({ el: sp, life: 0, max: 1, x: 0, y: 0, vx: 0, vy: 0, size: 1 });
  }
  doc.body.appendChild(trail);
  doc.body.appendChild(rocket);

  // ---- State ----
  var x = -200, y = -200, lastX = x, lastY = y, vx = 0, vy = 0;
  var angle = IDLE_ANGLE, visible = false, pressed = false, spawnAcc = 0, nextPart = 0, alive = 0;

  function setVisible(v) {
    if (v === visible) return;
    visible = v;
    rocket.classList.toggle('is-visible', v);
  }

  window.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') {          // touch / pen: native behaviour
      root.classList.remove('has-rocket-cursor');
      setVisible(false);
      return;
    }
    root.classList.add('has-rocket-cursor');
    if (!visible) { lastX = e.clientX; lastY = e.clientY; }
    x = e.clientX; y = e.clientY;
    setVisible(true);
    var t = e.target;
    rocket.classList.toggle('is-hover', !!(t && t.closest && t.closest(CLICKABLE)));
  }, { passive: true });
  window.addEventListener('pointerdown', function (e) {
    if (e.pointerType !== 'mouse') return;
    pressed = true; rocket.classList.add('is-down');
  }, { passive: true });
  window.addEventListener('pointerup', function () { pressed = false; rocket.classList.remove('is-down'); }, { passive: true });
  root.addEventListener('mouseleave', function () { setVisible(false); });
  window.addEventListener('blur', function () { setVisible(false); });

  function wrap(a) { while (a > 180) a -= 360; while (a < -180) a += 360; return a; }

  function spawn(tx, ty, sn, cs, speed) {
    var p = parts[nextPart]; nextPart = (nextPart + 1) % parts.length;
    var back = 40 + Math.random() * 90 + speed * 0.08;      // px/s backward along the body
    var side = (Math.random() - 0.5) * 70;                  // sideways spread
    p.x = tx; p.y = ty;
    p.vx = -sn * back + cs * side;
    p.vy = cs * back + sn * side;
    p.max = p.life = 0.3 + Math.random() * 0.4;
    p.size = 0.6 + Math.random() * 0.9;
  }

  ACER.ticker.add(function (t, dt) {
    if (!visible && !alive) return;

    // Smoothed velocity (px/s) from pointer movement
    var ivx = (x - lastX) / Math.max(dt, 0.001), ivy = (y - lastY) / Math.max(dt, 0.001);
    lastX = x; lastY = y;
    var k = 1 - Math.exp(-12 * dt);
    vx += (ivx - vx) * k; vy += (ivy - vy) * k;
    var speed = Math.sqrt(vx * vx + vy * vy);

    // Bank toward travel direction; drift back to the idle tilt with a gentle hover wobble
    var moving = speed > 140;
    var target = moving ? Math.atan2(vx, -vy) * 180 / Math.PI
                        : IDLE_ANGLE + (reduced ? 0 : Math.sin(t * 2.4) * 4);
    angle = wrap(angle + wrap(target - angle) * (1 - Math.exp(-(moving ? 10 : 4) * dt)));

    var thrust = Math.min(1.9, 0.45 + speed / 1100) + (pressed ? 0.45 : 0);
    rocket.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
    rot.style.transform = 'rotate(' + angle.toFixed(2) + 'deg)';
    rocket.style.setProperty('--thrust', thrust.toFixed(3));

    if (!PARTICLES) return;
    var rad = angle * Math.PI / 180, sn = Math.sin(rad), cs = Math.cos(rad);
    if (visible) {
      spawnAcc += dt * (10 + Math.min(speed, 1600) / 1600 * 70 + (pressed ? 30 : 0));
      var tx = x - sn * NOSE_TO_NOZZLE, ty = y + cs * NOSE_TO_NOZZLE;
      while (spawnAcc >= 1) { spawnAcc -= 1; spawn(tx, ty, sn, cs, speed); }
    }
    alive = 0;
    for (var j = 0; j < parts.length; j++) {
      var p = parts[j];
      if (p.life <= 0) { if (p.on) { p.el.style.opacity = '0'; p.on = false; } continue; }
      alive++;
      p.on = true;
      p.life -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.94; p.vy *= 0.94;
      var f = Math.max(p.life / p.max, 0);
      p.el.style.opacity = f.toFixed(3);
      p.el.style.transform = 'translate3d(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px,0) scale(' + (p.size * (0.4 + f)).toFixed(3) + ')';
    }
  });
})();
