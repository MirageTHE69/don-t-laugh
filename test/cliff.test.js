import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { CliffContact, indexRocks, clearRockIndex } from '../src/cliff.js';
import { gradAt, heightAt, zOf } from '../shared/world.js';

function wall(p, x) {
  const root = new Group(), frame = new Group(), contact = new CliffContact();
  root.add(frame);
  const z = zOf(p), g = gradAt(x, z);
  root.position.set(x, heightAt(x, z), z);
  root.rotation.y = Math.atan2(g.gx, g.gz);
  contact.resolve(frame, root, 1, 1 / 60, true);
  return { root, frame, contact };
}

test('climbers keep clearance on steep terrain across the mountain', () => {
  let count = 0;
  for (const base of [42, 61, 98, 111, 160, 220, 236]) {
    for (let p = base - 5; p < base + 9; p += .25) {
      if (gradAt(0, zOf(p)).s < 2) continue;
      const { frame } = wall(p, 0);
      for (const h of [.12, .6, .94, 1.22, 1.48, 1.65]) {
        const point = frame.localToWorld(new Vector3(0, h, .22));
        assert.ok(point.y > heightAt(point.x, point.z), 'body intersects the mountain at ' + p);
      }
      count++;
    }
  }
  assert.ok(count > 50);
});

test('a protruding slab moves the body and grip to its outer face, then releases', t => {
  t.after(clearRockIndex);
  const { contact, frame, root } = wall(161, 0);
  const original = root.position.clone();
  const centre = contact.at(1.35, 0, new Vector3()).addScaledVector(contact.normal, .45);
  const slab = new InstancedMesh(new BoxGeometry(1, .62, .4), undefined, 1);
  const rotation = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), contact.normal);
  slab.setMatrixAt(0, new Matrix4().compose(centre, rotation, new Vector3(1, 1, 1)));
  indexRocks(slab);
  contact.resolve(frame, root, 1, 1 / 60, true);
  const front = point => point.sub(centre).dot(contact.normal);
  assert.ok(front(frame.localToWorld(new Vector3(0, 1.35, .28))) > .2);
  assert.ok(Math.abs(front(contact.surface(1.35, .1, .075)) - .275) < .002);
  assert.ok(root.position.equals(original));
  contact.resolve(frame, root, 1, 1 / 60, false, true);
  assert.ok(front(frame.localToWorld(new Vector3(0, 1.35, .28))) > .2);
  for (let i = 0; i < 60; i++) contact.resolve(frame, root, 1, 1 / 60, false);
  assert.equal(frame.position.length(), 0);
  assert.ok(frame.quaternion.angleTo(new Quaternion()) < .001);
});
