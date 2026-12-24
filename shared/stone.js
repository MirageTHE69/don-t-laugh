// The toolkit both levels are made with. A land is one function: how far is this point from the nearest rock?
// Negative means inside. Pictures, physics, camera and hands all ask the same function,
// so what you see is what you climb. Unlike a height map it can fold: arches, roofs and caves.

export const REACH = 4; // distances are only exact up to this far away
const CELL = 4;

export const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x, y, z) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function noise3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let u = x - i, v = y - j, w = z - k;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const mix = (a, b, t) => a + (b - a) * t;
  return mix(
    mix(mix(hash(i, j, k), hash(i + 1, j, k), u), mix(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v),
    mix(mix(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), mix(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w);
}
export function randoms(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Smooth joins, so stones grow out of each other instead of looking stacked.
export const join = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
// Weather: long flat layers, dents and small chips. Only close to the surface.
export function weather(d, x, y, z) {
  if (d > 1.6 || d < -1.6) return 0;
  const n = noise3(x / 2.9, y / 1.7, z / 2.9) - 0.5, layers = Math.abs(((y * 0.55 + n * 0.9 + noise3(x / 9, y / 9, z / 9) * 2) % 1) - 0.5);
  return (n * 0.62 + (layers - 0.25) * 0.3 + (noise3(x / 0.85, y / 0.6, z / 0.85) - 0.5) * 0.1) * smooth(1.6, 0.8, Math.abs(d));
}

// ---------- loose stones ----------
// Keeps every stone in a grid, so each question only looks at the stones nearby. Cells fill in when first asked for.
export class Quarry {
  tiles = new Map(); cells = new Map(); solid = []; hollow = [];
  add(list, s) {
    list.push(s); const R = s.far + REACH, c = (v) => Math.floor(v / (CELL * 8)), slot = list === this.solid ? 0 : 1;
    for (let i = c(s.x - R); i <= c(s.x + R); i++) for (let k = c(s.z - R); k <= c(s.z + R); k++) { const id = i * 4096 + k; let t = this.tiles.get(id); if (!t) this.tiles.set(id, t = [[], []]); t[slot].push(s); }
  }
  // A block with soft edges, turned by yaw, pitch and roll.
  block(x, y, z, hx, hy, hz, yaw = 0, pitch = 0, roll = 0, r = 0.3) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch), cz = Math.cos(roll), sz = Math.sin(roll);
    const m = [cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz, -cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz, sy * cx, -sx, cy * cx]; // rows of the inverse of Ry * Rx * Rz
    this.add(this.solid, { x, y, z, far: Math.hypot(hx, hy, hz), d(px, py, pz) {
      px -= x; py -= y; pz -= z;
      const a = Math.abs(m[0] * px + m[1] * py + m[2] * pz) - hx + r, b = Math.abs(m[3] * px + m[4] * py + m[5] * pz) - hy + r, c = Math.abs(m[6] * px + m[7] * py + m[8] * pz) - hz + r;
      const A = a > 0 ? a : 0, B = b > 0 ? b : 0, C = c > 0 ? c : 0;
      return Math.sqrt(A * A + B * B + C * C) + Math.min(Math.max(a, b, c), 0) - r;
    } });
  }
  // A tunnel between two points. The width may change along the way.
  tunnel(a, b, ra, rb) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l2 = dx * dx + dy * dy + dz * dz;
    this.add(this.hollow, { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, far: Math.sqrt(l2) / 2 + Math.max(ra, rb), d(x, y, z) {
      x -= a[0]; y -= a[1]; z -= a[2]; const t = Math.max(0, Math.min(1, (x * dx + y * dy + z * dz) / l2));
      return Math.sqrt((x - dx * t) ** 2 + (y - dy * t) ** 2 + (z - dz * t) ** 2) - ra - (rb - ra) * t;
    } });
  }
  at(x, y, z) {
    const i = Math.floor(x / CELL), j = Math.floor(y / CELL), k = Math.floor(z / CELL), id = (i + 512) * 1048576 + (j + 512) * 1024 + k + 512;
    let e = this.cells.get(id); if (e !== undefined) return e; e = null;
    const t = this.tiles.get((i >> 3) * 4096 + (k >> 3)), mid = CELL / 2, X = i * CELL + mid, Y = j * CELL + mid, Z = k * CELL + mid;
    if (t) for (const slot of [0, 1]) for (const s of t[slot]) { if (Math.hypot(s.x - X, s.y - Y, s.z - Z) > s.far + REACH + 3.5 || s.d(X, Y, Z) > REACH + mid * 1.74) continue; (e ??= [[], []])[slot].push(s); }
    this.cells.set(id, e); return e;
  }
}

// ---------- rolling ground ----------
// Squared distance from a point to a triangle.
function toTriangle(px, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz) {
  const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az, apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz; if (d1 <= 0 && d2 <= 0) return apx * apx + apy * apy + apz * apz;
  const bpx = px - bx, bpy = py - by, bpz = pz - bz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz; if (d3 >= 0 && d4 <= d3) return bpx * bpx + bpy * bpy + bpz * bpz;
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3), x = apx - abx * v, y = apy - aby * v, z = apz - abz * v; return x * x + y * y + z * z; }
  const cpx = px - cx, cpy = py - cy, cpz = pz - cz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz; if (d6 >= 0 && d5 <= d6) return cpx * cpx + cpy * cpy + cpz * cpz;
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6), x = apx - acx * w, y = apy - acy * w, z = apz - acz * w; return x * x + y * y + z * z; }
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)), x = bpx - (cx - bx) * w, y = bpy - (cy - by) * w, z = bpz - (cz - bz) * w; return x * x + y * y + z * z; }
  const k = 1 / (va + vb + vc), v = vb * k, w = vc * k, x = apx - abx * v - acx * w, y = apy - aby * v - acy * w, z = apz - abz * v - acz * w; return x * x + y * y + z * z;
}
// A height map that also knows the true distance to its surface, on steep ground too.
export class Field {
  constructor(x0, z0, nx, nz, cell, H) {
    Object.assign(this, { x0, z0, nx, nz, cell, H }); const n = nx * nz, R = Math.ceil(REACH / cell) + 1;
    this.ring = Math.ceil(REACH / cell);
    const spread = (pick) => { const a = new Float32Array(n), b = new Float32Array(n); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let v = H[j * nx + i]; for (let q = Math.max(0, i - R + 1); q <= Math.min(nx - 1, i + R); q++) v = pick(v, H[j * nx + q]); a[j * nx + i] = v; } for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let v = a[j * nx + i]; for (let q = Math.max(0, j - R + 1); q <= Math.min(nz - 1, j + R); q++) v = pick(v, a[q * nx + i]); b[j * nx + i] = v; } return b; };
    this.hi = spread(Math.max); this.lo = spread(Math.min);
    const s = new Float32Array(n), at = (i, j) => H[Math.max(0, Math.min(nz - 1, j)) * nx + Math.max(0, Math.min(nx - 1, i))]; // how much of a cliff each corner is
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) s[j * nx + i] = smooth(0.95, 1.9, Math.hypot(at(i + 1, j) - at(i - 1, j), at(i, j + 1) - at(i, j - 1)) / (2 * cell)); this.st = s;
  }
  heightAt(x, z) {
    const gx = (x - this.x0) / this.cell, gz = (z - this.z0) / this.cell, i = Math.floor(gx), j = Math.floor(gz), { nx, nz, H } = this; if (i < 0 || j < 0 || i >= nx - 1 || j >= nz - 1) return -1000;
    const fx = gx - i, fz = gz - j, k = j * nx + i, a = H[k], b = H[k + 1], c = H[k + nx], d = H[k + nx + 1]; return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  }
  slopeAt(x, z, r = this.cell) { return Math.hypot(this.heightAt(x + r, z) - this.heightAt(x - r, z), this.heightAt(x, z + r) - this.heightAt(x, z - r)) / (2 * r); }
  steep(x, z) {
    const { nx, nz, st } = this, gx = Math.max(0, Math.min(nx - 1.001, (x - this.x0) / this.cell)), gz = Math.max(0, Math.min(nz - 1.001, (z - this.z0) / this.cell)), i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, k = j * nx + i;
    return (st[k] * (1 - u) + st[k + 1] * u) * (1 - v) + (st[k + nx] * (1 - u) + st[k + nx + 1] * u) * v;
  }
  dist(x, y, z) {
    const { x0, z0, nx, nz, cell, H, ring } = this, gx = (x - x0) / cell, gz = (z - z0) / cell, i0 = Math.floor(gx), j0 = Math.floor(gz); if (i0 < 0 || j0 < 0 || i0 >= nx - 1 || j0 >= nz - 1) return REACH;
    const q = j0 * nx + i0; if (y > this.hi[q] + REACH) return REACH; if (y < this.lo[q] - REACH) return -REACH;
    let best = REACH * REACH;
    for (let r = 0; r <= ring; r++) {
      if (r > 0) { const free = (r - 1) * cell + Math.min(x - x0 - i0 * cell, z - z0 - j0 * cell, x0 + (i0 + 1) * cell - x, z0 + (j0 + 1) * cell - z); if (free * free > best) break; }
      for (let j = Math.max(0, j0 - r); j <= Math.min(nz - 2, j0 + r); j++) for (let i = Math.max(0, i0 - r), step = Math.abs(j - j0) === r ? 1 : Math.max(1, 2 * r); i <= Math.min(nx - 2, i0 + r); i++) {
        if (step > 1 && i !== i0 - r && i !== i0 + r) { i = i0 + r - 1; continue; }
        const k = j * nx + i, a = H[k], b = H[k + 1], c = H[k + nx], d = H[k + nx + 1], X = x0 + i * cell, Z = z0 + j * cell, X1 = X + cell, Z1 = Z + cell;
        const ex = x < X ? X - x : x > X1 ? x - X1 : 0, ez = z < Z ? Z - z : z > Z1 ? z - Z1 : 0, top = Math.max(a, b, c, d), low = Math.min(a, b, c, d), ey = y > top ? y - top : y < low ? low - y : 0; if (ex * ex + ey * ey + ez * ez >= best) continue;
        const u = toTriangle(x, y, z, X, a, Z, X, c, Z1, X1, b, Z), v = toTriangle(x, y, z, X1, d, Z1, X1, b, Z, X, c, Z1); if (u < best) best = u; if (v < best) best = v;
      }
    }
    const d = Math.sqrt(best); return y >= this.heightAt(x, z) ? d : -d;
  }
}

// ---------- questions you can ask any land ----------
export function toLand(dist, more = {}) {
  // The way out of the rock. Fills `out` with a unit vector; a larger e gives a calmer answer.
  function slope(x, y, z, e, out) {
    const a = dist(x + e, y - e, z - e), b = dist(x - e, y - e, z + e), c = dist(x - e, y + e, z - e), d = dist(x + e, y + e, z + e);
    const nx = a - b - c + d, ny = -a - b + c + d, nz = -a + b - c + d, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    out.x = nx / l; out.y = ny / l; out.z = nz / l; return out;
  }
  // Walk along a line until rock is closer than `skin`. Gives the distance walked, or -1 if the way is free.
  function cast(x, y, z, dx, dy, dz, max, skin = 0.01) {
    for (let t = 0, i = 0; t < max && i < 150; i++) {
      const d = dist(x + dx * t, y + dy * t, z + dz * t) - skin; if (d < 0.004) return t;
      t += Math.max(0.015, d * 0.8);
    }
    return -1;
  }
  // The floor under a point, or null.
  function floorAt(x, y, z, up = 0.5, down = 1) {
    if (dist(x, y + up, z) < 0.02) return null;
    const t = cast(x, y + up, z, 0, -1, 0, up + down); return t < 0 ? null : y + up - t;
  }
  return { dist, slope, cast, floorAt, ...more };
}
