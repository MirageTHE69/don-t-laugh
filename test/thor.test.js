import test from 'node:test';
import assert from 'node:assert/strict';
import { Thunder, THOR_TIME, WAKE, HAMMER } from '../shared/thor.js';

const awake = () => { const t = new Thunder(); [0, 1, 2].forEach((i) => t.touch(i)); t.take(); t.wear(); t.update(WAKE + 0.01); t.events.length = 0; return t; };
const open = () => -1;

test('the mask only comes after all three rune stones', () => {
  const t = new Thunder(); assert.equal(t.take(), false); assert.equal(t.wear(), false);
  assert.ok(t.touch(0) && !t.touch(0) && t.touch(2)); assert.equal(t.take(), false); t.touch(1); assert.ok(t.take()); assert.equal(t.take(), false);
  assert.ok(t.wear()); assert.equal(t.throwHammer({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }), false, 'nothing works before the armour is there');
  t.update(WAKE + 0.01); assert.deepEqual(t.events, ['summon', 'awake']);
});
test('the power runs out after a minute, fills again at a fire, and faster in a storm', () => {
  const t = awake(); let secs = 0; while (t.on && secs < 200) { t.update(0.1); secs += 0.1; } assert.ok(Math.abs(secs - THOR_TIME) < 1); assert.deepEqual(t.events, ['empty']); assert.equal(t.wear(), false);
  for (let i = 0; i < 60; i++) t.update(0.1, true); assert.equal(t.energy, THOR_TIME); assert.ok(t.wear());
  const s = awake(); s.energy = 30; for (let i = 0; i < 100; i++) s.update(0.1, false, 1); assert.ok(s.energy > 30);
});
test('the hammer hits each ghost once on the way out, turns at rock, and always comes home', () => {
  const t = awake(), ghosts = [{ x: 0, y: 0, z: 10, mode: 'hunt' }, { x: 0, y: 1, z: 15, mode: 'drift' }, { x: 9, y: 1, z: 15, mode: 'drift' }, { x: 0, y: 1, z: 5, mode: 'sleep' }], hand = { x: 0, y: 1, z: 0 };
  assert.ok(t.throwHammer(hand, { x: 0, y: 0, z: 2 })); assert.equal(t.throwHammer(hand, { x: 0, y: 0, z: 1 }), false);
  const out = []; let far = 0; for (let i = 0; i < 600 && t.hammer; i++) { const hits = t.stepHammer(1 / 15, hand, open, ghosts); if (t.hammer && !t.hammer.back) out.push(...hits); far = Math.max(far, t.hammer?.z ?? 0); }
  assert.deepEqual(out, [0, 1]); assert.ok(far > HAMMER.range - 3); assert.equal(t.hammer, null); assert.deepEqual(t.events, ['throw', 'catch']);
  t.throwHammer(hand, { x: 0, y: 0, z: 1 }); const wall = (x, y, z, dx, dy, dz, max) => (dz > 0 && 8 - z < max ? 8 - z : -1); far = 0; for (let i = 0; i < 600 && t.hammer; i++) { t.stepHammer(1 / 60, hand, wall); far = Math.max(far, t.hammer?.z ?? 0); } assert.ok(far < 8 && far > 7 && t.events.includes('clang') && !t.hammer);
});
