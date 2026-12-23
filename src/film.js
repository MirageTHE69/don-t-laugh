// The opening story, played with the real world and real characters.
import * as THREE from 'three';
import { Climber, CHARS } from './climber.js';
import { sfx, say, avalanche } from './sound.js';
import { heightAt, CAMPFIRES, BELL, zOf } from '../shared/world.js';

export const ease = (t) => t * t * (3 - 2 * t), lerp = THREE.MathUtils.lerp, el = (id) => document.getElementById(id), F = CAMPFIRES[0];
const NAME = { pip: ['Pip', '#e86a5f'], aldo: ['Mr. Aldo', '#d8b58a'], bruno: ['Bruno', CHARS.bruno.color], gogo: ['Gogo', CHARS.gogo.color], tara: ['Tara', CHARS.tara.color], mina: ['Mina', CHARS.mina.color] };
const happy = (o) => { o.set({ mouth: 0.5, brow: 0.1 }); o.A[1][0] -= 0.5 + Math.sin(o.t * 3) * 0.25; o.A[1][2] -= 0.8; o.he[1] = Math.sin(o.t * 0.9) * 0.3; };
const upset = (o) => { o.set({ mouth: 0.22, brow: 1.25, lids: 0.12 }); o.he[0] = 0.12; o.he[1] *= 0.2; o.ch[0] += 0.12; };
const beg = (o) => { o.set({ brow: 1.2, lids: -0.05 }); o.A[0] = [-1.2 + Math.sin(o.t * 7) * 0.2, 0.3, -0.9, 0]; o.A[1] = [-2.1 + Math.sin(o.t * 8) * 0.25, 0.35, -0.3, 0]; o.he = [-0.25, 0, 0]; o.he[1] = 0; };
const pull = (o) => { const k = 0.5 + 0.5 * Math.sin(o.t * 2.6); o.A[0] = [-2.75 + k * 0.9, 0.05, -0.4 - k * 0.8, 0]; o.A[1] = [-2.95 + k * 0.9, 0.05, -0.3 - k * 0.8, 0]; o.L[0] = o.L[1] = [-0.3 * k, 0.6 * k, 0.1]; o.hip[1] -= 0.1 * k; o.he[0] = -0.5; o.set({ mouth: 0.5, brow: 1 }); };

export class Film {
  constructor(scene, camera, scenery, haunting) { Object.assign(this, { scene, camera, scenery, haunting, on: false, focus: new THREE.Vector3() }); }
  play(done, shots = SHOTS) {
    this.shots = shots; el('letter').querySelector('small').textContent = 'Pip'; this.on = true; this.done = done; this.t = 0; this.i = -1; this.cast = {}; this.shake = 0; this.white = 0; this.music = 'none'; this.fade = 1; this.puffs = null;
    el('film').hidden = false; el('film').className = ''; el('black').style.opacity = 1; this.#card(''); this.#line(); this.next();
  }
  stop() { this.scenery.setDawn(0);
    if (!this.on) return; this.on = false; avalanche(0); this.scenery.setPast(0); this.scenery.setDawn(0); Object.values(this.cast).forEach((c) => c.dispose()); this.puffs?.removeFromParent(); this.haunting.pip.root.visible = false; this.haunting.light.intensity = 0; el('film').hidden = true; el('letter').hidden = true; this.camera.fov = 62; this.camera.updateProjectionMatrix(); this.done?.();
  }
  #card(big, small = '') { const c = el('card'); c.replaceChildren(Object.assign(document.createElement('b'), { textContent: big }), Object.assign(document.createElement('span'), { textContent: small })); c.classList.toggle('on', !!big); }
  #line(text = '', who) { const p = el('caption'); p.replaceChildren(...(who ? [Object.assign(document.createElement('b'), { textContent: NAME[who][0] + ': ', style: `color:${NAME[who][1]}` })] : []), text); }
  speak(who, text, mood = 0.4) { this.#line(text, who); const c = this.cast[who]; const secs = say(who, text, { mood, vol: 0.4 }); if (c) c.until = this.t + secs; }
  put(id, x, z, yaw, o = {}) { const c = (this.cast[id] ??= Object.assign(new Climber(id), { until: 0 })); this.scene.add(c.root); c.root.visible = true; c.root.position.set(x, o.y ?? heightAt(x, z), z); c.root.rotation.y = yaw; c.seen = false; c.play = o.anim ?? 'idle'; c.sits = !!o.sits; c.mood = o.mood ?? null; c.laugh = 0; c.go = o.go; return c; }
  hide(...ids) { ids.forEach((i) => { if (this.cast[i]) this.cast[i].root.visible = false; }); }
  cam(x, y, z, tx, ty, tz, fov = 42) { this.camera.position.set(x, Math.max(y, heightAt(x, z) + 0.3), z); this.camera.lookAt(tx, ty, tz); if (this.camera.fov !== fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); } this.focus.set(tx, ty, tz); }
  laughAll(who = ['aldo', 'rosa', 'otto']) { who.forEach((w, i) => { this.cast[w].laugh = 2.2; sfx.haha(w, 0.3, { n: 8, at: i * 0.13 }); }); }
  next() { this.i++; this.t = 0; this.cues = []; this.shot = this.shots[this.i]; if (!this.shot) return this.stop(); this.#card(''); this.#line(); this.shot.start?.(this); this.update(0, 0.001); }
  at(time, fn) { this.cues.push([time, fn]); }
  text(t) { this.#line(t); } title(a, b) { this.#card(a, b); }
  update(clock, dt) {
    if (!this.on) return; this.t += dt; const s = this.shot; if (this.t >= s.len) return this.next();
    this.cues = this.cues.filter(([a, fn]) => (this.t >= a ? (fn(), false) : true)); s.run?.(this, this.t / s.len, dt); if (!this.on) return;
    const edge = s.cut ? 0 : 0.6, inn = this.t < (s.cutIn ? 0 : edge) ? 1 - this.t / edge : 0, outt = edge && s.len - this.t < edge ? 1 - (s.len - this.t) / edge : 0; el('black').style.opacity = s.black ? 1 : Math.max(inn, outt); el('white').style.opacity = this.white;
    for (const c of Object.values(this.cast)) if (c.root.visible) { c.go?.(c, this.t, dt); c.talk = this.t < c.until ? 0.12 : 0; c.update(clock, dt, c.play); }
    if (this.shake) this.camera.position.add({ x: (Math.random() - 0.5) * this.shake, y: (Math.random() - 0.5) * this.shake, z: 0 });
  }
}
export const around = (a, r) => [F.x + Math.sin(a) * r, F.z + Math.cos(a) * r, a + Math.PI];
const crowd = (f, o = {}) => { [['aldo', 2.3], ['rosa', 3.5], ['otto', 4.5]].forEach(([id, a]) => f.put(id, ...around(a, 1.75), { mood: happy, ...o })); };

const SHOTS = [
  { len: 8, start: (f) => { f.scenery.setPast(1); f.music = 'past'; crowd(f); f.put('pip', F.x + 5, F.z - 7, 0.4); f.at(0.6, () => f.title('Winter, 1974')); f.at(4, () => { f.title(''); f.text('There was a village under this mountain.'); }); },
    run: (f, k) => f.cam(F.x + lerp(-19, -7, ease(k)), F.y + lerp(13, 4.2, ease(k)), F.z + lerp(20, 10, ease(k)), F.x + 1, F.y + lerp(3.4, 1.2, k), F.z - 4, 46) },
  { len: 6, cut: true, start: (f) => { crowd(f); f.hide('pip'); f.at(0.3, () => { f.text('The people there loved to laugh.'); f.laughAll(); }); f.at(3.3, () => { f.text('Mostly, they laughed at one small boy.'); f.laughAll(['otto', 'rosa']); }); },
    run: (f, k) => { const a = lerp(-0.35, 0.3, k); f.cam(F.x + Math.sin(a) * 4.6, F.y + 1.5, F.z + Math.cos(a) * 4.6, F.x, F.y + 1.15, F.z - 0.5, 40); } },
  { len: 6.5, cut: true, start: (f) => { crowd(f); f.put('pip', F.x + 1.4, F.z - 15, 0, { anim: 'run', go: (c, t, dt) => { if (c.root.position.z < F.z - 2.7) { c.root.position.z += 3.3 * dt; c.root.position.y = heightAt(c.root.position.x, c.root.position.z); } else { c.play = 'idle'; c.mood = beg; } } }); f.at(0.4, () => f.text('His name was Pip.')); f.at(2.3, () => f.speak('pip', 'The snow is cracking! We have to go! Please!', 1)); },
    run: (f, k) => { const p = f.cast.pip.root.position; f.cam(p.x - 1.5 - k * 0.5, p.y + 0.75, p.z + 3.3 - k * 0.9, p.x, p.y + 0.8, p.z, 38); } },
  { len: 5, cut: true, start: (f) => { crowd(f, { mood: null }); f.hide('pip'); f.at(0.2, () => f.speak('aldo', 'Listen to him! The mountain is talking!', 0.5)); f.at(2.3, () => { f.laughAll(); f.text('Everybody laughed.'); }); },
    run: (f, k) => { const c = f.cast.aldo.root.position; f.cam(lerp(F.x + 2.3, F.x + 1.9, k), F.y + 1.45, F.z + 1.5, lerp(c.x, F.x + 0.7, k * 0.3), F.y + 1.45, c.z, lerp(36, 32, k)); } },
  { len: 4.6, start: (f) => { f.hide('aldo', 'rosa', 'otto'); f.put('pip', F.x + 1.4, F.z - 2.7, 0, { mood: upset }); f.at(0.5, () => f.text('Everybody.')); f.at(0.3, () => { ['aldo', 'rosa', 'otto'].forEach((w, i) => sfx.haha(w, 0.14, { n: 7, at: i * 0.2, send: 1.2 })); }); },
    run: (f, k) => { const p = f.cast.pip.root.position; f.cam(p.x - 0.35, p.y + 0.98, p.z + lerp(2.1, 1.45, ease(k)), p.x, p.y + 0.93, p.z, 34); } },
  { len: 7.5, start: (f) => { f.hide('aldo', 'rosa', 'otto'); const x = -3, z0 = zOf(216); let z = z0; while (z > z0 - 14 && heightAt(x, z) < heightAt(x, z0) + 3) z -= 0.1; const g = { z }; f.put('pip', x, z, Math.PI, { anim: 'climb', go: (c, t, dt) => { const p = c.root.position; let n = 0; while (heightAt(x, p.z) < p.y + 0.95 * dt && n++ < 40) p.z -= 0.01; p.y = heightAt(x, p.z); } }); f.at(0.5, () => f.text('So he climbed the mountain alone, in the dark,')); f.at(3.9, () => f.text('to ring the great bell. Then they would have to listen.')); },
    run: (f, k) => { const p = f.cast.pip.root.position; f.cam(p.x + lerp(3.6, 5.4, k), p.y + lerp(0.3, 2.4, k), p.z + lerp(4.2, 7.2, k), p.x, p.y + 0.6, p.z, 44); } },
  { len: 8, start: (f) => { f.put('pip', BELL.x, BELL.z + 0.32, Math.PI * 0.97, { mood: pull }); f.at(0.6, () => f.text('But the bell was too heavy for a boy of eight.')); f.at(4.1, () => { f.scenery.ringBell(0.035, 2.2); sfx.bell(0.35, 1, 196); f.text('It rang one time. Very small.'); }); },
    run: (f, k) => f.cam(BELL.x - lerp(1.3, 0.5, k), BELL.y + 0.75, BELL.z - lerp(5.6, 4.1, k), BELL.x, BELL.y + lerp(2.9, 1.5, ease(Math.min(1, k * 1.6))), BELL.z, 46) },
  { len: 8.5, start: (f) => {
      f.hide('pip'); f.music = 'none'; crowd(f); const N = 460, p = new Float32Array(N * 3), g = new THREE.BufferGeometry(); f.seed = Array.from({ length: N }, () => [(Math.random() - 0.5) * 78, Math.random(), Math.random(), Math.random()]); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); f.puffs = new THREE.Points(g, new THREE.PointsMaterial({ map: f.scenery.soft, color: '#c3d0dd', size: 11, transparent: true, opacity: 0, depthWrite: false })); f.puffs.frustumCulled = false; f.scene.add(f.puffs);
      f.at(0.3, () => { f.laughAll(); f.text('Down in the village, they heard it. They laughed.'); }); f.at(2.6, () => { f.text(''); f.cast.otto.laugh = f.cast.rosa.laugh = 0; f.cast.otto.mood = f.cast.rosa.mood = (o) => { o.set({ mouth: 1, brow: 1.2, lids: -0.1 }); o.he = [-0.35, 1.2, 0]; }; }); f.at(4.6, () => { sfx.haha('aldo', 0.3, { n: 9 }); f.cast.aldo.laugh = 3; f.text('They were still laughing when the snow came.'); }); },
    run: (f, k) => { // the whole mountainside comes down
      const a = Math.max(0, (k - 0.22) / 0.78), front = lerp(118, 6, a ** 1.35), pos = f.puffs.geometry.attributes.position; avalanche(Math.min(1, a * 1.5)); f.shake = a * a * 0.16; f.puffs.material.opacity = Math.min(0.75, a * 4); f.seed.forEach(([x, q, h, r], i) => { const p = front + q * q * 55, z = zOf(p), y = heightAt(THREE.MathUtils.clamp(x, -36, 36), z); pos.setXYZ(i, x + Math.sin(f.t * 3 + r * 9) * 1.5, y + 1.5 + h * h * 9 * (1 - q * 0.5) + Math.abs(Math.sin(f.t * 5 + r * 20)) * 2, z); }); pos.needsUpdate = true; f.white = THREE.MathUtils.smoothstep(k, 0.86, 0.97);
      f.cam(F.x - 1.6, F.y + 1.5, F.z + 6.4, F.x + 0.4, F.y + lerp(1.7, 3.6, k), F.z - 8, 50); }, cut: true },
  { len: 3.6, black: true, start: (f) => { f.white = 0; f.shake = 0; avalanche(0); f.puffs.removeFromParent(); f.puffs = null; f.scenery.setPast(0); f.hide('aldo', 'rosa', 'otto', 'pip'); f.cam(F.x, F.y + 2, F.z + 8, F.x, F.y, F.z); f.at(0.7, () => f.title('Fifty years later', 'four people got the same letter')); } },
  { len: 6, black: true, start: (f) => { f.at(0.2, () => { el('letter').hidden = false; sfx.page(); }); f.at(1.1, () => say('pip', 'Come up. I saved you a seat.', { mood: -0.2, vol: 0.22, send: 1.2 })); f.at(5.5, () => { el('letter').hidden = true; }); } },
  { len: 11, start: (f) => {
      f.music = 'menu'; [['bruno', 2.35], ['tara', 3.2], ['mina', 4.0], ['gogo', 1.55]].forEach(([id, a]) => f.put(id, ...around(a, 1.8))); f.at(0.8, () => f.speak('bruno', 'Relax. It is only an old bell.', 0.2)); f.at(3.6, () => f.speak('gogo', 'Then who is laughing?', 0.6)); f.at(3.1, () => sfx.haha('pip', 0.12, { n: 5, send: 2 }));
      f.at(6, () => { sfx.bell(0.5, 1, 82); f.speak('tara', 'Nobody laughs. Not up here.', -0.2); ['bruno', 'mina', 'gogo', 'tara'].forEach((i) => { f.cast[i].mood = (o) => { o.he[0] = -0.3; o.set({ brow: 0.9, lids: 0 }); }; }); }); },
    run: (f, k) => f.cam(F.x + lerp(-2.6, 2.2, ease(k)), F.y + lerp(1.1, 1.5, k), F.z + lerp(4.9, 5.6, k), F.x, F.y + 1.2, F.z - 1, 44) },
  { len: 6, start: (f) => { const g = f.haunting.pip; f.spot = { x: 2.5, z: zOf(50) }; let z = zOf(38); while (heightAt(2.5, z) < heightAt(2.5, zOf(38)) + 5.4 && z > zOf(54)) z -= 0.2; f.spot.z = z - 0.8; g.fresh = true; f.haunting.light.intensity = 3.2; f.at(0.8, () => sfx.wake()); f.at(2.6, () => f.title('Don’t Laugh')); f.at(3.6, () => haunt(f)); },
    run: (f, k, dt) => { const { x, z } = f.spot, y = heightAt(x, z) + 0.45; f.haunting.pip.update(f.t, dt, [x, y, z, 0, k > 0.6 ? 'laugh' : 'watch']); f.haunting.light.position.set(x, y + 0.5, z + 1.7); f.cam(F.x + 1, lerp(F.y + 1.6, F.y + 3, k), lerp(zOf(27), zOf(33), ease(k)), x, y + 0.2, z, lerp(46, 34, k)); } },
];
const haunt = () => sfx.haha('pip', 0.3, { n: 6, send: 1.5 });
