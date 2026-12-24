import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Group, Vector3 } from 'three';
import { Hulk } from '../src/hulk.js';

const file = await readFile(new URL('../src/assets/hulk.glb', import.meta.url));
const asset = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '');
function make() {
  const p = { root:new Group(), frame:new Group(), giant:true, vel:new Vector3(), phase:0 };
  p.root.add(p.frame);
  const h = new Hulk(p, asset);
  const tick = (anim, frames = 1) => {
    for(let j=0;j<frames;j++) h.update(p,j/60,1/60,anim);
    p.root.updateMatrixWorld(true);
    return h.motion.current;
  };
  tick('idle',60);
  return { p, h, tick };
}

test('Hulk uses the six exported clips and leaves jump travel to physics', () => {
  const {p,h,tick}=make();
  assert.equal(p.frame.visible,false);
  assert.equal(h.motion.model.visible,true);
  assert.equal(Object.keys(h.motion.actions).length,6);
  for (const [anim,clip] of [['walk','Walk'],['run','Run'],['climb','Climb'],['hang','Climb'],['jump','Jump']]) {
    p.phase+=1;
    assert.equal(tick(anim,12),clip);
  }
  const model=h.motion.model;
  const root=model.getObjectByName('Root');
  assert.ok(root.position.length()<.001);
  p.diving=true;
  assert.equal(tick('fall',5),'Aerial Smash');
  assert.ok(root.position.length()<.001);
  p.diving=false;
  p.impact=1;
  for (const aerial of [true,false]) {
    p.aerialImpact=aerial;
    assert.equal(tick('idle'),aerial?'Aerial Smash':'Ground Smash');
    for(const side of ['L','R']) {
      const hand=model.getObjectByName('Hand'+side).getWorldPosition(new Vector3());
      assert.ok(hand.y>0 && hand.y<.5 && hand.z>.35);
    }
  }
  p.impact=0; p.smashCharge=.78;
  assert.equal(tick('idle',10),'Ground Smash');
  assert.ok(model.getObjectByName('HandL').getWorldPosition(new Vector3()).y>3);
  p.giant=false;
  tick('idle',60);
  assert.ok(p.frame.visible && !h.root.visible && p.frame.scale.x===1);
  h.dispose();
});

test('two players can animate the same Hulk asset independently', () => {
  const a=make(), b=make();
  const bone = x=>x.h.motion.model.getObjectByName('HandR');
  assert.notEqual(bone(a),bone(b));
  const before=bone(b).getWorldPosition(new Vector3());
  a.p.smashCharge=.8;
  a.tick('idle',10);
  assert.ok(bone(a).getWorldPosition(new Vector3()).distanceTo(before)>1);
  assert.ok(bone(b).getWorldPosition(new Vector3()).distanceTo(before)<.001);
  a.h.dispose(); b.h.dispose();
});

test('both punches extend the correct fist and release the pose', () => {
  const {p,h,tick}=make();
  const position = side => h.motion.model.getObjectByName('Hand'+side).getWorldPosition(new Vector3());
  for (const hand of [1,-1]) {
    p.punch = {hand,time:0};
    tick('idle',9);
    const fist = position(hand===1?'L':'R'), guard = position(hand===1?'R':'L');
    assert.ok(fist.z>1 && fist.z>guard.z+.45, JSON.stringify({fist,guard}));
    tick('idle',16);
    assert.equal(p.punch,null);
    assert.ok(position('L').z<1 && position('R').z<1);
  }
});
