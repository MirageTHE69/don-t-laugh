// The two ways the story can end. Same tools as the opening film.
import * as THREE from 'three';
import { lerp, ease, around, el, F } from './film.js';
import { CHARS } from './climber.js';
import { sfx, say } from './sound.js';
import { ENDING_LINES } from './lines.js';
import { heightAt, CAMPFIRES, BELL, seats, zOf } from '../shared/world.js';

const TOP = CAMPFIRES.at(-1), A = Math.atan2(TOP.x - BELL.x, TOP.z - BELL.z), P = { x: BELL.x + Math.sin(A) * 4.6, z: BELL.z + Math.cos(A) * 4.6 }, ALL = ['bruno', 'mina', 'gogo', 'tara'];
const byBell = (a, r) => [BELL.x + Math.sin(a) * r, BELL.z + Math.cos(a) * r, a + Math.PI];
const scared = (o) => { o.set({ mouth: 0.9, brow: 1.3, lids: -0.12 }); o.he = [-0.1, 0, 0]; o.ch[0] -= 0.12; o.A = [[-0.5, 0.35, -1.6, 0.4], [-0.5, 0.35, -1.6, -0.4]]; };
const sad = (o) => { o.set({ mouth: 0.14, brow: 1.2, lids: 0.15 }); o.he = [0.05, 0, 0]; };
const small = (o) => { o.set({ mouth: 0.2, brow: 0.9, lids: 0.1 }); o.he = [-0.22, 0, 0]; };
const lookUp = (o) => { o.set({ mouth: 0.3, brow: 1.1, lids: -0.05 }); o.he = [-0.5, 0, 0]; };
const sitting = (o) => { o.hip[1] = -0.17; o.L = [[-1.52, 1.5, 0.1], [-1.52, 1.5, 0.1]]; o.A = [[-0.55, 0.12, -0.7, 0.1], [-0.55, 0.12, -0.7, -0.1]]; o.ch = [0.1, 0, 0]; o.he = [0.05, 0, 0]; o.set({ mouth: 0.1, brow: 0.2, lids: 0.1 }); };
const ghostAt = (f, dt, x, z, yaw, mode, light = 3.2, up = 0.4) => { const y = heightAt(x, z) + up, g = f.haunting.pip; g.root.visible = true; g.update(f.t, dt, [x, y, z, yaw, mode]); f.haunting.light.position.set(x + Math.sin(yaw) * 1.7, y + 0.6, z + Math.cos(yaw) * 1.7); f.haunting.light.intensity = light; };
const noGhost = (f) => { f.haunting.pip.root.visible = false; f.haunting.pip.fresh = true; f.haunting.light.intensity = 0; };
const star = (id) => [id, ...ALL.filter((c) => c !== id)];

// Nobody laughed.
export const listened = (id) => [
  { len: 6.5, start: (f) => { f.music = 'none'; star(id).forEach((c, i) => f.put(c, ...byBell(A + [0.75, -0.75, 1.5, -1.5][i], 1.6).slice(0, 2), A, { mood: small })); f.at(0.7, () => f.text('Nobody laughed.')); f.at(2.8, () => f.speak('pip', 'You did not laugh.', -0.3)); },
    run: (f, k, dt) => { ghostAt(f, dt, P.x, P.z, A + Math.PI, k > 0.35 ? 'watch' : 'ask'); { const a = A - 0.12, r = lerp(-3.4, -2.6, ease(k)); f.cam(BELL.x + Math.sin(a) * r, BELL.y + 1.75, BELL.z + Math.cos(a) * r, P.x, BELL.y + 0.95, P.z, lerp(40, 32, k)); } f.white = THREE.MathUtils.smoothstep(k, 0.88, 0.99); }, cut: true },
  { len: 8.5, cutIn: true, start: (f) => { noGhost(f); f.put('pip', P.x, P.z, A + Math.PI, { mood: sad }); f.at(0.9, () => f.speak('pip', 'I only wanted somebody to listen.', 0)); f.at(5, () => { f.cast.pip.mood = small; f.speak(id, ENDING_LINES[id], -0.1); }); },
    run: (f, k) => { f.white = Math.max(0, 1 - k * 7); const s = Math.sin(A + Math.PI), c = Math.cos(A + Math.PI); f.cam(P.x + s * lerp(2.6, 1.9, ease(k)) + c * 0.4, BELL.y + 1.05, P.z + c * lerp(2.6, 1.9, ease(k)) - s * 0.4, P.x, BELL.y + 0.9, P.z, 34); } },
  { len: 10, start: (f) => { f.white = 0; star(id).forEach((c, i) => f.put(c, ...byBell(A + [2.3, 3.6, 1.15, 4.75][i], 0.98), { anim: 'pull' })); f.put('pip', ...byBell(A, 0.62), { anim: 'pull' }); f.at(0.5, () => f.text('One small boy could not ring it.')); f.at(3.6, () => { f.text('Five together could.'); f.scenery.ringBell(0.16, 9); sfx.bell(1, 3); f.shake = 0.03; }); f.at(4.6, () => { f.shake = 0; }); },
    run: (f, k) => { const a = A + lerp(0.75, 0.2, k), r = lerp(5.4, 7.4, ease(k)); f.cam(BELL.x + Math.sin(a) * r, BELL.y + lerp(0.7, 1.6, k), BELL.z + Math.cos(a) * r, BELL.x, BELL.y + lerp(1.5, 2.9, ease(Math.min(1, k * 1.8))), BELL.z, 48); } },
  { len: 11, start: (f) => { f.hide(...ALL, 'pip'); f.scenery.setPast(1); f.music = 'past'; [['aldo', 2.6], ['rosa', 3.35], ['otto', 4.1]].forEach(([c, a]) => { const [x, z] = around(a, 2); f.put(c, x, z, Math.PI, { mood: lookUp }); }); f.at(0.4, () => sfx.bell(0.45, 2, 98)); f.at(0.8, () => f.text('Fifty years late, the village heard the bell.')); f.at(4.4, () => f.text('Nobody laughed.')); ['otto', 'rosa', 'aldo'].forEach((c, i) => f.at(6.2 + i * 1.1, () => { const p = f.cast[c].root.position; f.scenery.dust.burst(p.x, p.y + 0.8, p.z, 34, 1.3, [0.6, 0.72, 0.8], 1.5); f.hide(c); f.text(''); })); },
    run: (f, k) => f.cam(F.x + lerp(1.4, 0.3, k), F.y + 1.25, F.z + lerp(5.2, 6.6, k), F.x, F.y + lerp(1.7, 2.5, k), F.z - 6, 46) },
  { len: 10.5, start: (f) => { f.scenery.setPast(0); f.scenery.setDawn(1); f.music = 'menu'; [['bruno', 2.2], ['tara', 2.68], ['mina', 3.75], ['gogo', 4.3]].forEach(([c, a]) => f.put(c, ...around(a, 1.8))); f.at(0.7, () => f.speak('bruno', 'So. It is over.', 0.1)); f.at(3, () => f.speak('gogo', 'Good. Who wants soup?', 0.5)); f.at(5.6, () => { f.music = 'none'; f.text(''); sfx.haha('pip', 0.2, { n: 5, send: 1.6 }); ALL.forEach((c) => { f.cast[c].mood = scared; }); }); f.at(7.4, () => f.speak('tara', 'That was not me.', 0.2)); },
    run: (f, k) => f.cam(F.x + lerp(2.4, -1.2, ease(k)), F.y + lerp(1.5, 1.3, k), F.z + lerp(5.4, 4.8, k), F.x, F.y + 1.15, F.z - 1, 44) },
  { len: 8, start: (f) => { f.haunting.pip.fresh = true; f.at(1.6, () => { sfx.haha('pip', 0.35, { n: 7, send: 1.2 }); f.title('Don’t Laugh', 'Nobody stayed on the mountain. So he came home with you.'); }); f.at(1.2, () => ALL.forEach((c) => { f.cast[c].mood = scared; })); },
    run: (f, k, dt) => { ghostAt(f, dt, F.x + 0.1, F.z - 2.2, 0, k > 0.2 ? 'laugh' : 'watch', 1.6, lerp(0.1, 1.05, ease(Math.min(1, k * 3)))); f.cam(F.x + 1.1, F.y + 1.9, F.z + lerp(4.6, 3.9, ease(k)), F.x, F.y + 1.0, F.z - 2, 46); } },
];

// Somebody laughed.
export const laughed = (id) => { const seat = seats.at(-1), yaw = Math.atan2(TOP.x - seat.x, TOP.z - seat.z), S = Math.sin(yaw), C = Math.cos(yaw), sx = seat.x + S * 0.08 - C * 0.38, sz = seat.z + C * 0.08 + S * 0.38, gx = seat.x + C * 0.45, gz = seat.z - S * 0.45; return [
  { len: 5.6, cut: true, start: (f) => { f.music = 'none'; const c = f.put(id, ...byBell(A, 1.5).slice(0, 2), A); c.laugh = 3.4; sfx.haha(id, 0.4, { n: 12 }); sfx.haha(id, 0.32, { n: 8, at: 1.9, speed: 0.8 }); f.at(0.5, () => f.text('It was a terrible joke.')); f.at(2.2, () => f.text(`${CHARS[id].name} laughed anyway.`)); f.at(3.6, () => { c.laugh = 0; c.mood = scared; f.text(''); sfx.beat(); }); f.at(4.5, () => sfx.beat()); },
    run: (f, k) => { const c = f.cast[id].root.position, d = lerp(2.5, 1.25, ease(k)); f.cam(c.x + Math.sin(A + 0.15) * d, c.y + 1.4, c.z + Math.cos(A + 0.15) * d, c.x, c.y + 1.38, c.z, 40); } },
  { len: 5, cut: true, start: (f) => { f.haunting.pip.fresh = true; f.at(0.8, () => f.speak('pip', 'Everybody laughs.', -0.5)); f.at(4.1, () => { sfx.scare(); f.shake = 0.12; }); },
    run: (f, k, dt) => { const q = THREE.MathUtils.smoothstep(k, 0.8, 0.96), d = lerp(lerp(3.2, 2.4, k), 1.75, q), x = BELL.x + Math.sin(A) * 1.7, z = BELL.z + Math.cos(A) * 1.7, y = BELL.y + 1.3; ghostAt(f, dt, x + Math.sin(A) * d, z + Math.cos(A) * d, A + Math.PI, k > 0.78 ? 'scare' : 'ask', lerp(3, 1.4, q)); f.cam(x, y, z, x + Math.sin(A) * d, y - 0.05 - q * 0.5, z + Math.cos(A) * d, 46); } },
  { len: 3.6, black: true, start: (f) => { f.shake = 0; noGhost(f); f.at(0.8, () => f.title('One seat is taken')); } },
  { len: 9, start: (f) => { f.haunting.pip.fresh = true; f.put(id, sx, sz, yaw, { mood: sitting, sits: true }); f.at(0.8, () => f.text('He had saved the best seat.')); f.at(4.2, () => { f.text(''); sfx.wake(); }); f.at(6.4, () => { f.cast[id].mood = (o) => { sitting(o); o.set({ mouth: 0.75, lids: -0.05, brow: 0.1 }); o.he = [-0.05, Math.min(0.5, (f.t - 6.4) * 0.5), 0]; }; }); },
    run: (f, k, dt) => { ghostAt(f, dt, gx, gz, yaw, 'watch', 1.2, 0.5); const a = yaw + lerp(-0.95, -0.6, ease(k)), d = lerp(5.4, 3, ease(k)); f.cam(seat.x + Math.sin(a) * d, TOP.y + lerp(1.8, 1.15, k), seat.z + Math.cos(a) * d, seat.x, TOP.y + 0.95, seat.z, 42); } },
  { len: 3.6, black: true, start: (f) => { noGhost(f); f.hide(id); f.at(0.6, () => f.title('One year later', 'four people got the same letter')); } },
  { len: 6.5, black: true, start: (f) => { f.at(0.2, () => { el('letter').querySelector('small').textContent = CHARS[id].name; el('letter').hidden = false; sfx.page(); }); f.at(1.2, () => say(id, 'Come up. I saved you a seat.', { mood: -0.3, vol: 0.28, send: 1.2 })); f.at(6, () => { el('letter').hidden = true; }); } },
  { len: 5.5, start: (f) => { f.cam(F.x + 1, F.y + 2, F.z + 8, F.x, F.y + 5, F.z - 20); f.at(0.6, () => f.title('Don’t Laugh')); f.at(2, () => { sfx.haha('pip', 0.25, { n: 6, send: 1.5 }); sfx.haha(id, 0.25, { n: 6, at: 0.5, send: 1.5 }); }); },
    run: (f, k) => f.cam(F.x + 1, lerp(F.y + 2.4, F.y + 3.4, k), zOf(4), 0, F.y + lerp(9, 12, k), zOf(60), 48) },
]; };
