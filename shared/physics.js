// Player movement. No graphics in here, so tests can climb the mountain too.
import { heightAt, gradAt, pushOut, ceilingAt, isIce, isSheer, CAMPFIRES, ABYSS_Y } from './world.js';

export const WALKABLE = 1.15;
const GRAVITY = 19, FALL_GRAVITY = 25, COYOTE = 0.13, BUFFER = 0.15, MANTLE = 0.42, WALK = 3.6, RUN = 6.2, JUMP = 6.4, CLIMB_UP = 2.4, CLIMB_SIDE = 2;

export function createPlayer(camp = 0, slot = 0) {
  const c = CAMPFIRES[camp], a = 0.6 + slot * 1.5;
  const x = c.x + Math.cos(a) * 2.2, z = c.z + Math.sin(a) * 2.2;
  return {
    x, y: heightAt(x, z), z, vx: 0, vy: 0, vz: 0, yaw: Math.PI, mode: 'ground', stamina: 100, health: 100,
    rest: 0, tired: false, tumble: 0, leap: 0, dead: 0, camp, slot, moving: 0, ground: 0, wantJump: 0, heavy: 0, mantle: null, cvx: 0, cvy: 0, events: [],
  };
}

function die(s) {
  if (s.dead > 0) return;
  s.dead = 3.2; s.health = 0; s.mode = 'dead'; s.vx = s.vz = 0; s.events.push('died');
}
// Pip catches you and throws you.
export function thrown(s, dx, dz) {
  if (s.dead > 0) return;
  s.health = Math.max(0, s.health - 40); s.events.push('caught');
  if (s.health <= 0) { die(s); return; }
  s.mode = 'air'; s.leap = 0; s.y += 0.1; s.vy = 6.5; s.vx = dx * 5; s.vz = dz * 5; s.tumble = 1.7;
}
// An icicle lands on you.
export function struck(s) {
  if (s.dead > 0) return;
  s.health = Math.max(0, s.health - 25); s.events.push('hurt');
  if (s.health <= 0) { die(s); return; }
  if (s.mode === 'climb') { s.mode = 'air'; s.vy = 0; s.y += 0.02; }
  s.leap = 0; s.tumble = 1.2;
}
function spend(s, n) {
  s.stamina = Math.max(0, s.stamina - n); s.rest = 0.7;
  if (s.stamina === 0 && !s.tired) { s.tired = true; s.events.push('exhausted'); }
}
function land(s, speed) {
  s.mode = 'ground'; s.vy = 0;
  if (speed > 5) { s.events.push('land'); s.heavy = Math.min(0.45, (speed - 4) * 0.035); } // a hard landing slows you for a moment
  if (speed > 13) {
    s.health = Math.max(0, s.health - (speed - 13) * 8.2);
    s.tumble = 1.1 + (speed - 13) * 0.08; s.events.push('hurt');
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
      s.x = x; s.z = z; s.y = h; s.vx = s.vy = s.vz = s.cvx = s.cvy = 0; s.mode = 'climb'; s.wantJump = 0; s.events.push('grab');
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

  let { mx, mz } = input;
  if (s.tumble > 0) { s.tumble -= dt; mx = mz = 0; }
  s.wantJump = input.jump ? BUFFER : Math.max(0, s.wantJump - dt);
  s.heavy = Math.max(0, s.heavy - dt);
  const wants = Math.hypot(mx, mz) > 0.1;
  s.moving = 0;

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
    if (s.wantJump > 0 && s.tumble <= 0 && s.stamina > 4) jump(s);
    else {
      const g = gradAt(s.x + s.vx * dt, s.z + s.vz * dt);
      if (g.s > WALKABLE) {
        const into = (s.vx * g.gx + s.vz * g.gz) / g.s;
        if (into > 0) { s.vx -= (into * g.gx) / g.s; s.vz -= (into * g.gz) / g.s; }
      }
      const ox = s.x, oz = s.z;
      s.x += s.vx * dt; s.z += s.vz * dt; const log = pushOut(s);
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
    if (input.jump && s.leap <= 0 && s.stamina > 15) { spend(s, 15); s.leap = 0.32; s.events.push('leap'); }
    let up = input.fwd * CLIMB_UP, side = input.side * CLIMB_SIDE;
    if (s.leap > 0) { s.leap -= dt; up = 6.5; }
    // Arms pull with a rhythm, and movement eases in and out.
    s.cvy += (up - s.cvy) * (1 - Math.exp(-(s.leap > 0 ? 30 : 9) * dt)); s.cvx += (side - s.cvx) * (1 - Math.exp(-9 * dt)); up = s.cvy; side = s.cvx;
    s.moving = Math.hypot(up, side);
    spend(s, (s.moving > 0.1 ? 11 : 4) * dt);
    const bx = s.x, bz = s.z, flat = (up * dt) / Math.sqrt(1 + g.s * g.s);
    s.x += ux * flat - uz * side * dt; s.z += uz * flat + ux * side * dt;
    const roof = ceilingAt(s.x, s.z);
    if (s.y < roof && heightAt(s.x, s.z) > roof - 1.5) { s.x = bx; s.z = bz; s.leap = 0; } // no climbing through the cave roof
    if (isSheer(s.x, s.z)) { s.x = bx; s.z = bz; s.leap = 0; }
    s.y = heightAt(s.x, s.z);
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
    if (s.wantJump > 0 && s.ground > 0 && s.vy <= 0 && s.tumble <= 0 && s.stamina > 4) jump(s); // just after stepping off an edge
    s.vy = Math.max(-32, s.vy - (s.vy > 0 ? GRAVITY * (input.hold === false ? 1.7 : 1) : FALL_GRAVITY) * dt);
    s.vx += (mx * 7 + (input.wind || 0) * 1.5) * dt; s.vz += mz * 7 * dt;
    const hv = Math.hypot(s.vx, s.vz); if (hv > RUN) { s.vx *= RUN / hv; s.vz *= RUN / hv; }
    if (wants) turn(s, Math.atan2(mx, mz), dt * 0.5);
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; pushOut(s);
    if (input.climb && s.vy > -13 && s.vy < 3) {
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

function jump(s) { spend(s, 5); s.vy = JUMP; s.mode = 'air'; s.y += 0.02; s.wantJump = s.ground = 0; s.events.push('jump'); }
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
