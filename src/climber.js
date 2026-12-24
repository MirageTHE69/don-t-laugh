import * as THREE from 'three';
import { ClimbCycle } from './climb-cycle.js';
import { CliffContact } from './cliff.js';
import { Hulk, loadHulk } from './hulk.js';
import { BrunoMotion, loadBruno } from './bruno.js';
import { sculpt } from './sculpt.js';
import { rich } from './material.js';
import { ground as floor } from '../shared/ground.js';

export const CHARS = {
  bruno: { name: 'Bruno', color: '#f2a65a', coat: '#b9793a', trim: '#6b3a22', pants: '#4a4038', skin: '#d99c74', hair: '#3a231a', scarf: '#8e2f2a', pack: '#6a5636', belly: 1.12, bio: 'A failed comedian. His best joke belonged to somebody else.' },
  mina: { name: 'Mina', color: '#b98be0', coat: '#7d5aa6', trim: '#3d2b5c', pants: '#39394a', skin: '#b67b55', hair: '#1d1722', scarf: '#d8b04c', pack: '#4a4f63', belly: 0.86, bio: 'A famous ghost hunter who has never actually seen a ghost.' },
  gogo: { name: 'Gogo', color: '#7fc68a', coat: '#4f8a5b', trim: '#27513a', pants: '#5a4a3a', skin: '#7a4c34', hair: '#19120f', scarf: '#e0913f', pack: '#7a4a2c', belly: 1.42, bio: 'Always eating. Never talks about the last climb.' },
  tara: { name: 'Tara', color: '#ee6f63', coat: '#b5413a', trim: '#4d1c22', pants: '#33363f', skin: '#e6b792', hair: '#7a3518', scarf: '#d9d2c2', pack: '#38424c', belly: 0.94, bio: 'An angry mountain guide. Her family knows what happened to Pip.' },
};
// People in the story film only.
const EXTRAS = {
  pip: { name: 'Pip', coat: '#6d7f94', trim: '#39424f', pants: '#4b4038', skin: '#eac3a2', hair: '#8a5a2c', scarf: '#c22f28', belly: 0.95, kid: true },
  aldo: { name: 'Mr. Aldo', coat: '#5a4a3c', trim: '#2c241d', pants: '#3a3a3a', skin: '#dba17e', hair: '#8d8a86', scarf: '#5c6b4e', belly: 1.45, like: 'bruno' },
  rosa: { name: 'Rosa', coat: '#8a4f56', trim: '#4c2a30', pants: '#3b3340', skin: '#e0b08c', hair: '#5a3420', scarf: '#c9b58f', belly: 1.05, like: 'mina' },
  otto: { name: 'Otto', coat: '#4e6276', trim: '#28323c', pants: '#40382f', skin: '#cf946e', hair: '#2c2019', scarf: '#9a8450', belly: 1, like: 'gogo' },
};
const HIPS = 0, CHEST = 1, HEAD = 2, SH = [3, 5], EL = [4, 6], TH = [7, 9], KN = [8, 10];
const UPPER = 0.26, FORE = 0.25, THIGH = 0.34, SHIN = 0.34, SPLAY = 0.78, HIP_Y = 0.77;
const REST = [[0, HIP_Y, 0], [0, 0.99, 0], [0, 1.3, 0]];
const shoulder = (s) => [s * 0.195, 1.2, 0], armDir = (s) => [s * Math.sin(SPLAY), -Math.cos(SPLAY), 0], along = (p, d, l, z = 0) => [p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l + z];

function shapes(id, c) {
  const out = [], b = c.belly, look = c.like ?? id, add = (g, col, w, a, r, bb, r2) => out.push({ g, c: col, w: typeof w === 'number' ? { [w]: 1 } : w, a, r, b: bb, r2 });
  const wide = (b - 1) * 0.12;
  // face
  add('skin', c.skin, HEAD, [0, 1.5, 0], [0.18 + wide * 0.3, 0.205, 0.185]); add('skin', c.skin, HEAD, [0, 1.385, 0.045], [0.115 + wide * 0.5, 0.085, 0.115]);
  for (const s of [-1, 1]) { add('skin', c.skin, HEAD, [s * 0.09, 1.425, 0.1], 0.062 + wide * 0.2); add('skin', c.skin, HEAD, [s * (0.182 + wide * 0.3), 1.48, -0.005], [0.026, 0.05, 0.036]); add('skin', c.skin, HEAD, [s * 0.035, 1.575, 0.155], 0.035, [s * 0.11, 1.57, 0.135], 0.028); }
  add('skin', '#' + new THREE.Color(c.skin).lerp(new THREE.Color('#c4604a'), 0.22).getHexString(), HEAD, [0, 1.5, 0.175], 0.022, [0, 1.455, 0.2], look === 'mina' ? 0.03 : 0.042);
  add('skin', c.skin, { [HEAD]: 0.5, [CHEST]: 0.5 }, [0, 1.22, -0.01], 0.075, [0, 1.36, 0], 0.075);
  // coat
  add('coat', c.coat, { [HIPS]: 0.6, [CHEST]: 0.4 }, [0, 0.9, 0.02 * b], [0.175 * b, 0.17, 0.15 * b]); add('coat', c.coat, CHEST, [0, 1.09, 0], [0.19 + wide, 0.16, 0.135 + wide * 0.6]); add('coat', c.coat, CHEST, [-0.14, 1.19, -0.01], 0.075, [0.14, 1.19, -0.01], 0.075);
  for (let q = 0; q < 4; q++) { const y = 0.84 + q * 0.085, d = Math.abs(y - 0.92) / 0.19; add('button', '#d8c9a4', q < 2 ? HIPS : CHEST, [-0.035, y, 0.02 * b + (q < 2 ? 0.15 * b : 0.138 + wide * 0.6) * Math.sqrt(Math.max(0.6, 1 - d * d * 0.3))], [0.014, 0.014, 0.01]); }
  add('coat', c.trim, HIPS, [0, 0.79, 0.01], [0.182 * b, 0.035, 0.155 * b]);
  for (const s of [-1, 1]) {
    const i = s < 0 ? 0 : 1, S = shoulder(s), d = armDir(s), E = along(S, d, UPPER), W = along(S, d, UPPER + FORE - 0.05), H = along(S, d, UPPER + FORE + 0.02);
    add('coat', c.coat, SH[i], S, 0.082, E, 0.066); add('coat', c.coat, EL[i], E, 0.066, W, 0.056); add('cuff', c.trim, EL[i], along(S, d, UPPER + FORE - 0.075), 0.064, W, 0.066);
    add('glove', c.trim, EL[i], H, [0.046, 0.05, 0.036]); for (const f of [-1, 0, 1]) add('glove', c.trim, EL[i], along(H, d, 0.03, f * 0.026), 0.018, along(H, d, 0.085, f * 0.03 + 0.012), 0.015); add('glove', c.trim, EL[i], along(H, d, 0, 0.03), 0.018, along(H, d, 0.045, 0.062), 0.015);
    // trousers and boots
    const hx = s * 0.1 * Math.max(1, b * 0.92), K = [hx, HIP_Y - 0.02 - THIGH, 0.012], A = [hx, 0.09, 0];
    add('pants', c.pants, { [TH[i]]: 1 }, [hx, HIP_Y - 0.05, 0], 0.098, K, 0.072); add('pants', c.pants, KN[i], K, 0.072, [hx, 0.2, 0], 0.062);
    add('boot', c.trim, KN[i], [hx, 0.21, 0], 0.074, [hx, 0.19, 0], 0.076); add('boot', '#2b2320', KN[i], [hx, 0.17, 0], 0.068, A, 0.066); add('boot', '#2b2320', KN[i], [hx, 0.05, 0.0], 0.052, [hx + s * 0.012, 0.045, 0.12], 0.05); add('sole', '#16110f', KN[i], [hx, 0.012, -0.03], [0.062, 0.018, 0.07]); add('sole', '#16110f', KN[i], [hx + s * 0.01, 0.012, 0.085], [0.064, 0.018, 0.1]);
    if (!c.kid) add('strap', '#2f2620', CHEST, [s * 0.112, 1.27, 0.02], 0.022, [s * 0.12, 1.12, 0.128 + wide * 0.75], 0.022), add('strap', '#2f2620', { [CHEST]: 0.7, [HIPS]: 0.3 }, [s * 0.12, 1.12, 0.128 + wide * 0.75], 0.022, [s * (0.17 + wide), 0.97, 0.075 + wide * 0.5], 0.022);
  }
  add('pants', c.pants, HIPS, [0, HIP_Y - 0.02, 0], [0.155 * b, 0.095, 0.13 * b]);
  // scarf
  for (let q = 0; q < 8; q++) { const a = q * 0.785, e = a + 0.785, p = (t) => [Math.sin(t) * 0.108, 1.275 + Math.cos(t) * -0.012, Math.cos(t) * 0.1]; add('scarf', c.scarf, { [CHEST]: 0.8, [HEAD]: 0.2 }, p(a), 0.036, p(e), 0.036); }
  add('scarf', c.scarf, CHEST, [0.05, 1.25, 0.125], 0.032, [0.075, 1.06, 0.165 + wide], 0.036);
  if (!c.kid && !EXTRAS[id]) { // rucksack
    const z = -0.2 - wide * 0.6; add('pack', c.pack, CHEST, [-0.075, 0.95, z], 0.1, [-0.075, 1.17, z], 0.09); add('pack', c.pack, CHEST, [0.075, 0.95, z], 0.1, [0.075, 1.17, z], 0.09); add('pocket', '#3a3027', CHEST, [-0.05, 0.96, z - 0.085], 0.045, [0.05, 0.96, z - 0.085], 0.045);
    add('roll', '#a89a78', CHEST, [-0.17, 1.3, z], 0.062, [0.17, 1.3, z], 0.062); for (const s of [-1, 1]) add('strap', '#2f2620', CHEST, [s * 0.1, 1.3, z - 0.02], [0.016, 0.07, 0.07]);
    add('rope', '#c9a35c', CHEST, [0.205, 1.02, z + 0.02], [0.028, 0.095, 0.075]);
  }
  // hair and hats
  const cap = (g, col, y = 1.535, z = -0.035, r = [0.193 + wide * 0.3, 0.195, 0.185]) => add(g, col, HEAD, [0, y, z], r);
  if (look === 'bruno') { cap('hair', c.hair, 1.52, -0.045); add('hat', c.trim, HEAD, [0, 1.655, -0.02], [0.185, 0.155, 0.185]); add('hat', c.trim, HEAD, [0, 1.625, -0.02], [0.275, 0.02, 0.275]); add('band', c.scarf, HEAD, [0, 1.655, -0.02], [0.193, 0.026, 0.193]); for (const s of [-1, 1]) add('stache', c.hair, HEAD, [s * 0.012, 1.415, 0.19], 0.021, [s * 0.085, 1.405, 0.165], 0.012); }
  if (look === 'mina') { cap('hair', c.hair); for (const s of [-1, 1]) { add('hair', c.hair, HEAD, [s * 0.125, 1.735, -0.06], 0.068); add('hair', c.hair, HEAD, [s * 0.14, 1.63, 0.06], 0.045, [s * 0.175, 1.45, 0.05], 0.026); } add('hair', c.hair, HEAD, [-0.1, 1.655, 0.115], 0.042, [0.09, 1.665, 0.12], 0.035); if (!c.like) for (const s of [-1, 1]) { add('gog', '#8a7038', HEAD, [s * 0.07, 1.675, 0.135], [0.062, 0.052, 0.045]); add('lens', '#7fd6d0', HEAD, [s * 0.07, 1.682, 0.165], [0.045, 0.037, 0.028]); } }
  if (look === 'gogo') { cap('hat', c.trim, 1.6, -0.02, [0.2 + wide * 0.3, 0.17, 0.2]); add('band', c.scarf, HEAD, [0, 1.595, -0.02], [0.212 + wide * 0.3, 0.036, 0.212]); add('band', c.scarf, HEAD, [0, 1.8, -0.02], 0.052); cap('hair', c.hair, 1.5, -0.05, [0.19, 0.17, 0.17]); add('beard', c.hair, HEAD, [-0.1, 1.38, 0.06], 0.045, [0, 1.325, 0.12], 0.048); add('beard', c.hair, HEAD, [0.1, 1.38, 0.06], 0.045, [0, 1.325, 0.12], 0.048); }
  if (look === 'tara') { cap('hair', c.hair, 1.545, -0.025, [0.198, 0.195, 0.19]); add('hair', c.hair, HEAD, [-0.15, 1.6, 0.09], 0.045, [0.06, 1.685, 0.115], 0.05); add('hair', c.hair, HEAD, [0.06, 1.685, 0.115], 0.05, [0.16, 1.6, 0.085], 0.042); for (const s of [-1, 1]) add('hair', c.hair, HEAD, [s * 0.172, 1.6, 0.06], 0.036, [s * 0.178, 1.42, 0.05], 0.018); add('band', c.trim, HEAD, [0, 1.64, -0.01], [0.205, 0.03, 0.212]); let p = [0.02, 1.45, -0.2]; for (let q = 0; q < 6; q++) { const e = [0.05 + q * 0.022, 1.38 - q * 0.062, -0.215 + q * 0.012]; add('braid', c.hair, { [HEAD]: 1 - q / 7, [CHEST]: q / 7 }, e, [0.038 - q * 0.002, 0.042, 0.036]); p = e; } }
  if (look === 'pip') { cap('hair', c.hair); for (const [x, y, z, X, Y, Z] of [[-0.1, 1.67, 0.08, -0.03, 1.62, 0.17], [0.02, 1.7, 0.08, 0.06, 1.64, 0.17], [0.1, 1.66, 0.05, 0.15, 1.58, 0.13], [0, 1.72, -0.05, 0.05, 1.8, -0.02]]) add('hair', c.hair, HEAD, [x, y, z], 0.045, [X, Y, Z], 0.014); }
  return out;
}
const GROUPS = { skin: { k: 0.05, h: 0.0177 }, coat: { k: 0.055, h: 0.0256 }, cuff: { h: 0.0220 }, glove: { k: 0.02, h: 0.0140 }, pants: { k: 0.05, h: 0.0256 }, boot: { k: 0.035, h: 0.0207 }, sole: { k: 0.02, h: 0.0183 }, strap: { k: 0.01, h: 0.0146 }, scarf: { k: 0.03, h: 0.0195 }, button: { h: 0.0100 }, pocket: { h: 0.0180 }, pack: { k: 0.06, h: 0.0256 }, roll: { h: 0.0244 }, rope: { h: 0.0195 }, hair: { k: 0.035, h: 0.0195 }, hat: { k: 0.02, h: 0.0165 }, band: { h: 0.0165 }, stache: { k: 0.015, h: 0.0110 }, beard: { k: 0.04, h: 0.0171 }, braid: { k: 0.012, h: 0.0146 }, gog: { h: 0.0146 }, lens: { h: 0.0122 } };
const cache = new Map();
const geometry = (id, c) => { if (!cache.has(id)) cache.set(id, sculpt(shapes(id, c), GROUPS)); return cache.get(id); };

const eyeTex = (() => { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const g = cv.getContext('2d'); g.fillStyle = '#f3eee4'; g.fillRect(0, 0, 256, 128); g.translate(64, 64); const d = (r, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, r, r, 0, 0, 7); g.fill(); }; d(24, '#2f2018'); d(21, '#7a4e2c'); d(12, '#0b0808'); g.translate(-7, -9); d(5, '#fff'); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const eyeGeo = new THREE.SphereGeometry(0.046, 18, 14), lidGeo = new THREE.SphereGeometry(0.0495, 18, 9, 0, 6.2832, 0, 1.45), browGeo = new THREE.CapsuleGeometry(0.011, 0.055, 4, 8).rotateZ(Math.PI / 2);
const mouthMat = new THREE.MeshBasicMaterial({ color: '#2a0d0f' }), teethMat = new THREE.MeshLambertMaterial({ color: '#e9e0cf' }), eyeMat = new THREE.MeshLambertMaterial({ map: eyeTex, emissive: '#1a1a1e' });
const blobTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(0,0,0,.65)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); })();

const V = () => new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0);
const v1 = V(), v2 = V(), v3 = V(), v4 = V(), v5 = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), eu = new THREE.Euler(), m4 = new THREE.Matrix4();
const damp = (r, dt) => 1 - Math.exp(-r * dt);

export class Climber {
  constructor(char, name) {
    const c = CHARS[char] ?? EXTRAS[char] ?? CHARS.bruno; this.root = new THREE.Group(); this.scale = c.kid ? 0.66 : 1;
    this.bones = Array.from({ length: 11 }, () => new THREE.Bone()); const B = this.bones; this.rest = [];
    const put = (i, parent, [x, y, z], from = [0, 0, 0]) => { B[i].position.set(x - from[0], y - from[1], z - from[2]); parent.add(B[i]); };
    this.contact = new CliffContact();
    this.frame = new THREE.Group(); this.root.add(this.frame);
    this.body = new THREE.Group(); this.body.scale.setScalar(this.scale); this.frame.add(this.body); put(HIPS, this.body, REST[0]); put(CHEST, B[HIPS], REST[1], REST[0]); put(HEAD, B[CHEST], REST[2], REST[1]);
    [-1, 1].forEach((s, i) => {
      put(SH[i], B[CHEST], shoulder(s), REST[1]); B[SH[i]].rotation.z = s * SPLAY; B[EL[i]].position.set(0, -UPPER, 0); B[SH[i]].add(B[EL[i]]);
      const hx = s * 0.1 * Math.max(1, c.belly * 0.92); put(TH[i], B[HIPS], [hx, HIP_Y - 0.02, 0], REST[0]); B[KN[i]].position.set(0, -THIGH, 0); B[TH[i]].add(B[KN[i]]);
    });
    this.root.updateMatrixWorld(true);
    // Skinning happens in body space, so a child-sized body can be scaled as a whole.
    const inv = new THREE.Matrix4().copy(this.body.matrixWorld).invert(), skeleton = new THREE.Skeleton(B, B.map((b) => m4.multiplyMatrices(inv, b.matrixWorld).clone().invert()));
    this.mat = rich('#ffffff', { vertexColors: true, space: 'local', scale: 6, bump: 0.38, grain: 0.09, rim: 0.42 });
    this.mesh = new THREE.SkinnedMesh(geometry(char, c), this.mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.body.add(this.mesh); this.mesh.bind(skeleton, new THREE.Matrix4());
    B[HEAD].scale.setScalar(1.14);
    // face
    const H = B[HEAD], at = (o, x, y, z) => { o.position.set(x, y - REST[2][1], z); H.add(o); return o; }, skin = this.skin = new THREE.MeshLambertMaterial({ color: new THREE.Color(c.skin).multiplyScalar(0.86) }), hair = this.hairMat = new THREE.MeshLambertMaterial({ color: c.hair });
    this.eyes = [-1, 1].map((s) => { const e = at(new THREE.Group(), s * 0.069, 1.505, 0.148), ball = new THREE.Mesh(eyeGeo, eyeMat), lid = new THREE.Mesh(lidGeo, skin); ball.rotation.y = -0; e.add(ball, lid); if (c.kid) e.scale.setScalar(1.22); return { e, ball, lid }; });
    this.brows = [-1, 1].map((s) => at(new THREE.Mesh(browGeo, hair), s * 0.072, 1.578, 0.183));
    this.mouth = at(new THREE.Group(), 0, 1.372, 0.152); const hole = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), mouthMat), teeth = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.014, 0.012), teethMat); hole.scale.z = 0.35; teeth.position.set(0, 0.03, 0.009); this.mouth.add(hole, teeth); this.mouth.scale.y = 0.2;
    if (char === 'tara') { this.lampMat = new THREE.MeshBasicMaterial({ color: '#ffeab0' }); const l = at(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.03, 14).rotateX(Math.PI / 2), this.lampMat), 0, 1.645, 0.21); l.rotation.x = -0.15; }
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); this.blob.renderOrder = 1; this.root.add(this.blob);
    if (name) this.root.add(this.tag = nameTag(name, c.color ?? '#fff'));
    Object.assign(this, { phase: 0, laugh: 0, talk: 0, reach: 0, squash: 0, anim: 'idle', blink: 2, speed: 0, turn: 0, lastYaw: 0, last: V(), vel: V(), seen: false, limbs: null, rag: null, mood: null, look: 0, seed: Math.random() * 9 });
    this.T = B.map((b) => b.quaternion.clone()); this.hipT = V();
    if (char === 'bruno') {
      loadBruno().then(asset => {
        if (this.disposed) return;
        this.motion = new BrunoMotion(asset);
        this.frame.add(this.motion.model);
        // Keep the procedural skeleton for physics, without rendering it.
        this.body.visible = false;
      }).catch(error => console.warn('Using the original Bruno model', error));
    }
  }

  // Turn a bone so it points along a world direction, keeping the twist of its planned pose.
  point(i, dir) {
    const b = this.bones[i]; b.parent.getWorldQuaternion(q1).invert(); v5.copy(dir).applyQuaternion(q1).normalize(); v4.copy(DOWN).applyQuaternion(this.T[i]); b.quaternion.setFromUnitVectors(v4, v5).multiply(this.T[i]); b.updateWorldMatrix(false, true);
  }
  // Two-bone reach: put a hand or a foot exactly on a point.
  reachFor(a, b, target, la, lb, pole) {
    const S = this.bones[a].getWorldPosition(V()), d = v1.copy(target).sub(S), k = this.scale; la *= k; lb *= k; const len = Math.min(d.length(), la + lb - 0.004), dir = d.normalize().clone(), x = (la * la - lb * lb + len * len) / (2 * len), h = Math.sqrt(Math.max(0, la * la - x * x));
    const side = v2.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize(), elbow = v3.copy(S).addScaledVector(dir, x).addScaledVector(side, h).clone(), end = S.addScaledVector(dir, len);
    const S2 = this.bones[a].getWorldPosition(V()); this.point(a, elbow.clone().sub(S2)); this.point(b, end.sub(this.bones[b].getWorldPosition(v1)).clone());
  }

  update(t, dt, anim, tired = false) {
    if (dt <= 0) return; const B = this.bones, T = this.T, root = this.root; t += this.seed;
    if (!this.seen) { this.last.copy(root.position); this.lastYaw = root.rotation.y; this.seen = true; }
    v1.copy(root.position).sub(this.last).divideScalar(dt); if (v1.length() > 40) v1.set(0, 0, 0); this.vel.lerp(v1, damp(14, dt)); this.last.copy(root.position);
    this.speed = Math.hypot(this.vel.x, this.vel.z); let dy = root.rotation.y - this.lastYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.lastYaw = root.rotation.y; this.turn += (dy / dt - this.turn) * damp(8, dt);
    if (anim !== this.anim) { if (['jump', 'fall'].includes(this.anim) && ['idle', 'walk', 'run'].includes(anim)) this.squash = 1; this.anim = anim; }
    for (const k of ['laugh', 'reach']) this[k] = Math.max(0, this[k] - dt); this.squash = Math.max(0, this.squash - dt * 3.2);
    if (anim !== 'climb' && anim !== 'hang') this.limbs = null;
    const limp = anim === 'tumble' || anim === 'dead';
    const attached = anim === 'climb' || anim === 'hang';
    if (attached || anim === 'mantle' || this.contact.offset.lengthSq() || this.contact.tilt.w !== 1) {
      this.contact.resolve(this.frame, root, this.scale, dt, attached, anim === 'mantle');
    }

    // ---- planned pose: arms [swing, out, elbow, twist], legs [swing, knee, out] ----
    let A = [[0.06, 0.2, -0.28, 0], [0.06, 0.2, -0.28, 0]], L = [[-0.04, 0.07, 0.05], [-0.04, 0.07, 0.05]], hip = [0, Math.sin(t * 1.9) * 0.006, 0], hr = [0, 0, 0], ch = [0.03 + Math.sin(t * 1.9) * 0.018, 0, 0], he = [Math.sin(t * 0.7) * 0.05, Math.sin(t * 0.43) * 0.4, Math.sin(t * 0.31) * 0.05], mouth = 0.16, lids = 0.32, brow = 0, stiff = 13;
    if (anim === 'idle') { const w = Math.sin(t * 0.5); hip[0] = w * 0.018; hr[2] = -w * 0.03; ch[2] = w * 0.045; }
    if (anim === 'walk' || anim === 'run') {
      const run = THREE.MathUtils.smoothstep(this.speed, 3.8, 5.6), stride = 1.5 + run * 1.15; const was = Math.floor(this.phase / Math.PI - 0.5); this.phase += (Math.max(this.speed, 0.6) / stride) * 6.2832 * dt; if (Math.floor(this.phase / Math.PI - 0.5) !== was) this.footfall = true;
      const s = Math.sin(this.phase), c = Math.cos(this.phase), amp = Math.min(1, this.speed / 2.4) * (0.5 + run * 0.32), kn = 0.75 + run * 0.75;
      L = [[-s * amp - run * 0.12, 0.12 + Math.max(0, c) * kn, 0.03], [s * amp - run * 0.12, 0.12 + Math.max(0, -c) * kn, 0.03]];
      A = [[s * amp * 0.95, 0.16 + run * 0.08, -0.35 - run * 1.15 - Math.max(0, -s) * 0.3, 0], [-s * amp * 0.95, 0.16 + run * 0.08, -0.35 - run * 1.15 - Math.max(0, s) * 0.3, 0]];
      hip = [c * 0.012, -Math.abs(s) * (0.035 + run * 0.025) + run * Math.abs(c) * 0.03, 0]; hr = [0.04 + run * 0.1, -s * 0.1, c * 0.035]; ch = [0.05 + run * 0.13, s * 0.17, -c * 0.03]; hr[2] -= THREE.MathUtils.clamp(this.turn * 0.035, -0.22, 0.22); he = [-0.06 - run * 0.14, -s * 0.05 + THREE.MathUtils.clamp(this.turn * 0.08, -0.5, 0.5), 0]; mouth = 0.16 + run * 0.5; lids = 0.25; stiff = 22;
    } else if (anim === 'jump') { const up = this.vel.y > 0; A = up ? [[-1.9, 0.5, -0.6, 0], [-1.6, 0.55, -0.7, 0]] : [[-1.1, 1.1, -0.5, 0], [-1.1, 1.1, -0.5, 0]]; L = up ? [[-1.05, 1.35, 0.06], [0.25, 0.7, 0.06]] : [[-0.55, 0.6, 0.12], [-0.15, 0.45, 0.12]]; ch = [0.1, 0, 0]; he = [0.1, 0, 0]; mouth = 0.5; lids = 0.1; }
    else if (anim === 'fall') { const w = Math.sin(t * 17), u = Math.cos(t * 15); A = [[-2.3 + w * 0.7, 0.9, -0.4, 0], [-2.3 - w * 0.7, 0.9, -0.4, 0]]; L = [[-0.3 + u * 0.7, 0.9, 0.15], [-0.3 - u * 0.7, 0.9, 0.15]]; ch = [-0.15, w * 0.1, 0]; he = [0.35, 0, 0]; mouth = 1.35; lids = -0.1; brow = 1; }
    else if (anim === 'climb' || anim === 'hang') { A = [[-2.5, 0.3, -0.5, 0], [-2.5, 0.3, -0.5, 0]]; L = [[-0.9, 1.2, 0.28], [-0.9, 1.2, 0.28]]; hr = [0.1, 0, 0]; ch = [0.05, 0, 0]; he = [-0.45, anim === 'hang' ? Math.sin(t * 0.8) * 0.5 : 0, 0]; mouth = tired ? 0.8 : 0.25; brow = tired ? 1 : 0.2; if (tired) hip[0] = Math.sin(t * 40) * 0.006; }
    else if (anim === 'mantle') { A = [[-0.7, 0.35, -0.5, 0], [-0.7, 0.35, -0.5, 0]]; L = [[-1.6, 1.8, 0.2], [0.1, 0.4, 0.05]]; hr = [0.55, 0, 0]; ch = [0.35, 0, 0]; he = [-0.5, 0, 0]; mouth = 0.6; brow = 0.6; }
    else if (anim === 'brace') { A = [[-0.95, 0.3, -1.5, 0.3], [-1.25, 0.3, -1.4, -0.3]]; L = [[-1.25, 1.75, 0.14], [-0.35, 1.45, 0.14]]; hip[1] = -0.3; hr = [0.42, 0, 0]; ch = [0.3, 0, 0]; he = [-0.2, 0, 0]; mouth = 0.4; lids = 0.75; brow = 0.8; }
    else if (anim === 'pull') { const k = 0.5 + 0.5 * Math.sin(t * 2.9); A = [[-2.75 + k * 0.95, 0.05, -0.4 - k * 0.8, 0], [-2.95 + k * 0.95, 0.05, -0.3 - k * 0.8, 0]]; L = [[-0.42 * k, 0.8 * k, 0.12], [-0.42 * k, 0.8 * k, 0.12]]; hip[1] = -0.13 * k; ch = [0.05 + k * 0.2, 0, 0]; he = [-0.5, 0, 0]; mouth = 0.35 + k * 0.4; lids = 0.3 + k * 0.4; brow = 0.8; }
    if (this.squash > 0) { const k = Math.sin(Math.min(1, this.squash * 1.2) * Math.PI) * 0.8; hip[1] -= 0.15 * k; L.forEach((l) => { l[0] -= 0.5 * k; l[1] += 0.95 * k; }); ch[0] += 0.25 * k; }
    if (this.laugh > 0 && !['climb', 'hang'].includes(anim)) { const h = Math.sin(t * 21); A = [[-0.62, 0.08, -1.55, 0.65], [-0.62, 0.08, -1.55, -0.65]]; ch[0] += 0.3 + h * 0.09; hip[1] += h * 0.012; he = [-0.25 + h * 0.12, 0.1, 0.08]; }
    if (this.laugh > 0) { mouth = 1.15 + Math.sin(t * 21) * 0.35; lids = 0.85; }
    if (this.talk > 0.02) mouth = Math.max(mouth, 0.2 + Math.min(1, this.talk * 8) * (0.6 + 0.4 * Math.sin(t * 24)));
    if (this.reach > 0) A[1] = [-1.45, 0.05, -0.12, 0];
    if (!this.motion && this.equipment?.amount) {
      const swing = Math.sin(Math.PI * this.equipment.amount);
      const { wind, cut, raise, chop, amount } = this.equipment;
      ch[1] += .26 * amount - .58 * wind + .57 * cut;
      ch[0] += .28 * chop - .18 * raise;
      he[1] -= ch[1] * .8;
      A[0] = [-.65 + .8 * swing - .54 * wind - .45 * cut - 1.96 * raise - .5 * chop, .49 + .66 * wind - .7 * cut, -1.29 - 1.15 * swing + .98 * cut + .89 * raise + 1.08 * chop, -.24];
      if (!this.reach) A[1] = [-.13 + cut, .56, -1.86, 0];
      if (anim === 'idle') hip[1] -= .07 * amount;
    }
    if (this.anchor && !this.motion) {
      const a = this.anchor, p = root.position;
      const lift = Math.atan2(a.y - p.y - 1, Math.hypot(a.x - p.x, a.z - p.z));
      A[0] = [-1.57 - lift, .18, -.08, Math.atan2(a.x - p.x, a.z - p.z) - root.rotation.y];
      ch[0] = -.2;
    }
    if (this.mood) { const o = { A, L, hip, hr, ch, he, t, set: (o) => { if ('mouth' in o) mouth = o.mouth; if ('lids' in o) lids = o.lids; if ('brow' in o) brow = o.brow; } }; this.mood(o); ({ A, L, hip, hr, ch, he } = o); }

    T[HIPS].setFromEuler(eu.set(...hr)); T[CHEST].setFromEuler(eu.set(...ch)); T[HEAD].setFromEuler(eu.set(...he));
    for (const i of [0, 1]) { const s = i ? 1 : -1; T[SH[i]].setFromEuler(eu.set(A[i][0], A[i][3], s * A[i][1])); T[EL[i]].setFromEuler(eu.set(A[i][2], 0, 0)); T[TH[i]].setFromEuler(eu.set(L[i][0], 0, s * L[i][2])); T[KN[i]].setFromEuler(eu.set(L[i][1], 0, 0)); }
    if (limp) this.ragdoll(dt); else {
      this.rag = null; const k = damp(stiff, dt); B.forEach((b, i) => b.quaternion.slerp(T[i], k)); this.hipT.set(hip[0], HIP_Y + hip[1], hip[2]); B[HIPS].position.lerp(this.hipT, damp(18, dt));
      if (anim === 'climb' || anim === 'hang') this.grip(dt); else if ((anim === 'idle' && !this.sits) || anim === 'brace') this.plant();
    }

    // ---- face ----
    const k = damp(18, dt), open = THREE.MathUtils.clamp(mouth, 0.1, 1.5); this.mouth.scale.y += (open - this.mouth.scale.y) * k; this.mouth.scale.x += (1 + (this.laugh > 0 ? 0.35 : 0) - Math.max(0, open - 0.9) * 0.3 - this.mouth.scale.x) * k; this.mouth.children[1].visible = this.mouth.scale.y > 0.4;
    this.blink -= dt; if (this.blink < -0.13) this.blink = 1.4 + Math.random() * 3.6; if (tired) brow = Math.max(brow, 0.7);
    const shut = this.blink < 0 || anim === 'dead' ? 1.25 : lids, gx = Math.sin(t * 0.9) * Math.sin(t * 0.37) * 0.35;
    for (const e of this.eyes) { e.lid.rotation.x += (-0.75 + shut * 1.35 - e.lid.rotation.x) * damp(35, dt); e.ball.rotation.y += (gx - e.ball.rotation.y) * k; }
    this.brows.forEach((b, i) => { b.rotation.z += ((i ? -1 : 1) * (0.08 + brow * 0.38) - b.rotation.z) * k; b.position.y += (0.278 + brow * 0.014 - b.position.y) * k; });
    this.motion?.update(this, dt, tired, t);
    this.equipment?.update(this, dt);
    if (this.giant && !this.guardian) {
      this.prepareHulk();
      if (this.hulkAsset) this.guardian = new Hulk(this, this.hulkAsset);
    }
    this.guardian?.update(this, t, dt, anim);
    this.impact = Math.max(0, (this.impact || 0) - dt*2.6);
    const ground = floor.feetAt(root.position.x, root.position.z, root.position.y), up = root.position.y - ground; this.blob.visible = up > -0.3 && up < 4 && !['climb', 'hang'].includes(anim); if (this.blob.visible) { this.blob.position.y = -up + 0.03; this.blob.scale.setScalar(0.85 * this.scale + up * 0.2); this.blob.material.opacity = 0.75 / (1 + up * 1.6); const g = floor.gradAt(root.position.x, root.position.z, 0.3, root.position.y); v1.set(-g.gx, 1, -g.gz).normalize().applyAxisAngle(UP, -root.rotation.y); this.blob.quaternion.setFromUnitVectors(UP, v1); }
  }

  // Feet meet uneven ground.
  plant() {
    const r = this.root, k = this.scale; r.updateWorldMatrix(true, true); const f = V().set(Math.sin(r.rotation.y), 0, Math.cos(r.rotation.y)); let low = 0; const spots = [0, 1].map((i) => { const p = this.bones[KN[i]].localToWorld(V().set(0, -SHIN + 0.0, 0)); const h = floor.feetAt(p.x, p.z, r.position.y) - r.position.y; low = Math.min(low, h); p.y += h; return { p, h }; });
    if (low < -0.02) { this.bones[HIPS].position.y += Math.max(-0.22, low) / k; r.updateWorldMatrix(true, true); }
    spots.forEach(({ p, h }, i) => { if (Math.abs(h) > 0.015 && Math.abs(h) < 0.5) this.reachFor(TH[i], KN[i], p, THIGH, SHIN, f); });
  }

  // Hand over hand: each limb holds the rock until the body has moved on, then finds a new grip.
  grip(dt) {
    const r = this.root, k = this.scale, { normal: n, right } = this.contact;
    const ux = -right.z, uz = right.x;
    if (!this.limbs) {
      this.cycle = new ClimbCycle(this.contact, k);
      this.limbs = this.cycle.limbs;
    }
    if (this.cycle.update(this.contact, dt, this.anim === 'climb')) this.footfall = true;
    r.updateWorldMatrix(true, true); const out = V().copy(n).setY(-0.55), knee = V().copy(n).multiplyScalar(-.25).setY(.45);
    [0, 1].forEach((i) => { const sx = (i ? 1 : -1) * 0.7; this.reachFor(SH[i], EL[i], this.limbs[i].p, UPPER, FORE + 0.03, V().copy(out).add(v4.set(uz * sx, 0, -ux * sx))); this.reachFor(TH[i], KN[i], this.limbs[i + 2].p, THIGH, SHIN, V().copy(knee).addScaledVector(right, sx * (1 + this.limbs[i + 2].lift))); });
  }

  // A real tumble: fifteen points tied together that fall, bounce and roll on the ground.
  ragdoll(dt) {
    const B = this.bones, k = this.scale, r = this.root;
    if (!this.rag) {
      r.updateWorldMatrix(true, true); const w = (i) => B[i].getWorldPosition(V()), end = (i, l) => B[i].localToWorld(V().set(0, -l, 0));
      const p = [w(HIPS), w(HEAD), B[HEAD].localToWorld(V().set(0, 0.24, 0)), w(SH[0]), w(SH[1]), w(TH[0]), w(TH[1]), w(EL[0]), end(EL[0], FORE), w(EL[1]), end(EL[1], FORE), w(KN[0]), end(KN[0], SHIN), w(KN[1]), end(KN[1], SHIN)];
      const tie = [], join = (a, b, soft = 1) => tie.push([a, b, p[a].distanceTo(p[b]), soft]); const core = [0, 1, 3, 4, 5, 6]; core.forEach((a, i) => core.slice(i + 1).forEach((b) => join(a, b)));
      join(1, 2); join(2, 3, 0.25); join(2, 4, 0.25); join(3, 7); join(7, 8); join(4, 9); join(9, 10); join(5, 11); join(11, 12); join(6, 13); join(13, 14);
      const spin = V().set(this.vel.z, 0, -this.vel.x).multiplyScalar(0.5).add(v1.set(Math.random() - 0.5, 0, Math.random() - 0.5).multiplyScalar(3)); this.rag = { p, tie, old: p.map((q) => q.clone().addScaledVector(v2.copy(this.vel).add(v3.copy(q).sub(p[0]).cross(spin).multiplyScalar(-1)), -1 / 60)), acc: 0 };
    }
    const { p, old, tie } = this.rag, h = 1 / 60; this.rag.acc = Math.min(0.1, this.rag.acc + dt);
    while (this.rag.acc >= h) {
      this.rag.acc -= h;
      p.forEach((q, i) => { v1.copy(q).sub(old[i]).multiplyScalar(0.992); if (v1.length() > 0.5) v1.setLength(0.5); old[i].copy(q); q.add(v1); q.y -= 22 * h * h; });
      for (let n = 0; n < 7; n++) {
        for (const [a, b, l, soft] of tie) { v1.copy(p[b]).sub(p[a]); const d = v1.length() || 1; v1.multiplyScalar(((d - l) / d) * 0.5 * soft); p[a].add(v1); p[b].sub(v1); }
        p.forEach((q, i) => { const rad = (i < 7 ? (i === 2 ? 0.17 : 0.12) : 0.05) * k, g = floor.feetAt(q.x, q.z, q.y) + rad; if (q.y < g && g - q.y < 3) { const gr = floor.gradAt(q.x, q.z, 0.3, q.y); v2.set(-gr.gx, 1, -gr.gz).normalize(); q.addScaledVector(v2, (g - q.y) * v2.y); old[i].lerp(q, 0.09); } });
      }
      v1.copy(r.position); v1.y += 0.3 * k; v1.sub(p[0]); const far = v1.length(); v1.multiplyScalar(far > 2.5 ? 1 : 0.07); p.forEach((q, i) => { q.add(v1); old[i].add(v1); });
    }
    r.updateWorldMatrix(true, false); const up = V().copy(p[1]).sub(p[0]).normalize(), right = V().copy(p[6]).sub(p[5]).add(v1.copy(p[4]).sub(p[3])).normalize(), fwd = V().crossVectors(right, up).normalize(); right.crossVectors(up, fwd);
    q2.setFromRotationMatrix(m4.makeBasis(right, up, fwd)); r.getWorldQuaternion(q1).invert(); B[HIPS].quaternion.slerp(q1.multiply(q2), 0.6); B[HIPS].position.lerp(this.body.worldToLocal(v1.copy(p[0])), 0.6); B[CHEST].quaternion.slerp(q2.identity(), 0.3); r.updateWorldMatrix(true, true);
    B[CHEST].getWorldQuaternion(q1).invert(); v5.copy(p[2]).sub(p[1]).applyQuaternion(q1).normalize(); v5.lerp(UP, 0.35).normalize(); B[HEAD].quaternion.setFromUnitVectors(UP, v5);
    [[SH[0], 3, 7], [EL[0], 7, 8], [SH[1], 4, 9], [EL[1], 9, 10], [TH[0], 5, 11], [KN[0], 11, 12], [TH[1], 6, 13], [KN[1], 13, 14]].forEach(([b, x, y]) => this.point(b, v3.copy(p[y]).sub(p[x]).clone()));
  }
  // Where the flashlight sits.
  prepareHulk() {
    if (!this.hulkReady) this.hulkReady = loadHulk().then(asset => {
      this.hulkAsset = asset;
    }).catch(error => {
      this.hulkFailed = true;
      console.warn('Hulk unavailable', error);
    });
    return this.hulkReady;
  }
  lampPosition(out) { return (this.motion?.head ?? this.bones[HEAD]).localToWorld(out.set(0, 0.3, 0.2)); }
  dispose() {
    this.disposed = true;
    this.guardian?.dispose();
    this.equipment?.dispose();
    this.motion?.dispose();
    this.root.removeFromParent(); this.mat.dispose(); this.skin.dispose(); this.hairMat.dispose(); this.blob.material.dispose(); this.mesh.skeleton.dispose();
    if (this.tag) { this.tag.material.map.dispose(); this.tag.material.dispose(); }
  }
}
function nameTag(text, color) {
  const cv = document.createElement('canvas'); cv.width = 320; cv.height = 64; const g = cv.getContext('2d');
  g.font = '700 34px "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.lineWidth = 8; g.strokeStyle = '#080c14'; g.fillStyle = color; g.strokeText(text, 160, 42); g.fillText(text, 160, 42);
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false })); s.scale.set(1.7, 0.34, 1); s.position.y = 2.15; return s;
}
