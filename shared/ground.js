// What the ground is like for ghosts, fights, shadows and feet. Level 1 answers from its height map (the server uses this too).
// Level 2 swaps in its own rock, where the answer also depends on how high you already are.
import { heightAt, gradAt, ceilingAt, inHouse, inCave, icicles, trees, rocks, CAMPFIRES, pOf, zOf, pathX } from './world.js';

const solid = (x, y, z, pad = 0) => inHouse(x, y, z, pad) || [trees, rocks].some((list) => list.some((o) => (x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + (pad ? 0.12 : 0)) ** 2 && y - (pad ? 0.35 : 0) < o.y + (list === rocks ? o.s * 0.9 : 5)));
const level1 = {
  wild: false, heightAt: (x, z) => heightAt(x, z), feetAt: (x, z) => heightAt(x, z), gradAt: (x, z, e) => gradAt(x, z, e), ceilingAt: (x, z) => ceilingAt(x, z), solid, inCave, icicles, camps: CAMPFIRES, free: null,
  // Can a blow travel from this body to that point?
  clear(p, x, y, z) {
    for (let i = 1; i <= 8; i++) {
      const u = i / 8, a = p.x + (x - p.x) * u, b = p.z + (z - p.z) * u, h = p.y + 1 + (y - p.y - 1) * u;
      if (h < heightAt(a, b) || h > ceilingAt(a, b) || solid(a, h, b)) return false;
    }
    return true;
  },
  wakes: (p) => pOf(p.z) > 46, start: { x: 0, y: heightAt(0, zOf(70)) + 1, z: zOf(70) },
  homes: (rng) => [30, 54, 78, 106, 137, 152, 196, 224].map((p) => { const x = pathX(p) + (rng() - 0.5) * (p > 125 && p < 215 ? 3 : 24), z = zOf(p); return { x, z, y: heightAt(x, z) + 1 }; }),
};
export const ground = { ...level1 };
export const useGround = (g) => Object.assign(ground, level1, g ?? {});
