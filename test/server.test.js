import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server/index.js';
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
