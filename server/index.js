// Online rooms. Everything lives in memory: no database.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { randomInt } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { packFinale } from '../shared/finale.js';
import { createHaunt, stepHaunt, packHaunt } from '../shared/ghosts.js';

const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const CHARS = ['bruno', 'mina', 'gogo', 'tara'];
const ANIMS = ['idle', 'walk', 'run', 'jump', 'fall', 'climb', 'hang', 'tumble', 'dead', 'brace', 'mantle', 'pull'];
// Helps players find each other for voice chat. A TURN relay is optional, for strict networks.
const ICE = [{ urls: (process.env.STUN_URL || 'stun:stun.l.google.com:19302').split(',') }];
if (process.env.TURN_URL) ICE.push({ urls: process.env.TURN_URL.split(','), username: process.env.TURN_USER || '', credential: process.env.TURN_PASSWORD || '' });
export const MAX_PLAYERS = 4;
const MAX_ROOMS = 100, MAX_CLIENTS = 300, IDLE_MS = 45e3; // IDLE: connected but never joined a room

export function startServer(port = 8787) {
  const rooms = new Map();
  let nextId = 1;

  const files = new Map(); // built files never change while the server runs
  const server = http.createServer(async (req, res) => {
    let url;
    try { url = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    if (url === '/health') { res.end('ok'); return; }
    const file = path.join(DIST, url === '/' ? 'index.html' : url);
    if (!file.startsWith(DIST + path.sep)) { res.writeHead(403).end(); return; }
    try {
      let f = files.get(file);
      if (!f) { const raw = await readFile(file), text = ['.html', '.js', '.css', '.svg'].includes(path.extname(file)); f = { raw, zip: text ? gzipSync(raw) : null }; if (process.env.NODE_ENV === 'production') files.set(file, f); }
      const zip = f.zip && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
      res.writeHead(200, {
        'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'x-content-type-options': 'nosniff', vary: 'accept-encoding',
        'cache-control': url.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache', ...(zip && { 'content-encoding': 'gzip' }),
      }).end(zip ? f.zip : f.raw);
    } catch { res.writeHead(404).end('Not found'); }
  });
  const wss = new WebSocketServer({ server, maxPayload: 16384 });

  const send = (ws, m) => { if (ws.readyState === 1 && ws.bufferedAmount < 256e3) ws.send(JSON.stringify(m)); };
  const all = (room, m, except) => { for (const p of room.players.values()) if (p !== except) send(p.ws, m); };
  const card = (p) => ({ id: p.id, name: p.name, char: p.char, slot: p.slot, s: p.s });

  function leave(ws) {
    const { room, player } = ws;
    if (!room) return;
    room.players.delete(player.id); ws.room = ws.player = null; ws.since = Date.now();
    all(room, { t: 'left', id: player.id });
    if (!room.players.size) room.emptySince = Date.now();
  }
  function enter(ws, room, m) {
    const used = new Set([...room.players.values()].map((p) => p.slot));
    let slot = 0; while (used.has(slot)) slot++;
    const name = String(m.name ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 14) || 'Climber';
    const player = { id: nextId++, ws, name, slot, char: CHARS.includes(m.char) ? m.char : CHARS[slot], s: null, helpAt: 0, laughAt: 0 };
    ws.room = room; ws.player = player; ws.since = Date.now();
    all(room, { t: 'joined', p: card(player) });
    room.players.set(player.id, player); room.emptySince = 0;
    send(ws, { t: 'welcome', id: player.id, slot, code: room.code, ice: ICE, players: [...room.players.values()].filter((p) => p !== player).map(card) });
  }
  const handlers = {
    create(ws, m) {
      if (rooms.size >= MAX_ROOMS) return send(ws, { t: 'error', msg: 'The server is full. Try again soon.' });
      leave(ws);
      let code; do { code = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); } while (rooms.has(code));
      const room = { code, players: new Map(), emptySince: 0, haunt: createHaunt(randomInt(1e9)), at: Date.now() };
      rooms.set(code, room); enter(ws, room, m);
    },
    join(ws, m) {
      const room = rooms.get(String(m.code ?? '').toUpperCase());
      if (!room) return send(ws, { t: 'error', msg: 'No room has that code.' });
      if (room !== ws.room && room.players.size >= MAX_PLAYERS) return send(ws, { t: 'error', msg: 'That room already has 4 climbers.' });
      leave(ws); enter(ws, room, m);
    },
    leave,
    s(ws, m) {
      if (!ws.player || !Array.isArray(m.s) || m.s.length !== 9) return;
      const [x, y, z, yaw, anim, light, stamina, noise, look] = m.s;
      if (![x, y, z, yaw, stamina, noise, look].every(Number.isFinite) || Math.abs(x) > 500 || Math.abs(y) > 2000 || Math.abs(z) > 500 || !ANIMS.includes(anim)) return;
      ws.player.s = [x, y, z, yaw, anim, light ? 1 : 0, Math.max(0, Math.min(100, Math.round(stamina))), Math.max(0, Math.min(1, noise)), look];
    },
    laugh(ws) {
      if (!ws.player || Date.now() - ws.player.laughAt < 1200) return;
      ws.player.laughAt = Date.now(); all(ws.room, { t: 'laugh', id: ws.player.id }, ws.player);
    },
    // Voice chat introductions, passed only between players in the same room.
    rtc(ws, m) {
      const you = ws.room?.players.get(m.to), d = m.d; if (!you || you === ws.player || !d || typeof d !== 'object') return;
      const sdp = d.sdp && ['offer', 'answer'].includes(d.sdp.type) && typeof d.sdp.sdp === 'string' ? { type: d.sdp.type, sdp: d.sdp.sdp } : null;
      const ice = d.ice && typeof d.ice.candidate === 'string' ? { candidate: d.ice.candidate, sdpMid: d.ice.sdpMid ?? null, sdpMLineIndex: d.ice.sdpMLineIndex ?? null } : null;
      if (sdp || ice) send(you.ws, { t: 'rtc', from: ws.player.id, d: sdp ? { sdp } : { ice } });
    },
    help(ws, m) {
      const me = ws.player, you = ws.room?.players.get(m.id);
      if (!me?.s || !you?.s || me === you || Date.now() - me.helpAt < 3000) return;
      if (Math.hypot(me.s[0] - you.s[0], me.s[1] - you.s[1], me.s[2] - you.s[2]) > 5) return;
      me.helpAt = Date.now(); all(ws.room, { t: 'help', from: me.id, to: you.id });
    },
  };

  wss.on('connection', (ws) => {
    if (wss.clients.size > MAX_CLIENTS) { ws.close(1013, 'full'); return; }
    ws.alive = true; ws.tokens = 90; ws.since = Date.now();
    ws.on('pong', () => { ws.alive = true; });
    ws.on('error', () => {});
    ws.on('close', () => leave(ws));
    ws.on('message', (raw) => {
      if (--ws.tokens < 0) return; // flooding
      let m; try { m = JSON.parse(raw); } catch { return; }
      if (m && typeof m.t === 'string' && Object.hasOwn(handlers, m.t)) handlers[m.t](ws, m);
    });
  });

  const timers = [
    setInterval(() => {
      const now = Date.now();
      for (const room of rooms.values()) {
        const dt = Math.min(0.2, (now - room.at) / 1000); room.at = now;
        const ps = [...room.players.values()].filter((p) => p.s); if (!ps.length) continue;
        const events = stepHaunt(room.haunt, ps.map(({ id, laughAt, s }) => ({
          id, x: s[0], y: s[1], z: s[2], yaw: s[3], dead: s[4] === 'dead', jumping: s[4] === 'jump', pull: s[4] === 'pull', light: s[5], noise: now - laughAt < 1200 ? 1 : s[7], look: s[8],
        })), dt);
        all(room, { t: 'w', p: ps.map((p) => [p.id, ...p.s]), g: packHaunt(room.haunt), f: packFinale(room.haunt), ...(events.length && { e: events }) });
      }
    }, 66),
    setInterval(() => { for (const ws of wss.clients) ws.tokens = 90; }, 1000),
    setInterval(() => {
      for (const ws of wss.clients) { if (!ws.alive || (!ws.room && Date.now() - ws.since > IDLE_MS)) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
      for (const [code, r] of rooms) if (r.emptySince && Date.now() - r.emptySince > 60e3) rooms.delete(code);
    }, 10e3),
  ];
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, () => ok({
      port: server.address().port, rooms,
      close: () => { timers.forEach(clearInterval); wss.clients.forEach((c) => c.terminate()); wss.close(); return new Promise((r) => server.close(r)); },
    }));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = await startServer(Number(process.env.PORT) || 8787);
  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => s.close().finally(() => process.exit(0)));
  console.log(`Don't Laugh server is running on port ${s.port}`);
}
