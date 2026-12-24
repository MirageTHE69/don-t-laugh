import * as THREE from 'three';
import { rich } from './material.js';
import { CHUNK } from '../shared/rock-mesh.js';

const KEEP = 8, COLS = 64; // slack so pieces do not flicker; how many columns of land the "loaded" picture covers

function blades() { // one small tuft
  const pos = [], nor = [], col = [];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, r = 0.02 + (i % 3) * 0.05, h = 0.11 + (i % 4) * 0.055, w = 0.014, lean = 0.04 + (i % 3) * 0.045, c = Math.cos(a), s = Math.sin(a), at = (x, y, f) => pos.push(c * (r + f) - s * x, y, s * (r + f) + c * x);
    at(-w, -0.04, 0); at(w, -0.04, 0); at(0, h, lean); for (const t of [0, 0, 1]) { nor.push(c * 0.25, 1, s * 0.25); col.push(0.13 + t * 0.27, 0.16 + t * 0.2, 0.05 + t * 0.05); }
  }
  const g = new THREE.BufferGeometry(); for (const [k, v] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3)); return g;
}
// Both sides of a blade catch the light the same way, like real thin grass.
function grassMat() {
  const m = rich('#ffffff', { vertexColors: true, side: THREE.DoubleSide, lite: true, sway: 0.2 }), was = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { was(s, r); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); };
  m.customProgramCacheKey = () => 'level2-grass'; return m;
}

// Keeps the land around the player loaded: fine nearby, rough far away, and the simple version beyond that.
export class Land {
  constructor(scene, { land, mat, fine = 32, far = 96, plants = false }) {
    Object.assign(this, { land, mat, fine, far, plants }); this.group = new THREE.Group(); this.group.userData.land = true; scene.add(this.group); this.tuft = blades(); this.grassMat = grassMat();
    this.parts = new Map(); this.cols = new Map(); this.built = 0; this.workers = []; this.left = 1;
    const F = land.field; this.cx = Math.floor(F.x0 / CHUNK) - 1; this.cz = Math.floor(F.z0 / CHUNK) - 1; this.shown = new THREE.DataTexture(new Uint8Array(COLS * COLS), COLS, COLS, THREE.RedFormat); this.shown.needsUpdate = true;
    this.uniforms = { uCols: { value: this.shown }, uColsAt: { value: new THREE.Vector3(this.cx * CHUNK, this.cz * CHUNK, COLS * CHUNK) } };
    for (let i = 0; i < 2; i++) {
      const w = new Worker(new URL('./rock-worker.js', import.meta.url), { type: 'module' }); w.busy = null; this.workers.push(w);
      w.onmessage = ({ data }) => { const job = w.busy; w.busy = null; if (!this.dead) this.place(job, data.m); };
      w.onerror = () => { const job = w.busy; this.workers = this.workers.filter((o) => o !== w); if (job) job.part.pending = 0; if (!this.workers.length) this.slow = true; };
    }
  }
  // Tell the simple land which columns are completely loaded.
  show(col, on) { if (col.on === on) return; col.on = on; const i = col.x - this.cx, k = col.z - this.cz; if (i < 0 || k < 0 || i >= COLS || k >= COLS) return; this.shown.image.data[k * COLS + i] = on ? 255 : 0; this.shown.needsUpdate = true; for (const p of col.parts) { if (p.mesh) p.mesh.visible = on; } }
  place({ part, size }, m) {
    part.pending = 0; this.clear(part); part.size = size; this.built++; const { col } = part;
    if (m) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 3)); g.setAttribute('info', new THREE.BufferAttribute(m.info, 2)); g.setIndex(new THREE.BufferAttribute(m.idx, 1)); g.computeBoundingSphere();
      part.mesh = new THREE.Mesh(g, this.mat); part.mesh.castShadow = part.mesh.receiveShadow = true; part.mesh.matrixAutoUpdate = false; part.mesh.visible = !!col.on; this.group.add(part.mesh);
      if (m.grass.length) {
        const n = m.grass.length / 4, o = new THREE.InstancedMesh(this.tuft, this.grassMat, n), d = new THREE.Object3D();
        for (let i = 0; i < n; i++) { const r = m.grass[i * 4 + 3]; d.position.set(m.grass[i * 4], m.grass[i * 4 + 1], m.grass[i * 4 + 2]); d.rotation.y = r * 40; d.scale.setScalar(0.65 + r * 0.8); d.updateMatrix(); o.setMatrixAt(i, d.matrix); }
        o.receiveShadow = true; o.computeBoundingSphere(); part.grass = o; this.group.add(o);
      }
    }
    if (col.parts.every((p) => p.size)) this.show(col, true);
  }
  clear(part) { part.mesh?.geometry.dispose(); part.mesh?.removeFromParent(); part.grass?.dispose(); part.grass?.removeFromParent(); part.mesh = part.grass = null; part.size = 0; }
  update(p) {
    const { fine, far: FAR, cols } = this, c = Math.floor(p.x / CHUNK), d = Math.floor(p.z / CHUNK), R = Math.ceil(FAR / CHUNK) + 1, wanted = []; let waiting = 0;
    for (let x = c - R; x <= c + R; x++) for (let z = d - R; z <= d + R; z++) {
      const flat = Math.hypot(Math.max(0, x * CHUNK - p.x, p.x - (x + 1) * CHUNK), Math.max(0, z * CHUNK - p.z, p.z - (z + 1) * CHUNK)), id = x * 4096 + z; let col = cols.get(id);
      if (flat > FAR) { if (col && flat > FAR + KEEP && !col.parts.some((q) => q.pending)) { this.show(col, false); col.parts.forEach((q) => this.clear(q)); cols.delete(id); } continue; }
      if (!col) { const h = this.land.range(x * CHUNK, z * CHUNK); if (!h) continue; col = { x, z, on: false, parts: [] }; for (let y = Math.floor(h[0] / CHUNK); y <= Math.floor(h[1] / CHUNK); y++) col.parts.push({ col, x, y, z, size: 0, pending: 0, mesh: null, grass: null }); cols.set(id, col); }
      for (const part of col.parts) {
        const far = Math.hypot(flat, Math.max(0, part.y * CHUNK - p.y, p.y - (part.y + 1) * CHUNK)); if (part.grass) part.grass.visible = far < 26 && col.on;
        const size = far < fine || (part.size === 0.5 && far < fine + KEEP) ? 0.5 : 1; if (part.size !== size && !part.pending) wanted.push([flat + (part.size ? 40 : 0) + (far - flat) * 0.1, part, size]); if (!part.size && flat < 60) waiting++;
      }
    }
    // Pieces left behind after a long jump.
    for (const [id, col] of cols) if ((Math.abs(col.x - c) > R || Math.abs(col.z - d) > R) && !col.parts.some((q) => q.pending)) { this.show(col, false); col.parts.forEach((q) => this.clear(q)); cols.delete(id); }
    this.left = wanted.length + this.workers.filter((w) => w.busy).length; this.waiting = waiting; // waiting: pieces near you that are not there yet
    if (!wanted.length) return; wanted.sort((a, b) => a[0] - b[0]);
    for (const w of this.workers) { if (w.busy) continue; const job = wanted.shift(); if (!job) break; const [, part, size] = job; part.pending = size; w.busy = { part, size }; w.postMessage({ which: this.land.id, x: part.x, y: part.y, z: part.z, size, plants: this.plants && size < 1 }); }
    if (this.slow) import('../shared/rock-mesh.js').then(({ meshChunk }) => { const j = wanted[0]; if (j && !this.dead) this.place({ part: j[1], size: j[2] }, meshChunk(this.land, j[1].x, j[1].y, j[1].z, j[2], this.plants && j[2] < 1)); });
  }
  dispose() { this.dead = true; this.workers.forEach((w) => w.terminate()); for (const c of this.cols.values()) c.parts.forEach((p) => this.clear(p)); this.mat.dispose(); this.grassMat.dispose(); this.tuft.dispose(); this.shown.dispose(); this.group.removeFromParent(); }
}

// The simple version of a whole mountain, for everything that is far away.
export function farLand(F, mat, step = 2, tile = 32) {
  const g = new THREE.Group(), w = Math.floor((F.nx - 1) / step), h = Math.floor((F.nz - 1) / step), at = (i, k) => F.H[Math.max(0, Math.min(F.nz - 1, k * step)) * F.nx + Math.max(0, Math.min(F.nx - 1, i * step))], s = step * F.cell; g.userData.land = true;
  for (let a = 0; a < w; a += tile) for (let b = 0; b < h; b += tile) {
    const nx = Math.min(tile, w - a), nz = Math.min(tile, h - b), pos = [], nor = [], info = [], idx = [];
    for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) { const I = a + i, K = b + k, gx = (at(I + 1, K) - at(I - 1, K)) / (2 * s), gz = (at(I, K + 1) - at(I, K - 1)) / (2 * s), l = Math.hypot(gx, 1, gz), x = F.x0 + I * s, z = F.z0 + K * s; pos.push(x, at(I, K), z); nor.push(-gx / l, 1 / l, -gz / l); info.push(Math.max(0.35, 1 - Math.max(0, (at(I + 1, K) + at(I - 1, K) + at(I, K + 1) + at(I, K - 1)) / 4 - at(I, K)) * 0.16), 1 - F.steep(x, z)); }
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const q = k * (nx + 1) + i; idx.push(q, q + nx + 1, q + 1, q + 1, q + nx + 1, q + nx + 2); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('info', new THREE.Float32BufferAttribute(info, 2)); geo.setIndex(idx); const o = new THREE.Mesh(geo, mat); o.matrixAutoUpdate = false; o.receiveShadow = true; g.add(o);
  }
  return g;
}
