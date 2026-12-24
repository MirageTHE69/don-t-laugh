import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlayer, step, thrown } from '../shared/physics.js';
import * as THREE from 'three';
import { WebAim } from '../src/webcrawler.js';
import { attachWeb, releaseWeb, WEB_RANGE } from '../shared/web.js';
import { Backpack, SWORD } from '../shared/backpack.js';
import { heightAt } from '../shared/world.js';

const tick = (s, input = {}) => step(s, { mx: 0, mz: 0, webHeld: true, ...input }, 1 / 60);
function swing() {
  const s = createPlayer();
  const anchor = { x: 0, y: 11.1, z: 66 };
  tick(s, { anchor });
  assert.deepEqual(s.web.point, anchor);
  assert.equal(s.mode, 'air');
  return s;
}

test('wearing the mask is independent of drawing and sheathing the sword', () => {
  const bag = new Backpack();
  bag.toggle(0);
  bag.toggle(1);
  assert.equal(bag.equipped, SWORD);
  assert.equal(bag.masked, true);
  bag.stow();
  assert.equal(bag.masked, true);
  bag.toggle(1);
  assert.equal(bag.masked, false);
});

test('the first swing arcs past its anchor, retains velocity and chains in midair', () => {
  const s = swing(), a = s.web.point;
  for (let i = 0; i < 72 && s.z >= a.z; i++) {
    tick(s);
    assert.ok(s.y > heightAt(s.x, s.z));
    assert.ok(Math.hypot(s.x-a.x, s.y+1-a.y, s.z-a.z) <= s.web.length + .001);
  }
  assert.ok(s.z < a.z && s.vy > 0 && s.vz < -7);
  const speed = s.vz;
  tick(s, { webHeld: false });
  assert.equal(s.web, null);
  assert.equal(s.vz, speed);
  const next = { x: s.x + 2, y: s.y + 9, z: s.z - 12 };
  tick(s, { anchor: next });
  assert.deepEqual(s.web.point, next);
  assert.ok(s.stamina < 88);
});

test('web rejects distant or exhausted casts and releases on exhaustion, jump or impact', () => {
  const p = createPlayer();
  assert.equal(attachWeb(p, { x: NaN, y: 9, z: 77 }), false);
  assert.equal(attachWeb(p, { x: p.x + WEB_RANGE + 1, y: 9, z: 77 }), false);
  p.stamina = 3;
  assert.equal(attachWeb(p, { x: p.x, y: 9, z: 77 }), false);
  const s = swing();
  s.stamina = .01;
  tick(s); tick(s);
  assert.equal(s.web, null);
  const jumper = swing();
  tick(jumper, { jump: true });
  assert.equal(jumper.web, null);
  assert.ok(jumper.vy > 0);
  const victim = swing();
  thrown(victim, 1, 0);
  assert.equal(victim.web, null);
});

test('web follows the exact crosshair point across a surface and never snaps to sky', () => {
  const camera = new THREE.PerspectiveCamera(60, 1, .1, 100);
  camera.position.set(0, 1.25, 4);
  const surface = new THREE.Mesh(new THREE.BoxGeometry(12, 12, 1));
  surface.position.set(0, 2, -10.5);
  surface.updateMatrixWorld();
  const aim = new WebAim([surface]), player = { x: 0, y: 0, z: 0 };
  for (const x of [-3.45, .15, 2.81]) {
    camera.lookAt(x, 3, -10);
    const hit = aim.shoot(camera, player);
    assert.ok(hit.distanceTo(new THREE.Vector3(x, 3, -10)) < .001);
  }
  camera.lookAt(0, 80, -10);
  assert.equal(aim.shoot(camera, player), null);
  const s = createPlayer();
  s.mode = 'air'; s.y += 5; s.vy = -2;
  tick(s, { anchor: null });
  assert.ok(!s.web && s.vy < -2);
});

test('a web on a moving actor follows it and breaks when it disappears', () => {
  const camera = new THREE.PerspectiveCamera(60, 1, .1, 100);
  const actor = new THREE.Mesh(new THREE.BoxGeometry());
  const scene = new THREE.Scene();
  scene.add(actor);
  actor.position.set(0, 0, -6);
  scene.updateMatrixWorld();
  const aim = new WebAim([]), s = { x: 0, y: 0, z: 0 };
  const hit = aim.shoot(camera, s, [actor]);
  s.web = { point: hit };
  actor.position.x += 1;
  assert.ok(aim.follow(s, .05));
  assert.equal(hit.x, 1);
  actor.visible = false;
  assert.equal(aim.follow(s, .05), false);
});

test('low and directly overhead shots are valid without sideways drift', () => {
  for (const offset of [[0, 11], [6, 0], [9, -5]]) {
    const p = createPlayer();
    const [x, y] = offset;
    assert.ok(attachWeb(p, { x: p.x + x, y: p.y + y, z: p.z }));
    tick(p);
    assert.ok(Number.isFinite(p.vy));
    if (!x) assert.equal(p.vx, 0);
  }
});

test('hooking an actor keeps the caster planted and pulls the recipient through air physics', () => {
  const s = createPlayer();
  const anchor = { x: s.x, y: s.y+1, z: s.z-10, target: { player: 2 } };
  tick(s, { anchor });
  assert.equal(s.mode, 'ground');
  assert.equal(s.web.target.player, 2);
  assert.equal(s.vz, 0);
  tick(s, { webHeld: false });
  assert.equal(s.web, null);
  const friend = createPlayer();
  friend.y += 6;
  friend.mode = 'air';
  friend.tow = { x: s.x, y: s.y, z: s.z-10, left: .24 };
  for (let i=0; i<15; i++) tick(friend);
  assert.ok(friend.z < s.z-2 && friend.y > heightAt(friend.x, friend.z));
  assert.equal(friend.tow, null);
});

test('the web reels in Pip or a clinging mini without dealing damage', async () => {
  const { createHaunt, stepHaunt } = await import('../shared/ghosts.js');
  for (const ghost of [0, 1]) {
    const h = createHaunt(), p = { ...createPlayer(), id: 4, ghost, noise: 0 };
    const g = ghost ? h.minis[0] : h.pip, hp = g.hp;
    Object.assign(g, { x: p.x, y: p.y+10, z: p.z, mode: ghost ? 'cling' : 'watch', target: 5 });
    stepHaunt(h, [p], .1);
    assert.ok(Math.abs(g.y - p.y - 8.6) < .001);
    assert.notEqual(g.mode, 'cling');
    assert.equal(g.hp, hp);
  }
});

test('a high web climbs to the anchor and keeps upward velocity on early release', () => {
  for (const release of [true, false]) {
    const s = createPlayer(), start = s.y;
    const anchor = { x: s.x, y: start + 26, z: s.z };
    tick(s, { anchor });
    for (let i = 1; i < 60; i++) tick(s);
    assert.ok(s.y > start + 18 && s.vy > 15);
    if (release) {
      tick(s, { webHeld: false });
      assert.ok(!s.web && s.vy > 14);
    } else {
      for (let i = 0; i < 90; i++) tick(s);
      assert.ok(s.web && Math.abs(anchor.y - s.y - 1 - 1.25) < .05);
    }
  }
});

test('deliberate release adds one camera-directed kick and leaves time to recast', () => {
  const s = swing();
  for (let i = 0; i < 65; i++) tick(s);
  const { vx, vy, vz, y } = s;
  releaseWeb(s, Math.PI / 2);
  assert.equal(s.web, null);
  assert.ok(s.vx > vx + 4 && s.vy > vy + 4);
  assert.ok(Math.abs(s.vz - vz) < .001);
  const boosted = [s.vx, s.vy, s.vz];
  releaseWeb(s, 0);
  assert.deepEqual([s.vx, s.vy, s.vz], boosted);
  for (let i = 0; i < 18; i++) tick(s, { webHeld: false, hold: false });
  assert.ok(s.y > y && s.mode === 'air');
  const anchor = { x: s.x + 12, y: s.y + 4, z: s.z };
  tick(s, { anchor });
  assert.deepEqual(s.web.point, anchor);
});

test('releasing an actor or exhausted web gives no kick', () => {
  for (const target of [{ player: 2 }, { ghost: 0 }, null]) {
    const s = swing();
    if (target) s.web.target = target;
    else s.stamina = 0;
    const before = [s.vx, s.vy, s.vz];
    releaseWeb(s, 0);
    assert.equal(s.web, null);
    assert.deepEqual([s.vx, s.vy, s.vz], before);
  }
});
