// Player movement. No graphics in here, so tests can climb the mountain too.
import { heightAt, gradAt, pushOut, ceilingAt, isIce, isSheer, CAMPFIRES, ABYSS_Y } from './world.js';

import { POWER_COST } from './combat.js';
import { attachWeb, constrainWeb, reelWeb, WEB_RANGE } from './web.js';

export const WALKABLE = 1.15;
const GRAVITY = 19, FALL_GRAVITY = 25, COYOTE = 0.13, BUFFER = 0.15, MANTLE = 0.42, WALK = 3.6, RUN = 6.2, JUMP = 6.4;
// Metres along the wall per alternating reach. Also drives the visible foot plants.
export const CLIMB_STEP = .40;
const CLIMB_UP = 1.2, CLIMB_SIDE = .95, LEAP_TIME = .38;

export function createPlayer(camp = 0, slot = 0) {
  const c = CAMPFIRES[camp], a = 0.6 + slot * 1.5;
  const x = c.x + Math.cos(a) * 2.2, z = c.z + Math.sin(a) * 2.2;
  return {
    x, y: heightAt(x, z), z, vx: 0, vy: 0, vz: 0, yaw: Math.PI, mode: 'ground', stamina: 100, health: 100,
    giant: false, diving: false, diveHold: 0, peak: null, tow: null, web: null, launched: false, rest: 0, tired: false, tumble: 0, leap: 0, climbDistance: 0, dead: 0, camp, slot, moving: 0, ground: 0, wantJump: 0, heavy: 0, mantle: null, cvx: 0, cvy: 0, events: [],
  };
}

function die(s) {
  if (s.dead > 0) return;
  s.web = null; s.launched = false;
  s.dead = 3.2; s.health = 0; s.mode = 'dead'; s.vx = s.vz = 0; s.events.push('died');
}
// Pip catches you and throws you.
export function thrown(s, dx, dz) {
  if (s.dead > 0) return;
  s.web = null; s.launched = false;
  s.health = Math.max(0, s.health - 40); s.events.push('caught');
  if (s.health <= 0) { die(s); return; }
  s.mode = 'air'; s.leap = 0; s.y += 0.1; s.vy = 6.5; s.vx = dx * 5; s.vz = dz * 5; s.tumble = 1.7;
}
// An icicle lands on you.
export function struck(s, damage = 25) {
  if (s.dead > 0) return;
  s.web = null; s.launched = false;
  s.health = Math.max(0, s.health - damage); s.events.push('hurt');
  if (s.health <= 0) { die(s); return; }
  if (s.mode === 'climb') { s.mode = 'air'; s.vy = 0; s.y += 0.02; }
  s.leap = 0; s.tumble = 1.2;
}
export function spend(s, n) {
  s.stamina = Math.max(0, s.stamina - n); s.rest = 0.7;
  if (s.stamina === 0 && !s.tired) { s.tired = true; s.events.push('exhausted'); }
}
function land(s, speed) {
  if (!s.web?.target) s.web = null; s.launched = false;
  s.mode = 'ground'; s.vy = 0;
  if (s.diving) {
    s.diving = false;
    s.impactDrop = Math.max(0, s.peak - s.y);
    s.vx = s.vz = s.wantJump = 0;
    s.heavy = .35;
    s.events.push('diveImpact');
    return;
  }
  if (speed > 5) { s.events.push('land'); s.heavy = Math.min(0.45, (speed - 4) * 0.035); } // a hard landing slows you for a moment
  const safeSpeed = s.giant ? 16 : 13;
  if (speed > safeSpeed) {
    s.health = Math.max(0, s.health - (speed - safeSpeed) * 8.2);
    s.tumble = 1.1 + (speed - safeSpeed) * 0.08; s.events.push('hurt');
    if (s.health <= 0) die(s);
  }
}
function tryGrab(s, dirX, dirZ) {
  if (s.tired || s.stamina < 3 || s.tumble > 0) return false;
  for (let d = 0; d <= 1.05; d += 0.15) {
    const x = s.x + dirX * d, z = s.z + dirZ * d, g = gradAt(x, z), h = heightAt(x, z);
    if (g.s > WALKABLE + 0.35 && h > s.y - 0.5 && h < s.y + 1.9) {
      // Walking off a cliff edge must not count as facing a wall.
      if (d > 0 && dirX * g.gx + dirZ * g.gz < 0) return false;
      if (isSheer(x, z)) { if (!(s.smooth > 0)) s.events.push('smooth'); s.smooth = 1.5; return false; }
      s.web = null; s.launched = false;
      s.x = x; s.z = z; s.y = h; s.vx = s.vy = s.vz = s.cvx = s.cvy = 0; s.mode = 'climb'; s.climbDistance = 0; s.wantJump = 0; s.events.push('grab');
      return true;
    }
  }
  return false;
}

// input: mx,mz = wanted world direction; fwd,side = raw keys; run, jump (pressed), climb (held), wind = sideways push
export function step(s, input, dt) {
  if (s.dead > 0) {
    s.dead -= dt;
    if (s.mode === 'dead' && s.y > heightAt(s.x, s.z) && s.y > ABYSS_Y) s.y += -9 * dt;
    if (s.dead <= 0) {
      const { events } = s;
      Object.assign(s, createPlayer(s.camp, s.slot), { events });
      events.push('respawn');
    }
    return;
  }
  s.rest = Math.max(0, s.rest - dt); s.smooth = Math.max(0, (s.smooth || 0) - dt);
  let near = false;
  CAMPFIRES.forEach((c, i) => {
    if (Math.hypot(c.x - s.x, c.z - s.z) < 5 && Math.abs(c.y - s.y) < 4) {
      near = true;
      if (i > s.camp) { s.camp = i; s.events.push('camp'); }
    }
  });
  s.nearFire = near; if (s.mode !== 'ground') s.braced = false;
  if (near) s.health = Math.min(100, s.health + 10 * dt);
  if (s.mode === 'ground' && s.rest === 0) s.stamina = Math.min(100, s.stamina + (near ? 45 : 18) * dt);
  if (s.tired && s.stamina > 20) s.tired = false;

  // Measure the whole flight, including the portion before R was held.
  if (!s.giant || s.mode !== 'air' || s.tumble > 0) {
    s.peak = null; s.diving = false; s.diveHold = 0;
  } else {
    s.peak = Math.max(s.peak ?? s.y, s.y);
    s.diveHold = input.dive && !input.climb ? s.diveHold + dt : 0;
    if (!s.diving && s.diveHold >= .1 && !s.tired && s.stamina >= POWER_COST) {
      s.diving = true;
      s.ground = 0;
      s.vx *= .22; s.vz *= .22;
      s.vy = Math.min(s.vy, -28);
      spend(s, POWER_COST);
      s.events.push('dive');
    }
  }
  let { mx, mz } = input;
  if (s.tumble > 0) { s.tumble -= dt; mx = mz = 0; }
  s.wantJump = input.jump ? BUFFER : Math.max(0, s.wantJump - dt);
  s.heavy = Math.max(0, s.heavy - dt);
  const wants = Math.hypot(mx, mz) > 0.1;
  s.moving = 0;
  if (s.web && (!input.webHeld || input.climb || input.jump || s.stamina <= 0)) {
    if (input.jump && !s.web.target) s.vy = Math.max(4, s.vy);
    s.web = null;
  }
  if (input.webHeld && !input.climb && input.anchor && attachWeb(s, input.anchor)) spend(s, 6);
  if (s.web) spend(s, 6 * dt);
  const swinging = s.web && !s.web.target;
  // Feed the tug through normal air movement so walls and ceilings stop it.
  // A short lease lets go even if the next room snapshot never arrives.
  const tow = s.tow;
  if (tow && (tow.left -= dt) <= 0) s.tow = null;
  if (s.tow && !s.diving && !swinging && !s.pulling && s.tumble <= 0) {
    const dx = tow.x - s.x, dy = tow.y - s.y, dz = tow.z - s.z;
    const d = Math.hypot(dx, dy, dz);
    if (d > 1.4 && d <= WEB_RANGE + 1) {
      const k = Math.min(14, (d - 1.4) * 6) / d;
      s.mode = 'air'; s.launched = true; s.mantle = null;
      s.leap = s.ground = s.wantJump = 0;
      s.vx = dx * k; s.vz = dz * k;
      s.vy = Math.max(-9, dy * k + Math.min(3, d - 1.4));
    }
  }

  if (s.mode === 'ground') {
    if (input.climb && tryGrab(s, wants ? mx : Math.sin(s.yaw), wants ? mz : Math.cos(s.yaw))) return;
    const run = input.run && wants && !s.tired && s.stamina > 0;
    if (run) spend(s, 7 * dt);
    const v = run ? RUN : WALK, here = gradAt(s.x, s.z), ice = isIce(s.x, s.z);
    // Weight: quick to start, a little slide to stop, slower uphill, faster downhill.
    const slope = wants ? (mx * here.gx + mz * here.gz) : 0, pace = v * (1 - Math.max(-0.12, Math.min(0.45, slope * 0.4))) * (s.heavy > 0 ? 0.45 : 1);
    const k = 1 - Math.exp(-(ice ? 1.5 : s.tumble > 0 ? 1.4 : wants ? 9 : 13) * dt);
    s.braced = !!(input.climb && !wants);
    const blown = s.braced ? 0 : input.wind || 0;
    s.vx += (mx * pace + blown - s.vx) * k; s.vz += (mz * pace - s.vz) * k;
    if (s.tumble > 0 || ice) { const pull = s.tumble > 0 ? 9 : 2.2; s.vx -= here.gx * pull * dt; s.vz -= here.gz * pull * dt; } // roll and slide downhill
    s.ground = COYOTE;
    if (wants) turn(s, Math.atan2(mx, mz), dt);
    if (s.wantJump > 0 && s.tumble <= 0 && s.stamina > 4) jump(s, mx, mz);
    else {
      const g = gradAt(s.x + s.vx * dt, s.z + s.vz * dt);
      if (g.s > WALKABLE) {
        const into = (s.vx * g.gx + s.vz * g.gz) / g.s;
        if (into > 0) { s.vx -= (into * g.gx) / g.s; s.vz -= (into * g.gz) / g.s; }
      }
      const ox = s.x, oz = s.z;
      s.x += s.vx * dt; s.z += s.vz * dt; const log = pushOut(s, s.giant ? .72 : .35);
      const h = heightAt(s.x, s.z), dist = Math.hypot(s.x - ox, s.z - oz);
      if (h - s.y > dist * 2 + 0.03) { s.x = ox; s.z = oz; }
      else if (s.y - h > dist * 1.6 + 0.03) { s.mode = 'air'; s.vy = 0; }
      else s.y = h;
      if (s.mode === 'ground' && gradAt(s.x, s.z).s > 1.9) { s.mode = 'air'; s.vy = -1; }
      if (log && wants && s.mode === 'ground' && mx * log.x + mz * log.z > 0.5) { s.mode = 'air'; s.vy = Math.sqrt(2 * GRAVITY * (input.hold === false ? 1.7 : 1) * (Math.max(0, log.top - s.y) + 0.15)); s.ground = 0; } // hop over a log seat
      s.moving = Math.hypot(s.vx, s.vz);
    }
  } else if (s.mode === 'climb') {
    const g = gradAt(s.x, s.z), ux = g.gx / (g.s || 1), uz = g.gz / (g.s || 1);
    turn(s, Math.atan2(ux, uz), dt * 2);
    if (input.jump && input.fwd < 0 && s.stamina > 8) { // push off backwards
      spend(s, 8); s.wantJump = 0; s.mode = 'air'; s.vx = -ux * 4.6; s.vz = -uz * 4.6; s.vy = 4.6; s.y += 0.05; s.events.push('jump'); return;
    }
    if (input.jump && s.leap <= 0 && s.stamina > 15) { spend(s, 15); s.leap = LEAP_TIME; s.events.push('leap'); }
    const diagonal = Math.max(1, Math.hypot(input.fwd, input.side));
    const effort = .8 + .2 * Math.min(1, s.stamina / 25);
    const pull = 1 - .24 * Math.cos(2 * Math.PI * s.climbDistance / CLIMB_STEP);
    let up = input.fwd * CLIMB_UP * effort / diagonal, side = input.side * CLIMB_SIDE * effort / diagonal;
    const leaping = s.leap > 0;
    if (leaping) {
      up = CLIMB_UP + 3.4 * Math.sin(Math.PI * s.leap / LEAP_TIME);
      s.leap = Math.max(0, s.leap - dt);
    }
    const ease = 1 - Math.exp(-(leaping ? 24 : 12) * dt);
    s.cvy += (up - s.cvy) * ease;
    s.cvx += (side - s.cvx) * ease;
    up = s.cvy * (leaping ? 1 : pull);
    side = s.cvx * (leaping ? 1 : pull);
    s.moving = Math.hypot(up, side);
    // Keep a full stamina bar worth roughly the same climbing distance.
    spend(s, (s.moving > .1 ? 5.2 : 2.5) * dt);
    const bx = s.x, by = s.y, bz = s.z, flat = (up * dt) / Math.sqrt(1 + g.s * g.s);
    s.x += ux * flat - uz * side * dt; s.z += uz * flat + ux * side * dt;
    const roof = ceilingAt(s.x, s.z);
    if (s.y < roof && heightAt(s.x, s.z) > roof - 1.5) { s.x = bx; s.z = bz; s.leap = 0; } // no climbing through the cave roof
    if (isSheer(s.x, s.z)) { s.x = bx; s.z = bz; s.leap = 0; }
    s.y = heightAt(s.x, s.z);
    s.climbDistance += Math.hypot(s.x - bx, s.y - by, s.z - bz);
    const after = gradAt(s.x, s.z);
    if (after.s < 0.95) {
      s.mode = 'ground'; s.leap = 0; s.vx = s.vz = 0;
      if (up > 0.2) { // pull yourself over the edge
        const x = s.x + ux * 0.55, z = s.z + uz * 0.55; s.mode = 'mantle';
        s.mantle = { t: 0, x0: bx, y0: heightAt(bx, bz), z0: bz, x1: x, y1: heightAt(x, z), z1: z }; s.x = bx; s.z = bz; s.y = s.mantle.y0; s.events.push('top');
      }
    } else if (!input.climb || s.stamina <= 0) {
      s.mode = 'air'; s.leap = 0; s.vx = -ux * 1.2; s.vz = -uz * 1.2; s.vy = 0; s.y += 0.02; s.events.push('slip');
    }
  } else if (s.mode === 'mantle') {
    const m = s.mantle; m.t += dt; const f = Math.min(1, m.t / MANTLE), up = 1 - (1 - f) ** 3, on = f * f * (3 - 2 * f);
    s.x = m.x0 + (m.x1 - m.x0) * on; s.z = m.z0 + (m.z1 - m.z0) * on; s.y = Math.max(m.y0 + (m.y1 - m.y0) * up, heightAt(s.x, s.z));
    if (f >= 1) { s.mode = 'ground'; s.mantle = null; pushOut(s); s.y = heightAt(s.x, s.z); }
  } else {
    s.ground = Math.max(0, s.ground - dt);
    if (s.wantJump > 0 && s.ground > 0 && s.vy <= 0 && s.tumble <= 0 && s.stamina > 4) jump(s, mx, mz); // just after stepping off an edge
    // High shots support part of Bruno's weight over a long approach.
    const gravity = swinging ? GRAVITY * (1 - .55 * s.web.lift * Math.min(1, s.web.length / 8))
      : s.vy > 0 ? GRAVITY * (input.hold === false ? 1.7 : 1) : FALL_GRAVITY;
    s.vy = s.diving ? Math.max(-48, s.vy - 70 * dt) : Math.max(-32, s.vy - gravity * dt);
    const steer = swinging ? 20 : 7, cap = s.launched ? 25 : s.giant ? 14 : RUN;
    s.vx += (mx * steer + (input.wind || 0) * 1.5) * dt; s.vz += mz * steer * dt;
    if (swinging) reelWeb(s, dt);
    const hv = Math.hypot(s.vx, s.vz); if (hv > cap) { s.vx *= cap / hv; s.vz *= cap / hv; }
    if (swinging && hv > .1) turn(s, Math.atan2(s.vx, s.vz), dt);
    else if (wants) turn(s, Math.atan2(mx, mz), dt * 0.5);
    const oldX = s.x, oldZ = s.z, oldY = s.y;
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
    if (swinging) constrainWeb(s);
    pushOut(s, s.giant ? .72 : .35);
    if (s.launched || s.giant) {
      const roof = ceilingAt(s.x, s.z);
      const height = s.giant ? 3.3 : 1.85;
      if (s.y + height > roof && oldY < roof) { s.y = roof - height; s.vy = Math.min(0, s.vy); }
      if (heightAt(s.x, s.z) > s.y + .35) {
        s.x = oldX; s.z = oldZ; s.vx = s.vz = 0; s.web = null;
      }
    }
    if (!s.diving && input.climb && s.vy > -13 && s.vy < 3) {
      const g = gradAt(s.x, s.z);
      if (heightAt(s.x, s.z) > s.y - 0.5 && g.s > WALKABLE + 0.35 && tryGrab(s, 0, 0)) return;
      if (wants && tryGrab(s, mx, mz)) return;
    }
    const h = heightAt(s.x, s.z);
    if (h >= s.y) {
      const g = gradAt(s.x, s.z);
      if (g.s < 1.6) { s.y = h; land(s, -s.vy); }
      else { // scrape down the rock face
        const push = Math.min(0.5, (h - s.y) / g.s + 0.01);
        s.x -= (g.gx / g.s) * push; s.z -= (g.gz / g.s) * push;
        const into = (s.vx * g.gx + s.vz * g.gz) / g.s;
        if (into > 0) { s.vx -= (into * g.gx) / g.s; s.vz -= (into * g.gz) / g.s; }
        if (s.vy < 0) s.vy *= 1 - 0.6 * dt;
        if (heightAt(s.x, s.z) > s.y) s.y = heightAt(s.x, s.z);
      }
    }
  }
  if (s.y < ABYSS_Y) die(s);
}

function jump(s, mx, mz) {
  spend(s, 5);
  if (s.giant && Math.hypot(mx, mz) > .1) {
    s.vx = mx * 11; s.vz = mz * 11;
  }
  s.vy = s.giant ? 12 : JUMP; s.mode = 'air'; s.y += 0.02; s.wantJump = s.ground = 0; s.events.push('jump'); }
function turn(s, to, dt) {
  let d = (to - s.yaw) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
  s.yaw += d * (1 - Math.exp(-11 * dt));
}

export function animOf(s) {
  if (s.dead > 0) return 'dead';
  if (s.tumble > 0) return 'tumble';
  if (s.mode === 'climb') return s.moving > 0.1 ? 'climb' : 'hang';
  if (s.mode === 'mantle') return 'mantle';
  if (s.mode === 'air') return s.vy < -9 ? 'fall' : 'jump';
  if (s.braced && s.moving < 1) return 'brace';
  return s.moving > 4.6 ? 'run' : s.moving > 0.4 ? 'walk' : 'idle';
}

export function shock(s, x, z, power = 0) {
  if (s.dead) return;
  struck(s, Math.round(25 * (1 + power)));
  if (s.dead) return;
  const k = (6 + power * 4) / (Math.hypot(s.x-x, s.z-z) || 1);
  s.vx = (s.x-x)*k; s.vz = (s.z-z)*k; s.vy = 5 + power * 3;
  s.mode = 'air'; s.launched = true; s.ground = s.wantJump = 0;
}
