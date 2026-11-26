import * as THREE from './vendor/three.module.js';
import { scene, glowScene, M, mesh, v3, glowTex, lerp, clamp } from './core.js';

const GT = glowTex('rgba(255,255,255,1)', 'rgba(255,170,90,0.95)', 'rgba(255,120,60,0)');
const BT = glowTex('rgba(255,255,255,1)', 'rgba(120,190,255,0.95)', 'rgba(60,130,255,0)');
export function glow(size, blue = false) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: blue ? BT : GT, transparent: true, depthWrite: false, depthTest: false, blending: THREE.NormalBlending, opacity: 0 })); s.scale.set(size, size, 1); glowScene.add(s); return s; }

// a turned plinth like a product stand
export function plinth(r = 1.2, h = 0.16) {
  const g = new THREE.Group();
  const base = mesh(new THREE.CylinderGeometry(r, r * 1.03, h, 128), M.white()); base.position.y = h / 2; g.add(base);
  const ring = mesh(new THREE.TorusGeometry(r * 0.98, 0.012, 10, 128), M.gold()); ring.rotation.x = Math.PI / 2; ring.position.y = h + 0.002; g.add(ring);
  const top = mesh(new THREE.CylinderGeometry(r * 0.9, r * 0.9, 0.012, 128), new THREE.MeshStandardMaterial({ color: 0xE9E7E2, roughness: 0.35 })); top.position.y = h + 0.006; g.add(top);
  return g;
}

// ---------------- Bloch sphere ----------------
export function blochSphere(R = 1) {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.14, clearcoat: 1, depthWrite: false }));
  g.add(shell);
  const back = new THREE.Mesh(new THREE.SphereGeometry(R * 0.998, 96, 64), new THREE.MeshStandardMaterial({ color: 0xF4F2EE, roughness: 0.6, side: THREE.BackSide, transparent: true, opacity: 0.55 }));
  g.add(back);
  const eq = mesh(new THREE.TorusGeometry(R, 0.012, 12, 192), M.gold(), false); eq.rotation.x = Math.PI / 2; g.add(eq);
  const m1 = mesh(new THREE.TorusGeometry(R, 0.006, 8, 192), M.steelDark(), false); g.add(m1);
  const m2 = mesh(new THREE.TorusGeometry(R, 0.006, 8, 192), M.steelDark(), false); m2.rotation.y = Math.PI / 2; g.add(m2);
  // latitude ticks
  [-0.5, 0.5].forEach(y => { const r = Math.sqrt(1 - y * y) * R; const l = mesh(new THREE.TorusGeometry(r, 0.003, 6, 160), M.steelDark(), false); l.rotation.x = Math.PI / 2; l.position.y = y * R; g.add(l); });
  // axes
  const axMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.5 });
  const axY = mesh(new THREE.CylinderGeometry(0.006, 0.006, R * 2.5, 12), axMat, false); g.add(axY);
  const axX = mesh(new THREE.CylinderGeometry(0.006, 0.006, R * 2.5, 12), axMat, false); axX.rotation.z = Math.PI / 2; g.add(axX);
  const axZ = mesh(new THREE.CylinderGeometry(0.006, 0.006, R * 2.5, 12), axMat, false); axZ.rotation.x = Math.PI / 2; g.add(axZ);
  // pole caps
  [1, -1].forEach(s => { const c = mesh(new THREE.SphereGeometry(0.035, 24, 16), M.black()); c.position.y = s * R; g.add(c); });
  // state arrow
  const arrow = new THREE.Group(); g.add(arrow);
  const shaft = mesh(new THREE.CylinderGeometry(0.022, 0.022, R * 0.9, 24), M.copper()); shaft.position.y = R * 0.45; arrow.add(shaft);
  const head = mesh(new THREE.ConeGeometry(0.06, 0.16, 32), M.copper()); head.position.y = R * 0.92; arrow.add(head);
  const hub = mesh(new THREE.SphereGeometry(0.05, 24, 16), M.gold()); arrow.add(hub);
  const tip = glow(0.32);
  // trail (path of the tip)
  const trailMat = new THREE.MeshBasicMaterial({ color: 0xD9623B, transparent: true, opacity: 0.9 });
  let trail = null;
  // projection onto equator (phase indicator)
  const shadowDot = mesh(new THREE.SphereGeometry(0.02, 16, 12), new THREE.MeshBasicMaterial({ color: 0xD9623B }), false); g.add(shadowDot);
  const api = {
    group: g, R, arrow, tip, shell,
    state: { th: 0, ph: 0, len: 1 },
    set(th, ph, len = 1) {
      this.state = { th, ph, len };
      arrow.quaternion.setFromUnitVectors(v3(0, 1, 0), this.dir());
      arrow.scale.setScalar(Math.max(0.001, len));
      const p = this.dir().multiplyScalar(R * len); shadowDot.position.set(p.x, 0, p.z); shadowDot.visible = len > 0.05 && Math.sin(th) > 0.05;
      tip.position.copy(p); g.localToWorld(tip.position);
    },
    dir() { const { th, ph } = this.state; return v3(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)); },
    point(th, ph, r = 1) { const p = v3(Math.sin(th) * Math.cos(ph) * R * r, Math.cos(th) * R * r, Math.sin(th) * Math.sin(ph) * R * r); g.localToWorld(p); return p; },
    setTrail(pts) { if (trail) { g.remove(trail); trail.geometry.dispose(); trail = null; } if (pts && pts.length > 1) { trail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => p.clone().multiplyScalar(R))), Math.max(8, pts.length * 2), 0.008, 8), trailMat); g.add(trail); } },
  };
  api.set(0, 0);
  return api;
}

// ---------------- amplitude bars ----------------
// n columns on a plinth; signed amplitude → height above / below the deck; probability ring at the foot
export function ampBars(n, spacing = 0.62) {
  const g = new THREE.Group();
  const W = (n - 1) * spacing + 0.7;
  const deck = mesh(new THREE.BoxGeometry(W, 0.08, 0.7), M.white()); deck.position.y = 0; g.add(deck);
  const edge = mesh(new THREE.BoxGeometry(W + 0.02, 0.012, 0.712), M.gold()); edge.position.y = 0.041; g.add(edge);
  const bars = [], glows = [], wells = [];
  for (let i = 0; i < n; i++) {
    const x = -((n - 1) * spacing) / 2 + i * spacing;
    const well = mesh(new THREE.BoxGeometry(0.34, 0.01, 0.34), new THREE.MeshStandardMaterial({ color: 0xDEDBD4, roughness: 0.5 })); well.position.set(x, 0.046, 0); g.add(well); wells.push(well);
    const bar = mesh(new THREE.BoxGeometry(0.26, 1, 0.26), new THREE.MeshStandardMaterial({ color: 0xE0AE5E, metalness: 1, roughness: 0.22 })); bar.position.set(x, 0.05, 0); g.add(bar); bars.push(bar);
    const gl = glow(0.3); glows.push(gl);
  }
  const H = 1.6;
  const api = {
    group: g, bars, n, spacing, H,
    xs: bars.map(b => b.position.x),
    set(amps, hot = -1) {
      amps.forEach((a, i) => {
        const b = bars[i], h = Math.abs(a) * H;
        b.scale.y = Math.max(0.002, h);
        b.position.y = a >= 0 ? 0.046 + h / 2 : -0.046 - h / 2;
        b.material.color.set(a >= 0 ? 0xE0AE5E : 0x9DB7D9);
        b.material.emissive = new THREE.Color(i === hot ? 0xff7a3d : 0x000000); b.material.emissiveIntensity = i === hot ? 0.35 : 0;
        const top = v3(b.position.x, a >= 0 ? 0.046 + h : -0.046 - h, 0); g.localToWorld(top); glows[i].position.copy(top);
        glows[i].material.opacity = i === hot ? 0.9 : 0;
      });
    },
    top(i) { const b = bars[i]; const p = v3(b.position.x, b.position.y + Math.sign(b.position.y) * b.scale.y / 2 + (b.position.y >= 0 ? 0.08 : -0.08), 0.0); g.localToWorld(p); return p; },
    foot(i) { const p = v3(bars[i].position.x, 0, 0.42); g.localToWorld(p); return p; },
  };
  api.set(new Array(n).fill(0));
  return api;
}
