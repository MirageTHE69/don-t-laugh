import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { ClimbCycle } from '../src/climb-cycle.js';
import { CLIMB_STEP, createPlayer, step } from '../shared/physics.js';
import { heightAt, pathX, zOf } from '../shared/world.js';

function climb(fwd, side, jump = false) {
  const p = createPlayer();
  p.x = pathX(159);
  p.z = zOf(159);
  p.y = heightAt(p.x, p.z);
  for (let i = 0; i < 90 && p.mode !== 'climb'; i++) step(p, { mx: 0, mz: -1, fwd: 0, side: 0, climb: true }, 1 / 60);
  p.stamina = 100;
  for (let i = 0; i < 90; i++) {
    step(p, { mx: 0, mz: 0, fwd, side, climb: true, jump: jump && i === 8 }, 1 / 60);
  }
  return p;
}

test('controlled climbing pace, no diagonal speed boost, optional stamina leap', () => {
  const normal = climb(1, 0), diagonal = climb(1, 1), leap = climb(1, 0, true);
  assert.equal(normal.mode, 'climb');
  assert.ok(normal.climbDistance > 1.5 && normal.climbDistance < 2.1);
  assert.ok(diagonal.climbDistance < normal.climbDistance);
  assert.ok(leap.climbDistance > normal.climbDistance + .5);
  assert.ok(leap.stamina < normal.stamina - 14);
  assert.ok(normal.stamina > 90);
  assert.equal(climb(0, 0).climbDistance, 0);
});

function flatWall() {
  return {
    origin: new Vector3(), normal: new Vector3(0, 0, -1),
    along: new Vector3(0, 1, 0), right: new Vector3(1, 0, 0),
    surface(h, x, pad) { return this.origin.clone().add(new Vector3(x, h, -pad)); },
    depth(p) { return p.z; },
  };
}

for (const fps of [15, 60, 144]) {
  test('opposite hand and boot alternate, supporting boot stays planted at ' + fps + ' fps', () => {
    const wall = flatWall(), cycle = new ClimbCycle(wall, 1);
    const plants = [];
    for (let step = 0; step < 4; step++) {
      const moving = step % 2, support = cycle.limbs[2 + moving];
      const fixed = support.p.clone();
      const free = cycle.limbs[3 - moving], start = free.p.y;
      let lift = 0;
      const frames = Math.round(fps / 3);
      for (let i = 1; i <= frames; i++) {
        wall.origin.y = (step + i / frames) * CLIMB_STEP;
        if (cycle.update(wall, 1 / fps, true)) plants.push(cycle.limbs.findIndex(l => l.p === cycle.planted));
        assert.ok(support.p.distanceTo(fixed) < .001);
        lift = Math.max(lift, Math.min(free.lift, cycle.limbs[moving].lift));
      }
      assert.ok(lift > .8);
      assert.ok(free.p.y - start > .35);
    }
    assert.deepEqual(plants, [3, 2, 3, 2]);
  });
}

test('stopping mid-step settles both boots without shuffling in place', () => {
  const wall = flatWall(), cycle = new ClimbCycle(wall, 1);
  for (let i = 0; i < 8; i++) {
    wall.origin.y += .02;
    cycle.update(wall, 1 / 60, true);
  }
  for (let i = 0; i < 30; i++) cycle.update(wall, 1 / 60, false);
  const fixed = cycle.limbs.map(l => l.p.clone());
  for (let i = 0; i < 60; i++) assert.equal(cycle.update(wall, 1 / 60, false), false);
  cycle.limbs.forEach((l, i) => {
    assert.ok(l.lift < .001);
    assert.ok(l.p.equals(fixed[i]));
  });
});
