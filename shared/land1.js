// Level 1 as real rock. The mountain keeps its exact shape from world.js, so ghosts, the server and the story still fit,
// but cliffs are now weathered and full of ledges and broken blocks, and the ice cave has a real roof.
import * as W from './world.js';
import { Field, Quarry, toLand, join, noise3, randoms, smooth, weather } from './stone.js';

const F = new Field(W.X0, W.Z0, W.NX, W.NZ, 1, W.heights), Q = new Quarry(), r = randoms(1974);
// Broken blocks on the cliffs, all dipping the same way, and small ledges to rest on.
for (let gx = -46; gx < 46; gx += 2.3) for (let gp = 36; gp < 244; gp += 2.3) {
  const a = r(), b = r(), c = r(), d = r(), x = gx + a * 2.3, p = gp + b * 2.3, z = W.zOf(p); if (W.gradAt(x, z).s < 2.2 || W.inCave(x, z) || (p > 122 && p < 173) || (p > 180 && p < 216)) continue;
  const g = W.gradAt(x, z, 0.8), yaw = Math.atan2(-g.gx, -g.gz), y = W.heightAt(x, z), s = d ** 2; // the front of the block looks out of the wall
  if (c < 0.17) Q.block(x, y, z, 1.1 + s * 1.3, 0.34 + s * 0.2, 0.75 + s * 0.35, yaw, 0.04, (d - 0.5) * 0.12, 0.16);
  else if (c < 0.75) Q.block(x - Math.sin(yaw) * 0.25, y, z - Math.cos(yaw) * 0.25, 0.55 + s * 1.5, 0.45 + a * 0.4 + s * 0.8, 0.55 + s * 0.6, yaw + (b - 0.5), 0.1 + (a - 0.5) * 0.3, -0.17 + (d - 0.5) * 0.16, 0.14 + s * 0.12);
}
export const last = { soil: 0, cave: false };
// The mountain over the ice cave.
function lid(x, y, z) {
  const p = W.pOf(z); if (p < 122.5 || p > 162.5) return 9;
  const c = W.pathX(p), side = Math.abs(x - c) - 10.5; if (side > 4) return 9;
  const base = W.heightAt(W.pathX(Math.max(W.CAVE.from, Math.min(W.CAVE.roofTo, p))), z), low = base + 6.4 + (W.noise(x / 2.2, p / 2.2) - 0.5) * 2, top = base + 25 + (W.noise(x / 6, p / 6) - 0.5) * 4;
  return Math.max((low - y) * 0.62, (y - top) * 0.8, side * 0.8, W.CAVE.from - p, p - W.CAVE.roofTo);
}
function dist(x, y, z) {
  const st = F.steep(x, z), e = Q.at(x, y, z); let d = F.dist(x, y, z); const flat = d;
  if (e) for (const s of e[0]) { const q = s.d(x, y, z); if (q < d + 0.35) d = join(d, q, 0.35); }
  const roof = lid(x, y, z); last.cave = roof < 9 && roof > 0 && y < W.heightAt(x, z) + 7; if (roof < d + 0.6) d = join(d, roof, 0.6);
  const k = Math.max(st, d < flat - 0.05 ? 1 : 0); if (k > 0.01) d += weather(d, x, y, z) * k * 0.8;
  last.soil = 1 - k; return d > 4 ? 4 : d < -4 ? -4 : d;
}
const range = (x, z) => { let lo = 1e9, hi = -1e9; for (let i = 0; i <= 16; i += 2) for (let j = 0; j <= 16; j += 2) { const h = W.heightAt(x + i, z + j); if (h < -900) continue; lo = Math.min(lo, h); hi = Math.max(hi, h); } if (lo > 1e8) return null; const p = W.pOf(z); if (p > W.CAVE.from - 1 && p < W.CAVE.roofTo + 17 && Math.abs(x + 8 - W.pathX(p)) < 20) hi += 6; return [Math.max(-48, lo - 1.5), hi + 2.5]; };
export const LAND1 = toLand(dist, {
  id: 1, camps: W.CAMPFIRES, face: Math.PI, abyss: W.ABYSS_Y, edge: null, last, range, field: F, pushOut: W.pushOut, ice: W.isIce,
  // Smooth ice beside the cave mouth: no grip at all, also not on the rock above the entrance.
  sheer: (x, y, z) => W.isSheer(x, z) || (W.pOf(z) > 123.5 && W.pOf(z) < 130 && Math.abs(x - W.pathX(W.pOf(z))) < 11 && y > W.heightAt(W.pathX(W.pOf(z)), z) + 4.6),
});
