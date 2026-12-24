// Every sound is made in code: footsteps, voices, wind, bells and the music.
let ac, out, master, bus, wet, songs, noiseBuf, brown, wind = [], fireGain, rumble; const ear = { x: 0, y: 0, z: 0, yaw: 0 };
export const audio = () => ({ ac, out, end: master });
export const listen = (x, y, z, yaw) => Object.assign(ear, { x, y, z, yaw });
const R = (a, b) => a + Math.random() * (b - a);

export function startSound() {
  if (ac) { ac.resume(); return; }
  ac = new AudioContext(); out = ac.createDynamicsCompressor(); out.threshold.value = -16; out.ratio.value = 5; const cap = ac.createDynamicsCompressor(), end = ac.createGain(); cap.threshold.value = -6; cap.ratio.value = 20; cap.knee.value = 2; cap.attack.value = 0.001; cap.release.value = 0.12; end.gain.value = 0.72; master = end; out.connect(cap).connect(end).connect(ac.destination);
  const sr = ac.sampleRate; bus = ac.createGain(); bus.gain.value = 0.95; bus.connect(out);
  // A big, cold echo.
  const len = sr * 2.8, ir = ac.createBuffer(2, len, sr); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += (Math.random() * 2 - 1 - lp) * (0.75 - t * 0.6); d[i] = lp * (1 - t) ** 2.6 * (i < sr * 0.012 ? 0.2 : 1); } }
  const hall = ac.createConvolver(); hall.buffer = ir; wet = ac.createGain(); wet.gain.value = 0.5; wet.connect(hall).connect(out);
  songs = ac.createGain(); songs.gain.value = 0.8; songs.connect(out); const ms = ac.createGain(); ms.gain.value = 0.5; songs.connect(ms).connect(hall);
  const make = (secs, f) => { const b = ac.createBuffer(1, sr * secs, sr), d = b.getChannelData(0); f(d); return b; };
  noiseBuf = make(3, (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
  brown = make(6, (d) => { let v = 0; for (let i = 0; i < d.length; i++) { v = (v + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = v * 3.5; } for (let i = 0; i < 4000; i++) { const f = i / 4000; d[i] = d[i] * f + d[d.length - 4000 + i] * (1 - f); } });
  const loop = (buf, type, f, q, pan = 0) => { const n = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner(); n.buffer = buf; n.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; p.pan.value = pan; n.connect(b).connect(g).connect(p).connect(bus); n.start(0, Math.random() * 2); return { b, g, p }; };
  wind = [loop(brown, 'lowpass', 420, 0.5), loop(noiseBuf, 'bandpass', 420, 2.2, -0.6), loop(noiseBuf, 'bandpass', 640, 5, 0.6)]; fireGain = loop(brown, 'lowpass', 700, 0.4).g; rumble = loop(brown, 'lowpass', 110, 0.8).g;
}
const place = (pos) => { // how loud, and which ear
  if (!pos) return [1, 0]; const dx = pos.x - ear.x, dz = pos.z - ear.z, d = Math.hypot(dx, (pos.y ?? ear.y) - ear.y, dz), v = Math.max(0, 1 - d / 42) ** 1.6; return [v, d < 0.5 ? 0 : Math.max(-0.85, Math.min(0.85, (-Math.cos(ear.yaw) * dx + Math.sin(ear.yaw) * dz) / Math.max(4, d)))];
};
function chain(vol, send, pan, at, len, attack, hold = 0) {
  const t = ac.currentTime + at, g = ac.createGain(), p = ac.createStereoPanner(); p.pan.value = pan; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack); if (hold) g.gain.setValueAtTime(vol, t + attack + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(len, attack + hold + 0.01));
  g.connect(p).connect(bus); if (send) { const s = ac.createGain(); s.gain.value = send; p.connect(s).connect(wet); } return [g, t];
}
function tone(f0, f1, len, vol, { type = 'sine', at = 0, send = 0.15, pan = 0, attack = 0.008, hold = 0 } = {}) {
  if (!ac || vol < 0.001) return; const [g, t] = chain(vol, send, pan, at, len, attack, hold), o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len); o.connect(g); o.start(t); o.stop(t + len + 0.05);
}
function hiss(f, len, vol, { type = 'bandpass', q = 0.9, at = 0, send = 0.1, pan = 0, attack = 0.003, to = f, hold = 0 } = {}) {
  if (!ac || vol < 0.001) return; const [g, t] = chain(vol, send, pan, at, len, attack, hold), n = ac.createBufferSource(), b = ac.createBiquadFilter(); n.buffer = noiseBuf; n.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + len); n.connect(b).connect(g); n.start(t, Math.random() * 2); n.stop(t + len + 0.05);
}

// ---------- voices ----------
// A buzzing throat pushed through mouth shapes. Nonsense words, but you can hear the feeling.
const MOUTH = { a: [800, 1250, 2600], e: [480, 1900, 2600], i: [310, 2250, 3000], o: [480, 860, 2450], u: [340, 720, 2300], m: [260, 1000, 2100] };
const THROAT = { bruno: [118, 1], mina: [212, 1.16], gogo: [92, 0.9], tara: [190, 1.12], pip: [335, 1.42], aldo: [104, 0.93], rosa: [200, 1.13], otto: [124, 1], ghost: [420, 1.6] };
function sing(who, vowel, f0, f1, len, vol, { at = 0, send = 0.2, pan = 0, breath = 0.12, wobble = 5, to = vowel, attack = 0.02 } = {}) {
  if (!ac || vol < 0.002) return; const size = THROAT[who]?.[1] ?? 1, [g, t] = chain(vol, send, pan, at, len, attack, len * 0.45), o = ac.createOscillator(), o2 = ac.createOscillator(), v = ac.createOscillator(), vg = ac.createGain(), mix = ac.createGain();
  for (const [s, k, d] of [[o, 1, 'sawtooth'], [o2, 1.006, 'triangle']]) { s.type = d; s.frequency.setValueAtTime(f0 * k, t); s.frequency.exponentialRampToValueAtTime(Math.max(40, f1 * k), t + len); s.connect(mix); } v.frequency.value = wobble; vg.gain.value = f0 * 0.018; v.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
  const n = ac.createBufferSource(), ng = ac.createGain(); n.buffer = noiseBuf; n.loop = true; ng.gain.value = breath; n.connect(ng).connect(mix); mix.gain.value = 0.9;
  MOUTH[vowel].forEach((f, i) => { const b = ac.createBiquadFilter(), bg = ac.createGain(); b.type = 'bandpass'; b.Q.value = 7 + i * 3; b.frequency.setValueAtTime(f * size, t); b.frequency.linearRampToValueAtTime(MOUTH[to][i] * size, t + len); bg.gain.value = [3.6, 2, 0.85][i]; mix.connect(b).connect(bg).connect(g); });
  for (const s of [o, o2, v, n]) { s.start(t); s.stop(t + len + 0.05); }
}
const vowels = 'aeiou';
// Speaks in time with the words on screen. Returns how long it takes.
export function say(who, text, { mood = 0, vol = 0.32, pos = null, send = 0.12 } = {}) {
  const [v, pan] = place(pos), base = THROAT[who]?.[0] ?? 130, words = text.replace(/[^a-z .,!?…]/gi, '').split(/\s+/); let at = 0.05; if (!ac) return words.length * 0.3; const up = 1 + mood * 0.28;
  words.forEach((w, wi) => {
    const syl = w.toLowerCase().match(/[aeiouy]+/g) ?? ['a'], ask = w.endsWith('?'), shout = w.endsWith('!') ? 1.12 : 1; syl.forEach((s, i) => { const c = vowels.includes(s[0]) ? s[0] : 'i', d = R(0.1, 0.15) / (1 + mood * 0.25), p = base * up * shout * (1.08 - (wi / words.length) * 0.16) * R(0.93, 1.08); if (Math.random() < 0.6) hiss(R(2200, 5200), 0.045, 0.05 * vol * v * 3, { at: at - 0.02, pan, send }); sing(who, c, p * 1.04, p * (ask && i === syl.length - 1 ? 1.35 : 0.95), d + 0.04, vol * v, { at, pan, send, to: vowels[(Math.random() * 5) | 0], breath: 0.1 }); at += d; });
    at += /[.!?…]$/.test(w) ? 0.28 : /,$/.test(w) ? 0.15 : 0.035;
  }); return at;
}
function haha(who, vol, { pos = null, n = 6, send = 0.25, at = 0, speed = 1 } = {}) { const [v, pan] = place(pos), b = (THROAT[who]?.[0] ?? 130) * R(1.35, 1.6), c = Math.random() < 0.7 ? 'a' : 'e'; for (let i = 0; i < n; i++) { const t = at + (i * R(0.145, 0.165)) / speed; hiss(1500, 0.07, vol * v * 0.3, { at: t, pan, send }); sing(who, c, b * (1.12 - i * 0.05) * R(0.97, 1.05), b * (0.92 - i * 0.05), 0.115 / speed, vol * v * (1 - i * 0.07), { at: t + 0.03, pan, send, breath: 0.25 }); } hiss(1100, 0.35, vol * v * 0.18, { at: at + (n * 0.16) / speed + 0.05, to: 1900, attack: 0.15, pan, send }); }
let me = 'bruno'; export const setVoice = (id) => { me = id; };
const effort = (vowel, a, b, len, vol) => { const f = THROAT[me][0]; sing(me, vowel, f * a, f * b, len, vol, { breath: 0.35, send: 0.12 }); };

// ---------- footsteps ----------
const STEP = {
  snow: (v, o) => { for (let i = 0; i < 5; i++) hiss(R(900, 2600), R(0.03, 0.06), v * R(0.12, 0.26), { ...o, at: i * R(0.014, 0.022), q: 1.6 }); hiss(260, 0.1, v * 0.35, { ...o, type: 'lowpass' }); },
  dirt: (v, o) => { hiss(210, 0.1, v * 0.6, { ...o, type: 'lowpass' }); hiss(R(1600, 2600), 0.05, v * 0.12, o); if (Math.random() < 0.5) hiss(R(3000, 4600), 0.03, v * 0.1, { ...o, at: 0.03, q: 3 }); },
  grass: (v, o) => { hiss(190, 0.09, v * 0.45, { ...o, type: 'lowpass' }); hiss(R(2600, 4200), 0.13, v * 0.11, { ...o, attack: 0.03 }); hiss(R(3500, 5200), 0.09, v * 0.07, { ...o, at: 0.05, attack: 0.03 }); },
  rock: (v, o) => { hiss(R(1500, 2300), 0.028, v * 0.45, { ...o, q: 2.5 }); tone(R(150, 190), 70, 0.07, v * 0.3, o); hiss(R(3000, 5000), 0.05, v * 0.09, { ...o, at: 0.03 }); },
  ice: (v, o) => { hiss(R(3200, 4600), 0.03, v * 0.35, { ...o, q: 4, send: 0.5 }); tone(R(1400, 1900), 1100, 0.06, v * 0.06, { ...o, send: 0.5 }); tone(170, 80, 0.06, v * 0.25, o); },
};
export function footstep(kind, v = 1, pos = null) { if (!ac) return; const [k, pan] = place(pos); STEP[kind]?.(v * k * (kind === 'snow' || kind === 'grass' ? 2.6 : 1.3), { pan, send: 0.1 }); }

// ---------- world ----------
let nextPop = 0, nextFar = 4;
export function ambience(dt, t, height, fire, cave = 0, gust2 = 0, zone = 0) {
  if (!ac) return; const now = ac.currentTime, gust = 0.5 + 0.5 * Math.sin(t * 0.37) * Math.sin(t * 0.23 + 1), out1 = 1 - cave * 0.85, high = Math.min(1, height / 90), set = (p, v, s = 0.4) => p.setTargetAtTime(v, now, s);
  set(wind[0].g.gain, (0.16 + gust * 0.2 + high * 0.24) * out1 + gust2 * 0.8, gust2 ? 0.2 : 0.5); set(wind[0].b.frequency, 260 + gust * 260 + gust2 * 700);
  set(wind[1].g.gain, (0.008 + gust * 0.03 + high * 0.028) * out1 + gust2 * 0.16); set(wind[1].b.frequency, 330 + gust * 280 + gust2 * 420); set(wind[1].p.pan, Math.sin(t * 0.21) * 0.8);
  set(wind[2].g.gain, (0.003 + gust * gust * 0.02 * (0.4 + high)) * out1 + gust2 * 0.11); set(wind[2].b.frequency, 560 + gust * 420 + Math.sin(t * 1.3) * 60 + gust2 * 600); set(wet.gain, 0.42 + cave * 0.95, 0.6);
  set(fireGain.gain, fire * 0.5, 0.2); if (fire > 0.05 && (nextPop -= dt) <= 0) { nextPop = R(0.03, 0.32); hiss(R(1500, 6500), R(0.008, 0.035), fire * R(0.05, 0.38), { q: 2.5, pan: R(-0.3, 0.3), send: 0.05 }); if (Math.random() < 0.08) tone(R(130, 220), 60, 0.06, fire * 0.3); }
  if ((nextFar -= dt) > 0) return; nextFar = R(3.5, 10); const pan = R(-0.9, 0.9);
  if (cave) { nextFar = R(0.7, 2.6); const f = R(900, 2200); tone(f, f * 1.5, 0.05, 0.1, { pan, send: 1.2 }); if (Math.random() < 0.12) { hiss(300, 1.3, 0.25, { type: 'lowpass', pan, send: 1, attack: 0.3 }); tone(R(90, 130), 60, 1.2, 0.12, { type: 'triangle', send: 1, attack: 0.2, pan }); } }
  else if (zone === 1 && Math.random() < 0.45) for (const [i, d] of [[0, 0.22], [0.42, 0.14], [0.62, 0.5]]) tone(392, 372, d, 0.075, { at: i, pan, send: 1, attack: 0.05, hold: d * 0.5 }); // an owl
  else if (zone === 1 || zone === 0) { const f = R(170, 320); for (let i = 0; i < 7; i++) tone(f * R(0.9, 1.2), f, 0.05, 0.035, { type: 'sawtooth', at: i * R(0.05, 0.09), pan, send: 0.8 }); if (zone === 0 && Math.random() < 0.4) { hiss(420, 0.09, 0.3, { type: 'lowpass', at: 0.8, pan, send: 0.8 }); hiss(380, 0.09, 0.2, { type: 'lowpass', at: 1.25, pan, send: 0.8 }); } }
  else { const f = R(420, 640); tone(f, f * 0.7, 2, 0.02, { attack: 0.8, pan, send: 1 }); }
}
export function avalanche(v) { if (!ac) return; rumble.gain.setTargetAtTime(v * 2.6, ac.currentTime, 0.35); wind[1].g.gain.setTargetAtTime(v * 0.35, ac.currentTime, 0.3); }

// ---------- music ----------
// Pip's lullaby, in three-time. He hums it, the music box plays it, and the strings turn it bad.
const NOTE = (n) => 440 * 2 ** ((n - 69) / 12);
const LULLABY = [[69, 2], [72, 1], [76, 2], [74, 1], [72, 2], [71, 1], [69, 3], [77, 2], [76, 1], [74, 2], [72, 1], [71, 2], [68, 1], [71, 3], [69, 2], [72, 1], [76, 2], [81, 1], [79, 2], [77, 1], [76, 3], [74, 2], [77, 1], [76, 2], [71, 1], [69, 6]];
const CHORDS = [[45, 52, 57, 60], [45, 52, 57, 60], [41, 48, 57, 60], [41, 48, 57, 60], [38, 50, 57, 62], [40, 47, 56, 62], [45, 52, 57, 60], [45, 52, 57, 60]];
const box = (n, vol, at, slow = 1) => { const f = NOTE(n) * 2; tone(f, f * 0.999, 1.5 * slow, vol, { at, send: 0.7, attack: 0.003 }); tone(f * 3.01, f * 3, 0.35, vol * 0.3, { at, send: 0.7, attack: 0.002 }); tone(f * 5.4, f * 5.4, 0.12, vol * 0.13, { at, attack: 0.001 }); hiss(6000, 0.012, vol * 0.3, { at }); };
function strings(notes, len, vol, { cut = 700, at = 0, shake = 0 } = {}) {
  if (vol < 0.002) return; const t = ac.currentTime + at, g = ac.createGain(), b = ac.createBiquadFilter(); b.type = 'lowpass'; b.frequency.setValueAtTime(cut * 0.6, t); b.frequency.linearRampToValueAtTime(cut, t + len * 0.5); b.frequency.linearRampToValueAtTime(cut * 0.6, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + len * 0.35); g.gain.setValueAtTime(vol, t + len * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + len + 0.7); b.connect(g).connect(songs);
  if (shake) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = shake; lg.gain.value = vol * 0.55; l.connect(lg).connect(g.gain); l.start(t); l.stop(t + len + 0.75); }
  for (const n of notes) for (const d of [-7, 6]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = NOTE(n); o.detune.value = d + R(-3, 3); const og = ac.createGain(); og.gain.value = 0.25; o.connect(og).connect(b); o.start(t); o.stop(t + len + 0.75); }
}
const drum = (vol, at, f = 78) => { tone(f, 34, 0.38, vol, { at, send: 0.5 }); hiss(320, 0.09, vol * 0.4, { type: 'lowpass', at }); };
let beatAt = 0, bar = 0, lull = 0, lullWait = 2, dread = 0;
// danger: 0 calm, 0.5 he is listening, 1 he is hunting. mode: 'climb', 'menu', 'past' or 'none'
export function music(dt, danger, mode = 'climb') {
  if (!ac || ac.state !== 'running') return; dread += (danger - dread) * (1 - Math.exp(-(danger > dread ? 3 : 0.5) * dt)); if ((beatAt -= dt) > 0) return;
  const hunt = dread > 0.62, len = hunt ? 1.68 : mode === 'past' ? 1.62 : 3.3, c = CHORDS[bar % 8]; beatAt = len; bar++;
  if (mode === 'none') return;
  if (hunt) { // driving, off-balance strings and drums
    strings([33, 45, 46], len, 0.17, { cut: 900, shake: 13 }); for (let i = 0; i < 8; i++) { const at = i * 0.21, n = [45, 45, 48, 45, 46, 45, 51, 48][i]; strings([n], 0.12, 0.16, { at, cut: 1700 }); if ([0, 3, 6].includes(i)) drum(0.5, at); } strings([75 + (bar % 3), 76 + (bar % 3)], len, 0.035, { cut: 3800, shake: 9 }); return;
  }
  if (mode === 'past') { strings(c.map((n) => (n % 12 === 8 ? n - 1 : n)), len, 0.06, { cut: 900 }); }
  else strings(dread > 0.25 ? [33, 40, 46] : c.slice(0, 3), len + 0.4, 0.075 + dread * 0.1, { cut: 380 + dread * 500, shake: dread > 0.3 ? 7 : 0 });
  if (dread > 0.3) { drum(0.3, 0); drum(0.2, 0.32); }
  if (mode === 'climb' && ((lullWait -= 1) > 0 || dread > 0.35)) return; // in the climb the music box comes and goes
  const beat = mode === 'past' ? 0.27 : 0.55; let at = 0; while (at < len - 0.01) { const [n, d] = LULLABY[lull % LULLABY.length]; box(mode === 'climb' && Math.random() < 0.07 ? n - 1 : n, mode === 'past' ? 0.075 : 0.05, at); at += d * beat; lull++; if (lull % LULLABY.length === 0 && mode === 'climb') lullWait = 7 + ((Math.random() * 6) | 0); }
}
let hum = 0;

export const sfx = {
  // ---------- Level 2 ----------
  thunder: (v = 1, late = 0) => { // a crack first, then the mountains answer
    if (late < 0.25) { hiss(5200, 0.09, 0.9 * v, { at: late, to: 900, q: 0.5, send: 0.6 }); for (let i = 0; i < 4; i++) hiss(R(1800, 5200), 0.05, 0.5 * v, { at: late + 0.03 + i * R(0.03, 0.06), q: 0.8, send: 0.6 }); }
    tone(92, 24, 1.1, 0.75 * v, { at: late, send: 0.6 }); hiss(330, 1.2, 1.5 * v, { at: late, type: 'lowpass', to: 60, send: 0.8 }); for (let i = 0; i < 5; i++) hiss(R(90, 210), R(0.7, 1.5), R(0.5, 1) * v, { at: late + 0.5 + i * R(0.3, 0.55), type: 'lowpass', to: 45, attack: 0.18, pan: R(-0.6, 0.6), send: 0.9 });
  },
  summon: () => { [33, 40, 45, 52].forEach((n, i) => tone(NOTE(n), NOTE(n) * 1.005, 2.7 - i * 0.2, 0.16, { type: 'sawtooth', at: i * 0.3, attack: 0.5, send: 0.7 })); hiss(240, 2.6, 0.7, { to: 3200, attack: 1.8, q: 0.7, send: 0.6 }); for (let i = 0; i < 6; i++) drum(0.35 + i * 0.08, i * 0.4); },
  awake: () => { [57, 64, 69, 76].forEach((n) => tone(NOTE(n), NOTE(n), 1.9, 0.13, { type: 'sawtooth', attack: 0.02, send: 0.8 })); drum(0.9, 0); effort('a', 1.1, 1.5, 0.7, 0.4); },
  unwear: () => { tone(420, 60, 0.9, 0.22, { send: 0.6 }); hiss(2600, 0.8, 0.25, { to: 200, send: 0.5 }); },
  clank: (k = 1) => { [410, 1130, 1870, 2760].forEach((f, i) => tone(f / k, (f / k) * 0.99, 0.32 - i * 0.05, 0.13 / (i + 1), { type: 'triangle', attack: 0.002, send: 0.5 })); hiss(3400, 0.05, 0.35, { q: 2 }); },
  throw: () => { effort('a', 1.3, 1.8, 0.2, 0.25); hiss(500, 0.34, 0.6, { to: 2400, attack: 0.06, q: 1.4 }); tone(120, 260, 0.3, 0.2); },
  whirl: (pos) => { const [v, pan] = place(pos); hiss(620, 0.13, 0.55 * v, { attack: 0.05, to: 1150, q: 2.4, pan }); tone(88, 118, 0.13, 0.22 * v, { type: 'triangle', attack: 0.04, pan }); },
  catch: () => { hiss(900, 0.07, 0.6, { type: 'lowpass' }); [310, 930, 1540].forEach((f, i) => tone(f, f * 0.985, 0.4 - i * 0.08, 0.16 / (i + 1), { attack: 0.002, send: 0.5 })); tone(130, 60, 0.16, 0.5); },
  clang: () => { [265, 710, 1290, 2110, 3170].forEach((f, i) => tone(f, f * 0.99, 0.9 - i * 0.13, 0.2 / (i + 1), { attack: 0.002, send: 0.9 })); hiss(420, 0.25, 0.9, { type: 'lowpass', to: 90 }); },
  charge: () => { tone(70, 290, 0.8, 0.2, { type: 'sawtooth', attack: 0.3, send: 0.4 }); for (let i = 0; i < 9; i++) hiss(R(3500, 7500), 0.03, 0.08 + i * 0.03, { at: 0.08 + i * R(0.07, 0.09), q: 3 }); },
  fly: () => { effort('a', 1.2, 2, 0.35, 0.25); hiss(320, 1.5, 0.9, { to: 1700, attack: 0.12, q: 0.9, send: 0.4 }); tone(75, 210, 1.1, 0.35, { type: 'triangle', attack: 0.05 }); }, flyend: () => hiss(1300, 0.5, 0.22, { to: 400, attack: 0.1 }),
  bounce: () => { tone(130, 520, 0.22, 0.5, { send: 0.25 }); tone(260, 890, 0.18, 0.16, { type: 'triangle', at: 0.03 }); hiss(400, 0.1, 0.5, { type: 'lowpass' }); effort('i', 1.5, 2.1, 0.22, 0.16); },
  rune: (n = 1) => { [45, 52, 57, 60, 64].slice(0, n + 1).forEach((q, i) => { tone(NOTE(q), NOTE(q) * 1.002, 2.4, 0.16, { at: i * 0.12, attack: 0.03, send: 1 }); tone(NOTE(q) * 2.01, NOTE(q) * 2, 1.4, 0.06, { at: i * 0.12, attack: 0.03, send: 1 }); }); hiss(160, 1.3, 0.8, { type: 'lowpass', attack: 0.3 }); },
  lostbell: (n = 1) => { const q = [69, 72, 74, 76, 79, 81][n % 6]; box(q, 0.13, 0); box(q + 7, 0.09, 0.1); box(q + 12, 0.07, 0.2); },
  // ---------- both levels ----------
  webcast() {
    hiss(4200, .14, .32, { to: 650, q: 2 });
    tone(820, 185, .19, .18, { at: .025 });
  },
  impact(pos) {
    const [v, pan] = place(pos);
    if (pos.finisher || pos.punch) {
      tone(155, 42, .36, .52 * v, { pan, send: .35 });
      hiss(420, .26, .72 * v, { type: 'lowpass', to: 80, pan });
    }
    hiss(1150, .12, .64 * v, { to: 125, pan });
    hiss(3900, .32, .21 * v, { to: 1800, q: 7, pan, send: .6 });
  },
  punch(pos = null) {
    const [v, pan] = place(pos);
    hiss(850, .18, .58*v, { attack:.065, to:110, pan });
  },
  slash(pos = null, stage = 0) {
    const [v, pan] = place(pos);
    if (stage === 2) {
      tone(310, 890, .11, .16 * v, { pan, send: .45 });
      tone(135, 32, .54, .62 * v, { at: .16, pan, send: .42 });
      hiss(650, .5, .8 * v, { at: .15, type: 'lowpass', to: 70, pan });
    }
    const [from, to] = [[2700, 390], [560, 3200], [1900, 155]][stage];
    hiss(from, stage === 2 ? .32 : .24, .44 * v, { at: stage === 2 ? .03 : .18, attack: .08, to, pan });
  },
  grab: () => { hiss(1300, 0.05, 0.3, { q: 1.5 }); hiss(300, 0.08, 0.3, { type: 'lowpass' }); }, jump: () => { effort('u', 1.25, 1.6, 0.13, 0.12); hiss(700, 0.12, 0.12, { attack: 0.03, to: 1500 }); }, leap: () => { effort('a', 1.3, 1.9, 0.2, 0.2); hiss(600, 0.2, 0.18, { attack: 0.04, to: 2000 }); },
  grow: on => { tone(on ? 55 : 185, on ? 185 : 55, .75, .33); hiss(470, .65, .4, { to: on ? 1800 : 110 }); },
  dive: () => { tone(290, 48, .3, .32); hiss(1600,.26,.42,{to:180}); },
  smash: n => { tone(120, 26, .68, .8*n); hiss(260, .56, 1.4*n, { type: 'lowpass' }); hiss(2600, .26, .28*n); },
  land: () => { hiss(170, 0.2, 0.9, { type: 'lowpass' }); hiss(1500, 0.12, 0.22); effort('m', 1.1, 0.8, 0.12, 0.14); }, top: () => { effort('e', 1.0, 1.35, 0.3, 0.16); hiss(900, 0.22, 0.2, { attack: 0.06 }); }, slip: () => { effort('a', 1.6, 2.1, 0.25, 0.25); hiss(2400, 0.25, 0.25, { to: 900 }); },
  hurt: () => { hiss(210, 0.25, 1, { type: 'lowpass' }); effort('a', 1.9, 0.9, 0.42, 0.4); }, died: () => { effort('a', 2.3, 0.7, 1.3, 0.4); tone(110, 38, 1.8, 0.4); }, respawn: () => hiss(700, 1, 0.12, { attack: 0.5, to: 1500 }),
  exhausted: () => { effort('a', 1.2, 0.8, 0.5, 0.25); hiss(1200, 0.5, 0.16, { at: 0.5, attack: 0.2 }); }, pant: (v = 1) => { hiss(1500, 0.32, 0.075 * v, { attack: 0.14, to: 2300 }); hiss(1100, 0.4, 0.09 * v, { at: 0.42, attack: 0.1, to: 700 }); }, fall: () => effort('a', 2.2, 2.7, 1.1, 0.34),
  beat: () => { tone(64, 38, 0.14, 0.6, { send: 0 }); tone(56, 34, 0.17, 0.42, { at: 0.2, send: 0 }); }, camp: () => [69, 72, 76, 81].forEach((n, i) => box(n, 0.09, i * 0.16)), help: () => [76, 81].forEach((n, i) => box(n, 0.09, i * 0.1)),
  laugh: (pos, who = me) => haha(who, 0.42, { pos }), snap: () => { hiss(3600, 0.022, 1, { q: 1.4, send: 0.5 }); hiss(1300, 0.05, 0.6, { at: 0.008, send: 0.5 }); hiss(4200, 0.03, 0.5, { at: 0.07, send: 0.4 }); },
  crack: (v = 1) => { for (let i = 0; i < 6; i++) hiss(R(2500, 6500), 0.025, R(0.2, 0.6) * v, { at: i * R(0.03, 0.09), q: 3, send: 0.8 }); tone(2100, 1300, 0.4, 0.06 * v, { send: 1 }); }, shatter: (v = 1) => { hiss(190, 0.3, 0.8 * v, { type: 'lowpass', send: 0.6 }); for (let i = 0; i < 14; i++) tone(R(2200, 5600), R(2000, 5000), R(0.08, 0.3), R(0.02, 0.07) * v, { at: Math.random() * 0.35, send: 0.8, pan: R(-0.5, 0.5) }); hiss(5000, 0.35, 0.4 * v, { to: 2500, send: 0.6 }); },
  whistle: () => { hiss(700, 1.9, 0.5, { q: 14, to: 1500, attack: 0.9, pan: -0.4 }); hiss(960, 1.9, 0.35, { q: 18, to: 1900, attack: 1.1, pan: 0.5 }); }, page: () => { hiss(3200, 0.16, 0.24, { attack: 0.05 }); hiss(4500, 0.12, 0.18, { at: 0.12, attack: 0.03 }); },
  whisper: () => { const pan = R(-0.9, 0.9); for (let i = 0; i < 6; i++) hiss(R(1200, 3400), R(0.08, 0.2), 0.11, { at: i * R(0.13, 0.2), attack: 0.04, q: 3, pan: pan + R(-0.1, 0.1), send: 0.9 }); },
  wake: () => LULLABY.slice(0, 7).reduce((at, [n, d]) => { const f = NOTE(n); sing('pip', 'u', f, f * 0.995, d * 0.42, 0.15, { at, send: 1, attack: 0.07, breath: 0.2 }); return at + d * 0.42; }, 0.1),
  tune: (pos, fast) => { const [n] = LULLABY[hum++ % LULLABY.length], [v, pan] = place(pos), f = NOTE(n) * (fast ? 1.06 : 1); sing('pip', fast ? 'a' : 'u', f, f * (fast ? 1.03 : 0.985), fast ? 0.24 : 0.85, 0.28 * v, { send: 0.9, attack: fast ? 0.02 : 0.1, breath: 0.25, pan }); },
  heard: (pos) => { const [v, pan] = place(pos); sing('pip', 'o', 420, 620, 0.7, Math.max(0.1, v) * 0.34, { send: 1, to: 'i', attack: 0.1, pan }); tone(98, 92, 1.8, 0.22, { type: 'triangle', attack: 0.2, send: 0.8 }); },
  hunt: (pos) => { haha('pip', 0.6, { pos, n: 9, send: 1, speed: 1.15 }); tone(52, 49, 2.2, 0.55, { attack: 0.03, send: 0.8 }); [440, 466, 494].forEach((f) => tone(f, f * 1.03, 1.3, 0.07, { type: 'sawtooth', attack: 0.4, send: 0.8 })); },
  giggle: (pos) => haha('ghost', 0.2, { pos, n: 4, send: 0.6, speed: 1.5 }), eek: (pos) => { const [v, pan] = place(pos); sing('ghost', 'i', 700, 1250, 0.3, 0.22 * v, { pan, send: 0.6 }); },
  scare: () => { for (const k of [1, 1.06, 1.41, 1.5]) sing('pip', 'a', 520 * k, 880 * k, 0.95, 0.22, { breath: 0.8, send: 0.7, wobble: 17, attack: 0.006 }); hiss(1800, 0.8, 0.7, { to: 5000, send: 0.6 }); tone(46, 30, 1.1, 0.9); [311, 330, 466, 494, 740].forEach((f) => tone(f, f * 1.5, 0.8, 0.13, { type: 'sawtooth', send: 0.6 })); },
  bell: (v = 1, times = 4, f = 98) => { for (let n = 0; n < times; n++) { const at = n * 2.1; [[0.5, 0.35, 6], [1, 0.5, 5], [1.19, 0.32, 4], [1.56, 0.2, 3], [2, 0.32, 3.4], [2.66, 0.15, 1.8], [3.01, 0.13, 1.4], [4.2, 0.09, 0.8]].forEach(([m, a, l]) => { tone(f * m, f * m * 0.998, l, a * 0.42 * v, { at, send: 0.8, attack: 0.002 }); tone(f * m * 1.004, f * m, l * 0.8, a * 0.2 * v, { at, send: 0.5, attack: 0.002 }); }); hiss(2400, 0.05, 0.4 * v, { at, send: 0.7 }); } },
  creak: () => { for (let i = 0; i < 5; i++) tone(R(150, 210), R(120, 170), 0.09, 0.05, { type: 'sawtooth', at: i * R(0.06, 0.1), send: 0.5 }); effort('m', 1.2, 0.95, 0.4, 0.13); hiss(500, 0.4, 0.08, { attack: 0.12, to: 900 }); },
  // Ba dum, tss. Pip learned it from Mr. Aldo.
  badum: () => { drum(0.5, 0.05, 150); drum(0.6, 0.24, 110); hiss(7200, 0.7, 0.3, { at: 0.46, q: 0.6, send: 0.5 }); }, roll: () => { for (let i = 0; i < 16; i++) hiss(R(900, 1300), 0.05, 0.05 + i * 0.007, { at: i * 0.055, q: 1.2, send: 0.3 }); },
  snort: (v = 1) => { hiss(900, 0.16, 0.22 * v, { attack: 0.01, to: 1900, q: 2 }); effort('m', 1.7, 2.1, 0.12, 0.2 * v); effort('m', 1.8, 1.5, 0.1, 0.16 * v); },
  say, haha,
};
