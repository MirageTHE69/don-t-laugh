import { heightAt, ceilingAt, inHouse, trees, rocks } from './world.js';

export const PUNCH_TIME = .36, PUNCH_CONTACT = .14;
export const SWING = .72, CONTACT = .19, FOLLOW = .39;
export const CHARGE_MS = 750, POWER_COST = 35, TAP_MS = 280;
export const nextCut = stage => stage === 0 ? 1 : 0;
export const LINK = .48, RESET = 1.06;
// The charged pose already has the blade overhead. Leave just 40 ms
// before contact instead of playing the full wind-up a second time.
export const swingStart = stage => stage === 2 ? CONTACT - .04 : 0;
export const recovery = stage => stage === 2 ? SWING : LINK;
export const DAMAGE = 25, FINISHER_DAMAGE = DAMAGE * 2, PIP_HP = DAMAGE * 3;
const LAUNCH_TIME = .5, KNOCKBACK = 3.5;
// Return cut runs across the same diagonal in reverse. The finisher
// lifts the hand above the shoulder and brings the blade straight down.
export function pose(stage, back, through) {
  if (stage === 2) return { wind: 0, cut: 0, raise: back, chop: through };
  const [wind, cut] = stage === 1 ? [through, back] : [back, through];
  return { wind, cut, raise: 0, chop: 0 };
}
export const pitch = ({ wind, cut, raise, chop }) => 1.26 - .72 * wind + .67 * cut - 1.42 * raise + 1.02 * chop;
export const yaw = ({ wind, cut, raise, chop }) => -.11 - 1.12 * wind + 1.37 * cut + .23 * raise + .19 * chop;

// Grip samples in character space from Bruno's planted slash, every 40 ms.
// Reconstruct the blade on the server without loading the skinned character.
const grip = [
  [-.52, 1.20, .10], [-.50, 1.20, .19], [-.39, 1.20, .41],
  [.03, 1.03, .71], [.33, .79, .62], [.37, .73, .57],
];

const grips = [grip, [
  [.32, .69, .45], [.28, .73, .51], [.03, .94, .68],
  [-.37, 1.23, .43], [-.48, 1.25, .25], [-.50, 1.25, .19],
], [
  [-.23, 1.43, .15], [-.21, 1.40, .26], [-.17, 1.26, .51],
  [-.13, .95, .74], [-.08, .71, .78], [-.06, .62, .77],
]];

function clear(p, x, y, z) {
  for (let i = 1; i <= 8; i++) {
    const u = i / 8, a = p.x + (x - p.x) * u, b = p.z + (z - p.z) * u;
    const h = p.y + 1 + (y - p.y - 1) * u;
    if (h < heightAt(a, b) || h > ceilingAt(a, b) || inHouse(a, h, b, 0)) return false;
    for (const list of [trees, rocks]) for (const o of list) {
      if ((a - o.x) ** 2 + (b - o.z) ** 2 < o.r ** 2 && h < o.y + (list === rocks ? o.s * .9 : 5)) return false;
    }
  }
  return true;
}

export function intersects(p, g, pip, start, end, stage = 0) {
  const dx = g.x - p.x, dz = g.z - p.z, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  const x = dx * c - dz * s, z = dx * s + dz * c;
  if (z <= 0 || x * x + z * z > 4.41) return false;
  const bottom = g.y - p.y + (pip ? 0 : -.25), top = bottom + (pip ? 1.35 : .62);
  const radius = (pip ? .46 : .24) + .10;
  // Sweep between simulation ticks, even on frames that span the whole cut.
  const steps = Math.max(1, Math.ceil((end - start) / .008));
  for (let j = 0; j <= steps; j++) {
    const u = (start + (end - start) * j / steps - CONTACT) / (FOLLOW - CONTACT);
    const cut = u * u * (3 - 2 * u), arm = pose(stage, 1 - cut, cut);
    const a = yaw(arm), b = pitch(arm), grip = grips[stage];
    const k = Math.min(4, Math.floor(u * 5)), f = u * 5 - k;
    const [hx, hy, hz] = grip[k].map((v, i) => v + (grip[k + 1][i] - v) * f);
    const vx = Math.sin(a) * Math.sin(b), vz = Math.cos(a) * Math.sin(b), vy = Math.cos(b);
    for (let d = .15; d <= .781; d += .07) {
      const y = hy + vy * d;
      if (y < bottom - .12 || y > top + .12) continue;
      if ((hx + vx * d - x) ** 2 + (hz + vz * d - z) ** 2 <= radius ** 2 &&
          clear(p, g.x, p.y + y, g.z)) return true;
    }
  }
  return false;
}

export function startSwing(h, id, offset = 0, stage = 0) {
  if (h.final.stage !== 'ring') return false;
  h.swings.set(id, { stage, time: swingStart(stage) - offset, hits: new Set() });
  return true;
}

export function startPunch(h, id, hand, offset = 0) {
  if (h.final.stage !== 'ring') return false;
  h.swings.set(id, { hand, time: -offset });
  return true;
}

function punchHits(p, g, hand, pip) {
  const dx = g.x-p.x, dz = g.z-p.z, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  const side = dx*c-dz*s, forward = dx*s+dz*c;
  const y = g.y + (pip ? .67 : .06);
  return forward > 0 && forward <= 2.6 && Math.abs(side-hand*.35) <= 1.1 &&
    Math.abs(y-p.y-1.55) <= 1.25 && clear(p,g.x,y,g.z);
}

// Move the actual ghost so everyone sees the same recoil. Keep its HP and
// stun/banishment timer independent of the short visible flight.
function launch(p, g, punch) {
  const dx = g.x - p.x, dz = g.z - p.z, distance = Math.hypot(dx, dz);
  if (!distance) return;
  const ux = dx / distance, uz = dz / distance;
  let travel = 0;
  const origin = { x: g.x, y: g.y - .65, z: g.z };
  // Stop short of obstacles along the route, even on a slow simulation tick.
  const range = punch ? 5 : KNOCKBACK;
  for (let d = .25; d <= range; d += .25) {
    if (!clear(origin, g.x + ux * d, g.y + .35, g.z + uz * d)) break;
    travel = d;
  }
  g.launch = { x: g.x, y: g.y, z: g.z, dx: ux * travel, dz: uz * travel, lift: punch ? 2 : .8, progress: 0 };
}

export function advanceLaunch(g, dt) {
  const flight = g.launch;
  if (!flight) return;
  if (g.mode !== 'stunned' && g.mode !== 'banished') { g.launch = null; return; }
  const t = flight.progress = Math.min(1, flight.progress + dt / LAUNCH_TIME);
  const travel = 1 - (1 - t) ** 2;
  g.x = flight.x + flight.dx * travel;
  g.z = flight.z + flight.dz * travel;
  const floor = heightAt(g.x, g.z) + .25;
  const roof = ceilingAt(g.x, g.z) - (g.home ? .4 : 1.5);
  g.y = Math.max(floor, Math.min(roof, flight.y + 4 * flight.lift * t * (1 - t)));
  if (t === 1) g.launch = null;
}

export const WAVE_RANGE = 12, WAVE_SPEED = 16, WAVE_WIDTH = 1.1;
const RELEASE = .30, STEP = .25, START = 1;

// Sample the terrain once at release. The simulation and renderers use
// the same height profile, independent of the owner's later movement.
function projectWave(p) {
  const dx = Math.sin(p.yaw), dz = Math.cos(p.yaw);
  const heights = [p.y + 1];
  for (let d = STEP; d <= WAVE_RANGE; d += STEP) {
    const x = p.x + dx * d, z = p.z + dz * d;
    const prev = heights.at(-1), floor = heightAt(x, z);
    const y = prev + Math.max(-.15, Math.min(.15, floor + 1 - prev));
    if (y < floor + .55 || y + .55 > ceilingAt(x, z) || inHouse(x, y, z, .15)) break;
    if ([trees, rocks].some(list => list.some(o =>
      (x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + .12) ** 2 &&
      y - .35 < o.y + (list === rocks ? o.s * .9 : 5)))) break;
    heights.push(y);
  }
  return { x: p.x, z: p.z, dx, dz, heights, range: (heights.length - 1) * STEP };
}

export function waveHeight(path, distance) {
  const k = Math.min(path.range, Math.max(0, distance)) / STEP;
  const a = Math.floor(k), b = Math.ceil(k);
  return path.heights[a] + (path.heights[b] - path.heights[a]) * (k - a);
}

function strike(g, index, id, finisher, origin, events, damage = finisher ? FINISHER_DAMAGE : DAMAGE, punch = false) {
  g.hp = Math.max(0, g.hp - damage);
  if (finisher || punch) launch(origin, g, punch);
  g.mode = g.hp ? 'stunned' : 'banished';
  g.t = 0;
  g.target = g.hp ? id : 0;
  events.push({ e: 'strike', id, index, hp: g.hp, damage, finisher, punch, x: g.x, y: g.y, z: g.z });
}

function advanceWave(w, ghosts, dt, events) {
  const { path, hits, id } = w;
  const from = w.distance;
  w.distance = Math.min(path.range, from + WAVE_SPEED * dt);
  // Sweep the entire interval so low frame rates can't skip a target.
  ghosts.forEach((g, index) => {
    if (hits.has(g) || g.mode === 'sleep' || g.mode === 'banished') return;
    const x = g.x - path.x, z = g.z - path.z;
    const d = x * path.dx + z * path.dz, side = x * path.dz - z * path.dx;
    const radius = index ? .24 : .46;
    if (d < from - radius || d > w.distance + radius || d > path.range ||
        Math.abs(side) > WAVE_WIDTH + radius) return;
    const y = waveHeight(path, d);
    if (Math.abs(g.y + (index ? .06 : .67) - y) > (index ? .86 : 1.22)) return;
    const centre = { x: path.x + path.dx * d, y: y - 1, z: path.z + path.dz * d };
    if (!clear(centre, g.x, y, g.z)) return;
    hits.add(g);
    strike(g, index, id, true, path, events);
  });
  return w.distance < path.range;
}

export function resolveSwings(h, alive, dt, events) {
  const ghosts = [h.pip, ...h.minis];
  if (h.waves.length) h.waves = h.waves.filter(w => advanceWave(w, ghosts, dt, events));
  for (const [id, swing] of h.swings) {
    const p = alive.find(q => q.id === id);
    if (swing.hand) {
      if (!p?.giant) { h.swings.delete(id); continue; }
      swing.time += dt;
      if (swing.time < PUNCH_CONTACT) continue;
      h.swings.delete(id);
      ghosts.forEach((g, index) => {
        if (['sleep','banished','ask'].includes(g.mode)) return;
        if (punchHits(p,g,swing.hand,index === 0)) strike(g,index,id,false,p,events,DAMAGE,true);
      });
      continue;
    }
    if (!p?.armed) { h.swings.delete(id); continue; }
    const start = Math.max(CONTACT, swing.time);
    swing.time += dt;
    if (swing.time >= FOLLOW) h.swings.delete(id);
    if (swing.time < CONTACT) continue;
    ghosts.forEach((g, index) => {
      if (swing.hits.has(g) || g.mode === 'sleep' || g.mode === 'banished') return;
      if (!intersects(p, g, index === 0, start, Math.min(FOLLOW, swing.time), swing.stage)) return;
      swing.hits.add(g);
      strike(g, index, id, swing.stage === 2, p, events);
    });
    if (swing.stage === 2 && start < RELEASE && swing.time >= RELEASE) {
      const path = projectWave(p);
      if (path.range <= START) continue;
      const wave = { path, id, hits: swing.hits, distance: START };
      if (advanceWave(wave, ghosts, swing.time - RELEASE, events)) h.waves.push(wave);
      events.push({ e: 'wave', id, path, distance: wave.distance });
    }
  }
}

export const SMASH_RADIUS = 6;

// Ground shock follows shallow slopes, but can't reach through buildings or cliffs.
export function smash(h, p, players = [], drop = 0) {
  if (h.final.stage !== 'ring') return [];
  const { id, x, y, z } = p;
  const power = Math.min(1, Math.max(0, drop / 12));
  const radius = SMASH_RADIUS + 4 * power;
  const events = [{ e: 'smash', id, x, y, z, power, radius }];
  const reaches = q => Math.hypot(q.x-x, q.z-z) <= radius &&
    Math.abs(q.y-y) <= 3 && clear(p, q.x, q.y + .65, q.z);
  [h.pip, ...h.minis].forEach((g, i) => {
    if (['sleep','banished','ask'].includes(g.mode) || !reaches(g)) return;
    strike(g, i, id, true, p, events, Math.round(FINISHER_DAMAGE * (1 + power)));
    events.at(-1).smash = true;
  });
  for (const q of players) {
    if (q.id !== id && !q.dead && reaches(q)) events.push({ e: 'shock', id: q.id, x, z, power });
  }
  return events;
}
