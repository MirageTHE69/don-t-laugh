// The end of the story: ring the bell three times, then survive Pip's game. Runs wherever Pip runs.
import { heightAt, BELL, CAMPFIRES } from './world.js';

export const RINGS = 3, PULL_RANGE = 3.4, GATHER = 26; // metres
// Pip's game, in seconds. Each joke has a set-up, then a punch line you must not laugh at.
export const ASK = { rules: 5, jokes: [11, 21, 31], punch: 3.6, funny: 3.4, end: 41 };
export const isFunny = (t) => ASK.jokes.some((j) => t >= j + ASK.punch && t < j + ASK.punch + ASK.funny);
export const JOKES = [
  ['Why did the snowman come to our village?', 'He came down with everybody else.'],
  ['Knock knock. You must say: who is there.', 'Nobody. Nobody is there. For fifty years.'],
  ['What did the mountain say to Mr. Aldo?', 'Nothing. It just fell on him.'],
  ['Why can ghosts never tell a lie?', 'You can see right through us.'],
  ['What is small, and cold, and always behind you?', 'Me.'],
  ['Why did the climber bring a rope?', 'So he would not let himself down. He did anyway.'],
];
export const createFinale = (rng) => {
  const deck = JOKES.map((_, i) => i); for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  return { stage: 'ring', rings: 0, pull: 0, t: 0, rest: 0, wait: 0, gone: 0, deck, turn: 0 };
};
const near = (p, r) => Math.hypot(p.x - BELL.x, p.z - BELL.z) < r && Math.abs(p.y - BELL.y) < 8;
const mode = (g, m, target = 0) => { if (g.mode !== m) { g.mode = m; g.t = 0; } g.target = target; };
function calm(h, secs) { mode(h.pip, 'watch'); h.pip.cool = secs; for (const m of h.minis) { mode(m, 'drift'); m.cool = secs; } }

// After each ring he comes out of the dark for the nearest climber.
function anger(h, alive) {
  const g = h.pip, open = alive.filter((p) => !p.safe && near(p, GATHER)).sort((a, b) => near(b, 5) - near(a, 5)), d = Math.hypot(g.x - BELL.x, g.z - BELL.z) || 1;
  if (d > 20) { const k = 20 / d; g.x = BELL.x + (g.x - BELL.x) * k; g.z = BELL.z + (g.z - BELL.z) * k; g.y = Math.max(BELL.y + 3, heightAt(g.x, g.z) + 1); }
  if (open.length) { g.mode = 'hunt'; g.target = open[0].id; g.t = g.quiet = g.cool = 0; }
}

// players: everyone in the room. alive: those who can act, with "safe" (beside a fire) already worked out.
export function stepFinale(h, players, alive, dt, events) {
  const f = h.final; f.rest = Math.max(0, f.rest - dt); f.wait = Math.max(0, f.wait - dt);
  if (f.stage === 'ring') {
    const pulling = alive.filter((p) => p.pull && near(p, PULL_RANGE)).length;
    if (!pulling || f.rest > 0) { f.pull = Math.max(0, f.pull - dt * 0.03); return; }
    const here = players.filter((p) => near(p, GATHER)).length;
    if (here < players.length) { if (f.wait === 0) { f.wait = 3; events.push({ e: 'wait', here, need: players.length }); } return; }
    f.pull += (dt * (0.2 + 0.12 * (pulling - 1))) / (1 + f.rings * 0.2); // heavier every time, lighter together
    if (f.pull < 1) return;
    f.pull = 0; f.rings++; events.push({ e: 'ring', n: f.rings });
    if (f.rings < RINGS) { anger(h, alive); return; }
    // He stands between the climbers and the way home, so they have to turn round.
    const who = alive.find((p) => p.pull && near(p, PULL_RANGE)), fire = CAMPFIRES.at(-1), a = Math.atan2(fire.x - BELL.x, fire.z - BELL.z);
    Object.assign(f, { stage: 'ask', t: 0, gone: 0, x: BELL.x + Math.sin(a) * 4.6, z: BELL.z + Math.cos(a) * 4.6 }); events.push({ e: 'ask', id: who.id }); return;
  }
  // ---- Pip's game ----
  f.t += dt; const here = alive.filter((p) => near(p, GATHER)), funny = isFunny(f.t), g = h.pip;
  if (!here.length) { f.gone += dt; if (f.gone > 3) { Object.assign(f, { stage: 'ring', rings: RINGS - 1, pull: 0 }); calm(h, 8); } return; } f.gone = 0;
  const y = heightAt(f.x, f.z) + 0.35, k = 1 - Math.exp(-3 * dt), yaw = Math.atan2(BELL.x - f.x, BELL.z - f.z);
  g.x += (f.x - g.x) * k; g.y += (y - g.y) * k; g.z += (f.z - g.z) * k; g.yaw = yaw; mode(g, 'ask');
  h.minis.forEach((m, i) => { // all the little ghosts come to watch
    const a = yaw + Math.PI + (i - (h.minis.length - 1) / 2) * 0.42, r = 4.4 + (i % 2) * 0.8, x = BELL.x + Math.sin(a) * r * 1.5, z = BELL.z + Math.cos(a) * r * 1.5;
    m.x += (x - m.x) * k; m.z += (z - m.z) * k; m.y += (heightAt(x, z) + 0.9 + (i % 3) * 0.35 - m.y) * k; m.yaw = Math.atan2(BELL.x - m.x, BELL.z - m.z); mode(m, funny ? 'laugh' : 'watch');
  });
  const loud = f.t > ASK.rules + 2 && here.find((p) => p.noise >= 0.95), done = f.t >= ASK.end;
  if (!loud && !done) return;
  events.push(loud ? { e: 'end', kind: 'laughed', id: loud.id } : { e: 'end', kind: 'listened', id: 0 });
  Object.assign(f, { stage: 'ring', rings: 0, pull: 0, t: 0, rest: 40, turn: (f.turn + ASK.jokes.length) % JOKES.length }); calm(h, 40);
}
// What the screens need: stage, rings, pull (0 to 1), seconds into Pip's game, the first joke, resting?
export const packFinale = ({ final: f }) => [f.stage, f.rings, Math.round(f.pull * 100) / 100, Math.round(f.t * 100) / 100, ASK.jokes.map((_, i) => f.deck[(f.turn + i) % JOKES.length]), f.rest > 0 ? 1 : 0];
