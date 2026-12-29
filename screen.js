import * as THREE from 'three';
import qrcode from './vendor/qrcode.mjs';
import { api, WEB, EVENT } from './api.js';

const $ = s => document.querySelector(s);
const SHOW = WEB && !EVENT; // главная страница сайта: ёлка с нарисованными лицами, куда можно повесить и своё селфи
const DEMO = new URLSearchParams(location.search).get('demo') ?? (SHOW ? (innerWidth < 700 ? '150' : '300') : null); // ?demo=300 — показ без гостей
const rnd = (a, b) => a + Math.random() * (b - a);
const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
const back = t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const H = 10, R = 4.1, BASE = 1.1; // высота и радиус кроны, низ кроны над снегом

// ---------- сцена ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#0a2434', 22, 60);
const camera = new THREE.PerspectiveCamera(32, 1, .1, 200);
const FINAL = { k: 0, on: false }; let fit = 1;
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); fit = camera.aspect < 1 ? Math.min(.74, camera.aspect * 1.6) : 1;
}
addEventListener('resize', resize); resize();

function tex(w, h, f, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
scene.background = tex(16, 512, (g, w, h) => {
  const a = g.createLinearGradient(0, 0, 0, h);
  a.addColorStop(0, '#041019'); a.addColorStop(.55, '#0c2f45'); a.addColorStop(.8, '#1b5068'); a.addColorStop(1, '#0c2f45');
  g.fillStyle = a; g.fillRect(0, 0, w, h);
});
const glowT = tex(128, 128, (g) => {
  const a = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  a.addColorStop(0, 'rgba(255,255,255,1)'); a.addColorStop(.18, 'rgba(255,255,255,.55)'); a.addColorStop(.5, 'rgba(255,255,255,.1)'); a.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = a; g.fillRect(0, 0, 128, 128);
});

scene.add(new THREE.HemisphereLight('#9fd0ea', '#1a3020', 1.5));
const key = new THREE.DirectionalLight('#ffe2b0', 2.6); key.position.set(-6, 12, 10); scene.add(key);
const rim = new THREE.DirectionalLight('#69b7ff', 2.2); rim.position.set(8, 6, -10); scene.add(rim);

const tree = new THREE.Group(); scene.add(tree);
const coneR = y => R * Math.pow(1 - y / H, .92); // y: 0..H внутри кроны
const TIERS = 8, tierOf = y => { const q = (1 - (1 - y / H) ** 1.25) * TIERS; return q - Math.floor(q); }; // 0 — низ яруса, 1 — верх

// тёмная сердцевина, чтобы шарики с обратной стороны не просвечивали
const core = new THREE.Mesh(new THREE.ConeGeometry(R * .72, H * .95, 40), new THREE.MeshBasicMaterial({ color: '#05180f' }));
core.position.y = BASE + H * .5; tree.add(core);
const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.42, .55, 2, 16), new THREE.MeshStandardMaterial({ color: '#4b2f1c', roughness: 1 }));
trunk.position.y = .6; tree.add(trunk);

// ветки: пучки хвои
{
  const t = tex(256, 256, (g) => {
    g.lineCap = 'round';
    g.strokeStyle = '#5b4327'; g.lineWidth = 7; g.beginPath(); g.moveTo(128, 254); g.lineTo(128, 26); g.stroke();
    for (let i = 0; i < 230; i++) {
      const y = rnd(16, 250), s = i % 2 ? 1 : -1, l = (26 + 82 * Math.sin(Math.PI * Math.min(1, (y + 24) / 290))) * rnd(.75, 1.05);
      g.strokeStyle = `hsl(${rnd(138, 160)} ${rnd(38, 58)}% ${rnd(24, 52)}%)`; g.lineWidth = rnd(3, 5);
      g.beginPath(); g.moveTo(128, y); g.quadraticCurveTo(128 + s * l * .6, y - l * .25, 128 + s * l, y - l * .72); g.stroke();
    }
  });
  const geo = new THREE.PlaneGeometry(1, 1.25, 1, 3); geo.translate(0, .55, 0);
  const pos = geo.attributes.position; for (let i = 0; i < pos.count; i++) pos.setZ(i, -.16 * pos.getY(i) ** 2);
  geo.computeVertexNormals();
  const N = 3600, m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ map: t, alphaTest: .4, side: THREE.DoubleSide, roughness: .85 }), N);
  const o = new THREE.Object3D(), c = new THREE.Color(), out = new THREE.Vector3(), up = new THREE.Vector3(), z = new THREE.Vector3(), x = new THREE.Vector3(), mm = new THREE.Matrix4();
  for (let i = 0; i < N; i++) {
    const y = H * (1 - Math.sqrt(Math.random())) * .985, a = rnd(0, 6.2832), r = coneR(y);
    const q = tierOf(y), depth = Math.random() ** .6, s = (.55 + r * .15) * rnd(.85, 1.2), rr = r * (.86 - q * .26) * (.72 + .28 * depth);
    out.set(Math.cos(a), -.42 + q * .5 + rnd(-.2, .2), Math.sin(a)).normalize(); // концом наружу и чуть вниз
    up.set(rnd(-.25, .25), 1, rnd(-.25, .25)).normalize();
    x.crossVectors(out, up).normalize(); z.crossVectors(x, out);
    mm.makeBasis(x, out, z); o.quaternion.setFromRotationMatrix(mm);
    o.position.set(Math.cos(a) * rr, BASE + y, Math.sin(a) * rr); o.scale.setScalar(s); o.updateMatrix();
    m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.setHSL(.42 + rnd(-.03, .02), .3, (.3 + .55 * depth) * (1 - q * .4) * rnd(.85, 1.15)));
  }
  tree.add(m);
}

// гирлянда
const uPx = { value: renderer.getPixelRatio() }, uT = { value: 0 }, uBoost = { value: 1 };
{
  const n = 420, p = new Float32Array(n * 3), col = new Float32Array(n * 3), ph = new Float32Array(n);
  const pal = ['#ffd27a', '#ffd27a', '#ff6a5e', '#ffe9c0', '#7fd6ff'].map(c => new THREE.Color(c));
  for (let i = 0; i < n; i++) {
    const t = Math.sqrt((i + .5) / n), y = H * (1 - t) * .97, a = 9 * 6.2832 * (1 - t), r = coneR(y) * 1.04 + .42;
    p.set([Math.cos(a) * r, BASE + y, Math.sin(a) * r], i * 3); pal[i % 5].toArray(col, i * 3); ph[i] = rnd(0, 6.28);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('ph', new THREE.BufferAttribute(ph, 1));
  tree.add(new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { t: uT, b: uBoost, m: { value: glowT }, px: uPx }, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float ph;uniform float t,px,b;varying vec3 c;void main(){float k=.55+.45*sin(t*1.7+ph);c=color*k*b;vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=px*(430.+260.*k)/-v.z;}',
    fragmentShader: 'uniform sampler2D m;varying vec3 c;void main(){float a=texture2D(m,gl_PointCoord).a;gl_FragColor=vec4(mix(c,vec3(1.),smoothstep(.6,1.,a))*a,1.);}',
  })));
}

// звезда
const star = new THREE.Group();
{
  const s = new THREE.Shape();
  for (let i = 0; i < 16; i++) { const r = i % 2 ? .3 : (i % 4 ? .52 : .82), a = i * Math.PI / 8 + Math.PI / 2; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const g = new THREE.ExtrudeGeometry(s, { depth: .1, bevelEnabled: true, bevelThickness: .13, bevelSize: .09, bevelSegments: 1 }); g.center();
  star.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#ffc34d', emissive: '#c67a10', emissiveIntensity: .9, roughness: .3, metalness: .35, flatShading: true })));
  const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, color: '#ffc861', blending: THREE.AdditiveBlending, depthWrite: false, opacity: .75 })); h.scale.setScalar(5.5); star.add(h);
  star.position.y = BASE + H + .45; scene.add(star);
}

// снежный холм и подарки
{
  const hill = new THREE.Mesh(new THREE.SphereGeometry(40, 64, 32), new THREE.MeshStandardMaterial({ color: '#86b0c8', roughness: 1 }));
  hill.scale.y = .16; hill.position.y = -6.5; scene.add(hill);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(17, 17), new THREE.MeshBasicMaterial({ map: glowT, color: '#ffb347', transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2; pool.position.y = .02; scene.add(pool);
  for (const [x, z, s, c, r] of [[-4.9, 2.3, 1.25, '#c92d43', '#ffe6b0'], [-3.6, 3.9, .85, '#e9f2f5', '#c92d43'], [4.8, 2.5, 1.3, '#1c6f86', '#ffc861'], [3.4, 4, .8, '#ffc861', '#c92d43'], [-6, 1.2, .75, '#2d8a5a', '#fff']]) {
    const b = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: c, roughness: .55 }), m2 = new THREE.MeshStandardMaterial({ color: r, roughness: .4 });
    const add = (geo, mat, y = 0, f) => { const o = new THREE.Mesh(geo, mat); o.position.y = y; f && f(o); b.add(o); };
    add(new THREE.BoxGeometry(1, .8, 1), m); add(new THREE.BoxGeometry(1.02, .82, .16), m2); add(new THREE.BoxGeometry(.16, .82, 1.02), m2);
    for (const k of [-1, 1]) add(new THREE.TorusGeometry(.15, .045, 8, 20), m2, .5, o => { o.position.x = k * .15; o.rotation.z = k * .4; });
    b.scale.setScalar(s); b.position.set(x, s * .4 - .1, z); b.rotation.y = rnd(-.6, .6); scene.add(b);
  }
}

// снег
const snow = (() => {
  const n = 900, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) p.set([rnd(-20, 20), rnd(0, 18), rnd(-14, 12)], i * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.Points(g, new THREE.PointsMaterial({ map: glowT, size: .2, transparent: true, opacity: .8, depthWrite: false })); m.frustumCulled = false; scene.add(m); return m;
})();

// ---------- шарики с лицами ----------
const balls = []; // {id,name,sprite,slot,state,...}
const RINGS = [['#ffe3a0', '#c98a1e'], ['#ff8a94', '#b51f38'], ['#ffffff', '#8fb2c4'], ['#8be0ad', '#1d7a4b']];
function ballTexture(img, i) {
  const t = tex(256, 288, (g) => {
    const [a, b] = RINGS[i % 4];
    const cap = g.createLinearGradient(104, 0, 152, 0); cap.addColorStop(0, '#a56c14'); cap.addColorStop(.45, '#ffe9ae'); cap.addColorStop(1, '#a56c14');
    g.strokeStyle = '#ffdf95'; g.lineWidth = 5; g.beginPath(); g.arc(128, 13, 9, 0, 7); g.stroke();
    g.fillStyle = cap; g.fillRect(104, 20, 48, 22);
    const r = g.createLinearGradient(40, 40, 220, 280); r.addColorStop(0, a); r.addColorStop(1, b);
    g.fillStyle = r; g.beginPath(); g.arc(128, 160, 126, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(128, 160, 111, 0, 7); g.clip();
    g.drawImage(img, 17, 49, 222, 222);
    const s = g.createRadialGradient(100, 120, 60, 128, 160, 116); s.addColorStop(.6, 'rgba(0,10,20,0)'); s.addColorStop(1, 'rgba(0,10,20,.42)'); g.fillStyle = s; g.fillRect(0, 40, 256, 248);
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.arc(128, 160, 97, 3.6, 4.35); g.stroke();
  });
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
// хвоя не должна закрывать лица: глубина шарика чуть сдвинута к зрителю
const liftDepth = sh => { sh.vertexShader = sh.vertexShader.replace('#include <logdepthbuf_vertex>', '#include <logdepthbuf_vertex>\n{ vec4 q = projectionMatrix * (mvPosition + vec4(0., 0., 1.7, 0.)); gl_Position.z = q.z / q.w * gl_Position.w; }'); };
let cap = 0, size = 1; const slots = [];
function layout(n) {
  // мало гостей — крупные шарики, много — мельче
  const c = [36, 80, 150, 240, 340, 500, 800, 1500].find(c => c >= n) || n;
  if (c === cap) return; cap = c; slots.length = 0;
  const area = Math.PI * R * Math.hypot(R, H); size = Math.min(1.75, Math.sqrt(area / c) * 1.32);
  const order = [];
  for (let i = 0; i < c; i++) {
    const t = Math.sqrt((i + 1.1) / (c + 1.4)), y = H * (1 - t) * .95 + .1, a = i * 2.399963, r = coneR(y) * 1.05 + .4 + size * .18;
    slots.push(new THREE.Vector3(Math.cos(a) * r, BASE + y, Math.sin(a) * r)); order.push(i);
  }
  let s = 7; for (let i = c - 1; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1);[order[i], order[j]] = [order[j], order[i]]; } // заполняем вразброс
  const sorted = order.map(i => slots[i]); slots.splice(0, slots.length, ...sorted);
}
layout(1);
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const hung = () => balls.filter(b => b.state !== 'gone').length;
const count = () => { $('#n').textContent = hung(); };
const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

async function makeBall(p, instant) {
  if (balls.some(b => b.id === p.id)) return;
  const b = { id: p.id, name: p.name, state: 'load', idx: balls.length }; balls.push(b);
  let img; try { img = p.img || await loadImg(await p.src); } catch { balls.splice(balls.indexOf(b), 1); return; }
  if (!balls.includes(b)) return;
  b.map = ballTexture(img, b.idx);
  b.sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: b.map, alphaTest: .5, fog: false })); b.sp.material.onBeforeCompile = liftDepth;
  b.sp.center.set(.5, .45); b.sp.visible = false; b.pos = new THREE.Vector3(); b.s = 0; b.sway = rnd(0, 6.28);
  tree.add(b.sp); layout(balls.length); count();
  if (instant) { b.state = 'hang'; b.pos.copy(slots[balls.indexOf(b)]); b.s = size; b.sp.visible = true; }
  else { b.state = 'queue'; p.first ? queue.unshift(b) : queue.push(b); }
}
function removeBall(id) {
  const i = balls.findIndex(b => b.id === id); if (i < 0) return;
  const [b] = balls.splice(i, 1); b.state = 'gone';
  if (b.sp) { tree.remove(b.sp); b.map.dispose(); b.sp.material.dispose(); }
  if (hero === b) { hero = null; who(''); }
  count();
}
const queue = []; let hero = null, nextFast = 0;
const who = s => { const w = $('#who'); if (s) w.textContent = s; w.classList.toggle('on', !!s); };
const heroPoint = () => v3.set(0, fit < 1 ? 1 : FINAL.on ? .15 : .35, -9).applyMatrix4(camera.matrixWorld); // перед камерой
function runQueue(now) {
  while (queue.length && queue[0].state === 'gone') queue.shift();
  if (FINAL.on || !queue.length) return;
  if (queue.length > 7 && now > nextFast) { // толпа: лишние летят сразу, без паузы
    const b = queue.splice(1, 1)[0]; b.state = 'fly'; b.t0 = now; b.dur = 1.3; b.sp.visible = true; b.sp.material.depthTest = false; b.sp.renderOrder = 5;
    b.from = v1.set(rnd(-7, 7), -3.6, -12).applyMatrix4(camera.matrixWorld).clone(); b.s0 = .9; nextFast = now + Math.max(.12, 1.6 / queue.length);
  }
  if (!hero) {
    hero = queue.shift(); hero.state = 'show'; hero.t0 = now; hero.hold = queue.length > 4 ? 1 : queue.length ? 1.7 : 2.8;
    hero.sp.visible = true; hero.sp.material.depthTest = false; hero.sp.renderOrder = 10; who(hero.name); chime();
  }
}
function stepBalls(now, dt) {
  tree.updateMatrixWorld(); camera.updateMatrixWorld();
  balls.forEach((b, i) => {
    if (!b.sp || b.state === 'queue') return;
    const slot = slots[i] || slots[0]; let rot = Math.sin(now * 1.1 + b.sway) * .05;
    if (b.state === 'hang') {
      b.pos.lerp(slot, 1 - Math.exp(-dt * 2.5)); b.s += (size - b.s) * (1 - Math.exp(-dt * 3)); b.sp.position.copy(b.pos);
      if (b.pop) { b.s = size * (1 + .35 * Math.max(0, b.pop)); b.pop -= dt * 2.2; if (b.pop <= 0) b.pop = 0; }
    } else if (b.state === 'show') {
      const t = now - b.t0, k = Math.min(1, t / .7);
      v2.copy(heroPoint()); b.sp.position.copy(tree.worldToLocal(v2)); b.s = Math.max(.01, back(k)) * 2.35 * fit; rot = (1 - k) * -.5 + Math.sin(t * 2) * .03;
      if (t > .7 + b.hold) { b.state = 'fly'; b.t0 = now; b.dur = 1.15; b.from = heroPoint().clone(); b.s0 = 2.35 * fit; hero = null; who(''); }
    } else if (b.state === 'fly') {
      const t = Math.min(1, (now - b.t0) / b.dur), k = ease(t);
      v2.copy(slot); tree.localToWorld(v2); v1.copy(b.from).lerp(v2, k); v1.y += Math.sin(Math.PI * t) * 1.2;
      b.sp.position.copy(tree.worldToLocal(v1)); b.s = b.s0 + (size - b.s0) * k; rot = Math.sin(t * Math.PI) * .5;
      // если место с обратной стороны, у самой ёлки прячемся за хвою
      if (t > .8) b.sp.material.depthTest = true;
      if (t === 1) { b.state = 'hang'; b.pos.copy(slot); b.pop = 1; b.sp.renderOrder = 0; tick(); }
    }
    b.sp.material.rotation = rot; b.sp.scale.set(b.s * .889, b.s, 1);
  });
}

// ---------- финал: каждое лицо крупно и салют ----------
const FW = 2400, fw = (() => {
  const g = new THREE.BufferGeometry(), d = { p: new Float32Array(FW * 3), c: new Float32Array(FW * 3), v: new Float32Array(FW * 3), life: new Float32Array(FW), base: new Float32Array(FW * 3), i: 0 };
  g.setAttribute('position', new THREE.BufferAttribute(d.p, 3)); g.setAttribute('color', new THREE.BufferAttribute(d.c, 3));
  const m = new THREE.Points(g, new THREE.PointsMaterial({ map: glowT, size: .95, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  m.frustumCulled = false; scene.add(m); return { ...d, m };
})();
let nextBoom = 0, nextFace = 0, faceI = 0, big = null;
function boom() {
  const x = rnd(-12, 12), y = rnd(7, 13), z = rnd(-12, -6), col = new THREE.Color(['#ffc861', '#ff5d6c', '#8fdcff', '#9ff0bd', '#ffffff'][Math.random() * 5 | 0]);
  for (let k = 0; k < 170; k++) {
    const i = fw.i = (fw.i + 1) % FW, a = rnd(0, 6.283), u = rnd(-1, 1), q = Math.sqrt(1 - u * u), s = rnd(5.5, 7.5);
    fw.p.set([x, y, z], i * 3); fw.v.set([Math.cos(a) * q * s, u * s, Math.sin(a) * q * s], i * 3); col.toArray(fw.base, i * 3); fw.life[i] = rnd(.75, 1);
  }
  thump();
}
function stepFireworks(dt) {
  for (let i = 0; i < FW; i++) {
    if (fw.life[i] <= 0) { fw.c[i * 3] = fw.c[i * 3 + 1] = fw.c[i * 3 + 2] = 0; continue; }
    fw.life[i] -= dt * .55; const k = 1.6 * Math.max(0, fw.life[i]) ** 1.1, dr = Math.exp(-dt * 1.5);
    for (let j = 0; j < 3; j++) { const n = i * 3 + j; fw.v[n] *= dr; fw.p[n] += fw.v[n] * dt; fw.c[n] = fw.base[n] * k; }
    fw.v[i * 3 + 1] -= dt * 1.1;
  }
  fw.m.geometry.attributes.position.needsUpdate = fw.m.geometry.attributes.color.needsUpdate = true;
}
function setFinale(on) {
  if (on === FINAL.on) return; FINAL.on = on; document.body.classList.toggle('finale', on); $('#dFin').textContent = on ? 'К ёлке' : 'Финал'; who('');
  if (hero) { hero.state = 'hang'; hero.sp.material.depthTest = true; hero.sp.renderOrder = 0; hero.pos.copy(hero.sp.position); hero = null; }
  const n = performance.now() / 1000; nextBoom = n + .3; nextFace = n + 2.2; faceI = 0;
  if (big) { scene.remove(big); big = null; }
  if (on) fanfare();
}
function stepFinale(now, dt) {
  FINAL.k += ((FINAL.on ? 1 : 0) - FINAL.k) * (1 - Math.exp(-dt * 2)); uBoost.value = 1 + FINAL.k * .7;
  if (!FINAL.on) return;
  if (now > nextBoom) { boom(); nextBoom = now + rnd(.35, 1.1); }
  const list = balls.filter(b => b.state === 'hang');
  if (now > nextFace && list.length) {
    const step = Math.max(1.1, Math.min(2.4, 240 / list.length)); // 100 лиц — 4 минуты, 300 — 5,5
    const b = list[faceI++ % list.length]; nextFace = now + step;
    if (!big) { big = new THREE.Sprite(new THREE.SpriteMaterial({ alphaTest: .5, depthTest: false, fog: false })); big.renderOrder = 20; scene.add(big); }
    big.material.map = b.map; big.material.needsUpdate = true; big.t0 = now; who(b.name);
  }
  if (big) { const k = .8 + .2 * back(Math.min(1, (now - big.t0) / .35)); big.position.copy(heroPoint()); big.scale.set(3 * .889 * k * fit, 3 * k * fit, 1); if (!balls.some(b => b.map === big.material.map)) { scene.remove(big); big = null; who(''); } }
}

// ---------- звук ----------
let ac, master, sound = false;
function audio(on) {
  if (on && !ac) { ac = new AudioContext(); master = ac.createGain(); master.gain.value = .35; master.connect(ac.destination); }
  sound = on; if (ac) on ? ac.resume() : ac.suspend(); $('#snd').textContent = on ? 'Звук включён' : 'Звук выключен'; $('#dSnd').textContent = on ? 'Выключить звук' : 'Включить звук'; hint();
}
function note(f, at = 0, len = 1.4, vol = .5) {
  if (!sound) return; const t = ac.currentTime + at;
  for (const [m, v] of [[1, 1], [2.76, .35], [5.4, .12]]) {
    const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f * m; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * v, t + .005); g.gain.exponentialRampToValueAtTime(.0001, t + len / Math.sqrt(m));
    o.connect(g).connect(master); o.start(t); o.stop(t + len);
  }
}
const SC = [523.25, 587.33, 659.25, 783.99, 880]; let sc = 0;
const chime = () => { const b = SC[sc++ % 5]; note(b); note(b * 1.5, .11); note(b * 2, .22, 1.8); };
const tick = () => note(1568, 0, .5, .16);
const fanfare = () => [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5].forEach((f, i) => note(f, i * .16, 2, .5));
function thump() {
  if (!sound) return; const t = ac.currentTime, n = ac.sampleRate * .7 | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 4;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = 'lowpass'; f.frequency.value = 520; g.gain.value = .9; s.connect(f).connect(g).connect(master); s.start(t);
}

// ---------- управление ----------
let hintT; function hint() { $('#hint').classList.remove('off'); document.body.style.cursor = ''; clearTimeout(hintT); hintT = setTimeout(() => { $('#hint').classList.add('off'); document.body.style.cursor = 'none'; }, 5000); }
hint(); addEventListener('mousemove', hint);
addEventListener('pointerdown', () => { if (!ac && !SHOW) audio(true); });
addEventListener('keydown', e => {
  if (e.repeat) return;
  if (e.code === 'KeyF') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  if (e.code === 'KeyS') audio(!sound);
  if (e.code === 'Space') { e.preventDefault(); setFinale(!FINAL.on); }
  if (e.code === 'Escape') setFinale(false);
});

// ---------- данные ----------
let curQR = null;
function applyState(s) {
  $('#title').textContent = s.title;
  const pending = s.tunnel === 'starting' || s.tunnel === 'retry', u = pending ? '' : s.url;
  if (u === curQR) return; curQR = u;
  if (!u) { $('#qr').textContent = 'QR-код появится через несколько секунд'; return; }
  const q = qrcode(0, 'M'); q.addData(u); q.make(); $('#qr').innerHTML = q.createSvgTag({ scalable: true, margin: 0 });
}
let evId = '';
async function sync(first) {
  const s = await api.state(); applyState(s);
  if (s.id !== evId) { [...balls].forEach(b => removeBall(b.id)); queue.length = 0; cap = 0; layout(1); evId = s.id; first = true; }
  const ok = s.photos.filter(p => p.status === 'ok'), ids = new Set(ok.map(p => p.id));
  if (DEMO === null) { balls.filter(b => !ids.has(b.id)).forEach(b => removeBall(b.id)); for (const p of ok) onPhoto(p, first); }
}
function onPhoto(p, instant) { if (DEMO !== null && !SHOW) return; p.status === 'ok' ? makeBall({ ...p, src: api.photo(p.id), first: SHOW }, instant) : removeBall(p.id); }
api.connect({
  hello: () => sync(!evId), // после обрыва связи догоняем пропущенное
  reset: () => sync(true), state: applyState, photo: p => onPhoto(p), command: c => setFinale(c.cmd === 'finale'),
});
if (SHOW) {
  document.body.classList.add('demo'); $('#demo').hidden = false;
  $('#how').firstChild.textContent = 'Попробуйте: повесьте своё селфи на ёлку';
  $('#how span').textContent = 'Байқап көріңіз: селфиіңізді шыршаға іліңіз';
  $('#dFin').onclick = e => { setFinale(!FINAL.on); e.target.blur(); };
  $('#dSnd').onclick = e => { audio(!sound); e.target.blur(); };
  const box = $('#guest');
  $('#dMe').onclick = async () => { setFinale(false); box.querySelector('iframe').src = (await api.state()).url; box.showModal(); };
  $('#gClose').onclick = () => box.close();
  box.onclose = () => { box.querySelector('iframe').src = 'about:blank'; };
  addEventListener('message', e => { if (e.origin === location.origin && e.data === 'elka-done') setTimeout(() => box.close(), 700); });
} else if (WEB) {
  const awake = () => navigator.wakeLock?.request('screen').catch(() => { }); awake(); // экран не гаснет во время праздника
  document.addEventListener('visibilitychange', () => { if (!document.hidden) awake(); });
}

if (DEMO !== null) {
  const { demoFace, NAMES } = await import('./demo.js');
  const total = Math.min(600, +DEMO || 300); let i = 0;
  const add = () => { if (i >= total) return; makeBall({ id: 'd' + i, name: NAMES[i % NAMES.length], img: demoFace(i) }); i++; setTimeout(add, i < 4 ? 3600 : Math.max(90, 900 - i * 12)); };
  setTimeout(add, 800);
}

// ---------- кадр ----------
let last = performance.now() / 1000, spin = 0, slow = 0, frames = 0, tF = last;
renderer.setAnimationLoop(() => {
  const now = performance.now() / 1000, dt = Math.min(.05, now - last); last = now; uT.value = now;
  if (++frames && now - tF > 2) { // слабый ноутбук: снижаем чёткость, а не плавность
    const fps = frames / (now - tF); frames = 0; tF = now; slow = fps < 40 ? slow + 1 : 0;
    const pr = renderer.getPixelRatio(); if (slow >= 2 && pr > 1 && !document.hidden) { renderer.setPixelRatio(Math.max(1, pr * .8)); uPx.value = renderer.getPixelRatio(); resize(); slow = 0; }
  }
  spin += dt * (.13 + FINAL.k * .22); tree.rotation.y = spin; star.children[0].rotation.y = Math.sin(now * .6) * .5;
  const wide = camera.aspect, far = wide < 1 ? Math.max(1.42, .68 / wide) : 1, d = (27.5 - FINAL.k * 1.5) * far; scene.fog.near = 22 * far; scene.fog.far = 60 * far;
  camera.position.set(Math.sin(now * .1) * .7, 6.3, d); camera.lookAt(0, wide < 1 ? 2.6 : 5.75, 0);
  const shift = (1 - FINAL.k) * innerWidth * .165; camera.setViewOffset(innerWidth, innerHeight, wide > 1 ? shift : 0, 0, innerWidth, innerHeight);
  const p = snow.geometry.attributes.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i) - dt * (.5 + (i % 7) * .09); if (y < 0) y = 18; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(now * .7 + i) * dt * .15); } p.needsUpdate = true;
  runQueue(now); stepBalls(now, dt); stepFinale(now, dt); stepFireworks(dt);
  renderer.render(scene, camera);
});
window.__elka = { balls, queue, slots, renderer, setFinale, get size() { return size; } };
