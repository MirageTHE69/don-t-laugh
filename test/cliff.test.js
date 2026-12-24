import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Quaternion, Vector3 } from 'three';
import { CliffContact } from '../src/cliff.js';
import { LAND1 } from '../shared/land1.js';
import { Quarry, toLand } from '../shared/stone.js';
import { gradAt, heightAt, zOf } from '../shared/world.js';

function wall(p, x, land = LAND1) {
  const root = new Group(), frame = new Group(), contact = new CliffContact(land);
  root.add(frame);
  const z = zOf(p), g = gradAt(x, z);
  root.position.set(x, heightAt(x, z), z);
  root.rotation.y = Math.atan2(g.gx, g.gz);
  // Hold the wall the way the physics does: the chest 0.28 m away from the rock.
  for (let i = 0; i < 8; i++) { contact.begin(root.position, root.rotation.y); const c = root.position.clone().addScaledVector(contact.along, .95); root.position.addScaledVector(contact.normal, .28 - land.dist(c.x, c.y, c.z)); }
  contact.resolve(frame, root, 1, 1 / 60, true);
  return { root, frame, contact };
}

test('climbers keep clearance on steep terrain across the mountain', () => {
  let count = 0, boots = 0;
  for (const base of [42, 61, 98, 111, 160, 220, 236]) {
    for (let p = base - 5; p < base + 9; p += .25) {
      if (gradAt(0, zOf(p)).s < 2) continue;
      const { frame } = wall(p, 0);
      for (const h of [.12, .6, .94, 1.22, 1.48, 1.65]) {
        const point = frame.localToWorld(new Vector3(0, h, .22));
        if (h === .12 && LAND1.dist(point.x, point.y, point.z) < -0.03) { boots++; continue; } // a boot may brush a stone that sticks out below
        assert.ok(LAND1.dist(point.x, point.y, point.z) > -0.03, 'body intersects the mountain at ' + p + ' height ' + h + ': ' + LAND1.dist(point.x, point.y, point.z));
      }
      count++;
    }
  }
  assert.ok(count > 50 && boots <= 2, boots + ' boots in the rock');
});

test('a protruding slab moves the body and grip to its outer face, then releases', () => {
  // A flat wall at z = 0 that faces +z, with a slab standing 0.3 m out of it at chest height.
  const Q = new Quarry(); Q.block(0, 1.35, 0.1, 0.6, 0.35, 0.2);
  const land = toLand((x, y, z) => { let d = z; const e = Q.at(x, y, z); if (e) for (const s of e[0]) d = Math.min(d, s.d(x, y, z)); return d; }, {});
  const root = new Group(), frame = new Group(), contact = new CliffContact(land); root.add(frame); root.position.set(0, 0, 0.1); root.rotation.y = Math.PI;
  contact.resolve(frame, root, 1, 1 / 60, true);
  assert.ok(contact.normal.z > 0.9);
  assert.ok(frame.localToWorld(new Vector3(0, 1.35, 0.2)).z > 0.3, 'the chest stays in front of the slab');
  const hand = contact.surface(1.35, 0.1, 0.075); assert.ok(land.dist(hand.x, hand.y, hand.z) > 0.03 && land.dist(hand.x, hand.y, hand.z) < 0.12, 'the hand is on the slab');
  assert.equal(root.position.z, 0.1);
  for (let i = 0; i < 60; i++) contact.resolve(frame, root, 1, 1 / 60, false);
  assert.equal(frame.position.length(), 0);
  assert.ok(frame.quaternion.angleTo(new Quaternion()) < .001);
});
