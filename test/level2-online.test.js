import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server/index.js';
import { ground } from '../shared/ground.js';
import { heightAt } from '../shared/world.js';
import { ALTAR, BELLS, CAMPS, LAND2, RUNES } from '../shared/rock.js';

function client(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`), log = [], waiting = [];
  ws.on('message', (d) => { const m = JSON.parse(d); log.push(m); for (const w of [...waiting]) if (w.f(m)) { waiting.splice(waiting.indexOf(w), 1); w.ok(m); } });
  return {
    ws, log, open: new Promise((r) => ws.on('open', r)), send: (m) => ws.send(JSON.stringify(m)),
    wait: (t, f = () => true) => new Promise((ok, no) => {
      const g = (m) => m.t === t && f(m), hit = log.find(g); if (hit) return ok(hit);
      const timer = setTimeout(() => no(new Error('timed out waiting for ' + t)), 3000); waiting.push({ f: g, ok: (m) => { clearTimeout(timer); ok(m); } });
    }),
  };
}
const at = (p, more = {}, anim = 'idle') => ({ t: 's', ...more, s: [p.x, p.y, p.z, 0, anim, 0, 100, 0, 0] });
async function pair(t, quest) {
  const srv = await startServer(0, '127.0.0.1'); t.after(() => srv.close()); const a = client(srv.port), b = client(srv.port); await Promise.all([a.open, b.open]);
  a.send({ t: 'create', level: 2, name: 'Ann', quest }); const wa = await a.wait('welcome'); b.send({ t: 'join', code: wa.code, name: 'Bob' }); const wb = await b.wait('welcome');
  return { srv, a, b, wa, wb, room: srv.rooms.get(wa.code) };
}

test('level 2 room: friends share the progress of the creator, and only real finds count', async (t) => {
  const { a, b, wa, wb, room } = await pair(t, { camp: 2, runes: [true, false, 'x'], bells: [3, 3, -1, 9999, 'a'] });
  assert.equal(wb.level, 2); assert.deepEqual(wb.quest, { camp: 2, runes: [true, false, false], mask: false, bells: [3] });
  a.send(at(RUNES[1])); a.send({ t: 'find', k: 'rune', i: 2 }); a.send({ t: 'find', k: 'mask' }); a.send({ t: 'find', k: 'rune', i: 1 });
  assert.deepEqual(await b.wait('found'), { t: 'found', k: 'rune', i: 1, by: wa.id }); assert.deepEqual(room.quest.runes, [true, true, false]);
  b.send(at(RUNES[2])); b.send({ t: 'find', k: 'rune', i: 2 }); await a.wait('found', (m) => m.i === 2);
  const y = LAND2.floorAt(ALTAR.x, LAND2.field.heightAt(ALTAR.x, ALTAR.z) + 6, ALTAR.z, 0, 9); b.send(at({ ...ALTAR, y })); b.send({ t: 'find', k: 'mask' }); await a.wait('found', (m) => m.k === 'mask');
  b.send(at(BELLS[7])); b.send({ t: 'find', k: 'bell', i: 7 }); b.send({ t: 'find', k: 'bell', i: 7 }); await a.wait('found', (m) => m.k === 'bell' && m.i === 7);
  b.send(at(CAMPS[4])); b.send({ t: 'find', k: 'camp', i: 4 }); await a.wait('found', (m) => m.k === 'camp'); assert.equal(room.quest.camp, 4);
  assert.equal(a.log.filter((m) => m.t === 'found').length, 4);
  // One room plays level 1 while the other plays level 2: the ground must not get mixed up.
  assert.equal(ground.wild, false); assert.equal(ground.heightAt(1, 77), heightAt(1, 77));
});

test('level 2 room: lightning and hammer hit the shared ghosts, and friends see them', async (t) => {
  const { a, b, wa, room } = await pair(t, { mask: true }), c = CAMPS[0], pip = room.haunt.pip, p = { x: c.x + 9, y: 0, z: c.z - 9 }; p.y = LAND2.floorAt(p.x, 6, p.z, 0, 20);
  const stand = (o) => a.send(at(p, o)), hold = () => Object.assign(pip, { x: p.x, y: p.y + 0.4, z: p.z - 5, mode: 'stunned', t: -50, hp: 75, launch: null });
  hold(); stand({ thor: 0 }); a.send({ t: 'bolt', x: pip.x, y: pip.y, z: pip.z, power: 1 }); a.send({ t: 'hammer', from: { ...p, y: p.y + 1 }, dir: { x: 0, y: 0, z: -1 } }); stand({ thor: 2 });
  await b.wait('w', (m) => m.p.some((r) => r[0] === wa.id && r[17] === 2)); assert.equal(pip.hp, 75); assert.ok(!b.log.some((m) => m.t === 'bolt' || m.t === 'hammer'));
  stand({ thor: 2 }); a.send({ t: 'hammer', from: { x: p.x, y: p.y + 1.1, z: p.z }, dir: { x: 0, y: 0, z: -1 } }); await b.wait('hammer');
  const e = (await b.wait('w', (m) => m.e?.some((q) => q.e === 'strike'))).e.find((q) => q.e === 'strike'); assert.equal(e.id, wa.id); assert.equal(e.damage, 50);
  hold(); a.send({ t: 'bolt', x: pip.x, y: pip.y, z: pip.z, power: 1 }); assert.equal((await b.wait('bolt')).id, wa.id); const s = await b.wait('smash', (m) => m.events.some((q) => q.e === 'strike')); assert.equal(s.events.find((q) => q.e === 'strike').hp, 0);
  // Climbing friends lean with the rock. Broken numbers are dropped.
  a.send({ ...at(p, { hold: [0, 0, -1, 0, 1, 0] }, 'hang') }); await b.wait('w', (m) => m.p.some((r) => r[18]?.length === 6)); a.send({ ...at(p, { hold: [9, 0, -1, 0, 1, 0] }, 'hang') }); await new Promise((r) => setTimeout(r, 150)); assert.equal(room.players.get(wa.id).hold, null);
});

test('level 2 room: a Thor dive lands on the big mountain and shakes a friend', async (t) => {
  const { a, b, wb } = await pair(t, { mask: true }), c = CAMPS[0], p = { x: c.x + 9, z: c.z - 9 }; p.y = LAND2.floorAt(p.x, 6, p.z, 0, 20);
  b.send(at({ ...p, z: p.z - 2 })); const send = (dy, stamina, o = {}) => a.send({ t: 's', thor: 2, ...o, impact: dy === 0, s: [p.x, p.y + dy, p.z, 0, dy ? 'fall' : 'idle', 0, stamina, 0, 0] });
  send(12, 90); send(5, 55, { diving: true }); send(0, 55); const m = await b.wait('smash'); assert.equal(m.events[0].e, 'smash'); assert.ok(m.events.some((e) => e.e === 'shock' && e.id === wb.id)); await b.wait('bolt');
});
