import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Group, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BrunoMotion } from '../src/bruno.js';
import { CAMPFIRES } from '../shared/world.js';

const bytes = await readFile(new URL('../src/assets/bruno.glb', import.meta.url));
const asset = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');

function makePlayer() {
  const motion = new BrunoMotion(asset), root = new Group();
  const { x, y, z } = CAMPFIRES[0];
  root.position.set(x, y, z);
  root.add(motion.model);
  return { motion, root, phase: 0, turn: 0, laugh: 0, blink: 1, talk: 0 };
}

function advance(player, anim, frames = 12, tired = false) {
  player.anim = anim;
  for (let i = 0; i < frames; i++) {
    player.phase += .2;
    player.motion.update(player, 1 / 60, tired, i / 60);
  }
  player.root.updateMatrixWorld();
  player.motion.model.traverse(o => assert.ok(o.matrixWorld.elements.every(Number.isFinite), o.name));
}

test('Bruno uses the shipped clips and lands before resuming locomotion', () => {
  const p = makePlayer();
  for (const state of ['idle', 'walk', 'run', 'jump', 'fall', 'land', 'brace', 'pull', 'mantle']) {
    advance(p, state === 'land' ? 'idle' : state);
    assert.equal(p.motion.current, state);
  }
  advance(p, 'idle', 45, true);
  assert.equal(p.motion.current, 'exhausted');
  p.laugh = .65;
  advance(p, 'idle');
  assert.equal(p.motion.current, 'laugh');
  assert.ok(p.motion.face.morphTargetInfluences[p.motion.face.morphTargetDictionary.Laugh] > .4);
  p.motion.dispose();
});

test('two Brunos have independent poses, speech and lifetimes', () => {
  const a = makePlayer(), b = makePlayer();
  advance(a, 'idle');
  const head = a.motion.head.quaternion.clone();
  b.talk = .2;
  advance(b, 'run');
  assert.notEqual(a.motion.face.skeleton, b.motion.face.skeleton);
  assert.ok(a.motion.head.quaternion.equals(head));
  assert.notDeepEqual(a.motion.face.morphTargetInfluences, b.motion.face.morphTargetInfluences);
  b.talk = 0;
  advance(b, 'run');
  assert.deepEqual(b.motion.face.morphTargetInfluences, [0, 0, 0]);
  a.motion.dispose();
  assert.equal(a.root.children.length, 0);
  advance(b, 'walk');
  b.motion.dispose();
});

test('Bruno follows world-space climbing targets with a rotated parent', () => {
  const p = makePlayer();
  p.root.rotation.y = 1.1;
  p.limbs = [[-.23, 1.42, .22], [.23, 1.42, .22], [-.18, .28, .23], [.18, .28, .23]]
    .map(v => ({ p: p.root.localToWorld(new Vector3(...v)) }));
  for (const state of ['climb', 'hang']) {
    advance(p, state, 25);
    assert.equal(p.motion.current, state);
    for (const [i, arm] of p.motion.arms.entries()) {
      const mitten = arm[2].localToWorld(new Vector3(0, .10, 0));
      assert.ok(mitten.distanceTo(p.limbs[i].p) < .04);
    }
  }
  p.motion.dispose();
});

test('sword guard plants staggered boots, sweeps forward and recovers', async () => {
  const { Equipment } = await import('../src/equipment.js');
  const p = makePlayer();
  p.equipped = 'summit-bell';
  // Substitute empty sockets to exercise the actual rig without browser asset fetching.
  const gear = Object.assign(Object.create(Equipment.prototype), {
    frame: p.root, sword: new Group(), sheath: new Group(), elapsed: .72, amount: 0, stance: 0,
  });
  function step(n) {
    for (let i = 0; i < n; i++) {
      advance(p, p.anim || 'idle', 1);
      gear.update(p, 1 / 60);
    }
    return new Vector3(0, 1, 0).applyQuaternion(gear.sword.quaternion);
  }
  assert.equal(gear.attack(), false);
  const guard = step(45);
  assert.ok(guard.z > .9 && guard.y > 0);
  const [right, left] = p.motion.legs.map(leg => leg[2].getWorldPosition(new Vector3()));
  assert.ok(right.z - left.z > .2);
  assert.ok(p.motion.features.length > 0);
  assert.ok(gear.attack());
  assert.ok(step(11).x < -.35);
  assert.equal(gear.attack(), false);
  assert.ok(step(13).x > .8);
  assert.ok(step(21).distanceTo(guard) < .001);
  assert.ok(gear.attack());
  p.equipped = null;
  step(30);
  assert.equal(gear.amount, 0);
  assert.equal(p.motion.focusAmount, 0);
  assert.equal(gear.attack(), false);
  p.motion.dispose();
});
