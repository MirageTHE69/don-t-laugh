import * as THREE from 'three';

// Sculpts smooth bodies from simple shapes. Shapes in one group melt together; groups stay separate, like layers of clothing.
// shape: { a, b?, r, r2?, g, w: {bone: weight}, c: colour }   r may be [x,y,z] for an ellipsoid.
export function sculpt(shapes, groups, dirOf) {
  const pos = [], nor = [], col = [], si = [], sw = [], idx = [], C = new THREE.Color();
  for (const s of shapes) { s.e = Array.isArray(s.r); s.R = s.e ? Math.max(...s.r) : Math.max(s.r, s.r2 ?? s.r); s.b ??= s.a; C.set(s.c); const g = C.r * 0.3 + C.g * 0.55 + C.b * 0.15; s.rgb = [C.r, C.g, C.b].map((v) => (v + (g - v) * 0.2) * 0.88); }
  const dist = (s, x, y, z) => {
    if (s.e) { const [rx, ry, rz] = s.r, dx = x - s.a[0], dy = y - s.a[1], dz = z - s.a[2], k0 = Math.hypot(dx / rx, dy / ry, dz / rz), k1 = Math.hypot(dx / rx ** 2, dy / ry ** 2, dz / rz ** 2); return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1; }
    const bx = s.b[0] - s.a[0], by = s.b[1] - s.a[1], bz = s.b[2] - s.a[2], px = x - s.a[0], py = y - s.a[1], pz = z - s.a[2], l = bx * bx + by * by + bz * bz;
    const t = l ? Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / l)) : 0; return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (s.r + ((s.r2 ?? s.r) - s.r) * t);
  };
  for (const [name, { k = 0.04, h = 0.02 }] of Object.entries(groups)) {
    const list = shapes.filter((s) => s.g === name); if (!list.length) continue;
    const pad = h * 2 + k * 0.5, lo = [0, 1, 2].map((i) => Math.min(...list.map((s) => Math.min(s.a[i], s.b[i]) - (s.e ? s.r[i] : s.R))) - pad), hi = [0, 1, 2].map((i) => Math.max(...list.map((s) => Math.max(s.a[i], s.b[i]) + (s.e ? s.r[i] : s.R))) + pad);
    const n = lo.map((v, i) => Math.ceil((hi[i] - v) / h) + 1), F = new Float32Array(n[0] * n[1] * n[2]).fill(1), at = (i, j, l) => (l * n[1] + j) * n[0] + i;
    for (const s of list) {
      const m = k + h * 2, r = [0, 1, 2].map((i) => { const q = s.e ? s.r[i] : s.R; return [Math.max(0, Math.floor((Math.min(s.a[i], s.b[i]) - q - m - lo[i]) / h)), Math.min(n[i] - 1, Math.ceil((Math.max(s.a[i], s.b[i]) + q + m - lo[i]) / h))]; });
      for (let l = r[2][0]; l <= r[2][1]; l++) for (let j = r[1][0]; j <= r[1][1]; j++) for (let i = r[0][0]; i <= r[0][1]; i++) {
        const d = dist(s, lo[0] + i * h, lo[1] + j * h, lo[2] + l * h), q = at(i, j, l), o = F[q], e = Math.max(k - Math.abs(d - o), 0) / k; F[q] = Math.min(d, o) - e * e * k * 0.25;
      }
    }
    // Surface nets.
    const cell = new Int32Array(F.length).fill(-1), base = pos.length / 3; let count = 0;
    for (let l = 0; l < n[2] - 1; l++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
      let mask = 0; const v = []; for (let c = 0; c < 8; c++) { const d = F[at(i + (c & 1), j + ((c >> 1) & 1), l + (c >> 2))]; v.push(d); if (d < 0) mask |= 1 << c; }
      if (mask === 0 || mask === 255) continue; let x = 0, y = 0, z = 0, m = 0;
      for (let c = 0; c < 8; c++) for (const b of [1, 2, 4]) if (!(c & b)) { const d = c | b; if ((v[c] < 0) !== (v[d] < 0)) { const t = v[c] / (v[c] - v[d]); x += (c & 1) + (b === 1 ? t : 0); y += ((c >> 1) & 1) + (b === 2 ? t : 0); z += (c >> 2) + (b === 4 ? t : 0); m++; } }
      const X = lo[0] + (i + x / m) * h, Y = lo[1] + (j + y / m) * h, Z = lo[2] + (l + z / m) * h; pos.push(X, Y, Z); cell[at(i, j, l)] = base + count++;
      const gx = v[1] + v[3] + v[5] + v[7] - v[0] - v[2] - v[4] - v[6], gy = v[2] + v[3] + v[6] + v[7] - v[0] - v[1] - v[4] - v[5], gz = v[4] + v[5] + v[6] + v[7] - v[0] - v[1] - v[2] - v[3], g = Math.hypot(gx, gy, gz) || 1; nor.push(gx / g, gy / g, gz / g);
      // The nearest shapes decide which bones move this point, and its colour.
      const W = {}, rgb = [0, 0, 0]; let tw = 0, best = Infinity; const ds = list.map((s) => { const d = dist(s, X, Y, Z); best = Math.min(best, d); return d; });
      list.forEach((s, q) => { const e = Math.exp(-(ds[q] - best) * 38), ce = Math.exp(-(ds[q] - best) * 130); if (e < 0.02) return; for (const b in s.w) W[b] = (W[b] ?? 0) + s.w[b] * e; tw += ce; for (let a = 0; a < 3; a++) rgb[a] += s.rgb[a] * ce; });
      const top = Object.entries(W).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, b) => a + b[1], 0); for (let q = 0; q < 4; q++) { si.push(top[q] ? +top[q][0] : 0); sw.push(top[q] ? top[q][1] / sum : 0); }
      col.push(rgb[0] / tw, rgb[1] / tw, rgb[2] / tw);
    }
    const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); };
    for (let l = 1; l < n[2] - 1; l++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
      const o = F[at(i, j, l)] < 0;
      if (o !== F[at(i + 1, j, l)] < 0) quad(cell[at(i, j - 1, l - 1)], cell[at(i, j, l - 1)], cell[at(i, j - 1, l)], cell[at(i, j, l)], !o);
      if (o !== F[at(i, j + 1, l)] < 0) quad(cell[at(i - 1, j, l - 1)], cell[at(i - 1, j, l)], cell[at(i, j, l - 1)], cell[at(i, j, l)], !o);
      if (o !== F[at(i, j, l + 1)] < 0) quad(cell[at(i - 1, j - 1, l)], cell[at(i, j - 1, l)], cell[at(i - 1, j, l)], cell[at(i, j, l)], !o);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.setIndex(idx); return g;
}
