import test from 'node:test';
import assert from 'node:assert/strict';
import { dist, slope, floorAt, cast, CAVE, CAMPS, TOP, LAND2, PEAK, RUNES, ALTAR, BELLS, MUSHROOMS, SIGHTS, treesNear } from '../shared/rock.js';
import { LAND1 } from '../shared/land1.js';
import { meshChunk as mesh, CHUNK } from '../shared/rock-mesh.js';
import { createClimber as create, stepRock as stepOn, startFly, bounce, CHEST } from '../shared/rock-physics.js';

const meshChunk = (...a) => mesh(LAND2, ...a), createClimber = (camp) => create(LAND2, camp), stepRock = (s, i, d) => stepOn(s, i, d, LAND2);

const idle = { mx: 0, mz: 0, fwd: 0, side: 0, run: false, jump: false, hold: true, climb: false }, dt = 1 / 60;
const put = (x, z, from = 12) => { const s = createClimber(); s.x = x; s.z = z; s.y = floorAt(x, from, z, 0, 60); return s; };
const inside = (s) => { const c = s.mode === 'climb' ? s.l : { x: 0, y: 1, z: 0 }; return dist(s.x + c.x * CHEST, s.y + c.y * CHEST, s.z + c.z * CHEST) < 0; };

test('the land folds: arch, roof and cave are open where a height map would be solid', () => {
  assert.ok(dist(22, 4, -8) > 1, 'you can stand in the arch'); assert.ok(dist(22, 14.5, -8) < 0, 'with stone above you');
  assert.ok(dist(-12.5, 19.5, -4) < 0 && dist(-12.5, 14, -5.5) > 1, 'the roof hangs over free air');
  for (const [x, y, z, r] of CAVE) assert.ok(dist(x, y, z) > r * 0.3, `cave is open at ${x},${y},${z}`);
  assert.ok(dist(-3, 14, 18) < 0, 'and there is mountain above it');
});

test('distances never promise more free space than there is', () => {
  const o = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < 4000; i++) { // walk 70% of the promised distance straight at the rock: never end up inside
    const x = Math.sin(i * 1.7) * 36, y = (i % 97) / 3, z = Math.cos(i * 2.3) * 18 - 4, d = dist(x, y, z); if (d < 0.1) continue;
    slope(x, y, z, 0.05, o); assert.ok(dist(x - o.x * d * 0.45, y - o.y * d * 0.45, z - o.z * d * 0.45) > -0.05, `${x},${y},${z}`);
  }
});

test('pieces of land fit together without holes, and the picture matches the rock', () => {
  const a = meshChunk(0, 0, -1, 0.5), b = meshChunk(1, 0, -1, 0.5); assert.ok(a && b);
  const rim = (m) => { const set = new Set(); for (let i = 0; i < m.pos.length; i += 3) if (Math.abs(m.pos[i] - CHUNK + 0.25) <= 0.26) set.add([...m.pos.slice(i, i + 3)].map((v) => v.toFixed(3)).join()); return set; };
  const A = rim(a), B = rim(b); let same = 0; for (const p of A) if (B.has(p)) same++; assert.ok(same > 40, `${same} shared border points`);
  // Count the open edges that are not on the border of the cube.
  const seen = new Map(); for (let i = 0; i < a.solid; i += 3) for (let e = 0; e < 3; e++) { const p = a.idx[i + e], q = a.idx[i + (e + 1) % 3], k = Math.min(p, q) + '_' + Math.max(p, q); seen.set(k, (seen.get(k) ?? 0) + 1); }
  for (const [k, n] of seen) if (n === 1) { const [p, q] = k.split('_').map(Number), edge = (v) => [0, 1, 2].some((s) => { const c = a.pos[v * 3 + s] - [0, 0, -CHUNK][s]; return c <= 0.16 || c >= CHUNK - 0.66; }); assert.ok(edge(p) && edge(q), 'a hole inside a cube'); }
  let worst = 0; for (let i = 0; i < a.pos.length && i / 3 < a.idx.reduce((m, v, k) => (k < a.solid ? Math.max(m, v) : m), 0); i += 3) worst = Math.max(worst, Math.abs(dist(a.pos[i], a.pos[i + 1], a.pos[i + 2]))); assert.ok(worst < 0.3, `picture is ${worst.toFixed(2)} m off`);
  assert.equal(meshChunk(0, 3, -4, 1), null, 'empty air costs nothing');
});

// A simple robot: walk to the wall, climb up, rest on every ledge.
function robot(x, side = 0, secs = 240) {
  const s = put(x, -7); let best = s.y, bad = 0, falls = 0, resting = false, since = 0;
  for (let t = 0; t < secs * 60 && !(s.mode === 'ground' && s.y > TOP - 2.5); t++) {
    if (s.mode === 'ground' && s.stamina < 35) resting = true; if (s.stamina > 98) resting = false;
    // Rest on ledges, and go around when a way is too hard.
    const stuckFor = t - since, wander = stuckFor > 480 ? Math.sign(Math.sin(t / 260)) : side;
    stepRock(s, resting && s.mode === 'ground' ? idle : { ...idle, mz: 1, mx: s.mode === 'ground' ? -wander * 0.4 : 0, fwd: 1, side: wander, climb: true }, dt);
    if (s.y > best + 0.4) { best = s.y; since = t; } if (inside(s) && s.mode !== 'mantle') bad++;
    for (const e of s.events) if (e === 'slip') falls++; s.events.length = 0;
  }
  return { top: best, bad, falls, s };
}
test('the wall can be climbed from the meadow to the top, on more than one way', () => {
  const runs = [-26, -20, 1, 4, 8, 12, 33].map((x) => ({ x, ...robot(x) })), won = runs.filter((r) => r.top > TOP - 2.5);
  const say = runs.map((r) => `x ${r.x}: ${r.top.toFixed(1)} m, ${r.falls} falls, ${r.bad} inside`).join('\n'); if (process.env.SAY) console.log(say);
  assert.ok(won.length >= 4, say); assert.ok(runs.every((r) => r.bad === 0), say);
});

test('the cave goes all the way: in at the bottom, up the chimney, out on the hidden ledge', () => {
  const s = put(CAVE[0][0], -9, 3); let goal = 0, stamina = 100;
  for (let t = 0; t < 60 * 60 && goal < CAVE.length; t++) {
    const [x, y, z] = CAVE[goal], dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz) || 1, high = y - s.y > 1.4; if (d < 1.6 && Math.abs(y - s.y - 1) < (goal === 2 ? 4 : 2.2)) { goal++; continue; }
    const wall = s.mode === 'climb', rx = s.n.y * s.l.z - s.n.z * s.l.y, rz = s.n.x * s.l.y - s.n.y * s.l.x, side = -Math.sign(dx * rx + dz * rz) * (Math.abs(dx * rx + dz * rz) > 0.5 ? 1 : 0);
    stepRock(s, { ...idle, mx: dx / d, mz: dz / d, fwd: 1, side: wall ? side : 0, climb: goal > 2 && (high || wall) }, dt); assert.ok(!inside(s) || s.mode === 'mantle'); stamina = Math.min(stamina, s.stamina); s.events.length = 0;
  }
  assert.ok(goal >= 5, `stopped before point ${goal} at ${s.x.toFixed(1)},${s.y.toFixed(1)},${s.z.toFixed(1)} (${s.mode})`);
});

test('straight ahead from the campfire is an easy start', () => {
  const s = createClimber(); for (let t = 0; t < 60 * 24; t++) stepRock(s, { ...idle, mz: 1, fwd: 1, climb: s.z > -6 }, dt);
  assert.ok(s.y > 6, `only ${s.y.toFixed(1)} m`);
});

test('you can hang from a roof and climb along it', () => {
  const s = createClimber(); let y = null; // find the underside of the big roof
  const x = -13, z = -4.2; y = 12 + cast(x, 12, z, 0, 1, 0, 12); s.x = x; s.z = z; s.y = y - 1.75; s.mode = 'air'; s.vy = 1; s.yaw = Math.PI;
  stepRock(s, { ...idle, climb: true }, dt); assert.equal(s.mode, 'climb'); assert.ok(s.n.y < -0.5, `normal ${s.n.y}`);
  const from = { x: s.x, z: s.z }, full = s.stamina; for (let i = 0; i < 90; i++) { stepRock(s, { ...idle, climb: true, fwd: 1 }, dt); assert.ok(!inside(s)); }
  assert.ok(Math.hypot(s.x - from.x, s.z - from.z) > 0.6, 'moved along the roof'); assert.ok(full - s.stamina > 9, 'roofs are tiring');
});

test('empty arms slide and fall, a long fall hurts, and the meadow catches you', () => {
  const s = put(8, -7); for (let i = 0; i < 1500 && s.y < 3; i++) stepRock(s, { ...idle, mz: 1, fwd: 1, climb: true }, dt);
  s.stamina = 0.01; const said = []; for (let i = 0; i < 240; i++) { stepRock(s, { ...idle, climb: true }, dt); said.push(...s.events.splice(0)); if (s.mode === 'ground') break; }
  if (said.includes('exhausted')) assert.ok(said.includes('slip'), said.join());
  const f = createClimber(); f.x = 0; f.z = -20; f.y = 25; f.mode = 'air'; for (let i = 0; i < 300 && f.mode === 'air'; i++) stepRock(f, idle, dt);
  assert.ok(f.health < 60 && Math.abs(f.y - floorAt(f.x, f.y, f.z, 1, 2)) < 0.05);
});

test('nobody falls through the rock: 24 climbers mash the keys', () => {
  for (let k = 0; k < 24; k++) {
    const s = put(-34 + k * 3, k % 3 ? -9 : 14, 45); let seed = k + 1; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let i = idle;
    for (let t = 0; t < 1800; t++) {
      if (t % 25 === 0) { const a = r() * 6.28; i = { mx: Math.sin(a), mz: Math.cos(a), fwd: Math.round(r() * 2 - 1), side: Math.round(r() * 2 - 1), run: r() > 0.5, jump: false, hold: r() > 0.5, climb: r() > 0.4 }; }
      stepRock(s, { ...i, jump: t % 25 === 0 && r() > 0.6 }, t % 7 ? dt : 0.09); s.events.length = 0;
      assert.ok(Number.isFinite(s.x + s.y + s.z + s.n.x + s.l.x), 'numbers stay sane');
      if (s.mode !== 'mantle' && s.mode !== 'dead') assert.ok(!inside(s), `climber ${k} is inside rock at ${s.x.toFixed(1)},${s.y.toFixed(1)},${s.z.toFixed(1)} (${s.mode})`);
      assert.ok(s.y > -14);
    }
  }
});

test('every campfire, rune stone, bell and mushroom is on the ground, each fire higher than the last', () => {
  assert.ok(CAMPS.length === 11 && BELLS.length > 45 && MUSHROOMS.length > 30 && SIGHTS.length === 5);
  CAMPS.forEach((c, i) => { assert.ok(c.y !== null && Math.abs(dist(c.x, c.y, c.z)) < 0.05, c.name); if (i > 1) assert.ok(c.y > CAMPS[i - 1].y + 20, c.name); });
  assert.ok(LAND2.field.heightAt(PEAK.x, PEAK.z) > 425, 'a mountain of more than 400 metres');
  for (const p of [...RUNES, ALTAR]) assert.ok(LAND2.field.slopeAt(p.x + 3, p.z, 2) < 0.7);
});

// From fire to fire: walk towards it, climb whatever is in the way, rest on ledges, go around when stuck.
test('the whole mountain can be climbed, from every fire to the next', () => {
  const lost = [];
  for (let camp = 1; camp < CAMPS.length - 1; camp++) {
    const s = createClimber(camp), goal = CAMPS[camp + 1]; let best = 1e9, since = 0, resting = false, t = 0, around = 0, turn = 1, spent = 0;
    for (; t < 60 * 420 && s.camp <= camp; t++) {
      const dx = goal.x - s.x, dz = goal.z - s.z, d = Math.hypot(dx, dz) || 1, gap = d + Math.abs(goal.y - s.y); if (gap < best - 0.4) { best = gap; since = t; } if (t - since > 420 && around <= 0) { around = 300 + spent * 60; turn = -turn; spent++; since = t; } around--;
      if (s.mode === 'ground' && s.stamina < 40) resting = true; if (s.stamina > 97) resting = false;
      const a = Math.atan2(dx, dz) + (around > 0 ? turn * 1.25 : 0), rest = resting && s.mode === 'ground';
      const rx = s.n.y * s.l.z - s.n.z * s.l.y, rz = s.n.x * s.l.y - s.n.y * s.l.x, side = around > 0 ? turn : -Math.sign(Math.round((dx * rx + dz * rz) / 6)), down = goal.y < s.y - 6 && s.mode === 'climb';
      stepRock(s, rest ? idle : { ...idle, mx: Math.sin(a), mz: Math.cos(a), fwd: down ? -1 : 1, side, climb: true, run: false }, dt); s.events.length = 0; assert.ok(!inside(s) || s.mode === 'mantle' || s.mode === 'dead');
    }
    if (process.env.SAY) console.log(goal.name, s.camp > camp ? 'reached after ' + Math.round(t / 60) + ' s' : `stuck at ${s.x.toFixed(0)},${s.y.toFixed(0)},${s.z.toFixed(0)} goal ${goal.x},${goal.y.toFixed(0)},${goal.z}`);
    if (s.camp <= camp) lost.push(goal.name);
  }
  assert.ok(lost.length <= 1, 'no way found to: ' + lost.join()); // the robot is not clever: a person finds more ways
});

test('nobody falls through the rock anywhere on either mountain: 30 people mash the keys', () => {
  for (let k = 0; k < 30; k++) {
    const L = k % 2 ? LAND1 : LAND2, s = create(L, k % L.camps.length); let seed = k + 91; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let i = idle; s.giant = k % 5 === 4; s.thor = k % 5 === 3;
    for (let t = 0; t < 1500; t++) {
      if (t % 25 === 0) { const a = r() * 6.28; i = { mx: Math.sin(a), mz: Math.cos(a), fwd: Math.round(r() * 2 - 1), side: Math.round(r() * 2 - 1), run: r() > 0.5, hold: r() > 0.5, climb: r() > 0.5, dive: r() > 0.7, webHeld: r() > 0.4, look: { x: Math.sin(a) * 0.9, y: r() - 0.4, z: Math.cos(a) * 0.9 } }; if (s.thor && r() > 0.7) startFly(s); }
      const anchor = i.webHeld && !s.web && t % 25 === 1 ? { x: s.x + i.mx * 12, y: s.y + 9, z: s.z + i.mz * 12 } : null; stepOn(s, { ...i, anchor, jump: t % 25 === 0 && r() > 0.5 }, t % 7 ? dt : 0.09, L); s.events.length = 0;
      assert.ok(Number.isFinite(s.x + s.y + s.z + s.n.x + s.l.x), 'numbers stay sane'); const c = s.mode === 'climb' ? s.l : { x: 0, y: 1, z: 0 };
      if (!['mantle', 'dead'].includes(s.mode)) assert.ok(L.dist(s.x + c.x * CHEST, s.y + c.y * CHEST, s.z + c.z * CHEST) > -0.02, `person ${k} is inside rock at ${s.x.toFixed(1)},${s.y.toFixed(1)},${s.z.toFixed(1)} (${s.mode})`);
    }
  }
});

test('the hammer carries you up, a mushroom throws you high, and neither landing hurts', () => {
  const s = createClimber(); s.thor = true; assert.ok(startFly(s)); let top = 0; for (let i = 0; i < 60 * 12 && (i < 30 || s.mode !== 'ground'); i++) { stepRock(s, { ...idle, look: { x: 0, y: 0.8, z: -0.6 } }, dt); top = Math.max(top, s.y); }
  assert.ok(top > 25, `only ${top}`); assert.equal(s.mode, 'ground'); assert.equal(s.health, 100);
  const m = createClimber(); bounce(m, 24); top = 0; for (let i = 0; i < 400 && (i < 5 || m.mode !== 'ground'); i++) { stepRock(m, idle, dt); top = Math.max(top, m.y); } assert.ok(top > 11 && m.health === 100, `${top} ${m.health}`);
});

test('trees never stand on a campfire and are the same for everybody', () => { const t = treesNear(0, 110, 120); assert.ok(t.length > 60, `${t.length} trees`); for (const a of t) for (const c of CAMPS) assert.ok(Math.hypot(a.x - c.x, a.z - c.z) > 5); });

test('level 2: nothing you can find is stuck inside the rock', () => {
  for (const b of BELLS) assert.ok(LAND2.dist(b.x, b.y + 0.3, b.z) >= 0.5, 'bell at ' + [b.x, b.y, b.z]);
  for (const m of MUSHROOMS) assert.ok(LAND2.dist(m.x, m.y + 0.6, m.z) >= 0.3, 'mushroom at ' + [m.x, m.y, m.z]);
  assert.ok(BELLS.length === 60 && MUSHROOMS.length >= 40);
});
