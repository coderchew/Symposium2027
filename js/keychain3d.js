/* =====================================================================
   ACER Innovation Symposium 2027 — interactive 3D NFC keychain
   Built from primitives: rounded tag (extruded shape), metal jump ring
   and key ring, canvas-drawn face texture, NFC signal pulses.
   Auto-rotates slowly; drag / swipe sideways to spin (vertical page
   scrolling stays native). Falls back to a static image without WebGL.
   ===================================================================== */
(function () {
  'use strict';
  var doc = document;
  var A = window.ACER;
  var cvs = doc.getElementById('keychain-canvas');
  var viewer = doc.getElementById('gift-viewer');
  var giftWrap = viewer ? viewer.closest('.gift') : null;
  if (!cvs || !viewer || !giftWrap) return;

  function fallback() { giftWrap.classList.add('is-fallback'); }
  function hasWebGL() {
    try { var c = doc.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl'))); }
    catch (e) { return false; }
  }
  if (!window.THREE || !A || !hasWebGL()) { fallback(); return; }

  var renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: cvs, antialias: true, alpha: true }); }
  catch (e) { fallback(); return; }
  cvs.addEventListener('webglcontextlost', function (e) { e.preventDefault(); A.ticker.remove(tick); fallback(); });

  var reduced = A.reduced;
  renderer.setClearColor(0x000000, 0);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.set(0, 0.35, 8.6);
  camera.lookAt(0, 0.35, 0);

  /* ---------- procedural environment for the metal parts ---------- */
  (function () {
    var c = doc.createElement('canvas'); c.width = 512; c.height = 256;
    var g = c.getContext('2d');
    var sky = g.createLinearGradient(0, 0, 0, 256);
    sky.addColorStop(0, '#dfe9ff'); sky.addColorStop(0.35, '#3a5a9a'); sky.addColorStop(0.55, '#0a1230'); sky.addColorStop(1, '#03050d');
    g.fillStyle = sky; g.fillRect(0, 0, 512, 256);
    [[90, 60, '255,190,110'], [300, 80, '124,196,255'], [430, 50, '255,255,255']].forEach(function (b) {
      var gr = g.createRadialGradient(b[0], b[1], 0, b[0], b[1], 70);
      gr.addColorStop(0, 'rgba(' + b[2] + ',1)'); gr.addColorStop(1, 'rgba(' + b[2] + ',0)');
      g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
    });
    var tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.encoding = THREE.sRGBEncoding;
    var pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromEquirectangular(tex).texture;
    tex.dispose(); pm.dispose();
  })();

  scene.add(new THREE.AmbientLight(0x6080c0, 0.35));
  var key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(3, 4, 5); scene.add(key);
  var warm = new THREE.PointLight(0xff7300, 1.2, 20); warm.position.set(-4, -1, 3); scene.add(warm);

  /* ---------- tag shape: rounded rectangle with a top tab and hole ---------- */
  var TW = 3.4, TH = 2.1, R = 0.38, TAB_W = 0.62, TAB_H = 0.42;
  var x0 = -TW / 2, x1 = TW / 2, y0 = -TH / 2, y1 = TH / 2;
  var shape = new THREE.Shape();
  shape.moveTo(x0 + R, y0);
  shape.lineTo(x1 - R, y0);
  shape.quadraticCurveTo(x1, y0, x1, y0 + R);
  shape.lineTo(x1, y1 - R);
  shape.quadraticCurveTo(x1, y1, x1 - R, y1);
  shape.lineTo(TAB_W / 2 + 0.12, y1);
  shape.quadraticCurveTo(TAB_W / 2, y1, TAB_W / 2, y1 + 0.12);
  shape.lineTo(TAB_W / 2, y1 + TAB_H - TAB_W / 2);
  shape.absarc(0, y1 + TAB_H - TAB_W / 2, TAB_W / 2, 0, Math.PI, false);
  shape.lineTo(-TAB_W / 2, y1 + 0.12);
  shape.quadraticCurveTo(-TAB_W / 2, y1, -TAB_W / 2 - 0.12, y1);
  shape.lineTo(x0 + R, y1);
  shape.quadraticCurveTo(x0, y1, x0, y1 - R);
  shape.lineTo(x0, y0 + R);
  shape.quadraticCurveTo(x0, y0, x0 + R, y0);
  var holeY = y1 + TAB_H - TAB_W / 2;
  var hole = new THREE.Path();
  hole.absarc(0, holeY, 0.13, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  var DEPTH = 0.14, BEVEL = 0.035;
  var bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: BEVEL, bevelSegments: 4, curveSegments: 24 });
  bodyGeo.translate(0, 0, -DEPTH / 2);
  var edgeMat = new THREE.MeshStandardMaterial({ color: 0x0a0e1a, metalness: 0.7, roughness: 0.28 });
  var tag = new THREE.Mesh(bodyGeo, edgeMat);

  /* ---------- face textures (canvas) ---------- */
  var BX0 = x0, BX1 = x1, BY0 = y0, BY1 = y1 + TAB_H;   // shape bounds
  var BW = BX1 - BX0, BH = BY1 - BY0;
  var TEX_W = 1024, TEX_H = Math.round(TEX_W * BH / BW);

  function nfcIcon(g, cx, cy, s, color, lw) {
    g.save();
    g.strokeStyle = color; g.lineWidth = lw; g.lineCap = 'round';
    g.shadowColor = color; g.shadowBlur = s * 0.4;
    g.beginPath(); g.arc(cx - s * 0.55, cy, s * 0.12, 0, Math.PI * 2); g.fillStyle = color; g.fill();
    for (var i = 1; i <= 3; i++) {
      g.beginPath(); g.arc(cx - s * 0.55, cy, s * 0.28 * i, -Math.PI / 4, Math.PI / 4); g.stroke();
    }
    g.restore();
  }
  function tagClip(g) {
    // clip to the tag silhouette in texture space
    var sx = TEX_W / BW, sy = TEX_H / BH;
    function X(x) { return (x - BX0) * sx; } function Y(y) { return TEX_H - (y - BY0) * sy; }
    var pts = shape.getPoints(24);
    g.beginPath();
    pts.forEach(function (p, i) { if (i) g.lineTo(X(p.x), Y(p.y)); else g.moveTo(X(p.x), Y(p.y)); });
    g.closePath();
    g.clip();
    return { X: X, Y: Y, sx: sx, sy: sy };
  }
  function drawFront(c) {
    var g = c.getContext('2d');
    g.clearRect(0, 0, TEX_W, TEX_H);
    g.save();
    var m = tagClip(g);
    var cx = TEX_W / 2, top = m.Y(y1), bottom = m.Y(y0), h = bottom - top;
    // deep space
    var bg = g.createRadialGradient(cx, top + h * 0.35, 10, cx, top + h * 0.5, TEX_W * 0.7);
    bg.addColorStop(0, '#13224f'); bg.addColorStop(0.55, '#070c22'); bg.addColorStop(1, '#020309');
    g.fillStyle = bg; g.fillRect(0, 0, TEX_W, TEX_H);
    // stars
    for (var i = 0; i < 160; i++) {
      g.fillStyle = 'rgba(234,242,255,' + (0.2 + Math.random() * 0.7) + ')';
      g.fillRect(Math.random() * TEX_W, Math.random() * TEX_H, Math.random() < 0.9 ? 1.5 : 3, Math.random() < 0.9 ? 1.5 : 3);
    }
    // planet horizon + sunburst
    var hy = top + h * 0.47;
    g.save();
    g.beginPath(); g.ellipse(cx, hy + TEX_W * 0.62, TEX_W * 0.72, TEX_W * 0.62, 0, Math.PI, 0); g.closePath();
    var pg = g.createLinearGradient(0, hy, 0, hy + h * 0.5);
    pg.addColorStop(0, '#2f8bff'); pg.addColorStop(0.08, '#0d2a66'); pg.addColorStop(1, '#030612');
    g.fillStyle = pg; g.fill();
    g.restore();
    g.globalCompositeOperation = 'lighter';
    var sun = g.createRadialGradient(cx, hy, 0, cx, hy, TEX_W * 0.17);
    sun.addColorStop(0, 'rgba(255,240,200,0.95)'); sun.addColorStop(0.18, 'rgba(245,185,65,0.55)'); sun.addColorStop(1, 'rgba(255,115,0,0)');
    g.fillStyle = sun; g.fillRect(0, 0, TEX_W, TEX_H);
    g.strokeStyle = 'rgba(255,217,138,0.25)'; g.lineWidth = 1.5;
    for (var r = 0; r < 26; r++) {
      var a = Math.PI + (r / 25) * Math.PI;
      g.beginPath(); g.moveTo(cx, hy); g.lineTo(cx + Math.cos(a) * TEX_W * 0.24, hy + Math.sin(a) * TEX_W * 0.24); g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    // gold orbital rings
    g.strokeStyle = 'rgba(245,185,65,0.9)'; g.lineWidth = 4;
    g.beginPath(); g.ellipse(cx, top + h * 0.29, TEX_W * 0.1, TEX_W * 0.1, 0, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 2.5;
    g.beginPath(); g.ellipse(cx, top + h * 0.44, TEX_W * 0.44, h * 0.07, -0.06, 0, Math.PI * 2); g.stroke();
    // wordmark
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#eaf2ff';
    g.font = '500 ' + Math.round(TEX_W * 0.042) + 'px Orbitron, sans-serif';
    spaced(g, 'ACER INNOVATION', cx, top + h * 0.6, TEX_W * 0.012);
    var big = Math.round(TEX_W * 0.118);
    g.font = '900 ' + big + 'px Orbitron, sans-serif';
    var chrome = g.createLinearGradient(0, top + h * 0.66, 0, top + h * 0.82);
    chrome.addColorStop(0, '#ffffff'); chrome.addColorStop(0.45, '#cfe0f5'); chrome.addColorStop(0.55, '#6f8bb5'); chrome.addColorStop(1, '#f2f7ff');
    g.shadowColor = 'rgba(47,139,255,0.9)'; g.shadowBlur = 24;
    g.fillStyle = chrome;
    g.fillText('SYMPOSIUM', cx, top + h * 0.74);
    g.shadowBlur = 0;
    g.font = '700 ' + Math.round(TEX_W * 0.05) + 'px Orbitron, sans-serif';
    g.fillStyle = '#eaf2ff';
    spaced(g, '2027', cx, top + h * 0.86, TEX_W * 0.03);
    // theme
    g.font = '500 ' + Math.round(TEX_W * 0.026) + 'px Orbitron, sans-serif';
    g.fillStyle = '#7cc4ff';
    spaced(g, 'IMPACT TO THE EDGE', cx, top + h * 0.95, TEX_W * 0.012);
    // NFC mark
    nfcIcon(g, TEX_W * 0.88, top + h * 0.14, TEX_W * 0.06, '#3ff0ff', 5);
    g.restore();
    // gold rim inside the edge
    g.save(); tagClip(g);
    g.lineWidth = 14; g.strokeStyle = 'rgba(245,185,65,0.85)';
    var pts = shape.getPoints(24); g.beginPath();
    pts.forEach(function (p, i) { var X = (p.x - BX0) * TEX_W / BW, Y = TEX_H - (p.y - BY0) * TEX_H / BH; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); });
    g.closePath(); g.stroke();
    g.restore();
  }
  function drawBack(c) {
    var g = c.getContext('2d');
    g.clearRect(0, 0, TEX_W, TEX_H);
    g.save();
    var m = tagClip(g);
    var cx = TEX_W / 2, top = m.Y(y1), h = m.Y(y0) - top;
    var bg = g.createLinearGradient(0, 0, TEX_W, TEX_H);
    bg.addColorStop(0, '#0a1230'); bg.addColorStop(1, '#03050d');
    g.fillStyle = bg; g.fillRect(0, 0, TEX_W, TEX_H);
    g.strokeStyle = 'rgba(136,139,141,0.18)'; g.lineWidth = 1;
    for (var x = 0; x < TEX_W; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, TEX_H); g.stroke(); }
    for (var y = 0; y < TEX_H; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(TEX_W, y); g.stroke(); }
    nfcIcon(g, cx + TEX_W * 0.08, top + h * 0.42, TEX_W * 0.2, '#3ff0ff', 12);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 ' + Math.round(TEX_W * 0.06) + 'px Orbitron, sans-serif';
    g.fillStyle = '#ff7300'; g.shadowColor = 'rgba(255,115,0,0.8)'; g.shadowBlur = 18;
    spaced(g, 'NFC', cx, top + h * 0.75, TEX_W * 0.03);
    g.shadowBlur = 0;
    g.font = '500 ' + Math.round(TEX_W * 0.03) + 'px Orbitron, sans-serif';
    g.fillStyle = '#eaf2ff';
    spaced(g, 'IMPACT TO THE EDGE', cx, top + h * 0.9, TEX_W * 0.012);
    g.restore();
  }
  function spaced(g, text, cx, cy, sp) {
    var widths = [], total = 0;
    for (var i = 0; i < text.length; i++) { var w = g.measureText(text[i]).width; widths.push(w); total += w + (i < text.length - 1 ? sp : 0); }
    var x = cx - total / 2, align = g.textAlign;
    g.textAlign = 'left';
    for (var k = 0; k < text.length; k++) { g.fillText(text[k], x, cy); x += widths[k] + sp; }
    g.textAlign = align;
  }

  var frontCanvas = doc.createElement('canvas'), backCanvas = doc.createElement('canvas');
  frontCanvas.width = backCanvas.width = TEX_W; frontCanvas.height = backCanvas.height = TEX_H;
  drawFront(frontCanvas); drawBack(backCanvas);
  function faceTexture(c) {
    var t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    // ShapeGeometry UVs are shape coordinates: map the bounds to 0..1
    t.repeat.set(1 / BW, 1 / BH);
    t.offset.set(-BX0 / BW, -BY0 / BH);
    return t;
  }
  var frontTex = faceTexture(frontCanvas), backTex = faceTexture(backCanvas);
  if (doc.fonts && doc.fonts.load) {
    Promise.all([doc.fonts.load('900 64px Orbitron'), doc.fonts.load('500 32px Orbitron'), doc.fonts.load('700 32px Orbitron')]).then(function () {
      drawFront(frontCanvas); drawBack(backCanvas);
      frontTex.needsUpdate = true; backTex.needsUpdate = true;
      dirty = true;
    }).catch(function () {});
  }
  var faceGeo = new THREE.ShapeGeometry(shape, 24);
  var frontMat = new THREE.MeshStandardMaterial({ map: frontTex, emissiveMap: frontTex, emissive: 0xffffff, emissiveIntensity: 0.45, roughness: 0.22, metalness: 0.15 });
  var backMat = new THREE.MeshStandardMaterial({ map: backTex, emissiveMap: backTex, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.15 });
  var front = new THREE.Mesh(faceGeo, frontMat);
  front.position.z = DEPTH / 2 + BEVEL + 0.002;
  var back = new THREE.Mesh(faceGeo, backMat);
  back.rotation.y = Math.PI;
  back.position.z = -(DEPTH / 2 + BEVEL + 0.002);

  /* ---------- metal: jump ring (clasp) + key ring ---------- */
  var metal = new THREE.MeshStandardMaterial({ color: 0xe4e8ee, metalness: 1, roughness: 0.2 });
  var jump = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.04, 16, 48), metal);
  jump.rotation.y = Math.PI / 2;
  jump.position.set(0, holeY + 0.2 - 0.13 + 0.02, 0);
  var keyRing = new THREE.Group();
  var ringR = 0.66;
  var ringMain = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.06, 18, 96, Math.PI * 2 - 0.25), metal);
  ringMain.rotation.z = -Math.PI / 2 + 0.12;
  var ringSecond = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.06, 18, 96, Math.PI * 1.1), metal);
  ringSecond.position.z = 0.1; ringSecond.rotation.z = Math.PI * 0.2;
  keyRing.add(ringMain); keyRing.add(ringSecond);
  keyRing.position.set(0, jump.position.y + 0.2 + ringR - 0.05, 0);

  /* ---------- NFC signal pulses ---------- */
  var pulses = [];
  var pulseGroup = new THREE.Group();
  pulseGroup.position.set(0, 0, DEPTH / 2 + BEVEL + 0.02);
  for (var i = 0; i < 3; i++) {
    var pm = new THREE.MeshBasicMaterial({ color: 0x3ff0ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    var p = new THREE.Mesh(new THREE.RingGeometry(0.975, 1.0, 96), pm);
    p.userData.phase = i / 3;
    pulseGroup.add(p);
    pulses.push(p);
  }
  var backPulses = pulseGroup.clone();
  backPulses.position.z = -pulseGroup.position.z;
  backPulses.children.forEach(function (c, i) { c.material = pulses[i].material; });

  var keychain = new THREE.Group();
  keychain.add(tag, front, back, jump, keyRing, pulseGroup, backPulses);
  keychain.position.y = -0.25;
  var pivot = new THREE.Group();
  pivot.add(keychain);
  scene.add(pivot);

  // soft glow disc behind
  var gc = doc.createElement('canvas'); gc.width = gc.height = 128;
  var gg = gc.getContext('2d'), grd = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(47,139,255,0.55)'); grd.addColorStop(0.5, 'rgba(255,115,0,0.12)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  gg.fillStyle = grd; gg.fillRect(0, 0, 128, 128);
  var glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(gc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.scale.set(7, 7, 1); glow.position.z = -2;
  scene.add(glow);

  /* ---------- sizing ---------- */
  var dirty = true;
  function resize() {
    var r = viewer.getBoundingClientRect();
    var w = Math.max(1, r.width), h = Math.max(1, r.height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, A.state.mobile ? 1.5 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the whole keychain in frame on narrow viewers
    camera.position.z = camera.aspect < 1 ? 8.6 / Math.max(camera.aspect, 0.55) : 8.6;
    camera.updateProjectionMatrix();
    dirty = true;
  }
  resize();
  if (window.ResizeObserver) new ResizeObserver(resize).observe(viewer); else window.addEventListener('resize', resize);

  /* ---------- interaction: drag / swipe to spin ---------- */
  var rotY = -0.5, vel = 0, AUTO = reduced ? 0 : 0.45, dragging = false, lastX = 0, lastT = 0, hint = doc.getElementById('keychain-hint');
  cvs.addEventListener('pointerdown', function (e) {
    dragging = true; lastX = e.clientX; lastT = performance.now();
    try { cvs.setPointerCapture(e.pointerId); } catch (err) {}
    if (hint) hint.classList.add('is-hidden');
  });
  cvs.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    var now = performance.now(), dx = e.clientX - lastX, dt = Math.max(1, now - lastT) / 1000;
    rotY += dx * 0.012;
    vel = (dx * 0.012) / dt;
    lastX = e.clientX; lastT = now; dirty = true;
  });
  function end() { dragging = false; }
  cvs.addEventListener('pointerup', end);
  cvs.addEventListener('pointercancel', end);
  // keyboard: arrow keys spin when the viewer is focused
  viewer.setAttribute('tabindex', '0');
  viewer.setAttribute('role', 'img');
  viewer.setAttribute('aria-label', 'Interactive 3D NFC Keychain. Use left and right arrow keys to spin.');
  viewer.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { rotY -= 0.3; dirty = true; e.preventDefault(); }
    if (e.key === 'ArrowRight') { rotY += 0.3; dirty = true; e.preventDefault(); }
  });

  /* ---------- render only while visible ---------- */
  var visible = false;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) dirty = true; }, { rootMargin: '100px' }).observe(viewer);
  } else visible = true;

  function tick(t, dt) {
    if (!visible || doc.hidden) return;
    if (!dragging) {
      if (reduced) { vel *= Math.exp(-6 * dt); rotY += vel * dt; if (Math.abs(vel) > 0.01) dirty = true; }
      else { vel = vel + (AUTO - vel) * (1 - Math.exp(-1.5 * dt)); rotY += vel * dt; }
    }
    if (reduced && !dirty) return;
    pivot.rotation.y = rotY;
    if (!reduced) {
      keychain.position.y = -0.25 + Math.sin(t * 1.1) * 0.08;
      keychain.rotation.x = Math.sin(t * 0.7) * 0.08;
      keychain.rotation.z = Math.sin(t * 0.9) * 0.04;
      keyRing.rotation.x = Math.sin(t * 1.3) * 0.25;
      for (var i = 0; i < pulses.length; i++) {
        var ph = ((t * 0.42) + pulses[i].userData.phase) % 1;
        var s = 0.6 + ph * 2.4;
        pulses[i].scale.set(s, s * 0.72, 1);
        backPulses.children[i].scale.copy(pulses[i].scale);
        pulses[i].material.opacity = Math.sin(ph * Math.PI) * 0.4;
      }
      glow.material.opacity = 0.75 + Math.sin(t * 2) * 0.2;
    }
    renderer.render(scene, camera);
    dirty = false;
  }
  A.ticker.add(tick);
})();
