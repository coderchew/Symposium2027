/* =====================================================================
   ACER Innovation Symposium 2027 — the living universe (Three.js r149)
   One fixed full-viewport WebGL canvas behind the content.
   Scroll drives the camera's flight; nothing ever locks native scrolling.
   All textures are generated procedurally (works from file://).
   Falls back to a 2D-canvas starfield if WebGL is unavailable or lost.
   ===================================================================== */
(function () {
  'use strict';
  if (!window.ACER) return;
  var A = window.ACER, S = A.state, doc = document;
  var canvas = doc.getElementById('universe');

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function damp(cur, target, rate, dt) { return lerp(cur, target, 1 - Math.exp(-rate * dt)); }

  // Seeded RNG for reproducible planets
  function mulberry(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* ------------------------------------------------------------------
     Quality tier detection
     ------------------------------------------------------------------ */
  var TIER_ORDER = ['low', 'medium', 'high'];
  var coarse = window.matchMedia('(pointer: coarse)').matches;
  function detectTier() {
    if (typeof FORCE_QUALITY === 'string' && QUALITY_TIERS[FORCE_QUALITY]) return FORCE_QUALITY;
    var mem = navigator.deviceMemory || 4;
    var cores = navigator.hardwareConcurrency || 4;
    var small = Math.min(screen.width, screen.height) < 600;
    if (mem <= 2 || cores <= 2) return 'low';
    if (coarse || small || mem <= 4 || cores <= 4) return 'medium';
    return 'high';
  }
  var tierName = detectTier();
  var Q = QUALITY_TIERS[tierName];
  var dprCap = coarse || S.mobile ? DPR_CAP_MOBILE : DPR_CAP_DESKTOP;
  function pixelRatio() { return Math.min(window.devicePixelRatio || 1, dprCap, Q.maxDpr); }

  /* ------------------------------------------------------------------
     WebGL setup (or fallback)
     ------------------------------------------------------------------ */
  var renderer = null;
  function webglAvailable() {
    try {
      var c = doc.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (e) { return false; }
  }
  if (!window.THREE || !webglAvailable()) { startFallback(); return; }
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, alpha: true, powerPreference: 'high-performance', stencil: false });
  } catch (e) { startFallback(); return; }

  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputEncoding = THREE.sRGBEncoding;

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 4000);
  camera.rotation.order = 'YXZ';
  scene.add(camera);
  var TAN = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  function halfH(d) { return d * TAN; }
  function halfW(d) { return d * TAN * camera.aspect; }

  // Lights for the planets
  scene.add(new THREE.AmbientLight(0x1b2a4a, 0.28));
  var sun = new THREE.DirectionalLight(0xfff0dc, 2.1);
  sun.position.set(-1.0, 0.55, 0.7);
  scene.add(sun);
  var rim = new THREE.DirectionalLight(0x2f8bff, 0.9);
  rim.position.set(1, -0.3, -1);
  scene.add(rim);

  var stopped = false;
  canvas.addEventListener('webglcontextlost', function (e) {
    e.preventDefault();
    stopped = true;
    A.ticker.remove(tick);
    startFallback();
  }, false);

  /* ------------------------------------------------------------------
     Shared procedural textures
     ------------------------------------------------------------------ */
  function glowTexture(stops) {
    var c = doc.createElement('canvas'); c.width = c.height = 128;
    var g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); });
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    var t = new THREE.CanvasTexture(c);
    return t;
  }
  var softGlow = glowTexture([[0, 'rgba(255,255,255,1)'], [0.18, 'rgba(255,240,210,0.85)'], [0.45, 'rgba(255,190,110,0.25)'], [1, 'rgba(255,150,60,0)']]);

  function nebulaTexture(rgb, seed) {
    var r = mulberry(seed), N = 256;
    var c = doc.createElement('canvas'); c.width = c.height = N;
    var g = c.getContext('2d');
    g.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 26; i++) {
      var ang = r() * Math.PI * 2, dist = Math.pow(r(), 0.8) * N * 0.32;
      var x = N / 2 + Math.cos(ang) * dist, y = N / 2 + Math.sin(ang) * dist * 0.7;
      var rad = N * (0.08 + r() * 0.22);
      var col = rgb[Math.floor(r() * rgb.length)];
      var gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(' + col + ',' + (0.10 + r() * 0.12) + ')');
      gr.addColorStop(1, 'rgba(' + col + ',0)');
      g.fillStyle = gr; g.fillRect(0, 0, N, N);
    }
    // a few dark lanes for a volumetric feel
    g.globalCompositeOperation = 'destination-out';
    for (var k = 0; k < 8; k++) {
      var lx = N * (0.2 + r() * 0.6), ly = N * (0.2 + r() * 0.6), lr = N * (0.05 + r() * 0.1);
      var dg = g.createRadialGradient(lx, ly, 0, lx, ly, lr);
      dg.addColorStop(0, 'rgba(0,0,0,0.12)'); dg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = dg; g.fillRect(0, 0, N, N);
    }
    // round mask
    g.globalCompositeOperation = 'destination-in';
    var m = g.createRadialGradient(N / 2, N / 2, N * 0.15, N / 2, N / 2, N / 2);
    m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = m; g.fillRect(0, 0, N, N);
    return new THREE.CanvasTexture(c);
  }

  /* ------------------------------------------------------------------
     Page-space anchoring: objects that drift with parallax as you scroll
     y = (scroll - anchor) * (world units per px at that depth) * k
     ------------------------------------------------------------------ */
  var anchored = [];
  function anchorY(obj) {
    var d = -obj.userData.z;
    var unitsPerPx = (2 * halfH(d)) / S.vh;
    return obj.userData.baseY + (S.scrollY - obj.userData.anchor * S.docH) * unitsPerPx * obj.userData.k;
  }

  /* ------------------------------------------------------------------
     1. Multi-layer parallax starfield (3 layers + warp streaks)
     ------------------------------------------------------------------ */
  var STAR_VS = [
    'attribute float aSize; attribute float aPhase; attribute vec3 aColor;',
    'uniform float uTime; uniform float uTravel; uniform float uShiftY; uniform float uDepth; uniform float uRange;',
    'uniform float uPR; uniform float uScale; uniform float uTwinkle; uniform float uWarp;',
    'varying vec3 vColor; varying float vAlpha;',
    'void main(){',
    '  vec3 p = position;',
    '  p.z = mod(p.z + uTravel, uDepth) - uDepth;',
    '  p.y = mod(p.y + uShiftY + uRange, 2.0 * uRange) - uRange;',
    '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
    '  float dist = -mv.z;',
    '  gl_PointSize = aSize * uScale * uPR * (260.0 / max(dist, 1.0)) * (1.0 + uWarp * 0.6);',
    '  float tw = 0.55 + 0.45 * sin(uTime * (0.8 + aPhase * 2.2) + aPhase * 43.0);',
    '  vAlpha = mix(1.0, tw, uTwinkle) * smoothstep(uDepth, uDepth * 0.72, dist) * smoothstep(1.0, 14.0, dist);',
    '  vColor = aColor;',
    '  gl_Position = projectionMatrix * mv;',
    '}'
  ].join('\n');
  var STAR_FS = [
    'varying vec3 vColor; varying float vAlpha;',
    'void main(){',
    '  vec2 c = gl_PointCoord - 0.5; float d = length(c);',
    '  float halo = smoothstep(0.5, 0.0, d); halo *= halo;',
    '  float core = smoothstep(0.16, 0.0, d);',
    '  float a = (halo * 0.7 + core) * vAlpha;',
    '  if (a < 0.003) discard;',
    '  gl_FragColor = vec4(vColor * a, a);',
    '}'
  ].join('\n');

  var STAR_COLORS = [[1, 1, 1], [0.92, 0.95, 1], [0.49, 0.77, 1], [1, 0.85, 0.54], [1, 0.72, 0.45], [0.8, 0.88, 1]];
  var layerDefs = [
    { depth: 1400, range: 700, speed: 0.06, shiftY: 0.06, drift: 2.0, size: 1.6, count: Q.stars[0] },
    { depth: 700, range: 330, speed: 0.16, shiftY: 0.12, drift: 4.5, size: 1.8, count: Q.stars[1] },
    { depth: 260, range: 120, speed: 0.36, shiftY: 0.25, drift: 9.0, size: 2.1, count: Q.stars[2] }
  ];
  var MAX_STARS = QUALITY_TIERS.high.stars;
  var layers = layerDefs.map(function (L, li) {
    var n = Math.max(L.count, MAX_STARS[li] && tierName === 'high' ? MAX_STARS[li] : L.count);
    var pos = new Float32Array(n * 3), size = new Float32Array(n), phase = new Float32Array(n), col = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) {
      pos[i * 3] = rand(-1, 1) * L.range * 1.9;
      pos[i * 3 + 1] = rand(-1, 1) * L.range;
      pos[i * 3 + 2] = Math.random() * L.depth;
      var big = Math.random();
      size[i] = big > 0.985 ? rand(2.5, 4) : big > 0.9 ? rand(1.3, 2.2) : rand(0.45, 1.2);
      phase[i] = Math.random();
      var c = STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)];
      col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    g.setDrawRange(0, L.count);
    var m = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uTravel: { value: 0 }, uShiftY: { value: 0 }, uDepth: { value: L.depth }, uRange: { value: L.range },
        uPR: { value: renderer.getPixelRatio() }, uScale: { value: L.size }, uTwinkle: { value: A.reduced ? 0 : 1 }, uWarp: { value: 0 }
      },
      vertexShader: STAR_VS, fragmentShader: STAR_FS,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    var pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    pts.renderOrder = -10;
    scene.add(pts);
    return { def: L, points: pts, mat: m, geo: g, n: n };
  });

  // Warp streaks: line segments that stretch with scroll speed / intro warp
  var STREAK_VS = [
    'attribute float aEnd; attribute vec3 aColor;',
    'uniform float uTravel; uniform float uDepth; uniform float uLen; uniform float uI;',
    'varying vec3 vColor; varying float vA;',
    'void main(){',
    '  vec3 p = position;',
    '  p.z = mod(p.z + uTravel, uDepth) - uDepth;',
    '  p.z -= aEnd * uLen;',
    '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
    '  vA = uI * (1.0 - aEnd) * smoothstep(uDepth, uDepth * 0.6, -mv.z) * smoothstep(0.5, 12.0, -mv.z);',
    '  vColor = aColor;',
    '  gl_Position = projectionMatrix * mv;',
    '}'
  ].join('\n');
  var STREAK_FS = 'varying vec3 vColor; varying float vA; void main(){ gl_FragColor = vec4(vColor * vA, vA); }';
  var streaks = (function () {
    var n = QUALITY_TIERS.high.streaks, pos = new Float32Array(n * 6), end = new Float32Array(n * 2), col = new Float32Array(n * 6);
    var palette = [[1, 0.45, 0], [0.96, 0.73, 0.25], [0.49, 0.77, 1], [0.25, 0.94, 1], [0.92, 0.95, 1]];
    for (var i = 0; i < n; i++) {
      var ang = Math.random() * Math.PI * 2, r = rand(6, 120);
      var x = Math.cos(ang) * r, y = Math.sin(ang) * r * 0.75, z = Math.random() * 500;
      var c = palette[Math.floor(Math.random() * palette.length)];
      for (var k = 0; k < 2; k++) {
        pos.set([x, y, z], (i * 2 + k) * 3);
        end[i * 2 + k] = k;
        col.set(c, (i * 2 + k) * 3);
      }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    g.setDrawRange(0, Q.streaks * 2);
    var m = new THREE.ShaderMaterial({
      uniforms: { uTravel: { value: 0 }, uDepth: { value: 500 }, uLen: { value: 10 }, uI: { value: 0 } },
      vertexShader: STREAK_VS, fragmentShader: STREAK_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    var l = new THREE.LineSegments(g, m);
    l.frustumCulled = false;
    scene.add(l);
    return { mesh: l, mat: m, geo: g };
  })();

  /* ------------------------------------------------------------------
     2. Spiral galaxies + nebula billboards (anchored in page space)
     ------------------------------------------------------------------ */
  var GAL_VS = [
    'attribute float aSize; attribute vec3 aColor;',
    'uniform float uPR; uniform float uOpacity;',
    'varying vec3 vColor; varying float vA;',
    'void main(){',
    '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
    '  gl_PointSize = aSize * uPR * (520.0 / max(-mv.z, 1.0));',
    '  vColor = aColor; vA = uOpacity;',
    '  gl_Position = projectionMatrix * mv;',
    '}'
  ].join('\n');
  var GAL_FS = 'varying vec3 vColor; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * vA; gl_FragColor = vec4(vColor * a, a); }';
  var galaxyDefs = [
    { anchor: 0.0, baseY: 230, x: -520, z: -900, k: 0.22, rad: 230, arms: 3, tilt: 1.05, rotZ: 0.5, inner: [1, 0.86, 0.55], outer: [0.3, 0.55, 1], spin: 0.02 },
    { anchor: 0.45, baseY: -40, x: 360, z: -1100, k: 0.2, rad: 300, arms: 2, tilt: 0.85, rotZ: -0.4, inner: [1, 0.75, 0.5], outer: [0.75, 0.3, 1], spin: -0.015 },
    { anchor: 0.86, baseY: 60, x: -260, z: -1000, k: 0.2, rad: 260, arms: 4, tilt: 1.2, rotZ: 0.2, inner: [1, 0.95, 0.8], outer: [0.25, 0.94, 1], spin: 0.018 }
  ];
  var galaxies = galaxyDefs.map(function (G, gi) {
    var n = QUALITY_TIERS.high.galaxyParticles;
    var pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
    var r = mulberry(100 + gi);
    for (var i = 0; i < n; i++) {
      var rr = Math.pow(r(), 1.6) * G.rad;
      var arm = Math.floor(r() * G.arms);
      var ang = rr / G.rad * 5.2 + arm * (Math.PI * 2 / G.arms);
      var spread = (1 - rr / G.rad * 0.6) * 0.5;
      ang += (r() - 0.5) * spread * 1.4;
      var off = Math.pow(r(), 2) * 22 * (r() < 0.5 ? -1 : 1);
      pos[i * 3] = Math.cos(ang) * rr + (r() - 0.5) * 14;
      pos[i * 3 + 1] = Math.sin(ang) * rr + (r() - 0.5) * 14;
      pos[i * 3 + 2] = off * (1 - rr / G.rad);
      var t = clamp(rr / G.rad, 0, 1);
      var c = [lerp(G.inner[0], G.outer[0], t), lerp(G.inner[1], G.outer[1], t), lerp(G.inner[2], G.outer[2], t)];
      var b = (1 - t * 0.6) * (0.55 + r() * 0.45);
      col[i * 3] = c[0] * b; col[i * 3 + 1] = c[1] * b; col[i * 3 + 2] = c[2] * b;
      size[i] = r() > 0.97 ? rand(3, 5) : rand(0.8, 2.2);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setDrawRange(0, Q.galaxyParticles);
    var m = new THREE.ShaderMaterial({
      uniforms: { uPR: { value: renderer.getPixelRatio() }, uOpacity: { value: 0.8 } },
      vertexShader: GAL_VS, fragmentShader: GAL_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    var p = new THREE.Points(g, m);
    p.frustumCulled = false;
    var holder = new THREE.Group();
    holder.rotation.set(G.tilt, 0, G.rotZ);
    holder.add(p);
    // bright core
    var core = new THREE.Sprite(new THREE.SpriteMaterial({ map: softGlow, color: 0xffe2b0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 }));
    core.scale.set(G.rad * 0.55, G.rad * 0.55, 1);
    var wrap = new THREE.Group();
    wrap.add(holder); wrap.add(core);
    wrap.position.set(G.x, G.baseY, G.z);
    wrap.userData = { anchor: G.anchor, baseY: G.baseY, z: G.z, k: G.k };
    wrap.visible = gi < Q.galaxies;
    scene.add(wrap);
    anchored.push(wrap);
    return { wrap: wrap, spinner: p, def: G, geo: g, mat: m };
  });

  var nebulaPalettes = [
    ['47,139,255', '124,196,255', '63,240,255'],     // blue
    ['245,185,65', '255,217,138', '255,115,0'],      // gold
    ['192,76,255', '120,60,220', '63,240,255'],      // magenta
    ['255,115,0', '255,160,60', '192,76,255']        // orange
  ];
  var nebulaTex = nebulaPalettes.map(function (p, i) { return nebulaTexture(p, 900 + i); });
  var nebulaDefs = [
    { tex: 0, anchor: 0.0, baseY: -60, x: 120, z: -700, s: 900, k: 0.32, o: 0.55 },
    { tex: 1, anchor: 0.12, baseY: 80, x: -260, z: -520, s: 600, k: 0.38, o: 0.28 },
    { tex: 2, anchor: 0.30, baseY: 0, x: 240, z: -820, s: 950, k: 0.3, o: 0.5 },
    { tex: 3, anchor: 0.48, baseY: -80, x: -200, z: -600, s: 700, k: 0.36, o: 0.26 },
    { tex: 0, anchor: 0.62, baseY: 40, x: 260, z: -750, s: 850, k: 0.32, o: 0.5 },
    { tex: 2, anchor: 0.75, baseY: -30, x: -300, z: -900, s: 1000, k: 0.28, o: 0.45 },
    { tex: 1, anchor: 0.88, baseY: 20, x: 200, z: -650, s: 700, k: 0.34, o: 0.28 },
    { tex: 3, anchor: 1.0, baseY: 60, x: -120, z: -800, s: 900, k: 0.3, o: 0.3 }
  ];
  var nebulae = nebulaDefs.map(function (N, i) {
    var mat = new THREE.SpriteMaterial({ map: nebulaTex[N.tex], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: N.o, rotation: Math.random() * 6.28 });
    var s = new THREE.Sprite(mat);
    s.scale.set(N.s * (S.mobile ? 0.8 : 1), N.s * 0.75, 1);
    s.position.set(N.x * (S.mobile ? 0.5 : 1), N.baseY, N.z);
    s.userData = { anchor: N.anchor, baseY: N.baseY, z: N.z, k: N.k, rotSpeed: rand(-0.012, 0.012) };
    s.visible = i < Q.nebulae;
    s.renderOrder = -20;
    scene.add(s);
    anchored.push(s);
    return s;
  });

  /* ------------------------------------------------------------------
     3. Ring gates at section boundaries (the camera flies through)
     ------------------------------------------------------------------ */
  var gates = [];
  function buildGates() {
    var n = Math.max(1, S.anchors.length);
    for (var i = 0; i < n; i++) {
      var g = new THREE.Group();
      var gold = new THREE.MeshBasicMaterial({ color: 0xf5b941, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      var blue = new THREE.MeshBasicMaterial({ color: 0x2f8bff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      var orange = new THREE.MeshBasicMaterial({ color: 0xff7300, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      g.add(new THREE.Mesh(new THREE.TorusGeometry(30, 0.22, 6, 120), gold));
      g.add(new THREE.Mesh(new THREE.TorusGeometry(33.5, 0.12, 6, 120), blue));
      var seg = new THREE.BoxGeometry(2.6, 0.5, 0.5);
      for (var k = 0; k < 16; k++) {
        var b = new THREE.Mesh(seg, k % 4 === 0 ? orange : gold);
        var a = k / 16 * Math.PI * 2;
        b.position.set(Math.cos(a) * 31.8, Math.sin(a) * 31.8, 0);
        b.rotation.z = a + Math.PI / 2;
        g.add(b);
      }
      g.userData = { mats: [gold, blue, orange], spin: (i % 2 ? -1 : 1) * 0.08 };
      g.visible = false;
      scene.add(g);
      gates.push(g);
    }
  }

  /* ------------------------------------------------------------------
     4. Shooting stars: big slow comets with long colourful fading trails
     ------------------------------------------------------------------ */
  var TRAIL_VS = [
    'attribute float aT; attribute float aSide;',
    'varying float vT; varying float vSide;',
    'void main(){ vT = aT; vSide = aSide; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
  ].join('\n');
  var TRAIL_FS = [
    'uniform float uAlpha;',
    'varying float vT; varying float vSide;',
    'vec3 grad(float t){',
    '  vec3 c0 = vec3(1.0, 0.93, 0.8);',     // head: white-hot
    '  vec3 c1 = vec3(1.0, 0.45, 0.0);',     // DIS Orange
    '  vec3 c2 = vec3(0.96, 0.73, 0.25);',   // gold
    '  vec3 c3 = vec3(0.25, 0.94, 1.0);',    // cyan
    '  vec3 c4 = vec3(0.75, 0.3, 1.0);',     // magenta
    '  if (t < 0.08) return mix(c0, c1, t / 0.08);',
    '  if (t < 0.3) return mix(c1, c2, (t - 0.08) / 0.22);',
    '  if (t < 0.6) return mix(c2, c3, (t - 0.3) / 0.3);',
    '  return mix(c3, c4, (t - 0.6) / 0.4);',
    '}',
    'void main(){',
    '  float edge = 1.0 - vSide * vSide;',
    '  float a = pow(1.0 - vT, 1.4) * edge * uAlpha;',
    '  gl_FragColor = vec4(grad(vT) * a, a);',
    '}'
  ].join('\n');
  var TRAIL_N = 70;
  var comets = [];
  function makeComet() {
    var n = TRAIL_N;
    var pos = new Float32Array(n * 2 * 3), at = new Float32Array(n * 2), side = new Float32Array(n * 2), idx = [];
    for (var i = 0; i < n; i++) {
      at[i * 2] = at[i * 2 + 1] = i / (n - 1);
      side[i * 2] = -1; side[i * 2 + 1] = 1;
      if (i < n - 1) { var a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aT', new THREE.BufferAttribute(at, 1));
    g.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
    g.setIndex(idx);
    var m = new THREE.ShaderMaterial({ uniforms: { uAlpha: { value: 0 } }, vertexShader: TRAIL_VS, fragmentShader: TRAIL_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    var mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    var head = new THREE.Sprite(new THREE.SpriteMaterial({ map: softGlow, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    scene.add(mesh); scene.add(head);
    return { mesh: mesh, head: head, geo: g, mat: m, hist: [], active: false, p: new THREE.Vector3(), v: new THREE.Vector3(), acc: new THREE.Vector3(), age: 0, life: 0, width: 1, fade: 0 };
  }
  for (var ci = 0; ci < QUALITY_TIERS.high.maxComets + 1; ci++) comets.push(makeComet());

  var tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
  // world point at distance d in front of the camera for screen coords (px)
  function screenToWorld(x, y, d, out) {
    out = out || new THREE.Vector3();
    out.set((x / S.vw) * 2 - 1, -(y / S.vh) * 2 + 1, 0.5).unproject(camera);
    out.sub(camera.position).normalize();
    var fwd = tmpV2.set(0, 0, -1).applyQuaternion(camera.quaternion);
    var t = d / Math.max(0.2, out.dot(fwd));
    return out.multiplyScalar(t).add(camera.position);
  }
  function spawnComet(opts) {
    opts = opts || {};
    var active = comets.filter(function (c) { return c.active; }).length;
    if (active >= (opts.force ? Q.maxComets + 1 : Q.maxComets)) return;
    var c = null;
    for (var i = 0; i < comets.length; i++) if (!comets[i].active) { c = comets[i]; break; }
    if (!c) return;
    var d = opts.d || rand(70, 150);
    var hw = halfW(d), hh = halfH(d);
    // target point on screen, and a direction of travel
    var target = opts.target ? opts.target.clone() : screenToWorld(rand(0.15, 0.85) * S.vw, rand(0.15, 0.7) * S.vh, d, new THREE.Vector3());
    var ang = opts.angle != null ? opts.angle : (Math.random() < 0.5 ? rand(-0.55, -0.15) : Math.PI + rand(0.15, 0.55));
    var dir = new THREE.Vector3(Math.cos(ang), Math.sin(ang), rand(-0.05, 0.05)).normalize();
    var span = Math.hypot(hw, hh) * 1.25;
    c.p.copy(target).addScaledVector(dir, -span);
    var speed = opts.speed || rand(0.26, 0.42) * hw; // crosses the view in ~5-7 s
    c.v.copy(dir).multiplyScalar(speed);
    // gentle curve so some comets arc across the reading area
    var perp = new THREE.Vector3(-dir.y, dir.x, 0).multiplyScalar(speed * rand(-0.14, 0.14));
    c.acc.copy(perp);
    c.width = d * rand(0.010, 0.016);
    c.life = (span * 2) / speed;
    c.age = 0; c.fade = 0; c.active = true; c.hist.length = 0;
    c.mesh.visible = c.head.visible = true;
    c.head.scale.setScalar(c.width * 6);
  }
  function updateComets(dt) {
    for (var i = 0; i < comets.length; i++) {
      var c = comets[i];
      if (!c.active) continue;
      c.age += dt;
      if (c.age < c.life) {
        c.v.addScaledVector(c.acc, dt);
        c.p.addScaledVector(c.v, dt);
        var last = c.hist[0];
        var step = c.v.length() * 0.045;
        if (!last || last.distanceTo(c.p) > step) {
          c.hist.unshift(c.p.clone());
          if (c.hist.length > TRAIL_N) c.hist.pop();
        } else {
          last.copy(c.p);
        }
      } else if (c.hist.length) {
        c.hist.pop(); // trail drains away slowly
      }
      var alpha = smooth(c.age / 0.8) * (c.age < c.life ? 1 : clamp(c.hist.length / TRAIL_N, 0, 1));
      c.mat.uniforms.uAlpha.value = alpha * 0.9;
      c.head.material.opacity = c.age < c.life ? alpha : 0;
      c.head.position.copy(c.p);
      // build ribbon
      var pos = c.geo.attributes.position.array, h = c.hist, n = h.length;
      for (var k = 0; k < TRAIL_N; k++) {
        var a = h[Math.min(k, n - 1)] || c.p, b = h[Math.min(k + 1, n - 1)] || a;
        var dx = a.x - b.x, dy = a.y - b.y, len = Math.hypot(dx, dy) || 1;
        var w = c.width * Math.pow(1 - k / (TRAIL_N - 1), 0.6) * (k < n ? 1 : 0);
        var nx = -dy / len * w, ny = dx / len * w;
        pos[k * 6] = a.x + nx; pos[k * 6 + 1] = a.y + ny; pos[k * 6 + 2] = a.z;
        pos[k * 6 + 3] = a.x - nx; pos[k * 6 + 4] = a.y - ny; pos[k * 6 + 5] = a.z;
      }
      c.geo.attributes.position.needsUpdate = true;
      if (c.age >= c.life && !c.hist.length) { c.active = false; c.mesh.visible = c.head.visible = false; }
    }
  }

  /* ------------------------------------------------------------------
     5. Stardust bursts (tap empty space, counters, timeline nodes)
     ------------------------------------------------------------------ */
  var DUST_VS = [
    'attribute float aLife; attribute vec3 aColor;',
    'uniform float uPR;',
    'varying float vLife; varying vec3 vColor;',
    'void main(){ vLife = aLife; vColor = aColor; vec4 mv = modelViewMatrix * vec4(position,1.0);',
    '  gl_PointSize = uPR * (2.0 + 5.0 * aLife) * (40.0 / max(-mv.z, 1.0)); gl_Position = projectionMatrix * mv; }'
  ].join('\n');
  var DUST_FS = 'varying float vLife; varying vec3 vColor; void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.0,d) * vLife; if (a < 0.003) discard; gl_FragColor = vec4(vColor*a, a); }';
  var dust = (function () {
    var n = QUALITY_TIERS.high.stardust;
    var g = new THREE.BufferGeometry();
    var pos = new Float32Array(n * 3), life = new Float32Array(n), col = new Float32Array(n * 3);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aLife', new THREE.BufferAttribute(life, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    var m = new THREE.ShaderMaterial({ uniforms: { uPR: { value: renderer.getPixelRatio() } }, vertexShader: DUST_VS, fragmentShader: DUST_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    var p = new THREE.Points(g, m);
    p.frustumCulled = false;
    scene.add(p);
    return { n: n, pos: pos, life: life, col: col, vel: new Float32Array(n * 3), decay: new Float32Array(n), geo: g, mat: m, cursor: 0, alive: 0 };
  })();
  var DUST_COLORS = [[1, 0.45, 0], [0.96, 0.73, 0.25], [1, 0.85, 0.54], [0.25, 0.94, 1], [0.75, 0.3, 1], [0.92, 0.95, 1]];
  function burst(x, y, count, d, power) {
    var c = screenToWorld(x, y, d || 30, new THREE.Vector3());
    count = Math.min(count, Q.stardust);
    for (var i = 0; i < count; i++) {
      var k = dust.cursor; dust.cursor = (dust.cursor + 1) % dust.n;
      dust.pos[k * 3] = c.x; dust.pos[k * 3 + 1] = c.y; dust.pos[k * 3 + 2] = c.z;
      var th = Math.random() * Math.PI * 2, ph = Math.acos(rand(-1, 1)), sp = rand(2, 9) * (power || 1);
      dust.vel[k * 3] = Math.sin(ph) * Math.cos(th) * sp;
      dust.vel[k * 3 + 1] = Math.sin(ph) * Math.sin(th) * sp;
      dust.vel[k * 3 + 2] = Math.cos(ph) * sp * 0.5;
      dust.life[k] = 1;
      dust.decay[k] = rand(0.45, 0.9);
      var col = DUST_COLORS[Math.floor(Math.random() * DUST_COLORS.length)];
      dust.col.set(col, k * 3);
    }
    dust.geo.attributes.aColor.needsUpdate = true;
    dust.alive = 2.5;
  }
  function updateDust(dt) {
    if (dust.alive <= 0) return;
    dust.alive -= dt;
    var drag = Math.exp(-2.2 * dt);
    for (var k = 0; k < dust.n; k++) {
      if (dust.life[k] <= 0) continue;
      dust.vel[k * 3] *= drag; dust.vel[k * 3 + 1] *= drag; dust.vel[k * 3 + 2] *= drag;
      dust.vel[k * 3 + 1] -= 0.6 * dt;
      dust.pos[k * 3] += dust.vel[k * 3] * dt;
      dust.pos[k * 3 + 1] += dust.vel[k * 3 + 1] * dt;
      dust.pos[k * 3 + 2] += dust.vel[k * 3 + 2] * dt;
      dust.life[k] = Math.max(0, dust.life[k] - dust.decay[k] * dt);
    }
    dust.geo.attributes.position.needsUpdate = true;
    dust.geo.attributes.aLife.needsUpdate = true;
  }

  /* ------------------------------------------------------------------
     6. Planets: one per project, tinted by category, taking turns
     ------------------------------------------------------------------ */
  var CATEGORY = {
    ops:      { pal: ['#140500', '#4a1600', '#9c3a00', '#FF7300', '#ffb36b', '#ffe6cc'], atm: 0xff8a2a, ring: '255,150,60' },
    training: { pal: ['#020a20', '#0a2560', '#1a52bf', '#2F8BFF', '#7CC4FF', '#e2f3ff'], atm: 0x5aa8ff, ring: '124,196,255' },
    safety:   { pal: ['#1a1102', '#523806', '#a07414', '#F5B941', '#FFD98A', '#fff7e0'], atm: 0xffd98a, ring: '255,217,138' },
    admin:    { pal: ['#0b0320', '#2e0f66', '#7a2fc4', '#C04CFF', '#3FF0FF', '#dcfcff'], atm: 0x6af2ff, ring: '63,240,255' }
  };
  // style per project index: 0 gas giant, 1 rocky, 2 ice/storm
  var PLANET_STYLE = [0, 1, 2, 1, 0, 2, 1, 0, 2];
  var PLANET_RINGS = [true, false, true, false, true, false, false, true, false];
  var PLANET_MOONS = [1, 2, 0, 1, 0, 2, 1, 0, 2];

  function hexToRgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }

  // 3D value noise (seamless on the sphere surface)
  function makeNoise(seed) {
    var r = mulberry(seed), perm = new Uint8Array(512), vals = new Float32Array(256);
    for (var i = 0; i < 256; i++) { perm[i] = i; vals[i] = r(); }
    for (var j = 255; j > 0; j--) { var k = Math.floor(r() * (j + 1)), t = perm[j]; perm[j] = perm[k]; perm[k] = t; }
    for (var m = 0; m < 256; m++) perm[m + 256] = perm[m];
    function v(x, y, z) { return vals[perm[perm[perm[x & 255] + (y & 255)] + (z & 255)]]; }
    function f(t) { return t * t * (3 - 2 * t); }
    function noise(x, y, z) {
      var xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
      var xf = x - xi, yf = y - yi, zf = z - zi, u = f(xf), w = f(yf), s = f(zf);
      var a = lerp(lerp(v(xi, yi, zi), v(xi + 1, yi, zi), u), lerp(v(xi, yi + 1, zi), v(xi + 1, yi + 1, zi), u), w);
      var b = lerp(lerp(v(xi, yi, zi + 1), v(xi + 1, yi, zi + 1), u), lerp(v(xi, yi + 1, zi + 1), v(xi + 1, yi + 1, zi + 1), u), w);
      return lerp(a, b, s);
    }
    return function fbm(x, y, z, oct) {
      var sum = 0, amp = 0.5, fr = 1, norm = 0;
      for (var o = 0; o < oct; o++) { sum += noise(x * fr, y * fr, z * fr) * amp; norm += amp; amp *= 0.5; fr *= 2.03; }
      return sum / norm;
    };
  }

  function paletteLookup(pal, t) {
    t = clamp(t, 0, 0.9999) * (pal.length - 1);
    var i = Math.floor(t), f = t - i, a = pal[i], b = pal[i + 1];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  }

  function planetTextures(index, catKey) {
    var cat = CATEGORY[catKey] || CATEGORY.ops;
    var pal = cat.pal.map(hexToRgb);
    var style = PLANET_STYLE[index % PLANET_STYLE.length];
    var W = Q.planetTexture, H = W / 2;
    var fbm = makeNoise(1234 + index * 77);
    var c = doc.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d'), img = g.createImageData(W, H), d = img.data;
    var cw = W / 2, chh = H / 2;
    var cc = doc.createElement('canvas'); cc.width = cw; cc.height = chh;
    var cg = cc.getContext('2d'), cimg = cg.createImageData(cw, chh), cd = cimg.data;
    var bands = 6 + (index % 3) * 4, stormLat = (index % 2 ? 0.35 : -0.25), stormLon = 1.2 + index;
    for (var y = 0; y < H; y++) {
      var lat = (y / H - 0.5) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
      for (var x = 0; x < W; x++) {
        var lon = x / W * Math.PI * 2;
        var px = cl * Math.cos(lon), py = sl, pz = cl * Math.sin(lon);
        var v;
        if (style === 0) {          // gas giant: turbulent bands
          var turb = fbm(px * 2.2, py * 2.2, pz * 2.2, 4);
          v = 0.5 + 0.5 * Math.sin(py * bands * 3.1 + turb * 5.0);
          v = v * 0.65 + fbm(px * 6, py * 14, pz * 6, 3) * 0.35;
        } else if (style === 1) {   // rocky: continents + ridges
          var n1 = fbm(px * 1.8 + 5, py * 1.8, pz * 1.8, 5);
          var ridge = 1 - Math.abs(fbm(px * 5, py * 5, pz * 5, 3) * 2 - 1);
          v = n1 * 0.75 + ridge * 0.25;
          v = (v - 0.3) * 1.6;
        } else {                    // icy / storm world
          var n2 = fbm(px * 3, py * 3, pz * 3, 4);
          v = 0.35 + 0.4 * Math.sin(py * bands * 1.6 + n2 * 3) * 0.5 + n2 * 0.45;
          var dLat = lat - stormLat, dLon = Math.atan2(Math.sin(lon - stormLon), Math.cos(lon - stormLon));
          var storm = Math.exp(-(dLat * dLat * 40 + dLon * dLon * 10));
          v += storm * 0.45 * Math.sin(Math.hypot(dLat * 6, dLon * 3) * 10);
        }
        var polar = Math.pow(Math.abs(sl), 6) * 0.35;
        var col = paletteLookup(pal, clamp(v + polar, 0, 1));
        var o = (y * W + x) * 4;
        d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    // cloud layer (half resolution)
    for (var yy = 0; yy < chh; yy++) {
      var la = (yy / chh - 0.5) * Math.PI, c2 = Math.cos(la), s2 = Math.sin(la);
      for (var xx = 0; xx < cw; xx++) {
        var lo = xx / cw * Math.PI * 2;
        var n3 = fbm(c2 * Math.cos(lo) * 3 + 20, s2 * 5 + 20, c2 * Math.sin(lo) * 3 + 20, 4);
        var a = clamp((n3 - 0.52) * 4.5, 0, 1);
        var q = (yy * cw + xx) * 4;
        cd[q] = 255; cd[q + 1] = 255; cd[q + 2] = 255; cd[q + 3] = a * 200;
      }
    }
    cg.putImageData(cimg, 0, 0);
    var map = new THREE.CanvasTexture(c); map.encoding = THREE.sRGBEncoding; map.anisotropy = 2;
    var clouds = new THREE.CanvasTexture(cc);
    return { map: map, clouds: clouds };
  }

  var ATM_VS = 'varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }';
  var ATM_RIM_FS = 'uniform vec3 uColor; uniform float uI; varying vec3 vN; varying vec3 vV; void main(){ float f = 1.0 - max(dot(vN, vV), 0.0); float a = pow(f, 3.0) * uI; gl_FragColor = vec4(uColor * a, a); }';
  var ATM_HALO_FS = 'uniform vec3 uColor; uniform float uI; varying vec3 vN; varying vec3 vV; void main(){ float f = clamp(dot(vN, vV) + 0.62, 0.0, 1.0); float a = pow(f, 4.0) * uI; gl_FragColor = vec4(uColor * a, a); }';

  function ringTexture(rgb, seed) {
    var r = mulberry(seed), c = doc.createElement('canvas'); c.width = 256; c.height = 4;
    var g = c.getContext('2d');
    for (var x = 0; x < 256; x++) {
      var t = x / 255;
      var a = (0.25 + 0.75 * r()) * Math.sin(t * Math.PI) * (r() > 0.12 ? 1 : 0.15);
      a *= 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 40 + seed));
      g.fillStyle = 'rgba(' + rgb + ',' + (a * 0.85).toFixed(3) + ')';
      g.fillRect(x, 0, 1, 4);
    }
    return new THREE.CanvasTexture(c);
  }

  var planets = [];
  var planetDefs = Array.prototype.map.call(doc.querySelectorAll('.stage'), function (st, i) {
    return { index: i, cat: st.getAttribute('data-cat') || 'ops' };
  });
  function buildPlanet(def) {
    var cat = CATEGORY[def.cat] || CATEGORY.ops;
    var r = mulberry(500 + def.index);
    var seg = Q.planetSegments;
    var group = new THREE.Group();
    var body = new THREE.Mesh(
      new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75)),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(cat.pal[3]).multiplyScalar(0.6), roughness: 0.88, metalness: 0.0 })
    );
    var tiltGroup = new THREE.Group();
    tiltGroup.rotation.z = rand(-0.45, 0.45);
    tiltGroup.add(body);
    group.add(tiltGroup);
    var cloud = null;
    if (Q.clouds && PLANET_STYLE[def.index % PLANET_STYLE.length] !== 0) {
      cloud = new THREE.Mesh(new THREE.SphereGeometry(1.025, seg, Math.round(seg * 0.75)),
        new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, roughness: 1, depthWrite: false }));
      cloud.visible = false;
      tiltGroup.add(cloud);
    }
    var col = new THREE.Color(cat.atm);
    var rimMesh = new THREE.Mesh(new THREE.SphereGeometry(1.012, seg, Math.round(seg * 0.75)),
      new THREE.ShaderMaterial({ uniforms: { uColor: { value: col }, uI: { value: 1.25 } }, vertexShader: ATM_VS, fragmentShader: ATM_RIM_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    var halo = new THREE.Mesh(new THREE.SphereGeometry(1.28, 32, 24),
      new THREE.ShaderMaterial({ uniforms: { uColor: { value: col }, uI: { value: 0.75 } }, vertexShader: ATM_VS, fragmentShader: ATM_HALO_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide }));
    group.add(rimMesh); group.add(halo);
    if (PLANET_RINGS[def.index]) {
      var inner = 1.45, outer = rand(2.1, 2.6);
      var rg = new THREE.RingGeometry(inner, outer, 128, 1);
      var p = rg.attributes.position, uv = rg.attributes.uv, v3 = new THREE.Vector3();
      for (var i = 0; i < p.count; i++) { v3.fromBufferAttribute(p, i); uv.setXY(i, (v3.length() - inner) / (outer - inner), 0.5); }
      var ring = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ map: ringTexture(cat.ring, def.index * 13), transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0.9 }));
      ring.rotation.x = -Math.PI / 2 + rand(0.25, 0.45);
      ring.rotation.y = rand(-0.3, 0.3);
      tiltGroup.add(ring);
    }
    var moons = [];
    if (Q.moons) {
      for (var mI = 0; mI < PLANET_MOONS[def.index]; mI++) {
        var moon = new THREE.Mesh(new THREE.SphereGeometry(rand(0.06, 0.11), 20, 14),
          new THREE.MeshStandardMaterial({ color: new THREE.Color(cat.pal[4]).lerp(new THREE.Color(0x888b8d), 0.6), roughness: 1 }));
        moon.userData = { r: rand(1.6, 2.3), s: rand(0.25, 0.55) * (r() < 0.5 ? -1 : 1), ph: r() * 6.28, inc: rand(-0.4, 0.4) };
        group.add(moon);
        moons.push(moon);
      }
    }
    group.visible = false;
    scene.add(group);
    // far "parking" position on a distant orbit
    var ang = def.index / planetDefs.length * Math.PI * 2 + 0.4;
    return {
      def: def, group: group, body: body, cloud: cloud, moons: moons,
      far: new THREE.Vector3(Math.cos(ang) * 140, Math.sin(ang) * 55 + 10, -420 - (def.index % 3) * 60),
      t: 0, spin: rand(0.05, 0.12) * (r() < 0.5 ? -1 : 1), textured: false
    };
  }
  planetDefs.forEach(function (d) { planets.push(buildPlanet(d)); });

  // Generate textures progressively, one planet per idle slot (keeps the intro smooth)
  var texQueue = planets.slice();
  function nextTexture() {
    var p = texQueue.shift();
    if (!p) return;
    try {
      var tx = planetTextures(p.def.index, p.def.cat);
      p.body.material.map = tx.map; p.body.material.color.set(0xffffff); p.body.material.needsUpdate = true;
      if (p.cloud) { p.cloud.material.alphaMap = null; p.cloud.material.map = tx.clouds; p.cloud.material.needsUpdate = true; p.cloud.visible = true; }
      p.textured = true;
    } catch (e) { /* plain-coloured planet is fine */ }
    schedule(nextTexture, 60);
  }
  function schedule(fn, delay) {
    if (window.requestIdleCallback) setTimeout(function () { requestIdleCallback(fn, { timeout: 800 }); }, delay);
    else setTimeout(fn, delay);
  }
  // Prioritise: generate the first planets after the intro, the rest after
  schedule(nextTexture, A.reduced ? 50 : 2900);

  var heroPos = new THREE.Vector3();
  function updatePlanets(t, dt) {
    var vis = S.projectsVis;
    for (var i = 0; i < planets.length; i++) {
      var p = planets[i];
      var f = S.projectFocus[i] || 0;
      var target = smooth(f);
      if (A.reduced) target = i === S.activeProject && f > 0.25 ? 1 : 0;
      p.t = A.reduced ? target : damp(p.t, target, 3.2, dt);
      var show = vis > 0.01 || p.t > 0.01;
      p.group.visible = show;
      if (!show) continue;
      // hero placement depends on layout
      var d, scale;
      if (S.mobile) {
        d = 10;
        heroPos.set(-0.06 * halfW(d), halfH(d) * 0.36, -d);
        scale = Math.min(halfW(d) * 0.78, halfH(d) * 0.42);
      } else {
        d = 9.5;
        var side = S.projectSide[i] || 1;
        heroPos.set(side * halfW(d) * 0.43, -halfH(d) * 0.02, -d);
        scale = Math.min(halfH(d) * 0.55, halfW(d) * 0.3);
      }
      var e = p.t;
      p.group.position.set(lerp(p.far.x, heroPos.x, e), lerp(p.far.y, heroPos.y, e), lerp(p.far.z, heroPos.z, e));
      // glide: slight arc as it approaches
      p.group.position.y += Math.sin(e * Math.PI) * 1.4;
      var sc = lerp(scale * 2.2, scale, e);   // far planets keep a visible size at distance
      p.group.scale.setScalar(sc);
      p.body.rotation.y += p.spin * dt * (A.reduced ? 0 : 1) + (A.reduced ? 0 : 0);
      p.group.rotation.y = (1 - e) * Math.PI * 0.9 + (A.reduced ? 0 : Math.sin(t * 0.1 + i) * 0.05);
      p.group.rotation.x = (1 - e) * 0.4;
      if (p.cloud) p.cloud.rotation.y += p.spin * 1.6 * dt * (A.reduced ? 0 : 1);
      for (var m = 0; m < p.moons.length; m++) {
        var mo = p.moons[m], ud = mo.userData, a = ud.ph + (A.reduced ? 0 : t * ud.s);
        mo.position.set(Math.cos(a) * ud.r, Math.sin(a) * ud.r * ud.inc, Math.sin(a) * ud.r);
      }
    }
  }

  /* ------------------------------------------------------------------
     Events from the UI layer
     ------------------------------------------------------------------ */
  A.bus.on('stardust', function (e) { burst(e.x, e.y, 70, 30, 1); });
  A.bus.on('spark', function (e) { if (!A.reduced) burst(e.x, e.y, 26, 26, 0.6); });
  A.bus.on('flare', function (e) {
    if (A.reduced) return;
    // a passing star streaks through the counter, igniting it
    var d = 80;
    var target = screenToWorld(e.x, e.y, d, new THREE.Vector3());
    spawnComet({ target: target, d: d, angle: Math.random() < 0.5 ? -0.35 : Math.PI + 0.35, speed: halfW(d) * 1.1, force: true });
    burst(e.x, e.y, 40, 40, 1.3);
  });

  /* ------------------------------------------------------------------
     Resize + quality management
     ------------------------------------------------------------------ */
  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    var pr = renderer.getPixelRatio();
    layers.forEach(function (L) { L.mat.uniforms.uPR.value = pr; });
    galaxies.forEach(function (G) { G.mat.uniforms.uPR.value = pr; });
    dust.mat.uniforms.uPR.value = pr;
    dirty = true;
  }
  A.bus.on('layout', function () { resize(); if (!gates.length) buildGates(); });

  function applyTier(name) {
    tierName = name; Q = QUALITY_TIERS[name];
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    layers.forEach(function (L, i) { L.geo.setDrawRange(0, Math.min(L.n, Q.stars[i])); L.mat.uniforms.uPR.value = renderer.getPixelRatio(); });
    streaks.geo.setDrawRange(0, Q.streaks * 2);
    galaxies.forEach(function (G, i) { G.geo.setDrawRange(0, Q.galaxyParticles); G.wrap.visible = i < Q.galaxies; G.mat.uniforms.uPR.value = renderer.getPixelRatio(); });
    nebulae.forEach(function (N, i) { N.visible = i < Q.nebulae; });
    planets.forEach(function (p) {
      if (p.cloud && !Q.clouds) p.cloud.visible = false;
      p.moons.forEach(function (m) { m.visible = Q.moons; });
    });
    dust.mat.uniforms.uPR.value = renderer.getPixelRatio();
  }
  var fpsMon = { frames: 0, time: 0, low: 0, warm: 3.5 };
  function monitorFps(dt) {
    if (doc.hidden || S.warp > 0) return;
    if (fpsMon.warm > 0) { fpsMon.warm -= dt; return; }
    fpsMon.frames++; fpsMon.time += dt;
    if (fpsMon.time >= 2) {
      var fps = fpsMon.frames / fpsMon.time;
      fpsMon.frames = 0; fpsMon.time = 0;
      if (fps < FPS_DOWNGRADE_THRESHOLD) fpsMon.low++; else fpsMon.low = 0;
      var idx = TIER_ORDER.indexOf(tierName);
      if (fpsMon.low >= 2 && idx > 0) {
        applyTier(TIER_ORDER[idx - 1]);
        fpsMon.low = 0; fpsMon.warm = 2;
      } else if (fpsMon.low >= 2 && idx === 0 && dprCap > 1) {
        dprCap = 1; applyTier('low'); fpsMon.low = 0;
      }
    }
  }

  /* ------------------------------------------------------------------
     Main tick (registered on the shared RAF loop)
     ------------------------------------------------------------------ */
  var travel = [0, 0, 0], streakTravel = 0, nextComet = 1.8, yaw = 0, pitch = 0, dirty = true;
  var lastScrollY = -1, lastActive = -1, hidden = false;
  doc.addEventListener('visibilitychange', function () { hidden = doc.hidden; });

  function tick(t, dt) {
    if (stopped || hidden) return;
    if (A.reduced) {
      // Static backdrop: re-render only when something changes (no fly-through, no comets)
      if (S.scrollY !== lastScrollY || S.activeProject !== lastActive || dirty) {
        lastScrollY = S.scrollY; lastActive = S.activeProject; dirty = false;
        // static backdrop: only the first galaxy / nebula, fixed in place
        anchored.forEach(function (o) { o.position.y = o.userData.baseY; if (o.userData.anchor > 0.05) o.visible = false; });
        updatePlanets(t, dt);
        updateDust(dt);
        renderer.render(scene, camera);
      } else if (dust.alive > 0) { updateDust(dt); renderer.render(scene, camera); }
      return;
    }
    monitorFps(dt);
    var vel = Math.abs(S.scrollVel);
    var warp = S.warp;

    // Gates: fly through a ring at each section boundary
    var gateBoost = 0;
    for (var g = 0; g < gates.length; g++) {
      var anchor = S.anchors[g];
      var G = gates[g];
      if (anchor == null) { G.visible = false; continue; }
      var prog = (S.scrollY - (anchor - S.vh * 1.6)) / (S.vh * 1.1);
      if (prog <= 0 || prog >= 1.02) { G.visible = false; continue; }
      G.visible = true;
      var z = lerp(-700, 6, prog);
      G.position.set(0, 0, z);
      G.rotation.z = t * G.userData.spin + g;
      var op = smooth((z + 700) / 250) * (1 - smooth((z + 40) / 46)) * smooth(S.scrollY / (S.vh * 0.5));
      G.userData.mats[0].opacity = op * 0.9;
      G.userData.mats[1].opacity = op * 0.55;
      G.userData.mats[2].opacity = op;
      if (z > -120) gateBoost = Math.max(gateBoost, (1 - Math.abs(z + 30) / 90));
    }

    // Starfield flight: scroll → forward travel, time → constant drift
    var warpBoost = warp * 900;
    layers.forEach(function (L, i) {
      var d = L.def;
      travel[i] += (d.drift + warpBoost * (i + 1) * 0.5) * dt;
      var u = L.mat.uniforms;
      u.uTime.value = t;
      u.uTravel.value = travel[i] + S.scrollY * d.speed;
      u.uShiftY.value = S.scrollY * d.shiftY * (2 * halfH(d.depth * 0.5)) / Math.max(1, S.vh);
      u.uWarp.value = warp;
    });
    var streakI = clamp(Math.max(warp, (vel - 900) / 4000, gateBoost * 0.7), 0, 1);
    streakTravel += (40 + warp * 1400 + vel * 0.25) * dt;
    streaks.mat.uniforms.uTravel.value = streakTravel;
    streaks.mat.uniforms.uLen.value = 4 + streakI * 110;
    streaks.mat.uniforms.uI.value = streakI * 0.85;
    streaks.mesh.visible = streakI > 0.01;

    // Galaxies + nebulae drift with parallax
    for (var a = 0; a < anchored.length; a++) anchored[a].position.y = anchorY(anchored[a]);
    galaxies.forEach(function (G) { G.spinner.rotation.z += G.def.spin * dt; });
    nebulae.forEach(function (N) { N.material.rotation += N.userData.rotSpeed * dt; });

    // Shooting stars
    nextComet -= dt;
    if (nextComet <= 0 && warp === 0) {
      spawnComet();
      nextComet = rand(COMET_INTERVAL[0], COMET_INTERVAL[1]);
    }
    updateComets(dt);
    updateDust(dt);
    updatePlanets(t, dt);

    // Camera: gentle sway + pointer parallax + drag orbit
    S.dragYaw = clamp(S.dragYaw, -0.5, 0.5) * Math.exp(-0.6 * dt);
    var ty = clamp(S.pointer.x * 0.035 + S.dragYaw * 0.16, -0.08, 0.08);
    var tp = clamp(-S.pointer.y * 0.025, -0.05, 0.05);
    yaw = damp(yaw, ty, 2.5, dt); pitch = damp(pitch, tp, 2.5, dt);
    camera.rotation.set(pitch + Math.sin(t * 0.13) * 0.006, yaw + Math.sin(t * 0.09) * 0.01, Math.sin(t * 0.05) * 0.008);
    camera.position.set(Math.sin(t * 0.11) * 0.25, Math.cos(t * 0.07) * 0.18, 0);
    // a tiny camera shake while warping
    if (warp > 0) camera.position.x += (Math.random() - 0.5) * 0.15 * warp;

    renderer.render(scene, camera);
  }

  // initial sizing + start
  buildGates();
  resize();
  applyTier(tierName);
  A.ticker.add(tick);

  /* ==================================================================
     FALLBACK: 2D-canvas starfield with parallax layers
     ================================================================== */
  function startFallback() {
    var old = doc.getElementById('universe');
    var c = doc.createElement('canvas');
    c.className = 'fallback-sky';
    c.setAttribute('aria-hidden', 'true');
    if (old && old.parentNode) old.parentNode.replaceChild(c, old);
    else doc.body.insertBefore(c, doc.body.firstChild);
    var ctx = c.getContext('2d');
    if (!ctx) return;
    var W = 0, H = 0, dpr = 1;
    var layersF = [
      { n: 180, speed: 0.04, size: [0.4, 1.0] },
      { n: 110, speed: 0.12, size: [0.7, 1.5] },
      { n: 60, speed: 0.28, size: [1.0, 2.2] }
    ].map(function (L) {
      var stars = [];
      for (var i = 0; i < L.n; i++) stars.push({ x: Math.random(), y: Math.random(), s: rand(L.size[0], L.size[1]), p: Math.random() * 6.28, hue: Math.random() });
      return { def: L, stars: stars };
    });
    var neb = doc.createElement('canvas'), nctx = neb.getContext('2d');
    var shooters = [], dustF = [], nextShoot = 2, lastY = -1;
    function size() {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = c.width = Math.round(window.innerWidth * dpr);
      H = c.height = Math.round(window.innerHeight * dpr);
      c.style.width = '100%'; c.style.height = '100%';
      neb.width = W; neb.height = H * 2;
      var cols = ['47,139,255', '245,185,65', '192,76,255', '255,115,0', '63,240,255'];
      for (var i = 0; i < 9; i++) {
        var x = Math.random() * W, y = Math.random() * H * 2, r = (0.25 + Math.random() * 0.35) * Math.max(W, H);
        var g = nctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(' + cols[i % cols.length] + ',0.10)');
        g.addColorStop(1, 'rgba(' + cols[i % cols.length] + ',0)');
        nctx.fillStyle = g; nctx.fillRect(0, 0, W, H * 2);
      }
      lastY = -1;
    }
    size();
    window.addEventListener('resize', size, { passive: true });
    A.bus.on('stardust', function (e) {
      for (var i = 0; i < 40; i++) dustF.push({ x: e.x * dpr, y: e.y * dpr, vx: rand(-3, 3) * dpr, vy: rand(-3, 3) * dpr, l: 1, c: DUSTC[i % DUSTC.length] });
    });
    var DUSTC = ['255,115,0', '245,185,65', '63,240,255', '192,76,255', '234,242,255'];
    function drawF(t, dt) {
      if (doc.hidden) return;
      var sy = S.scrollY;
      if (A.reduced && sy === lastY && !dustF.length) return;
      lastY = sy;
      ctx.clearRect(0, 0, W, H);
      var off = (sy * 0.05 * dpr) % (H);
      ctx.drawImage(neb, 0, -off);
      if (off > H * 0.0) ctx.drawImage(neb, 0, H * 2 - off);
      var warp = S.warp;
      layersF.forEach(function (L) {
        var sp = A.reduced ? 0 : L.def.speed;
        for (var i = 0; i < L.stars.length; i++) {
          var s = L.stars[i];
          var y = ((s.y * H - sy * sp * dpr) % H + H) % H;
          var x = s.x * W;
          var tw = A.reduced ? 1 : 0.6 + 0.4 * Math.sin(t * 1.3 + s.p);
          var col = s.hue > 0.8 ? '255,217,138' : s.hue > 0.6 ? '124,196,255' : '234,242,255';
          if (warp > 0) {
            var dx = x - W / 2, dy = y - H / 2, len = warp * 0.25;
            ctx.strokeStyle = 'rgba(' + col + ',' + (0.6 * tw) + ')';
            ctx.lineWidth = s.s * dpr;
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx * len, y + dy * len); ctx.stroke();
          } else {
            ctx.fillStyle = 'rgba(' + col + ',' + (0.85 * tw) + ')';
            ctx.beginPath(); ctx.arc(x, y, s.s * dpr, 0, 6.283); ctx.fill();
          }
        }
      });
      if (!A.reduced) {
        nextShoot -= dt;
        if (nextShoot <= 0) {
          nextShoot = rand(COMET_INTERVAL[0], COMET_INTERVAL[1]);
          var fromLeft = Math.random() < 0.5;
          shooters.push({ x: fromLeft ? -0.1 * W : 1.1 * W, y: rand(0.05, 0.6) * H, vx: (fromLeft ? 1 : -1) * W * 0.22, vy: H * rand(0.04, 0.12), trail: [] });
        }
        for (var k = shooters.length - 1; k >= 0; k--) {
          var sh = shooters[k];
          sh.x += sh.vx * dt; sh.y += sh.vy * dt;
          sh.trail.unshift({ x: sh.x, y: sh.y });
          if (sh.trail.length > 60) sh.trail.pop();
          for (var j = 1; j < sh.trail.length; j++) {
            var q = j / sh.trail.length;
            var col2 = q < 0.25 ? '255,115,0' : q < 0.5 ? '245,185,65' : q < 0.75 ? '63,240,255' : '192,76,255';
            ctx.strokeStyle = 'rgba(' + col2 + ',' + ((1 - q) * 0.8) + ')';
            ctx.lineWidth = (1 - q) * 4 * dpr;
            ctx.beginPath(); ctx.moveTo(sh.trail[j - 1].x, sh.trail[j - 1].y); ctx.lineTo(sh.trail[j].x, sh.trail[j].y); ctx.stroke();
          }
          if (sh.x < -0.3 * W || sh.x > 1.3 * W) shooters.splice(k, 1);
        }
      }
      for (var d = dustF.length - 1; d >= 0; d--) {
        var p = dustF[d];
        p.x += p.vx; p.y += p.vy; p.vx *= 0.95; p.vy *= 0.95; p.l -= dt * 0.9;
        if (p.l <= 0) { dustF.splice(d, 1); continue; }
        ctx.fillStyle = 'rgba(' + p.c + ',' + p.l + ')';
        ctx.beginPath(); ctx.arc(p.x, p.y, 2 * dpr * p.l + 0.5, 0, 6.283); ctx.fill();
      }
    }
    A.ticker.add(drawF);
  }
})();
