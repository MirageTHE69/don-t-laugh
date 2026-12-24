import test from 'node:test';
import assert from 'node:assert/strict';
import { Backpack } from '../shared/backpack.js';
import { createPlayer, step, shock } from '../shared/physics.js';
import { createHaunt } from '../shared/ghosts.js';
import { smash, startPunch, resolveSwings, advanceLaunch } from '../shared/combat.js';

test('turning into Hulk packs the mask and sword until changed back', () => {
  const bag = new Backpack();
  bag.toggle(0); bag.toggle(1); bag.toggle(2);
  assert.ok(bag.giant && !bag.masked && !bag.equipped);
  assert.equal(bag.toggle(1), false);
  assert.equal(bag.toggle(0), false);
  bag.toggle(2);
  assert.ok(!bag.giant && bag.toggle(1) && bag.toggle(0));
});

test('Hulk jumps higher and farther with a safe landing', () => {
  function leap(giant) {
    const p = createPlayer(), start = p.z;
    p.giant = giant;
    let peak = p.y;
    for (let i=0; i<150; i++) {
      step(p,{mx:0,mz:-1,jump:i===0,hold:true},1/60);
      peak = Math.max(p.y,peak);
      if (p.mode === 'ground') break;
    }
    assert.equal(p.health,100);
    assert.equal(p.mode,'ground');
    return {peak, distance:start-p.z};
  }
  const a = leap(false), b = leap(true);
  assert.ok(b.peak > a.peak+2 && b.distance > a.distance*2);
});

test('smash launches nearby ghosts and teammates once, excluding the caster and distant targets', () => {
  const h = createHaunt(), p = {...createPlayer(), id:1};
  Object.assign(h.pip, {x:p.x, y:p.y+1, z:p.z-2, mode:'watch'});
  const q = {...p, x:p.x+1, id:2};
  const events = smash(h,p,[p,q,{...q,id:3,x:p.x+7},{...q,id:4,dead:true}]);
  assert.equal(h.pip.hp,25);
  assert.ok(h.pip.launch);
  assert.deepEqual(events.filter(e=>e.e==='shock').map(e=>e.id), [2]);
  shock(q,p.x,p.z);
  assert.ok(q.vx>0 && q.vy>0 && q.health===75);
  h.final.stage='ask';
  assert.deepEqual(smash(h,p,[q]),[]);
});

test('a committed aerial smash spends stamina once, preserves peak height and prevents fall damage', () => {
  const s = createPlayer(), ground = s.y;
  Object.assign(s, {giant:true, mode:'air', y:ground+15});
  const tick = dive => step(s,{mx:0,mz:0,dive},1/60);
  for (let i=0;i<24;i++) tick(false);
  for (let i=0;i<8;i++) tick(true);
  assert.ok(s.diving && s.vy < -28);
  for (let i=0;i<35;i++) tick(false);
  assert.equal(s.mode,'ground');
  assert.equal(s.health,100);
  assert.equal(s.stamina,65);
  assert.equal(s.events.filter(e=>e==='diveImpact').length,1);
  assert.ok(Math.abs(s.impactDrop-15)<.01);
});

test('a tap, ordinary jump or low stamina cannot start a dive', () => {
  for (const [giant,stamina,frames] of [[true,80,3],[false,80,12],[true,34,12]]) {
    const s = createPlayer();
    Object.assign(s,{giant,stamina,mode:'air',y:s.y+5});
    for(let i=0;i<15;i++) step(s,{mx:0,mz:0,dive:i<frames},1/60);
    assert.ok(!s.diving && !s.events.includes('dive'));
  }
});

test('a higher drop increases radius and damage up to the 12 metre limit', () => {
  const p = {...createPlayer(),id:1};
  for(const [drop,radius,damage] of [[0,6,50],[6,8,75],[12,10,100],[50,10,100]]) {
    const h=createHaunt();
    Object.assign(h.pip,{x:p.x,y:p.y+1,z:p.z-2,mode:'watch'});
    const result=smash(h,p,[],drop);
    assert.equal(result[0].radius,radius);
    assert.equal(result.find(e=>e.e==='strike').damage,damage);
  }
});

test('giant can grab a real village cliff and climb upward', async () => {
  const {heightAt,zOf}=await import('../shared/world.js');
  const p=createPlayer();
  Object.assign(p,{giant:true,x:0,z:zOf(41),y:heightAt(0,zOf(41))});
  const climb=()=>step(p,{mx:0,mz:-1,climb:true,fwd:1,side:0},1/60);
  const start = p.y, modes = new Set();
  for(let i=0;i<240;i++) { climb(); modes.add(p.mode); }
  assert.ok(modes.has('climb'));
  assert.ok(p.giant && p.y>start+2);
});

test('a punch connects once in front, launches the ghost and cancels on exit', () => {
  const p = {...createPlayer(),id:1,giant:true,yaw:Math.PI};
  const h = createHaunt(), events=[];
  Object.assign(h.pip,{x:p.x,y:p.y+1,z:p.z-2,mode:'watch'});
  const z=h.pip.z, y=h.pip.y;
  startPunch(h,1,1);
  resolveSwings(h,[p],.1,events);
  assert.equal(events.length,0);
  resolveSwings(h,[p],.08,events);
  resolveSwings(h,[p],.2,events);
  assert.equal(events.length,1);
  assert.ok(events[0].punch && h.pip.hp===50);
  advanceLaunch(h.pip,.25);
  assert.ok(h.pip.y>y+1 && h.pip.z<z-2);
  advanceLaunch(h.pip,.25);
  h.pip.z=z;
  startPunch(h,1,-1);
  resolveSwings(h,[{...p,yaw:0}],.2,events);
  startPunch(h,1,-1);
  resolveSwings(h,[{...p,giant:false}],.2,events);
  assert.equal(events.length,1);
});
