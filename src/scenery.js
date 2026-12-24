import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clearRockIndex, indexRocks } from './cliff.js';
import * as W from '../shared/world.js';
import { rich, noiseTex, uTime, uWind } from './material.js';

// ---------- mist: thicker below you, brighter towards the moon ----------
const MOON = new THREE.Vector3(-0.44, 0.42, -0.79).normalize();
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth; varying vec3 vFogW;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogDepth = -mvPosition.z; vFogW = transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogW;\n#ifdef FOG_EXP2\nuniform float fogDensity;\n#else\nuniform float fogNear; uniform float fogFar;\n#endif\n#endif';
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
  float fd = fogDensity * vFogDepth * (1. + clamp(-vFogW.y * .05 - .1, 0., 1.6)); float fogFactor = 1. - exp(-fd * fd * .8 - fd * .22);
  vec3 fdir = normalize(vFogW); vec3 fcol = fogColor * (1. + 1.1 * pow(max(dot(fdir, vec3(${MOON.x.toFixed(3)}, ${(MOON.y * 0.4).toFixed(3)}, ${MOON.z.toFixed(3)})), 0.), 5.));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fcol, clamp(fogFactor, 0., 1.));
  #endif
#endif`;

const mesh = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
const v2 = (list) => list.map(([a, b]) => new THREE.Vector2(a, b));
const tint = (g, c, dark = 0) => { const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const s = 1 - dark * Math.random(); a[i * 3] = k.r * s; a[i * 3 + 1] = k.g * s; a[i * 3 + 2] = k.b * s; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const box = (w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => new THREE.BoxGeometry(w, h, d).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
const flat = (g) => (g.index ? g.toNonIndexed() : g);
const join = (list) => mergeGeometries(list.map(flat));

function rockGeo(seed, detail = 3, cuts = 9) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, r = W.makeRng(seed), v = new THREE.Vector3();
  const planes = Array.from({ length: cuts }, () => [new THREE.Vector3(r() - 0.5, r() - 0.4, r() - 0.5).normalize(), 0.62 + r() * 0.25]);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [n, d] of planes) { const k = v.dot(n) - d; if (k > 0) v.addScaledVector(n, -k * 0.96); } v.multiplyScalar(1 + (W.noise(v.x * 3 + seed, v.y * 3 + v.z * 2) - 0.5) * 0.14); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}
function branches(seed, depth = 4, low = false) { // a bare, twisted tree
  const out = [], r = W.makeRng(seed), up = new THREE.Vector3(0, 1, 0);
  const grow = (p, dir, len, rad, d) => {
    let at = p.clone(); const steps = d === depth ? 4 : 2; // the same shape at both levels of detail
    const draw = !low || d > 0;
    for (let i = 0; i < steps; i++) {
      const next = at.clone().addScaledVector(dir, len / steps), a = rad * (1 - (i / steps) * 0.45), b = rad * (1 - ((i + 1) / steps) * 0.45);
      if (draw) out.push(new THREE.CylinderGeometry(b, a, len / steps + 0.03, low ? 3 : d > 2 ? 7 : d > 0 ? 4 : 3, 1, true).applyMatrix4(new THREE.Matrix4().compose(at.clone().add(next).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(up, dir), new THREE.Vector3(1, 1, 1))));
      at = next; dir = dir.clone().add(new THREE.Vector3(r() - 0.5, (r() - 0.35) * 0.5, r() - 0.5).multiplyScalar(0.55)).normalize();
      if (d > 0 && (d < depth || i > 0)) { const s = r() * 6.28; grow(at, dir.clone().multiplyScalar(0.55).add(new THREE.Vector3(Math.cos(s), 0.25 + r() * 0.4, Math.sin(s))).normalize(), len * (0.5 + r() * 0.15), b * 0.62, d - 1); }
    }
  };
  grow(new THREE.Vector3(0, -0.2, 0), up.clone(), 3.3, 0.23, depth);
  for (let i = 0; i < 5; i++) { const a = i * 1.256; out.push(new THREE.ConeGeometry(0.1, 0.9, 5).rotateX(1.25).translate(0, 0, 0.35).rotateY(a).translate(0, 0.02, 0)); }
  return join(out);
}
function pineGeo(seed, low = false) { // heavy drooping branches in layers
  const r = W.makeRng(seed), out = [], dark = new THREE.Color('#0d2420'), tip = new THREE.Color('#3d6a55'), c = new THREE.Color(), N = low ? 18 : 60, L = low ? 5 : 10;
  for (let l = 0; l < L; l++) {
    const f = l / (L - 1), R = 1.6 * (1 - f) ** 0.85 + 0.16, y = 0.95 + f * 3.7, h = (low ? 1.5 : 0.95) - f * 0.25, pos = [], col = [], idx = [], n = low ? 9 : Math.round(15 - f * 8), off = r() * 6;
    for (let j = 0; j <= 3; j++) for (let i = 0; i <= N; i++) {
      const a = (i / N) * 6.2832, t = j / 3, spike = Math.abs(Math.sin((a * n) / 2 + off)) ** 0.7 * (j === 3 ? 0.5 + 0.5 * (i % 2) : 1), q = 0.1 + t * R * (0.62 + 0.38 * spike) * (1 + 0.1 * Math.sin(a * 2 + l)), drop = -t * t * h * (0.55 + 0.4 * spike);
      pos.push(Math.cos(a) * q, y + h * 0.45 + drop * 1.1 - t * 0.12, Math.sin(a) * q); c.lerpColors(dark, tip, t * t * (0.35 + 0.65 * spike)); col.push(c.r, c.g, c.b);
    }
    for (let j = 0; j < 3; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); out.push(g);
  }
  const trunk = tint(new THREE.CylinderGeometry(0.1, 0.24, 2, 8).translate(0, 0.7, 0), '#3c2c25'); trunk.deleteAttribute('uv'); out.push(trunk); return mergeGeometries(out);
}

// ---------- ground ----------
function terrain(scene) {
  const { NX, NZ, X0, Z0, heights: H } = W, n = NX * NZ, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), at = (i, j) => H[Math.max(0, Math.min(NZ - 1, j)) * NX + Math.max(0, Math.min(NX - 1, i))];
  // colour: r = how much path or cave floor, g = shade in hollows, b = slippery ice
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const k = (j * NX + i) * 3, x = X0 + i, z = Z0 + j, h = H[j * NX + i], p = W.pOf(z); pos[k] = x; pos[k + 1] = h; pos[k + 2] = z;
    const gx = (at(i + 1, j) - at(i - 1, j)) / 2, gz = (at(i, j + 1) - at(i, j - 1)) / 2, l = Math.hypot(gx, 1, gz); nor[k] = -gx / l; nor[k + 1] = 1 / l; nor[k + 2] = -gz / l;
    let hi = 0; for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2], [4, 0], [-4, 0], [0, 4], [0, -4]]) hi += Math.max(-1, Math.min(5, at(i + a, j + b) - h)) / 8;
    let shade = 1 - Math.max(0, Math.min(0.62, hi * 0.26)); for (const t of W.trees) if (Math.abs(t.x - x) < 2 && Math.abs(t.z - z) < 2) shade *= 0.8; for (const b of W.houses) { const d = Math.hypot(b.x - x, b.z - z); if (d < 5) shade *= 0.55 + d * 0.09; }
    const mid = p < 126 ? Math.sin(p / 7) * 1.5 * (p < 45 ? 1 : 0) : W.pathX(p); col[k] = p < 124 ? Math.max(0, 1 - Math.abs(x - mid) / (p < 40 ? 3.4 : 2.4)) : 0; col[k + 1] = shade; col[k + 2] = W.isIce(x, z) || W.isSheer(x, z) ? 1 : 0;
  }
  const mat = rich('#ffffff', { vertexColors: true, bump: 1.15, scale: 0.3, grain: 0.26, streak: 0.8, rim: 0.14, sharp: true, code: `
    vec3 mk = vColor.rgb; float p = 90. - vWP.z; float big = texture2D(uNoise, vWP.xz * .035).r, fine = n2.r;
    float steep = 1. - smoothstep(.5, .74, wn.y + (n1.g - .5) * .3);
    float cave = smoothstep(124., 128., p) * (1. - smoothstep(171., 175., p)), ridge = smoothstep(180., 185., p) * (1. - smoothstep(212., 217., p));
    vec3 grass = mix(vec3(.055, .075, .042), vec3(.125, .125, .068), big * .7 + fine * .5); grass = mix(grass, vec3(.05, .072, .058), smoothstep(56., 66., p));
    vec3 dirt = mix(vec3(.10, .075, .054), vec3(.19, .15, .11), fine); vec3 ground = mix(grass, dirt, smoothstep(.25, .75, mk.r + (n1.r - .5) * .9));
    vec3 snowc = mix(vec3(.25, .33, .44), vec3(.39, .46, .55), fine);
    float sn = smoothstep(.4, .62, big * .55 + n1.r * .45 + (p - 104.) / 62. - ridge * .22 + (.8 - mk.g) * .4); ground = mix(ground, snowc, sn * (1. - cave * .8));
    float strata = sin(vWP.y * 2.6 + n1.r * 5. + big * 9.) * .5 + .5; vec3 rock = mix(vec3(.085, .088, .105), vec3(.205, .195, .205), strata * .5 + fine * .5); rock = mix(rock, vec3(.15, .12, .17), ridge * .6);
    float crack = smoothstep(.055, .0, abs(n1.r - .5)) * .6 + smoothstep(.05, .0, abs(n2.r - .5)) * .25; rock *= 1. - crack * .75;
    rock = mix(rock, snowc, smoothstep(.5, .75, n1.g + wn.y * .8 - .15) * smoothstep(95., 130., p) * .8);
    vec3 icew = mix(vec3(.05, .15, .25), vec3(.18, .38, .50), n1.r * .8 + strata * .25) * (1. - crack * .4); rock = mix(rock, icew, cave);
    vec3 cfl = mix(vec3(.10, .17, .25), vec3(.22, .32, .42), fine); ground = mix(ground, cfl, cave * smoothstep(127., 130., p) * (1. - smoothstep(158., 166., p)));
    float slick = smoothstep(.45, .7, mk.b + (n1.r - .5) * .3); ground = mix(ground, vec3(.10, .34, .44) * (.8 + n1.b * .5), slick); bumpK *= 1. - slick * .85;
    vec3 vv = normalize(vViewPosition); float fr = pow(1. - max(dot(normal, vv), 0.), 3.); totalEmissiveRadiance += (vec3(.05, .16, .2) * slick + vec3(.02, .07, .11) * cave * steep) * (.25 + fr * 1.6);
    diffuseColor.rgb = mix(ground, rock, steep) * mix(.42, 1., mk.g); bumpK *= mix(.55, 1.5, steep); hgt = mix(hgt, hgt - crack * .25, steep);
    float gl = step(.80, texture2D(uNoise, vWP.xz * 2.7).g) * sn * (1. - steep) * step(vViewPosition.z, 14.); totalEmissiveRadiance += vec3(.35, .45, .6) * gl * (.5 + .5 * sin(uTime * 2. + vWP.x * 9.));` });
  for (let s = 0; s < NZ - 1; s += 30) { // strips, so parts you cannot see are never drawn
    const rows = Math.min(30, NZ - 1 - s) + 1, a = s * NX * 3, b = (s + rows) * NX * 3, g = new THREE.BufferGeometry(), idx = [];
    for (const [k, src] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(k, new THREE.BufferAttribute(src.slice(a, b), 3));
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < NX - 1; i++) { const q = j * NX + i; idx.push(q, q + NX, q + 1, q + 1, q + NX, q + NX + 1); }
    g.setIndex(idx); const strip = mesh(g, mat); strip.renderOrder = 5; scene.add(strip); // after the trees, so ground behind them is skipped
  }
}

function instanced(geo, m, items, place, cast = true) {
  const o = new THREE.InstancedMesh(geo, m, items.length), d = new THREE.Object3D();
  items.forEach((t, i) => { d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1); place(d, t, i); d.updateMatrix(); o.setMatrixAt(i, d.matrix); });
  o.castShadow = cast; o.receiveShadow = true; o.computeBoundingSphere(); return o;
}
// The same, but in small groups: full detail near you, a simple version far away, or nothing at all.
const groups = [];
function spread(scene, geo, m, items, place, cast, { size = 16, near = 1e9, low = null, solidRock = false, tree = false } = {}) {
  const cells = new Map(); for (const t of items) { const k = Math.floor(W.pOf(t.z) / size) + (t.x > 0 ? 0.5 : 0); (cells.get(k) ?? cells.set(k, []).get(k)).push(t); }
  for (const list of cells.values()) {
    const full = instanced(geo, m, list, place, cast), far = low && instanced(low, m, list, place, false);
    if (tree) {
      full.userData.trees = list;
      if (far) far.userData.trees = list;
    }
    if (solidRock) indexRocks(full); scene.add(full); if (far) scene.add(far); const c = full.boundingSphere; groups.push({ full, far, solid: m, clear: m.userData.clear, r: c.radius, near: near + c.radius * 0.6, x: c.center.x, y: c.center.y, z: c.center.z }); }
}
function detail(cam) { for (const g of groups) { const far = Math.hypot(g.x - cam.x, g.y - cam.y, g.z - cam.z), on = far < g.near; g.full.visible = on; if (g.clear) g.full.material = far < g.r + 5 ? g.clear : g.solid; if (g.far) g.far.visible = !on; } }

function forest(scene) {
  clearRockIndex();
  const rng = W.makeRng(88), live = W.trees.filter((t) => !t.dead), dead = W.trees.filter((t) => t.dead);
  const leaf = (code) => rich('#ffffff', { vertexColors: true, side: THREE.DoubleSide, bump: 1.3, scale: 2.6, streak: 0.5, grain: 0.75, snow: 0.34, sway: 0.0035, rim: 0.2, code }), wood = (code) => rich('#4d4038', { bump: 1.2, scale: 1.4, streak: 0.22, grain: 0.5, snow: 0.35, sway: 0.0022, rim: 0.22, code });
  // Trees between the camera and your climber get a soft round window, so you always see yourself. Only close trees pay for it.
  const fade = '{ float zz = vViewPosition.z, hide = max(smoothstep(.62, .34, length(vViewPosition.xy) / max(zz, .01)) * step(zz, 4.7), smoothstep(1.5, .9, zz)); if (hide > fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))) + .001) discard; }', needles = leaf(''), bark = wood(''); needles.userData.clear = leaf(fade); bark.userData.clear = wood(fade);
  [11, 12].forEach((s, i) => spread(scene, pineGeo(s), needles, live.filter((_, k) => k % 2 === i), (d, t) => { d.position.set(t.x, t.y - 0.1, t.z); d.rotation.set(Math.sin(t.rot) * 0.05, t.rot, 0); d.scale.set(t.s, t.s * (1 + Math.sin(t.rot * 7) * 0.13), t.s); }, true, { tree: true, near: 24, low: pineGeo(s, true) }));
  [21, 34, 55].forEach((s, i) => spread(scene, branches(s, 3), bark, dead.filter((_, k) => k % 3 === i), (d, t) => { d.position.set(t.x, t.y, t.z); d.rotation.set(Math.sin(t.rot) * 0.1, t.rot, Math.cos(t.rot) * 0.1); d.scale.setScalar(t.s * 1.15); }, true, { tree: true, near: 24, low: branches(s, 3, true) }));
  const stone = rich('#6a6872', { flatShading: true, bump: 0.9, scale: 0.8, grain: 0.35, snow: 0.8, rim: 0.12 });
  [5, 6].forEach((s, i) => spread(scene, rockGeo(s, 3), stone, W.rocks.filter((_, k) => k % 2 === i), (d, t) => { d.position.set(t.x, t.y + t.s * 0.2, t.z); d.rotation.set(0, t.rot, 0); d.scale.set(t.s * 1.05, t.s * 0.95, t.s * 1.05); }, true, { solidRock: true, near: 22, low: rockGeo(s, 1) }));
  // Broken slabs give the cliffs a craggy edge.
  const slabs = [];
  for (let n = 0; n < 14000 && slabs.length < 780; n++) { const x = (rng() - 0.5) * 80, z = W.zOf(36 + rng() * 206), g = W.gradAt(x, z); const p = W.pOf(z); if (g.s > 2.2 && !W.inCave(x, z) && (p < 123 || p > 172) && (p < 181 || p > 215)) slabs.push({ x, z, y: W.heightAt(x, z), a: Math.atan2(g.gx, g.gz), s: 0.5 + rng() ** 2 * 1.7, r: rng() }); }
  spread(scene, rockGeo(9, 2, 12), rich('#47464f', { flatShading: true, bump: 1, scale: 0.5, grain: 0.4, snow: 0.6, rim: 0.12 }), slabs, (d, t) => { d.position.set(t.x + Math.sin(t.a) * 0.22 * t.s, t.y + 0.1, t.z + Math.cos(t.a) * 0.22 * t.s); d.rotation.set(-0.25, t.a, (t.r - 0.5) * 1.2, 'YXZ'); d.scale.set(t.s * 1.15, t.s * 1.05, 0.3 + t.s * 0.3); }, false, { solidRock: true, near: 18, low: rockGeo(9, 1, 12) });
  spread(scene, iceSpike(0.11, 1.3), iceMat(), slabs.filter((t) => W.pOf(t.z) > 108), (d, t) => { d.position.set(t.x - Math.sin(t.a) * 0.32, t.y + 0.1, t.z - Math.cos(t.a) * 0.32); d.scale.set(1, 0.5 + t.r, 1); }, false, { near: 40 });
  // Pebbles, dry grass and small bushes on the floor.
  const pebbles = [], tufts = [], camps = W.CAMPFIRES;
  for (let n = 0; n < 9000; n++) {
    const p = rng() * 122, z = W.zOf(p), x = (rng() - 0.5) * (p < 60 ? 60 : 72), g = W.gradAt(x, z, 0.5); if (g.s > 0.7 || W.houses.some((h) => Math.hypot(h.x - x, h.z - z) < 4.2) || camps.some((c) => Math.hypot(c.x - x, c.z - z) < 1.6)) continue;
    const road = Math.abs(x - Math.sin(p / 7) * 1.5) < 2 && p < 42, it = { x, z, y: W.heightAt(x, z), r: rng() * 6.28, s: 0.6 + rng() * 0.8 }; if (rng() < (road ? 0.2 : 0.07)) pebbles.push(it); else if (!road && W.noise(x / 5, z / 5) > 0.42 && tufts.length < 5200) tufts.push(it);
  }
  spread(scene, rockGeo(14, 1, 5), rich('#3b393c', { flatShading: true, lite: true }), pebbles, (d, t) => { d.position.set(t.x, t.y + 0.015, t.z); d.rotation.set(t.r, t.r * 2, 0); d.scale.setScalar(t.s * 0.062); }, false, { size: 10, near: 18 });
  const blades = []; for (let i = 0; i < 13; i++) { const a = i * 2.4, h = 0.2 + (i % 4) * 0.09, w = 0.012, g = new THREE.BufferGeometry(), lean = 0.12 + (i % 3) * 0.07; g.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, 0, w, 0, 0, w * 0.7, h * 0.55, lean * 0.35, -w, 0, 0, w * 0.7, h * 0.55, lean * 0.35, -w * 0.7, h * 0.55, lean * 0.35, -w * 0.7, h * 0.55, lean * 0.35, w * 0.7, h * 0.55, lean * 0.35, 0, h, lean], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(9).fill([0, 1, 0.2]).flat(), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute([0, 0, 0.5, 0, 0.5, 0.5, 0.5, 0.5, 1].flatMap((t) => [0.05 + t * 0.2, 0.06 + t * 0.17, 0.035 + t * 0.075]), 3)); blades.push(g.rotateY(a).translate(Math.cos(a) * 0.09, 0, Math.sin(a) * 0.09)); }
  spread(scene, mergeGeometries(blades), rich('#ffffff', { vertexColors: true, side: THREE.DoubleSide, lite: true, sway: 0.16 }), tufts, (d, t) => { d.position.set(t.x, t.y - 0.02, t.z); d.rotation.y = t.r; d.scale.set(t.s * 1.2, t.s, t.s * 1.2); }, false, { size: 8, near: 22 });
}
const iceMat = (o = {}) => rich('#a9d9ec', { bump: 0.35, scale: 1.6, streak: 0.3, grain: 0.15, rim: 1.1, emissive: '#0c2a3a', ...o });
const iceSpike = (r, h) => { const pts = [], n = 8; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([Math.max(0.004, r * (1 - t) ** 0.8 * (1 + 0.12 * Math.sin(t * 22))), -t * h]); } return new THREE.LatheGeometry(v2(pts).reverse(), 9); };

// Twigs, the ice cave and the markers on the ridge.
function places(scene) {
  const rng = W.makeRng(61), sticks = W.twigs.flatMap((t) => Array.from({ length: 9 }, () => ({ t, z: t.z, a: rng() * 6.28, d: rng() * 0.8, r: rng() * 3.14 }))), wood = rich('#5b4636', { bump: 1.2, scale: 1.8, streak: 0.3, grain: 0.5, snow: 0.35, rim: 0.15 });
  const twig = join([new THREE.CylinderGeometry(0.018, 0.034, 0.95, 5).rotateZ(1.57), new THREE.CylinderGeometry(0.007, 0.016, 0.4, 4).rotateZ(1.0).translate(0.2, 0.1, 0.03), new THREE.CylinderGeometry(0.007, 0.014, 0.32, 4).rotateX(1.1).rotateZ(1.2).translate(-0.12, 0.05, 0.12)]);
  spread(scene, twig, rich('#8d7352', { bump: 0.8, scale: 2, grain: 0.4 }), sticks, (d, { t, a, d: far, r }) => { const x = t.x + Math.cos(a) * far, z = t.z + Math.sin(a) * far; d.position.set(x, W.heightAt(x, z) + 0.05, z); d.rotation.set(0, r, (r - 1.5) * 0.12); }, false, { near: 24 });

  const pos = [], roof = (x, p) => [x, W.ceilingAt(x, W.zOf(p)), W.zOf(p)];
  for (let p = W.CAVE.from + 0.01; p < W.CAVE.roofTo - 1; p += 0.5) for (let i = -18; i < 18; i++) {
    const c0 = W.pathX(p), c1 = W.pathX(p + 0.5), a = roof(c0 + i / 2, p), b = roof(c0 + i / 2 + 0.5, p), e = roof(c1 + i / 2, p + 0.5), d = roof(c1 + i / 2 + 0.5, p + 0.5); pos.push(...a, ...b, ...e, ...b, ...d, ...e);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  scene.add(mesh(g, rich('#2f5f80', { side: THREE.DoubleSide, bump: 1.4, scale: 0.35, grain: 0.35, rim: 0.5, emissive: '#04121c' })));
  const spikes = Array.from({ length: 170 }, () => { const p = 128 + rng() * 29, x = W.pathX(p) + (rng() - 0.5) * 11; return { x, z: W.zOf(p), y: W.ceilingAt(x, W.zOf(p)) + 0.15, s: 0.4 + rng() * 0.9 }; });
  scene.add(instanced(iceSpike(0.2, 1.5), iceMat(), spikes, (d, t) => { d.position.set(t.x, t.y, t.z); d.scale.set(t.s, t.s, t.s); }, false));
  const shard = flat(new THREE.CylinderGeometry(0.1, 0.17, 0.85, 6).translate(0, 0.42, 0)), point = flat(new THREE.ConeGeometry(0.1, 0.24, 6).translate(0, 0.97, 0)), gem = mergeGeometries([shard, point]);
  for (const violet of [false, true]) {
    const list = W.crystals.filter((c) => c.violet === violet).flatMap((c) => [0, 1, 2, 3, 4].map((k) => ({ c, k })));
    scene.add(instanced(gem, rich(violet ? '#6f4fc4' : '#2f9db4', { flatShading: true, bump: 0.25, scale: 2, grain: 0.25, emissive: violet ? '#5a36c0' : '#1c8ba6', rim: 1.6 }), list, (d, { c, k }) => { const a = k * 1.256 + c.s * 9; d.position.set(c.x + Math.cos(a) * 0.16 * (k ? 1 : 0), c.y - 0.1, c.z + Math.sin(a) * 0.16 * (k ? 1 : 0)); d.rotation.set(Math.sin(a) * 0.5 * (k ? 1 : 0.2), a, c.side * 0.25 - Math.cos(a) * 0.5 * (k ? 1 : 0)); d.scale.setScalar(c.s * (k ? 1.1 + (k % 3) * 0.3 : 2.2)); }, false));
  }
  const loose = W.icicles.map((c) => { const m = mesh(iceSpike(0.34, 2.1), iceMat({ emissive: '#1a4a60' }), c.x, c.y + 0.1, c.z); scene.add(m); return m; });

  // Poles with rags show which way the wind blows.
  const rags = [186, 192, 200, 206, 211].map((p, i) => {
    const x = W.pathX(p) + (i % 2 ? 1.9 : -1.9), z = W.zOf(p), y = W.heightAt(x, z); const pole = mesh(new THREE.CylinderGeometry(0.045, 0.075, 2.8, 7), wood, x, y + 1.1, z); pole.rotation.z = (i % 2 ? -1 : 1) * 0.08; scene.add(pole);
    const rag = mesh(new THREE.PlaneGeometry(1.05, 0.42, 14, 4).translate(0.52, 0, 0), rich('#9c3a30', { side: THREE.DoubleSide, bump: 0.5, scale: 2, grain: 0.35, space: 'local', vcode: '{ float w = position.x; transformed.z += sin(w * 7. - uTime * 11.) * .11 * w; transformed.y += sin(w * 5. - uTime * 8.) * .06 * w; }' }), x, y + 2.25, z); scene.add(rag); return rag;
  });
  const pages = W.NOTES.map((n) => {
    const o = new THREE.Group(); o.position.set(n.x, n.y, n.z); o.add(mesh(new THREE.CylinderGeometry(0.04, 0.055, 1.35, 7), wood, 0, 0.6, 0), mesh(new THREE.BoxGeometry(0.56, 0.68, 0.04), wood, 0, 1.12, 0.05));
    const page = mesh(new THREE.PlaneGeometry(0.42, 0.54, 4, 4), rich('#e2cf9c', { bump: 0.4, scale: 3, grain: 0.25, emissive: '#6e5a30', code: 'float ln = step(.5, fract(vWP.y * 16.)) * step(.35, n2.b); diffuseColor.rgb *= 1. - ln * .45;' }), 0, 1.13, 0.085); o.add(page); scene.add(o); return page;
  });
  return { loose, rags, pages };
}

// ---------- village ----------
const uLit = { value: 0 };
function village(scene) {
  const rng = W.makeRng(33), S = [], P = [], T = [], R = [], G = [], D = [];
  W.houses.forEach((b, i) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(b.x, b.y, b.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, b.rot, (i % 2 ? 1 : -1) * 0.02)), new THREE.Vector3(1, 1, 1)), put = (list, g) => list.push(flat(g).applyMatrix4(m)), { w, h, d } = b, rise = 2.5, half = d / 2 + 0.75, slope = Math.atan2(rise, d / 2), len = half / Math.cos(slope);
    put(S, box(w + 0.35, 1.1, d + 0.35, 0, 0.25)); put(P, box(w, h, d, 0, h / 2));
    const tri = new THREE.Shape(v2([[-d / 2, 0], [d / 2, 0], [0, rise]])); for (const s of [-1, 1]) put(P, new THREE.ExtrudeGeometry(tri, { depth: 0.1, bevelEnabled: false }).rotateY(Math.PI / 2).translate(s * (w / 2 - 0.05) - 0.05, h, 0));
    // timber frame
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(T, box(0.24, h, 0.24, sx * w / 2, h / 2, sz * d / 2));
    for (const sz of [-1, 1]) { for (const y of [0.85, h * 0.62, h - 0.08]) put(T, box(w + 0.1, 0.17, 0.12, 0, y, sz * (d / 2 + 0.03))); for (const x of [-0.17, 0.17]) put(T, box(0.15, h, 0.1, x * w, h / 2, sz * (d / 2 + 0.03))); }
    for (const sx of [-1, 1]) { for (const y of [0.85, h - 0.08]) put(T, box(0.12, 0.17, d, sx * (w / 2 + 0.03), y, 0)); put(T, box(0.1, h * 1.05, 0.14, sx * (w / 2 + 0.03), h * 0.52, d * 0.2, 0.6, 0, 0)); put(T, box(0.13, rise - 0.2, 0.14, sx * (w / 2 + 0.04), h + rise / 2 - 0.1, 0)); }
    // shingles, with a few missing or slipped
    for (const s of [-1, 1]) for (let r = 0; r < 8; r++) for (let c = 0; c < 11; c++) {
      if (rng() < 0.035) continue; const along = (r + 0.5) / 8, z = s * half * (1 - along), y = h + rise + 0.1 - (half * (1 - along)) * Math.tan(slope), x = (c - 5 + (r % 2 ? 0.5 : 0) - 0.25) * ((w + 0.9) / 11);
      put(R, tint(flat(box((w + 0.9) / 11 - 0.025, 0.07, len / 8 + 0.16, x, y + rng() * 0.03, z, s * (slope - 0.08), (rng() - 0.5) * 0.07, (rng() - 0.5) * 0.06)), ['#4a3a3c', '#54423e', '#3e3438', '#5a4a44'][(rng() * 4) | 0]));
    }
    put(T, box(w + 1, 0.16, 0.2, 0, h + rise + 0.2, 0));
    for (const s of [-1, 1]) for (const e of [-1, 1]) put(T, box(0.1, 0.2, len + 0.1, e * (w / 2 + 0.45), h + rise / 2 - 0.12, s * (half / 2), s * slope, 0, 0));
    put(S, box(0.8, 2.6, 0.8, w * 0.28, h + rise - 0.2, d * 0.16)); put(S, box(0.98, 0.2, 0.98, w * 0.28, h + rise + 1.1, d * 0.16));
    for (const s of [-1, 1]) {
      const zf = s * (d / 2 + 0.05); for (let k = 0; k < 5; k++) put(T, box(0.215, 1.95, 0.09, (k - 2) * 0.22, 1.02, zf + s * 0.02)); put(T, box(1.3, 0.14, 0.2, 0, 2.05, zf)); put(S, box(1.5, 0.22, 0.75, 0, 0.12, zf + s * 0.35)); put(D, new THREE.SphereGeometry(0.045, 8, 6).translate(0.38, 1, zf + s * 0.09));
      for (const e of [-1, 1]) { const x = e * w * 0.33, y = h * 0.52; const pane = flat(box(0.82, 0.92, 0.05, x, y, zf)); put(G, tint(pane, b.lit ? '#ffffff' : '#000000')); for (const [a, q, X, Y] of [[0.07, 0.95, 0, 0], [0.86, 0.07, 0, 0], [0.1, 1.08, 0.45, 0], [0.1, 1.08, -0.45, 0], [1.05, 0.1, 0, 0.5], [1.12, 0.12, 0, -0.52]]) put(T, box(a, q, 0.12, x + X, y + Y, zf + s * 0.03)); for (const q of [-1, 1]) put(T, box(0.44, 0.98, 0.05, x + q * 0.74, y, zf + s * 0.05, 0, q * s * -0.25, rng() < 0.25 ? 0.12 : 0)); }
    }
  });
  // fences, a well, a cart, a crooked sign
  const post = (x, z, h = 1.05, l = 0) => T.push(flat(box(0.11, h, 0.11, x, W.heightAt(x, z) + h / 2 - 0.1, z, l, 0, l)));
  for (const s of [-1, 1]) for (let k = 0; k < 11; k++) { const x = s * (7.4 + Math.sin(k) * 0.2), z = W.zOf(-1 + k * 1.7), x2 = s * (7.4 + Math.sin(k + 1) * 0.2), z2 = z - 1.7; post(x, z, 1.05, (rng() - 0.5) * 0.16); if (rng() < 0.75) for (const y of [0.42, 0.8]) { const h1 = W.heightAt(x, z), h2 = W.heightAt(x2, z2); T.push(flat(box(0.05, 0.12, 1.85, (x + x2) / 2, (h1 + h2) / 2 + y + (rng() - 0.5) * 0.12, (z + z2) / 2, Math.atan2(h2 - h1, 1.7) + (rng() - 0.5) * 0.12, Math.atan2(x - x2, z - z2), 0))); } }
  const wx = -5.6, wz = W.zOf(14), wy = W.heightAt(wx, wz); for (let k = 0; k < 14; k++) for (let r = 0; r < 3; r++) { const a = (k + r * 0.5) * 0.4488; S.push(flat(box(0.42, 0.29, 0.26, wx + Math.cos(a) * 0.9, wy + 0.1 + r * 0.3, wz + Math.sin(a) * 0.9, 0, -a + 1.57, (rng() - 0.5) * 0.08))); }
  for (const s of [-1, 1]) T.push(flat(box(0.13, 2.1, 0.13, wx + s * 0.95, wy + 1.2, wz))); T.push(flat(new THREE.CylinderGeometry(0.09, 0.09, 1.9, 8).rotateZ(1.57).translate(wx, wy + 1.75, wz))); for (const s of [-1, 1]) for (let c = 0; c < 6; c++) R.push(tint(flat(box(0.42, 0.06, 0.95, wx + (c - 2.5) * 0.43, wy + 2.42, wz + s * 0.38, s * 0.62, 0, 0)), '#4a3a3c'));
  const sx = 3.4, sz = W.zOf(37), sy = W.heightAt(sx, sz); T.push(flat(box(0.14, 2.3, 0.14, sx, sy + 1, sz, 0, 0, 0.07)), flat(box(1.5, 0.34, 0.07, sx + 0.1, sy + 1.85, sz + 0.09, 0, 0, 0.12)), flat(box(1.2, 0.3, 0.07, sx - 0.12, sy + 1.42, sz + 0.09, 0, 0, -0.08)));
  const add = (list, m, cast = true) => { const o = mesh(mergeGeometries(list), m); o.castShadow = cast; scene.add(o); return o; };
  add(S, rich('#6d6a6e', { flatShading: true, bump: 1.1, scale: 0.8, grain: 0.4, snow: 0.55, code: 'float br = max(step(.93, fract(vWP.y * 3.1)), step(.95, fract((abs(wn.x) > .6 ? vWP.z : vWP.x) * 1.9 + floor(vWP.y * 3.1) * .5))); diffuseColor.rgb *= 1. - br * .45; hgt -= br * .3;' }));
  add(P, rich('#8b7c6b', { flatShading: true, bump: 0.7, scale: 0.6, grain: 0.35, code: 'float dirty = smoothstep(.45, .75, n1.r * .7 + n1.b * .5); diffuseColor.rgb *= 1. - dirty * .4; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .09, .07), smoothstep(.58, .62, n1.b) * .5);' }));
  add(T, rich('#4a382c', { flatShading: true, bump: 1.3, scale: 1.5, streak: 0.35, grain: 0.55, snow: 0.45, rim: 0.1 })); add(R, rich('#ffffff', { vertexColors: true, flatShading: true, bump: 0.8, scale: 1.2, grain: 0.4, snow: 0.75 }));
  add(D, rich('#7a6038', { bump: 0.2 }), false);
  const glass = rich('#0c1016', { vertexColors: false, bump: 0.1, head: 'uniform float uLit; varying vec3 vLamp;', vhead: 'attribute vec3 color; varying vec3 vLamp;', vcode: 'vLamp = color;', code: 'float on = max(vLamp.r, uLit); float fl = .82 + .18 * sin(uTime * 7. + vWP.x * 3.) * sin(uTime * 3.1 + vWP.z); totalEmissiveRadiance += vec3(1.5, .66, .2) * on * fl * (.45 + n1.r * .8);' });
  const was = glass.onBeforeCompile; glass.onBeforeCompile = (s, r) => { s.uniforms.uLit = uLit; was(s, r); }; add(G, glass, false);
  // graves
  const arch = new THREE.Shape(); arch.moveTo(-0.29, 0); arch.lineTo(-0.29, 0.62); arch.absarc(0, 0.62, 0.29, Math.PI, 0, true); arch.lineTo(0.29, 0); const stone = new THREE.ExtrudeGeometry(arch, { depth: 0.13, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 2, curveSegments: 10 }).translate(0, -0.08, -0.065), cross = join([box(0.15, 1.15, 0.12, 0, 0.5), box(0.62, 0.15, 0.12, 0, 0.72)]);
  const graves = []; const g2 = W.makeRng(5); for (let i = 0; i < 18; i++) { const x = (i % 2 ? 1 : -1) * (5 + g2() * 2.5), z = W.zOf(18 + i); graves.push({ x, z, y: W.heightAt(x, z), r: g2() - 0.5, i }); }
  const place = (d, t) => { d.position.set(t.x, t.y, t.z); d.rotation.set(t.r * 0.35, t.r, t.r * 0.4); }; const yard = new THREE.Group(); scene.add(yard); yard.add(instanced(stone, rich('#7d828b', { bump: 1, scale: 1.1, grain: 0.45, snow: 0.6, rim: 0.2 }), graves.filter((t) => t.i % 3), place), instanced(cross, rich('#4a382c', { flatShading: true, bump: 1.2, scale: 1.5, grain: 0.5, snow: 0.6 }), graves.filter((t) => !(t.i % 3)), place)); return yard;
}

// ---------- fire ----------
const flameMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime, n: { value: noiseTex }, dim: { value: 1 } },
  vertexShader: 'varying vec2 u; varying float s; void main(){ u=uv; vec4 c=modelMatrix*vec4(0.,0.,0.,1.); s=c.x*.37+c.z*.71; vec3 f=cameraPosition-c.xyz; vec3 r=normalize(vec3(f.z,0.,-f.x)); vec3 w=c.xyz+r*position.x+vec3(0.,position.y,0.)+normalize(vec3(f.x,0.,f.z))*.12; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }',
  fragmentShader: `varying vec2 u; varying float s; uniform float uTime; uniform sampler2D n; void main(){ float t=uTime; float y=u.y; vec2 q=vec2(u.x*.55+s,y*.42-t*.62); float a=texture2D(n,q).r, b=texture2D(n,q*2.3+vec2(.3,-t*.35)).g; float x=(u.x-.5)*2.+(a-.5)*1.1*y; float w=mix(.62,.05,pow(y,.75)); float f=1.-abs(x)/w; f=f*1.5-(1.-(a*.65+b*.5))*y*2.4; f*=smoothstep(0.,.1,y); float h=clamp(f,0.,1.); vec3 c=mix(vec3(.75,.07,.01),vec3(1.5,.5,.06),smoothstep(.1,.5,h)); c=mix(c,vec3(2.1,1.45,.6),smoothstep(.55,1.,h*(1.25-y))); gl_FragColor=vec4(c*smoothstep(0.,.25,h),1.); }` });
const emberMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime }, vertexShader: 'uniform float uTime; varying float a; void main(){ float l=fract(uTime*(.16+position.y*.2)+position.x*7.3); float s=position.z*6.28; vec3 p=vec3(cos(s)*.22+sin(l*7.+s)*.22*l+l*.5,l*2.9,sin(s)*.22+cos(l*6.+s*2.)*.22*l); a=(1.-l)*smoothstep(0.,.05,l); vec4 m=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=26./-m.z*(.4+position.y*.6); }', fragmentShader: 'varying float a; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(1.7,.55,.1)*max(0.,1.-d)*a,1.); }' });
function campfire(scene, c, rock) {
  const g = new THREE.Group(); g.position.set(c.x, c.y, c.z); const log = rich('#3d2a20', { bump: 1.4, scale: 1.6, grain: 0.6, code: 'float hot = smoothstep(.62, .42, length(vWP.xz - uC)) * smoothstep(.45, .7, n2.g + .1 * sin(uTime * 2.)); totalEmissiveRadiance += vec3(1.6, .32, .04) * hot;', head: `const vec2 uC = vec2(${c.x.toFixed(2)}, ${c.z.toFixed(2)});` });
  for (let i = 0; i < 6; i++) { const l = mesh(new THREE.CylinderGeometry(0.075, 0.095, 1.05, 9), log, Math.cos(i * 1.047) * 0.2, 0.26, Math.sin(i * 1.047) * 0.2); l.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-Math.cos(i * 1.047) * 0.55, 0.7, -Math.sin(i * 1.047) * 0.55).normalize()); g.add(l); }
  const stones = new THREE.InstancedMesh(rock, rich('#5f5d63', { flatShading: true, bump: 1, scale: 1, grain: 0.4 }), 13), d = new THREE.Object3D(); for (let i = 0; i < 13; i++) { const a = i * 0.483; d.position.set(Math.cos(a) * 0.74, 0.04, Math.sin(a) * 0.74); d.rotation.set(i, i * 2, 0); d.scale.set(0.2, 0.15 + (i % 3) * 0.03, 0.17); d.updateMatrix(); stones.setMatrixAt(i, d.matrix); } stones.castShadow = stones.receiveShadow = true; g.add(stones);
  for (const t of W.seats.filter((q) => q.camp === c)) { const seat = mesh(new THREE.CylinderGeometry(0.21, 0.23, 1.7, 10).rotateZ(1.57), rich('#4a382c', { bump: 1.3, scale: 1.3, streak: 0.4, grain: 0.5, snow: 0.4 }), t.x - c.x, t.y - c.y + 0.15, t.z - c.z); seat.rotation.y = t.turn; g.add(seat); }
  const flame = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.75).translate(0, 0.86, 0), flameMat); flame.position.y = 0.06; flame.frustumCulled = false; const e = new Float32Array(26 * 3); for (let i = 0; i < e.length; i++) e[i] = Math.random(); const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(e, 3)); const em = new THREE.Points(eg, emberMat); em.frustumCulled = false; g.add(flame, em); scene.add(g); return { g, flame, em };
}

function bellTower(scene) {
  const { x, y, z } = W.BELL, g = new THREE.Group(); g.position.set(x, y, z); const wood = rich('#4d3a2d', { flatShading: true, bump: 1.3, scale: 1.2, streak: 0.4, grain: 0.5, snow: 0.5, rim: 0.15 }), T = [], R = [], rng = W.makeRng(4);
  for (const [a, b] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) T.push(box(0.3, 5.6, 0.3, a, 2.4, b)); for (const s of [-1, 1]) for (const e of [-1, 1]) T.push(box(0.16, 4.1, 0.14, s * 1.5, 1.9, 0, e * 0.8, 0, 0)); for (const s of [-1.5, 1.5]) T.push(box(3.7, 0.26, 0.26, 0, 5, s), box(0.26, 0.26, 3.7, s, 5, 0), box(3.5, 0.2, 0.2, 0, 0.5, s)); T.push(box(3.4, 0.32, 0.32, 0, 5.2, 0));
  for (let side = 0; side < 4; side++) for (let r = 0; r < 7; r++) { const w = 4.6 * (1 - (r + 0.3) / 7), n = Math.max(1, Math.round(w / 0.5)); for (let c = 0; c < n; c++) R.push(tint(flat(box(w / n - 0.02, 0.07, 0.62, (c - (n - 1) / 2) * (w / n), 5.35 + (r + 0.5) * 0.37, 2.3 * (1 - (r + 0.5) / 7), 0.85, (rng() - 0.5) * 0.06, (rng() - 0.5) * 0.06).rotateY(side * 1.5708)), ['#4a3a3c', '#54423e', '#3e3438'][(rng() * 3) | 0])); }
  g.add(mesh(join(T), wood), mesh(mergeGeometries(R), rich('#ffffff', { vertexColors: true, flatShading: true, bump: 0.8, scale: 1.2, grain: 0.4, snow: 0.95 })));
  const bell = new THREE.Group(); bell.position.y = 5; const profile = v2([[0.03, 0.02], [0.3, -0.02], [0.47, -0.16], [0.54, -0.5], [0.6, -0.85], [0.72, -1.18], [0.95, -1.42], [1.0, -1.52], [0.93, -1.53], [0.66, -1.2], [0.5, -0.6], [0.4, -0.2]]);
  bell.add(mesh(new THREE.LatheGeometry(profile, 40), rich('#a8752c', { side: THREE.DoubleSide, bump: 0.35, scale: 1.2, grain: 0.35, emissive: '#1e1104', rim: 1.1, space: 'local', code: 'float ring = smoothstep(.02, .0, abs(vWP.y + 1.02)) + smoothstep(.02, .0, abs(vWP.y + .32)); hgt += ring * .6; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .26, .2), smoothstep(.55, .75, n1.r) * .6);' })), mesh(new THREE.SphereGeometry(0.17, 14, 10), wood, 0, -1.5, 0), mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 6), wood, 0, -0.8, 0));
  const rope = mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.4, 6).translate(0, -1.2, 0), rich('#b89a66', { bump: 1, scale: 4 }), 0, -1.6, 0); bell.add(rope); g.add(bell); scene.add(g); return bell;
}

function sky(scene) {
  const g = new THREE.Group(), warm = { value: 0 }, dawn = { value: 0 };
  g.add(new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uTime, n: { value: noiseTex }, warm, dawn, m: { value: MOON } },
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform float uTime; uniform sampler2D n; uniform float warm; uniform float dawn; uniform vec3 m;
      float h1(vec3 p){ return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5); }
      void main(){ vec3 r=normalize(d); float h=clamp(r.y,0.,1.); vec3 c=mix(vec3(.045,.085,.125),vec3(.010,.017,.045),pow(h,.55)); c=mix(c,mix(vec3(.16,.075,.05),vec3(.03,.025,.055),pow(h,.45)),warm);
        float md=max(dot(r,m),0.); c+=vec3(.10,.15,.20)*pow(md,9.)+vec3(.25,.3,.33)*pow(md,90.);
        vec3 q=floor(r*190.); vec3 f=fract(r*190.)-.5; float s=step(.9925,h1(q)); float tw=.6+.4*sin(uTime*(1.+h1(q+3.)*4.)+h1(q)*40.); float star=s*smoothstep(.33,.0,length(f))*tw*smoothstep(.03,.3,r.y);
        vec2 u=r.xz/(r.y+.18); float cl=texture2D(n,u*.045+uTime*.0011).r*.6+texture2D(n,u*.13-uTime*.0016).g*.28+texture2D(n,u*.31).b*.12; float cloud=smoothstep(.46,.68,cl)*smoothstep(.0,.16,r.y);
        c+=vec3(.75,.85,1.)*star*(1.-cloud)*1.3; vec3 lit=mix(vec3(.022,.036,.06),vec3(.17,.22,.28),pow(md,3.)*.8+.08); c=mix(c,lit*(.7+cl*.7),cloud*.72);
        float disc=smoothstep(.99755,.99785,dot(r,m)); if(disc>0.){ vec3 a=normalize(cross(m,vec3(0.,1.,0.))),b=cross(a,m); vec2 p=vec2(dot(r,a),dot(r,b))*15.; float cr=texture2D(n,p*.35+.2).r*.6+texture2D(n,p*1.1).g*.4; vec3 mo=mix(vec3(.62,.64,.6),vec3(1.05,1.03,.93),smoothstep(.35,.62,cr)); c=mix(c,mo*(1.-cloud*.45),disc); }
        if(dawn>0.){ vec3 e=mix(vec3(.95,.42,.16),vec3(.62,.34,.36),smoothstep(0.,.16,h)); e=mix(e,vec3(.16,.24,.42),smoothstep(.1,.55,h)); e+=vec3(.5,.28,.14)*smoothstep(.46,.68,cl)*smoothstep(.0,.1,h)*(1.-smoothstep(.2,.7,h))*.7; c=mix(c,e,dawn); }
        gl_FragColor=vec4(c,1.); }` })));
  // Far mountains.
  [[372, 74, 3.1, '#0f1d2b', '#24384c'], [345, 50, 7.7, '#0b1622', '#1a2b3b'], [318, 27, 13.3, '#070f18', '#111f2c']].forEach(([R, H, s, lo, hi]) => {
    const pos = [], col = [], idx = [], N = 220, a = new THREE.Color(lo), b = new THREE.Color(hi), c = new THREE.Color(), top = (i) => { const t = (((i + N) % N) / N) * 6.2832, x = Math.cos(t) * 5 + s, y = Math.sin(t) * 5 + s; return -20 + H * (0.25 + 0.75 * (W.noise(x, y) * 0.6 + (1 - Math.abs(W.noise(x * 2.7, y * 2.7) * 2 - 1)) * 0.42 + W.noise(x * 9, y * 9) * 0.13)); };
    for (let i = 0; i <= N; i++) for (let j = 0; j <= 3; j++) { const t = (i / N) * 6.2832, h = top(i), y = j === 3 ? -190 : h - j * j * H * 0.12, sl = top(i + 1) - top(i - 1), n = W.noise(i * 0.9, j * 3 + s); pos.push(Math.cos(t) * R, y, Math.sin(t) * R); c.lerpColors(a, b, j === 3 ? 0.15 : THREE.MathUtils.clamp(0.42 + sl * 0.055 + (n - 0.5) * 0.5 - j * 0.14, 0, 1)); col.push(c.r, c.g, c.b); }
    for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) { const q = i * 4 + j; idx.push(q, q + 1, q + 4, q + 4, q + 1, q + 5); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); const o = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })); o.renderOrder = 6; o.frustumCulled = false; g.add(o);
  });
  g.children[0].renderOrder = 9; // last, so hidden sky costs nothing
  scene.add(g); return { g, warm, dawn };
}

const soft = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(0.35, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); })();
// Small bursts of snow, dust or ice.
class Dust {
  constructor(scene, n = 260, size = .55) {
    this.n = n; this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.d = new Float32Array(n * 4); this.l = new Float32Array(n); this.i = 0; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('d', new THREE.BufferAttribute(this.d, 4));
    this.o = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { m: { value: soft }, size: { value: size } }, vertexShader: 'uniform float size; attribute vec4 d; varying vec4 c; void main(){ c=d; vec4 v=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; gl_PointSize=min(240.,520.*(1.1-d.a*.5)*size/-v.z); }', fragmentShader: 'uniform sampler2D m; varying vec4 c; void main(){ gl_FragColor=vec4(c.rgb,texture2D(m,gl_PointCoord).r*c.a*.5); }' })); this.o.frustumCulled = false; scene.add(this.o);
  }
  burst(x, y, z, n, speed, [r, g, b], up = 1) { for (let q = 0; q < n; q++) { const i = this.i = (this.i + 1) % this.n, a = Math.random() * 6.28, s = speed * (0.3 + Math.random()); this.p.set([x + Math.cos(a) * 0.15, y + 0.08, z + Math.sin(a) * 0.15], i * 3); this.v.set([Math.cos(a) * s, up * s * (0.3 + Math.random()), Math.sin(a) * s], i * 3); this.d.set([r, g, b, 0.9], i * 4); this.l[i] = 1; } }
  update(dt) { for (let i = 0; i < this.n; i++) { const k = i * 3; if (this.l[i] <= 0) { this.d[i * 4 + 3] = 0; continue; } this.l[i] -= dt * 1.5; const f = Math.exp(-2.6 * dt); this.v[k] *= f; this.v[k + 1] = this.v[k + 1] * f - 1.6 * dt; this.v[k + 2] *= f; for (let a = 0; a < 3; a++) this.p[k + a] += this.v[k + a] * dt; this.d[i * 4 + 3] = Math.max(0, this.l[i]) * 0.9; } this.o.geometry.attributes.position.needsUpdate = this.o.geometry.attributes.d.needsUpdate = true; }
}

// Mist colour and light for each zone: [mist, sky light, ground light, moon strength, density]
const MOOD = [['#10202c', '#7fa3cc', '#2b2a30', 2.3, 0.0125], ['#0d211f', '#77a5ae', '#1e2a24', 1.9, 0.0165], ['#0d2233', '#7fb4d8', '#24364a', 2.1, 0.012], ['#1d1c2f', '#9d9dcf', '#2c2838', 2.2, 0.017], ['#17283c', '#a3c3ec', '#323a4c', 2.6, 0.0095]].map(([f, s, g, m, d]) => ({ f: new THREE.Color(f), s: new THREE.Color(s), g: new THREE.Color(g), m, d }));

export function buildScenery(scene) {
  const M = MOOD[0]; scene.fog = new THREE.FogExp2(M.f.getHex(), M.d); const hemi = new THREE.HemisphereLight(M.s, M.g, 1.5); scene.add(hemi);
  const lamps = [...W.CAMPFIRES.map((c) => ({ x: c.x, y: c.y + 1.1, z: c.z, color: new THREE.Color('#ff9248'), fire: true })), ...W.crystals.filter((c) => c.lamp).map((c) => ({ x: c.x - c.side * 1.2, y: c.y + 1.4, z: c.z, color: new THREE.Color(c.violet ? '#8f6dff' : '#4fd4ec') }))];
  let dark = 0, drift = 0, past = 0, dawn = 0; const moon = new THREE.DirectionalLight('#a9c8ff', M.m);
  moon.castShadow = true; moon.shadow.mapSize.set(1536, 1536); moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.05; moon.shadow.radius = 2.5; Object.assign(moon.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 150 }); scene.add(moon, moon.target);
  terrain(scene); forest(scene); const { loose, rags, pages } = places(scene), falls = new Map(), yard = village(scene); const pebble = rockGeo(14, 2, 6);
  const fires = W.CAMPFIRES.map((c) => campfire(scene, c, pebble)), bell = bellTower(scene), dome = sky(scene), dust = new Dust(scene), sparks = new Dust(scene, 320, .074);
  const fireLights = [0, 1].map(() => { const l = new THREE.PointLight('#ff9248', 20, 26, 1.15); scene.add(l); return l; });
  // Banks of mist between the trees and over the edges.
  const banks = Array.from({ length: 16 }, (_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: '#5c7a90', transparent: true, opacity: 0.09, depthWrite: false, fog: false })); s.scale.set(17 + (i % 4) * 5, 4.5 + (i % 3) * 1.6, 1); s.userData = { a: i * 2.4, r: 9 + (i % 5) * 5, v: 0.3 + (i % 3) * 0.2 }; scene.add(s); return s; });
  const N = 1300, snow = new Float32Array(N * 3), rng = W.makeRng(3); for (let i = 0; i < N * 3; i++) snow[i] = rng() * 40;
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); const flakes = new THREE.Points(sg, new THREE.PointsMaterial({ map: soft, color: '#dcebf5', size: 0.11, transparent: true, opacity: 0.8, depthWrite: false })); flakes.frustumCulled = false; scene.add(flakes);

  let ring = 0, ringK = 0.13; const mood = { m: M.m, d: M.d, s: 1.5 };
  return {
    fires, bell, dome, dust, sparks, moon, soft,
    // 1974, when people still lived here.
    setPast(v) { past = v; uLit.value = v; yard.visible = !v; pages.forEach((p) => { p.parent.visible = !v; }); dome.warm.value = v * 0.75; },
    setDawn(v) { dawn = v; dome.dawn.value = v; moon.color.set(v ? '#ffc08a' : '#a9c8ff'); },
    ringBell(k = 0.13, secs = 7) { ring = secs; ringK = k; },
    dropIcicle(i) { falls.set(i, 0); }, readPage(i) { pages[i].material.emissive.set('#0c0a06'); },
    update(t, dt, focus, cam, wind = 0) {
      uTime.value = t; uWind.value += (wind / 2.7 - uWind.value) * Math.min(1, dt * 4); const ease = 1 - Math.exp(-1.6 * dt);
      dark += ((W.inCave(focus.x, focus.z) && focus.y < W.ceilingAt(focus.x, focus.z) && W.pOf(focus.z) < W.CAVE.roofTo ? 1 : 0) - dark) * (1 - Math.exp(-2.5 * dt));
      const q = MOOD[W.zoneAt(focus.z)]; mood.m += (q.m - mood.m) * ease; mood.d += (q.d - mood.d) * ease; scene.fog.color.lerp(past || dawn ? new THREE.Color(past ? '#2a1b1c' : '#7a5348') : q.f, past || dawn ? 1 : ease); hemi.color.lerp(q.s, ease); hemi.groundColor.lerp(q.g, ease);
      hemi.intensity = 1.9 - dark * 0.9; moon.intensity = mood.m * (1 - dark * 0.88) * (past ? 0.75 : dawn ? 1.7 : 1); if (dawn) hemi.intensity = 3.4; scene.fog.density = mood.d + dark * 0.018;
      for (const [i, was] of falls) {
        const c = W.icicles[i], m = loose[i], a = was + dt; falls.set(i, a); // cracks, drops, breaks, grows back
        if (a < 0.8) m.position.set(c.x + Math.sin(a * 90) * 0.05, c.y + 0.1, c.z);
        else if (a < 1.25) m.position.set(c.x, c.y + (c.floor + 1.6 - c.y) * ((a - 0.8) / 0.45) ** 2, c.z);
        else if (a < 25) { if (m.visible) dust.burst(c.x, c.floor, c.z, 34, 3.2, [0.45, 0.72, 0.85], 1.2); m.visible = false; }
        else { m.visible = true; m.position.set(c.x, c.y + 0.1, c.z); m.scale.setScalar(1); falls.delete(i); }
      }
      drift += wind * dt * 5; rags.forEach((r, i) => { const w = Math.abs(wind) / 2.7, to = wind < 0 ? Math.PI : 0; r.rotation.y += (to - r.rotation.y) * Math.min(1, dt * 6) * (w > 0.1 ? 1 : 0); r.rotation.z = -1.25 * (1 - w) + Math.sin(t * (4 + w * 16) + i) * (0.06 + w * 0.08); });
      detail(cam); dome.g.position.copy(cam); moon.target.position.set(Math.round(focus.x), Math.round(focus.y), Math.round(focus.z)); moon.position.copy(moon.target.position).add({ x: -34, y: 62, z: 24 }); dust.update(dt); sparks.update(dt);
      fires.forEach((f, i) => { const c = W.CAMPFIRES[i], on = Math.hypot(c.x - cam.x, c.z - cam.z) < 70; f.g.visible = on; });
      const near = lamps.sort((a, b) => Math.hypot(a.x - focus.x, a.y - focus.y, a.z - focus.z) - Math.hypot(b.x - focus.x, b.y - focus.y, b.z - focus.z));
      fireLights.forEach((l, i) => { const n = near[i], j = n.fire ? 0.05 : 0; l.position.set(n.x + Math.sin(t * 11) * j, n.y + Math.sin(t * 17) * j, n.z + Math.cos(t * 13) * j); l.color.copy(n.color); l.intensity = n.fire ? 15 + Math.sin(t * 13 + i) * 1.8 + Math.sin(t * 29) * 1.3 + Math.sin(t * 5.3) * 1.5 : 13 + Math.sin(t * 1.5 + i) * 2; });
      banks.forEach((s, i) => { const u = s.userData, x = focus.x + Math.cos(u.a + t * 0.012 * u.v) * u.r * 1.7, z = focus.z - 6 + Math.sin(u.a + t * 0.012 * u.v) * u.r; const h = W.heightAt(x, z); s.position.set(x, h < focus.y - 14 ? focus.y - 8 : h + 0.9, z); const d = Math.hypot(x - cam.x, z - cam.z); s.material.color.copy(scene.fog.color).multiplyScalar(3.4); s.material.opacity = 0.2 * THREE.MathUtils.smoothstep(d, 5, 13) * (1 - dark) * (0.65 + 0.35 * Math.sin(t * 0.3 + i)); });
      const a = sg.attributes.position.array, wrap = (v, c) => c + ((((v - c) % 40) + 60) % 40) - 20;
      for (let i = 0; i < N; i++) { const k = i * 3; a[k] = wrap(snow[k] + t * 1.3 + drift + Math.sin(t * 0.9 + i) * 0.7, cam.x); a[k + 1] = wrap(snow[k + 1] - t * (1.1 + (i % 7) * 0.16), cam.y); a[k + 2] = wrap(snow[k + 2] + t * 0.5 + Math.cos(t * 0.7 + i) * 0.4, cam.z); }
      sg.attributes.position.needsUpdate = true; flakes.material.opacity = THREE.MathUtils.clamp((W.pOf(focus.z) - 5) / 90 + past * 0.5, 0.2, 0.9) * (1 - dark); ring = Math.max(0, ring - dt); bell.rotation.z = Math.sin(t * 4.5) * ringK * Math.min(4, ring);
    },
  };
}
