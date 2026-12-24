import test from 'node:test';
import assert from 'node:assert/strict';
import { Backpack, MASK } from '../shared/backpack.js';
import { advanceMask, tossMask, withinReach, RETURN_AFTER } from '../shared/mask.js';
import { createPlayer } from '../shared/physics.js';
import { heightAt } from '../shared/world.js';

test('losing the shared mask removes it from the face and slot',()=>{
  const pack=new Backpack();
  pack.toggle(1);
  pack.setMask(false);
  assert.equal(pack.masked,false);
  assert.equal(pack.toggle(1),false);
  pack.setMask(true);
  assert.equal(pack.slots[1],MASK);
  assert.equal(pack.masked,false);
});

test('a missed pass lands, requires a nearby pickup and returns if left behind',()=>{
  const p=createPlayer(), d=tossMask(0,p.x,p.y,p.z,Math.PI);
  assert.equal(advanceMask(d,1,[{id:0,s:[p.x,p.y,p.z]}]),null);
  assert.ok(d.landed);
  assert.equal(withinReach(d,p.x,p.y,p.z),false);
  assert.ok(withinReach(d,d.x,heightAt(d.x,d.z),d.z));
  assert.equal(advanceMask(d,RETURN_AFTER),0);
});

test('a fast pass catches the first living teammate, skipping the thrower and dead players',()=>{
  const a=createPlayer(), b=createPlayer(0,1);
  const d=tossMask(1,a.x,a.y,a.z,Math.atan2(b.x-a.x,b.z-a.z));
  assert.equal(advanceMask(d,.9,[
    {id:1,s:[a.x,a.y,a.z,0,'idle']},
    {id:2,s:[b.x,b.y,b.z,0,'dead']},
    {id:3,s:[b.x,b.y,b.z,0,'walk']},
  ]),3);
  assert.equal(d.landed,false);
});
