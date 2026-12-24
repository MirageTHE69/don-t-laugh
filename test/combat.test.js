import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMPFIRES } from '../shared/world.js';
import { createHaunt, stepHaunt } from '../shared/ghosts.js';
import { startSwing, intersects, CONTACT, FOLLOW, CHARGE_MS } from '../shared/combat.js';

const p = { ...CAMPFIRES[0], id: 1, armed: true, yaw: 0, noise: 0 };
const target = { x: p.x, y: p.y + 1, z: p.z + 1.3 };

test('the swept blade respects orientation, height, reach and timing', () => {
  const hit = (change, yaw = 0) => intersects({ ...p, yaw }, { ...target, ...change }, false, CONTACT, FOLLOW);
  assert.ok(hit({}));
  assert.ok(hit({ x: p.x + 1.3, z: p.z }, Math.PI / 2));
  assert.ok(!hit({}, Math.PI));
  assert.ok(!hit({ y: p.y + 3 }));
  assert.ok(!hit({ z: p.z + 2.1 }));
  assert.ok(!intersects(p, target, false, CONTACT, .24));
});

test('a single cut can banish two ghosts once each and both respawn', () => {
  const h = createHaunt();
  h.minis = h.minis.slice(0, 2);
  for (const m of h.minis) Object.assign(m, target, { home: target, angle: 0 });
  startSwing(h, p.id);
  const events = [];
  for (let i = 0; i < 9; i++) events.push(...stepHaunt(h, [p], .05));
  assert.deepEqual(events.filter(e => e.e === 'strike').map(e => e.index), [1, 2]);
  assert.ok(h.minis.every(m => m.mode === 'banished' && m.hp === 0));
  for (let i = 0; i < 101; i++) stepHaunt(h, [p], .2);
  assert.ok(h.minis.every(m => m.hp === 25 && m.mode === 'drift'));
});

test('death, putting the sword away and the finale prevent damage', () => {
  for (const change of [{ dead: true }, { armed: false }]) {
    const h = createHaunt();
    Object.assign(h.pip, target, { mode: 'stunned' });
    startSwing(h, p.id);
    stepHaunt(h, [{ ...p, ...change }], .15);
    stepHaunt(h, [p], .2);
    assert.equal(h.pip.hp, 75);
    h.final.stage = 'ask';
    assert.equal(startSwing(h, p.id), false);
  }
});

test('a well-timed hit interrupts a grab, three cuts banish Pip temporarily', () => {
  const h = createHaunt();
  const a = { ...p, z: p.z - 9 };
  Object.assign(h.pip, { x: a.x, y: a.y + .5, z: a.z + 2.68, mode: 'hunt', target: a.id });
  for (const hp of [50, 25, 0]) {
    startSwing(h, a.id);
    const events = [];
    for (let i = 0; i < 12; i++) events.push(...stepHaunt(h, [a], .065));
    assert.ok(!events.some(e => e.e === 'grab'));
    assert.deepEqual(events.filter(e => e.e === 'strike').map(e => e.hp), [hp]);
  }
  assert.equal(h.pip.mode, 'banished');
  for (let i = 0; i < 76; i++) stepHaunt(h, [a], .2);
  assert.equal(h.pip.hp, 75);
  assert.equal(h.pip.mode, 'watch');
});

test('return cut starts low, overhead reaches high and all three cross the front', () => {
  const hits = (x, y, z, end = FOLLOW) => [0, 1, 2].map(stage =>
    intersects(p, { x: p.x + x, y: p.y + y, z: p.z + z }, false, CONTACT, end, stage));
  assert.deepEqual(hits(0, 1, 1.25), [true, true, true]);
  assert.deepEqual(hits(.9, .65, .75, .24), [false, true, false]);
  assert.deepEqual(hits(0, 1.98, .42), [false, false, true]);
});

test('taps only alternate regular cuts, power has a longer recovery and a pause resets the combo', async () => {
  const { Equipment } = await import('../src/equipment.js');
  const { Group } = await import('three');
  const gear = Object.assign(Object.create(Equipment.prototype), {
    frame: new Group(), sword: new Group(), sheath: new Group(), elapsed: 1.06, stage: -1, amount: 1, stance: 1,
  });
  const player = { anim: 'idle', equipped: 'summit-bell', bones: Array.from({ length: 5 }, () => new Group()) };
  const step = dt => {
    gear.update(player, dt);
    if (gear.queued && gear.readyToChain) gear.attack();
  };
  assert.ok(gear.attack());
  for (const stage of [0, 1, 0, 1]) {
    assert.equal(gear.stage, stage);
    step(.15);
    for (let i = 0; i < 5; i++) assert.equal(gear.attack(), false);
    step(.34);
    assert.equal(gear.queued, false);
  }
  assert.equal(gear.stage, 0);
  step(1.2);
  gear.attack(2);
  step(.49);
  assert.equal(gear.attack(), false);
  assert.equal(gear.stage, 2);
  step(.24);
  assert.equal(gear.stage, 0);
  step(1.2);
  assert.ok(gear.attack());
  assert.equal(gear.stage, 0);
  gear.attack();
  player.equipped = null;
  step(.05);
  assert.equal(gear.queued, false);
  assert.equal(gear.stage, -1);
});

test('overhead hits launch a surviving Pip and a banished mini away from the attacker', () => {
  const h = createHaunt();
  Object.assign(h.pip, target, { mode: 'stunned', y: p.y + .5 });
  const mini = h.minis[0];
  // The mini drifts right at 2 m/s during wind-up.
  Object.assign(mini, target, { x: target.x - .25, home: target, angle: 0 });
  startSwing(h, p.id, 0, 2);
  const events = [];
  for (let i = 0; i < 8; i++) events.push(...stepHaunt(h, [p], .05));
  const hits = events.filter(e => e.e === 'strike');
  assert.deepEqual(hits.map(e => e.damage), [50, 50]);
  assert.equal(h.pip.hp, 25);
  assert.equal(h.pip.mode, 'stunned');
  assert.equal(mini.hp, 0);
  assert.equal(mini.mode, 'banished');
  for (const g of [h.pip, mini]) {
    assert.ok(g.launch && g.y > g.launch.y);
    assert.ok(g.z > target.z);
  }
  for (let i = 0; i < 10; i++) stepHaunt(h, [p], .05);
  for (const [i, g] of [h.pip, mini].entries()) {
    assert.equal(g.launch, null);
    const distance = Math.hypot(g.x - hits[i].x, g.z - hits[i].z);
    assert.ok(Math.abs(distance - 3.5) < .001);
  }
  assert.equal(h.pip.hp, 25);
  assert.equal(mini.mode, 'banished');
});

test('charging at six metres stops an approaching Pip before his grab', () => {
  const h = createHaunt();
  const a = { ...p, z: p.z - 9 };
  Object.assign(h.pip, { x: a.x, y: a.y + .5, z: a.z + 6, mode: 'hunt', target: a.id });
  const events = [];
  for (let ms = 0; ms < CHARGE_MS; ms += 50) {
    events.push(...stepHaunt(h, [a], Math.min(50, CHARGE_MS - ms) / 1000));
  }
  startSwing(h, a.id, 0, 2);
  for (let i = 0; i < 6; i++) events.push(...stepHaunt(h, [a], .05));
  assert.ok(!events.some(e => e.e === 'grab'));
  assert.equal(h.pip.hp, 25);
  assert.equal(h.pip.mode, 'stunned');
});

test('a wave keeps its heading, pierces ghosts and cannot hit a melee victim twice', () => {
  const h = createHaunt();
  const a = { ...p };
  Object.assign(h.pip, target, { mode: 'stunned', y: p.y + .5 });
  h.minis = [5, 9, 13, -4].map(d => ({
    ...h.minis[0], x: p.x, z: p.z + d, y: p.y + 1,
    home: { x: p.x - 5, y: p.y + 1, z: p.z + d }, angle: -.2, cool: 2,
  }));
  startSwing(h, a.id, 0, 2);
  const events = stepHaunt(h, [a], .2);
  assert.equal(events.find(e => e.e === 'wave').path.range, 12);
  assert.equal(h.pip.hp, 25);
  assert.equal(h.minis[0].hp, 25);
  a.yaw = Math.PI;
  a.armed = false;
  for (let i = 0; i < 5; i++) events.push(...stepHaunt(h, [a], .2));
  assert.deepEqual(events.filter(e => e.e === 'strike').map(e => e.index), [0, 1, 2]);
  assert.equal(h.pip.hp, 25);
  assert.equal(h.waves.length, 0);
});

test('only a charged slash reaches a distant ghost, and the wave stops at a house', async () => {
  const { houses, heightAt } = await import('../shared/world.js');
  for (const stage of [0, 1, 2]) {
    const h = createHaunt();
    const house = houses[0];
    const a = { ...p, x: house.x, z: house.z - 6, y: heightAt(house.x, house.z - 6) };
    Object.assign(h.pip, { x: house.x, z: house.z + 4, y: a.y + .5, mode: 'stunned', t: -2 });
    startSwing(h, a.id, 0, stage);
    const events = [];
    for (let i = 0; i < 10; i++) events.push(...stepHaunt(h, [a], .1));
    assert.equal(h.pip.hp, 75);
    const wave = events.find(e => e.e === 'wave');
    if (stage === 2) assert.ok(wave.path.range < 5);
    else assert.equal(wave, undefined);
  }
});
