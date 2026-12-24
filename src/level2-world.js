// Everything you see in Level 2 except the rock: sky, weather, trees, old buildings, mushrooms, rune stones and lost bells.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rich, noiseTex, uTime } from './material.js';
import { pineGeo, branches, rockGeo, campfire, soft } from './scenery.js';
import { ALTAR, BELLS, BOXES, CAMPS, LAND2, MUSHROOMS, PEAK, RUNES, treesIn, zoneOf } from '../shared/rock.js';
import { randoms, smooth } from '../shared/stone.js';

export const SUN = new THREE.Vector3(-0.44, 0.42, -0.79).normalize(); // the mist in the material code glows towards here
const F = LAND2.field, dummy = new THREE.Object3D();
// One mood for each height: [mist, light from above, light from below, sun colour, sun, sky light, mist thickness, storm]
const MOODS = [
  ['#8d9296', '#a9c4e6', '#6d5b47', '#ffd9a3', 4.1, 1.55, 0.0031, 0], ['#7d9088', '#a2c8c4', '#4c5236', '#ffdca0', 3.6, 1.45, 0.0046, 0.08], ['#b09a83', '#bfc6dc', '#8a6444', '#ffcf94', 4.4, 1.5, 0.003, 0],
  ['#8fa6bd', '#a8cdf6', '#7e98ad', '#ffe6c8', 3.9, 1.6, 0.0036, 0.2], ['#4d4a60', '#8f8fc0', '#3d3547', '#c9bce8', 1.7, 1.5, 0.0058, 1], ['#c59d90', '#c3c8f0', '#a58f94', '#ffc692', 4.3, 1.65, 0.0024, 0.1],
].map(([f, s, g, c, sun, sky, fog, storm]) => ({ f: new THREE.Color(f), s: new THREE.Color(s), g: new THREE.Color(g), c: new THREE.Color(c), sun, sky, fog, storm }));

export class Heavens {
  constructor(scene) {
    this.scene = scene; const M = MOODS[0]; scene.fog = new THREE.FogExp2(M.f.getHex(), M.fog); this.now = { f: M.f.clone(), s: M.s.clone(), g: M.g.clone(), c: M.c.clone(), sun: M.sun, sky: M.sky, fog: M.fog, storm: 0 }; this.dark = 0; // dark: 0 to 1, the sky when Thor is called
    this.hemi = new THREE.HemisphereLight(M.s, M.g, M.sky); const sun = this.sun = new THREE.DirectionalLight(M.c, M.sun); sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.07; sun.shadow.radius = 2.2; Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 1, far: 190 }); scene.add(this.hemi, sun, sun.target);
    this.u = { uTime, n: { value: noiseTex }, s: { value: SUN }, storm: { value: 0 }, flash: { value: 0 }, haze: { value: M.f.clone() } };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1350, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.u,
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform float uTime,storm,flash; uniform sampler2D n; uniform vec3 s,haze; void main(){ vec3 r=normalize(d); float h=clamp(r.y,0.,1.), a=max(dot(r,s),0.), clear=1.-storm;
        vec3 c=mix(vec3(.43,.41,.40),vec3(.085,.19,.36),pow(h,.5)); c+=vec3(.42,.22,.08)*pow(a,5.)*(1.-h*.6)+vec3(.9,.62,.32)*pow(a,60.)+vec3(3.,2.3,1.5)*smoothstep(.9988,.9993,a);
        vec2 u=r.xz/(r.y+.14); float cl=texture2D(n,u*.05+uTime*.0009).r*.6+texture2D(n,u*.15-uTime*.0013).g*.28+texture2D(n,u*.37).b*.12; float k=smoothstep(.45,.7,cl)*smoothstep(.0,.2,r.y);
        c=mix(c,mix(vec3(.40,.42,.50),vec3(.86,.72,.58),smoothstep(.45,.8,cl)*.7+a*.3),k*.75);
        float roll=texture2D(n,u*.09+uTime*.004).r*.65+texture2D(n,u*.23-uTime*.006).g*.35; vec3 st=mix(vec3(.05,.052,.085),vec3(.19,.18,.25),smoothstep(.3,.75,roll)); st+=vec3(.55,.7,1.1)*flash*smoothstep(.35,.8,roll);
        c=mix(c,st,storm*(.45+.55*smoothstep(-.02,.25,r.y))); c=mix(haze*1.05,c,smoothstep(-.03,.1,r.y)); gl_FragColor=vec4(c,1.); }` })); this.dome.renderOrder = -9; this.dome.frustumCulled = false; scene.add(this.dome);
    // Mountains far away, each row paler than the one before it. They stay down there while you climb.
    this.rings = new THREE.Group(); scene.add(this.rings);
    [[1240, 330, 3.1, '#8b98a8'], [1130, 220, 7.7, '#6f8196'], [1010, 120, 13.3, '#566a7d']].forEach(([R, H, seed, color], row) => {
      const r = randoms(seed * 100), pos = [], col = [], idx = [], N = 300, wave = Array.from({ length: 10 }, (_, i) => [2 + i * 3 + Math.floor(r() * 3), r() * 6.28, 1 / (1 + i * 0.75)]), c = new THREE.Color(color), low = new THREE.Color('#a9a7a4');
      const top = (i) => { const a = (i / N) * 6.2832; let h = 0, m = 0; for (const [f, p, w] of wave) { h += (1 - Math.abs(Math.sin(a * f * 0.5 + p))) * w; m += w; } return 20 + H * (0.15 + (h / m) * 1.25); };
      for (let i = 0; i <= N; i++) { const a = (i / N) * 6.2832, h = top(i % N), light = 1 + Math.max(-0.25, Math.min(0.35, (top((i + 1) % N) - h) * 0.012)); for (const [y, t] of [[h, 0], [h * 0.45, 0.55], [-60, 1]]) { pos.push(Math.cos(a) * R, y, Math.sin(a) * R); const q = c.clone().multiplyScalar(light).lerp(low, t); col.push(q.r, q.g, q.b); } }
      for (let i = 0; i < N; i++) for (let j = 0; j < 2; j++) { const q = i * 3 + j; idx.push(q, q + 1, q + 3, q + 3, q + 1, q + 4); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
      this.ringMat ??= new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, depthWrite: false }); const o = new THREE.Mesh(geo, this.ringMat); o.renderOrder = -5 + row; o.frustumCulled = false; this.rings.add(o);
    });
    // A sea of cloud between the last hills and those mountains.
    this.sea = new THREE.Mesh(new THREE.RingGeometry(420, 1300, 64, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, uniforms: this.u, vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }', fragmentShader: 'varying vec3 w; uniform sampler2D n; uniform vec3 haze; uniform float uTime; void main(){ float a=texture2D(n,w.xz*.0011+uTime*.0004).r*.65+texture2D(n,w.xz*.0042-uTime*.0008).g*.35; float d=length(w.xz-vec2(0.,317.)); gl_FragColor=vec4(haze*(.85+a*.5),smoothstep(470.,640.,d)*(.55+.45*smoothstep(.35,.6,a))); }' })); this.sea.position.set(0, 34, 317); this.sea.renderOrder = -1; scene.add(this.sea);
    const N = this.N = 900, r = randoms(3); this.seed = Float32Array.from({ length: N * 3 }, () => r() * 40); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); this.snow = new THREE.Points(g, new THREE.PointsMaterial({ map: soft, color: '#eef5fb', size: 0.13, transparent: true, opacity: 0, depthWrite: false })); this.snow.frustumCulled = false; scene.add(this.snow); this.drift = 0; this.next = 4;
  }
  // bolts: storm lightning. boom(distance): thunder that arrives later.
  update(t, dt, me, eye, wind, inside, bolts, boom) {
    const q = MOODS[zoneOf(me.y)], n = this.now, k = 1 - Math.exp(-0.7 * dt), D = this.dark; for (const c of ['f', 's', 'g', 'c']) n[c].lerp(q[c], k); for (const c of ['sun', 'sky', 'fog', 'storm']) n[c] += (q[c] - n[c]) * k;
    const { scene, u } = this, flash = u.flash.value = Math.max(0, u.flash.value - dt * 2.6, bolts.flash * 0.9); u.storm.value = Math.max(n.storm, D); scene.fog.color.copy(n.f).lerp(new THREE.Color('#2b2d3c'), D * 0.8).multiplyScalar((1 - inside * 0.9) * (1 + flash * 0.5)); u.haze.value.copy(n.f).lerp(new THREE.Color('#2b2d3c'), D * 0.8); scene.fog.density = n.fog + inside * 0.012 + D * 0.002;
    this.hemi.color.copy(n.s); this.hemi.groundColor.copy(n.g); this.hemi.intensity = n.sky * (1 - inside * 0.6) * (1 - D * 0.55) + flash * 2.2 * (1 - inside); this.sun.color.copy(n.c); this.sun.intensity = n.sun * (1 - D * 0.8);
    const f = this.sun.target.position.set(Math.round(me.x / 2) * 2, Math.round(me.y / 2) * 2, Math.round(me.z / 2) * 2); this.sun.position.copy(f).addScaledVector(SUN, 100); this.dome.position.copy(eye); this.rings.position.set(eye.x * 0.6, -30, eye.z * 0.6 + 120);
    const fall = Math.max(smooth(225, 262, me.y) * 0.85, 0) * (1 - inside), a = this.snow.geometry.attributes.position.array; this.snow.visible = fall > 0.01; this.snow.material.opacity = fall; this.drift += (wind * 5 + 0.8) * dt;
    if (this.snow.visible) { const wrap = (v, c) => c + ((((v - c) % 40) + 60) % 40) - 20, s = this.seed; for (let i = 0; i < this.N; i++) { const j = i * 3; a[j] = wrap(s[j] + this.drift + Math.sin(t * 0.9 + i) * 0.7, eye.x); a[j + 1] = wrap(s[j + 1] - t * (1.5 + (i % 7) * 0.2), eye.y); a[j + 2] = wrap(s[j + 2] + t * 0.5 + Math.cos(t * 0.7 + i) * 0.4, eye.z); } this.snow.geometry.attributes.position.needsUpdate = true; }
    if (n.storm > 0.6 && (this.next -= dt) <= 0) { this.next = 3 + Math.random() * 7; const w = Math.random() * 6.28, d = 45 + Math.random() * 130, x = me.x + Math.cos(w) * d, z = me.z + Math.sin(w) * d, y = F.heightAt(x, z); if (y > -900) { bolts.strike(new THREE.Vector3(x + 20, y + 170, z), new THREE.Vector3(x, y, z), eye, { width: 1.1, secs: 0.45, light: 0.35 }); u.flash.value = 1; boom(d); } }
    return n.storm;
  }
}

// ---------- trees: full detail near you, simple ones further away, plain cones on the far slopes ----------
export class Woods {
  constructor(scene) {
    const leaf = rich('#ffffff', { vertexColors: true, side: THREE.DoubleSide, bump: 1.2, scale: 2.6, streak: 0.5, grain: 0.7, sway: 0.0035, rim: 0.1, head: 'uniform vec3 uEye;', code: 'float zz = vViewPosition.z, hide = max(smoothstep(.95, .5, length(vViewPosition.xy) / max(zz, .01)) * step(zz, 5.4), smoothstep(2.6, 1.5, zz)); if (hide > fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))) + .001) discard; diffuseColor.rgb = diffuseColor.rgb * vec3(2.3, 1.75, .95) + vec3(.02, .016, .0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .78, .86), smoothstep(.2, .6, wn.y + (n1.g - .5) * .7) * smoothstep(195., 235., vWP.y));' }), bark = rich('#6b574a', { bump: 1.2, scale: 1.4, streak: 0.22, grain: 0.5, sway: 0.0022 }), far = rich('#ffffff', { vertexColors: true, bump: 0.8, scale: 0.8, grain: 0.6, code: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .68, .76), smoothstep(195., 240., vWP.y) * .7);' });
    const cone = (() => { const g = mergeGeometries([new THREE.ConeGeometry(1.45, 2.6, 7, 1, true).translate(0, 1.9, 0), new THREE.ConeGeometry(0.95, 2.6, 7, 1, true).translate(0, 3.5, 0)]), n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = 0.6 + (g.attributes.position.getY(i) / 5) * 0.9; c.set([0.085 * k, 0.12 * k, 0.05 * k], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; })();
    const mk = (g, m, n, shadow) => { const o = new THREE.InstancedMesh(g, m, n); o.castShadow = shadow; o.receiveShadow = true; o.frustumCulled = false; o.count = 0; o.userData.trees = []; scene.add(o); return o; };
    this.sets = [[pineGeo(11), pineGeo(11, true), leaf], [pineGeo(12), pineGeo(12, true), leaf], [branches(34, 3), branches(34, 3, true), bark]].map(([hi, lo, m]) => ({ hi: mk(hi, m, 90, true), lo: mk(lo, m, 420, true) })); this.far = mk(cone, far, 2600, false); this.at = null; this.known = new Set(); this.solid = this.sets.flatMap((s) => [s.hi, s.lo]);
  }
  // Tiles of forest are planted a few at a time, nearest first.
  plant(p, budget, R = 250) {
    const c = Math.floor(p.x / 32), d = Math.floor(p.z / 32), n = Math.ceil(R / 32); if (this.tile !== c * 4096 + d) { this.tile = c * 4096 + d; this.todo = []; for (let i = -n; i <= n; i++) for (let k = -n; k <= n; k++) { const far = Math.hypot(i, k); if (far <= n && !this.known.has((c + i) * 4096 + d + k)) this.todo.push([far, c + i, d + k]); } this.todo.sort((a, b) => a[0] - b[0]); }
    for (const t0 = performance.now(); this.todo.length && performance.now() - t0 < budget;) { const [, i, k] = this.todo.shift(); this.known.add(i * 4096 + k); if (treesIn(i, k).length) this.fresh = true; }
  }
  update(p, budget = 2.5) {
    this.plant(p, budget); if (this.at && this.at.distanceToSquared(p) < 16 && !(this.fresh && (this.wait = (this.wait ?? 0) + 1) > 20)) return; (this.at ??= new THREE.Vector3()).copy(p); this.fresh = false; this.wait = 0;
    const c = Math.floor(p.x / 32), d = Math.floor(p.z / 32), near = this.sets.map(() => []), away = [];
    for (let i = c - 8; i <= c + 8; i++) for (let k = d - 8; k <= d + 8; k++) if (this.known.has(i * 4096 + k)) for (const t of treesIn(i, k)) { const f = Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z); if (f < 78) near[t.kind].push([f, t]); else if (f < 270 && t.kind < 2) away.push(t); }
    const put = (o, i, t) => { dummy.position.set(t.x, t.y - 0.15, t.z); dummy.rotation.set(Math.sin(t.a * 5) * 0.05, t.a, 0); dummy.scale.set(t.s, t.s * (1 + Math.sin(t.a * 7) * 0.14), t.s); dummy.updateMatrix(); o.setMatrixAt(i, dummy.matrix); o.userData.trees[i] = t; };
    this.sets.forEach((s, q) => { let a = 0, b = 0; near[q].sort((u, v) => u[0] - v[0]); for (const [f, t] of near[q]) { if (f < 23 && a < 90) put(s.hi, a++, t); else if (b < 420) put(s.lo, b++, t); } s.hi.count = a; s.lo.count = b; for (const o of [s.hi, s.lo]) { o.instanceMatrix.needsUpdate = true; o.boundingSphere = null; } });
    let n = 0; for (const t of away) if (n < 2600) put(this.far, n++, t); this.far.count = n; this.far.instanceMatrix.needsUpdate = true;
  }
}

// ---------- houses, towers and other old things ----------
const plank = 'float gap = smoothstep(.05, .0, abs(fract((vWP.x + vWP.z) * 2.6) - .5) - .44); diffuseColor.rgb *= 1. - .4 * gap;';
export function buildings(scene) {
  const look = {
    stone: rich('#77706a', { flatShading: true, bump: 1.2, scale: 0.7, grain: 0.5 }), wood: rich('#6d5440', { bump: 1.3, scale: 1.1, streak: 0.35, grain: 0.55, code: plank }), roof: rich('#4b3a34', { bump: 1.2, scale: 1.1, grain: 0.55, code: 'diffuseColor.rgb *= .78 + .34 * step(.5, fract(vWP.y * 2.4 + n1.r * .3)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.19, .23, .09), smoothstep(.55, .75, n1.r) * .6);' }),
    church: rich('#8d8a86', { flatShading: true, bump: 1.1, scale: 0.6, grain: 0.45, code: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .74, .8), smoothstep(-.6, -2.2, vWP.y));' }), metal: rich('#7e8c90', { flatShading: true, bump: 0.5, scale: 0.9, grain: 0.4, rim: 0.5, code: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .17, .07), smoothstep(.56, .7, n1.r) * .8);' }), red: rich('#9c3427', { flatShading: true, bump: 0.5, scale: 0.9, grain: 0.45, code: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.3, .16, .08), smoothstep(.58, .7, n1.r) * .8);' }),
    dark: rich('#3e414b', { flatShading: true, bump: 1.3, scale: 0.9, grain: 0.5, rim: 0.4 }),
  };
  const lists = new Map(); for (const b of BOXES) { const g = new THREE.BoxGeometry(b.hx * 2, b.hy * 2, b.hz * 2).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(b.x, b.y, b.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(b.pitch, b.yaw, b.roll, 'YXZ')), new THREE.Vector3(1, 1, 1))), id = b.mat + Math.round(b.x / 90) + ',' + Math.round(b.z / 90); if (!lists.has(id)) lists.set(id, []); lists.get(id).push(g); }
  for (const [id, l] of lists) { const o = new THREE.Mesh(mergeGeometries(l), look[/[a-z]+/.exec(id)[0]]); o.castShadow = o.receiveShadow = true; o.matrixAutoUpdate = false; scene.add(o); }
}

// ---------- things to find ----------
const bellGeo = () => new THREE.LatheGeometry([[0.02, 0.62], [0.13, 0.58], [0.2, 0.4], [0.25, 0.16], [0.36, 0.02], [0.38, -0.03], [0.33, -0.02], [0.2, 0.16]].map(([a, b]) => new THREE.Vector2(a, b)), 26);
export class Finds {
  constructor(scene, taken) {
    this.taken = taken; const gold = rich('#d39b38', { space: 'local', side: THREE.DoubleSide, bump: 0.25, scale: 3, grain: 0.25, rim: 1.2, emissive: '#5a3606' });
    this.bells = BELLS.map((b, i) => { const o = new THREE.Mesh(this.geo ??= bellGeo(), gold); o.position.set(b.x, b.y, b.z); o.castShadow = true; o.visible = false; scene.add(o); const s = new THREE.Sprite(this.haloMat ??= new THREE.SpriteMaterial({ map: soft, color: '#ffbe55', transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); s.scale.setScalar(2.1); s.position.y = 0.3; o.add(s); return { ...b, o, i }; });
    // Mushrooms you can bounce on. Close to the pines they glow a little.
    const cap = new THREE.LatheGeometry([[0, 0.98], [0.35, 0.95], [0.72, 0.82], [0.98, 0.6], [1.06, 0.42], [1.0, 0.36], [0.6, 0.42], [0.2, 0.44]].reverse().map(([a, b]) => new THREE.Vector2(a, b)), 30), stem = new THREE.LatheGeometry([[0.3, -0.4], [0.27, 0], [0.19, 0.25], [0.2, 0.5]].map(([a, b]) => new THREE.Vector2(a, b)), 16);
    const capMat = rich('#b23a24', { space: 'local', side: THREE.DoubleSide, bump: 0.35, scale: 1.2, grain: 0.3, rim: 0.8, emissive: '#2c0803', code: 'vec2 sq = vWP.xz * 2.4; vec2 sc = fract(sq) - .5; float dots = smoothstep(.27, .2, length(sc + .16 * vec2(sin(floor(sq.y) * 7.), cos(floor(sq.x) * 5.)))) * step(.55, vWP.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .8, .66), dots); if (vWN.y < -.1) diffuseColor.rgb = vec3(.75, .62, .45);' }), stemMat = rich('#d7c9ab', { space: 'local', bump: 0.6, scale: 2, streak: 0.3, grain: 0.3 });
    this.mush = MUSHROOMS.map((m) => { const g = new THREE.Group(), a = new THREE.Mesh(cap, capMat), b = new THREE.Mesh(stem, stemMat); a.castShadow = a.receiveShadow = b.castShadow = true; g.add(a, b); g.position.set(m.x, m.y, m.z); g.scale.setScalar(m.s * 1.15); g.rotation.set(Math.sin(m.x) * 0.07, m.x, Math.cos(m.z) * 0.07); g.visible = false; scene.add(g); return { ...m, g, squash: 0 }; });
    // Rune stones and the altar: the signs light up one after another.
    this.signs = RUNES.map((q, i) => { const mat = new THREE.MeshBasicMaterial({ color: '#284652', toneMapped: false }), g = new THREE.Group(); const line = (x, y, l, a) => { const o = new THREE.Mesh(new THREE.BoxGeometry(0.055, l, 0.02), mat); o.position.set(x, y, 0); o.rotation.z = a; g.add(o); }; [[[0, 0, 1.1, 0], [0.16, 0.36, 0.5, 0.75], [0.16, 0.06, 0.5, 0.75]], [[-0.18, 0, 1.1, 0], [0.18, 0, 1.1, 0], [0, 0.05, 0.62, 0.8]], [[0, 0, 1.1, 0], [-0.17, 0.4, 0.48, -0.75], [0.17, 0.4, 0.48, 0.75]]][i].forEach((l) => line(...l)); for (const s of [-1, 1]) { const o = s < 0 ? g : g.clone(); const holder = new THREE.Group(); holder.position.set(q.x, q.y + 1.5, q.z); holder.rotation.set(0.08, q.x, 0.06, 'YXZ'); o.position.z = s * 0.375; holder.add(o); scene.add(holder); } return mat; });
    this.y0 = LAND2.floorAt(ALTAR.x, F.heightAt(ALTAR.x, ALTAR.z) + 6, ALTAR.z, 0, 9) ?? F.heightAt(ALTAR.x, ALTAR.z); this.altar = new THREE.Vector3(ALTAR.x, this.y0, ALTAR.z); const mask = this.mask = new THREE.Group(); mask.position.copy(this.altar).y += 0.75; scene.add(mask); this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: '#6fc8ff', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); this.halo.scale.setScalar(5); mask.add(this.halo);
    // A thin light in the sky over the next place worth going.
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 90, 10, 1, true).translate(0, 45, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color('#ffb45e') }, k: { value: 0 } }, vertexShader: 'varying vec2 u; varying float e; void main(){ u=uv; vec3 n=normalize(normalMatrix*normal); vec4 p=modelViewMatrix*vec4(position,1.); e=abs(dot(n,normalize(p.xyz))); gl_Position=projectionMatrix*p; }', fragmentShader: 'varying vec2 u; varying float e; uniform vec3 c; uniform float k; void main(){ gl_FragColor=vec4(c*pow(1.-u.y,1.6)*e*e*k,1.); }' })); this.beam.frustumCulled = false; scene.add(this.beam);
    const pebble = rockGeo(14, 2, 6); this.fires = CAMPS.map((c) => campfire(scene, c, pebble)); this.lights = [0, 1].map(() => { const l = new THREE.PointLight('#ff9248', 12, 16, 1.3); scene.add(l); return l; });
    this.big = new THREE.Mesh(this.geo, gold); this.big.scale.setScalar(2.6); this.big.position.set(PEAK.x, F.heightAt(PEAK.x, PEAK.z) + 3.6, PEAK.z); this.big.castShadow = true; const pivot = this.swing = new THREE.Group(); pivot.position.copy(this.big.position).y += 1.6; this.big.position.set(0, -1.6, 0); pivot.add(this.big); scene.add(pivot); this.ring = 0;
  }
  update(t, dt, me, eye, thunder, goal) {
    for (const b of this.bells) { const d = Math.hypot(b.x - eye.x, b.y - eye.y, b.z - eye.z); b.o.visible = !this.taken.has(b.i) && d < 170; if (b.o.visible) { b.o.rotation.y = t * 1.3 + b.i; b.o.position.y = b.y + Math.sin(t * 2 + b.i) * 0.12; b.o.children[0].scale.setScalar(1.8 + d * 0.02); } }
    for (const m of this.mush) { m.g.visible = Math.hypot(m.x - eye.x, m.y - eye.y, m.z - eye.z) < 120; m.squash = Math.max(0, m.squash - dt * 1.6); const k = Math.sin(m.squash * 14) * m.squash; m.g.scale.set(m.s * 1.15 * (1 + k * 0.22), m.s * 1.15 * (1 - k * 0.4), m.s * 1.15 * (1 + k * 0.22)); }
    this.signs.forEach((s, i) => { const on = thunder.runes[i], k = on ? 1.5 + Math.sin(t * 3 + i) * 0.4 : 0.5 + Math.sin(t * 1.4 + i) * 0.12; s.color.setRGB(0.32 * k, 0.8 * k, 1.15 * k); });
    this.mask.visible = !thunder.owned; this.halo.material.opacity = thunder.ready ? 0.55 + Math.sin(t * 3) * 0.12 : 0.1; if (this.gift) { this.gift.rotation.y = t * 0.8; this.gift.position.y = (thunder.ready ? 0.55 : 0.02) + Math.sin(t * 1.7) * 0.05 * (thunder.ready ? 1 : 0); }
    this.beam.visible = !!goal; if (goal) { this.beam.position.set(goal.x, goal.y, goal.z); this.beam.material.uniforms.c.value.set(goal.blue ? '#5fb8ff' : '#ffb45e'); const d = Math.hypot(goal.x - eye.x, goal.z - eye.z); this.beam.material.uniforms.k.value = smooth(9, 30, d) * 0.55; this.beam.scale.x = this.beam.scale.z = 1 + d * 0.012; }
    const near = CAMPS.map((c, i) => [Math.hypot(c.x - me.x, c.y - me.y, c.z - me.z), c, i]).sort((a, b) => a[0] - b[0]); this.lights.forEach((l, i) => { const c = near[i][1]; l.position.set(c.x + Math.sin(t * 11) * 0.05, c.y + 1, c.z); l.intensity = 12 + Math.sin(t * 13 + i) * 1.6 + Math.sin(t * 29) * 1.2; }); this.fires.forEach((f, i) => { f.g.visible = Math.hypot(CAMPS[i].x - eye.x, CAMPS[i].y - eye.y, CAMPS[i].z - eye.z) < 150; });
    this.ring = Math.max(0, this.ring - dt); this.swing.rotation.x = Math.sin(t * 4.2) * 0.16 * Math.min(3, this.ring); return near[0][0];
  }
}
