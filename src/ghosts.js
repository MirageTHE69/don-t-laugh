import * as THREE from 'three';
import { rich } from './material.js';

// A drifting body of cold mist, with folds that deepen towards a torn hem.
function shroud(r, h, seed) {
  const pts = [[0.01, 1], [0.3, 0.985], [0.55, 0.94], [0.76, 0.84], [0.88, 0.7], [0.9, 0.56], [0.86, 0.44], [0.86, 0.32], [0.93, 0.2], [1.03, 0.09], [1.12, 0]].map(([a, b]) => new THREE.Vector2(a * r, b * h));
  const g = new THREE.LatheGeometry(pts, 56), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z), low = Math.max(0, 0.62 - y / h) / 0.62, fold = 1 + (Math.sin(a * 7 + seed) * 0.6 + Math.sin(a * 11 + seed * 3) * 0.4) * 0.13 * low;
    p.setXYZ(i, x * fold, y < h * 0.05 ? (Math.sin(a * 7 + seed) * 0.12 + Math.sin(a * 13 + seed * 2) * 0.07 - 0.03) * h : y, z * fold);
  }
  g.computeVertexNormals(); return g;
}
const veil = (o, h) => rich(o.color, { emissive: o.emissive, transparent: true, side: THREE.DoubleSide, space: 'local', scale: 1.6, bump: 0.5, grain: 0.3, rim: 1.5,
  vcode: `{ float k = clamp(1. - position.y / ${h.toFixed(2)}, 0., 1.); k *= k; transformed.x += sin(uTime * 2.6 + position.y * 7. + ${o.seed.toFixed(1)}) * .07 * k; transformed.z += cos(uTime * 2.1 + position.y * 6. + ${o.seed.toFixed(1)}) * .06 * k - .1 * k; }`,
  code: `float yy = vWP.y / ${h.toFixed(2)}; diffuseColor.a *= smoothstep(-.12, .42, yy + (n1.r - .5) * .35) * ${o.opacity}; diffuseColor.rgb *= mix(.45, 1.1, smoothstep(0., .8, yy)); totalEmissiveRadiance *= .5 + n1.r;` });
const part = (parent, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
const black = new THREE.MeshBasicMaterial({ color: '#05060a' }), glow = new THREE.MeshBasicMaterial({ color: '#fff3c4' }), tooth = new THREE.MeshBasicMaterial({ color: '#cfd8cc' });

export class Ghost {
  constructor(isPip, i = 0) {
    this.isPip = isPip; this.seed = i * 1.7; this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    const r = isPip ? 0.46 : 0.24, h = isPip ? 1.35 : 0.62, y = isPip ? 0 : -0.25;
    this.skin = veil({ color: isPip ? '#c9d8d6' : ['#8fcdb6', '#a9b6e0', '#d2c396'][i % 3], emissive: isPip ? '#22403c' : '#235048', opacity: isPip ? 0.96 : 0.85, seed: this.seed }, h);
    part(this.body, shroud(r, h, this.seed), this.skin, 0, y, 0).castShadow = isPip;
    const ey = y + h * 0.68, ez = r * 0.82, er = isPip ? 0.13 : 0.062;
    this.eyes = [-1, 1].map((s) => { const e = new THREE.Group(); e.position.set(s * r * 0.4, ey, ez * 0.93); this.body.add(e); part(e, new THREE.SphereGeometry(er, 28, 20), black).scale.set(0.85, 1.2, 0.5); part(e, new THREE.SphereGeometry(er * 0.24, 10, 8), glow, 0, 0, er * 0.5); if (isPip) { const tear = part(e, new THREE.CapsuleGeometry(0.022, 0.16, 4, 8), black, s * 0.01, -0.21, -0.012); tear.scale.z = 0.4; tear.rotation.x = -0.1; } return e; });
    this.mouth = new THREE.Group(); this.mouth.position.set(0, y + h * 0.48, ez * (isPip ? 1.04 : 1)); this.body.add(this.mouth);
    part(this.mouth, new THREE.SphereGeometry(isPip ? 0.17 : 0.06, 28, 20), black).scale.z = 0.35;
    if (isPip) for (let t = -2; t <= 2; t++) for (const u of [-1, 1]) part(this.mouth, new THREE.ConeGeometry(0.024, 0.07, 4), tooth, t * 0.052, u * (0.125 - Math.abs(t) * 0.018), 0.05).rotation.x = u > 0 ? Math.PI : 0;
    this.arms = [-1, 1].map((s) => { const a = new THREE.Group(); a.position.set(s * r * 0.85, y + h * 0.5, 0.05); this.body.add(a); const flesh = this.flesh ??= rich(isPip ? '#a9bdbb' : '#a9cdbf', { space: 'local', scale: 3, bump: 0.3, grain: 0.2, rim: 1.3, emissive: '#1b3431' });
      if (isPip) { part(a, new THREE.LatheGeometry([[0.045, 0.02], [0.07, -0.1], [0.085, -0.26], [0.125, -0.4]].map(([q, w]) => new THREE.Vector2(q, w)), 16), this.sleeve ??= rich('#93a8a8', { side: THREE.DoubleSide, space: 'local', scale: 2, bump: 0.5, grain: 0.3, rim: 1.2, emissive: '#1b3431' }));
        part(a, new THREE.SphereGeometry(0.058, 12, 10), flesh, 0, -0.42, 0); for (let f = -1; f <= 2; f++) { const g = part(a, new THREE.ConeGeometry(0.017, 0.2, 7).rotateX(Math.PI), flesh, f * 0.03 - 0.015, -0.53, 0.01); g.rotation.z = (f - 0.5) * 0.16; } }
      else part(a, new THREE.CapsuleGeometry(0.036, 0.1, 6, 10), flesh, 0, -0.08, 0); return a; });
    if (isPip) { // his bell and the scarf from the night he climbed
      const brass = rich('#8a5f26', { space: 'local', side: THREE.DoubleSide, scale: 3, bump: 0.4, grain: 0.4, rim: 1, emissive: '#1c1003' }), red = rich('#a5281f', { space: 'local', scale: 7, bump: 0.6, grain: 0.3, rim: 0.5, emissive: '#2c0705', side: THREE.DoubleSide });
      const bell = this.bell = new THREE.Group(); bell.position.set(0.06, h * 0.93, 0); bell.rotation.z = -0.22; this.body.add(bell);
      part(bell, new THREE.LatheGeometry([[0.03, 0.34], [0.15, 0.3], [0.19, 0.14], [0.29, 0], [0.31, -0.02], [0.27, -0.01], [0.16, 0.14]].map(([a, b]) => new THREE.Vector2(a, b)), 30), brass); part(bell, new THREE.TorusGeometry(0.05, 0.018, 6, 10), brass, 0, 0.38, 0);
      part(this.body, new THREE.TorusGeometry(0.4, 0.075, 12, 40).rotateX(Math.PI / 2), red, 0, h * 0.27, 0);
      // the same messy hair he had when he was alive
      const hair = rich('#4b3524', { space: 'local', scale: 6, bump: 0.5, rim: 0.7 }); for (const [x, z, a, q] of [[-0.2, 0.2, 0.5, 0.2], [-0.27, 0.05, 0.9, 0.18], [0.28, 0.12, -0.8, 0.19], [0.24, 0.22, -0.4, 0.15]]) { const o = part(this.body, new THREE.ConeGeometry(0.032, q * 1.3, 8), hair, x, h * 0.9, z); o.rotation.set(1.9, 0, a, 'ZXY'); }
      this.tail = part(this.body, new THREE.BoxGeometry(0.15, 0.5, 0.04, 3, 8, 1).translate(0, -0.25, 0), red, 0.2, h * 0.27, 0.42);
    }
    this.fresh = true;
  }
  update(t, dt, [x, y, z, yaw, mode, , flight]) {
    const p = this.root.position, far = Math.hypot(p.x - x, p.y - y, p.z - z) > 12, k = far || this.fresh ? 1 : 1 - Math.exp(-11 * dt); this.fresh = false;
    p.x += (x - p.x) * k; p.y += (y - p.y) * k; p.z += (z - p.z) * k;
    this.root.rotation.y += Math.atan2(Math.sin(yaw - this.root.rotation.y), Math.cos(yaw - this.root.rotation.y)) * k;
    const fading = mode === 'banished';
    this.root.visible = mode !== 'sleep' && (!fading || flight != null);
    if (!this.root.visible) this.fresh = true;
    this.pose(t, dt, mode);
    if (flight != null) {
      this.body.rotation.x = -.8 * Math.sin(Math.PI * flight);
      this.body.rotation.z = .4 * Math.sin(Math.PI * flight);
      if (fading) this.body.scale.multiplyScalar(1 - THREE.MathUtils.smoothstep(flight, .46, 1));
    } else if (mode === 'stunned') this.body.rotation.z = .32 + Math.sin(t * 35) * .055;
  }
  pose(t, dt, mode) {
    t += this.seed; const mad = mode === 'hunt' || mode === 'scare', fun = mode === 'laugh' || mode === 'cling', k = 1 - Math.exp(-9 * dt), to = (o, a, v) => { o[a] += (v - o[a]) * k; };
    this.body.position.y = Math.sin(t * 2.1) * 0.09 + (fun ? Math.abs(Math.sin(t * 13)) * 0.09 : 0);
    to(this.body.rotation, 'x', mad ? 0.38 : mode === 'flee' ? -0.35 : 0.04); this.body.rotation.z = Math.sin(t * (fun ? 13 : 1.4)) * (fun ? 0.16 : 0.07);
    this.body.scale.set(1 + Math.sin(t * 3) * 0.025, 1 - Math.sin(t * 3) * 0.035, 1);
    to(this.mouth.scale, 'y', mad ? 1.55 : fun ? 1.1 + Math.sin(t * 20) * 0.4 : mode === 'flee' ? 0.8 : mode === 'ask' ? 0.3 + Math.max(0, Math.sin(t * 11)) * 0.35 * (this.chat ?? 0) : 0.16); to(this.mouth.scale, 'x', mad ? 1.25 : 1);
    for (const e of this.eyes) { const s = mad ? 1.3 : mode === 'listen' ? 1.15 : mode === 'ask' ? 1.12 : fun ? 0.35 : Math.sin(t * 0.9) > 0.985 ? 0.1 : 1; to(e.scale, 'y', s); to(e.scale, 'x', mad ? 1.2 : 1); }
    this.arms.forEach((a, i) => { const s = i ? 1 : -1; to(a.rotation, 'x', mad ? -1.65 + Math.sin(t * 9 + i * 2) * 0.25 : mode === 'cling' ? -1.4 : fun ? -0.8 : -0.25 + Math.sin(t * 2 + i) * 0.2); to(a.rotation, 'z', s * (mode === 'flee' ? 1.9 : mad ? 0.1 : 0.5)); });
    if (this.isPip) { to(this.body.rotation, 'y', mode === 'listen' ? Math.sin(t * 2.5) * 0.5 : 0); this.bell.rotation.z = -0.22 + Math.sin(t * (mad ? 15 : 2.4)) * (mad ? 0.2 : 0.07); this.tail.rotation.x = 0.2 + Math.sin(t * 3) * 0.2; }
  }
}
export class Haunting {
  constructor(scene) { this.pip = new Ghost(true); this.minis = Array.from({ length: 8 }, (_, i) => new Ghost(false, i)); this.all = [this.pip, ...this.minis]; this.light = new THREE.PointLight('#9fe8d2', 0, 13, 1.5); scene.add(this.light, ...this.all.map((g) => g.root)); this.show(null); }
  show(data) { this.data = data; if (!data) { this.all.forEach((g) => { g.root.visible = false; g.fresh = true; }); this.light.intensity = 0; } }
  update(t, dt) {
    if (!this.data) return; this.all.forEach((g, i) => this.data[i] && g.update(t, dt, i && this.data[i][4] === 'cling' ? this.#ride(this.data[i]) : this.data[i]));
    this.light.position.copy(this.pip.root.position).add({ x: Math.sin(this.pip.root.rotation.y) * 1.3, y: 0.7, z: Math.cos(this.pip.root.rotation.y) * 1.3 }); this.light.intensity = this.pip.root.visible ? ({ hunt: 6, ask: 1.5 }[this.data[0][4]] ?? 3.5) : 0;
  }
  // A little ghost sits on your shoulder and looks back over it, so you can see who is laughing at you.
  #ride([x, y, z, yaw, mode]) { return [x + Math.cos(yaw) * -0.36, y - 0.02, z + Math.sin(yaw) * 0.36, yaw + Math.PI - 0.5, mode]; }
  // Pip's face, right in front of you.
  scare(camera, t, dt, left) {
    const g = this.pip, a = Math.min(1, (0.85 - left) * 9), f = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    g.root.visible = true; g.root.position.copy(camera.position).addScaledVector(f, 2.7 - a * 1.25).addScaledVector(up, -0.6).add({ x: Math.sin(t * 71) * 0.035, y: Math.sin(t * 83) * 0.035, z: 0 });
    g.root.rotation.y = Math.atan2(-f.x, -f.z); g.pose(t, dt, 'scare'); g.fresh = true; this.light.position.copy(camera.position).addScaledVector(up, -0.9); this.light.intensity = 0.9;
  }
}
