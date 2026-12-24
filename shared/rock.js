// Level 2: a mountain of 1 km by 1 km, about 440 m high. The climb goes towards +z.
// The rock wall of the first test is still here: it is the first big climb, straight ahead of the first campfire.
import { Field, Quarry, toLand, join, noise3, randoms, smooth, weather } from './stone.js';

export const EDGE = { x: 480, back: -165, front: 800 }, PEAK = { x: 0, z: 415 }, SIZE = 405, HIGH = 440;
export const ZONES2 = [
  { from: -99, name: 'Broken Valley', hint: 'Go where you like. Three old rune stones are sleeping here' },
  { from: 75, name: 'Giant Pines', hint: 'The mushrooms are bouncy. The voices are not your friends' },
  { from: 160, name: 'Hanging Quarry', hint: 'Look for the arches, and for tunnels up through the rock' },
  { from: 240, name: 'Glass Glacier', hint: 'Blue ice, thin air. Rest on the ledges' },
  { from: 325, name: 'Storm Teeth', hint: 'Lightning strikes here, and it charges Thor' },
  { from: 405, name: 'The Second Bell', hint: 'Somebody small is already up here' },
];
export const zoneOf = (y) => { let i = 0; while (i < ZONES2.length - 1 && y >= ZONES2[i + 1].from) i++; return i; };

// ---------- the test wall, now the first cliff ----------
const Q = new Quarry(), block = (...a) => Q.block(...a), tunnel = (...a) => Q.tunnel(...a), r = randoms(71);
export const TOP = 30;
export function land(x, z) { return (noise3(x / 11, 0, z / 11) - 0.5) * 1.8 + (noise3(x / 3.7, 5, z / 3.7) - 0.5) * 0.35; }
// Tall buttresses first: they break the wall into bays, with corners and gullies between them.
for (const [x, y, z, hx, hy, hz, yaw] of [[-34, 11, 1, 4.2, 14, 4.4, 0.4], [-20.5, 7, 0.6, 3, 10, 3.4, -0.35], [-1.5, 17, 2.6, 2.8, 12, 3.6, 0.55], [14.5, 12, 1.2, 3.2, 15, 3.8, -0.5], [30, 16, 2.2, 3.4, 13, 4, 0.3], [42, 10, 0.5, 4, 13, 4.6, -0.25]]) block(x, y, z, hx, hy, hz, yaw, 0.12, -0.05, 0.5);
// Broken stone all over the face. Old rock breaks along its layers, and here the layers all dip the same way.
const DIP = -0.17;
for (let i = 0; i < 128; i++) {
  const x = -45 + 90 * ((i * 0.61803) % 1), y = 0.5 + 31 * ((i * 0.75488 + 0.3) % 1), big = r() ** 2.2;
  block(x, y, 1.7 - r() * 1.9 + y * 0.1 - big * 0.4, 1.1 + r() * 1.2 + big * 3.2, 0.7 + r() * 1 + big * 1.9, 1.6 + big * 1.1, (r() - 0.5) * 1.3, 0.1 + (r() - 0.5) * 0.3, DIP + (r() - 0.5) * 0.16, 0.16 + big * 0.2);
}
// Straight ahead from the campfire: an easy, leaning start, because everybody tries this way first.
block(1.6, 1.3, 1.9, 4.6, 2.6, 2.6, 0.06, 0.16, -0.04, 0.4);
block(3, 5.2, 2.4, 3.6, 2.4, 2.6, -0.12, 0.14, 0.05, 0.4);
// Wide ledges: places to stand, breathe and look around.
export const LEDGES = [[8, 5.6, 3.1], [2.5, 10.4, 3.4], [9.5, 15.2, 3], [3.5, 20.4, 3.2], [9, 25.2, 2.8], [-24, 7.5, 3], [-28, 14.5, 2.8], [-23, 21, 3], [31, 9, 3], [33, 19, 2.8]];
LEDGES.forEach(([x, y, w], i) => block(x, y - 0.75, 0.1 + y * 0.09, w, 0.75, 2.3, Math.sin(i * 5) * 0.15, 0.03, Math.sin(i * 3) * 0.05, 0.24));
// The big roof. Its underside slopes, so you hang from it on your way out.
block(-12.5, 19.6, -1.6, 6.2, 1.7, 5.4, 0.08, 0.3, 0.05, 0.4);
block(-9, 23.2, 0.4, 4, 2, 4, -0.3, 0.1, -0.08, 0.35);
block(-16.5, 23, 1, 3.5, 2.2, 3.6, 0.3, 0.05, 0.1, 0.35);
// The arch: a stone fin with a hole big enough to walk through.
block(22, 8.6, -7.6, 2.5, 9.8, 9.4, 0.12, 0, 0.03, 0.7);
block(21, 17, -4, 2.9, 2.4, 5, 0.3, -0.1, 0.1, 0.4); block(23.4, 3.6, -15.4, 2.2, 4.4, 2.2, 0.5, 0.1, -0.1, 0.4); block(20.6, 9.5, -15.6, 1.9, 2.6, 1.8, -0.3, 0.2, 0.15, 0.4);
Q.add(Q.hollow, { x: 22, y: 4, z: -8.2, far: 11, d(x, y, z) { // a tall round doorway
  const h = y - Math.max(-2, Math.min(5.6, y)), w = z + 8.2 - (y - 4) * 0.08;
  return Math.max(Math.sqrt(h * h + w * w) - 4.5, Math.abs(x - 22) - 6);
} });
// The cave: in at the bottom, a round hall, then a chimney up to a hidden ledge.
export const CAVE = [[-6, 2.1, -7, 2.3], [-7, 2.4, 6, 2.1], [-3, 4.2, 15, 4.2], [4.5, 11, 14.5, 2.2], [5.5, 17.6, 7, 1.7], [6, 18, -4, 1.9]];
for (let i = 1; i < CAVE.length; i++) tunnel(CAVE[i - 1], CAVE[i], CAVE[i - 1][3], CAVE[i][3]);
// Fallen stones in the meadow.
for (const [x, z, s] of [[-13, -13, 2.2], [-17, -10, 1.3], [12, -17, 1.6], [-28, -20, 2.6], [31, -24, 2.4], [5, -34, 1.5], [-8, -38, 2.1], [15, -8, 1.1], [-2, -11, 0.8], [-38, -7, 2.9]]) {
  block(x, land(x, z) + s * 0.35, z, s, s * 0.8, s * 0.85, r() * 6, (r() - 0.5) * 0.6, (r() - 0.5) * 0.6, 0.18 * s);
}
const crown = (x, z) => TOP + (noise3(x / 13, 20, z / 13) - 0.5) * 3 + smooth(10, 50, z) * 9;

// ---------- the mountain ----------
export const LAKE = { x: -170, z: -45, r: 46, y: -2.2 };
const mix = (a, b, t) => a + (b - a) * t;
function shape(x, z) {
  // Up the mountain: shelves to walk on and cliffs to climb, but never the same pattern twice.
  const dx = x - PEAK.x, dz = z - PEAK.z, far = Math.hypot(dx * 0.93, dz) + (noise3(x / 75, 1, z / 75) - 0.5) * 95 + (noise3(x / 27, 2, z / 27) - 0.5) * 26, t = Math.max(0, 1 - far / SIZE);
  const plain = HIGH * t * (0.82 + 0.18 * t), STEP = 21 + (noise3(x / 160, 8, z / 160) - 0.5) * 6, k = plain / STEP + noise3(x / 60, 4, z / 60) * 1.4, f = k - Math.floor(k), stairs = plain + STEP * ((f < 0.76 ? (f * 0.24) / 0.76 : 0.24 + ((f - 0.76) * 0.76) / 0.24) - f);
  let h = mix(plain, stairs, smooth(0.02, 0.07, t) * (0.35 + 0.65 * smooth(0.3, 0.52, noise3(x / 85 + 7, 6, z / 85))));
  h += (noise3(x / 9, 3, z / 9) - 0.5) * 1.5 + (noise3(x / 31, 9, z / 31) - 0.5) * 7 * smooth(0, 0.1, t + 0.02) * (1 - smooth(0.9, 0.97, t));
  // The valley floor rolls gently, with a frozen lake, and high hills close the world.
  const valley = land(x, z) + (noise3(x / 48, 12, z / 48) - 0.45) * 13 * smooth(45, 100, Math.hypot(x, z + 25)); h = mix(valley, h, smooth(0, 0.06, t)) + (t > 0 && t < 0.06 ? 0 : 0);
  const lake = Math.hypot(x - LAKE.x, z - LAKE.z) + (noise3(x / 14, 14, z / 14) - 0.5) * 12; h = mix(LAKE.y, h, smooth(LAKE.r - 2, LAKE.r + 22, lake));
  h += smooth(0, 75, Math.max(Math.abs(x) - 425, -120 - z, z - 745)) * (55 + noise3(x / 40, 15, z / 40) * 45);
  // Around the first cliff the ground stays low in front and meets the top of the wall behind.
  const side = Math.max(Math.abs(x) - 58, -34 - z, z - 41), near = 1 - smooth(0, 30, side); if (near > 0) h = mix(h, z < 28 ? land(x, z) : mix(land(x, z), crown(x, z) - 1.4, smooth(28, 36, z)), near);
  return mix(HIGH * 0.985, h, smooth(9, 26, Math.hypot(dx, dz))); // room for a bell on the very top
}
const CELL = 2, X0 = -500, Z0 = -185, NX = 501, NZ = 504, H = new Float32Array(NX * NZ);
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) H[j * NX + i] = shape(X0 + i * CELL, Z0 + j * CELL);
const h0 = (x, z) => H[Math.max(0, Math.min(NZ - 1, Math.round((z - Z0) / CELL))) * NX + Math.max(0, Math.min(NX - 1, Math.round((x - X0) / CELL)))];
const tilt = (x, z, e = 2) => Math.hypot(h0(x + e, z) - h0(x - e, z), h0(x, z + e) - h0(x, z - e)) / (2 * e);
// Make a round flat place, for a fire, a tower or an altar.
function flatten(x, z, r0, y = h0(x, z)) { for (let j = Math.ceil((z - r0 * 2 - Z0) / CELL); j <= (z + r0 * 2 - Z0) / CELL; j++) for (let i = Math.ceil((x - r0 * 2 - X0) / CELL); i <= (x + r0 * 2 - X0) / CELL; i++) { const k = j * NX + i; H[k] = mix(y, H[k], smooth(r0, r0 * 2, Math.hypot(X0 + i * CELL - x, Z0 + j * CELL - z))); } return y; }
// The flattest place near a wanted height, on the front of the mountain.
function shelf(y, cx, spread = 45) {
  let best = null; for (let z = 40; z < 420; z += 4) for (let x = cx - spread; x <= cx + spread; x += 4) { const h = h0(x, z); if (Math.abs(h - y) > 9) continue; const w = Math.max(tilt(x, z), tilt(x + 5, z), tilt(x - 5, z), tilt(x, z + 5), tilt(x, z - 5)) + Math.abs(h - y) * 0.03; if (!best || w < best.w) best = { x, z, w }; } return best;
}
const FIRES = [[-1, -25, 'The meadow'], [5, 13, 'Top of the wall']];
for (const [y, x, name] of [[78, -40, 'Edge of the pines'], [122, 45, 'Under the tall trees'], [165, -35, 'Quarry gate'], [208, 40, 'The hanging stones'], [250, -25, 'First ice'], [300, 35, 'Blue shelf'], [345, -20, 'Below the teeth'], [392, 10, 'Eye of the storm']]) { const s = shelf(y, x); flatten(s.x, s.z, 6); FIRES.push([s.x, s.z, name]); }
FIRES.push([PEAK.x - 6, PEAK.z - 7, 'The second bell']);

// ---------- places worth the walk ----------
export const RUNES = [[-72, -52], [78, -18], [46, 58]].map(([x, z]) => { flatten(x, z, 4); return { x, z }; });
export const ALTAR = (() => { const s = shelf(52, -20, 40); flatten(s.x, s.z, 7); return { x: s.x, z: s.z }; })();
const spot = (y, x, r0) => { const s = shelf(y, x, 60); flatten(s.x, s.z, r0); return s; };
const TOWER = { x: 128, z: -78 }, PLANE = spot(140, -140, 9), HUT = { x: -52, z: -92 }, HUT2 = spot(96, 120, 6), CHURCH = { x: LAKE.x + 6, z: LAKE.z + 4 }; flatten(TOWER.x, TOWER.z, 7); flatten(HUT.x, HUT.z, 7);
export const SIGHTS = [{ ...TOWER, name: 'The watchtower' }, { ...PLANE, name: 'The lost plane' }, { ...CHURCH, name: 'The sunken church' }, { ...HUT, name: 'The mill hut' }, { ...HUT2, name: 'The hunter’s hut' }];

const F = new Field(X0, Z0, NX, NZ, CELL, H);
// Broken blocks, ledges and spikes, wherever the mountain is steep.
const R2 = randoms(2026);
for (let gz = Z0 + 6; gz < Z0 + NZ * CELL - 8; gz += 4.2) for (let gx = X0 + 6; gx < X0 + NX * CELL - 8; gx += 4.2) {
  const a = R2(), b = R2(), c = R2(), d = R2(), x = gx + a * 4.2, z = gz + b * 4.2; if (Math.abs(x) < 52 && z > -34 && z < 40) continue;
  const y = F.heightAt(x, z), s = F.slopeAt(x, z, 1.5), big = d * d;
  if (FIRES.some(([u, v]) => Math.hypot(u - x, v - z) < 8) || RUNES.some((q) => Math.hypot(q.x - x, q.z - z) < 7) || Math.hypot(ALTAR.x - x, ALTAR.z - z) < 10 || SIGHTS.some((q) => Math.hypot(q.x - x, q.z - z) < 11)) continue;
  if (s < 1.35) { // boulders on the shelves, and the teeth near the top
    if (y > 322 && y < 415 && c < 0.026) block(x, y + 5 + d * 5, z, 1.8 + a * 1.5, 8 + d * 8, 1.7 + b * 1.4, a * 6, (b - 0.5) * 0.3, (a - 0.5) * 0.3, 0.4);
    else if (c > 0.988) { const q = 0.8 + big * 3; block(x, y + q * 0.3, z, q, q * 0.8, q * 0.85, a * 6, (b - 0.5) * 0.6, (d - 0.5) * 0.6, 0.18 * q); }
    continue;
  }
  const gxv = F.heightAt(x + 2, z) - F.heightAt(x - 2, z), gzv = F.heightAt(x, z + 2) - F.heightAt(x, z - 2), yaw = Math.atan2(gxv, gzv);
  if (c < 0.2) block(x - Math.sin(yaw) * 0.3, y, z - Math.cos(yaw) * 0.3, 1.8 + a * 1.6, 0.6 + b * 0.3, 1.5 + d * 0.8, yaw + (b - 0.5) * 0.3, 0.03, (d - 0.5) * 0.12, 0.24); // a ledge to rest on
  else if (c < 0.93) block(x - Math.sin(yaw) * 0.4, y, z - Math.cos(yaw) * 0.4, 1 + a * 1.1 + big * 3, 0.7 + b * 0.9 + big * 1.8, 1.2 + big * 1.2, yaw + (b - 0.5) * 1.3, 0.1 + (a - 0.5) * 0.3, DIP + (d - 0.5) * 0.16, 0.16 + big * 0.2);
}
// Stone arches to walk under and climb over, and tunnels that go up through a cliff.
export const ARCHES = [], TUNNELS = [];
for (let tries = 0; tries < 6000 && (ARCHES.length < 12 || TUNNELS.length < 9); tries++) {
  const x = (R2() - 0.5) * 640, z = 30 + R2() * 640, y = F.heightAt(x, z), a = R2() * 6.28, far = (l, gap) => l.every((q) => Math.hypot(q.x - x, q.z - z) > gap) && !FIRES.some(([u, v]) => Math.hypot(u - x, v - z) < 20) && Math.hypot(ALTAR.x - x, ALTAR.z - z) > 22 && Math.hypot(PEAK.x - x, PEAK.z - z) > 40;
  if (y < 48 || F.slopeAt(x, z, 4) > 0.55) continue;
  if (ARCHES.length < 12 && far(ARCHES, 55)) {
    const w = 7 + R2() * 3, u = Math.cos(a), v = -Math.sin(a); block(x, y + w * 0.62, z, 2 + R2(), w * 1.05, w, a + Math.PI / 2 - 1.5708, 0, 0.03, 0.7); // a fin, with a hole through its thin side
    tunnel([x - u * 7, y + w * 0.42, z - v * 7], [x + u * 7, y + w * 0.42, z + v * 7], w * 0.52, w * 0.52); ARCHES.push({ x, y, z }); continue;
  }
  if (TUNNELS.length < 9 && far(TUNNELS, 60)) {
    const up = F.heightAt(x + 4, z) - F.heightAt(x - 4, z), un = F.heightAt(x, z + 4) - F.heightAt(x, z - 4), l = Math.hypot(up, un) || 1, dx = up / l, dz = un / l; let k = 0; while (k < 26 && F.heightAt(x + dx * k, z + dz * k) - y < 11) k++;
    if (k > 20) continue; const top = F.heightAt(x + dx * (k + 9), z + dz * (k + 9)); if (top - y < 13 || top - y > 24) continue;
    const at = (q, h) => [x + dx * q, h, z + dz * q]; tunnel(at(-1, y + 1.8), at(k + 4, y + 2.4), 2.2, 2.6); tunnel(at(k + 4, y + 2.6), at(k + 8, top - 4), 2.6, 1.7); tunnel(at(k + 8, top - 4), at(k + 9, top + 2.5), 1.7, 2.1); TUNNELS.push({ x, y, z, top });
  }
}

// ---------- things people built: boxes that are both the picture and the wall you bump into ----------
export const BOXES = []; const B = new Quarry();
const put = (mat, x, y, z, hx, hy, hz, yaw = 0, pitch = 0, roll = 0) => { BOXES.push({ mat, x, y, z, hx, hy, hz, yaw, pitch, roll }); B.block(x, y, z, hx, hy, hz, yaw, pitch, roll, 0.02); };
function hut({ x, z }, yaw) { // a small wooden house you can walk into
  const y = F.heightAt(x, z), c = Math.cos(yaw), s = Math.sin(yaw), at = (mat, a, h, b, hx, hy, hz, p = 0, q = 0) => put(mat, x + a * c + b * s, y + h, z - a * s + b * c, hx, hy, hz, yaw, p, q);
  at('stone', 0, -0.3, 0, 3.3, 0.45, 2.7); for (const k of [-1, 1]) { at('wood', k * 3, 1.5, 0, 0.12, 1.45, 2.4); at('roof', 0, 3.6, k * 1.35, 3.5, 0.09, 1.75, k * 0.62); at('wood', k * 1.95, 1.5, -2.4, 1.1, 1.45, 0.12); } at('wood', 0, 1.5, 2.4, 3, 1.45, 0.12); at('wood', 0, 2.65, -2.4, 0.9, 0.3, 0.12); at('stone', 1.9, 3.6, 1, 0.4, 1.7, 0.4); at('wood', -1.8, 0.55, 1.2, 0.8, 0.08, 0.5);
}
hut(HUT, 0.5); hut(HUT2, 2.6);
{ // the watchtower: climb the ladder side, look over the whole valley
  const { x, z } = TOWER, y = F.heightAt(x, z); for (const a of [-1, 1]) for (const b of [-1, 1]) put('wood', x + a * 1.9, y + 6.4, z + b * 1.9, 0.16, 6.7, 0.16, 0, b * -0.03, a * 0.03);
  for (const h of [2.6, 5.2, 7.8, 10.4]) for (const k of [-1, 1]) { put('wood', x, y + h, z + k * 1.95, 2, 0.1, 0.07, 0, 0, k * 0.0 + 0.02); put('wood', x + k * 1.95, y + h, z, 0.07, 0.1, 2); }
  put('wood', x, y + 12.7, z, 2.7, 0.12, 2.7); for (const k of [-1, 1]) { put('wood', x, y + 13.7, z + k * 2.6, 2.7, 0.07, 0.06); put('wood', x + k * 2.6, y + 13.7, z, 0.06, 0.07, 2.7); for (const b of [-1, 1]) put('wood', x + k * 2.5, y + 14.4, z + b * 2.5, 0.09, 1.7, 0.09); put('roof', x + k * 1.45, y + 16.6, z, 1.75, 0.08, 3.1, 0, 0, k * -0.5); }
  for (let i = 0; i < 25; i++) put('wood', x + 0.9, y + 0.4 + i * 0.5, z - 2.2, 0.45, 0.045, 0.05); for (const k of [0.45, 1.35]) put('wood', x + k, y + 6.4, z - 2.2, 0.05, 6.4, 0.06);
}
{ // the church under the ice: only its roof and spire still look out
  const { x, z } = CHURCH, y = LAKE.y; put('church', x, y - 0.6, z, 4.2, 1.6, 7.5, 0.4, 0.05, 0.12); for (const k of [-1, 1]) put('roof', x + k * 2 * Math.cos(0.4), y + 2, z - k * 2 * Math.sin(0.4), 2.9, 0.12, 7.9, 0.4, 0.05, k * -0.75 + 0.1); const u = x - Math.sin(0.4) * 9, v = z - Math.cos(0.4) * 9; put('church', u, y + 3, v, 1.9, 5, 1.9, 0.4, 0.05, 0.12); put('roof', u - 0.9, y + 9.6, v - 0.2, 1.4, 2.2, 1.4, 0.4 + 0.785, 0.05, 0.12); put('roof', u - 1.3, y + 12.6, v - 0.3, 0.6, 1.8, 0.6, 0.4 + 0.785, 0.05, 0.12);
}
{ // a small post plane that never arrived
  const { x, z } = PLANE, y = F.heightAt(x, z); put('metal', x, y + 0.9, z, 0.85, 0.9, 4.6, 0.7, 0.14, 0.1); put('metal', x + 0.4, y + 1.7, z - 0.6, 6.4, 0.12, 1.1, 0.7, 0.05, 0.24); put('red', x - Math.sin(0.7) * 4.4, y + 2.3, z - Math.cos(0.7) * 4.4, 0.09, 1.2, 0.7, 0.7, 0.14, 0.1); put('metal', x - Math.sin(0.7) * 4.3, y + 1.7, z - Math.cos(0.7) * 4.3, 2.2, 0.07, 0.6, 0.7, 0.1, 0.1); put('red', x + Math.sin(0.7) * 4.8, y + 0.7, z + Math.cos(0.7) * 4.8, 0.7, 0.7, 0.4, 0.7, 0.14, 0.1); put('wood', x + Math.sin(0.7) * 5.3, y + 0.9, z + Math.cos(0.7) * 5.3, 0.1, 1.5, 0.05, 0.7, 0.14, 0.9);
}
{ // the second bell, on the very top
  const { x, z } = PEAK, y = F.heightAt(x, z); for (const k of [-1, 1]) { put('stone', x + k * 2.6, y + 2.6, z, 0.6, 3, 0.8, 0, 0, k * -0.05); put('stone', x + k * 2.6, y + 0.1, z, 1.1, 0.5, 1.3); } put('stone', x, y + 5.9, z, 3.6, 0.45, 0.8);
}
{ // the altar of thunder
  const { x, z } = ALTAR, y = F.heightAt(x, z); put('dark', x, y + 0.1, z, 3, 0.35, 3, 0.785); put('dark', x, y + 0.45, z, 2.1, 0.3, 2.1); put('dark', x, y + 1.1, z, 0.75, 0.6, 0.55); for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.5; put('dark', x + Math.cos(a) * 5.4, y + 1.7, z + Math.sin(a) * 5.4, 0.5, 2.1 + (i % 3) * 0.5, 0.32, -a + 1.57, 0.06, (i % 2 ? 1 : -1) * 0.07); }
}
for (const q of RUNES) { const y = q.y = F.heightAt(q.x, q.z); put('dark', q.x, y + 1.3, q.z, 0.7, 1.7, 0.36, q.x, 0.08, 0.06); }

// ---------- all of it as one function ----------
export const last = { soil: 0, cave: false, ice: 0 };
function bare(x, y, z) {
  const st = F.steep(x, z), e = Q.at(x, y, z); let rise = F.dist(x, y, z), rock = 9; const inBox = Math.abs(x) < 64 && z > -20 && z < 46 && y < 48; let top = -9;
  if (inBox) { // the first cliff: behind its face and under its crown
    const face = (noise3(x / 13, y / 20, 3) - 0.5) * 5 - z + y * 0.1 + 1.6; top = y - crown(x, z);
    rock = Math.max(-join(-face * 0.93, -top * 0.9, 1.6), Math.abs(x) - 58 - (noise3(3, y / 9, z / 9) - 0.5) * 3, z - 40);
  }
  if (e) for (const s of e[0]) { const d = s.d(x, y, z); if (d < rock + 0.35) rock = join(rock, d, 0.35); }
  rock += weather(rock, x, y, z); if (st > 0.02) rise += weather(rise, x, y, z) * st;
  last.soil = smooth(-0.75, 0.05, rock - rise) * (1 - st) + (inBox && z > 3 && top > -1.4 ? smooth(-1.2, -0.3, top) : 0);
  let d = join(rock, rise, 0.9); last.cave = false;
  if (e) for (const s of e[1]) { const h = s.d(x, y, z); if (h < 0.9) last.cave = true; const o = -h + (Math.abs(d) < 9 ? (noise3(x / 2.2, y / 2.2, z / 2.2) - 0.5) * 0.7 : 0); d = -join(-d, -o, 0.5); }
  return d > 4 ? 4 : d < -4 ? -4 : d;
}
function dist(x, y, z) { let d = bare(x, y, z); const e = B.at(x, y, z); if (e) for (const s of e[0]) d = Math.min(d, s.d(x, y, z)); return d; }

// ---------- trees, mushrooms and lost bells ----------
const woods = new Map();
// Trees of one 32 m square. Everybody who asks gets the same ones.
export function treesIn(i, k) {
  const id = i * 4096 + k; let list = woods.get(id); if (list) return list; woods.set(id, list = []); const q = randoms((i + 700) * 9176 + k * 131 + 5);
  for (let n = 0; n < 15; n++) {
    const x = (i + q()) * 32, z = (k + q()) * 32, a = q(), b = q(), y0 = F.heightAt(x, z); if (y0 < -20 || y0 > 262 || F.steep(x, z) > 0.25) continue;
    const pines = smooth(55, 85, y0) * (1 - smooth(165, 200, y0)), near = Math.hypot(x, z + 25); if (a > (y0 < 60 ? 0.2 + 0.55 * smooth(0.45, 0.65, noise3(x / 40, 30, z / 40)) : 0.12 + pines * 0.75)) continue;
    if (near < 24 || (Math.abs(x) < 48 && z > -16 && z < 12) || Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 6 || FIRES.some(([u, v]) => Math.hypot(u - x, v - z) < 12.5) || RUNES.some((o) => Math.hypot(o.x - x, o.z - z) < 6) || Math.hypot(ALTAR.x - x, ALTAR.z - z) < 9 || SIGHTS.some((o) => Math.hypot(o.x - x, o.z - z) < 10) || list.some((o) => Math.hypot(o.x - x, o.z - z) < 3.6)) continue;
    const y = LAND2.floorAt(x, y0 + 7, z, 0, 9); if (y === null) continue; LAND2.slope(x, y, z, 0.4, up); if (up.y < 0.72) continue;
    const s = (1.15 + b * 0.95) * (1 + pines * 1.15); list.push({ x, y, z, s, a: q() * 6.28, kind: b < 0.1 || y0 > 200 ? 2 : q() < 0.5 ? 0 : 1, r: 0.17 * s });
  }
  return list;
}
const up = { x: 0, y: 1, z: 0 };
export const treesNear = (x, z, r0, out = []) => { for (let i = Math.floor((x - r0) / 32); i <= Math.floor((x + r0) / 32); i++) for (let k = Math.floor((z - r0) / 32); k <= Math.floor((z + r0) / 32); k++) out.push(...treesIn(i, k)); return out; };
function pushOut(s, r0) { const i = Math.floor(s.x / 32), k = Math.floor(s.z / 32); for (let a = i - 1; a <= i + 1; a++) for (let b = k - 1; b <= k + 1; b++) { if (s.x < a * 32 - 2 || s.x > a * 32 + 34 || s.z < b * 32 - 2 || s.z > b * 32 + 34) continue; for (const t of treesIn(a, b)) { const dx = s.x - t.x, dz = s.z - t.z, d = Math.hypot(dx, dz), m = t.r + r0; if (d < m && d > 0.001 && s.y < t.y + t.s * 4 && s.y > t.y - 2) { s.x = t.x + (dx * m) / d; s.z = t.z + (dz * m) / d; } } } }
const range = (x, z) => { let lo = 1e9, hi = -1e9; for (let i = 0; i <= 16; i += 2) for (let j = 0; j <= 16; j += 2) { const h = F.heightAt(Math.max(X0, Math.min(X0 + (NX - 1.01) * CELL, x + i)), Math.max(Z0, Math.min(Z0 + (NZ - 1.01) * CELL, z + j))); lo = Math.min(lo, h); hi = Math.max(hi, h); }
  if (x + 16 > -66 && x < 66 && z + 16 > -20 && z < 46) { lo = Math.min(lo, -2); hi = Math.max(hi, 36); } for (const a of ARCHES) if (Math.abs(a.x - x - 8) < 20 && Math.abs(a.z - z - 8) < 20) hi = Math.max(hi, a.y + 18); return [lo - 2.5, hi + (hi > 315 ? 14 : 3)]; };
export const LAND2 = toLand(dist, { id: 2, camps: [], face: 0, abyss: -40, edge: EDGE, last, range, field: F, pushOut, ice: (x, z) => Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r - 6 });
LAND2.bare = toLand(bare, { last, range });
FIRES.forEach(([x, z, name], i) => { const y0 = i === 1 ? 40 : F.heightAt(x, z) + 4; LAND2.camps.push({ x, z, y: LAND2.floorAt(x, y0, z, 0, 40), name }); });
export const CAMPS = LAND2.camps, { slope, cast, floorAt } = LAND2; export { dist };

// Mushrooms stand below cliffs and throw you up them. Lost bells are everywhere worth going.
export const MUSHROOMS = [], BELLS = [];
{
  const q = randoms(77), ok = (x, z, l, gap) => l.every((o) => Math.hypot(o.x - x, o.z - z) > gap) && !FIRES.some(([u, v]) => Math.hypot(u - x, v - z) < 7);
  for (const [x, z] of [[-9, -36], [34, -6]]) MUSHROOMS.push({ x, z, s: 1 });
  for (let i = 0; i < 9000 && MUSHROOMS.length < 46; i++) { const x = (q() - 0.5) * 620, z = -110 + q() * 620, y = F.heightAt(x, z); if (y < 4 || y > 235 || F.slopeAt(x, z, 2) > 0.45 || !ok(x, z, MUSHROOMS, 24)) continue; let best = 0; for (let a = 0; a < 6.2; a += 0.5) best = Math.max(best, F.heightAt(x + Math.cos(a) * 6, z + Math.sin(a) * 6) - y); if (best > 7) MUSHROOMS.push({ x, z, s: 0.8 + q() * 0.6 }); }
  for (const m of MUSHROOMS) m.y = floorAt(m.x, F.heightAt(m.x, m.z) + 5, m.z, 0, 9) ?? F.heightAt(m.x, m.z);
  for (const [x, y, z] of [[8, 5.6, 0], [-28, 14.5, 0], [22, 20.5, -4], [-3, 1.5, 15], [-12.5, 22.5, -3], [-1, 40, 24]]) BELLS.push({ x, z, y: (floorAt(x, y + 1.5, z, 0, 14) ?? y) + 1 });
  for (const s of [...SIGHTS, ...ARCHES, ...TUNNELS.map((t) => ({ ...t, y: null }))]) { const y = floorAt(s.x, F.heightAt(s.x, s.z) + 26, s.z, 0, 40); if (y !== null) BELLS.push({ x: s.x, z: s.z, y: y + 1 }); }
  for (let i = 0; i < 4000 && BELLS.length < 60; i++) { const x = (q() - 0.5) * 760, z = -130 + q() * 780; if (!ok(x, z, BELLS, 55) || F.slopeAt(x, z, 2) > 0.8) continue; const y = floorAt(x, F.heightAt(x, z) + 9, z, 0, 12); if (y !== null) BELLS.push({ x, z, y: y + 1 }); }
  // Nothing may hide inside the rock.
  for (const b of BELLS) for (let i = 0; i < 60 && dist(b.x, b.y + 0.3, b.z) < 0.5; i++) b.y += 0.25;
  for (let i = MUSHROOMS.length - 1; i >= 0; i--) { const m = MUSHROOMS[i]; if (dist(m.x, m.y + 0.6, m.z) < 0.3) MUSHROOMS.splice(i, 1); }
}
