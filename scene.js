/*
  FAITH 3D scene
  One fixed, full-screen WebGL canvas behind the page:
    - a two-sided garment (front photo on one side, back print on the other) that floats,
      follows the pointer, can be dragged, turns as you scroll and flips on its own
    - a slowly turning halo of light behind it
    - drifting light motes that move with the scroll
  Everything is drawn in screen pixels, so the garment sits exactly on top of the
  #heroStage element and scrolls with the page.
*/
import * as THREE from '/vendor/three.module.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

const GARMENT_VERT = /* glsl */`
  uniform float uTime;
  uniform float uBend;
  uniform float uRipple;
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vec3 p = position;
    float nx = uv.x * 2.0 - 1.0;
    // the sheet bows outwards like a garment on a body, and ripples very gently
    p.z += (1.0 - nx * nx) * uBend;
    p.z += sin(uv.y * 6.0 + uTime * 1.25 + uv.x * 3.0) * uRipple * (1.0 - uv.y * 0.55);
    vec4 w = modelMatrix * vec4(p, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const GARMENT_FRAG = /* glsl */`
  uniform sampler2D uFront;
  uniform sampler2D uBack;
  uniform float uSweep;
  uniform float uOpacity;
  uniform vec2 uLight;
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    bool front = gl_FrontFacing;
    // textures are uploaded premultiplied, so there are no pale edges on the dark scene
    vec4 c = front ? texture2D(uFront, vUv) : texture2D(uBack, vec2(1.0 - vUv.x, vUv.y));
    if (c.a < 0.003) discard;
    vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
    vec3 L = normalize(vec3(uLight.x * 0.8 - 0.25, uLight.y * 0.6 + 0.45, 0.9));
    float diff = clamp(dot(n, L), 0.0, 1.0);
    vec3 col = c.rgb * (0.74 + 0.36 * diff);
    // slow sheen that travels across the fabric
    float s = vUv.x * 0.8 + vUv.y * 0.3 - uSweep;
    float band = exp(-s * s * 55.0);
    col += c.a * band * 0.13;
    gl_FragColor = vec4(col * uOpacity, c.a * uOpacity);
    #include <colorspace_fragment>
  }
`;

const HALO_VERT = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const HALO_FRAG = /* glsl */`
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;
  float ring(float r, float radius, float w) { return smoothstep(w, 0.0, abs(r - radius)); }
  void main() {
    vec2 p = vUv - 0.5;
    float r = length(p) * 2.0;
    float a = atan(p.y, p.x);
    float glow = exp(-pow((r - 0.62) * 3.2, 2.0)) * 0.10;
    float core = exp(-r * r * 2.2) * 0.10;
    float r1 = ring(r, 0.62, 0.006);
    float dash = step(0.0, sin(a * 48.0 - uTime * 0.4)) * ring(r, 0.74, 0.004);
    float r3 = ring(r, 0.86 + sin(uTime * 0.5) * 0.008, 0.003) * (0.5 + 0.5 * sin(a * 3.0 + uTime * 0.25));
    float v = glow + core + r1 * 0.55 + dash * 0.35 + r3 * 0.35;
    v *= smoothstep(1.0, 0.82, r);
    gl_FragColor = vec4(vec3(1.0, 0.97, 0.9) * v * uOpacity, v * uOpacity);
  }
`;

const MOTE_VERT = /* glsl */`
  attribute vec4 aSeed;   // x,y: start position (0..1), z: speed, w: phase
  attribute float aSize;
  uniform float uTime;
  uniform float uScroll;
  uniform vec2 uView;
  uniform float uPR;
  uniform vec2 uPointer;
  varying float vAlpha;
  void main() {
    float depth = 0.25 + aSeed.z;                      // 0.25..1.25, bigger = closer
    float y = fract(aSeed.y + uTime * 0.012 * depth - uScroll * 0.00035 * depth);
    float x = fract(aSeed.x + sin(uTime * 0.15 * depth + aSeed.w * 6.28) * 0.012);
    vec3 pos = vec3((x - 0.5) * uView.x * 1.1, (0.5 - y) * uView.y * 1.1, -400.0 + depth * 520.0);
    pos.xy += uPointer * depth * 26.0;
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * depth * uPR * (0.8 + 0.2 * sin(uTime * 0.8 + aSeed.w * 20.0));
    float tw = 0.55 + 0.45 * sin(uTime * (0.6 + aSeed.z) + aSeed.w * 30.0);
    vAlpha = tw * (0.25 + depth * 0.45) * smoothstep(0.0, 0.08, y) * smoothstep(1.0, 0.92, y);
  }
`;
const MOTE_FRAG = /* glsl */`
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = smoothstep(1.0, 0.0, d);
    a *= a;
    gl_FragColor = vec4(vec3(1.0, 0.95, 0.84) * a * vAlpha, a * vAlpha);
  }
`;

export function createScene(canvas, stage, options = {}) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = matchMedia('(pointer: coarse)').matches;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    return null;
  }
  renderer.setClearColor(0x000000, 0);
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 10, 6000);
  const group = new THREE.Group();
  scene.add(group);

  /* ---- garment ---- */
  const loader = new THREE.TextureLoader();
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  blank.needsUpdate = true;
  const garmentMat = new THREE.ShaderMaterial({
    uniforms: {
      uFront: { value: blank }, uBack: { value: blank },
      uTime: { value: 0 }, uBend: { value: 0 }, uRipple: { value: 0 },
      uSweep: { value: -1 }, uOpacity: { value: 0 }, uLight: { value: new THREE.Vector2() }
    },
    vertexShader: GARMENT_VERT, fragmentShader: GARMENT_FRAG,
    side: THREE.DoubleSide, transparent: true, depthWrite: false, premultipliedAlpha: true
  });
  const garment = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 24, 32), garmentMat);
  group.add(garment);

  /* ---- halo ---- */
  const haloMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 } },
    vertexShader: HALO_VERT, fragmentShader: HALO_FRAG,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), haloMat);
  halo.position.z = -90;
  group.add(halo);

  /* ---- light motes ---- */
  const COUNT = coarse ? 110 : 240;
  const seeds = new Float32Array(COUNT * 4), sizes = new Float32Array(COUNT), pos = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    seeds[i * 4] = Math.random(); seeds[i * 4 + 1] = Math.random();
    seeds[i * 4 + 2] = Math.random(); seeds[i * 4 + 3] = Math.random();
    sizes[i] = 5 + Math.random() * 11;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  moteGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  const moteMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uScroll: { value: 0 }, uView: { value: new THREE.Vector2(1, 1) },
      uPR: { value: 1 }, uPointer: { value: new THREE.Vector2() }
    },
    vertexShader: MOTE_VERT, fragmentShader: MOTE_FRAG,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  scene.add(motes);

  /* ---- state ---- */
  let W = 1, H = 1;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const state = {
    aspect: 0.86,
    fade: 0, fadeTarget: 0,
    turns: 0, rot: 0,               // auto flips (each one is a half turn) and the smoothed rotation
    drag: { active: false, last: 0, vel: 0, extra: 0 },
    lastTouch: 0,
    nextFlip: 3.2,
    pending: null, loadId: 0, hasProduct: false
  };

  function resize() {
    W = innerWidth; H = innerHeight;
    const pr = Math.min(devicePixelRatio || 1, coarse ? 1.6 : 2);
    renderer.setPixelRatio(pr);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.position.z = (H / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.far = camera.position.z + 2500;
    camera.updateProjectionMatrix();
    moteMat.uniforms.uView.value.set(W, H);
    moteMat.uniforms.uPR.value = pr;
  }
  resize();
  addEventListener('resize', resize);

  addEventListener('pointermove', e => {
    pointer.tx = (e.clientX / W) * 2 - 1;
    pointer.ty = -((e.clientY / H) * 2 - 1);
  }, { passive: true });

  /* drag the garment to turn it */
  stage.addEventListener('pointerdown', e => {
    if (e.target.closest('button, a')) return;
    state.drag.active = true; state.drag.last = e.clientX; state.drag.vel = 0;
    state.lastTouch = performance.now();
    stage.classList.add('dragging');
    stage.setPointerCapture?.(e.pointerId);
  });
  stage.addEventListener('pointermove', e => {
    if (!state.drag.active) return;
    const dx = e.clientX - state.drag.last;
    state.drag.last = e.clientX;
    state.drag.vel = dx * 0.011;
    state.drag.extra += dx * 0.011;
    state.lastTouch = performance.now();
  });
  const endDrag = () => { state.drag.active = false; stage.classList.remove('dragging'); };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  /* ---- product loading ---- */
  function loadTex(url) {
    return new Promise((res, rej) => {
      loader.load(url, t => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.premultiplyAlpha = true;
        t.anisotropy = maxAniso;
        t.generateMipmaps = true;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.needsUpdate = true;
        res(t);
      }, undefined, rej);
    });
  }
  function setProduct(front, back) {
    const id = ++state.loadId;
    state.fadeTarget = 0;
    Promise.all([loadTex(front), loadTex(back)]).then(([f, b]) => {
      if (id !== state.loadId) { f.dispose(); b.dispose(); return; }
      state.pending = { f, b, aspect: f.image.width / f.image.height };
    }).catch(() => { /* keep whatever is showing */ });
  }
  function applyPending() {
    const p = state.pending; state.pending = null;
    const u = garmentMat.uniforms;
    if (u.uFront.value !== blank) u.uFront.value.dispose();
    if (u.uBack.value !== blank) u.uBack.value.dispose();
    u.uFront.value = p.f; u.uBack.value = p.b;
    state.aspect = p.aspect;
    state.hasProduct = true;
    state.fadeTarget = 1;
    // start each piece on its front, with a little turn in
    state.rot = state.turns * Math.PI - 0.9;
    options.onShown && options.onShown();
  }
  function showSide(side) { // 0 front, 1 back
    state.turns = Math.round(state.turns / 2) * 2 + (side ? 1 : 0);
    state.nextFlip = clock.elapsed + 5;
  }

  /* ---- render loop ---- */
  const clock = { t0: performance.now(), elapsed: 0, last: performance.now() };
  let running = true, raf = 0, frames = 0;
  document.addEventListener('visibilitychange', () => {
    running = !document.hidden;
    if (running) { clock.last = performance.now(); loop(); } else cancelAnimationFrame(raf);
  });

  function loop() {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    const dt = Math.min(0.05, (now - clock.last) / 1000);
    clock.last = now;
    if (!reduce) clock.elapsed += dt;
    const t = clock.elapsed;
    const u = garmentMat.uniforms;

    pointer.x = lerp(pointer.x, pointer.tx, 0.06);
    pointer.y = lerp(pointer.y, pointer.ty, 0.06);

    // fade between pieces
    state.fade = lerp(state.fade, state.fadeTarget, 0.11);
    if (state.pending && state.fade < 0.04) applyPending();

    // where the stage is on screen
    const r = stage.getBoundingClientRect();
    const onScreen = r.bottom > -200 && r.top < H + 200;
    const cx = r.left + r.width / 2 - W / 2;
    const cy = -(r.top + r.height / 2 - H / 2);

    // size: fit the stage
    const h = Math.min(r.height * 0.94, (r.width * 0.96) / state.aspect);
    const w = h * state.aspect;

    // auto flip, unless the visitor is playing with it
    const idle = performance.now() - state.lastTouch > 3500;
    if (!reduce && idle && !state.drag.active && t > state.nextFlip) {
      state.turns += 1; state.nextFlip = t + 5.2;
    }
    // inertia after a drag, then ease back to the resting angle
    if (!state.drag.active) {
      state.drag.extra += state.drag.vel; state.drag.vel *= 0.93;
      state.drag.extra *= idle ? 0.965 : 0.995;
    }
    const scrollTurn = clamp(-r.top / Math.max(1, H), -1, 2) * 0.9;
    const target = state.turns * Math.PI + pointer.x * 0.38 + state.drag.extra + scrollTurn;
    state.rot = lerp(state.rot, target, 0.065);

    const bob = Math.sin(t * 0.9) * h * 0.012;
    group.position.set(cx + pointer.x * -10, cy + bob, 0);
    garment.scale.set(w, h, 1);
    garment.rotation.set(-pointer.y * 0.11 + Math.sin(t * 0.5) * 0.02, state.rot, Math.sin(t * 0.35) * 0.012);
    const k = lerp(0.9, 1, state.fade);
    garment.scale.multiplyScalar(k);
    u.uBend.value = h * 0.05;
    u.uRipple.value = h * 0.007;
    u.uTime.value = t;
    u.uSweep.value = -0.6 + ((t * 0.16) % 2.6);
    u.uLight.value.set(pointer.x, pointer.y);
    u.uOpacity.value = state.fade * (onScreen ? 1 : 0);

    const hs = h * 1.18;
    halo.scale.set(hs, hs, 1);
    halo.position.x = pointer.x * 14;
    halo.position.y = pointer.y * 10;
    halo.rotation.z = t * 0.03;
    haloMat.uniforms.uTime.value = t;
    haloMat.uniforms.uOpacity.value = state.hasProduct ? Math.min(1, state.fade + 0.35) * (onScreen ? 1 : 0) : 0;

    moteMat.uniforms.uTime.value = t;
    moteMat.uniforms.uScroll.value = scrollY;
    moteMat.uniforms.uPointer.value.set(pointer.x, pointer.y);

    garment.visible = u.uOpacity.value > 0.003;
    halo.visible = haloMat.uniforms.uOpacity.value > 0.003;

    renderer.render(scene, camera);
    if (++frames === 2) canvas.dataset.ready = '1';
  }
  loop();

  return { setProduct, showSide, resize };
}
