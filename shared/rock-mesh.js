// Turns the rock function into triangles, one cube of land at a time ("surface nets").
// Neighbouring cubes calculate the same points along their border, so no gaps appear between them.
import { randoms } from './stone.js';

export const CHUNK = 16;
const n = { x: 0, y: 0, z: 0 };

// cx,cy,cz: which cube. size: metres per step (0.5 near you, 1 far away).
// Returns null for cubes that are all air or all stone.
export function meshChunk(land, cx, cy, cz, size, plants = false) {
  const { dist, slope, cast, last } = land.bare ?? land; // without the houses, they have their own picture
  const N = CHUNK / size, W = N + 2, ox = cx * CHUNK, oy = cy * CHUNK, oz = cz * CHUNK;
  const at = (i, j, k) => (i + 1) + W * ((j + 1) + W * (k + 1)); // corners -1..N
  const D = new Float32Array(W * W * W).fill(NaN), V = new Int32Array(W * W * W).fill(-1);
  const pos = [], nor = [], info = [], idx = [];
  const corner = (i, j, k) => { const q = at(i, j, k); let d = D[q]; if (d !== d) d = D[q] = dist(ox + i * size, oy + j * size, oz + k * size); return d; };
  const B = 2 / size, half = 1; // look at blocks of 2 metres first, and skip those far from any surface
  let found = false;
  for (let bk = -1; bk < N; bk += B) for (let bj = -1; bj < N; bj += B) for (let bi = -1; bi < N; bi += B) {
    if (Math.abs(dist(ox + bi * size + half, oy + bj * size + half, oz + bk * size + half)) > 3.7) continue;
    for (let k = bk; k < Math.min(N, bk + B); k++) for (let j = bj; j < Math.min(N, bj + B); j++) for (let i = bi; i < Math.min(N, bi + B); i++) {
      const c = [corner(i, j, k), corner(i + 1, j, k), corner(i, j + 1, k), corner(i + 1, j + 1, k), corner(i, j, k + 1), corner(i + 1, j, k + 1), corner(i, j + 1, k + 1), corner(i + 1, j + 1, k + 1)];
      let inside = 0; for (const d of c) if (d < 0) inside++;
      if (!inside || inside === 8) continue;
      let x = 0, y = 0, z = 0, m = 0;
      for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) { // the twelve edges
        const b = a | bit; if (b === a || (c[a] < 0) === (c[b] < 0)) continue;
        const t = c[a] / (c[a] - c[b]); x += (a & 1) + (bit === 1 ? t : 0); y += ((a >> 1) & 1) + (bit === 2 ? t : 0); z += (a >> 2) + (bit === 4 ? t : 0); m++;
      }
      let px = ox + (i + x / m) * size, py = oy + (j + y / m) * size, pz = oz + (k + z / m) * size;
      // Pull the point onto the true surface, but never out of its own cell.
      for (let s = 0; s < 2; s++) { const d = Math.max(-size * 0.3, Math.min(size * 0.3, dist(px, py, pz))); slope(px, py, pz, 0.08, n); px -= n.x * d * 0.85; py -= n.y * d * 0.85; pz -= n.z * d * 0.85; }
      slope(px, py, pz, size * 0.22, n); dist(px, py, pz); const soil = Math.min(1, last.soil), cave = last.cave;
      // Corners and caves are darker: how much open space is in front of this point?
      let dark = 0; for (const [far, k2] of [[0.5, 0.5], [1.4, 0.32], [3.2, 0.2]]) dark += Math.max(0, 1 - dist(px + n.x * far, py + n.y * far + far * 0.15, pz + n.z * far) / far) * k2;
      // In a tunnel, only light that comes straight in from outside counts.
      if (cave) { const sx = px + n.x * 0.3, sy = py + n.y * 0.3, sz = pz + n.z * 0.3; let sky = 0; for (const [a, b, c] of [[0, 1, 0], [0, 0.2, -0.98], [0.85, 0.2, 0.49], [-0.85, 0.2, 0.49]]) if (cast(sx, sy, sz, a, b, c, 13) < 0) sky++; dark = 1 - (1 - dark) * (0.2 + 0.8 * Math.min(1, sky / 2)); }
      V[at(i, j, k)] = pos.length / 3; pos.push(px, py, pz); nor.push(n.x, n.y, n.z); info.push(Math.max(0, 1 - dark), soil); found = true;
    }
  }
  if (!found) return null;
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const d = D[at(i, j, k)]; if (d !== d) continue; const In = d < 0;
    const x = D[at(i + 1, j, k)], y = D[at(i, j + 1, k)], z = D[at(i, j, k + 1)], v = (a, b, c) => V[at(a, b, c)];
    if (x === x && In !== (x < 0)) quad(v(i, j - 1, k - 1), v(i, j, k - 1), v(i, j, k), v(i, j - 1, k), !In);
    if (y === y && In !== (y < 0)) quad(v(i - 1, j, k - 1), v(i - 1, j, k), v(i, j, k), v(i, j, k - 1), !In);
    if (z === z && In !== (z < 0)) quad(v(i - 1, j - 1, k), v(i, j - 1, k), v(i, j, k), v(i - 1, j, k), !In);
  }
  if (!idx.length) return null;
  const solid = idx.length;
  // A short skirt behind the border hides the tiny cracks between fine and rough cubes.
  const edges = new Map(), count = pos.length / 3;
  for (let q = 0; q < solid; q += 3) for (let e = 0; e < 3; e++) { const a = idx[q + e], b = idx[q + (e + 1) % 3], back = b * count + a; if (edges.has(back)) edges.delete(back); else edges.set(a * count + b, [a, b]); }
  const low = new Map(), sink = (a) => { if (!low.has(a)) { low.set(a, pos.length / 3); for (let q = 0; q < 3; q++) pos.push(pos[a * 3 + q] - nor[a * 3 + q] * 0.7); nor.push(nor[a * 3], nor[a * 3 + 1], nor[a * 3 + 2]); info.push(info[a * 2], info[a * 2 + 1]); } return low.get(a); };
  for (const [a, b] of edges.values()) { const c = sink(a), d = sink(b); idx.push(b, a, c, b, c, d); }

  // Grass grows on whatever is flat enough, in the meadow and on the ledges.
  const grass = [];
  if (plants) {
    const r = randoms(cx * 7919 + cy * 104729 + cz * 1299709);
    for (let q = 0; q < solid; q += 3) {
      const [a, b, c] = [idx[q], idx[q + 1], idx[q + 2]], up = (nor[a * 3 + 1] + nor[b * 3 + 1] + nor[c * 3 + 1]) / 3, earth = info[a * 2 + 1], open = info[a * 2];
      if (up < 0.8 || open < 0.45) continue;
      const x0 = pos[a * 3], z0 = pos[a * 3 + 2], patch = Math.sin(x0 * 0.7 + Math.sin(z0 * 0.5) * 2) * 0.5 + Math.sin(z0 * 0.9 + x0 * 0.23) * 0.5;
      if (r() > (earth > 0.5 ? 0.3 + patch * 0.3 : 0.2)) continue;
      let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const p = [0, 1, 2].map((s) => pos[a * 3 + s] + (pos[b * 3 + s] - pos[a * 3 + s]) * u + (pos[c * 3 + s] - pos[a * 3 + s]) * v);
      if (cast(p[0], p[1] + 0.4, p[2], 0, 1, 0, 9) >= 0 && r() < 0.95) continue; // no sun, no grass
      if (p[1] > 205 && r() < (p[1] - 205) / 30) continue; // too cold up there
      if (land.ice?.(p[0], p[2]) && p[1] < 1) continue;
      grass.push(p[0], p[1], p[2], r());
    }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), info: new Float32Array(info), idx: new Uint32Array(idx), solid, grass: new Float32Array(grass) };
}
