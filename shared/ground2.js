// What ghosts, blows and shadows need to know about the Level 2 land. The game uses it, and so does the room server.
import { CAMPS, LAND2 } from './rock.js';

const { dist, cast, floorAt, slope, field: F } = LAND2, out = { x: 0, y: 1, z: 0 };
// who: gives the climbers on the mountain. The land is big, so the ghosts live around them.
export function ground2(who) {
  const some = (rng) => { const l = who(); return l[Math.floor(rng() * l.length)] ?? CAMPS[0]; };
  const heightAt = (x, z, y = some(Math.random).y) => floorAt(x, y, z, 0.55, 9) ?? (dist(x, y + 0.55, z) < 0.02 ? F.heightAt(x, z) : y - 9);
  const home = (rng = Math.random) => { const p = some(rng), a = rng() * 6.283, r = 26 + rng() * 34, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; return { x, z, y: Math.max(F.heightAt(x, z), p.y - 12) + 1.5 }; };
  return {
    wild: true, heightAt, feetAt: heightAt, inCave: () => false, icicles: [], camps: CAMPS, solid: (x, y, z, pad = 0) => dist(x, y, z) < pad, wakes: (p) => p.y > 16 || Math.hypot(p.x - CAMPS[0].x, p.z - CAMPS[0].z) > 75,
    get start() { const p = some(Math.random); return { x: p.x + 25, y: p.y + 6, z: p.z + 25 }; }, homes: (rng) => Array.from({ length: 8 }, () => home(rng)),
    gradAt(x, z, e, y = some(Math.random).y) { const h = floorAt(x, y, z, 0.55, 9); if (h === null) return { gx: 0, gz: 0, s: 0 }; slope(x, h + 0.04, z, 0.2, out); const k = Math.max(0.3, out.y), gx = -out.x / k, gz = -out.z / k; return { gx, gz, s: Math.hypot(gx, gz) }; },
    ceilingAt(x, z, y = some(Math.random).y) { const t = cast(x, y + 0.8, z, 0, 1, 0, 14); return t < 0 ? 1e9 : y + 0.8 + t; },
    clear(p, x, y, z) { const dx = x - p.x, dy = y - p.y - 1, dz = z - p.z, l = Math.hypot(dx, dy, dz); return l < 0.3 || cast(p.x, p.y + 1, p.z, dx / l, dy / l, dz / l, l - 0.2) < 0; },
    // Ghosts that lost everybody find a new home close to somebody.
    free(g) { const l = who(); if (l.length && !g.launch && l.every((p) => Math.hypot(g.x - p.x, g.z - p.z) > 90)) { const h = home(); g.x = h.x; g.y = h.y; g.z = h.z; if (g.home) g.home = h; } },
  };
}
