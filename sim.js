// Tiny state-vector simulator for 1–2 qubits. Amplitudes are [re, im] pairs.
// Two-qubit basis order: |q0 q1⟩ = 00, 01, 10, 11 (q0 is the left digit).
const S2 = Math.SQRT1_2;
export const c = (re, im = 0) => [re, im];
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
export const abs2 = a => a[0] * a[0] + a[1] * a[1];

export const GATES = {
  X: [[c(0), c(1)], [c(1), c(0)]],
  Y: [[c(0), c(0, -1)], [c(0, 1), c(0)]],
  Z: [[c(1), c(0)], [c(0), c(-1)]],
  H: [[c(S2), c(S2)], [c(S2), c(-S2)]],
};
export const RX = th => [[c(Math.cos(th / 2)), c(0, -Math.sin(th / 2))], [c(0, -Math.sin(th / 2)), c(Math.cos(th / 2))]];

export function apply1(state, U, q = 0) { // state length 2 or 4
  const n = state.length === 2 ? 1 : 2, out = state.map(() => c(0));
  for (let i = 0; i < state.length; i++) {
    const bit = n === 1 ? i : (q === 0 ? i >> 1 : i & 1);
    for (let b = 0; b < 2; b++) {
      const j = n === 1 ? b : (q === 0 ? (b << 1) | (i & 1) : (i & 2) | b);
      out[j] = add(out[j], mul(U[b][bit], state[i]));
    }
  }
  return out;
}
export function cnot(state) { const s = state.slice(); [s[2], s[3]] = [state[3], state[2]]; return s; }
export function oracle(state, m) { const s = state.slice(); s[m] = [-s[m][0], -s[m][1]]; return s; }
export function diffusion(state) { const mean = state.reduce((a, x) => add(a, x), c(0)).map(v => v / state.length); return state.map(x => [2 * mean[0] - x[0], 2 * mean[1] - x[1]]); }
export const probs = s => s.map(abs2);
export function sample(state, r) { let x = r, p = probs(state); for (let i = 0; i < p.length; i++) { x -= p[i]; if (x < 0) return i; } return p.length - 1; }
export function collapse(state, i) { return state.map((_, k) => k === i ? c(1) : c(0)); }

// Bloch vector of a single-qubit state
export function bloch1(s) {
  const [a, b] = s; // a = α, b = β
  const x = 2 * (a[0] * b[0] + a[1] * b[1]), y = 2 * (a[0] * b[1] - a[1] * b[0]), z = abs2(a) - abs2(b);
  return [x, y, z];
}
// reduced Bloch vector of qubit q from a 2-qubit pure state
export function blochOf(s, q) {
  let x = 0, y = 0, z = 0;
  const pairs = q === 0 ? [[0, 2], [1, 3]] : [[0, 1], [2, 3]];
  for (const [i0, i1] of pairs) { const a = s[i0], b = s[i1]; x += 2 * (a[0] * b[0] + a[1] * b[1]); y += 2 * (a[0] * b[1] - a[1] * b[0]); z += abs2(a) - abs2(b); }
  return [x, y, z];
}
export const fromAngles = (th, ph) => [c(Math.cos(th / 2)), c(Math.sin(th / 2) * Math.cos(ph), Math.sin(th / 2) * Math.sin(ph))];
export function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// rotation by angle th about unit axis n = [nx, ny, nz] (Bloch axes)
export function rotN(n, th) {
  const C = Math.cos(th / 2), s = Math.sin(th / 2), [nx, ny, nz] = n;
  return [[c(C, -s * nz), c(-s * ny, -s * nx)], [c(s * ny, -s * nx), c(C, s * nz)]];
}
// remove global phase so the first non-zero amplitude is real and positive
export function tidy(state) {
  const k = state.findIndex(a => abs2(a) > 1e-9); if (k < 0) return state;
  const a = state[k], m = Math.sqrt(abs2(a)), u = [a[0] / m, -a[1] / m];
  return state.map(x => [x[0] * u[0] - x[1] * u[1], x[0] * u[1] + x[1] * u[0]]);
}
