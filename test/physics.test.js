import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlayer, step } from '../shared/physics.js';
import { LAND1 } from '../shared/land1.js';
import { CAMPFIRES, BELL, seats, heightAt, gradAt, zOf, pOf, pathX, windAt, ceilingAt } from '../shared/world.js';

const DT = 1 / 60;
const none = { mx: 0, mz: 0, fwd: 0, side: 0, run: false, jump: false, climb: false };

test('campfires and bell stand on walkable ground, each higher than the last', () => {
  CAMPFIRES.forEach((c, i) => {
    assert.ok(gradAt(c.x, c.z, 1).s < 0.6, `camp ${i} slope`);
    if (i) assert.ok(c.y > CAMPFIRES[i - 1].y + 3, `camp ${i} height`);
  });
  assert.ok(gradAt(BELL.x, BELL.z, 1).s < 0.5);
});

// A simple climber: follows the path, climbs when blocked, rests when tired, braces in the wind.
function climbFrom(camp, off) {
  const s = createPlayer(camp), goal = camp + 1; let rest = false, best = -99, since = 0, side = 1, around = 0;
  for (let t = 0; t < 170; t += DT) {
    s.events.length = 0;
    const target = CAMPFIRES[goal], p = pOf(s.z), arrived = s.z < target.z + 4;
    if (s.mode === 'ground' && s.stamina < 60) rest = true; if (s.stamina > 97) rest = false;
    const w = windAt(s.z, t * 1000), brace = s.mode === 'ground' && (w.warn || w.push);
    const narrow = p > 124 && p < 215 ? 0.12 : 1, dx = (arrived ? target.x : pathX(p + 2.5) + off * narrow) - s.x, dz = arrived ? target.z - s.z : -2.5, d = Math.hypot(dx, dz) || 1;
    const stop = rest || brace;
    // Blocked by a wall or a house: walk around it, like a person would.
    if (p > best + 0.3) { best = p; since = 0; } else if (!stop && s.mode === 'ground' && !arrived) since += DT;
    if (since > 1.5) { since = -2.5; around = 2.5; side = -side; } around -= DT;
    step(s, { ...none, mx: stop ? 0 : around > 0 ? side : dx / d, mz: stop ? 0 : dz / d, fwd: stop ? 0 : 1, climb: true, wind: w.push }, DT);
    if (s.events.includes('died')) return `died at ${p.toFixed(0)}`;
    if (s.camp >= goal) return 'ok';
  }
  return `stuck at ${pOf(s.z).toFixed(1)} x${s.x.toFixed(1)} ${s.mode}`;
}
for (let camp = 0; camp < CAMPFIRES.length - 1; camp++) test(`there are routes from camp ${camp} to camp ${camp + 1}`, () => {
  const lanes = [-16, -10, -5, 0, 5, 10, 16].map((x) => `${x}: ${climbFrom(camp, x)}`);
  console.log(`camp ${camp}`, lanes.join(' | '));
  assert.ok(lanes.filter((l) => l.endsWith('ok')).length >= 3);
});
test('the wind throws careless climbers off the ridge, but not if they brace', () => {
  const go = (climb) => { const s = createPlayer(3); s.z = zOf(190); s.x = pathX(190); s.y = heightAt(s.x, s.z); for (let t = 0; t < 27; t += DT) step(s, { ...none, climb, wind: windAt(s.z, t * 1000).push }, DT); return s; };
  assert.ok(go(false).events.includes('died')); assert.ok(!go(true).events.includes('died'));
});
test('nobody can climb out through the cave roof', () => {
  const s = createPlayer(2); s.z = zOf(145); s.x = pathX(145); s.y = heightAt(s.x, s.z);
  for (let t = 0; t < 12; t += DT) { step(s, { ...none, mx: 1, fwd: 1, climb: true }, DT); assert.ok(s.y < ceilingAt(s.x, s.z) + 1 && LAND1.dist(s.x + s.n.x * 0.1, s.y + s.l.y * 0.95, s.z + s.n.z * 0.1) > -0.6, 'below the roof'); s.stamina = 100; }
});

test('letting go of a cliff makes you fall, and a big fall hurts', () => {
  const s = createPlayer(0); s.x = 0; s.z = zOf(118); s.mode = 'air'; s.y = heightAt(s.x, s.z) + 9;
  for (let i = 0; i < 120 && !s.events.includes('hurt'); i++) step(s, none, DT);
  assert.ok(s.events.includes('hurt')); assert.ok(s.health < 100);
});

test('jumps are forgiving: just after an edge, and just before landing', () => {
  const s = createPlayer(0); s.mode = 'air'; s.ground = 0.1; s.y += 3; step(s, { ...none, jump: true }, DT); assert.ok(s.events.includes('jump') && s.vy > 5);
  const q = createPlayer(0); q.mode = 'air'; q.vy = -4; q.y += 0.3; step(q, { ...none, jump: true }, DT); for (let i = 0; i < 9; i++) step(q, none, DT); assert.ok(q.events.includes('jump'));
});
test('climbing over an edge is a smooth pull, never a jump in position', () => {
  const s = createPlayer(0); s.x = 0; s.z = zOf(36); s.y = heightAt(0, s.z); let last = s.y, most = 0, pulled = false;
  for (let t = 0; t < 14; t += DT) { step(s, { ...none, mz: -1, fwd: 1, climb: true }, DT); if (s.mode === 'mantle') pulled = true; if (s.mode !== 'climb' || pulled) most = Math.max(most, pulled ? Math.abs(s.y - last) : 0); last = s.y; if (pulled && s.mode === 'ground') break; }
  assert.ok(pulled); assert.ok(most < 0.25, `biggest step ${most}`);
});
test('falling into the abyss brings you back to your campfire', () => {
  const s = createPlayer(1); s.x = 54; s.y = 0;
  s.mode = 'air';
  for (let i = 0; i < 900; i++) step(s, none, DT);
  assert.ok(s.events.includes('died') && s.events.includes('respawn'));
  assert.ok(Math.hypot(s.x - CAMPFIRES[1].x, s.z - CAMPFIRES[1].z) < 3);
});

test('stamina runs out while hanging', () => {
  const s = createPlayer(0); s.x = 0; s.z = zOf(93); s.y = heightAt(0, s.z);
  for (let i = 0; i < 600 && s.mode !== 'climb'; i++) step(s, { ...none, mz: -1, climb: true }, DT);
  for (let i = 0; i < 150; i++) step(s, { ...none, mz: -1, fwd: 1, climb: true }, DT); // well above the ground
  assert.equal(s.mode, 'climb'); s.stamina = 5; s.events.length = 0;
  for (let i = 0; i < 400 && s.mode === 'climb'; i++) step(s, { ...none, climb: true }, DT);
  assert.ok(s.events.includes('exhausted') && s.mode !== 'climb', 'empty arms cannot hold on');
});

test('log seats are solid, and walking into one hops over it', () => {
  for (const t of seats) for (const hold of [true, false]) for (const dir of [-1, 1]) {
    const s = createPlayer(0); s.x = t.x - dir * 1.1; s.z = t.z; s.y = heightAt(s.x, s.z); let hopped = false;
    for (let i = 0; i < 120 && (s.x - t.x) * dir < 0.6; i++) { step(s, { ...none, mx: dir, hold }, DT); hopped ||= s.mode === 'air'; assert.ok(Math.abs(s.x - t.x) > 0.15 || s.y > t.y + 0.25, 'walked through the log'); }
    assert.ok(hopped && (s.x - t.x) * dir >= 0.6, `stuck at log p${pOf(t.z).toFixed(0)} hold ${hold} dir ${dir}: ${(s.x - t.x).toFixed(2)}`);
  }
});

test('the wall beside the cave has no grip, so nobody climbs to their death', () => {
  for (const x of [-16, -10, 10, 16]) {
    const s = createPlayer(2); s.x = x; s.z = zOf(123); s.y = heightAt(s.x, s.z); let told = false;
    for (let i = 0; i < 600; i++) { s.events.length = 0; step(s, { ...none, mz: -1, fwd: 1, climb: true }, DT); told ||= s.events.includes('smooth'); }
    assert.ok(told && s.y < heightAt(x, zOf(123)) + 4 && s.health === 100, `x ${x}: height ${s.y.toFixed(1)} health ${s.health}`);
  }
});
