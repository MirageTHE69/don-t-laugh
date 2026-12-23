// Pip and the little ghosts. The server runs this for online rooms; the game runs it when you climb alone.
import { heightAt, makeRng, CAMPFIRES, zOf, pOf, pathX, inCave, icicles } from './world.js';
import { createFinale, stepFinale } from './finale.js';

export const ICE_FALL = 1.25; // seconds from the first crack to the ground
export const HEARING = 42; // metres at full noise
const LIGHT_RANGE = 9, LIGHT_CONE = Math.cos(0.5);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const isSafe = (p) => CAMPFIRES.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 6 && Math.abs(c.y - p.y) < 4);

export function createHaunt(seed = 1) {
  const rng = makeRng(seed);
  const at = (p, x) => ({ x, z: zOf(p), y: heightAt(x, zOf(p)) + 1 });
  return {
    rng, time: 0, final: createFinale(makeRng(seed + 77)),
    pip: { ...at(70, 0), yaw: 0, mode: 'sleep', t: 0, target: 0, cool: 0, quiet: 0, angle: rng() * 6.28, point: null },
    ice: icicles.map(() => ({ mode: 'hang', t: 0 })),
    minis: [30, 54, 78, 106, 137, 152, 196, 224].map((p) => { const h = at(p, pathX(p) + (rng() - 0.5) * (p > 125 && p < 215 ? 3 : 24)); return { ...h, home: h, yaw: 0, mode: 'drift', t: 0, target: 0, cool: 0, angle: rng() * 6.28 }; }),
  };
}
function fly(g, to, speed, dt) {
  const dx = to.x - g.x, dy = to.y - g.y, dz = to.z - g.z, d = Math.hypot(dx, dy, dz);
  if (d > 0.01) { const k = Math.min(1, (speed * dt) / d); g.x += dx * k; g.y += dy * k; g.z += dz * k; }
  if (Math.hypot(dx, dz) > 0.05) g.yaw = Math.atan2(dx, dz);
  const ground = heightAt(g.x, g.z) + 0.25;
  if (ground - g.y < 3) g.y = Math.max(g.y, ground); // ghosts drift straight through thick walls
  return d;
}
const set = (g, mode, target = 0) => { g.mode = mode; g.target = target; g.t = 0; };

// players: [{ id, x, y, z, look, light, noise (0 to 1), dead, jumping, pull }]. Returns what happened.
export function stepHaunt(h, players, dt) {
  const events = []; h.time += dt;
  const alive = players.filter((p) => !p.dead).map((p) => ({ ...p, safe: isSafe(p), echo: inCave(p.x, p.z) ? 1.5 : 1 }));

  stepFinale(h, players, alive, dt, events);
  if (h.final.stage === 'ask') return events; // during his game nobody hunts

  // Noise shakes icicles loose.
  h.ice.forEach((c, i) => {
    const at = icicles[i]; c.t += dt;
    if (c.mode === 'hang') { if (alive.some((p) => p.noise > 0.3 && Math.hypot(p.x - at.x, p.z - at.z) < 1.5 + p.noise * 7 && p.y < at.y && inCave(p.x, p.z))) { c.mode = 'fall'; c.t = 0; events.push({ e: 'ice', i }); } }
    else if (c.mode === 'fall') { if (c.t > ICE_FALL) { c.mode = 'gone'; c.t = 0; for (const p of alive) if (Math.hypot(p.x - at.x, p.z - at.z) < 1.15 && p.y < at.y) events.push({ e: 'icehit', id: p.id }); } }
    else if (c.t > 25) { c.mode = 'hang'; c.t = 0; }
  });

  for (const m of h.minis) {
    m.t += dt; m.cool = Math.max(0, m.cool - dt); m.angle += dt * 0.6;
    const you = alive.find((p) => p.id === m.target);
    if (m.mode !== 'flee' && m.mode !== 'cling') for (const p of alive) {
      const dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz) || 1;
      if (p.light && d < LIGHT_RANGE && Math.abs(m.y - p.y) < 5 && (dx * Math.sin(p.look) + dz * Math.cos(p.look)) / d > LIGHT_CONE) { set(m, 'flee', p.id); m.from = { x: p.x, z: p.z }; events.push({ e: 'eek', id: p.id }); break; }
    }
    if (m.mode === 'drift') {
      fly(m, { x: m.home.x + Math.cos(m.angle) * 5, y: m.home.y + Math.sin(m.angle * 2) * 0.5, z: m.home.z + Math.sin(m.angle) * 5 }, 2, dt);
      const p = m.cool > 0 ? null : alive.filter((q) => !q.safe && dist(q, m) < 14).sort((a, b) => dist(a, m) - dist(b, m))[0];
      if (p) set(m, 'come', p.id);
    } else if (m.mode === 'come') {
      if (!you || you.safe || m.t > 14) { m.cool = 5; set(m, 'drift'); } else if (fly(m, { x: you.x, y: you.y + 1, z: you.z }, 3.1, dt) < 0.9) { set(m, 'cling', you.id); events.push({ e: 'cling', id: you.id }); }
    } else if (m.mode === 'cling') {
      if (!you || you.safe || m.t > 7 || (you.jumping && m.t > 0.4)) { set(m, 'flee'); m.from = { x: m.x + Math.cos(m.angle), z: m.z + Math.sin(m.angle) }; }
      else { m.x = you.x - Math.sin(you.yaw ?? 0) * 0.35; m.z = you.z - Math.cos(you.yaw ?? 0) * 0.35; m.y = you.y + 1.35; m.yaw = you.yaw ?? 0; you.noise = Math.max(you.noise, 0.3); } // its giggling gives you away
    } else {
      const dx = m.x - m.from.x, dz = m.z - m.from.z, d = Math.hypot(dx, dz) || 1;
      fly(m, { x: m.x + (dx / d) * 5, y: m.y + 0.6, z: m.z + (dz / d) * 5 }, 7, dt);
      if (m.t > 1.6) { m.cool = 7; set(m, 'drift'); }
    }
  }

  const g = h.pip; g.t += dt; g.cool = Math.max(0, g.cool - dt);
  let heard = null, best = 0;
  if (g.cool === 0) for (const p of alive) { const s = p.noise * p.echo * HEARING - dist(p, g); if (!p.safe && s > best) { best = s; heard = p; } }
  const nearest = [...alive].sort((a, b) => dist(a, g) - dist(b, g))[0];

  if (g.mode === 'sleep') {
    if (alive.some((p) => pOf(p.z) > 46 || (p.noise > 0.8 && !p.safe))) { set(g, 'watch'); g.cool = 4; events.push({ e: 'wake' }); }
  } else if (g.mode === 'watch') {
    if (heard) { set(g, 'listen'); g.point = { x: heard.x, y: heard.y + 0.8, z: heard.z }; events.push({ e: 'heard', id: heard.id }); }
    else if (nearest) {
      g.angle += dt * 0.12; const x = nearest.x + Math.cos(g.angle) * 19, z = nearest.z + Math.sin(g.angle) * 19;
      fly(g, { x, z, y: nearest.echo > 1 ? nearest.y + 2 : Math.max(nearest.y + 3, heightAt(x, z) + 1) }, dist(nearest, g) > 40 ? 14 : 3.2, dt); g.yaw = Math.atan2(nearest.x - g.x, nearest.z - g.z);
    }
  } else if (g.mode === 'listen') {
    if (heard) g.point = { x: heard.x, y: heard.y + 0.8, z: heard.z };
    const left = fly(g, g.point, 5, dt);
    const prey = alive.filter((p) => !p.safe && (dist(p, g) < 3.5 || (dist(p, g) < 12 && p.noise > 0.07))).sort((a, b) => dist(a, g) - dist(b, g))[0];
    if (prey) { set(g, 'hunt', prey.id); g.quiet = 0; events.push({ e: 'hunt', id: prey.id }); } else if (left < 0.6 && g.t > 3) { set(g, 'watch'); g.cool = 2; }
  } else if (g.mode === 'hunt') {
    const p = alive.find((q) => q.id === g.target);
    if (!p || p.safe || g.t > 24) { if (p) events.push({ e: 'lost', id: p.id }); set(g, 'flee'); } else {
      const d = fly(g, { x: p.x, y: p.y + 0.5, z: p.z }, 5.1 + Math.min(0.7, g.t * 0.06), dt);
      if (d < 1.2) { events.push({ e: 'grab', id: p.id, dx: Math.sin(g.yaw), dz: Math.cos(g.yaw) }); set(g, 'laugh', p.id); }
      else { g.quiet = p.noise < 0.05 && d > 3.5 ? g.quiet + dt : 0; if (g.quiet > 2) { events.push({ e: 'lost', id: p.id }); set(g, 'watch'); g.cool = 6; } }
    }
  } else if (g.mode === 'laugh') { if (g.t > 2.4) set(g, 'flee'); }
  else {
    const a = nearest ?? { x: 0, z: 0 }, dx = g.x - a.x, dz = g.z - a.z, d = Math.hypot(dx, dz) || 1;
    fly(g, { x: g.x + (dx / d) * 6, y: g.y + 2, z: g.z + (dz / d) * 6 }, 8, dt);
    if (g.t > 3.5) { set(g, 'watch'); g.cool = 7; }
  }
  return events;
}
const q = (v) => Math.round(v * 100) / 100;
export const packHaunt = (h) => [h.pip, ...h.minis].map((g) => [q(g.x), q(g.y), q(g.z), q(g.yaw), g.mode, g.target]);
