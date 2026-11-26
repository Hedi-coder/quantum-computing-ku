import * as THREE from './vendor/three.module.js';
import S from './strings.ckb.js';
import { canvas, scene, glowScene, camera, controls, mount, render, toScreen, flyTo, jumpTo, stepFlight, v3, lerp, ease, clamp, M, mesh } from './core.js';
import * as MC from './machine.js';
import { blochSphere, ampBars, plinth, glow } from './heroes.js';
import * as Q from './sim.js';

{
document.documentElement.lang = S.lang; document.documentElement.dir = S.dir;
document.title = S.site;
const $ = (sel, el = document) => el.querySelector(sel);
const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const app = $('#app');
// Sorani pages: keep maths left-to-right inside right-to-left sentences, so (1, 0) never reads as (0 ,1).
if (S.dir === 'rtl') {
  const RUN = /[0-9A-Za-zα-ωθφψ|⟩⟨()\[\]√·.,+\-−=²ⁿ%°×↔→±_/? ]+/g, HAS = /[0-9α-ωθφψ|]/, SKIP = new Set(['BDI', 'SCRIPT', 'STYLE', 'TEXTAREA', 'OPTION']);
  const fix = node => {
    const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, { acceptNode: t => { for (let p = t.parentNode; p && p !== node.parentNode; p = p.parentNode) { if (SKIP.has(p.nodeName) || p.namespaceURI === 'http://www.w3.org/2000/svg' || (p.classList && (p.classList.contains('math') || p.classList.contains('mat')))) return NodeFilter.FILTER_REJECT; } return HAS.test(t.data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT; } });
    const list = []; while (w.nextNode()) list.push(w.currentNode);
    for (const t of list) {
      const f = document.createDocumentFragment(); let last = 0, any = false;
      t.data.replace(RUN, (m, i) => { const core = m.replace(/^ +/, '').replace(/[ .,:;]+$/, ''); if (!HAS.test(core)) return m; const st = i + m.indexOf(core); f.append(t.data.slice(last, st)); const b = document.createElement('bdi'); b.dir = 'ltr'; b.textContent = core; f.append(b); last = st + core.length; any = true; return m; });
      if (any) { f.append(t.data.slice(last)); t.replaceWith(f); }
    }
  };
  const mo = new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') { if (m.target.parentNode && m.target.parentNode.nodeName !== 'BDI') fix(m.target.parentNode); } else m.addedNodes.forEach(n => { if (n.nodeType === 1 && n.nodeName !== 'BDI') fix(n); else if (n.nodeType === 3 && n.parentNode && n.parentNode.nodeName !== 'BDI') fix(n.parentNode); }); } });
  mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  fix(document.body);
}
$('#brand').textContent = S.site;
$('#toplinks').innerHTML = `<a href="#home">${esc(S.nav.home)}</a>` + S.lessons.map((l, i) => `<a href="#lesson-${i + 1}" title="${esc(l.title)}">${i + 1}</a>`).join('');
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
const pct = x => Math.round(x * 100) + '%';
const f2 = x => (Math.abs(x) < 0.005 ? 0 : x).toFixed(2);

// ---------- scene groups ----------
MC.machine.visible = false;
const studio = new THREE.Group(); scene.add(studio); studio.add(plinth(1.25, 0.16)); studio.visible = false;
const glowOwners = new Map();
function owned(key, fn) { const before = new Set(glowScene.children); const r = fn(); glowScene.children.forEach(c => { if (!before.has(c)) c.userData.owner = key; }); return r; }
function showGlows(key) { glowScene.children.forEach(c => { c.visible = !c.userData.owner || c.userData.owner === key; }); MC.qubitGlows.forEach(g => g.visible = key === 'm'); }
function makeBloch(key, root, cy = 1.5, x = 0, R = 0.95) {
  return owned(key, () => {
    const b = blochSphere(R); const g = new THREE.Group(); scene.remove(b.group); g.add(b.group); b.group.position.set(x, cy, 0);
    const stem = mesh(new THREE.CylinderGeometry(0.03, 0.04, cy - R - 0.16, 24), M.steel()); stem.position.set(x, 0.16 + (cy - R - 0.16) / 2, 0); g.add(stem);
    const col = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 32), M.gold()); col.position.set(x, cy - R - 0.02, 0); g.add(col);
    root.add(g); g.updateMatrixWorld(true); return b;
  });
}
function makeBars(key, root, n, y = 0.21, spacing = 0.56) { return owned(key, () => { const b = ampBars(n, spacing); b.group.position.y = y; root.add(b.group); b.group.updateMatrixWorld(true); return b; }); }
// show a Bloch vector (physics x,y,z) on a sphere api
function showVec(sp, r) { const len = Math.hypot(...r); const th = Math.acos(clamp(r[2] / (len || 1), -1, 1)); const ph = Math.atan2(r[1], r[0]); sp.set(len < 1e-3 ? 0 : th, ph, Math.max(0.001, len)); }
const local = r => v3(r[0], r[2], r[1]);

// a single qubit with animated rotations, shown on a sphere
function qubit(sp) {
  const q = { s: [Q.c(1), Q.c(0)], shown: null, anim: null, trail: [] };
  q.rotate = (n, th, final, dur = 0.9) => { q.anim = { s0: q.s, n, th, t0: performance.now(), d: dur * 1000, final }; q.trail = []; };
  q.setState = s => { q.anim = null; q.s = s; q.trail = []; };
  q.frame = () => {
    let s = q.s;
    if (q.anim) { const k = ease((performance.now() - q.anim.t0) / q.anim.d); s = Q.apply1(q.anim.s0, Q.rotN(q.anim.n, q.anim.th * k)); q.trail.push(local(Q.bloch1(s)));
      if (k >= 1) { q.s = q.anim.final || s; s = q.s; q.anim = null; } }
    q.shown = s; showVec(sp, Q.bloch1(s)); sp.setTrail(q.trail.length > 1 ? q.trail : null); sp.tip.material.opacity = 0.9;
    return s;
  };
  return q;
}
const AX = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1], H: [Math.SQRT1_2, 0, Math.SQRT1_2] };

// ---------- shared UI pieces ----------
const histHTML = (labels, counts, hot = -1) => { const n = counts.reduce((a, b) => a + b, 0) || 1; return `<div class="hist">${labels.map((l, i) => `<div class="hb${i === hot ? ' hot' : ''}"><span>${l}</span><span class="bar"><b style="width:${(counts[i] / n * 100).toFixed(1)}%"></b></span><span>${counts[i]}</span></div>`).join('')}</div>`; };
function runShots(state, n, seed = Date.now() % 100000) { const r = Q.rng(seed), c = state.map(() => 0); for (let i = 0; i < n; i++) c[Q.sample(state, r())]++; return c; }
const fmtState = s => { const t = Q.tidy(s); const parts = []; t.forEach((a, i) => { const m = Math.sqrt(Q.abs2(a)); if (m < 0.005) return; const lab = s.length === 2 ? `|${i}⟩` : `|${i.toString(2).padStart(2, '0')}⟩`; const re = a[0], im = a[1]; let co; if (Math.abs(im) < 0.005) co = f2(re); else if (Math.abs(re) < 0.005) co = f2(im) + 'i'; else co = `(${f2(re)}${im < 0 ? '−' : '+'}${f2(Math.abs(im))}i)`; parts.push((co === '1.00' ? '' : co) + lab); }); return parts.join(' + ').replace(/\+ -/g, '− ') || '0'; };

// ---------- lessons ----------
const L = [];
const LB4 = ['00', '01', '10', '11'];
const near = (a, b, e = 0.02) => Math.abs(a - b) <= e;
const fC = a => { const re = Math.abs(a[0]) < 0.005 ? 0 : a[0], im = Math.abs(a[1]) < 0.005 ? 0 : a[1]; if (!im) return re.toFixed(2); if (!re) return (im === 1 ? '' : im === -1 ? '−' : im.toFixed(2)) + 'i'; return `${re.toFixed(2)}${im < 0 ? '−' : '+'}${Math.abs(im).toFixed(2)}i`; };
const col = v => `<span class="mat">${v.map(x => `<span>${typeof x === 'string' ? x : fC(x)}</span>`).join('')}</span>`;
const mat2 = U => `<span class="mat m2">${[U[0][0], U[0][1], U[1][0], U[1][1]].map(x => `<span>${fC(x)}</span>`).join('')}</span>`;

// a light bulb that can glow
function bulb(key, root, x, y) {
  const g = new THREE.Group(); g.position.set(x, y, 0); root.add(g);
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.06, transparent: true, opacity: 0.32, emissive: 0xFFB54D, emissiveIntensity: 0, clearcoat: 1 });
  g.add(mesh(new THREE.SphereGeometry(0.2, 48, 32), glass, false));
  const neck = mesh(new THREE.CylinderGeometry(0.085, 0.12, 0.12, 32), glass, false); neck.position.y = -0.19; g.add(neck);
  const base = mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.15, 32), M.steel()); base.position.y = -0.31; g.add(base);
  for (let k = 0; k < 3; k++) { const r = mesh(new THREE.TorusGeometry(0.09, 0.008, 8, 32), M.steelDark()); r.rotation.x = Math.PI / 2; r.position.y = -0.27 - k * 0.035; g.add(r); }
  const tip = mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.03, 16), M.black()); tip.position.y = -0.4; g.add(tip);
  const filM = new THREE.MeshStandardMaterial({ color: 0x8a5a2a, emissive: 0xffa040, emissiveIntensity: 0 });
  const fil = mesh(new THREE.TorusGeometry(0.05, 0.006, 8, 32, Math.PI), filM, false); fil.rotation.z = Math.PI; fil.position.y = 0.0; g.add(fil);
  [[-0.05, 1], [0.05, 1]].forEach(([dx]) => { const w = mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.2, 6), M.steelDark(), false); w.position.set(dx, -0.1, 0); g.add(w); });
  const light = new THREE.PointLight(0xffc070, 0, 3.2, 1.6); g.add(light);
  const gl = owned(key, () => glow(1.0));
  return { g, set(l) { glass.emissiveIntensity = 1.4 * l; glass.opacity = 0.32 + 0.5 * l; filM.emissiveIntensity = 3 * l; light.intensity = 5 * l; gl.material.opacity = 0.85 * l; g.getWorldPosition(gl.position); } };
}

// 1 — qubits: the classical bulb and the quantum bulb
L[1] = (() => {
  const T = S.lessons[0].ctl;
  const x = { key: 'l1', root: new THREE.Group(), bit: 0, th: 0, flips: 0, sawUp: false, sawDown: false, looks: 0, on: 0, last: null, flashT: -9 };
  scene.add(x.root); x.root.visible = false;
  // classical lamp
  const pole = mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.75, 16), M.steel()); pole.position.set(-0.7, 0.17 + 0.375, 0); x.root.add(pole);
  const cb = bulb('l1', x.root, -0.7, 1.33);
  const sw = new THREE.Group(); sw.position.set(-0.15, 0.3, 0.65); x.root.add(sw);
  sw.add(mesh(new THREE.BoxGeometry(0.24, 0.3, 0.08), M.white()));
  const plate = mesh(new THREE.BoxGeometry(0.1, 0.16, 0.02), M.steel()); plate.position.z = 0.045; sw.add(plate);
  const lever = mesh(new THREE.BoxGeometry(0.04, 0.12, 0.04), M.black()); lever.position.z = 0.07; sw.add(lever);
  const cable = new THREE.CatmullRomCurve3([v3(-0.15, 0.17, 0.6), v3(-0.4, 0.17, 0.5), v3(-0.62, 0.17, 0.15), v3(-0.7, 0.2, 0.03)]);
  x.root.add(mesh(new THREE.TubeGeometry(cable, 32, 0.012, 8), M.black(), false));
  // quantum lamp: the dial is a small globe under the bulb
  const sp = makeBloch('l1', x.root, 0.62, 0.7, 0.34);
  const qb = bulb('l1', x.root, 0.7, 1.35);
  x.enter = () => { jumpTo(v3(1.9, 1.9, 4.8), v3(-0.25, 0.85, 0)); controls.minDistance = 2; controls.maxDistance = 12; Object.assign(x, { bit: 0, th: 0, flips: 0, sawUp: false, sawDown: false, looks: 0, on: 0, last: null }); };
  x.panel = () => `<div class="box"><h3>${esc(S.lessons[0].labels.bit)}</h3><div class="btns"><button class="btn primary" data-act="flip">${esc(T.flip)}</button></div></div>
    <div class="box"><h3>${esc(S.lessons[0].labels.qubit)}</h3><div class="row"><span>${esc(T.dial)}</span><input type="range" min="0" max="180" step="1" value="0" data-in="th" aria-label="dial"><output id="tho">0°</output></div><div class="btns"><button class="btn primary" data-act="look">${esc(T.look)}</button><button class="btn" data-act="look100">${esc(T.look100)}</button><button class="btn" data-act="reset">${esc(S.ui.reset)}</button></div><div id="hist" style="margin-top:12px"></div></div>`;
  const hist = () => { const h = $('#hist'); if (h) h.innerHTML = x.looks ? histHTML([T.off, T.on], [x.looks - x.on, x.on]) : ''; };
  x.input = (k, v) => { x.th = +v; $('#tho').textContent = x.th + '°'; if (x.th < 8) x.sawUp = true; if (x.th > 172) x.sawDown = true; x.last = null; x.looks = 0; x.on = 0; hist(); };
  x.act = a => {
    const p1 = Math.sin(x.th * Math.PI / 360) ** 2;
    if (a === 'flip') { x.bit ^= 1; x.flips++; }
    if (a === 'look') { x.last = Math.random() < p1 ? 1 : 0; x.looks++; x.on += x.last; x.flashT = performance.now(); hist(); }
    if (a === 'look100') { for (let i = 0; i < 100; i++) { const o = Math.random() < p1 ? 1 : 0; x.on += o; x.last = o; } x.looks += 100; x.flashT = performance.now(); hist(); }
    if (a === 'reset') { x.looks = 0; x.on = 0; x.last = null; hist(); }
  };
  x.frame = () => {
    lever.rotation.x = lerp(lever.rotation.x, x.bit ? -0.5 : 0.5, 0.25);
    cb.set(x.bit);
    const since = (performance.now() - x.flashT) / 1000;
    qb.set(x.last === null ? 0 : x.last * (since < 1.6 ? 1 : 0.55));
    sp.set(x.th * Math.PI / 180, 0); sp.setTrail(null); sp.tip.material.opacity = 0.9;
    const p1 = Math.sin(x.th * Math.PI / 360) ** 2;
    return [x.bit ? T.on : T.off, x.last === null ? T.unknown : (x.last ? T.on : T.off), pct(p1), `${x.on} / ${x.looks - x.on}`];
  };
  x.done = [() => x.flips >= 2, () => x.sawUp && x.sawDown, () => near(x.th, 90, 8) && x.looks >= 3, () => x.looks >= 100];
  x.labels = () => [{ p: v3(-0.7, 1.7, 0), text: S.lessons[0].labels.bit }, { p: v3(0.7, 1.72, 0), text: S.lessons[0].labels.qubit }, { p: sp.point(0, 0, 1.35), text: '0 · ' + T.off, small: 1 }, { p: sp.point(Math.PI, 0, 1.35), text: '1 · ' + T.on, small: 1 }];
  return x;
})();

// 2 — writing a qubit down, shown on the Bloch sphere
L[2] = (() => {
  const T = S.lessons[1].ctl;
  const x = { key: 'l2', root: new THREE.Group(), a: 1, b: 0, shown: [1, 0], wasBad: false, fixed: false };
  scene.add(x.root); x.root.visible = false;
  const sp = makeBloch('l2', x.root);
  const arrowMats = []; sp.arrow.traverse(n => { if (n.material) arrowMats.push(n.material); });
  const good = new THREE.Color(0xD48A5C), bad = new THREE.Color(0xD1344B);
  x.enter = () => { jumpTo(v3(3.6, 2.6, 6.0), v3(-0.5, 1.4, 0)); controls.minDistance = 2.2; controls.maxDistance = 14; Object.assign(x, { a: 1, b: 0, wasBad: false, fixed: false }); };
  x.panel = () => `<div class="box"><h3>${esc(S.ui.controls)}</h3><div class="row"><span>α</span><input type="range" min="0" max="1" step="0.01" value="1" data-in="a" aria-label="alpha"><output id="ao">1.00</output></div><div class="row"><span>β</span><input type="range" min="0" max="1" step="0.01" value="0" data-in="b" aria-label="beta"><output id="bo">0.00</output></div><div class="btns"><button class="btn" data-act="zero">${esc(T.zero)}</button><button class="btn" data-act="one">${esc(T.one)}</button><button class="btn red" data-act="norm">${esc(T.norm)}</button></div></div>
    <div class="box"><h3>${esc(S.ui.lab)}</h3><div id="math" class="math"></div><p class="note">${esc(T.note)}</p></div>`;
  const sync = () => { const ia = $('[data-in=a]'), ib = $('[data-in=b]'); if (ia) { ia.value = x.a; ib.value = x.b; $('#ao').textContent = x.a.toFixed(2); $('#bo').textContent = x.b.toFixed(2); } };
  x.input = (k, v) => { x[k] = +v; sync(); };
  x.act = a => { if (a === 'zero') { x.a = 1; x.b = 0; } if (a === 'one') { x.a = 0; x.b = 1; } if (a === 'norm') { const n = Math.hypot(x.a, x.b) || 1; if (x.wasBad) x.fixed = true; x.a = +(x.a / n).toFixed(2); x.b = +(x.b / n).toFixed(2); if (!x.a && !x.b) x.a = 1; } sync(); };
  x.frame = () => {
    const s = x.a * x.a + x.b * x.b, ok = Math.abs(s - 1) < 0.02;
    if (x.a > 0.95 && x.b > 0.95) x.wasBad = true;
    x.shown = x.shown.map((v, i) => lerp(v, [x.a, x.b][i], 0.18));
    const len = Math.hypot(...x.shown), th = 2 * Math.atan2(x.shown[1], x.shown[0]);
    sp.set(th, 0, Math.max(0.02, len)); sp.setTrail(null); sp.tip.material.opacity = 0.9;
    arrowMats.forEach(m => m.color.lerp(ok ? good : bad, 0.2));
    const m = $('#math'); if (m) { const html = `<div>|ψ⟩ = ${x.a.toFixed(2)} ${col(['1', '0'])} + ${x.b.toFixed(2)} ${col(['0', '1'])} = ${col([x.a.toFixed(2), x.b.toFixed(2)])}</div><div>α² + β² = ${(x.a * x.a).toFixed(2)} + ${(x.b * x.b).toFixed(2)} = <b style="color:${ok ? '#1e7d4f' : 'var(--red)'}">${s.toFixed(2)}</b> · ${ok ? esc(T.valid) : esc(T.invalid)}</div><div>θ = 2·atan(β/α) = ${Math.round(th * 180 / Math.PI)}°</div>`; if (m.dataset.h !== html) { m.innerHTML = html; m.dataset.h = html; } }
    return [x.a.toFixed(2), x.b.toFixed(2), s.toFixed(2), ok ? T.valid : T.invalid];
  };
  x.done = [() => near(x.a, 1) && near(x.b, 0), () => near(x.a, 0) && near(x.b, 1), () => near(x.a, 0.6) && near(x.b, 0.8), () => x.fixed];
  x.labels = () => { const len = Math.hypot(...x.shown), th = 2 * Math.atan2(x.shown[1], x.shown[0]); return [{ p: sp.point(0, 0, 1.15), text: '|0⟩' }, { p: sp.point(Math.PI, 0, 1.15), text: '|1⟩' }, ...(th > 0.25 && th < Math.PI - 0.25 ? [{ p: sp.point(th, 0, Math.max(0.3, len) + 0.18), text: `(${x.a.toFixed(2)}, ${x.b.toFixed(2)})`, small: 1 }] : [])]; };
  return x;
})();

// 3 — the double-slit lab
L[3] = (() => {
  const T = S.lessons[2].ctl, PT = S.lessons[2].patterns;
  const x = { key: 'l3', root: new THREE.Group(), noPlinth: true, p: 'ball', slits: 1, det: false, hits: [], fly: [], queue: 0, nextShot: 0, waves: false, waveT: 0, stepIdx: 0 };
  scene.add(x.root); x.root.visible = false;
  const SX = -2.2, CX = 2.2, Y0 = 0.0, WH = 0.9, LAM = 0.085, K = 2 * Math.PI / LAM;
  const bench = mesh(new THREE.BoxGeometry(5.4, 0.1, 2.7), M.white()); bench.position.y = Y0 - 0.05; x.root.add(bench);
  const edge = mesh(new THREE.BoxGeometry(5.42, 0.02, 2.72), M.gold()); edge.position.y = Y0 - 0.11; x.root.add(edge);
  // source
  const src = new THREE.Group(); src.position.set(SX, Y0, 0); x.root.add(src);
  const barrel = mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.5, 32), M.black()); barrel.rotation.z = -Math.PI / 2; barrel.position.set(0.1, 0.42, 0); src.add(barrel);
  const ring = mesh(new THREE.TorusGeometry(0.095, 0.012, 8, 32), M.gold()); ring.rotation.y = Math.PI / 2; ring.position.set(0.35, 0.42, 0); src.add(ring);
  const stand = mesh(new THREE.BoxGeometry(0.34, 0.36, 0.3), M.steel()); stand.position.set(0.0, 0.18, 0); src.add(stand);
  // wall, rebuilt when the slit count changes
  const wall = new THREE.Group(); x.root.add(wall);
  const slitZ = () => x.slits === 2 ? [-0.22, 0.22] : [0];
  const slitW = () => x.slits === 2 ? 0.08 : 0.12;
  function buildWall() {
    wall.clear(); const w = slitW(); const edges = [-1.25]; slitZ().forEach(z => edges.push(z - w / 2, z + w / 2)); edges.push(1.25);
    for (let i = 0; i < edges.length; i += 2) { const a = edges[i], b = edges[i + 1]; const m = mesh(new THREE.BoxGeometry(0.06, WH, b - a), M.steel()); m.position.set(0, Y0 + WH / 2, (a + b) / 2); wall.add(m); }
    const top = mesh(new THREE.BoxGeometry(0.08, 0.04, 2.5), M.gold()); top.position.set(0, Y0 + WH + 0.02, 0); wall.add(top);
  }
  buildWall();
  // screen
  const scr = mesh(new THREE.BoxGeometry(0.06, WH, 2.4), M.white()); scr.position.set(CX, Y0 + WH / 2, 0); x.root.add(scr);
  const sFrame = mesh(new THREE.BoxGeometry(0.08, 0.04, 2.44), M.gold()); sFrame.position.set(CX, Y0 + WH + 0.02, 0); x.root.add(sFrame);
  const MAXH = 3000;
  const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.021, 12), new THREE.MeshBasicMaterial({ color: 0xD1344B }), MAXH); dots.count = 0; x.root.add(dots);
  const dum = new THREE.Object3D();
  // intensity strip for waves
  const stripC = document.createElement('canvas'); stripC.width = 256; stripC.height = 1; const stripT = new THREE.CanvasTexture(stripC);
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(2.4, WH * 0.9), new THREE.MeshBasicMaterial({ map: stripT, transparent: true, opacity: 0 })); strip.rotation.y = -Math.PI / 2; strip.position.set(CX - 0.032, Y0 + WH / 2, 0); x.root.add(strip);
  // detector above the slits
  const det = new THREE.Group(); det.position.set(0.18, Y0 + WH + 0.12, 0); x.root.add(det);
  det.add(mesh(new THREE.BoxGeometry(0.2, 0.12, 0.3), M.black()));
  const lens = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 20), M.blue()); lens.position.set(0, -0.08, 0); det.add(lens);
  const led = owned('l3', () => glow(0.35));
  // water surface
  const WG = new THREE.PlaneGeometry(4.4, 2.4, 200, 110); WG.rotateX(-Math.PI / 2);
  const wcols = new Float32Array(WG.attributes.position.count * 3); WG.setAttribute('color', new THREE.BufferAttribute(wcols, 3));
  const water = new THREE.Mesh(WG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.0, transparent: true, opacity: 0.92 })); water.position.y = Y0 + 0.2; x.root.add(water);
  const base0 = WG.attributes.position.array.slice();
  // projectiles
  const ballMat = M.copper(), eMat = new THREE.MeshStandardMaterial({ color: 0x9fd0ff, emissive: 0x3f8bff, emissiveIntensity: 2 });
  const pool = []; for (let i = 0; i < 40; i++) { const m = mesh(new THREE.SphereGeometry(0.04, 20, 14), ballMat, false); m.visible = false; x.root.add(m); pool.push(m); }
  const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const pdfI = z => { let re = 0, im = 0; slitZ().forEach(sz => { const r = Math.hypot(CX, z - sz); re += Math.cos(K * r) / Math.sqrt(r); im += Math.sin(K * r) / Math.sqrt(r); }); const env = Math.exp(-Math.pow(z / (x.slits === 2 ? 0.95 : 0.55), 2)); return (re * re + im * im) * env; };
  const sampleI = () => { const max = x.slits === 2 ? 1.1 * 4 / 2.2 : 1.1 / 2.2; for (let i = 0; i < 500; i++) { const z = (Math.random() * 2 - 1) * 1.15; if (Math.random() * max < pdfI(z)) return z; } return 0; };
  function landing() {
    const zs = slitZ(), s = zs[Math.floor(Math.random() * zs.length)];
    if (x.p === 'ball' || x.det || x.slits === 1 && x.p === 'electron') { const z = (x.p === 'ball' ? 2 * s : 2 * s) + gauss() * (x.p === 'ball' ? 0.08 : (x.slits === 1 ? 0.22 : 0.13)); return { z: Math.max(-1.15, Math.min(1.15, z)), s }; }
    return { z: sampleI(), s: null };
  }
  function fire() {
    const m = pool.find(p => !p.visible); if (!m) return;
    const L2 = landing(); const y = Y0 + 0.2 + Math.random() * 0.55;
    m.material = x.p === 'ball' ? ballMat : eMat; m.scale.setScalar(x.p === 'ball' ? 1 : 0.6); m.visible = true;
    x.fly.push({ m, t0: performance.now(), z: L2.z, y, s: L2.s, kind: x.p });
  }
  function addHit(z, y) { if (x.hits.length >= MAXH) return; x.hits.push([z, y]); dum.position.set(CX - 0.033, y, z); dum.rotation.set(0, -Math.PI / 2, 0); dum.updateMatrix(); dots.setMatrixAt(x.hits.length - 1, dum.matrix); dots.count = x.hits.length; dots.instanceMatrix.needsUpdate = true; }
  function clear() { x.hits = []; dots.count = 0; x.fly.forEach(f => f.m.visible = false); x.fly = []; x.queue = 0; }
  function setMode(o) { const ch = (o.slits !== undefined && o.slits !== x.slits); Object.assign(x, o); if (ch) buildWall(); clear(); if (x.p !== 'wave') x.waves = false; x.waveT = 0; refresh(); }
  function drawStrip() { const g = stripC.getContext('2d'); const img = g.createImageData(256, 1); let mx = 0; const v = []; for (let i = 0; i < 256; i++) { const z = (i / 255 * 2 - 1) * 1.2; const I = pdfI(-z); v.push(I); mx = Math.max(mx, I); } v.forEach((I, i) => { const k = I / mx; img.data[i * 4] = 40 + 30 * (1 - k); img.data[i * 4 + 1] = 90 + 60 * (1 - k); img.data[i * 4 + 2] = 200; img.data[i * 4 + 3] = 255 * k; }); g.putImageData(img, 0, 0); stripT.needsUpdate = true; }
  function refresh() {
    const p = $('.panel'); if (!p) return;
    p.querySelectorAll('[data-act=p]').forEach(b => b.classList.toggle('on', b.dataset.v === x.p));
    p.querySelectorAll('[data-act=s]').forEach(b => b.classList.toggle('on', +b.dataset.v === x.slits));
    const d = $('#detBtn'); if (d) { d.classList.toggle('on', x.det); { const v = x.det ? T.detOn : T.detOff; d.textContent = v.includes(S.lessons[2].ctl.det) ? v : `${S.lessons[2].ctl.det}: ${v}`; } }
    const acts = $('#acts'); if (acts) acts.innerHTML = x.p === 'wave' ? `<button class="btn primary" data-act="waves">${esc(x.waves ? T.stopWaves : T.waves)}</button>` : `<button class="btn primary" data-act="fire">${esc(T.fire)}</button><button class="btn" data-act="many">${esc(x.p === 'ball' ? T.fire50 : T.stream)}</button><button class="btn" data-act="clear">${esc(T.clear)}</button>`;
    drawStrip();
  }
  x.enter = () => { jumpTo(v3(-5.9, 4.3, 3.9), v3(0.7, 0.2, 0)); controls.minDistance = 2; controls.maxDistance = 14; x.det = false; setMode({ p: 'ball', slits: 1 }); };
  x.onStep = k => { const m = [{ p: 'ball', slits: 1, det: false }, { p: 'ball', slits: 2, det: false }, { p: 'wave', slits: 2, det: false }, { p: 'electron', slits: 2, det: false }, { p: 'electron', slits: 2, det: false }][k]; x.stepIdx = k; setMode(m); };
  x.panel = () => `<div class="box"><h3>${esc(T.send)}</h3><div class="btns seg"><button class="btn" data-act="p" data-v="ball">${esc(T.ball)}</button><button class="btn" data-act="p" data-v="wave">${esc(T.wave)}</button><button class="btn" data-act="p" data-v="electron">${esc(T.electron)}</button></div>
    <h3 style="margin-top:14px">${esc(T.slits)}</h3><div class="btns seg"><button class="btn" data-act="s" data-v="1">${esc(T.one)}</button><button class="btn" data-act="s" data-v="2">${esc(T.two)}</button><button class="btn" id="detBtn" data-act="det"></button></div>
    <div class="btns" id="acts" style="margin-top:14px"></div></div>`;
  x.mounted = refresh;
  x.act = (a, el) => {
    if (a === 'p') setMode({ p: el.dataset.v });
    if (a === 's') setMode({ slits: +el.dataset.v });
    if (a === 'det') setMode({ det: !x.det });
    if (a === 'fire') fire();
    if (a === 'many') { x.queue += x.p === 'ball' ? 50 : 200; }
    if (a === 'clear') clear();
    if (a === 'waves') { x.waves = !x.waves; if (x.waves) x.waveT = 0; refresh(); }
  };
  let last = performance.now();
  x.frame = () => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    det.visible = x.det; led.visible = x.det; if (x.det) { det.getWorldPosition(led.position); led.position.y -= 0.02; led.material.opacity = 0.6 + 0.3 * Math.sin(now / 150); }
    // streams
    if (x.queue > 0 && now > x.nextShot) { fire(); x.queue--; x.nextShot = now + (x.p === 'ball' ? 70 : 35); }
    // flights
    const speed = x.p === 'ball' ? 3.2 : 4.5;
    x.fly = x.fly.filter(f => {
      const d = (now - f.t0) / 1000 * speed; const total = CX - SX - 0.35; const k = d / total;
      const start = v3(SX + 0.35, Y0 + 0.42, 0);
      if (k >= 1) { f.m.visible = false; addHit(f.z, f.y); return false; }
      if (f.kind === 'ball' || f.s !== null) { const zs = f.s ?? 0; const kw = (0 - start.x) / total; if (k < kw) f.m.position.set(lerp(start.x, 0, k / kw), lerp(start.y, f.y, k / kw * 0.5), lerp(0, zs, k / kw)); else { const u = (k - kw) / (1 - kw); f.m.position.set(lerp(0, CX - 0.04, u), lerp(lerp(start.y, f.y, 0.5), f.y, u), lerp(zs, f.z, u)); } f.m.visible = f.kind === 'ball' || true; }
      else { const kw = (0 - start.x) / total; if (k < kw) { f.m.visible = true; f.m.position.set(lerp(start.x, 0, k / kw), start.y, 0); } else f.m.visible = false; }
      return true;
    });
    // waves
    water.visible = x.p === 'wave';
    if (x.p === 'wave') {
      if (x.waves) x.waveT += dt;
      const P = WG.attributes.position.array, n = P.length / 3, w = 7, front = x.waveT * 1.7, zs = slitZ();
      for (let i = 0; i < n; i++) {
        const px = base0[i * 3] , pz = base0[i * 3 + 2]; let h = 0;
        if (px < -0.03) { const r = Math.hypot(px - SX - 0.35, pz); if (r < front) h = 0.035 * Math.sin(K * r - w * x.waveT) / Math.sqrt(r + 0.3); }
        else if (px > 0.03) { zs.forEach(sz => { const r0 = Math.hypot(SX + 0.35, sz); const r = Math.hypot(px, pz - sz); if (r0 + r < front) h += 0.035 * Math.sin(K * (r0 + r) - w * x.waveT) / Math.sqrt(r + 0.15); }); }
        P[i * 3 + 1] = h; const c = 0.5 + h * 9; wcols[i * 3] = 0.55 + 0.35 * c * 0.4; wcols[i * 3 + 1] = 0.72 + 0.2 * c * 0.4; wcols[i * 3 + 2] = 0.92;
      }
      WG.attributes.position.needsUpdate = true; WG.attributes.color.needsUpdate = true; WG.computeVertexNormals();
      strip.material.opacity = Math.min(0.9, Math.max(0, (front - (CX - SX)) * 1.2));
    } else strip.material.opacity = 0;
    const pat = x.p === 'wave' ? (strip.material.opacity > 0.3 ? (x.slits === 2 ? PT.stripes : PT.one) : PT.none) : x.hits.length < 15 ? PT.none : x.slits === 1 ? PT.one : (x.p === 'ball' || x.det) ? PT.two : (x.hits.length > 120 ? PT.stripes : '…');
    return [x.p === 'ball' ? T.ball : x.p === 'wave' ? T.wave : T.electron, x.slits + '', x.p === 'wave' ? '—' : x.hits.length + '', pat];
  };
  x.done = [() => x.p === 'ball' && x.slits === 1 && x.hits.length >= 20, () => x.p === 'ball' && x.slits === 2 && x.hits.length >= 30, () => x.p === 'wave' && x.slits === 2 && x.waveT > 3.5, () => x.p === 'electron' && !x.det && x.hits.length >= 150, () => x.p === 'electron' && x.det && x.hits.length >= 150];
  x.labels = () => [{ p: v3(SX, Y0 + 0.75, 0), text: S.lessons[2].legend[0][0], small: 1 }, { p: v3(0, Y0 + WH + 0.2, -0.9), text: S.lessons[2].legend[1][0], small: 1 }, { p: v3(CX, Y0 + WH + 0.2, 0.9), text: S.lessons[2].legend[2][0], small: 1 }];
  return x;
})();

// Bloch-sphere lessons
function blochLesson(key, extra) {
  const x = { key, root: new THREE.Group() }; scene.add(x.root); x.root.visible = false;
  x.sp = makeBloch(key, x.root); x.q = qubit(x.sp);
  x.enter = () => { jumpTo(v3(3.6, 2.6, 6.0), v3(-0.5, 1.4, 0)); controls.minDistance = 2.2; controls.maxDistance = 14; x.q.setState([Q.c(1), Q.c(0)]); if (x.reset) x.reset(); };
  x.poles = () => [{ p: x.sp.point(0, 0, 1.15), text: '|0⟩' }, { p: x.sp.point(Math.PI, 0, 1.15), text: '|1⟩' }];
  Object.assign(x, extra(x)); return x;
}

// 4 — superposition
L[4] = blochLesson('l4', x => {
  const T = S.lessons[3].ctl; let th = 0, ph = 0, goal = null, seen = {};
  const P = { '|0⟩': [0, 0], '|1⟩': [180, 0], '|+⟩': [90, 0], '|−⟩': [90, 180], '|+i⟩': [90, 90], '|−i⟩': [90, 270] };
  return {
    reset() { th = 0; ph = 0; goal = null; seen = {}; },
    panel: () => `<div class="box"><h3>${esc(S.ui.controls)}</h3><div class="row"><span>θ</span><input type="range" min="0" max="180" step="1" value="0" data-in="th" aria-label="theta"><output id="tho">0°</output></div><div class="row"><span>φ</span><input type="range" min="0" max="360" step="1" value="0" data-in="ph" aria-label="phi"><output id="pho">0°</output></div><h3 style="margin-top:12px">${esc(T.presets)}</h3><div class="btns">${Object.keys(P).map(k => `<button class="btn" data-act="p" data-v="${k}">${k}</button>`).join('')}</div></div><div class="box"><h3>${esc(T.formula)}</h3><div id="math" class="math"></div></div>`,
    input(k, v) { goal = null; if (k === 'th') th = +v; else ph = +v; },
    act(a, el) { if (a === 'p') goal = P[el.dataset.v]; },
    frame() {
      if (goal) { th = lerp(th, goal[0], 0.15); let d = ((goal[1] - ph + 540) % 360) - 180; ph = (ph + d * 0.15 + 360) % 360; if (Math.abs(th - goal[0]) < 0.3 && Math.abs(d) < 0.3) { th = goal[0]; ph = goal[1]; goal = null; } const a = $('[data-in=th]'), b = $('[data-in=ph]'); if (a) { a.value = th; b.value = ph; } }
      if (near(th, 90, 1) && near(ph, 0, 1)) seen.plus = 1; if (near(th, 90, 1) && near(ph, 180, 1)) seen.minus = 1;
      const t = th * Math.PI / 180, p = ph * Math.PI / 180; x.sp.set(t, p); x.sp.setTrail(null); x.sp.tip.material.opacity = 0.9;
      const o1 = $('#tho'), o2 = $('#pho'); if (o1) { o1.textContent = Math.round(th) + '°'; o2.textContent = Math.round(ph) + '°'; }
      const s = Q.fromAngles(t, p), m = $('#math');
      if (m) { const html = `<div>|ψ⟩ = cos(θ/2)|0⟩ + e<sup>iφ</sup> sin(θ/2)|1⟩</div><div>= ${col([s[0], s[1]])} &nbsp; P(0) = ${Q.abs2(s[0]).toFixed(2)}</div>`; if (m.dataset.h !== html) { m.innerHTML = html; m.dataset.h = html; } }
      const p0 = Math.cos(t / 2) ** 2; return [Math.round(th) + '°', Math.round(ph) + '°', pct(p0), pct(1 - p0)];
    },
    done: [() => !!seen.plus, () => !!seen.minus, () => near(th, 60, 2)],
    labels: () => [...x.poles(), { p: x.sp.point(Math.PI / 2, 0, 1.15), text: '|+⟩' }, { p: x.sp.point(Math.PI / 2, Math.PI, 1.15), text: '|−⟩' }, { p: x.sp.point(Math.PI / 2, Math.PI / 2, 1.15), text: '|+i⟩' }],
  };
});

// 5 — measurement outcomes, two qubits
L[5] = (() => {
  const T = S.lessons[4].ctl;
  const x = { key: 'l5', root: new THREE.Group(), ta: 0, tb: 0, n: 2, last: null, shots: 0, counts: [0, 0, 0, 0], once0: false, flashT: -9, shown: [1, 0, 0, 0] };
  scene.add(x.root); x.root.visible = false;
  const bars = makeBars('l5', x.root, 4, 0.21, 0.56);
  const probs = () => { const a0 = Math.cos(x.ta * Math.PI / 360) ** 2, b0 = Math.cos(x.tb * Math.PI / 360) ** 2; return [a0 * b0, a0 * (1 - b0), (1 - a0) * b0, (1 - a0) * (1 - b0)]; };
  const state = () => probs().map(p => Q.c(Math.sqrt(p)));
  x.enter = () => { jumpTo(v3(3.0, 2.7, 6.2), v3(-0.5, 0.9, 0)); controls.minDistance = 2; controls.maxDistance = 14; Object.assign(x, { ta: 0, tb: 0, n: 2, last: null, shots: 0, counts: [0, 0, 0, 0], once0: false }); };
  x.panel = () => `<div class="box"><h3>${esc(S.ui.controls)}</h3><div class="row"><span>A</span><input type="range" min="0" max="180" step="1" value="0" data-in="ta" aria-label="${esc(T.a)}"><output id="tao">0°</output></div><div class="row"><span>B</span><input type="range" min="0" max="180" step="1" value="0" data-in="tb" aria-label="${esc(T.b)}"><output id="tbo">0°</output></div><div class="btns"><button class="btn primary" data-act="one">${esc(S.ui.measureOnce)}</button><button class="btn" data-act="many">${esc(S.ui.shots1000)}</button></div><div id="hist" style="margin-top:12px">${histHTML(LB4, x.counts)}</div></div>
    <div class="box"><h3>${esc(T.n)}</h3><div class="row"><span>n</span><input type="range" min="1" max="12" step="1" value="2" data-in="n" aria-label="n"><output id="no">2</output></div><p class="note" id="nout"></p></div>`;
  const nText = () => { const o = $('#nout'); if (o) o.textContent = `${x.n} → 2^${x.n} = ${(2 ** x.n).toLocaleString('en')} ${T.outcomes}`; };
  x.mounted = nText;
  x.input = (k, v) => { x[k] = +v; if (k === 'n') { $('#no').textContent = x.n; nText(); return; } $('#' + k + 'o').textContent = x[k] + '°'; x.counts = [0, 0, 0, 0]; x.shots = 0; x.last = null; $('#hist').innerHTML = histHTML(LB4, x.counts); };
  x.act = a => {
    if (a === 'one') { const o = Q.sample(state(), Math.random()); x.last = o; x.counts[o]++; x.shots++; x.flashT = performance.now(); if (x.ta < 3 && x.tb < 3) x.once0 = true; $('#hist').innerHTML = histHTML(LB4, x.counts, o); }
    if (a === 'many') { const c = runShots(state(), 1000); x.counts = x.counts.map((v, i) => v + c[i]); x.shots += 1000; $('#hist').innerHTML = histHTML(LB4, x.counts); }
  };
  x.frame = () => { const p = probs(); x.shown = x.shown.map((v, i) => lerp(v, p[i], 0.16)); const fl = (performance.now() - x.flashT) < 1200 ? x.last : -1; bars.set(x.shown, fl); const pos = p.filter(v => v > 0.001).length; return [`${pos} / ${2 ** 2}`, x.last === null ? '—' : LB4[x.last], x.shots + '', pct(p[0])]; };
  x.done = [() => x.once0, () => near(x.ta, 90, 5) && x.tb < 5, () => near(x.ta, 90, 5) && near(x.tb, 90, 5), () => x.shots >= 1000];
  x.labels = () => { const p = probs(); return [0, 1, 2, 3].flatMap(i => [{ p: bars.foot(i), text: LB4[i] }, { p: bars.top(i), text: Math.round(p[i] * 100) + '%', small: 1 }]); };
  return x;
})();

// 6 — operations on qubit states
L[6] = blochLesson('l6', x => {
  const T = S.lessons[5].ctl; let last = '—', n = 0, hist = [], calc = '', flags = {};
  const G = { X: Q.GATES.X, Y: Q.GATES.Y, Z: Q.GATES.Z, H: Q.GATES.H };
  const isS = (s, a, b) => near(s[0][0], a, 0.02) && near(s[1][0], b, 0.02) && Math.abs(s[0][1]) < 0.02 && Math.abs(s[1][1]) < 0.02;
  return {
    reset() { last = '—'; n = 0; hist = []; calc = ''; flags = {}; },
    panel: () => `<div class="box"><h3>${esc(S.ui.controls)}</h3><div class="btns"><button class="btn primary" data-act="g" data-v="X">X</button><button class="btn primary" data-act="g" data-v="Z">Z</button><button class="btn primary" data-act="g" data-v="H">H</button><button class="btn" data-act="g" data-v="Y">Y</button><button class="btn" data-act="plus">${esc(T.plus)}</button><button class="btn" data-act="reset">${esc(S.ui.reset)}</button></div><p class="note" id="hist"></p></div><div class="box"><h3>${esc(T.calc)}</h3><div id="math" class="math"></div></div>`,
    act(a, el) {
      if (x.q.anim) return;
      if (a === 'g') { const g = el.dataset.v, s0 = x.q.s, s1 = Q.apply1(s0, G[g]); x.q.rotate(AX[g], Math.PI, s1, 1.0); last = g; n++; hist.push(g);
        calc = `${g} ${col(s0)} = ${mat2(G[g])} ${col(s0)} = ${col(s1)}`;
        if (g === 'X' && isS(s0, 1, 0)) flags.x = 1; if (g === 'H' && isS(s0, 1, 0) && hist.length === 1) flags.h = 1; if (g === 'H' && isS(s1, 1, 0) && hist.slice(-2).join('') === 'HH') flags.hh = 1; if (g === 'Z' && isS(s0, Math.SQRT1_2, Math.SQRT1_2)) flags.z = 1; }
      if (a === 'plus') { x.q.setState([Q.c(Math.SQRT1_2), Q.c(Math.SQRT1_2)]); hist = ['|+⟩']; calc = ''; }
      if (a === 'reset') { x.q.setState([Q.c(1), Q.c(0)]); last = '—'; n = 0; hist = []; calc = ''; }
      const h = $('#hist'); if (h) h.textContent = hist.length ? `${T.history}: ${hist.join(' → ')}` : '';
    },
    frame() { const s = x.q.frame(); const m = $('#math'); const html = calc || `|ψ⟩ = ${col(x.q.s)}`; if (m && m.dataset.h !== html) { m.innerHTML = html; m.dataset.h = html; } return [last, fmtState(x.q.s), pct(Q.abs2(s[0])), n + '']; },
    done: [() => !!flags.x, () => !!flags.h, () => !!flags.hh, () => !!flags.z],
    labels: () => [...x.poles(), { p: x.sp.point(Math.PI / 2, 0, 1.15), text: '|+⟩' }, { p: x.sp.point(Math.PI / 2, Math.PI, 1.15), text: '|−⟩' }],
  };
});
const NL = S.lessons.length;

// ---------- pages ----------
let cur = null, unmount = null, labelsEl = null, readEls = [];
function setScene(lesson) {
  const m = !lesson || !!lesson.machine;
  MC.machine.visible = m; studio.visible = !m && !(lesson && lesson.noPlinth);
  L.forEach(l => { if (l && l.root) l.root.visible = l === lesson; });
  showGlows(lesson ? lesson.key : 'm');
  if (m) MC.qubitGlows.forEach(g => g.material.opacity = 0);
}
function home() {
  const done = store.get('qc-done') || {};
  app.innerHTML = `<section class="wrap hero"><div class="heroText"><h1>${esc(S.home.title)}</h1><p>${esc(S.home.lead)}</p><div><a class="cta" href="#lesson-1">${esc(S.home.start)} <span aria-hidden="true">${S.dir === 'rtl' ? '←' : '→'}</span></a></div></div><figure class="fig heroFig" style="margin:0"><div class="labels"></div><span class="hint">${esc(S.home.machineCaption)}</span></figure></section>
  <section class="path"><div class="wrap"><h2>${esc(S.home.pathTitle)}</h2><p>${esc(S.home.pathLead)}</p><div class="cards">${S.lessons.map((l, i) => `<a class="card${done[i + 1] ? ' done' : ''}" href="#lesson-${i + 1}"><span class="mono">${esc(S.nav.lesson)} ${i + 1}</span><span class="t">${esc(l.title)}</span><span class="q">${esc(l.q)}</span><span class="m mono"><span>${l.minutes} ${esc(S.home.minutes)}</span><span>${done[i + 1] ? '✓' : ''}</span></span></a>`).join('')}</div></div></section>
  <footer><div class="wrap">${esc(S.home.footer)}</div></footer>`;
  const fig = $('.heroFig'); unmount = mount(fig); labelsEl = $('.labels', fig);
  setScene(null); MC.shields.visible = true; jumpTo(v3(6.6, 3.6, 11.4), v3(0, 2.4, 0)); controls.minDistance = 4; controls.maxDistance = 20; controls.autoRotate = true; controls.autoRotateSpeed = 0.6;
  cur = { home: true, frame: () => [], labels: () => [{ p: MC.worldOf(MC.plates[0], v3(MC.STAGES[0].r * 0.9, 0, 0.4)), pin: 1, text: S.home.parts[0] }, { p: MC.worldOf(MC.plates[5], v3(MC.STAGES[5].r * 0.9, 0, 0.3)), pin: 2, text: S.home.parts[1] }, { p: MC.worldOf(MC.holder, v3(0.2, 0.08, 0.15)), pin: 3, text: S.home.parts[2] }] };
  readEls = [];
}
function lessonPage(n) {
  const T = S.lessons[n - 1], x = L[n];
  const prev = n > 1 ? `<a href="#lesson-${n - 1}"><span>${esc(S.nav.prev)}</span><b>${esc(S.lessons[n - 2].title)}</b></a>` : `<a href="#home"><span>${esc(S.nav.back)}</span><b>${esc(S.site)}</b></a>`;
  const next = n < NL ? `<a href="#lesson-${n + 1}" style="text-align:end"><span>${esc(S.nav.next)}</span><b>${esc(S.lessons[n].title)}</b></a>` : `<a href="#home" style="text-align:end"><span>${esc(S.nav.back)}</span><b>${esc(S.site)}</b></a>`;
  app.innerHTML = `<div class="wrap"><header class="lhead"><span class="mono">${esc(S.nav.lesson)} ${n} ${esc(S.nav.of)} ${NL}</span><h1>${esc(T.title)}</h1><h2>${esc(T.q)}</h2></header>
   <div class="sheet"><aside class="side"><p>${esc(T.para)}</p><div class="reads">${T.reads.map((r, i) => `<div class="rd"><div class="v" id="rv${i}">—</div><div class="l">${esc(r)}</div></div>`).join('')}</div></aside>
   <figure class="fig stage" style="margin:0"><div class="labels"></div><span class="hint">${esc(S.ui.drag)}</span></figure>
   <div class="panel">${T.steps ? `<div class="box stepbox"><div class="sh"><span id="stepno"></span><span class="dots">${T.steps.map((_, i) => `<button class="dot" data-go="${i}" aria-label="${esc(S.ui.step)} ${i + 1}"></button>`).join('')}</span></div><p id="steptext"></p><div class="btns"><button class="btn" data-step="-1">${esc(S.ui.prevStep)}</button><button class="btn" id="nextStep" data-step="1">${esc(S.ui.nextStep)}</button></div></div>` : ''}${x.panel()}</div></div>
   <section class="legend" aria-label="${esc(S.ui.parts)}">${T.legend.map((l, i) => `<button class="lg" data-i="${i}"><span class="n">${String(i + 1).padStart(2, '0')}</span><span><span class="t">${esc(l[0])}</span><br><span class="d">${esc(l[1])}</span></span></button>`).join('')}</section>
   <section class="quiz"><h2>${esc(S.ui.quiz)}</h2><div class="qs">${T.quiz.map((q, qi) => `<div class="qq" data-q="${qi}"><p>${esc(q[0])}</p>${q[1].map((o, oi) => `<button class="btn" data-o="${oi}">${esc(o)}</button>`).join('')}<div class="fb" aria-live="polite"></div></div>`).join('')}</div></section>
   <nav class="pager">${prev}${next}</nav></div>`;
  const fig = $('.stage'); unmount = mount(fig); labelsEl = $('.labels', fig);
  controls.autoRotate = false; setScene(x); MC.shields.visible = true; x.enter(); cur = x;
  if (fig.clientWidth < 620 && !x.machine) { const dx = -controls.target.x; controls.target.x += dx; camera.position.x += dx; }
  readEls = T.reads.map((_, i) => $('#rv' + i));
  const panel = $('.panel');
  panel.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && x.act) x.act(b.dataset.act, b); });
  panel.addEventListener('input', e => { const i = e.target.closest('[data-in]'); if (i && x.input) x.input(i.dataset.in, i.value); });
  if (x.mounted) x.mounted();
  x.k = 0; x.doneSet = new Set();
  const setStep = k => { if (!T.steps) return; x.k = Math.max(0, Math.min(T.steps.length - 1, k)); $('#stepno').textContent = `${S.ui.step} ${x.k + 1} ${S.nav.of} ${T.steps.length}`; $('#steptext').textContent = T.steps[x.k]; if (x.onStep) x.onStep(x.k); };
  x.setStep = setStep; setStep(0);
  panel.addEventListener('click', e => { const st = e.target.closest('[data-step]'); if (st) setStep(x.k + +st.dataset.step); const go = e.target.closest('[data-go]'); if (go) setStep(+go.dataset.go); });
  $('.legend').addEventListener('click', e => { const b = e.target.closest('.lg'); if (!b) return; const i = +b.dataset.i; document.querySelectorAll('.lg').forEach(l => l.classList.toggle('on', l === b)); if (x.pick) x.pick(i); });
  const answered = new Set();
  $('.qs').addEventListener('click', e => { const b = e.target.closest('[data-o]'); if (!b) return; const qq = b.closest('.qq'), qi = +qq.dataset.q, ok = +b.dataset.o === T.quiz[qi][2];
    qq.querySelectorAll('[data-o]').forEach(o => o.classList.remove('ok', 'no')); b.classList.add(ok ? 'ok' : 'no'); qq.querySelector('.fb').textContent = ok ? S.ui.correct : S.ui.wrong;
    if (ok) answered.add(qi); if (answered.size === T.quiz.length) { const d = store.get('qc-done') || {}; d[n] = 1; store.set('qc-done', d); } });
}
function route() {
  if (unmount) { unmount(); unmount = null; }
  const h = location.hash.slice(1); const m = /^lesson-(\d+)$/.exec(h);
  const n = m ? +m[1] : 0;
  if (n >= 1 && n <= NL) lessonPage(n); else home();
  document.querySelectorAll('#toplinks a').forEach((a, i) => a.toggleAttribute('aria-current', i === n));
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
route();

// ---------- loop ----------
let lastLabels = '';
function loop() {
  requestAnimationFrame(loop);
  if (!cur || !canvas.isConnected) return;
  stepFlight(); controls.update();
  const vals = cur.frame ? cur.frame() : [];
  if (cur.done && cur.doneSet) { const k = cur.k; if (!cur.doneSet.has(k) && cur.done[k] && cur.done[k]()) cur.doneSet.add(k); document.querySelectorAll('.stepbox .dot').forEach((d, i) => { d.classList.toggle('ok', cur.doneSet.has(i)); d.classList.toggle('cur', i === k); }); const nb = $('#nextStep'); if (nb) nb.classList.toggle('red', cur.doneSet.has(k)); }
  scene.updateMatrixWorld();
  render();
  vals.forEach((v, i) => { const el = readEls[i]; if (el && el.textContent !== v) el.textContent = v; });
  if (labelsEl && cur.labels) {
    const html = cur.labels().map(l => { const [sx, sy, z] = toScreen(l.p); if (z > 1) return ''; return l.small ? `<span class="lbl sm" style="left:${sx.toFixed(1)}px;top:${sy.toFixed(1)}px">${esc(l.text)}</span>` : l.pin ? `<span class="pin" style="left:${sx.toFixed(1)}px;top:${sy.toFixed(1)}px"><i>${l.pin}</i>${esc(l.text)}</span>` : `<span class="lbl" style="left:${sx.toFixed(1)}px;top:${sy.toFixed(1)}px${l.hot ? ';color:var(--red)' : ''}">${esc(l.text)}</span>`; }).join('');
    if (html !== lastLabels) { labelsEl.innerHTML = html; lastLabels = html; }
  }
}
loop();
window.__ready = true;
}
