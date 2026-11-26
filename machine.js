import * as THREE from './vendor/three.module.js';
import { scene, glowScene, M, mesh, v3, glowTex, lerp } from './core.js';

// Superconducting quantum computer: dilution-refrigerator "chandelier", cutaway shields, coax lines, chip at the bottom.
export const machine = new THREE.Group(); scene.add(machine);
export const STAGES = [
  { y: 4.10, r: 1.30, th: 0.11, name: 'top' },
  { y: 3.50, r: 1.16, th: 0.08 },
  { y: 2.92, r: 1.02, th: 0.08 },
  { y: 2.38, r: 0.88, th: 0.07 },
  { y: 1.90, r: 0.76, th: 0.07 },
  { y: 1.44, r: 0.66, th: 0.08 },
];
export const plates = [];
const dummy = new THREE.Object3D();
function instanced(geo, mat, list) {
  const im = new THREE.InstancedMesh(geo, mat, list.length); im.castShadow = true; im.receiveShadow = true;
  list.forEach((p, i) => { dummy.position.copy(p.pos); dummy.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0); dummy.scale.set(...(p.s || [1, 1, 1])); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
  return im;
}

STAGES.forEach((st, i) => {
  const g = new THREE.Group(); g.position.y = st.y;
  const mat = i === 0 ? M.steel() : M.gold();
  // plate with centre hole
  const shape = new THREE.Shape(); shape.absarc(0, 0, st.r, 0, Math.PI * 2, false);
  const hole = new THREE.Path(); hole.absarc(0, 0, 0.16, 0, Math.PI * 2, true); shape.holes.push(hole);
  const pg = new THREE.ExtrudeGeometry(shape, { depth: st.th, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 96 });
  pg.rotateX(-Math.PI / 2); pg.translate(0, -st.th / 2, 0);
  g.add(mesh(pg, mat));
  // bolt ring
  const bolts = []; const nb = Math.round(st.r * 40);
  for (let k = 0; k < nb; k++) { const a = k / nb * Math.PI * 2; bolts.push({ pos: v3(Math.cos(a) * (st.r - 0.05), st.th / 2 + 0.008, Math.sin(a) * (st.r - 0.05)) }); }
  g.add(instanced(new THREE.CylinderGeometry(0.013, 0.013, 0.016, 10), M.steelDark(), bolts));
  // small components on top of the plate
  const parts = []; const np = 10 + 2 * (5 - i);
  for (let k = 0; k < np; k++) { const a = k / np * Math.PI * 2 + i * 0.4; const rr = st.r * (0.48 + 0.2 * (k % 3) / 2); parts.push({ pos: v3(Math.cos(a) * rr, st.th / 2 + 0.035, Math.sin(a) * rr), ry: -a, s: [1 + (k % 2) * 0.6, 1, 1] }); }
  g.add(instanced(new THREE.CylinderGeometry(0.018, 0.018, 0.045, 14), i < 3 ? M.steelDark() : M.copper(), parts));
  // hanging cylinders under the plate (heat exchangers / filters)
  const hang = []; const nh = 8 + (5 - i);
  for (let k = 0; k < nh; k++) { const a = k / nh * Math.PI * 2 + 0.2; const rr = st.r * 0.8; hang.push({ pos: v3(Math.cos(a) * rr, -st.th / 2 - 0.09, Math.sin(a) * rr), s: [1, 1 + (k % 3) * 0.5, 1] }); }
  g.add(instanced(new THREE.CylinderGeometry(0.024, 0.024, 0.12, 20), i % 2 ? M.goldDark() : M.steel(), hang));
  machine.add(g); plates.push(g);
});

// standoff posts between stages
for (let i = 0; i < STAGES.length - 1; i++) {
  const a = STAGES[i], b = STAGES[i + 1], h = a.y - b.y; const rr = b.r * 0.9; const posts = [];
  for (let k = 0; k < 6; k++) { const ang = k / 6 * Math.PI * 2 + 0.26; posts.push({ pos: v3(Math.cos(ang) * rr, (a.y + b.y) / 2, Math.sin(ang) * rr), s: [1, h, 1] }); }
  machine.add(instanced(new THREE.CylinderGeometry(0.02, 0.02, 1, 12), i < 2 ? M.steel() : M.gold(), posts));
}
// central still / heat-exchanger column
const col = mesh(new THREE.CylinderGeometry(0.12, 0.1, STAGES[0].y - STAGES[5].y, 48), M.steel()); col.position.y = (STAGES[0].y + STAGES[5].y) / 2; machine.add(col);
for (let i = 1; i < 6; i++) { const c = mesh(new THREE.CylinderGeometry(0.2 - i * 0.015, 0.2 - i * 0.015, 0.16, 48), i > 3 ? M.copper() : M.steel()); c.position.y = STAGES[i].y - 0.15; machine.add(c); }

// coax lines: 4 bundles, each line a tube from top plate to the sample holder
export const HOLDER_Y = 0.92;
const coaxMats = [M.steel(), M.steel(), M.copper(), M.steelDark()];
export const coaxCurves = [];
const coaxGroup = new THREE.Group(); machine.add(coaxGroup);
const att = [];
for (let b = 0; b < 4; b++) for (let k = 0; k < 7; k++) {
  const a0 = b * Math.PI / 2 + 0.55 + (k - 3) * 0.055;
  const pts = [];
  STAGES.forEach((st, i) => {
    const r = st.r * 0.62 - (k % 2) * 0.02;
    pts.push(v3(Math.cos(a0) * r, st.y + 0.02, Math.sin(a0) * r));
    if (i < STAGES.length - 1) { const nx = STAGES[i + 1]; const mid = (st.y + nx.y) / 2; const r2 = lerp(st.r, nx.r, 0.5) * 0.62 + 0.04 * Math.sin(k + i); pts.push(v3(Math.cos(a0 + 0.02 * Math.sin(k * 3 + i)) * r2, mid, Math.sin(a0 + 0.02 * Math.sin(k * 3 + i)) * r2)); }
  });
  // down to the holder, curving inward
  const last = pts[pts.length - 1];
  pts.push(v3(last.x * 0.75, STAGES[5].y - 0.22, last.z * 0.75));
  pts.push(v3(Math.cos(a0) * 0.2, HOLDER_Y + 0.17, Math.sin(a0) * 0.2));
  const c = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.3); coaxCurves.push(c);
  coaxGroup.add(mesh(new THREE.TubeGeometry(c, 160, 0.0085, 8), coaxMats[(b + k) % 4], false));
  // attenuators sit on the lines just under the 4 K plate and the mixing chamber
  [2, 5].forEach(si => { const st = STAGES[si]; const r = st.r * 0.62 - (k % 2) * 0.02; att.push({ pos: v3(Math.cos(a0) * r, st.y - 0.11, Math.sin(a0) * r) }); });
}
export const attenuators = instanced(new THREE.CylinderGeometry(0.02, 0.02, 0.09, 16), M.gold(), att); machine.add(attenuators);
// amplifiers: dark boxes on the 4 K plate, blue circulators on the mixing chamber
const amps = []; for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 1.2; amps.push({ pos: v3(Math.cos(a) * 0.55, STAGES[2].y + 0.09, Math.sin(a) * 0.55), ry: -a }); }
export const amplifiers = instanced(new THREE.BoxGeometry(0.11, 0.06, 0.08), M.black(), amps); machine.add(amplifiers);
const circ = []; for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + 0.9; circ.push({ pos: v3(Math.cos(a) * 0.42, STAGES[5].y - 0.1, Math.sin(a) * 0.42) }); }
machine.add(instanced(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 24), M.blue(), circ));

// cutaway shields (back half only) around the lower stages
export const shields = new THREE.Group(); machine.add(shields);
[[2, 1.12, 1.18], [3, 0.97, 0.68], [4, 0.84, 0.36]].forEach(([si, r, drop]) => {
  const st = STAGES[si]; const h = st.y - (HOLDER_Y - 0.25) - (si === 2 ? 0.0 : 0);
  const sh = mesh(new THREE.CylinderGeometry(r, r, h, 96, 1, true, Math.PI * 0.5, Math.PI), new THREE.MeshStandardMaterial({ color: si === 2 ? 0xD9DCE1 : 0xD7A866, metalness: 1, roughness: 0.3, side: THREE.DoubleSide }));
  sh.position.y = st.y - h / 2; shields.add(sh);
  const lip = mesh(new THREE.TorusGeometry(r, 0.012, 8, 96, Math.PI), M.steelDark()); lip.rotation.x = Math.PI / 2; lip.rotation.z = Math.PI * 0.5; lip.position.y = st.y - h; shields.add(lip);
});

// mount above the top plate
const mount = new THREE.Group(); machine.add(mount);
const flange = mesh(new THREE.CylinderGeometry(1.42, 1.42, 0.08, 96), M.steel()); flange.position.y = STAGES[0].y + 0.42; mount.add(flange);
for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; const p = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 12), M.steel()); p.position.set(Math.cos(a) * 1.2, STAGES[0].y + 0.21, Math.sin(a) * 1.2); mount.add(p); }


// sample holder + chip
export const holder = new THREE.Group(); holder.position.y = HOLDER_Y; machine.add(holder);
[[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([sx, sz]) => { const r = mesh(new THREE.CylinderGeometry(0.016, 0.016, STAGES[5].y - HOLDER_Y, 12), M.copper()); r.position.set(sx * 0.2, (STAGES[5].y - HOLDER_Y) / 2, sz * 0.2); holder.add(r); });
const hb = mesh(new THREE.BoxGeometry(0.44, 0.07, 0.44), M.gold()); hb.position.y = 0.06; holder.add(hb);
const hbot = mesh(new THREE.BoxGeometry(0.5, 0.05, 0.5), M.goldDark()); hbot.position.y = -0.02; holder.add(hbot);
// SMA connectors around the holder
const sma = []; for (let s = 0; s < 4; s++) for (let k = 0; k < 4; k++) { const off = -0.15 + k * 0.1; const ang = s * Math.PI / 2; const x = Math.cos(ang) * 0.27, z = Math.sin(ang) * 0.27; sma.push({ pos: v3(x + Math.sin(ang) * off, 0.0, z - Math.cos(ang) * off), rx: Math.PI / 2, rz: ang + Math.PI / 2 }); }
holder.add(instanced(new THREE.CylinderGeometry(0.018, 0.018, 0.09, 16), M.gold(), sma));
// PCB and chip
const pcb = mesh(new THREE.BoxGeometry(0.34, 0.012, 0.34), new THREE.MeshStandardMaterial({ color: 0x2F5D3A, roughness: 0.6, metalness: 0.1 })); pcb.position.y = 0.1; holder.add(pcb);
export const chip = new THREE.Group(); chip.position.y = 0.11; holder.add(chip);
const CS = 0.16;
chip.add(mesh(new THREE.BoxGeometry(CS, 0.006, CS), M.silicon()));
// chip metal pattern built from thin boxes at y=0.0035
const metal = M.alu(); const strips = [];
function strip(x0, z0, x1, z1, w = 0.0016) { const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz); strips.push({ pos: v3((x0 + x1) / 2, 0.0035, (z0 + z1) / 2), ry: -Math.atan2(dz, dx), s: [L, 1, w] }); }
// feedline around
strip(-0.07, -0.072, 0.07, -0.072, 0.003); strip(-0.07, 0.072, 0.07, 0.072, 0.003);
// 8 qubits in two rows, each a cross (Xmon) with a meander resonator to the feedline
export const qubitPos = [];
for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
  const x = -0.054 + c * 0.036, z = r ? 0.026 : -0.026; qubitPos.push(v3(x, 0.004, z));
  strip(x - 0.011, z, x + 0.011, z, 0.0035); strip(x, z - 0.011, x, z + 0.011, 0.0035);
  const zf = r ? 0.072 : -0.072, zs = r ? 0.013 : -0.013;
  let zz = z + zs; for (let m = 0; m < 6; m++) { const z2 = zz + (zf - zz) / (6 - m) * (m === 5 ? 1 : 0.9); strip(x - 0.006 * (m % 2 ? -1 : 1), zz, x + 0.006 * (m % 2 ? -1 : 1), zz, 0.0012); strip(x + 0.006 * (m % 2 ? -1 : 1), zz, x + 0.006 * (m % 2 ? -1 : 1), z2, 0.0012); zz = z2; }
  if (c < 3) strip(x + 0.012, z, x + 0.024, z, 0.0012); // couplers
}
// bond pads along edges
for (let k = 0; k < 10; k++) { const p = -0.068 + k * 0.0151; [[p, -0.077], [p, 0.077], [-0.077, p], [0.077, p]].forEach(([x, z]) => strips.push({ pos: v3(x, 0.0035, z), s: [0.008, 1, 0.008] })); }
chip.add(instanced(new THREE.BoxGeometry(1, 0.0012, 1), metal, strips));
// wire bonds from pads to PCB (arches)
const bonds = new THREE.Group(); chip.add(bonds);
for (let k = 0; k < 10; k++) { const p = -0.068 + k * 0.0151; [[p, -0.077, 0, -1], [p, 0.077, 0, 1], [-0.077, p, -1, 0], [0.077, p, 1, 0]].forEach(([x, z, dx, dz]) => {
  const c = new THREE.QuadraticBezierCurve3(v3(x, 0.004, z), v3(x + dx * 0.006, 0.012, z + dz * 0.006), v3(x + dx * 0.014, -0.002, z + dz * 0.014));
  bonds.add(mesh(new THREE.TubeGeometry(c, 8, 0.0005, 4), M.gold(), false)); }); }
// qubit glow sprites
const QG = glowTex('rgba(255,255,255,1)', 'rgba(120,190,255,0.95)', 'rgba(60,130,255,0)');
export const qubitGlows = qubitPos.map(p => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: QG, transparent: true, depthWrite: false, depthTest: false, opacity: 0, blending: THREE.NormalBlending })); s.userData.local = p.clone().add(v3(0, 0.002, 0)); s.scale.set(0.022, 0.022, 1); glowScene.add(s); return s; });
export function syncGlows() { qubitGlows.forEach(s => { s.position.copy(s.userData.local); chip.localToWorld(s.position); }); }

// stage highlight: emissive warmth on a plate
export function highlightPlate(i, k) {
  plates[i].children[0].material.emissive = new THREE.Color(0xff8a4c); plates[i].children[0].material.emissiveIntensity = 0.25 * k;
}
export function worldOf(obj, local = v3(0, 0, 0)) { const p = local.clone(); obj.localToWorld(p); return p; }
