import test from 'node:test';
import assert from 'node:assert/strict';
import { createHaunt, stepHaunt, isSafe } from '../shared/ghosts.js';
import { createPlayer, thrown } from '../shared/physics.js';
import { heightAt, zOf, CAMPFIRES, icicles } from '../shared/world.js';

const DT = 1 / 15;
const player = (o = {}) => { const x = o.x ?? 0, z = o.z ?? zOf(68); return { id: 1, x, z, y: heightAt(x, z), look: 0, yaw: 0, light: 0, noise: 0, dead: false, ...o }; };
function haunt(p, dist = 15, mode = 'watch') { const h = createHaunt(3); h.minis = []; Object.assign(h.pip, { x: p.x + dist, y: p.y + 1, z: p.z, mode }); return h; }
function run(h, p, secs, each) { const all = []; for (let t = 0; t < secs; t += DT) { each?.(t, h); all.push(...stepHaunt(h, [p], DT).map((e) => ({ ...e, t }))); } return all; }
const has = (ev, e) => ev.some((x) => x.e === e);

test('Pip leaves silent climbers alone', () => { const p = player(); const ev = run(haunt(p), p, 60); assert.ok(!has(ev, 'heard') && !has(ev, 'grab')); });
test('laughing brings Pip, and he catches you if you keep making noise', () => {
  const p = player(), h = haunt(p); p.noise = 1; const ev = run(h, p, 20, (t) => { p.noise = t < 1.2 ? 1 : 0.1; });
  for (const e of ['heard', 'hunt', 'grab']) assert.ok(has(ev, e), e);
});
test('freezing in silence makes Pip lose you', () => {
  const p = player(), h = haunt(p, 11, 'hunt'); h.pip.target = 1; h.pip.x += 5;
  const ev = run(h, p, 5); assert.ok(has(ev, 'lost')); assert.ok(!has(ev, 'grab'));
});
test('campfires are safe', () => {
  const c = CAMPFIRES[1], p = player({ x: c.x + 1, z: c.z, noise: 1 }); assert.ok(isSafe(p));
  const h = haunt(p, 8, 'hunt'); h.pip.target = 1; assert.ok(!has(run(h, p, 30), 'grab'));
});
test('a runner can reach a fire 25 m away before Pip', () => {
  const c = CAMPFIRES[1], p = player({ x: c.x, z: c.z + 25, noise: 0.35 }), h = haunt(p, 8, 'hunt'); h.pip.target = 1;
  const ev = run(h, p, 6, () => { p.z -= 6.2 * DT; if (p.z < c.z) p.z = c.z; p.y = heightAt(p.x, p.z); }); assert.ok(!has(ev, 'grab'));
});
test('little ghosts cling to you, a jump shakes them off, and light scares them', () => {
  const p = player(), h = createHaunt(3); h.minis = [h.minis[2]]; h.pip.cool = 1e9; Object.assign(h.minis[0], { x: p.x, y: p.y + 1, z: p.z + 7 });
  assert.ok(has(run(h, p, 6), 'cling')); p.jumping = true; run(h, p, 1); assert.equal(h.minis[0].mode, 'flee');
  const q = player({ light: 1 }), k = createHaunt(3); k.minis = [k.minis[2]]; Object.assign(k.minis[0], { x: q.x, y: q.y + 1, z: q.z + 7 }); assert.ok(has(run(k, q, 1), 'eek'));
});
test('noise in the cave brings an icicle down, silence does not', () => {
  const c = icicles[5], p = player({ x: c.x, z: c.z }), h = createHaunt(3); h.minis = []; h.pip.cool = 1e9;
  assert.ok(!has(run(h, p, 5), 'ice')); p.noise = 0.35; const ev = run(h, p, 3); assert.ok(has(ev, 'ice') && has(ev, 'icehit'));
  const q = { ...p, noise: 1, x: c.x }, k = createHaunt(3); k.minis = []; k.pip.cool = 1e9;
  assert.ok(!has(run(k, q, 1), 'icehit'), 'there is time to step away');
});
test('being caught hurts, and the third time kills', () => {
  const s = createPlayer(); thrown(s, 1, 0); assert.equal(s.health, 60); assert.equal(s.mode, 'air'); thrown(s, 1, 0); thrown(s, 1, 0); assert.ok(s.dead > 0);
});
