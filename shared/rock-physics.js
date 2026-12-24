// Moving on rock, in every level: walk, jump, climb any surface (also roofs and caves), swing on a web, leap as Hulk, fly with the hammer.
// No graphics in here, so tests can climb too. The land comes from outside (see land1.js and rock.js).
import { attachWeb, constrainWeb, reelWeb, WEB_RANGE } from './web.js';

export const POWER_COST = 35, CLIMB_STEP = 0.4; // metres along the wall for each reach of an arm; the hands and boots follow it
const GRAVITY = 19, FALL_GRAVITY = 25, COYOTE = 0.13, BUFFER = 0.15, WALK = 3.6, RUN = 6.2, JUMP = 6.4;
const CLIMB_UP = 1.35, CLIMB_SIDE = 1.1, LEAP_TIME = 0.38, FLY_TIME = 2.6, FLY_SPEED = 21;
const FLAT = 0.64; // steeper than this and you cannot stand
export const CHEST = 0.95; // from the feet to the point that holds the wall
export const HOLD = 0.28; // how far that point stays from the rock
// How big the body is: radius, points that touch rock in the air, and while walking.
const SMALL = { r: 0.3, air: [0.34, 0.9, 1.42], walk: [0.62, 0.98, 1.42], fit: [0.7, 1.0, 1.42], space: 0.18 }, BIG = { r: 0.7, air: [0.74, 1.6, 2.5], walk: [1.15, 1.7, 2.5], fit: [1.1, 1.7, 2.5], space: 0.4 };
const size = (s) => (s.giant ? BIG : SMALL);
let W = null; // the land everybody is moving on right now

export function createClimber(land, camp = 0, slot = 0) {
  const c = land.camps[camp], a = 0.6 + slot * 1.5, x = c.x + Math.cos(a) * 2.2, z = c.z + Math.sin(a) * 2.2, yaw = land.face ?? 0;
  return {
    x, y: land.floorAt(x, c.y, z, 1.8, 6) ?? c.y, z, vx: 0, vy: 0, vz: 0, yaw, mode: 'ground', stamina: 100, health: 100, camp, slot, rest: 0, tired: false, tumble: 0,
    leap: 0, climbDistance: 0, dead: 0, moving: 0, ground: 0, wantJump: 0, heavy: 0, mantle: null, cvx: 0, cvy: 0, slip: 0, stuck: 0, events: [],
    giant: false, thor: false, diving: false, diveHold: 0, peak: null, tow: null, web: null, launched: false, soft: false, fly: 0, smooth: 0,
    n: { x: 0, y: 0, z: -Math.cos(yaw) }, l: { x: 0, y: 1, z: 0 }, // out of the wall, and up along it
  };
}

const g = { x: 0, y: 0, z: 0 }, h = { x: 0, y: 0, z: 0 };
const unit = (v) => { const l = Math.hypot(v.x, v.y, v.z) || 1; v.x /= l; v.y /= l; v.z /= l; return v; };
function turn(s, to, dt) { const d = Math.atan2(Math.sin(to - s.yaw), Math.cos(to - s.yaw)); s.yaw += d * (1 - Math.exp(-11 * dt)); }
export function spend(s, n) { s.stamina = Math.max(0, s.stamina - n); s.rest = 0.7; if (s.stamina === 0 && !s.tired) { s.tired = true; s.events.push('exhausted'); } }
function die(s) { if (s.dead > 0) return; s.web = null; s.launched = false; s.fly = 0; s.dead = 3.2; s.health = 0; s.mode = 'dead'; s.vx = s.vz = 0; s.events.push('died'); }
function land(s, y, speed) {
  if (!s.web?.target) s.web = null; const soft = s.soft; s.launched = s.soft = false; s.fly = 0; s.mode = 'ground'; s.y = y; s.vy = 0; s.stuck = 0;
  if (s.diving) { s.diving = false; s.impactDrop = Math.max(0, s.peak - s.y); s.vx = s.vz = s.wantJump = 0; s.heavy = 0.35; s.events.push('diveImpact'); return; }
  if (speed > 5) { s.events.push('land'); s.heavy = Math.min(0.45, (speed - 4) * 0.035); } // a hard landing slows you for a moment
  const safe = s.giant || s.thor ? 18 : 14;
  if (speed > safe && !soft) { s.health = Math.max(0, s.health - (speed - safe) * 7.5); s.tumble = 1.1 + (speed - safe) * 0.07; s.events.push('hurt'); if (s.health <= 0) die(s); }
}
// Pip catches you and throws you.
export function thrown(s, dx, dz) {
  if (s.dead > 0) return; s.web = null; s.launched = false; s.fly = 0; s.health = Math.max(0, s.health - 40); s.events.push('caught'); if (s.health <= 0) { die(s); return; }
  if (s.mode === 'climb') { s.x += s.n.x * 0.1; s.z += s.n.z * 0.1; } s.mode = 'air'; s.mantle = null; s.leap = 0; s.y += 0.1; s.vy = 6.5; s.vx = dx * 5; s.vz = dz * 5; s.tumble = 1.7;
}
// Something heavy lands on you.
export function struck(s, damage = 25) {
  if (s.dead > 0) return; s.web = null; s.launched = false; s.health = Math.max(0, s.health - damage); s.events.push('hurt'); if (s.health <= 0) { die(s); return; }
  if (s.mode === 'climb') { s.mode = 'air'; s.vx = s.n.x; s.vz = s.n.z; s.vy = 0; } s.leap = 0; s.tumble = 1.2;
}
export function shock(s, x, z, power = 0) {
  if (s.dead) return; struck(s, Math.round(25 * (1 + power))); if (s.dead) return;
  const k = (6 + power * 4) / (Math.hypot(s.x - x, s.z - z) || 1); s.vx = (s.x - x) * k; s.vz = (s.z - z) * k; s.vy = 5 + power * 3; s.mode = 'air'; s.mantle = null; s.launched = true; s.ground = s.wantJump = 0;
}
// The hammer pulls you into the sky for a moment. It follows where you look.
export function startFly(s) {
  if (s.dead > 0 || s.fly > 0 || s.tumble > 0 || !['ground', 'air', 'climb'].includes(s.mode)) return false;
  if (s.mode === 'climb') { s.x += s.n.x * 0.25; s.z += s.n.z * 0.25; } s.mode = 'air'; s.mantle = s.web = null; s.leap = s.ground = s.wantJump = 0; s.vy = Math.max(s.vy, 9); s.fly = FLY_TIME; s.launched = true; s.events.push('fly'); return true;
}
// A springy mushroom, or anything else that throws you up without hurting you.
export function bounce(s, up) { if (s.dead > 0) return; s.mode = 'air'; s.vy = up; s.launched = s.soft = true; s.ground = s.wantJump = 0; s.y += 0.05; s.events.push('bounce'); }
// Is there room for a standing body?
const fits = (s, x, y, z) => { const b = size(s); return b.fit.every((up) => W.dist(x, y + up, z) > b.space); };
// Let go: the chest stays where it is and the body swings upright below it.
function letGo(s, push, up = 0) { const p = chest(s); s.x = p.x; s.y = p.y - CHEST; s.z = p.z; s.mode = 'air'; s.leap = 0; s.slip = 0; s.vx = s.n.x * push; s.vz = s.n.z * push; s.vy = up; }

// The point on the body that holds the wall.
const chest = (s) => ({ x: s.x + s.l.x * CHEST, y: s.y + s.l.y * CHEST, z: s.z + s.l.z * CHEST });
const hang = (s, p) => { s.x = p.x - s.l.x * CHEST; s.y = p.y - s.l.y * CHEST; s.z = p.z - s.l.z * CHEST; };

// "Up along the wall". On a flat roof there is no up, so keep the way you were going.
function lean(s, k) {
  const { n, l } = s, w = Math.sqrt(Math.max(0, 1 - n.y * n.y)), d = l.x * n.x + l.y * n.y + l.z * n.z;
  l.x -= n.x * d; l.y -= n.y * d; l.z -= n.z * d; unit(l);
  if (w > 0.25) {
    const t = k * Math.min(1, (w - 0.25) / 0.35); l.x += (-n.x * n.y / w - l.x) * t; l.y += (w - l.y) * t; l.z += (-n.z * n.y / w - l.z) * t; unit(l);
  }
}
// Look for rock in reach and take hold of it.
function tryGrab(s, dx, dz) {
  if (s.tired || s.stamina < 3 || s.tumble > 0) return false;
  const air = s.mode === 'air', wants = Math.hypot(dx, dz) > 0.1;
  for (const up of air ? [1.2, 1.6, 0.8] : [1.0, 1.45]) {
    let x = s.x, y = s.y + up, z = s.z, d = W.dist(x, y, z);
    if (wants) { const t = W.cast(x, y, z, dx, 0, dz, air ? 1 : 1.15, HOLD); if (t > 0) { x += dx * t; z += dz * t; d = W.dist(x, y, z); } }
    if (d > (s.giant ? 1.05 : 0.75) || d < -0.1) continue;
    W.slope(x, y, z, 0.3, g);
    if (g.y > 0.6 || (!air && g.y < -0.75) || (wants && g.x * dx + g.z * dz > 0.25)) continue;
    const p = { x: x - g.x * (d - HOLD), y: y - g.y * (d - HOLD), z: z - g.z * (d - HOLD) };
    if (W.sheer?.(p.x, p.y, p.z)) { if (!(s.smooth > 0)) s.events.push('smooth'); s.smooth = 1.5; return false; }
    s.web = null; s.launched = s.soft = false; s.fly = 0; Object.assign(s.n, g); const w = Math.hypot(g.x, g.z);
    if (w > 0.3) { s.l.x = -g.x * g.y / w; s.l.y = w; s.l.z = -g.z * g.y / w; } else { s.l.x = Math.sin(s.yaw); s.l.y = 0; s.l.z = Math.cos(s.yaw); lean(s, 0); }
    hang(s, p); s.mode = 'climb'; s.vx = s.vy = s.vz = s.cvx = s.cvy = s.slip = s.wantJump = s.climbDistance = 0; s.events.push('grab'); return true;
  }
  return false;
}
// A ledge within reach of the hands: pull yourself onto it.
function findLedge(s, p) {
  const w = Math.hypot(s.n.x, s.n.z); if (w < 0.45) return null; const fx = -s.n.x / w, fz = -s.n.z / w;
  for (const inward of [0.6, 0.85]) {
    const x = p.x + fx * (HOLD + inward), z = p.z + fz * (HOLD + inward), y = W.floorAt(x, p.y, z, 0.95, 0.35); if (y === null) continue;
    W.slope(x, y + 0.05, z, 0.25, h); if (h.y < 0.72 || W.dist(x, y + 0.75, z) < 0.3 || W.dist(x, y + 1.45, z) < 0.26) continue;
    if (W.dist(p.x, y + 0.5, p.z) < 0.12) continue; // something in the way of the head
    return { t: 0, x0: s.x, y0: s.y, z0: s.z, x1: x, y1: y, z1: z, secs: 0.34 + Math.max(0, y - s.y) * 0.17 };
  }
  return null;
}
// Push the body out of the rock. Returns the floor-like touch, if any.
function pushOut(s, dt, walls) {
  let floor = false; const B = size(s), RADIUS = B.r;
  for (let turnNo = 0; turnNo < 2; turnNo++) for (const up of walls ? B.walk : B.air) {
    const d = W.dist(s.x, s.y + up, s.z); if (d >= RADIUS) continue; W.slope(s.x, s.y + up, s.z, 0.1, g);
    if (walls) { // on the ground only sideways, the floor takes care of the height
      const w = Math.hypot(g.x, g.z); if (w < 0.3) continue; const k = Math.min(0.3, (RADIUS - d) / Math.max(0.6, w));
      s.x += (g.x / w) * k; s.z += (g.z / w) * k; const into = (s.vx * g.x + s.vz * g.z) / w; if (into < 0) { s.vx -= (into * g.x) / w; s.vz -= (into * g.z) / w; }
      continue;
    }
    const k = Math.min(0.25, RADIUS - d); s.x += g.x * k; s.y += g.y * k; s.z += g.z * k;
    if (up === B.air[0] && g.y > FLAT && s.vy <= 0.5) { floor = true; continue; }
    const into = s.vx * g.x + s.vy * g.y + s.vz * g.z; if (into < 0) { s.vx -= g.x * into; s.vy -= g.y * into; s.vz -= g.z * into; }
  }
  return floor;
}

// input: mx,mz = wanted world direction; fwd,side = raw keys; run, jump (pressed), hold (jump held), climb (held), look = where the camera points, wind = sideways push
export function stepRock(s, input, dt, land) {
  W = land; const v = Math.hypot(s.vx, s.vy, s.vz), n = Math.max(1, Math.ceil(dt * 60 - 0.01), Math.ceil((v * dt) / 0.2));
  for (let i = 0; i < n; i++) move(s, i ? { ...input, jump: false, anchor: null } : input, dt / n);
}
function move(s, input, dt) {
  if (s.dead > 0) {
    s.dead -= dt; if (s.mode === 'dead' && s.y > (W.abyss ?? -60) && W.floorAt(s.x, s.y, s.z, 0.5, 0.65) === null) s.y -= 9 * dt;
    if (s.dead <= 0) { const { events, camp, slot, giant, thor } = s; Object.assign(s, createClimber(W, camp, slot), { events, giant, thor }); events.push('respawn'); }
    return;
  }
  s.rest = Math.max(0, s.rest - dt); s.heavy = Math.max(0, s.heavy - dt); s.smooth = Math.max(0, s.smooth - dt); s.nearFire = false; if (s.mode !== 'ground') s.braced = false;
  W.camps.forEach((c, i) => { if (Math.hypot(c.x - s.x, c.z - s.z) < 5 && Math.abs(c.y - s.y) < 4) { s.nearFire = true; if (i > s.camp) { s.camp = i; s.events.push('camp'); } } });
  if (s.nearFire) s.health = Math.min(100, s.health + 10 * dt);
  if (s.mode === 'ground' && s.rest === 0) s.stamina = Math.min(100, s.stamina + (s.nearFire ? 45 : 20) * dt);
  if (s.tired && s.stamina > 20) s.tired = false;
  power(s, input, dt);
  let { mx, mz } = input; if (s.tumble > 0) { s.tumble -= dt; mx = mz = 0; }
  const wants = Math.hypot(mx, mz) > 0.1; s.wantJump = input.jump ? BUFFER : Math.max(0, s.wantJump - dt); s.moving = 0; strands(s, input, dt);

  const from = s.mode === 'climb' ? null : { x: s.x, y: s.y, z: s.z };
  if (s.mode === 'ground') walk(s, input, mx, mz, wants, dt);
  else if (s.mode === 'climb') climb(s, input, dt);
  else if (s.mode === 'mantle') {
    const m = s.mantle; m.t += dt; const f = Math.min(1, m.t / m.secs), up = Math.min(1, f * 1.35), on = Math.max(0, (f - 0.35) / 0.65), a = 1 - (1 - up) ** 2, b = on * on * (3 - 2 * on);
    s.x = m.x0 + (m.x1 - m.x0) * b; s.z = m.z0 + (m.z1 - m.z0) * b; s.y = m.y0 + (m.y1 - m.y0) * a; turn(s, Math.atan2(m.x1 - m.x0, m.z1 - m.z0), dt);
    if (f >= 1) { s.mode = 'ground'; s.mantle = null; s.vx = s.vy = s.vz = 0; s.y = m.y1; }
  } else fall(s, input, mx, mz, wants, dt);

  if (W.edge && s.mode !== 'climb') { s.x = Math.max(-W.edge.x, Math.min(W.edge.x, s.x)); s.z = Math.max(W.edge.back, Math.min(W.edge.front, s.z)); }
  // Last guard: the middle of the body never enters stone, however strange the corner is.
  if (from && (s.mode === 'ground' || s.mode === 'air') && W.dist(s.x, s.y + CHEST, s.z) < 0.08) {
    if (W.dist(from.x, from.y + CHEST, from.z) >= 0.08) { s.x = from.x; s.y = from.y; s.z = from.z; s.vx = s.vz = 0; s.vy = Math.min(0, s.vy) * 0.5; if (s.mode === 'air') s.stuck += dt; }
    else for (let i = 0; i < 4; i++) { const d = W.dist(s.x, s.y + CHEST, s.z); if (d > 0.12) break; W.slope(s.x, s.y + CHEST, s.z, 0.1, g); s.x += g.x * (0.13 - d); s.y += g.y * (0.13 - d); s.z += g.z * (0.13 - d); }
  }
  if (s.y < (W.abyss ?? -60)) die(s);
}

// Hold R in the air and strike the ground like a meteor. Hulk and Thor can do it.
function power(s, input, dt) {
  if (!(s.giant || s.thor) || s.mode !== 'air' || s.tumble > 0) { s.peak = null; s.diving = false; s.diveHold = 0; return; }
  s.peak = Math.max(s.peak ?? s.y, s.y); s.diveHold = input.dive && !input.climb ? s.diveHold + dt : 0; // measure the whole flight, also before R was held
  if (!s.diving && s.diveHold >= (s.giant ? 0.1 : 0.28) && !s.tired && s.stamina >= POWER_COST) { s.diving = true; s.ground = s.fly = 0; s.web = null; s.vx *= 0.22; s.vz *= 0.22; s.vy = Math.min(s.vy, -28); spend(s, POWER_COST); s.events.push('dive'); }
}
// Webs: your own, and the one a friend pulls you with.
function strands(s, input, dt) {
  if (s.web && (!input.webHeld || input.climb || input.jump || s.stamina <= 0)) { if (input.jump && !s.web.target) s.vy = Math.max(4, s.vy); s.web = null; }
  if (input.webHeld && !input.climb && input.anchor && attachWeb(s, input.anchor)) spend(s, 6);
  if (s.web) spend(s, 6 * dt);
  const tow = s.tow; if (tow && (tow.left -= dt) <= 0) s.tow = null; // a short lease: it lets go even if the next message never comes
  if (!s.tow || s.diving || (s.web && !s.web.target) || s.pulling || s.tumble > 0) return;
  const dx = tow.x - s.x, dy = tow.y - s.y, dz = tow.z - s.z, d = Math.hypot(dx, dy, dz); if (d <= 1.4 || d > WEB_RANGE + 1) return;
  const k = Math.min(14, (d - 1.4) * 6) / d; if (s.mode === 'climb') { s.x += s.n.x * 0.1; s.z += s.n.z * 0.1; }
  s.mode = 'air'; s.launched = true; s.mantle = null; s.leap = s.ground = s.wantJump = 0; s.vx = dx * k; s.vz = dz * k; s.vy = Math.max(-9, dy * k + Math.min(3, d - 1.4));
}

function jump(s, mx, mz) { spend(s, 5); if (s.giant && Math.hypot(mx, mz) > 0.1) { s.vx = mx * 11; s.vz = mz * 11; } s.vy = s.giant ? 12 : s.thor ? 8.4 : JUMP; s.mode = 'air'; s.wantJump = s.ground = 0; s.events.push('jump'); }

function walk(s, input, mx, mz, wants, dt) {
  if (input.climb && tryGrab(s, wants ? mx : Math.sin(s.yaw), wants ? mz : Math.cos(s.yaw))) return;
  const run = input.run && wants && !s.tired && s.stamina > 0; if (run) spend(s, 6 * dt);
  W.slope(s.x, s.y + 0.05, s.z, 0.3, h); const hill = h.y > 0.3 ? -(mx * h.x + mz * h.z) / h.y : 0; // more than 0 is uphill
  const pace = (run ? RUN : WALK) * (1 - Math.max(-0.12, Math.min(0.45, hill * 0.45))) * (s.heavy > 0 ? 0.45 : 1), ice = W.ice?.(s.x, s.z), k = 1 - Math.exp(-(ice ? 1.5 : s.tumble > 0 ? 1.6 : wants ? 9 : 13) * dt);
  s.braced = !!(input.climb && !wants); const blown = s.braced ? 0 : input.wind || 0;
  s.vx += (mx * pace + blown - s.vx) * k; s.vz += (mz * pace - s.vz) * k; s.ground = COYOTE;
  if (s.tumble > 0 || ice) { const roll = s.tumble > 0 ? 9 : 2.2; s.vx += h.x * roll * dt; s.vz += h.z * roll * dt; }
  if (wants) turn(s, Math.atan2(mx, mz), dt);
  if (s.wantJump > 0 && s.tumble <= 0 && s.stamina > 4) { jump(s, mx, mz); return; }
  const ox = s.x, oz = s.z; s.x += s.vx * dt; s.z += s.vz * dt; const log = W.pushOut?.(s, s.giant ? 0.72 : 0.35); pushOut(s, dt, true);
  if (log && wants && mx * log.x + mz * log.z > 0.5) { s.mode = 'air'; s.vy = Math.sqrt(2 * GRAVITY * (input.hold === false ? 1.7 : 1) * (Math.max(0, log.top - s.y) + 0.15)); s.ground = 0; return; } // hop over a log seat
  if (!fits(s, s.x, s.y, s.z) && fits(s, ox, s.y, oz)) { s.x = ox; s.z = oz; s.vx = s.vz = 0; } // too low or too narrow
  const gone = Math.hypot(s.x - ox, s.z - oz), y = W.floorAt(s.x, s.y, s.z, 0.46, 0.4);
  if (y === null) {
    if (W.dist(s.x, s.y + 0.46, s.z) < 0.02) { s.x = ox; s.z = oz; s.vx = s.vz = 0; return; } // a step too high
    s.mode = 'air'; s.vy = 0; return;
  }
  W.slope(s.x, y + 0.04, s.z, 0.22, h);
  if (h.y < FLAT) {
    if (y > s.y + 0.01) { // too steep to walk up: slide along it
      s.x = ox; s.z = oz; const w = Math.hypot(h.x, h.z) || 1, into = (s.vx * h.x + s.vz * h.z) / w; if (into < 0) { s.vx -= (into * h.x) / w; s.vz -= (into * h.z) / w; }
      const nx = ox + s.vx * dt, nz = oz + s.vz * dt, y2 = W.floorAt(nx, s.y, nz, 0.46, 0.4); if (y2 !== null && y2 < s.y + gone * 1.2 + 0.01) { s.x = nx; s.z = nz; s.y = y2; }
    } else { s.mode = 'air'; s.vy = -1; }
  } else s.y += (y - s.y) * (y > s.y ? 1 - Math.exp(-28 * dt) : 1); // step up smoothly
  s.moving = Math.hypot(s.vx, s.vz);
}

function climb(s, input, dt) {
  const { n, l } = s, p = chest(s), rx = n.y * l.z - n.z * l.y, ry = n.z * l.x - n.x * l.z, rz = n.x * l.y - n.y * l.x; // towards the climber's left hand
  if (input.jump && input.fwd < 0 && s.stamina > 8) { spend(s, 8); s.wantJump = 0; letGo(s, 4.6, 4.4); s.events.push('jump'); return; }
  if (input.jump && s.leap <= 0 && s.stamina > 15) { spend(s, 15); s.leap = LEAP_TIME; s.leapSide = input.side; s.leapUp = input.fwd || (input.side ? 0.25 : 1); s.events.push('leap'); }
  const diagonal = Math.max(1, Math.hypot(input.fwd, input.side)), effort = 0.8 + 0.2 * Math.min(1, s.stamina / 25), roof = Math.max(0, -n.y);
  let up = (input.fwd * CLIMB_UP * effort * (1 - roof * 0.35)) / diagonal, side = (input.side * CLIMB_SIDE * effort) / diagonal; const leaping = s.leap > 0;
  if (leaping) { const q = 1.2 + 3.6 * Math.sin((Math.PI * s.leap) / LEAP_TIME); const m = Math.hypot(s.leapUp, s.leapSide) || 1; up = (s.leapUp / m) * q; side = (s.leapSide / m) * q; s.leap = Math.max(0, s.leap - dt); }
  // Empty arms slide down the wall for a moment before they let go.
  if (s.stamina <= 0) { s.slip += dt; up = -Math.min(4, s.slip * 6); side = 0; if (s.slip > 0.85 || roof > 0.3) { letGo(s, 1.2, -2); s.events.push('slip'); return; } } else s.slip = 0;
  const ease = 1 - Math.exp(-(leaping ? 24 : 12) * dt); s.cvy += (up - s.cvy) * ease; s.cvx += (side - s.cvx) * ease;
  const pull = leaping ? 1 : 1 - 0.24 * Math.cos((2 * Math.PI * s.climbDistance) / 0.4); up = s.cvy * pull; side = s.cvx * pull; s.moving = Math.hypot(up, side);
  // Leaning walls are easy, roofs burn your arms.
  spend(s, (s.moving > 0.1 ? 5 : 2.2) * (1 + roof * 0.9 - Math.max(0, n.y) * 0.45) * dt);

  if (!input.climb) { letGo(s, 1.2); s.events.push('slip'); return; }
  if (up > 0.25) { const ledge = findLedge(s, p); if (ledge) { s.mode = 'mantle'; s.mantle = ledge; s.leap = 0; s.events.push('top'); return; } }

  const ax = p.x, ay = p.y, az = p.z;
  p.x += (l.x * up - rx * side) * dt; p.y += (l.y * up - ry * side) * dt; p.z += (l.z * up - rz * side) * dt;
  for (let i = 0; i < 3; i++) { const d = W.dist(p.x, p.y, p.z) - HOLD; if (Math.abs(d) < 0.004) break; W.slope(p.x, p.y, p.z, 0.12, g); const k = Math.max(-0.3, Math.min(0.12, d)) * 0.9; p.x -= g.x * k; p.y -= g.y * k; p.z -= g.z * k; }
  if (W.dist(p.x, p.y, p.z) > 0.7) { letGo(s, 0.3); s.events.push('slip'); return; }
  if (W.sheer?.(p.x, p.y, p.z)) { p.x = ax; p.y = ay; p.z = az; s.leap = 0; if (!(s.smooth > 0)) s.events.push('smooth'); s.smooth = 1.5; }
  // The wall direction is averaged over an arm's length, so small stones do not shake you.
  W.slope(p.x, p.y, p.z, 0.36, g); const flat = g.y;
  const hx = p.x + l.x * 0.6, hy = p.y + l.y * 0.6, hz = p.z + l.z * 0.6, hd = W.dist(hx, hy, hz); // the head must fit too
  if (hd < 0.5) { W.slope(hx, hy, hz, 0.25, h); const k = ((0.5 - hd) / 0.5) * 1.6; g.x += h.x * k; g.y += h.y * k; g.z += h.z * k; unit(g); }
  const k = 1 - Math.exp(-9 * dt); n.x += (g.x - n.x) * k; n.y += (g.y - n.y) * k; n.z += (g.z - n.z) * k; unit(n); lean(s, k);
  hang(s, p); s.climbDistance += Math.hypot(p.x - ax, p.y - ay, p.z - az);
  const w = Math.hypot(n.x, n.z); turn(s, w > 0.35 ? Math.atan2(-n.x, -n.z) : Math.atan2(l.x, l.z), dt);

  // Feet meet the floor, or the wall turned flat enough to stand on.
  if (up < -0.1 || flat > 0.68) {
    const floor = W.floorAt(p.x + n.x * 0.12, p.y, p.z + n.z * 0.12, 0, flat > 0.68 ? 0.6 : CHEST + 0.05);
    if (floor !== null) {
      W.slope(p.x + n.x * 0.12, floor + 0.04, p.z + n.z * 0.12, 0.22, h);
      if (h.y > 0.7 && fits(s, p.x + n.x * 0.12, floor, p.z + n.z * 0.12)) { s.x = p.x + n.x * 0.12; s.z = p.z + n.z * 0.12; if (floor > s.y + 0.3) { s.mode = 'mantle'; s.mantle = { t: 0, x0: s.x, y0: s.y, z0: s.z, x1: s.x, y1: floor, z1: s.z, secs: 0.35 }; } else { s.mode = 'ground'; s.y = floor; } s.vx = s.vy = s.vz = 0; s.leap = 0; }
    }
  }
}

function fall(s, input, mx, mz, wants, dt) {
  s.ground = Math.max(0, s.ground - dt);
  if (s.wantJump > 0 && s.ground > 0 && s.vy <= 0 && s.tumble <= 0 && s.stamina > 4) jump(s, mx, mz);
  const swinging = s.web && !s.web.target, steer = swinging ? 20 : 7, cap = s.launched ? 25 : s.giant ? 14 : s.thor ? 9 : RUN;
  if (s.fly > 0) { // hold on to the hammer
    const look = input.look ?? { x: Math.sin(s.yaw), y: 0.2, z: Math.cos(s.yaw) }, k = 1 - Math.exp(-4.5 * dt); s.vx += (look.x * FLY_SPEED - s.vx) * k; s.vy += (look.y * FLY_SPEED - s.vy) * k; s.vz += (look.z * FLY_SPEED - s.vz) * k; s.soft = true;
    turn(s, Math.atan2(s.vx, s.vz), dt); if ((s.fly -= dt) <= 0) { s.fly = 0; s.vy = Math.max(s.vy, 2); s.events.push('flyend'); }
  } else {
    // High webs carry part of your weight over a long approach.
    const gravity = swinging ? GRAVITY * (1 - 0.55 * s.web.lift * Math.min(1, s.web.length / 8)) : s.vy > 0 ? GRAVITY * (input.hold === false && !s.soft ? 1.7 : 1) : FALL_GRAVITY;
    s.vy = s.diving ? Math.max(-48, s.vy - 70 * dt) : Math.max(-32, s.vy - gravity * dt);
  }
  s.vx += (mx * steer + (input.wind || 0) * 1.5) * dt; s.vz += mz * steer * dt; if (swinging) reelWeb(s, dt); const hv = Math.hypot(s.vx, s.vz); if (hv > cap) { s.vx *= cap / hv; s.vz *= cap / hv; }
  if (swinging && hv > 0.1) turn(s, Math.atan2(s.vx, s.vz), dt); else if (wants && !(s.fly > 0)) turn(s, Math.atan2(mx, mz), dt * 0.5);
  if (input.climb && !s.diving && s.vy > -14 && s.vy < (s.fly > 0 ? 22 : 3.5) && tryGrab(s, wants ? mx : 0, wants ? mz : 0)) return;
  const x = s.x, y = s.y, z = s.z, speed = -s.vy; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
  if (swinging) constrainWeb(s); W.pushOut?.(s, s.giant ? 0.72 : 0.35);
  const touch = pushOut(s, dt, false);
  if (touch) { const f = W.floorAt(s.x, s.y, s.z, 0.4, 0.5); if (f !== null && fits(s, s.x, f, s.z)) { land(s, f, speed); return; } }
  // Wedged between two stones: count it as standing, so you can always jump or grab your way out.
  if (Math.hypot(s.x - x, s.y - y, s.z - z) < 0.25 * dt) { s.stuck += dt; if (s.stuck > 0.4) { s.vx = s.vy = s.vz = 0; s.ground = COYOTE; if (input.jump) { s.vy = JUMP; s.vx = mx * 3; s.vz = mz * 3; s.stuck = 0; } } } else s.stuck = Math.max(0, s.stuck - dt);
}

export function animRock(s) {
  if (s.dead > 0) return 'dead'; if (s.tumble > 0) return 'tumble';
  if (s.mode === 'climb') return s.moving > 0.1 ? 'climb' : 'hang'; if (s.mode === 'mantle') return 'mantle';
  if (s.mode === 'air') return s.stuck > 0.3 ? 'idle' : s.vy < -9 ? 'fall' : 'jump';
  if (s.braced && s.moving < 1) return 'brace';
  return s.moving > 4.6 ? 'run' : s.moving > 0.4 ? 'walk' : 'idle';
}
