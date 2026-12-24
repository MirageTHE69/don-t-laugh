// Online rooms. Everything lives in memory: no database.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { randomInt } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { ground, useGround } from '../shared/ground.js';
import { ground2 } from '../shared/ground2.js';
import { createQuest, find, packQuest } from '../shared/quest2.js';
import { LAND2 } from '../shared/rock.js';
import { BOLT, HAMMER, Thunder, inBolt } from '../shared/thor.js';
import { packFinale } from '../shared/finale.js';
import { startPunch, PUNCH_TIME, smash, CHARGE_MS, POWER_COST, RESET, strike, swingStart, nextCut, recovery, startSwing } from '../shared/combat.js';
import { validPoint } from '../shared/web.js';
import { advanceMask, tossMask, withinReach } from '../shared/mask.js';
import { SWORD, canCarry } from '../shared/backpack.js';
import { createHaunt, stepHaunt, packHaunt } from '../shared/ghosts.js';

const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary' };
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const CHARS = ['bruno', 'mina', 'gogo', 'tara'];
const ANIMS = ['idle', 'walk', 'run', 'jump', 'fall', 'climb', 'hang', 'tumble', 'dead', 'brace', 'mantle', 'pull'];
// Helps players find each other for voice chat. A TURN relay is optional, for strict networks.
const ICE = [{ urls: (process.env.STUN_URL || 'stun:stun.l.google.com:19302').split(',') }];
if (process.env.TURN_URL) ICE.push({ urls: process.env.TURN_URL.split(','), username: process.env.TURN_USER || '', credential: process.env.TURN_PASSWORD || '' });
export const MAX_PLAYERS = 4;
const MAX_ROOMS = 100, MAX_CLIENTS = 300, IDLE_MS = 45e3; // IDLE: connected but never joined a room

export function startServer(port = 8787, host) {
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
  // Ghosts and blows ask the ground of the level this room is playing.
  const within = (room, f) => { if (room?.level !== 2) return f(); useGround(room.ground); try { return f(); } finally { useGround(null); } };
  const ghostsOf = (room) => [room.haunt.pip, ...room.haunt.minis];
  const card = (p) => ({ id: p.id, name: p.name, char: p.char, slot: p.slot, s: p.s });

  function giveMask(room, owner) {
    room.mask = { owner };
    all(room, { t:'mask', mask:room.mask });
  }

  function leave(ws) {
    const { room, player } = ws;
    if (!room) return;
    room.haunt.swings.delete(player.id);
    room.haunt.waves = room.haunt.waves.filter(w => w.id !== player.id);
    room.players.delete(player.id); ws.room = ws.player = null; ws.since = Date.now();
    all(room, { t: 'left', id: player.id });
    if (room.level === 1 && (room.mask.owner === player.id || room.mask.drop?.from === player.id))
      giveMask(room, room.players.keys().next().value);
    if (!room.players.size) room.emptySince = Date.now();
  }
  function enter(ws, room, m) {
    const used = new Set([...room.players.values()].map((p) => p.slot));
    let slot = 0; while (used.has(slot)) slot++;
    const name = String(m.name ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 14) || 'Climber';
    const player = { id: nextId++, ws, name, slot, char: CHARS.includes(m.char) ? m.char : CHARS[slot], s: null, helpAt: 0, laughAt: 0 };
    ws.room = room; ws.player = player; ws.since = Date.now();
    all(room, { t: 'joined', p: card(player) });
    if (!room.players.size) room.mask = { owner:player.id };
    room.players.set(player.id, player); room.emptySince = 0;
    send(ws, { t: 'welcome', level: room.level, ...(room.quest && { quest: packQuest(room.quest) }), mask:room.mask, id: player.id, slot, code: room.code, ice: ICE, players: [...room.players.values()].filter((p) => p !== player).map(card) });
  }
  // Only accept a live actor near the reported hit in this room. Allow for
  // interpolation while the target is moving at reel speed.
  function webTarget(room, p, target) {
    if (!p.anchor || !target || p.s[6] <= 0 || !['idle','walk','run','jump','fall'].includes(p.s[4])) return null;
    const { x, y, z } = p.anchor;
    const near = (a, b, c) => Math.hypot(x-a, y-b, z-c) <= 4 && validPoint({ x:a, y:b, z:c }, ...p.s.slice(0, 3), 1);
    const friend = room.players.get(target.player);
    if (friend && friend !== p && friend.s && friend.s[4] !== 'dead' && near(friend.s[0], friend.s[1]+1, friend.s[2]))
      return { player: friend.id };
    const i = target.ghost;
    if (!Number.isInteger(i) || i < 0) return null;
    const g = i === 0 ? room.haunt.pip : room.haunt.minis[i-1];
    return g && !['sleep','banished','ask'].includes(g.mode) && near(g.x,g.y,g.z) ? { ghost: i } : null;
  }
  function sendSmash(ws, drop = 0) {
    const players = [...ws.room.players.values()].filter(q => q.s).map(({ id, s }) =>
      ({ id, x:s[0], y:s[1], z:s[2], dead:s[4] === 'dead' }));
    const events = smash(ws.room.haunt, players.find(q => q.id === ws.player.id), players, drop);
    if (ws.player.thor) lightning(ws, { x: ws.player.s[0], y: ws.player.s[1], z: ws.player.s[2] }, 1.3, events);
    all(ws.room, {t:'smash', events});
  }

  // Thor's lightning: everybody sees it, and every ghost close to it is hit.
  function lightning(ws, p, power, events = []) {
    ghostsOf(ws.room).forEach((g, i) => { if (inBolt(g, p, BOLT.radius * power)) strike(g, i, ws.player.id, true, p, events, BOLT.damage); });
    all(ws.room, { t: 'bolt', id: ws.player.id, ...p, power }, ws.player);
    return events;
  }

  // Calculate power from airborne snapshots, never a client-supplied damage value.
  function trackDive(ws, m, prev) {
    const p = ws.player, [x,y,z,,anim] = p.s;
    const now = Date.now();
    const paid = prev?.[6] >= POWER_COST && prev[6] - p.s[6] >= POWER_COST - 1;
    if (now - p.webAt > 600) { p.peak = null; p.diving = false; }
    const heavy = p.giant || p.thor > 1;
    if (heavy && ['jump','fall'].includes(anim)) {
      p.peak = Math.max(p.peak ?? y, y);
      p.diving = m.diving === true && (p.diving || paid);
      return;
    }
    if (heavy && m.impact === true && p.peak != null && (p.diving || paid) &&
        ['idle','walk','run','brace'].includes(anim) && Math.abs(y-ground.heightAt(x,z,y)) < .45 &&
        now - (p.smashAt || 0) >= 400) {
      p.smashAt = now;
      sendSmash(ws, p.peak-y);
    }
    p.peak = null; p.diving = false;
  }
  const handlers = {
    create(ws, m) {
      if (rooms.size >= MAX_ROOMS) return send(ws, { t: 'error', msg: 'The server is full. Try again soon.' });
      leave(ws);
      let code; do { code = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); } while (rooms.has(code));
      const room = { code, level: m.level === 2 ? 2 : 1, players: new Map(), emptySince: 0, at: Date.now() };
      if (room.level === 2) {
        room.quest = createQuest(m.quest);
        room.ground = ground2(() => { const l = [...room.players.values()].filter(p => p.s).map(({ s }) => ({ x: s[0], y: s[1], z: s[2] })); return l.length ? l : [LAND2.camps[room.quest.camp]]; });
      }
      room.haunt = within(room, () => createHaunt(randomInt(1e9)));
      rooms.set(code, room); enter(ws, room, m);
    },
    join(ws, m) {
      const room = rooms.get(String(m.code ?? '').toUpperCase());
      if (!room) return send(ws, { t: 'error', msg: 'No room has that code.' });
      if (room !== ws.room && room.players.size >= MAX_PLAYERS) return send(ws, { t: 'error', msg: 'That room already has 4 climbers.' });
      leave(ws); enter(ws, room, m);
    },
    leave,
    mask(ws, m) {
      const {room,player:p}=ws;
      if (!p?.s || room.level === 2 || p.giant || !canCarry(p.s[4]) || room.haunt.final.stage!=='ring') return;
      const {owner,drop}=room.mask;
      if (m.action==='take' && drop?.landed && withinReach(drop,p.s[0],p.s[1],p.s[2])) {
        giveMask(room,p.id);
      } else if (m.action==='throw' && owner===p.id && Number.isFinite(m.yaw)) {
        p.masked=false;
        p.anchor=p.target=null;
        room.mask={drop:tossMask(p.id,p.s[0],p.s[1],p.s[2],m.yaw)};
        all(room,{t:'mask',mask:room.mask});
      }
    },
    s(ws, m) {
      if (!ws.player || !Array.isArray(m.s) || m.s.length !== 9) return;
      const [x, y, z, yaw, anim, light, stamina, noise, look] = m.s;
      if (![x, y, z, yaw, stamina, noise, look].every(Number.isFinite) || Math.abs(x) > 500 || Math.abs(y) > 2000 || Math.abs(z) > (ws.room.level === 2 ? 900 : 500) || !ANIMS.includes(anim)) return;
      const previous = ws.player.s;
      ws.player.s = [x, y, z, yaw, anim, light ? 1 : 0, Math.max(0, Math.min(100, Math.round(stamina))), Math.max(0, Math.min(1, noise)), look];
      const giant = m.giant === true && anim !== 'dead';
      if (giant !== !!ws.player.giant) ws.player.charging = null;
      ws.player.giant = giant;
      // Level 2 only: 1 the armour is coming, 2 you are Thor, 3 the hammer pulls you through the air.
      const thor = ws.room.level === 2 && !giant && anim !== 'dead' && [1, 2, 3].includes(m.thor) ? m.thor : 0;
      if (!thor && ws.player.thor) { ws.player.charging = null; ws.player.thunder = null; }
      ws.player.thor = thor;
      ws.player.hold = ws.room.level === 2 && ['climb','hang'].includes(anim) && Array.isArray(m.hold) && m.hold.length === 6 && m.hold.every(v => Number.isFinite(v) && Math.abs(v) <= 1.01) ? m.hold : null;
      ws.player.masked = !giant && !thor && m.masked === true && (ws.room.level === 2 || ws.room.mask.owner === ws.player.id);
      const a = m.anchor;
      ws.player.anchor = ws.player.masked && validPoint(a, x, y, z, 1)
        ? { x: a.x, y: a.y, z: a.z } : null;
      ws.player.target = webTarget(ws.room, ws.player, m.target);
      trackDive(ws, m, previous);
      ws.player.webAt = Date.now();
      if (!ws.player.target && (m.target || !['jump', 'fall'].includes(anim))) ws.player.anchor = null;
      if (!giant && ws.player.anchor === null && m.item === SWORD && canCarry(anim)) ws.player.s.push(SWORD);
      else {
        if (!giant || !['idle','walk','run'].includes(anim) || !ws.room.haunt.swings.get(ws.player.id)?.hand)
          ws.room.haunt.swings.delete(ws.player.id);
        ws.player.stage = -1;
        if (!(giant || thor > 1) || !['idle','walk','run'].includes(anim)) ws.player.charging = null;
      }
    },
    charge(ws, m) {
      const p = ws.player;
      if (!p) return;
      if (!m.active) p.charging = null;
      else if ((p.s?.[9] === SWORD || ((p.giant || p.thor > 1) && ['idle','walk','run'].includes(p.s[4]))) && (p.thor || p.s[6] >= POWER_COST) && ws.room.haunt.final.stage === 'ring')
        p.charging = Date.now();
    },
    smash(ws) {
      const p = ws.player, now = Date.now();
      if (!p?.giant || !p.charging || p.s[6] < POWER_COST || ws.room.haunt.final.stage !== 'ring') return;
      const held = now - p.charging;
      if (held < CHARGE_MS - 90 || held > CHARGE_MS + 1500 || now - (p.smashAt || 0) < 1100) return;
      p.charging = null; p.smashAt = now; p.s[6] -= POWER_COST;
      sendSmash(ws);
    },
    punch(ws, m) {
      const p = ws.player, now = Date.now();
      if (!p?.giant || p.charging || !['idle','walk','run'].includes(p.s[4]) ||
          now - (p.punchAt || 0) < PUNCH_TIME*1000 - 45 || now - (p.smashAt || 0) < 400) return;
      const hand = m.hand === -1 ? -1 : 1;
      if (!startPunch(ws.room.haunt, p.id, hand, Math.min(.2, (now-ws.room.at)/1000))) return;
      p.punchAt = now;
      all(ws.room, { t:'punch', id:p.id, hand }, p);
    },
    attack(ws, m) {
      const p = ws.player;
      const now = Date.now();
      const gap = (now - (p?.attackAt ?? 0)) / 1000;
      if (p?.s?.[9] !== SWORD || gap < recovery(p.stage) - swingStart(p.stage) - .055) return;
      // Allow a little jitter at both ends of the input window.
      const next = gap <= RESET + .1 ? nextCut(p.stage) : 0;
      const held = p.charging == null ? 0 : now - p.charging;
      p.charging = null;
      let stage = m.stage === next ? next : 0;
      if (m.stage === 2) {
        if (held < CHARGE_MS - 90 || held > CHARGE_MS + 1500 || p.s[6] < POWER_COST) return;
        stage = 2;
      }
      if (!startSwing(ws.room.haunt, p.id, Math.min(.2, (now - ws.room.at) / 1000), stage)) return;
      if (stage === 2) p.s[6] -= POWER_COST;
      p.attackAt = now;
      p.stage = stage;
      all(ws.room, { t: 'attack', id: p.id, stage }, p);
    },
    // ---------- Level 2 ----------
    bolt(ws, m) {
      const p = ws.player, now = Date.now();
      if (!p?.thor || ![m.x, m.y, m.z, m.power].every(Number.isFinite) || now - (p.boltAt || 0) < 600 ||
          Math.hypot(m.x - p.s[0], m.y - p.s[1], m.z - p.s[2]) > BOLT.range + 15) return;
      p.boltAt = now; p.charging = null;
      const e = lightning(ws, { x: m.x, y: m.y, z: m.z }, Math.max(.5, Math.min(1.5, m.power)));
      if (e.length) all(ws.room, { t: 'smash', events: e });
    },
    hammer(ws, m) {
      const p = ws.player, { from, dir } = m;
      if (!(p?.thor > 1) || ![from, dir].every(v => v && [v.x, v.y, v.z].every(Number.isFinite)) || !(Math.hypot(dir.x, dir.y, dir.z) > .1) ||
          Math.hypot(from.x - p.s[0], from.y - p.s[1], from.z - p.s[2]) > 6) return;
      p.thunder ??= Object.assign(new Thunder(), { owned: true, on: true });
      if (!p.thunder.throwHammer(from, dir)) return;
      all(ws.room, { t: 'hammer', id: p.id, from: { x: from.x, y: from.y, z: from.z }, dir: { x: dir.x, y: dir.y, z: dir.z } }, p);
    },
    find(ws, m) {
      const { room, player: p } = ws, now = Date.now();
      if (!room?.quest || !p.s) return;
      if (m.k === 'ring') { if (now - (room.rungAt || 0) < 4000) return; }
      if (!find(room.quest, { x: p.s[0], y: p.s[1], z: p.s[2] }, m.k, m.i)) return;
      if (m.k === 'ring') room.rungAt = now;
      all(room, { t: 'found', k: m.k, i: m.i, by: p.id }, p);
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
      if (m && typeof m.t === 'string' && Object.hasOwn(handlers, m.t)) within(ws.room, () => handlers[m.t](ws, m));
    });
  });

  const timers = [
    setInterval(() => {
      const now = Date.now();
      for (const room of rooms.values()) {
        const dt = Math.min(0.2, (now - room.at) / 1000); room.at = now;
        const ps = [...room.players.values()].filter((p) => p.s); if (!ps.length) continue;
        const drop=room.mask.drop;
        if (drop) {
          const landed=drop.landed;
          const receiver=advanceMask(drop,dt,ps);
          if (receiver!=null) giveMask(room,receiver);
          else if (!landed && drop.landed) all(room,{t:'mask',mask:room.mask});
        }
        for (const p of ps) {
          if (!p.target) continue;
          if (now - p.webAt > 250 || !within(room, () => webTarget(room, p, p.target))) p.target = p.anchor = null;
        }
        const events = within(room, () => stepHaunt(room.haunt, ps.map(({ id, laughAt, s, target, giant }) => ({
          ghost: target?.ghost,
          id, giant: giant && ['idle','walk','run'].includes(s[4]), armed: s[9] === SWORD, x: s[0], y: s[1], z: s[2], yaw: s[3], dead: s[4] === 'dead', jumping: s[4] === 'jump', pull: s[4] === 'pull', light: s[5], noise: now - laughAt < 1200 ? 1 : s[7], look: s[8],
        })), dt));
        for (const p of ps) if (p.thunder?.hammer) {
          p.thunder.events.length = 0;
          const h = p.thunder.hammer, hit = p.thunder.stepHammer(dt, { x: p.s[0], y: p.s[1] + 1.1, z: p.s[2] }, LAND2.cast, ghostsOf(room));
          within(room, () => { for (const i of hit) strike(ghostsOf(room)[i], i, p.id, true, { x: h.x - h.dx * 2, y: h.y - 1, z: h.z - h.dz * 2 }, events, HAMMER.damage); });
        }
        all(room, { t: 'w', p: ps.map(p => {
          if (p.charging && (now - p.charging > CHARGE_MS + 1500 || (!p.thor && p.s[6] < POWER_COST) || room.haunt.final.stage !== 'ring')) p.charging = null;
          const row = [p.id, ...p.s];
          if (p.charging) row[11] = Math.min(1, (now - p.charging) / CHARGE_MS);
          if (p.masked) { row[12] = true; row[13] = p.anchor; }
          if (p.target?.player) row[14] = p.target.player;
          if (p.giant) row[15] = true;
          if (p.diving) row[16] = true;
          if (p.thor) row[17] = p.thor;
          if (p.hold) row[18] = p.hold;
          return row;
        }), g: packHaunt(room.haunt), f: packFinale(room.haunt), ...(events.length && { e: events }) });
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
    server.listen(port, host, () => ok({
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
