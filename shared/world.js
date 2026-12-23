// The mountain. Pure maths, shared by the game, the server and the tests.
// The climb goes towards -z. "p" is progress up the mountain: p = 90 - z.
export const X0 = -56, Z0 = -190, NX = 113, NZ = 295; // 1 metre grid
export const zOf = (p) => 90 - p;
export const pOf = (z) => 90 - z;
export const ABYSS_Y = -40;

function hash(x, y) {
  let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const f = (t) => t * t * (3 - 2 * t);
  const u = f(x - xi), v = f(y - yi);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);

// Zones, in climbing order. "from" is progress up the mountain.
export const ZONES = [
  { from: -99, name: 'Dead Village', hint: 'Nobody has lived here for fifty years' },
  { from: 62, name: 'Whispering Forest', hint: 'Dry twigs snap loudly. Walk around them' },
  { from: 126, name: 'Ice Caves', hint: 'Echoes travel far, and noise brings down the icicles' },
  { from: 180, name: 'Howling Ridge', hint: 'When the wind whistles, stand still and hold left click' },
  { from: 215, name: 'Bell Summit', hint: 'He is waiting at the top' },
];
export const zoneAt = (z) => { let i = 0; while (i < ZONES.length - 1 && pOf(z) >= ZONES[i + 1].from) i++; return i; };
export const CAVE = { from: 127, roofTo: 158, to: 172 }, RIDGE = { from: 183, to: 212 };
const caveX = (p) => 9 * Math.sin((p - 128) / 9), ridgeX = (p) => 7 * Math.sin((p - 182) / 10);
// The middle of the easiest way up.
export function pathX(p) {
  if (p < 128) return 0;
  if (p < 172) return caveX(p);
  if (p < 182) return caveX(172) * (1 - (p - 172) / 10);
  return p < 212 ? ridgeX(p) : ridgeX(212) * Math.max(0, 1 - (p - 212) / 5);
}
const caveHalf = (p) => 4.6 + noise(p / 5, 21) * 1.8 + clamp01((p - 157) / 5) * 1.5;

// [progress, height, thickness, wobble]
const CLIFFS = [
  [42, 6, 1.8, 6], [61, 10, 2.6, 7], [98, 12, 3, 8], [111, 9, 2.4, 5],
  [198, 6, 1.8, 0.6], [220, 11, 2.8, 4], [236, 12, 3, 4],
];
function rawHeight(x, z) {
  const p = pOf(z);
  let h = 0, cliff = 0;
  CLIFFS.forEach(([cp, H, w, wob], i) => {
    const t = clamp01((p - cp - (noise(x / 9 + 40, i * 7.3) - 0.5) * 2 * wob) / w);
    h += H * t;
    if (t > 0 && t < 1) cliff = 1;
  });
  // A wall of ice with a winding cave through it, ending in a chimney open to the sky.
  const wall = 29 * clamp01((p - 126 - (noise(x / 6, 77) - 0.5) * 2) / 3.2) * clamp01((Math.abs(x - caveX(Math.min(p, 172))) - caveHalf(p)) / 2.2);
  const chimney = 13 * clamp01((p - 160) / 2.6) + 16 * clamp01((p - 169) / 3.2);
  h += Math.max(chimney, wall);
  if (p > 126 && p < 173 && wall > 1) cliff = 1;

  const ridge = clamp01((p - 180) / 4) * (1 - clamp01((p - 212) / 4));
  const calm = clamp01((p - 34) / 10) * (1 - clamp01((p - 243) / 5)) * (1 - ridge * 0.8);
  h += p * 0.04 + (noise(x / 8, z / 8) - 0.5) * (0.5 + 2.2 * calm);
  h += (noise(x * 0.9, z * 0.9) - 0.5) * (0.15 + 0.35 * calm + cliff * 0.9);
  // The world ends in a drop on every side, and the ridge is barely wide enough to walk.
  const wide = 38 + noise(z / 7, x > 0 ? 3 : 9) * 7, thin = 3.1 + noise(z / 3, 5) * 0.9;
  const side = Math.abs(x - ridgeX(p) * ridge) - (wide + (thin - wide) * ridge), deep = 75 + Math.max(0, p) * 0.6;
  h -= deep * clamp01(side / 9) + deep * clamp01((-4 - p) / 8) + deep * clamp01((p - 266) / 8);
  return h;
}

export const heights = new Float32Array(NX * NZ);
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) heights[j * NX + i] = rawHeight(X0 + i, Z0 + j);

// Matches the triangles that are drawn, so feet never sink or float.
export function heightAt(x, z) {
  const gx = x - X0, gz = z - Z0;
  const i = Math.floor(gx), j = Math.floor(gz);
  if (i < 0 || j < 0 || i >= NX - 1 || j >= NZ - 1) return -1000;
  const fx = gx - i, fz = gz - j, k = j * NX + i;
  const a = heights[k], b = heights[k + 1], c = heights[k + NX], d = heights[k + NX + 1];
  return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
}
export function gradAt(x, z, r = 0.45) {
  const gx = (heightAt(x + r, z) - heightAt(x - r, z)) / (2 * r);
  const gz = (heightAt(x, z + r) - heightAt(x, z - r)) / (2 * r);
  return { gx, gz, s: Math.hypot(gx, gz) };
}

function flatSpot(p0, p1, maxX = 14) {
  let best = null;
  for (let p = p0; p <= p1; p += 1) for (let x = -maxX; x <= maxX; x += 1) {
    let worst = 0;
    for (let a = 0; a < 8; a++) {
      const q = gradAt(x + Math.cos(a * 0.785) * 2.2, zOf(p) + Math.sin(a * 0.785) * 2.2);
      worst = Math.max(worst, q.s);
    }
    if (!best || worst < best.worst) best = { x, z: zOf(p), worst };
  }
  return { x: best.x, y: heightAt(best.x, best.z), z: best.z };
}
export const CAMPFIRES = [flatSpot(10, 16, 1), flatSpot(74, 90), flatSpot(117, 122, 8), flatSpot(174, 179, 8), flatSpot(226, 231, 10), flatSpot(244, 247, 8)];
export const CAMP_NAMES = ['Village fire', 'Forest fire', 'Cave mouth', 'Top of the chimney', 'Last ledge', 'Summit fire'];
export const BELL = { x: 0, y: heightAt(0, zOf(256)), z: zOf(256) };
export const BELL_RADIUS = 9;

// ---------- caves ----------
export const inCave = (x, z) => { const p = pOf(z); return p > CAVE.from && p < CAVE.to && Math.abs(x - caveX(p)) < caveHalf(p) + 2.5; };
export function ceilingAt(x, z) {
  const p = pOf(z); if (p < CAVE.from || p > CAVE.roofTo || Math.abs(x - caveX(p)) > 10.5) return Infinity;
  return heightAt(caveX(p), z) + 6.4 + (noise(x / 2.2, p / 2.2) - 0.5) * 2;
}
// The tall wall beside the cave mouth is far too high for anyone's arms, so it is smooth ice: no grip at all.
export const isSheer = (x, z) => { const p = pOf(z); return p > 123.5 && p < 132 && Math.abs(x - pathX(p)) > caveHalf(p) - 0.2; };
// Slippery ice on the cave floor.
export const isIce = (x, z) => { const p = pOf(z); return p > 131 && p < 159 && Math.abs(x - caveX(p)) < caveHalf(p) && noise(x / 4 + 9, p / 4) > 0.42; };
const cr = makeRng(404);
export const icicles = Array.from({ length: 18 }, (_, i) => { const p = 131 + i * 1.5, x = caveX(p) + (cr() - 0.5) * 6, z = zOf(p); return { x, z, y: ceilingAt(x, z), floor: heightAt(x, z) }; });
export const crystals = Array.from({ length: 34 }, (_, i) => {
  const p = 129 + i * 0.88, side = i % 2 ? 1 : -1, x = caveX(p) + side * (caveHalf(p) - 0.35), z = zOf(p);
  return { x, z, y: heightAt(x, z) + 0.1, side, s: 0.35 + cr() * 0.55, violet: cr() < 0.35, lamp: i % 5 === 2 };
});

// ---------- wind on the ridge ----------
// The same clock for everyone: calm, then a whistle, then a gust. Returns sideways speed.
export function windAt(z, ms) {
  const p = pOf(z), t = (ms / 1000) % 9, on = p > RIDGE.from && p < RIDGE.to;
  return { near: p > RIDGE.from - 14 && p < RIDGE.to + 8, warn: on && t > 4.8 && t < 6.4, push: on && t >= 6.4 ? (Math.floor(ms / 9000) % 2 ? 1 : -1) * 2.7 * Math.sin(((t - 6.4) / 2.6) * Math.PI) ** 0.5 : 0 };
}

// Scenery with collision.
export const houses = [], trees = [], rocks = [];
const rng = makeRng(1974);
const clear = (x, z, r) => (pOf(z) < 60 || pOf(z) > 100 || Math.abs(x) > 4.4) && (Math.abs(x) > 2.5 || pOf(z) < 100) && CAMPFIRES.every((c) => Math.hypot(c.x - x, c.z - z) > r + 3) && Math.hypot(BELL.x - x, BELL.z - z) > r + 6;
for (const [x, p, rot, w, d, h] of [
  [-12, 8, 0.25, 6, 5, 3.4], [13, 7, -0.3, 5, 6, 4], [-15, 20, 0.5, 5, 5, 4.4], [12, 19, -0.15, 6, 5, 3.2],
  [-24, 12, 0.9, 5, 6, 3.6], [25, 15, -0.7, 5, 5, 3.8], [-11, 31, 0.1, 5, 4.5, 3.4], [16, 30, -0.5, 5.5, 5, 4.2],
]) {
  const z = zOf(p);
  houses.push({ x, z, y: heightAt(x, z) - 0.3, rot, w, d, h, lit: rng() < 0.4 });
}
function scatter(list, count, p0, p1, minGap, make) {
  let tries = count * 25;
  while (count > 0 && tries-- > 0) {
    const x = (rng() - 0.5) * 74, p = p0 + rng() * (p1 - p0), z = zOf(p);
    if (gradAt(x, z, 1).s > 0.55 || !clear(x, z, 1)) continue;
    if (p < 38 && Math.abs(x) < 7) continue;
    if (houses.some((o) => Math.hypot(o.x - x, o.z - z) < 6)) continue;
    if ([...trees, ...rocks].some((o) => Math.hypot(o.x - x, o.z - z) < minGap)) continue;
    list.push({ x, z, y: heightAt(x, z), rot: rng() * 6.28, ...make() });
    count--;
  }
}
scatter(trees, 24, 2, 56, 4, () => ({ s: 0.8 + rng() * 0.6, dead: rng() < 0.75, r: 0.35 }));
scatter(trees, 75, 64, 98, 2.6, () => ({ s: 0.9 + rng() * 1.1, dead: rng() < 0.3, r: 0.4 }));
for (const [n, a, b] of [[16, 100, 122], [5, 174, 180], [9, 216, 242]]) scatter(trees, n, a, b, 3.5, () => ({ s: 0.6 + rng() * 0.5, dead: rng() < 0.6, r: 0.3 }));
for (const [n, a, b] of [[45, 2, 122], [6, 173, 180], [16, 216, 264]]) scatter(rocks, n, a, b, 3, () => { const s = 0.5 + rng() * 0.9; return { s, r: s * 0.85 }; });
// Dry twigs in the forest. Stepping on them is loud.
export const twigs = [];
scatter(twigs, 34, 65, 97, 3, () => ({ r: 1.15 }));
const spot = (p, dx = 0) => { const x = pathX(p) + dx, z = zOf(p); return { x, z, y: heightAt(x, z) }; };
export const NOTES = [
  { ...spot(27, 3), title: 'A notice on the school door', text: 'Pip, age 8, may not ring the practice bell again. The other children laugh so much that nobody can work.' },
  { ...spot(76, -6), title: 'A page from a small diary', text: 'The snow is cracking above the town. I told Mr. Aldo. He laughed. I told everybody. Everybody laughed. So I will go up and ring the big bell. Then they will listen.' },
  { ...spot(146, 1), title: 'Scratched into the ice', text: 'If I sing, I am not scared. The cave sings back. I pretend it is Mama.' },
  { ...spot(194), title: 'A letter from a mountain guide', text: 'We heard a child calling on the ridge. The wind was bad, so we turned back. I told the town we heard nothing. Tara must never know what our family did.' },
  { ...spot(251, 2), title: 'The last page', text: 'The bell is too heavy. It rang one time, very small. Down there they laughed. Then the snow came. Now I save a seat for everyone who laughed. You have their faces.' },
];

// Log seats beside each fire. Solid, but low enough to jump over.
export const seats = CAMPFIRES.flatMap((c) => [-1, 1].map((s) => { const a = s * 0.12, x = c.x + s * Math.cos(a) * 2.9, z = c.z + Math.sin(a) * s * 2.9; return { x, z, y: heightAt(x, z), turn: Math.PI / 2 - a, camp: c }; }));
const logs = seats.flatMap((t) => [-0.6, -0.2, 0.2, 0.6].map((k) => ({ x: t.x + Math.cos(t.turn) * k, z: t.z - Math.sin(t.turn) * k, y: t.y, r: 0.2 })));

// Is this point inside a house? Keeps the camera outside.
export const inHouse = (x, y, z, pad = 0.3) => houses.some((b) => { const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = x - b.x, dz = z - b.z; return y < b.y + b.h + 1.2 && Math.abs(dx * c - dz * s) < b.w / 2 + pad && Math.abs(dx * s + dz * c) < b.d / 2 + pad; });

export function pushOut(o, radius = 0.35) {
  let log = null;
  for (const t of logs) { const dx = o.x - t.x, dz = o.z - t.z, r = t.r + radius * 0.7, d = Math.hypot(dx, dz); if (d < r && d > 0.001 && o.y < t.y + 0.38) { o.x = t.x + (dx * r) / d; o.z = t.z + (dz * r) / d; log = { x: -dx / d, z: -dz / d, top: t.y + 0.38 }; } }
  for (const list of [trees, rocks]) for (const t of list) {
    const dx = o.x - t.x, dz = o.z - t.z, r = t.r + radius, d = Math.hypot(dx, dz);
    if (d < r && o.y < t.y + (list === rocks ? t.s * 0.9 : 5)) {
      const k = d > 0.001 ? r / d : 1;
      o.x = t.x + (d > 0.001 ? dx * k : r); o.z = t.z + dz * k;
    }
  }
  for (const b of houses) {
    const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = o.x - b.x, dz = o.z - b.z;
    let lx = dx * c - dz * s, lz = dx * s + dz * c;
    const hx = b.w / 2 + radius, hz = b.d / 2 + radius;
    if (Math.abs(lx) < hx && Math.abs(lz) < hz && o.y < b.y + b.h + 1) {
      if (hx - Math.abs(lx) < hz - Math.abs(lz)) lx = hx * Math.sign(lx || 1); else lz = hz * Math.sign(lz || 1);
      o.x = b.x + lx * c + lz * s; o.z = b.z - lx * s + lz * c;
    }
  }
  return log; // the way towards a log you are touching, if any
}
