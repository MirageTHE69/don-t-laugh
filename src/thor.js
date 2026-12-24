// The thunder armour of the old mask: iron, leather, fur and goat horns, a storm-blue cape and a stone hammer.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rich, noiseTex, uTime } from './material.js';
import { WAKE } from '../shared/thor.js';

const V = THREE.Vector3, Q = THREE.Quaternion, M = THREE.Matrix4, E = THREE.Euler, ease = THREE.MathUtils.smoothstep, UP = new V(0, 1, 0);
const at = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => g.applyMatrix4(new M().compose(new V(x, y, z), new Q().setFromEuler(new E(rx, ry, rz)), new V(sx, sy, sz)));
const box = (w, h, d, ...p) => at(new THREE.BoxGeometry(w, h, d), ...p), ball = (r, ...p) => at(new THREE.SphereGeometry(r, 20, 14), ...p), tube = (pts, r, n = 14) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new V(...p))), n, r, 7);
const join = (l) => mergeGeometries(l.map((g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal'].includes(k)) n.deleteAttribute(k); return n; }));

const mats = () => ({
  iron: rich('#59616d', { space: 'local', scale: 5, bump: 0.55, grain: 0.35, rim: 1.1, emissive: '#080b11' }), dark: rich('#2b2f38', { space: 'local', scale: 4, bump: 0.7, grain: 0.35, rim: 0.7 }), bronze: rich('#94662f', { space: 'local', scale: 6, bump: 0.4, grain: 0.3, rim: 0.9, emissive: '#170c02' }),
  leather: rich('#4a3122', { space: 'local', scale: 7, bump: 0.9, grain: 0.4, rim: 0.3 }), horn: rich('#a89470', { space: 'local', scale: 3, streak: 4, bump: 0.8, grain: 0.35, rim: 0.4 }), fur: rich('#5b5148', { space: 'local', scale: 9, bump: 1.6, grain: 0.9, rim: 0.5 }), stone: rich('#5f646e', { space: 'local', scale: 3.2, bump: 1.3, grain: 0.5, rim: 0.7, flatShading: true }),
  rune: new THREE.MeshBasicMaterial({ color: '#8fe3ff', toneMapped: false }), beard: rich('#8a4b22', { space: 'local', scale: 8, streak: 0.2, bump: 1.4, grain: 0.5, rim: 0.4 }),
});
const strokes = (list, d) => list.map(([x, y, l, a]) => box(0.014, l, 0.012, x, y, d, 0, 0, a)); // little carved lines
function helmet(m) { // around the head: its middle is at (0, .2, 0)
  const g = new THREE.Group(), add = (geo, mat) => { const o = new THREE.Mesh(geo, mat); o.castShadow = true; g.add(o); return o; };
  add(join([at(new THREE.SphereGeometry(0.232, 28, 14, 0, 6.2832, 0, 1.62), 0, 0.225, -0.012, -0.12, 0, 0, 1, 1.02, 1.02)]), m.iron);
  add(join([at(new THREE.TorusGeometry(0.232, 0.021, 8, 40), 0, 0.222, -0.012, 1.45, 0, 0), at(new THREE.TorusGeometry(0.235, 0.018, 8, 30, 3.0), 0, 0.225, -0.01, 0, 1.5708, 0.07), ...[-1, 1].map((s) => at(new THREE.CylinderGeometry(0.055, 0.062, 0.05, 14), s * 0.222, 0.27, 0, 0, 0, 1.5708))]), m.bronze);
  // The mask: brow, nose guard and cheeks. The eyes stay open and shine.
  const face = new THREE.Shape(); face.moveTo(-0.2, 0.1); face.lineTo(0.2, 0.1); face.lineTo(0.205, -0.03); face.lineTo(0.15, -0.165); face.lineTo(0.065, -0.115); face.lineTo(0.035, -0.02); face.lineTo(0.0, -0.07); face.lineTo(-0.035, -0.02); face.lineTo(-0.065, -0.115); face.lineTo(-0.15, -0.165); face.lineTo(-0.205, -0.03);
  for (const s of [-1, 1]) { const h = new THREE.Path(); h.moveTo(s * 0.035, 0.018); h.lineTo(s * 0.135, 0.05); h.lineTo(s * 0.145, 0.02); h.lineTo(s * 0.06, -0.012); face.holes.push(h); }
  const plate = new THREE.ExtrudeGeometry(face, { depth: 0.02, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1 }), p = plate.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), a = x / 0.215, r = 0.222 + p.getZ(i); p.setXYZ(i, Math.sin(a) * r * 1.02, p.getY(i) + 0.215, Math.cos(a) * r - 0.004); } plate.computeVertexNormals(); add(plate, m.dark);
  add(join([-1, 1].map((s) => box(0.1, 0.03, 0.01, s * 0.088, 0.236, 0.196, 0, s * 0.42, s * 0.28))), m.rune); add(join(strokes([[0, 0.335, 0.07, 0], [0.014, 0.35, 0.03, 0.8], [0.014, 0.33, 0.03, 0.8]], 0.215)), m.rune);
  for (const s of [-1, 1]) { const h = tube([[s * 0.2, 0.29, 0], [s * 0.31, 0.37, -0.03], [s * 0.37, 0.47, -0.12], [s * 0.35, 0.53, -0.24], [s * 0.3, 0.5, -0.31]], 1, 26), q = h.attributes.position, c = new THREE.CatmullRomCurve3([[s * 0.2, 0.29, 0], [s * 0.31, 0.37, -0.03], [s * 0.37, 0.47, -0.12], [s * 0.35, 0.53, -0.24], [s * 0.3, 0.5, -0.31]].map((v) => new V(...v))), k = new V(), n = new V(); for (let i = 0; i < q.count; i++) { const t = Math.floor(i / 8) / 26; c.getPointAt(Math.min(1, t), k); n.fromBufferAttribute(q, i).sub(k); const r = 0.05 * (1 - t) ** 0.8 * (1 + 0.1 * Math.sin(t * 60)) + 0.004; q.setXYZ(i, k.x + n.x * r, k.y + n.y * r, k.z + n.z * r); } h.computeVertexNormals(); add(h, m.horn); }
  const plait = []; for (const s of [-1, 0, 1]) for (let i = 0; i < 5 - Math.abs(s); i++) plait.push(ball(0.036 - i * 0.004, s * (0.065 - i * 0.004), 0.05 - i * 0.045, 0.17 + (s ? 0 : 0.02) - i * 0.006, 0, 0, 0, 1, 0.9, 0.8)); add(join(plait), m.beard); add(join([-1, 0, 1].map((s) => at(new THREE.TorusGeometry(0.026, 0.008, 6, 14), s * 0.053, -0.075 + (s ? 0 : -0.04), 0.155, 1.57, 0, 0))), m.bronze); return g;
}
function chest(m) { // middle of the chest at the origin, facing +z
  const g = new THREE.Group(), add = (geo, mat) => { const o = new THREE.Mesh(geo, mat); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const plate = new THREE.SphereGeometry(0.255, 28, 16, 0, 6.2832, 0.5, 1.75), p = plate.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 0.98, p.getY(i) * 0.92, p.getZ(i) * (p.getZ(i) > 0 ? 0.86 : 0.6)); plate.computeVertexNormals(); add(plate, m.dark);
  add(join([at(new THREE.CylinderGeometry(0.105, 0.115, 0.03, 28), 0, 0.03, 0.222, 1.5, 0, 0), at(new THREE.TorusGeometry(0.108, 0.013, 8, 30), 0, 0.03, 0.234, -0.07, 0, 0)]), m.bronze); add(join(strokes([[0, 0.03, 0.15, 0], [0.028, 0.062, 0.07, 0.75], [-0.028, 0.062, 0.07, -0.75], [0.02, -0.006, 0.05, 0.75], [-0.02, -0.006, 0.05, -0.75]], 0.246)), m.rune);
  add(join([at(new THREE.TorusGeometry(0.212, 0.036, 8, 30), 0, -0.2, 0.012, 1.5708, 0, 0, 1, 0.84, 1.15), ...[-1, 1].map((s) => box(0.045, 0.3, 0.02, s * 0.115, 0.06, 0.196, -0.18, s * 0.45, s * 0.22))]), m.leather);
  const plates = []; for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.2832; plates.push(at(new THREE.BoxGeometry(0.125, 0.19, 0.018).translate(0, -0.095, 0), Math.sin(a) * 0.218, -0.215, Math.cos(a) * 0.182 + 0.01, -0.22, a, 0)); } add(join(plates.filter((_, i) => i % 2 === 0)), m.iron); add(join(plates.filter((_, i) => i % 2)), m.leather);
  const tuft = [], fur = []; for (let i = 0; i < 74; i++) { const a = (i / 74) * 6.2832 * 3, q = i / 74, s = Math.sin(a), c = Math.cos(a), r = 0.19 + (i % 3) * 0.035; fur.push(at(new THREE.ConeGeometry(0.05, 0.16, 5).translate(0, 0.05, 0), s * r * 1.28, 0.205 - (i % 3) * 0.032, c * r * 0.82 - 0.03, Math.cos(a) * 2.0, 0, -Math.sin(a) * 2.0)); } add(join(fur.concat(tuft)), m.fur); return g;
}
const shoulder = (m) => { const g = new THREE.Group(), add = (geo, mat) => { const o = new THREE.Mesh(geo, mat); o.castShadow = true; g.add(o); }; add(join([0, 1, 2].map((i) => at(new THREE.SphereGeometry(0.128 - i * 0.008, 18, 8, 0, 6.2832, 0, 1.35), 0, 0.02 - i * 0.048, 0, 0, 0, 0, 1, 0.75, 1))), m.iron); add(join([at(new THREE.ConeGeometry(0.03, 0.09, 7), 0, 0.14, 0), at(new THREE.TorusGeometry(0.12, 0.012, 6, 24), 0, -0.065, 0, 1.5708)]), m.bronze); return g; };
const bracer = (m) => { const g = new THREE.Group(), add = (geo, mat) => { const o = new THREE.Mesh(geo, mat); o.castShadow = true; g.add(o); }; add(new THREE.CylinderGeometry(0.083, 0.066, 0.17, 16, 1, false), m.dark); add(join([-0.075, 0.075].map((y) => at(new THREE.TorusGeometry(0.075 + y * 0.09, 0.011, 6, 20), 0, y, 0, 1.5708))), m.bronze); add(join([0, 2.1, 4.2].map((a) => at(new THREE.BoxGeometry(0.012, 0.1, 0.01).translate(0, 0, 0.078), 0, 0, 0, 0, a, 0))), m.rune); return g; };
function hammer(m) { // the hand is at the origin, the head is up
  const g = new THREE.Group(), add = (geo, mat) => { const o = new THREE.Mesh(geo, mat); o.castShadow = true; g.add(o); };
  const head = new THREE.BoxGeometry(0.44, 0.23, 0.23, 5, 3, 3), p = head.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + Math.abs(x) * 0.42, r = 1 + (Math.sin(x * 31 + y * 47) * Math.cos(z * 39 + x * 13)) * 0.05; p.setXYZ(i, x * r, y * k * r, z * k * r); } head.computeVertexNormals(); add(at(head, 0, 0.46, 0), m.stone);
  add(join([-0.12, 0.12].map((x) => box(0.035, 0.265, 0.265, x, 0.46, 0)).concat([box(0.09, 0.3, 0.09, 0, 0.45, 0), at(new THREE.CylinderGeometry(0.032, 0.036, 0.03, 12), 0, -0.125, 0), at(new THREE.TorusGeometry(0.045, 0.01, 6, 16), 0, -0.18, 0)])), m.bronze); add(join([at(new THREE.CylinderGeometry(0.025, 0.028, 0.46, 12), 0, 0.12, 0), ...Array.from({ length: 7 }, (_, i) => at(new THREE.TorusGeometry(0.028, 0.006, 5, 12), 0, -0.09 + i * 0.045, 0, 1.4))]), m.leather);
  add(join([-1, 1].flatMap((s) => strokes([[0, 0.46, 0.15, 0], [0.028, 0.49, 0.07, 0.75], [-0.028, 0.43, 0.07, 0.75]], s * 0.142)).concat([-1, 1].map((s) => at(new THREE.TorusGeometry(0.07, 0.008, 5, 20), s * 0.226, 0.46, 0, 0, 1.5708)))), m.rune); return g;
}

export const thorMask = () => { const g = helmet(mats()); g.children.forEach((o) => { o.position.y = -0.1; }); g.scale.setScalar(1.5); return g; };

// Jagged light between two points. A few are kept and used again and again.
export class Bolts {
  constructor(scene, count = 9) {
    this.light = new THREE.PointLight('#a8dcff', 0, 70, 1.1); scene.add(this.light); this.flash = 0; this.N = 26;
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'attribute vec2 k; attribute float fade; varying vec2 v; varying float f; void main(){ v=k; f=fade; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; varying float f; void main(){ float d=abs(v.x), c=smoothstep(.22,.05,d), g=pow(max(0.,1.-d),2.5); gl_FragColor=vec4(vec3(.25,.55,1.5)*g+vec3(2.6,3.,3.2)*c, 1.)*f; }' });
    this.list = Array.from({ length: count }, () => { const g = new THREE.BufferGeometry(), n = this.N * 3 * 2; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('fade', new THREE.BufferAttribute(new Float32Array(n), 1)); const k = new Float32Array(n * 2), idx = []; for (let i = 0; i < n; i++) { k[i * 2] = i % 2 ? 1 : -1; k[i * 2 + 1] = (Math.floor(i / 2) % this.N) / this.N; if (i % 2 === 0 && Math.floor(i / 2) % this.N < this.N - 1) idx.push(i, i + 1, i + 2, i + 2, i + 1, i + 3); } g.setAttribute('k', new THREE.BufferAttribute(k, 2)); g.setIndex(idx); const o = new THREE.Mesh(g, this.mat); o.frustumCulled = false; o.visible = false; scene.add(o); return { o, t: 0, secs: 1 }; });
  }
  strike(from, to, eye, { width = 0.4, secs = 0.38, light = 1, rough = 0.09 } = {}) {
    const b = this.list.find((q) => q.t <= 0) ?? this.list[0]; b.t = b.secs = secs; b.o.visible = true; const { N } = this, pos = b.o.geometry.attributes.position, d = new V().subVectors(to, from), len = d.length(), main = [], side = new V(), look = new V();
    const jag = (a, c, n, r) => { const out = [], e = new V().subVectors(c, a), l = e.length(); for (let i = 0; i < n; i++) { const t = i / (n - 1), w = Math.sin(t * Math.PI) * 0.7 + (t > 0 && t < 1 ? 0.3 : 0); out.push(a.clone().addScaledVector(e, t).add(new V(Math.random() - 0.5, (Math.random() - 0.5) * 0.4, Math.random() - 0.5).multiplyScalar(l * r * w))); } return out; };
    main.push(...jag(from, to, N, rough)); const arms = [main, ...[0.3, 0.55].map((t) => { const s = main[Math.floor(N * (t + Math.random() * 0.15))]; return jag(s, s.clone().addScaledVector(d, 0.22 + Math.random() * 0.15).add(new V(Math.random() - 0.5, 0, Math.random() - 0.5).multiplyScalar(len * 0.4)), N, rough); })];
    arms.forEach((line, a) => line.forEach((p, i) => { const q = line[Math.min(N - 1, i + 1)], o = line[Math.max(0, i - 1)]; side.subVectors(q, o).cross(look.subVectors(eye, p)).normalize().multiplyScalar(width * (a ? 0.4 : 1) * (a ? 1 - i / N : 1)); const k = (a * N + i) * 2; pos.setXYZ(k, p.x - side.x, p.y - side.y, p.z - side.z); pos.setXYZ(k + 1, p.x + side.x, p.y + side.y, p.z + side.z); })); pos.needsUpdate = true;
    if (light) { this.light.position.copy(to).y += 1.5; this.flash = Math.max(this.flash, light); }
  }
  update(dt) { this.flash = Math.max(0, this.flash - dt * 3.2); this.light.intensity = this.flash * 90 * (0.6 + Math.random() * 0.4); for (const b of this.list) { if (b.t <= 0) continue; b.t -= dt; if (b.t <= 0) { b.o.visible = false; continue; } const f = (b.t / b.secs) * (0.55 + Math.random() * 0.45); b.o.geometry.attributes.fade.array.fill(f); b.o.geometry.attributes.fade.needsUpdate = true; } }
}

const CW = 7, CH = 9; // the cape is a small net of points
export class ThorSuit {
  constructor(avatar) {
    this.avatar = avatar; this.t = 0; this.amount = 0; const m = this.m = mats(), arm = [shoulder, bracer].flatMap((f) => [0, 1].map((i) => ({ make: f, i })));
    this.parts = [{ key: 'chest', o: chest(m), at: 0.32 }, ...arm.map((a) => ({ key: a.make === shoulder ? 'shoulder' : 'bracer', i: a.i, o: a.make(m), at: a.make === shoulder ? 0.42 + a.i * 0.05 : 0.52 + a.i * 0.05 })), { key: 'helmet', o: helmet(m), at: 0.72 }, { key: 'hammer', o: this.hammer = hammer(m), at: 0.9 }];
    this.group = new THREE.Group(); this.parts.forEach((p, k) => { p.from = new V(Math.sin(k * 2.4) * 3.4, 4.5 + (k % 3) * 1.6, Math.cos(k * 2.4) * 3.4); p.o.visible = false; this.group.add(p.o); });
    const g = new THREE.PlaneGeometry(1, 1, CW - 1, CH - 1); this.cloth = g; this.cape = new THREE.Mesh(g, rich('#26365c', { side: THREE.DoubleSide, space: 'local', scale: 7, bump: 0.45, grain: 0.3, rim: 0.7, emissive: '#04070f' })); const cloth = this.cape.material, was = cloth.onBeforeCompile; cloth.onBeforeCompile = (s, r) => { was(s, r); s.vertexShader = s.vertexShader.replace('vWP = position * 1.0;', 'vWP = vec3(uv * vec2(.8, 1.1), 0.);'); }; cloth.customProgramCacheKey = () => 'thor-cape'; this.cape.castShadow = this.cape.receiveShadow = true; this.cape.frustumCulled = false; this.cape.visible = false; this.p = Array.from({ length: CW * CH }, () => new V()); this.old = this.p.map((v) => v.clone());
    this.glow = new THREE.PointLight('#7fd4ff', 0, 7, 1.4); this.group.add(this.glow); avatar.frame.add(this.group); this.free = new THREE.Group(); // the cape and a flying hammer live in the world
    this.aura = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.15, 5, 28, 1, true).translate(0, 2.4, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime, n: { value: noiseTex }, k: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; uniform float uTime,k; uniform sampler2D n; void main(){ float a=texture2D(n,vec2(u.x*2.,u.y*.35-uTime*.9)).r, b=smoothstep(.55,.8,a)*(1.-u.y)*smoothstep(0.,.08,u.y); gl_FragColor=vec4(vec3(.35,.8,1.6)*b*k,1.); }' })); this.aura.visible = false; this.group.add(this.aura);
  }
  bone(key, i) { const { motion, bones: b } = this.avatar; return motion ? { chest: motion.chest, helmet: motion.head, shoulder: motion.arms[i]?.[0], bracer: motion.arms[i]?.[1], hammer: motion.arms[0][2] }[key] : { chest: b[1], helmet: b[2], shoulder: b[3 + i * 2], bracer: b[4 + i * 2], hammer: b[4] }[key]; }
  // Where a piece belongs right now, in the space of the climber.
  socket(p, out, turn) {
    const { frame, motion } = this.avatar, b = this.bone(p.key, p.i), inv = frame.getWorldQuaternion(new Q()).invert(), rot = (o) => inv.clone().multiply(o.getWorldQuaternion(new Q())), local = (o, v) => frame.worldToLocal(o.localToWorld(v));
    if (p.key === 'chest') { out.copy(local(b, new V(0, motion ? 0.15 : 0.13, 0.01))); turn.copy(rot(b)); }
    else if (p.key === 'helmet') { out.copy(local(b, new V(0, motion ? -0.02 : -0.03, 0.01))); turn.copy(rot(b)); }
    else if (p.key === 'shoulder') { out.copy(local(b, new V(0, 0, 0))); turn.copy(rot(this.bone('chest'))).multiply(new Q().setFromEuler(new E(0, 0, p.i ? -0.5 : 0.5))); out.y += 0.02; }
    else if (p.key === 'bracer') { const a = local(b, new V()), c = motion ? local(motion.arms[p.i][2], new V()) : local(b, new V(0, -0.24, 0)), d = a.clone().sub(c); out.copy(c).addScaledVector(d, 0.42); turn.setFromUnitVectors(UP, d.normalize()); }
    else if (['climb', 'hang', 'mantle', 'tumble', 'dead'].includes(this.avatar.anim)) { out.copy(local(this.bone('chest'), new V(0.27, -0.3, 0.02))); turn.setFromEuler(new E(0.1, 1.57, 0.15)); } // both hands are busy: it hangs on the belt
    else { out.copy(local(b, motion ? new V(0, 0.09, 0) : new V(0, -0.305, 0))); const a = this.avatar.thorAim ?? 0; turn.setFromEuler(new E(1.25 - a * 1.5, 0, -0.12, 'YXZ')); }
  }
  // thunder: the rules in shared/thor.js
  update(thunder, dt, wind) {
    const { avatar } = this, on = thunder.on, f = on ? 1 - thunder.waking / WAKE : 0; this.t += dt; this.amount = on ? 1 : Math.max(0, this.amount - dt * 2.2); const gone = 1 - this.amount;
    const show = this.amount > 0 && avatar.anim !== undefined, pos = new V(), turn = new Q(), pulse = 0.75 + 0.25 * Math.sin(this.t * 5), charge = avatar.thorCharge ?? 0; this.group.visible = show; this.m.rune.color.setRGB(0.55, 1.3, 1.9).multiplyScalar(pulse + charge * 1.6 + (on && thunder.waking > 0 ? 1.2 : 0));
    avatar.root.updateWorldMatrix(true, true);
    for (const p of this.parts) {
      const k = on ? ease(f, p.at - 0.26, p.at) : 1; p.o.visible = show && k > 0 && !(p.key === 'hammer' && thunder.hammer); if (!p.o.visible) continue; this.socket(p, pos, turn);
      if (k < 1) { const u = (1 - k) ** 1.5, a = u * 5; p.o.position.set(pos.x + (p.from.x * Math.cos(a) - p.from.z * Math.sin(a)) * u, pos.y + p.from.y * u, pos.z + (p.from.x * Math.sin(a) + p.from.z * Math.cos(a)) * u); p.o.quaternion.copy(turn).multiply(new Q().setFromEuler(new E(u * 7, u * 9, 0))); } else { p.o.position.copy(pos); p.o.quaternion.copy(turn); }
      if (gone > 0) { p.o.position.y += gone * gone * 3; p.o.scale.setScalar(1 - gone); } else p.o.scale.setScalar(1); if (p.key === 'helmet') { p.o.scale.multiplyScalar(avatar.motion ? 1.42 : 1.33); if (k === 1 && on) { if (avatar.motion) avatar.motion.face.visible = false; else { for (const { e } of avatar.eyes) e.visible = false; for (const b of avatar.brows) b.visible = false; } } } if (k === 1 && !p.set) { p.set = on; if (on && thunder.waking > 0) this.onPiece?.(p.key, p.o.getWorldPosition(new V())); } if (!on) p.set = false;
    }
    this.aura.visible = on && thunder.waking > 0; this.aura.material.uniforms.k.value = Math.sin(Math.min(1, f * 1.1) * Math.PI) * 1.4; this.glow.intensity = show ? (thunder.waking > 0 ? 9 : 2.2) * pulse + charge * 9 : 0; this.glow.position.set(0, 1.3, 0.5);
    this.#drape(show && (on ? f > 0.6 : true), dt, wind);
  }
  #drape(on, dt, wind) {
    if (!on) { this.cape.visible = false; return; } const b = this.bone('chest'), { p, old } = this, first = !this.cape.visible; this.cape.visible = true; const up = this.avatar.motion ? 0.27 : 0.25, L = 0.115, grow = Math.min(1, this.amount);
    const pin = (i) => b.localToWorld(new V((i / (CW - 1) - 0.5) * 0.36, up, -0.1 - Math.sin((i / (CW - 1)) * Math.PI) * 0.03)), root = this.avatar.root, yaw = root.rotation.y, back = new V(-Math.sin(yaw), 0, -Math.cos(yaw)), mid = b.localToWorld(new V(0, 0, 0)), side = new V(Math.cos(yaw), 0, -Math.sin(yaw)); if (this.last && this.last.distanceTo(mid) > 3) this.cape.visible = false; const spun = Math.abs(Math.sin((yaw - (this.lastYaw ?? yaw)) / 2)) > 0.5; this.lastYaw = yaw; const reset = first || spun || !this.cape.visible; this.last = mid.clone(); this.cape.visible = true;
    if (reset) for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) { p[j * CW + i].copy(pin(i)).addScaledVector(back, j * 0.02).y -= j * L; old[j * CW + i].copy(p[j * CW + i]); }
    const steps = Math.min(3, Math.max(1, Math.ceil(dt * 60))), h = Math.min(0.05, dt) / steps, gust = new V(wind * 2.5, 0.4, 0.6); const d = new V();
    for (let s = 0; s < steps; s++) {
      for (let k = CW; k < p.length; k++) { d.subVectors(p[k], old[k]).multiplyScalar(0.965); old[k].copy(p[k]); const w = Math.sin(this.t * 3.1 + p[k].y * 3 + (k % CW)) * 0.8; p[k].add(d); p[k].y -= 8.5 * h * h; p[k].addScaledVector(gust, h * h * (1 + w)); p[k].addScaledVector(back, h * h * (1.2 + w)); }
      for (let i = 0; i < CW; i++) p[i].copy(pin(i));
      for (let n = 0; n < 5; n++) for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) { const k = j * CW + i; for (const [q, l] of [[i + 1 < CW ? k + 1 : -1, 0.062 + j * 0.007], [j + 1 < CH ? k + CW : -1, L]]) { if (q < 0) continue; d.subVectors(p[q], p[k]); const len = d.length() || 1e-6, e = (len - l) / len; if (k < CW && q >= CW) p[q].addScaledVector(d, -e); else if (q >= CW) { p[k].addScaledVector(d, e * 0.5); p[q].addScaledVector(d, -e * 0.5); } } }
      // Never through the body or the rucksack.
      for (let k = CW; k < p.length; k++) { d.subVectors(p[k], mid); const behind = d.dot(back), x = d.dot(side), need = (d.y > -0.2 ? 0.34 : 0.24) * Math.sqrt(Math.max(0, 1 - (x / 0.42) ** 2)); if (behind < need) p[k].addScaledVector(back, need - behind); const floor = root.position.y + 0.04; if (p[k].y < floor && this.avatar.anim !== 'climb' && this.avatar.anim !== 'hang') p[k].y = floor; }
    }
    const a = this.cloth.attributes.position; for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) { const k = j * CW + i, q = p[Math.min(CH - 1, Math.round(j * grow)) * CW + i]; a.setXYZ(k, q.x, q.y, q.z); } a.needsUpdate = true; this.cloth.computeVertexNormals();
  }
  dispose() { this.group.removeFromParent(); this.cape.removeFromParent(); this.group.traverse((o) => o.geometry?.dispose()); this.cloth.dispose(); Object.values(this.m).forEach((q) => q.dispose()); this.cape.material.dispose(); this.aura.material.dispose(); }
}
