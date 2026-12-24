import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server/index.js';
import { CHARGE_MS } from '../shared/combat.js';
import { BELL } from '../shared/world.js';

function client(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`), log = [], waiting = [];
  ws.on('message', (d) => { const m = JSON.parse(d); log.push(m); for (const w of [...waiting]) if (w.f(m)) { waiting.splice(waiting.indexOf(w), 1); w.ok(m); } });
  return {
    ws, log, open: new Promise((r) => ws.on('open', r)), send: (m) => ws.send(JSON.stringify(m)),
    wait: (t, f = () => true) => new Promise((ok, no) => {
      const g = (m) => m.t === t && f(m), hit = log.find(g); if (hit) return ok(hit);
      const timer = setTimeout(() => no(new Error('timed out waiting for ' + t)), 2000);
      waiting.push({ f: g, ok: (m) => { clearTimeout(timer); ok(m); } });
    }),
  };
}
test('online rooms', async (t) => {
  const srv = await startServer(0); t.after(() => srv.close());
  const a = client(srv.port), b = client(srv.port); await Promise.all([a.open, b.open]);
  a.send({ t: 'create', name: 'Ann', char: 'mina' });
  const w = await a.wait('welcome'); assert.match(w.code, /^[A-Z]{5}$/);
  b.send({ t: 'join', code: 'ZZZZ1', name: 'Bob' }); await b.wait('error');
  b.send({ t: 'join', code: w.code.toLowerCase(), name: 'Bob', char: 'gogo' });
  const wb = await b.wait('welcome'); assert.equal(wb.players[0].name, 'Ann');
  assert.equal((await a.wait('joined')).p.name, 'Bob');

  const at = (x, z, anim = 'idle') => ({ t: 's', s: [x, BELL.y, z, 0, anim, 1, 80, 0, 0] });
  a.send(at(BELL.x, BELL.z, 'pull')); b.send(at(BELL.x, BELL.z + 60));
  await a.wait('w', (m) => m.p.length === 2);
  // The bell only moves when everybody is there.
  const wt = (await a.wait('w', (m) => m.e?.some((e) => e.e === 'wait'))).e.find((e) => e.e === 'wait'); assert.deepEqual(wt, { e: 'wait', here: 1, need: 2 });
  b.send(at(BELL.x + 2, BELL.z)); a.send({ t: 'help', id: wb.id }); assert.equal((await b.wait('help')).to, wb.id);
  await b.wait('w', (m) => m.f?.[0] === 'ring' && m.f[2] > 0.05);

  const seen = await a.wait('w', (m) => m.g?.length === 9); assert.equal(typeof seen.g[0][4], 'string');
  // Laughing online brings Pip to that player.
  a.send({ t: 's', s: [0, 30, -20, 0, 'idle', 0, 80, 1, 0] }); b.send({ t: 's', s: [0, 30, -22, 0, 'idle', 0, 80, 0, 0] });
  await a.wait('w', (m) => m.e?.some((e) => e.e === 'wake'));

  b.send({ t: 's', s: [1e9, 0, 0, 0, 'idle', 1, 1, 0, 0] }); b.ws.send('not json'); b.send({ t: 'constructor' }); b.send(null);
  const extra = [client(srv.port), client(srv.port), client(srv.port)]; await Promise.all(extra.map((c) => c.open));
  extra[0].send({ t: 'join', code: w.code }); extra[1].send({ t: 'join', code: w.code });
  await Promise.all([extra[0].wait('welcome'), extra[1].wait('welcome')]);
  extra[2].send({ t: 'join', code: w.code }); assert.match((await extra[2].wait('error')).msg, /4 climbers/);
  // Voice introductions reach one roommate only, and nobody outside the room.
  const out = client(srv.port); await out.open; out.send({ t: 'create', name: 'Out' }); const wo = await out.wait('welcome'); assert.ok(wo.ice.length);
  a.send({ t: 'rtc', to: wo.id, d: { sdp: { type: 'offer', sdp: 'x' } } }); a.send({ t: 'rtc', to: wb.id, d: { evil: 1 } }); a.send({ t: 'rtc', to: wb.id, d: { sdp: { type: 'offer', sdp: 'v'.repeat(4000) } } });
  const r = await b.wait('rtc'); assert.equal(r.from, w.id); assert.equal(r.d.sdp.sdp.length, 4000);
  for (const c of [out, extra[0]]) assert.ok(!c.log.some((m) => m.t === 'rtc'));

  b.ws.close(); assert.equal((await a.wait('left')).id, wb.id);
});

test('room snapshots carry only valid, currently equipped swords', async t => {
  const srv = await startServer(0, '127.0.0.1');
  t.after(() => srv.close());
  const a = client(srv.port), b = client(srv.port);
  await Promise.all([a.open, b.open]);
  a.send({ t: 'create', name: 'Player', char: 'bruno' });
  const { code, id } = await a.wait('welcome');
  b.send({ t: 'join', name: 'Observer', code });
  await b.wait('welcome');
  for (const [i, anim, item, expected] of [
    [1, 'idle', 'summit-bell', 'summit-bell'],
    [2, 'walk', null, undefined],
    [3, 'climb', 'summit-bell', undefined],
    [4, 'idle', 'unknown', undefined],
    [5, 'run', 'summit-bell', 'summit-bell'],
  ]) {
    a.send({ t: 's', s: [i, 0, 0, 0, anim, 1, 100, 0, 0], item });
    const snap = await b.wait('w', m => m.p.some(row => row[0] === id && row[1] === i));
    assert.equal(snap.p.find(row => row[0] === id)[10], expected);
    if (i === 3) a.send({ t: 'attack' });
    if (i === 5) {
      assert.ok(!b.log.some(m => m.t === 'attack'));
      a.send({ t: 'attack' });
      assert.equal((await b.wait('attack')).id, id);
    }
  }
});

test('room resolves a sword hit once and broadcasts the same damage to both players', async t => {
  const srv = await startServer(0, '127.0.0.1');
  t.after(() => srv.close());
  const a = client(srv.port), b = client(srv.port);
  await Promise.all([a.open, b.open]);
  a.send({ t: 'create' });
  const { code, id } = await a.wait('welcome');
  b.send({ t: 'join', code });
  await b.wait('welcome');
  const { CAMPFIRES } = await import('../shared/world.js');
  const { x, y, z } = CAMPFIRES[0];
  const pip = srv.rooms.get(code).haunt.pip;
  Object.assign(pip, { x, y: y + .5, z: z + 1.3, mode: 'stunned' });
  a.send({ t: 's', s: [x, y, z, 0, 'idle', 0, 100, 0, 0], item: 'summit-bell' });
  // A client cannot skip the hold or force the damage value.
  a.send({ t: 'charge', active: true });
  a.send({ t: 'attack', stage: 2, damage: 999 });
  a.send({ t: 'attack' });
  const strike = m => m.e?.some(e => e.e === 'strike');
  for (const c of [a, b]) {
    const event = (await c.wait('w', strike)).e.find(e => e.e === 'strike');
    assert.equal(event.id, id);
    assert.equal(event.hp, 50);
    assert.equal(event.damage, 25);
  }
  assert.equal(b.log.filter(m => m.t === 'attack').length, 1);
  assert.equal((await b.wait('attack')).stage, 0);
  const room = srv.rooms.get(code);
  for (const stage of [1, 2]) {
    if (stage === 2) {
      a.send({ t: 'charge', active: true });
      await b.wait('w', m => m.p.some(row => row[0] === id && row[11] > 0));
      room.players.get(id).charging = Date.now() - CHARGE_MS;
    }
    // Move the server clock for this player into the next link window.
    room.players.get(id).attackAt = Date.now() - 510;
    a.send({ t: 'attack', stage });
    await b.wait('attack', m => m.stage === stage);
    assert.equal(room.haunt.swings.get(id).stage, stage);
    for (const client of [a, b]) {
      const hit = await client.wait('w', m => m.e?.some(e => e.e === 'strike' && e.hp === 50 - stage * 25));
      const strike = hit.e.find(e => e.e === 'strike');
      assert.equal(strike.damage, stage === 2 ? 50 : 25);
      assert.equal(strike.finisher, stage === 2);
      if (stage === 2) assert.equal(hit.p.find(row => row[0] === id)[7], 65);
      if (stage === 2) {
        const moved = await client.wait('w', m => m.g[0][6] > 0);
        assert.ok(moved.g[0][2] > z + 1.3);
      }
    }
  }
  assert.deepEqual(b.log.filter(m => m.t === 'attack').map(m => m.stage), [0, 1, 2]);
  const wave = async c => (await c.wait('w', m => m.e?.some(e => e.e === 'wave'))).e.find(e => e.e === 'wave');
  const [local, remote] = await Promise.all([wave(a), wave(b)]);
  assert.deepEqual(local, remote);
  assert.equal(remote.path.range, 12);
  assert.equal(remote.id, id);
  // Arbitrary mesh hits are sent as bounded coordinates, never world indices.
  for (const [i, anchor] of [{ x: x + 4.75, y: y + 2.35, z }, 2, { x: x + 80, y, z }].entries()) {
    a.send({ t: 's', masked: true, anchor, s: [x + i, y, z, 0, 'jump', 1, 65, 0, 0] });
    const snapshot = await b.wait('w', m => m.p.some(row => row[0] === id && row[1] === x+i && row[5] === 'jump'));
    const row = snapshot.p.find(row => row[0] === id);
    assert.equal(row[12], true);
    assert.deepEqual(row[13], i === 0 ? anchor : null);
  }
});

test('room routes a grounded web only to a nearby teammate at the hit and expires stale pulls', async t => {
  const srv = await startServer(0, '127.0.0.1');
  t.after(() => srv.close());
  const a = client(srv.port), b = client(srv.port);
  await Promise.all([a.open, b.open]);
  a.send({ t: 'create' });
  const w = await a.wait('welcome');
  b.send({ t: 'join', code: w.code });
  const { id } = await b.wait('welcome');
  const at = x => ({ t: 's', s: [x, 5, 60, 0, 'idle', 0, 90, 0, 0] });
  b.send(at(10));
  await a.wait('w', m => m.p.some(row => row[0] === id));
  const cast = { ...at(0), masked: true, target: { player: id }, anchor: { x: 10, y: 6, z: 60 } };
  const row = m => m.p.find(r => r[0] === w.id);
  a.send({ ...cast, anchor: { x: 20, y: 6, z: 60 } });
  await b.wait('w', m => row(m)?.[13] === null && !row(m)[14]);
  a.send(cast);
  await b.wait('w', m => row(m)?.[14] === id);
  b.log.length = 0;
  await b.wait('w', m => row(m)?.[13] === null && !row(m)[14]);
});

test('room enforces the ground smash charge and sends the same hit to both players', async t => {
  const srv = await startServer(0,'127.0.0.1');
  t.after(() => srv.close());
  const a = client(srv.port), b = client(srv.port);
  await Promise.all([a.open,b.open]);
  a.send({t:'create'});
  const w = await a.wait('welcome');
  b.send({t:'join',code:w.code});
  const friend = await b.wait('welcome');
  const room = srv.rooms.get(w.code);
  const state = (x, giant) => ({t:'s', giant, s:[x, .6, 77, 0, 'idle', 0, 90, 0, 0]});
  b.send(state(2,false)); a.send(state(1,true));
  await b.wait('w',m=>m.p.length===2 && m.p.some(r=>r[0]===w.id && r[15]));
  a.send({t:'charge',active:true}); a.send({t:'smash'});
  await b.wait('w',m=>m.p.some(r=>r[0]===w.id && r[11]>0));
  assert.ok(!b.log.some(m=>m.t==='smash'));
  room.players.get(w.id).charging = Date.now()-CHARGE_MS;
  a.send(state(1,true)); a.send({t:'smash'});
  const result = await b.wait('smash');
  assert.deepEqual(result,await a.wait('smash'));
  assert.ok(result.events.some(e=>e.e==='shock' && e.id===friend.id));
  assert.equal(room.players.get(w.id).s[6],55);
});

test('online dive uses the observed peak and requires a paid landing', async t => {
  const srv = await startServer(0,'127.0.0.1');
  t.after(() => srv.close());
  const a = client(srv.port);
  await a.open;
  a.send({t:'create'});
  await a.wait('welcome');
  const {heightAt}=await import('../shared/world.js');
  const h=heightAt(1,77);
  const send=(dy,stamina,diving=false)=>a.send({t:'s',giant:true,diving,impact:dy===0,
    s:[1,h+dy,77,0,dy?'fall':'idle',0,stamina,0,0]});
  send(12,90);
  send(0,90);
  await a.wait('w',m=>m.p[0][5]==='idle');
  assert.ok(!a.log.some(m=>m.t==='smash'));
  send(6,90);
  send(3,55,true);
  send(0,55);
  const result = await a.wait('smash');
  assert.equal(result.events[0].radius,8);
  assert.equal(result.events[0].power,.5);
});

test('room broadcasts grounded punches at zero stamina and rejects rapid repeats', async t => {
  const srv = await startServer(0,'127.0.0.1');
  t.after(() => srv.close());
  const a = client(srv.port), b = client(srv.port);
  await Promise.all([a.open,b.open]);
  a.send({t:'create'});
  const w = await a.wait('welcome');
  b.send({t:'join',code:w.code});
  await b.wait('welcome');
  const state = {t:'s', giant:true, s:[1,.6,77,0,'idle',0,0,0,0]};
  a.send({...state,giant:false});
  a.send({t:'punch',hand:-1});
  a.send(state);
  a.send({t:'punch',hand:1});
  a.send(state);
  a.send({t:'punch',hand:-1});
  assert.deepEqual(await b.wait('punch'),{t:'punch',id:w.id,hand:1});
  await b.wait('w',m=>m.p.some(r=>r[0]===w.id && r[15]));
  assert.equal(b.log.filter(m=>m.t==='punch').length,1);
  assert.equal(srv.rooms.get(w.code).players.get(w.id).s[6],0);
});

test('shared mask passes once, blocks stale webs, and recovers on disconnect', async t => {
  const srv=await startServer(0,'127.0.0.1');
  t.after(()=>srv.close());
  const a=client(srv.port), b=client(srv.port);
  await Promise.all([a.open,b.open]);
  a.send({t:'create'});
  const w=await a.wait('welcome');
  b.send({t:'join',code:w.code});
  const friend=await b.wait('welcome');
  assert.equal(friend.mask.owner,w.id);
  const {createPlayer}=await import('../shared/physics.js');
  const host=createPlayer(), guest=createPlayer(0,1);
  const state=p=>({t:'s',masked:true,s:[p.x,p.y,p.z,0,'idle',0,90,0,0]});
  a.send(state(host)); b.send(state(guest));
  const first=await b.wait('w',m=>m.p.length===2);
  assert.ok(first.p.find(r=>r[0]===w.id)[12]);
  assert.ok(!first.p.find(r=>r[0]===friend.id)[12]);
  b.send({t:'mask',action:'throw',yaw:0});
  a.send({t:'mask',action:'throw',yaw:Math.atan2(guest.x-host.x,guest.z-host.z)});
  const flight=await b.wait('mask');
  assert.equal(flight.mask.drop.from,w.id);
  await a.wait('mask',m=>m.mask.owner===friend.id);
  a.log.length=0;
  a.send(state(host)); b.send(state(guest));
  await a.wait('w',m=>m.p.some(r=>r[0]===friend.id && r[12]) && !m.p.find(r=>r[0]===w.id)[12]);
  b.send({t:'mask',action:'throw',yaw:Math.PI});
  const {mask:{drop}}=await a.wait('mask',m=>m.mask.drop?.landed);
  a.send({t:'mask',action:'take'});
  a.send(state({...host,x:drop.x,y:drop.y-.36,z:drop.z}));
  await a.wait('w',m=>m.p.some(r=>r[0]===w.id && r[3]===drop.z));
  assert.ok(srv.rooms.get(w.code).mask.drop);
  a.send({t:'mask',action:'take'});
  await b.wait('mask',m=>m.mask.owner===w.id);
  b.log.length=0;
  a.ws.close();
  await b.wait('mask',m=>m.mask.owner===friend.id);
});
