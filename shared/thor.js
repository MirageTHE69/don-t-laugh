// Thor's rules, without pictures, so tests can check them: finding the mask, the storm energy, the hammer and the lightning.
export const THOR_TIME = 60, WAKE = 2.6; // seconds of power in a full mask; how long the armour needs to arrive
export const COST = { fly: 5, bolt: 6 }, HAMMER = { speed: 32, range: 34, damage: 50 }, BOLT = { radius: 5.5, damage: 75, range: 60, charge: 0.75 };

export class Thunder {
  runes = [false, false, false]; owned = false; on = false; energy = THOR_TIME; bonus = 0; waking = 0; hammer = null; events = [];
  get full() { return THOR_TIME + this.bonus; }
  get ready() { return this.runes.every(Boolean); } // all three stones shine: the altar opens
  touch(i) { if (this.runes[i] !== false) return false; this.runes[i] = true; return true; }
  take() { if (!this.ready || this.owned) return false; this.owned = true; this.energy = this.full; return true; }
  wear() { if (!this.owned || this.on || this.energy < 8) return false; this.on = true; this.waking = WAKE; this.events.push('summon'); return true; }
  remove(why = 'off') { if (!this.on) return; this.on = false; this.waking = 0; this.hammer = null; this.events.push(why); }
  spend(n) { if (!this.on || this.waking > 0 || this.energy < n) return false; this.energy -= n; return true; }
  // near: beside a campfire. storm: 0 to 1, how much lightning is in the air.
  update(dt, near = false, storm = 0) {
    if (this.waking > 0) { this.waking = Math.max(0, this.waking - dt); if (!this.waking) this.events.push('awake'); return; }
    if (this.on) { this.energy = Math.max(0, Math.min(this.full, this.energy + (storm * 1.3 - 1) * dt)); if (!this.energy) this.remove('empty'); } else if (this.owned) this.energy = Math.min(this.full, this.energy + (0.6 + (near ? 11 : 0) + storm * 4) * dt);
  }
  throwHammer(from, dir) {
    if (!this.on || this.waking > 0 || this.hammer) return false; const l = Math.hypot(dir.x, dir.y, dir.z) || 1;
    this.hammer = { x: from.x, y: from.y, z: from.z, dx: dir.x / l, dy: dir.y / l, dz: dir.z / l, gone: 0, back: false, hits: new Set(), age: 0 }; this.events.push('throw'); return true;
  }
  // It flies straight, turns around at a rock or at the end of its way, and always comes home, also through stone.
  stepHammer(dt, hand, cast, ghosts = []) {
    const h = this.hammer, struck = []; if (!h) return struck; h.age += dt; let go = HAMMER.speed * dt;
    if (!h.back) {
      const t = cast(h.x, h.y, h.z, h.dx, h.dy, h.dz, go + 0.25), wall = t >= 0; if (wall) go = Math.max(0, t - 0.2);
      const x = h.x, y = h.y, z = h.z; h.x += h.dx * go; h.y += h.dy * go; h.z += h.dz * go; h.gone += go; this.#sweep(h, x, y, z, ghosts, struck);
      if (wall) { h.back = true; h.hits.clear(); this.events.push('clang'); } else if (h.gone >= HAMMER.range) { h.back = true; h.hits.clear(); }
    } else {
      go *= 1 + Math.min(1.5, h.age * 0.5); const dx = hand.x - h.x, dy = hand.y - h.y, dz = hand.z - h.z, d = Math.hypot(dx, dy, dz);
      if (d <= go + 0.35) { this.hammer = null; this.events.push('catch'); return struck; }
      const x = h.x, y = h.y, z = h.z; h.x += (dx / d) * go; h.y += (dy / d) * go; h.z += (dz / d) * go; this.#sweep(h, x, y, z, ghosts, struck);
    }
    return struck;
  }
  // Every ghost close to the line it just flew.
  #sweep(h, x, y, z, ghosts, struck) {
    const vx = h.x - x, vy = h.y - y, vz = h.z - z, l2 = vx * vx + vy * vy + vz * vz || 1;
    ghosts.forEach((g, i) => { if (h.hits.has(i) || ['sleep', 'banished', 'ask'].includes(g.mode)) return; const gy = g.y + (i ? 0.1 : 0.65), t = Math.max(0, Math.min(1, ((g.x - x) * vx + (gy - y) * vy + (g.z - z) * vz) / l2)); if (Math.hypot(x + vx * t - g.x, y + vy * t - gy, z + vz * t - g.z) < (i ? 0.95 : 1.25)) { h.hits.add(i); struck.push(i); } });
  }
}
export const inBolt = (g, p, r = BOLT.radius) => !['sleep', 'banished', 'ask'].includes(g.mode) && Math.hypot(g.x - p.x, g.y - p.y, g.z - p.z) < r;
// Slot 4 of the backpack stays empty until the mask is found.
export const THOR = 'thor';
