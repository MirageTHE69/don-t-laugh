import test from 'node:test';
import assert from 'node:assert/strict';
import { Backpack, GIANT, MASK, SWORD, canCarry } from '../shared/backpack.js';

test('the sword can be drawn, packed and drawn again without duplicating it', () => {
  const pack = new Backpack();
  assert.equal(pack.equipped, null);
  assert.ok(pack.toggle(0));
  assert.equal(pack.equipped, SWORD);
  for (const slot of [3, -1, 4]) assert.equal(pack.toggle(slot), false);
  assert.equal(pack.equipped, SWORD);
  pack.toggle(0);
  assert.equal(pack.equipped, null);
  pack.toggle(0);
  pack.stow();
  assert.deepEqual(pack.slots, [SWORD, MASK, GIANT, null]);
  assert.equal(pack.equipped, null);
});

test('climbing, pulling and losing control free both hands', () => {
  for (const anim of ['climb', 'hang', 'mantle', 'brace', 'pull', 'fall', 'dead', 'tumble']) assert.equal(canCarry(anim), false);
  for (const anim of ['idle', 'walk', 'run', 'jump']) assert.equal(canCarry(anim), true);
});
