import test from 'node:test';
import assert from 'node:assert/strict';
import { createHaunt, stepHaunt, isSafe } from '../shared/ghosts.js';
import { ASK, JOKES, RINGS, packFinale } from '../shared/finale.js';
import { BELL, CAMPFIRES, heightAt } from '../shared/world.js';

const DT = 1 / 15, fire = CAMPFIRES.at(-1);
const climber = (id, o = {}) => ({ id, x: BELL.x + id * 0.5, z: BELL.z + 0.7, y: BELL.y, look: 0, yaw: 0, light: 0, noise: 0, dead: false, pull: false, ...o });
const start = (seed = 5) => { const h = createHaunt(seed); h.pip.mode = 'watch'; Object.assign(h.pip, { x: BELL.x + 19, y: BELL.y + 3, z: BELL.z }); return h; };
const ask = (h) => { h.final.rings = RINGS - 1; h.final.pull = 0.999; };
function run(h, ps, secs, each) { const all = []; for (let t = 0; t < secs; t += DT) { each?.(t, all); all.push(...stepHaunt(h, ps, DT)); } return all; }
const ends = (ev) => ev.filter((e) => e.e === 'end').map((e) => e.kind);

// Pulls, runs to the fire when Pip comes, and goes back when he is gone.
test('one careful climber can ring the bell three times', () => {
  for (const seed of [1, 2, 3, 4]) {
    const h = start(seed), p = climber(1); let grabs = 0, asked = 0;
    for (let t = 0; t < 240 && !asked; t += DT) {
      const g = h.pip, run = ['listen', 'hunt'].includes(g.mode) || g.cool > 25, to = run ? { x: fire.x, z: fire.z } : { x: BELL.x, z: BELL.z + 0.7 }, dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz), v = Math.min(d, (run ? 6.2 : 3.6) * DT);
      if (d > 0.2) { p.x += (dx / d) * v; p.z += (dz / d) * v; p.y = heightAt(p.x, p.z); } p.pull = !run && d < 0.3; p.noise = p.pull ? 0.5 : d > 0.2 ? (run ? 0.35 : 0.08) : 0;
      for (const e of stepHaunt(h, [p], DT)) { if (e.e === 'grab') grabs++; if (e.e === 'ask') asked = t; }
    }
    assert.ok(asked > 15, `seed ${seed}: finished at ${asked}`); assert.ok(grabs < 3, `caught ${grabs} times`);
  }
});
test('standing at the rope and ignoring Pip gets you caught', () => { const p = climber(1, { pull: true, noise: 0.5 }); assert.ok(run(start(), [p], 25).some((e) => e.e === 'grab')); });
test('four friends pull faster than one, and nobody can be left behind', () => {
  const time = (n) => { const h = start(); h.pip.cool = 1e9; const ps = Array.from({ length: n }, (_, i) => climber(i + 1, { pull: true })); let t = 0; while (h.final.rings < 1 && t < 30) { stepHaunt(h, ps, DT); t += DT; } return t; };
  assert.ok(time(4) < time(1) * 0.5, `${time(4)} against ${time(1)}`);
  const h = start(), ev = run(h, [climber(1, { pull: true }), climber(2, { x: 0, z: 70, y: 0 })], 8); assert.equal(h.final.rings, 0); assert.ok(ev.some((e) => e.e === 'wait'));
});
test('stay silent through every joke and you win', () => {
  const h = start(), p = climber(1, { pull: true }); ask(h); const ev = run(h, [p], ASK.end + 2, () => { p.pull = false || h.final.stage === 'ring' && h.final.rings > 0; });
  assert.deepEqual(ends(ev), ['listened']); assert.ok(!ev.some((e) => e.e === 'grab')); assert.equal(h.final.stage, 'ring'); assert.equal(h.final.rings, 0);
});
test('one laugh, from anybody, loses', () => {
  const h = start(), a = climber(1, { pull: true }), b = climber(2); ask(h); const ev = run(h, [a, b], 20, (t) => { b.noise = t > 16 ? 1 : 0; });
  assert.deepEqual(ends(ev), ['laughed']); assert.equal(ev.find((e) => e.e === 'end').id, 2);
  const g = start(), c = climber(1, { pull: true, noise: 1 }); ask(g); assert.deepEqual(ends(run(g, [c], ASK.rules)), [], 'not before the rules are explained');
});
test('if everyone leaves or dies during the game, you ring once more', () => {
  const h = start(), p = climber(1, { pull: true }); ask(h); run(h, [p], 1); assert.equal(h.final.stage, 'ask'); p.dead = true; p.pull = false; run(h, [p], 5); assert.equal(h.final.stage, 'ring'); assert.equal(h.final.rings, RINGS - 1);
});
test('the bell rests after an ending, and the next game has new jokes', () => {
  const h = start(), p = climber(1, { pull: true }); ask(h); const first = packFinale(h)[4]; run(h, [p], ASK.end + 1); p.pull = true; assert.equal(packFinale(h)[5], 1); assert.equal(h.final.pull, 0);
  assert.ok(packFinale(h)[4].every((j) => !first.includes(j) && JOKES[j])); run(h, [p], 45); assert.ok(h.final.pull > 0 || h.final.rings > 0);
});
test('the summit fire is safe but the rope is not', () => { assert.ok(isSafe(fire)); assert.ok(!isSafe(BELL)); });
