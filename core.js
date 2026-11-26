import * as THREE from './vendor/three.module.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { OrbitControls } from './vendor/OrbitControls.js';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = t => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
export const easeOut = t => 1 - Math.pow(1 - clamp(t), 3);
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

export const canvas = document.createElement('canvas');
canvas.className = 'gl';
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

export const scene = new THREE.Scene();
export const glowScene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.02).texture;
scene.environmentIntensity = 1.1;

export const camera = new THREE.PerspectiveCamera(30, 1, 0.002, 200);
camera.position.set(6, 4, 11);
export const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = false;

scene.add(new THREE.HemisphereLight(0xffffff, 0xdedad2, 1.2));
const key = new THREE.DirectionalLight(0xffffff, 2.6);
key.position.set(-5, 9, 6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -4, right: 4, top: 6, bottom: -3, near: 1, far: 30 });
key.shadow.radius = 8; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.01;
scene.add(key);
const rim = new THREE.DirectionalLight(0xfff4e6, 1.2); rim.position.set(6, 3, -4); scene.add(rim);
export const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.08, transparent: true }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

export const M = {
  gold: () => new THREE.MeshStandardMaterial({ color: 0xE0AE5E, metalness: 1, roughness: 0.26 }),
  goldDark: () => new THREE.MeshStandardMaterial({ color: 0xB9853F, metalness: 1, roughness: 0.32 }),
  copper: () => new THREE.MeshStandardMaterial({ color: 0xD48A5C, metalness: 1, roughness: 0.3 }),
  steel: () => new THREE.MeshStandardMaterial({ color: 0xD6D9DE, metalness: 1, roughness: 0.24 }),
  steelDark: () => new THREE.MeshStandardMaterial({ color: 0x9EA3AA, metalness: 1, roughness: 0.35 }),
  black: () => new THREE.MeshStandardMaterial({ color: 0x1E1F22, metalness: 0.4, roughness: 0.42 }),
  white: () => new THREE.MeshStandardMaterial({ color: 0xF2F2F0, metalness: 0, roughness: 0.55 }),
  blue: () => new THREE.MeshStandardMaterial({ color: 0x3F6FB5, metalness: 0.5, roughness: 0.35 }),
  silicon: () => new THREE.MeshStandardMaterial({ color: 0x3E4257, metalness: 0.4, roughness: 0.22 }),
  alu: () => new THREE.MeshStandardMaterial({ color: 0xE6E8EC, metalness: 1, roughness: 0.15 }),
};
export function mesh(geo, mat, cast = true) { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; return m; }
export function glowTex(inner = 'rgba(255,255,255,1)', mid = 'rgba(120,200,255,0.9)', outer = 'rgba(80,160,255,0)') {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner); g.addColorStop(0.18, mid); g.addColorStop(1, outer);
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// sizing to whatever box holds the canvas
let W = 600, H = 600;
export function size() { return [W, H]; }
export function resize() {
  const p = canvas.parentElement; if (!p) return;
  const r = p.getBoundingClientRect(); W = Math.max(50, r.width); H = Math.max(50, r.height);
  renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(document.documentElement);
export function mount(el) { el.prepend(canvas); resize(); const ro = new ResizeObserver(resize); ro.observe(el); return () => ro.disconnect(); }

export function render() { renderer.autoClear = true; renderer.render(scene, camera); renderer.autoClear = false; renderer.render(glowScene, camera); renderer.autoClear = true; }
const tmp = new THREE.Vector3();
export function toScreen(p) { tmp.copy(p).project(camera); return [(tmp.x + 1) / 2 * W, (1 - tmp.y) / 2 * H, tmp.z]; }

// smooth camera flights that hand control back to the viewer
let flight = null;
export function flyTo(pos, target, dur = 1.4) {
  flight = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos.clone(), t1: target.clone(), s: performance.now(), d: dur * 1000 };
}
export function stepFlight() {
  if (!flight) return;
  const k = ease((performance.now() - flight.s) / flight.d);
  camera.position.lerpVectors(flight.p0, flight.p1, k); controls.target.lerpVectors(flight.t0, flight.t1, k);
  if (k >= 1) flight = null;
}
export function jumpTo(pos, target) { flight = null; camera.position.copy(pos); controls.target.copy(target); }
