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
  camera.position.set(0, 0.8, 9.6);
  camera.lookAt(0, 0.8, 0);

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

  /* ---------- tag shape: die-cut silhouette that hugs the logo (traced from logo.png's outline) ---------- */
  var SIL = { w: 1600, h: 971, pad: 150, hole: [800, 48], holeR: 26, pts: [[755,10],[841,10],[854,15],[863,38],[865,77],[906,170],[920,185],[986,206],[1021,221],[1110,270],[1216,280],[1305,296],[1359,314],[1396,341],[1410,359],[1413,376],[1406,392],[1385,416],[1384,424],[1392,431],[1417,437],[1436,446],[1453,462],[1456,473],[1447,495],[1409,524],[1412,542],[1402,559],[1407,582],[1392,604],[1392,612],[1401,619],[1482,645],[1492,646],[1499,638],[1497,627],[1466,587],[1471,578],[1481,577],[1508,601],[1523,620],[1530,635],[1536,664],[1576,689],[1588,705],[1587,758],[1579,766],[1550,783],[1548,805],[1528,826],[1501,841],[1477,839],[1460,848],[1429,852],[1392,874],[1338,860],[1208,860],[1196,863],[1178,881],[1170,885],[1080,885],[1049,896],[1010,896],[989,890],[963,890],[928,908],[830,944],[808,959],[795,960],[785,958],[766,943],[661,905],[636,890],[605,890],[583,896],[544,896],[517,885],[428,884],[402,864],[392,860],[242,861],[148,849],[116,828],[73,807],[17,761],[10,746],[12,701],[34,680],[81,653],[83,636],[89,622],[84,598],[98,577],[147,535],[227,491],[325,448],[335,447],[353,453],[382,437],[388,429],[396,403],[382,386],[361,371],[359,364],[363,357],[385,345],[421,344],[433,339],[497,276],[542,241],[588,215],[628,196],[649,180],[692,166],[702,152],[736,75],[736,43],[740,24],[747,14]] };
  var K = 4.0 / SIL.w;                       // px -> world units (tag is 4 units wide)
  function WX(px) { return (px - SIL.w / 2) * K; }
  function WY(py) { return (SIL.h / 2 - py) * K; }
  var shape = new THREE.Shape();
  SIL.pts.forEach(function (p, i) { if (i) shape.lineTo(WX(p[0]), WY(p[1])); else shape.moveTo(WX(p[0]), WY(p[1])); });
  shape.closePath();
  var holeY = WY(SIL.hole[1]);
  var hole = new THREE.Path();
  hole.absarc(WX(SIL.hole[0]), holeY, SIL.holeR * K, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  var x0 = -Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; x0 = Infinity;
  SIL.pts.forEach(function (p) { x0 = Math.min(x0, WX(p[0])); x1 = Math.max(x1, WX(p[0])); y0 = Math.min(y0, WY(p[1])); y1 = Math.max(y1, WY(p[1])); });

  var DEPTH = 0.14, BEVEL = 0.035;
  var bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: BEVEL, bevelSegments: 4, curveSegments: 24 });
  bodyGeo.translate(0, 0, -DEPTH / 2);
  var edgeMat = new THREE.MeshStandardMaterial({ color: 0x0a0e1a, metalness: 0.7, roughness: 0.28 });
  var tag = new THREE.Mesh(bodyGeo, edgeMat);

  /* ---------- face textures (canvas) ---------- */
  var BX0 = x0, BX1 = x1, BY0 = y0, BY1 = y1;   // shape bounds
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
  var logoImg = null;
  function drawFront(c) {
    var g = c.getContext('2d');
    g.clearRect(0, 0, TEX_W, TEX_H);
    g.save();
    var m = tagClip(g);
    var cx = TEX_W / 2, top = m.Y(y1), bottom = m.Y(y0), h = bottom - top;
    // deep-space backing so the glowing logo pops like the printed keychain
    var bg = g.createRadialGradient(cx, top + h * 0.5, 10, cx, top + h * 0.5, TEX_W * 0.7);
    bg.addColorStop(0, '#0d1a40'); bg.addColorStop(0.6, '#050a1c'); bg.addColorStop(1, '#010206');
    g.fillStyle = bg; g.fillRect(0, 0, TEX_W, TEX_H);
    for (var i = 0; i < 120; i++) {
      g.fillStyle = 'rgba(234,242,255,' + (0.15 + Math.random() * 0.6) + ')';
      g.fillRect(Math.random() * TEX_W, Math.random() * TEX_H, 1.5, 1.5);
    }
    // the exact logo image, centred on the tag body
    if (logoImg && logoImg.naturalWidth) {
      // logo.png sits in the silhouette's px frame: below the key-ring ear (pad rows)
      var lx = m.X(WX(0)), lw = m.X(WX(SIL.w)) - lx, ly = m.Y(WY(SIL.pad)), lh = m.Y(WY(SIL.h)) - ly;
      g.imageSmoothingQuality = 'high';
      g.drawImage(logoImg, lx, ly, lw, lh);
    }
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
  // load the logo from an inline data URI (same-origin, so WebGL may use it even from file://)
  if (window.ACER_KEYCHAIN_LOGO) {
    var li = new Image();
    li.onload = function () { logoImg = li; drawFront(frontCanvas); frontTex.needsUpdate = true; dirty = true; };
    li.src = window.ACER_KEYCHAIN_LOGO;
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
  // small jump ring that passes through the tag's hole
  var jump = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 14, 40), metal);
  jump.rotation.y = Math.PI / 2;
  jump.position.set(0, holeY + 0.1, 0);
  // short chain of interlocking links (alternating 90 degrees), hooked on the jump ring
  var chain = new THREE.Group();
  var LINK_RY = 0.12, PITCH = 0.18, LINKS = 4;
  for (var li2 = 0; li2 < LINKS; li2++) {
    var link = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.022, 12, 36), metal);
    link.scale.y = LINK_RY / 0.075;
    if (li2 % 2) link.rotation.y = Math.PI / 2;
    link.position.set(0, holeY + 0.3 + li2 * PITCH, 0);
    chain.add(link);
  }
  var chainTop = holeY + 0.3 + (LINKS - 1) * PITCH + LINK_RY;
  var keyRing = new THREE.Group();
  var ringR = 0.56;
  var ringMain = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.05, 18, 96, Math.PI * 2 - 0.25), metal);
  ringMain.rotation.z = -Math.PI / 2 + 0.12;
  var ringSecond = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.05, 18, 96, Math.PI * 1.1), metal);
  ringSecond.position.z = 0.09; ringSecond.rotation.z = Math.PI * 0.2;
  keyRing.add(ringMain); keyRing.add(ringSecond);
  keyRing.position.set(0, chainTop + ringR - 0.04, 0);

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
  keychain.add(tag, front, back, jump, chain, keyRing, pulseGroup, backPulses);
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
    camera.position.z = camera.aspect < 1 ? 9.6 / Math.max(camera.aspect, 0.55) : 9.6;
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
      keyRing.rotation.x = Math.sin(t * 1.3) * 0.08;
      for (var i = 0; i < pulses.length; i++) {
        var ph = ((t * 0.42) + pulses[i].userData.phase) % 1;
        var s = 0.5 + ph * 1.5;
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
