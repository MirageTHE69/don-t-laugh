// A robot friend for testing online play:  npm run bot -- ROOMCODE
import WebSocket from 'ws';
import { createPlayer, step, animOf } from '../shared/physics.js';
import { pathX, pOf, windAt } from '../shared/world.js';
const [code, secs = 60, url = 'ws://localhost:8787'] = process.argv.slice(2);
const ws = new WebSocket(url); let s, n = 0, resting = false; const got = {};
const quit = (why) => { console.log(why, JSON.stringify(got)); process.exit(); };
ws.on('error', (e) => quit(e.message));
ws.on('open', () => ws.send(JSON.stringify({ t: 'join', code, name: 'Robo', char: 'gogo' })));
ws.on('message', (d) => {
  const m = JSON.parse(d); got[m.t] = (got[m.t] ?? 0) + 1;
  if (m.t === 'error') quit(m.msg);
  if (m.t === 'help' && s) s.stamina = Math.min(100, s.stamina + 50);
  if (m.t === 'welcome') { s = createPlayer(0, m.slot); console.log('joined', m.code, 'with', m.players.map((p) => p.name).join()); setInterval(loop, 1000 / 60); }
});
function loop() {
  if (s.mode === 'ground' && s.stamina < 55) resting = true; if (s.stamina > 96) resting = false;
  const w = windAt(s.z, Date.now()), go = n > 240 && !resting && !(s.mode === 'ground' && (w.warn || w.push)), dx = pathX(pOf(s.z) + 2.5) - s.x, d = Math.hypot(dx, 2.5);
  step(s, { mx: go ? dx / d : 0, mz: go ? -2.5 / d : 0, fwd: go ? 1 : 0, side: 0, climb: true, wind: w.push }, 1 / 60); s.events.length = 0;
  if (n++ % 4 === 0) ws.send(JSON.stringify({ t: 's', s: [s.x, s.y, s.z, s.yaw, animOf(s), 1, s.stamina, animOf(s) === 'climb' ? 0.1 : 0.08, s.yaw] }));
  if (n % 500 === 499) ws.send('{"t":"laugh"}');
}
setTimeout(() => { ws.close(); quit(`left at height ${s && Math.round(s.y)}`); }, secs * 1000);
