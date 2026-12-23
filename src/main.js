import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildScenery } from './scenery.js';
import { Climber, CHARS } from './climber.js';
import { startSound, ambience, sfx, music, footstep, listen, setVoice, say } from './sound.js';
import { Film } from './film.js';
import { ZONE_LINES, PIP_LINES, HURT_LINES, ASK_LINES, RING_LINES } from './lines.js';
import { Net } from './net.js';
import { Haunting } from './ghosts.js';
import { startMic, stopMic, micLevel, sendTrack } from './mic.js';
import { Voice } from './voice.js';
import { listened, laughed } from './endings.js';
import { packFinale, JOKES, ASK, RINGS, isFunny } from '../shared/finale.js';
import { createPlayer, step, animOf, thrown, struck } from '../shared/physics.js';
import { createHaunt, stepHaunt, packHaunt } from '../shared/ghosts.js';
import { inHouse, heightAt, CAMPFIRES, CAMP_NAMES, BELL, ZONES, NOTES, zoneAt, twigs, icicles, inCave, ceilingAt, windAt, isIce, gradAt, pOf, noise as bumps } from '../shared/world.js';

const $ = (id) => document.getElementById(id);
const store = { get: (k) => { try { return localStorage.getItem('dl-' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('dl-' + k, v); } catch { /* private mode */ } } };

// ---------- picture ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.1, 900);
const filmTime = { value: 0 }, edge = { value: new THREE.Vector3() };
// Final film look: soft vignette, a little grain, warm lights and cool shadows.
function grade() {
  const p = new OutputPass(), m = p.material, i = m.fragmentShader.lastIndexOf('}'); m.uniforms.uT = filmTime; m.uniforms.uPx = edge;
  // Smooths jagged edges when the graphics card is too slow for the expensive way.
  m.fragmentShader = m.fragmentShader.slice(0, i).replace('void main()', `uniform float uT; uniform vec3 uPx;
    float lu(vec3 c) { c = c / (1. + c); return dot(c, vec3(.3, .59, .11)); }
    vec4 soft(vec2 u) { vec4 m = texture2D(tDiffuse, u); if (uPx.z < .5) return m; vec2 q = uPx.xy;
      float a = lu(texture2D(tDiffuse, u + vec2(-q.x, -q.y)).rgb), b = lu(texture2D(tDiffuse, u + vec2(q.x, -q.y)).rgb), c = lu(texture2D(tDiffuse, u + vec2(-q.x, q.y)).rgb), d = lu(texture2D(tDiffuse, u + q).rgb), e = lu(m.rgb);
      float lo = min(e, min(min(a, b), min(c, d))), hi = max(e, max(max(a, b), max(c, d))); if (hi - lo < max(.018, hi * .11)) return m;
      vec2 g = vec2(c + d - a - b, a + c - b - d) * vec2(1., 1.); g = g / (min(abs(g.x), abs(g.y)) + max((a + b + c + d) * .03, .004)); g = clamp(g, -6., 6.) * q;
      vec4 n = .5 * (texture2D(tDiffuse, u - g / 6.) + texture2D(tDiffuse, u + g / 6.)), w = n * .5 + .25 * (texture2D(tDiffuse, u - g * .5) + texture2D(tDiffuse, u + g * .5)); float k = lu(w.rgb); return k < lo || k > hi ? n : w; }
    void main()`).replace('texture2D( tDiffuse, vUv )', 'soft(vUv)') + `
    vec3 k = gl_FragColor.rgb; float l = dot(k, vec3(.3, .59, .11)); k = mix(vec3(l), k, 1.08); k += vec3(-.012, .002, .02) * (1. - l) + vec3(.022, .008, -.016) * l; k = mix(k, k * k * (3. - 2. * k), .22);
    vec2 v = vUv - .5; k *= 1. - dot(v, v) * .75; k += (fract(sin(dot(vUv * 913. + fract(uT) * 7., vec2(12.9898, 78.233))) * 43758.5) - .5) * .022; gl_FragColor.rgb = k; }`;
  return p;
}
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.34, 0.55, 0.92), bloomSize = bloom.setSize.bind(bloom);
bloom.setSize = (w, h) => bloomSize(w / 2, h / 2); // glow is soft anyway, so half size looks the same
composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(grade());
// Picture quality drops by itself, one level at a time, until the game runs smoothly.
const LEVELS = [[1.5, 4], [1, 4], [1, 2], [1, 0], [0.82, 0], [0.68, 0]], LAST = LEVELS.length - 1;
// Each launch tries one level better than last time, so one bad moment is not permanent.
const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info'), small = /intel|uhd|iris|mali|adreno|swiftshader/i.test(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '');
let level = store.get('quality2') === null ? (small ? 3 : 1) : Math.max(0, Math.min(LAST, Number(store.get('quality2')) || 0) - 1), tooHigh = -1, slowMs = 0, slowN = 0, fastest = 99;
function setQuality(n) {
  level = n; for (const t of [composer.renderTarget1, composer.renderTarget2]) { t.samples = LEVELS[n][1]; t.dispose(); }
  resize();
}
function watchSpeed(ms) {
  if (ms > 120 || document.hidden || performance.now() < 4000) return; slowMs += ms;
  if (++slowN < 70) return; const avg = slowMs / slowN; fastest = Math.min(fastest, avg); slowMs = slowN = 0;
  if (avg > 21 && level < LAST) { tooHigh = level; setQuality(level + 1); store.set('quality2', level); }
  // Better again when there is time to spare. A 60 Hz screen never goes under 16.6 ms, so there "steady" counts as spare time.
  else if ((avg < 12.5 || (fastest > 15.5 && avg < 17.2)) && level > 0 && level - 1 > tooHigh) { setQuality(level - 1); store.set('quality2', level); }
}
function resize() { const w = innerWidth || 1280, h = innerHeight || 720; camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setPixelRatio(Math.min(devicePixelRatio, LEVELS[level][0])); renderer.setSize(w, h, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); const r = renderer.getPixelRatio(); edge.value.set(1 / (w * r), 1 / (h * r), LEVELS[level][1] ? 0 : 1); }
addEventListener('resize', resize); setQuality(level);
const scenery = buildScenery(scene);
// One flashlight per seat, switched on only while that seat is taken.
const torches = [0, 1, 2, 3].map(() => { const l = new THREE.SpotLight('#ffe9bd', 0, 34, 0.44, 0.55, 1.2); l.visible = false; scene.add(l, l.target); return l; });


// ---------- state ----------
let myId = 0, state = 'menu', char = CHARS[store.get('char')] ? store.get('char') : 'bruno';
let me = createPlayer(), avatar = null, light = true, room = null, online = false, fin = null, askSaid = 0, giggle = 0, held = false, stats = { secs: 0, caught: 0, died: 0 };
let camYaw = Math.PI, camPitch = 0.22, camDist = 5, paused = false, dragLook = false;
const keys = new Set(); let grabbing = false, jumpPressed = false;
const haunting = new Haunting(scene), portrait = haunting.light; let haunt = null, noise = 0, burst = 0, scareLeft = 0, tuneIn = 0, giggleIn = 0;
const others = new Map(), eye = new THREE.Vector3();

const film = new Film(scene, camera, scenery, haunting);
function setAvatar() { setVoice(char); avatar?.dispose(); avatar = new Climber(char); scene.add(avatar.root); avatar.root.position.set(me.x, me.y, me.z); }

// ---------- menu ----------
for (const [id, c] of Object.entries(CHARS)) {
  const l = document.createElement('label'), i = document.createElement('input'); l.style.setProperty('--c', c.color);
  i.type = 'radio'; i.name = 'char'; i.value = id; i.checked = id === char; l.append(i, c.name); $('chars').append(l);
  i.onchange = () => { char = id; $('bio').textContent = c.bio; setAvatar(); };
}
$('bio').textContent = CHARS[char].bio; $('name').value = store.get('name') ?? '';
const defaultServer = import.meta.env.VITE_SERVER_URL || (location.protocol.startsWith('http') && !import.meta.env.DEV ? location.origin.replace(/^http/, 'ws') : `ws://${location.hostname && location.protocol.startsWith('http') ? location.hostname : 'localhost'}:8787`);
$('server').value = store.get('server') || defaultServer;
const busy = (b) => { for (const id of ['create', 'join', 'solo', 'story']) $(id).disabled = b; };
function goOnline(msg) {
  const name = $('name').value.trim() || 'Climber', url = $('server').value.trim() || defaultServer;
  store.set('name', name); store.set('char', char); store.set('server', url === defaultServer ? '' : url);
  startSound(); $('error').textContent = ''; busy(true); net.connect(url, { ...msg, name, char });
}
$('play').onsubmit = (e) => { e.preventDefault(); goOnline({ t: 'create' }); };
$('join').onclick = () => { const code = $('code').value.trim().toUpperCase(); if (code.length !== 5) { $('error').textContent = 'Room codes have 5 letters.'; return; } goOnline({ t: 'join', code }); };
$('code').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('join').click(); } };
$('story').onclick = () => playStory();
$('solo').onclick = () => { store.set('char', char); startSound(); enterGame(0); };

function enterGame(slot) {
  state = 'play'; me = createPlayer(0, slot); setAvatar(); camYaw = Math.PI; fin = null; askSaid = 0; stats = { secs: 0, caught: 0, died: 0 }; light = true; zone = -1; zonesSeen.clear(); closeNote(); haunt = createHaunt(Math.floor(Math.random() * 1e9)); haunting.show(null); noise = burst = scareLeft = 0;
  $('menu').hidden = true; $('hud').hidden = false; $('ending').hidden = true; showRoom(); greet = true; campSaid = 0; hush();
  if (store.get('story')) pause(true); else playStory(() => pause(true));
}
function playStory(then) { playFilm(undefined, () => { store.set('story', '1'); then?.(); }); }
function playFilm(shots, then) {
  const was = state; state = 'film'; hush(); others.forEach((o) => { o.view.root.visible = false; }); haunting.all.forEach((g) => { g.root.visible = false; }); startSound(); $('menu').hidden = $('hud').hidden = $('pause').hidden = true; avatar.root.visible = false; torches.forEach((l) => { l.visible = false; });
  film.play(() => { if (state !== 'film') return; state = was; avatar.root.visible = true; $('menu').hidden = was !== 'menu'; $('hud').hidden = was === 'menu'; then?.(); }, shots);
}
function toMenu(error = '') {
  net.close(); online = false; room = null; if (film.on) { state = 'menu'; film.stop(); } hush(); haunting.show(null); haunt = null; closeMic(); pipHears = false; voiceMode = 'off'; $('mic').checked = false; $('voice').value = 'off'; for (const id of [...others.keys()]) drop(id);
  state = 'menu'; paused = false; me = createPlayer(); setAvatar(); torches.forEach((l) => { l.visible = false; }); busy(false);
  $('menu').hidden = false; $('hud').hidden = $('pause').hidden = $('ending').hidden = true; $('error').textContent = error; if (document.pointerLockElement) document.exitPointerLock();
}
function showRoom() {
  $('room').replaceChildren(...(room ? ['Room code', Object.assign(document.createElement('b'), { textContent: room })] : ['Climbing alone']));
  $('party').replaceChildren(...[...others.values()].map((o) => { const li = document.createElement('li'); li.textContent = o.name; li.style.setProperty('--c', CHARS[o.char].color); o.li = li; return li; }));
  $('mutes').replaceChildren(...[...others.values()].map((o) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: `Mute ${o.name}` }); b.setAttribute('aria-pressed', voice.isMuted(o.id));
    b.onclick = () => { const on = !voice.isMuted(o.id); voice.mute(o.id, on); b.setAttribute('aria-pressed', on); }; return b;
  }));
}
let toastUntil = 0, greet = false;
function toast(text, secs = 3) { $('toast').textContent = text; $('toast').classList.add('on'); toastUntil = performance.now() + secs * 1000; }

// ---------- online ----------
function meet(p) {
  drop(p.id); const o = { ...p, char: CHARS[p.char] ? p.char : 'bruno', buf: [], s: null }; o.view = new Climber(o.char, o.name); o.view.root.visible = false; scene.add(o.view.root); others.set(p.id, o);
  if (p.s) o.buf.push({ at: performance.now(), s: p.s });
}
const voice = new Voice((m) => net.send(m)); let voiceMode = 'off', pipHears = false;
function drop(id) { voice.drop(id); const o = others.get(id); if (o) { o.view.dispose(); torches[o.slot].visible = false; others.delete(id); } }
const net = new Net({
  welcome(m) {
    $('error').textContent = '';
    const back = state !== 'menu'; myId = m.id; room = m.code; online = true; for (const id of [...others.keys()]) drop(id); voice.ice = m.ice ?? []; m.players.forEach((p) => { meet(p); voice.call(p.id); }); busy(false);
    if (back) { torches[me.slot].visible = false; me.slot = m.slot; showRoom(); toast('Back online'); } else enterGame(m.slot);
  },
  joined({ p }) { meet(p); showRoom(); toast(`${p.name} joined the climb`); },
  left({ id }) { const o = others.get(id); if (o) toast(`${o.name} is gone`); drop(id); showRoom(); },
  w({ p, g, e, f }) { haunting.data = g; fin = f ?? null; e?.forEach(ghostEvent); const at = performance.now(); for (const [id, ...s] of p) { const o = others.get(id); if (o) { o.buf.push({ at, s }); if (o.buf.length > 20) o.buf.shift(); } } },
  rtc({ from, d }) { if (others.has(from)) voice.receive(from, d); },
  laugh({ id }) { const o = others.get(id); if (o) { o.view.laugh = 1.3; if (o.s) sfx.laugh({ x: o.s[0], y: o.s[1], z: o.s[2] }, o.char); } },
  help({ from, to }) {
    const o = others.get(from); if (o) o.view.reach = 0.9;
    if (from === myId) { avatar.reach = 0.9; sfx.help(); toast(`You helped ${others.get(to)?.name ?? 'a friend'}`, 2); }
    if (to === myId && !me.dead) { me.stamina = Math.min(100, me.stamina + 50); me.tired = false; sfx.help(); toast(`${o?.name ?? 'A friend'} gave you energy`, 2); }
  },
  waking() { $('error').textContent = 'Waking up the server. This can take a few seconds…'; },
  lost() { online = false; for (const id of [...others.keys()]) drop(id); showRoom(); toast('Connection lost. Trying again…', 4); },
  fail(msg) { online = false; busy(false); if (state === 'menu') $('error').textContent = msg; else { room = null; for (const id of [...others.keys()]) drop(id); showRoom(); toast(msg + ' You are climbing alone.', 6); } },
});

// ---------- the end ----------
const asking = () => fin?.[0] === 'ask' && !me.dead && Math.hypot(me.x - BELL.x, me.z - BELL.z) < 26 && Math.abs(me.y - BELL.y) < 8;
const canPull = () => fin?.[0] === 'ring' && !fin[5] && !me.dead && me.mode === 'ground' && !me.tumble && atBell();
const animMe = () => (me.pulling ? 'pull' : animOf(me));
// Holding it in: shoulders shaking, cheeks full, eyes shut.
const holdIn = (o) => { const k = giggle, j = Math.sin(o.t * 34) * 0.05 * k; o.ch[0] += 0.12 * k; o.he = [0.16 * k + j, 0, j]; o.hip[1] += j * 0.15; if (held) { o.A = [[-0.9, 0.1, -2.25, 0.62], [-0.9, 0.1, -2.25, -0.62]]; o.set({ mouth: 0.05, lids: 0.85, brow: 0.9 }); } else o.set({ mouth: 0.15 + k * 0.55, lids: 0.2 + k * 0.35, brow: 0.3 + k * 0.6 }); };
function pipsGame(dt) {
  const on = asking(), t = fin?.[3] ?? 0; $('hud').classList.toggle('asking', on); $('noise').classList.toggle('giggle', on); $('noise').firstElementChild.textContent = on ? 'Laugh' : 'Noise';
  if (!on) { if (avatar.mood === holdIn) avatar.mood = null; giggle = 0; held = false; askSaid = 0; return; }
  const script = pipsGame.for === fin[4].join() ? pipsGame.script : (pipsGame.for = fin[4].join(), pipsGame.script = [...ASK_LINES.map(([a, w]) => [a, () => speak('pip', w, { mood: -0.2, vol: 0.34, send: 0.7 })]), [ASK.jokes[0] - 2.2, () => toast('Hold left click to keep the laugh in. You cannot hold it forever', 5)],
    ...ASK.jokes.flatMap((j, i) => [[j, () => speak('pip', JOKES[fin[4][i]][0], { mood: -0.1, vol: 0.34, send: 0.6 })], [j + ASK.punch - 1, () => sfx.roll()], [j + ASK.punch, () => speak('pip', JOKES[fin[4][i]][1], { mood: -0.35, vol: 0.36, send: 0.6 })], [j + ASK.punch + 1.5, () => { sfx.badum(); sfx.giggle(); }]]), [ASK.end - 3, () => { hush(); sfx.beat(); }]].sort((a, b) => a[0] - b[0]));
  while (askSaid < script.length && t >= script[askSaid][0]) { if (t - script[askSaid][0] < 1.5) script[askSaid][1](); askSaid++; }
  if (paused) return; const g = haunting.data?.[0], funny = isFunny(t); avatar.mood = holdIn;
  if (g) { const a = Math.atan2(g[0] - me.x, g[2] - me.z), turn = Math.atan2(Math.sin(a - camYaw), Math.cos(a - camYaw)); camYaw += turn * (1 - Math.exp(-2.4 * dt)); camPitch = damp(camPitch, 0.1, 2, dt); me.yaw = a; }
  held = (grabbing || keys.has('KeyE')) && !me.tired && me.stamina > 0;
  if (held) { me.stamina = Math.max(0, me.stamina - 23 * dt); me.rest = 0.5; if (me.stamina === 0) { me.tired = true; toast('You are out of breath!', 1.5); } }
  giggle = Math.max(0, giggle + dt * (funny ? (held ? 0.03 : 0.44) : held ? -0.12 : -0.05));
  if (giggle > 0.45 && (snortIn -= dt) <= 0) { snortIn = 0.5 + Math.random() * 0.7; sfx.snort(giggle); }
  if (giggle >= 1) { giggle = 0; hush(); avatar.mood = null; avatar.laugh = 1.3; burst = 1; sfx.laugh(); net.send({ t: 'laugh' }); }
}
let snortIn = 0;
function ending(kind, id) {
  const who = id && id !== myId ? others.get(id)?.char ?? char : char, mine = !id || id === myId, first = !(store.get('endings') ?? '').includes(kind);
  store.set('endings', [...new Set([...(store.get('endings') ?? '').split(',').filter(Boolean), kind])].join()); $('pause').hidden = $('ending').hidden = true; closeNote(); avatar.mood = null; giggle = 0; $('hud').classList.remove('asking');
  if (online) net.send({ t: 's', s: [me.x, me.y, me.z, me.yaw, 'idle', 0, me.stamina, 0, camYaw] });
  playFilm((kind === 'laughed' ? laughed : listened)(who), () => {
    const both = (store.get('endings') ?? '').split(',').length > 1, s = Math.round(stats.secs), rows = [['Time', `${Math.floor(s / 60)} min ${s % 60} s`], ['Caught by Pip', stats.caught], ['Falls and deaths', stats.died], ['Pages found', `${found.size} of ${NOTES.length}`]];
    $('endname').textContent = kind === 'laughed' ? (mine ? 'You laughed' : `${others.get(id)?.name ?? 'A friend'} laughed`) : 'Nobody laughed';
    $('endtext').textContent = kind === 'laughed' ? 'Pip keeps everyone who laughs. There is always one more seat.' : 'The bell rang, and the village heard it. Pip left the mountain. He did not leave you.';
    $('stats').replaceChildren(...rows.flatMap(([a, b]) => [Object.assign(document.createElement('dt'), { textContent: a }), Object.assign(document.createElement('dd'), { textContent: b })]));
    $('endfound').textContent = both ? 'You have seen both endings.' : `${first ? 'New ending! ' : ''}Endings found: 1 of 2. ${kind === 'laughed' ? 'Next time, do not laugh.' : 'What happens if you laugh?'}`;
    paused = true; keys.clear(); grabbing = false; $('ending').hidden = false; document.exitPointerLock?.();
  });
}

// ---------- words ----------
let speechUntil = 0, campSaid = 0, lastHurt = 0;
function hush() { $('speech').hidden = true; speechUntil = 0; }
function speak(who, text, o) { if (who !== 'pip' && asking()) return; const p = $('speech'), pip = who === 'pip'; p.className = pip ? 'pip' : ''; p.textContent = pip ? `“${text}”` : text; p.hidden = false; speechUntil = performance.now() + 1800 + say(who, text, o) * 1000; if (!pip) avatar.talkUntil = speechUntil - 1800; }
function surface(x, z) { const p = pOf(z); if (isIce(x, z)) return 'ice'; if (inCave(x, z)) return 'rock'; if (gradAt(x, z).s > 1.1) return 'rock'; if (p > 100 + bumps(x / 9, z / 9) * 20) return 'snow'; return p < 45 && Math.abs(x - Math.sin(p / 7) * 1.5) < 2.2 ? 'dirt' : 'grass'; }
const DUST = { snow: [0.6, 0.68, 0.78], dirt: [0.26, 0.2, 0.15], grass: [0.17, 0.17, 0.12], rock: [0.3, 0.29, 0.31], ice: [0.45, 0.65, 0.75] };
function foot(view, x, y, z, an, mine) {
  if (!view.footfall) return; view.footfall = false; if (!['walk', 'run', 'climb'].includes(an)) return; const climbing = an === 'climb', on = climbing ? 'rock' : surface(x, z);
  footstep(on, climbing ? 0.5 : an === 'run' ? 1.15 : 0.7, mine ? null : { x, y, z }); if (an === 'run' || on === 'snow') scenery.dust.burst(x, y, z, an === 'run' ? 4 : 2, 0.7, DUST[on], 0.8);
}

// ---------- places ----------
let zone = -1, zoneUntil = 0, onTwig = null, reading = -1, wind = { near: false, warn: false, push: 0 }, warned = false; const zonesSeen = new Set();
const found = new Set((store.get('pages') ?? '').split(',').filter(Boolean).map(Number).filter((i) => NOTES[i])); found.forEach((i) => scenery.readPage(i));
const pageNear = () => NOTES.findIndex((n) => Math.hypot(n.x - me.x, n.z - me.z) < 1.9 && Math.abs(n.y - me.y) < 2.5);
function closeNote() { reading = -1; $('note').hidden = true; }
function openNote(i) {
  reading = i; found.add(i); store.set('pages', [...found].join()); scenery.readPage(i); sfx.page(); const [h, p, s] = $('note').children;
  h.textContent = NOTES[i].title; p.textContent = NOTES[i].text; s.textContent = `Page ${i + 1} of ${NOTES.length}, ${found.size} found. Press E to close`; $('note').hidden = false;
}
function places(dt, now) {
  const z = zoneAt(me.z);
  if (z !== zone && !paused) { zone = z; tooHigh = -1; slowMs = slowN = 0; // a new place gets a new chance at a sharp picture
    if (!zonesSeen.has(z)) { zonesSeen.add(z); const [b, s] = $('zone').children; b.textContent = ZONES[z].name; s.textContent = ZONES[z].hint; $('zone').classList.add('on'); zoneUntil = now + 5500; const c = char; setTimeout(() => { if (state === 'play' && !paused && !me.dead && zone === z) speak(c, ZONE_LINES[c][z]); }, 5200); } }
  if (zoneUntil < now) $('zone').classList.remove('on');
  if (reading >= 0 && (me.dead || Math.hypot(NOTES[reading].x - me.x, NOTES[reading].z - me.z) > 3.5)) closeNote();
  if (me.mode === 'ground') {
    const t = twigs.find((q) => Math.hypot(q.x - me.x, q.z - me.z) < q.r) ?? null;
    if (t && t !== onTwig && me.moving > 0.8) { burst = Math.max(burst, 0.6); sfx.snap(); onTwig = t; } else if (!t) onTwig = null;
  }
  wind = windAt(me.z, Date.now());
  if (wind.warn && !warned) { sfx.whistle(); toast('The wind is coming! Hold on', 2); } warned = wind.warn;
  if (z === 1 && Math.random() < dt * 0.12) sfx.whisper();
}

// ---------- ghosts ----------
const NAMES = (id) => (id === myId ? 'you' : others.get(id)?.name ?? 'someone');
const near = (g) => (g ? Math.max(0, 1 - Math.hypot(g[0] - me.x, g[1] - me.y, g[2] - me.z) / 38) : 0);
function ghostEvent(e) {
  if (state !== 'play') return; const mine = e.id === myId, g = haunting.data?.[0], at = g ? { x: g[0], y: g[1], z: g[2] } : null;
  if (e.e === 'wake') { sfx.wake(); toast('Something small is singing on the mountain…', 5); }
  if (e.e === 'heard') { sfx.heard(at); if (mine) toast('Pip heard you', 2); }
  if (e.e === 'hunt') { sfx.hunt(mine ? null : at); toast(mine ? 'Pip is after you! Freeze, or run to a fire' : `Pip is after ${NAMES(e.id)}!`, 3); }
  if (e.e === 'lost' && mine) toast('He lost you…', 2.5);
  if (e.e === 'cling' && mine) { sfx.giggle(); toast('A little ghost is on your back! Jump!', 3); }
  if (e.e === 'ice') { const c = icicles[e.i], n = Math.max(0, 1 - Math.hypot(c.x - me.x, c.z - me.z) / 25); scenery.dropIcicle(e.i); sfx.crack(n); setTimeout(() => { sfx.shatter(n); shake = Math.max(shake, n * 0.5); }, 1250); }
  if (e.e === 'icehit' && mine) { struck(me); shake = 1; toast('An icicle hit you! Quiet…', 2.5); }
  if (e.e === 'eek' && mine) sfx.eek();
  if (e.e === 'wait' && canPull()) toast(`The bell needs everyone: ${e.here} of ${e.need} here`);
  if (e.e === 'ring') { scenery.ringBell(0.13, 6); sfx.bell(0.9, 1); shake = Math.max(shake, 0.35); if (e.n < RINGS) { toast(e.n === 1 ? 'It rang! Pip heard it. Run to the fire!' : 'One more time! He is coming!', 4); setTimeout(() => { if (state === 'play' && !me.dead) speak('pip', RING_LINES[e.n], { mood: 0.5, vol: 0.3, send: 1.2 }); }, 2600); } }
  if (e.e === 'ask') { toastUntil = 0; $('toast').classList.remove('on'); hush(); askSaid = 0; me.stamina = 100; me.tired = false; sfx.wake(); }
  if (e.e === 'end') { ending(e.kind, e.id); return; }
  if (e.e === 'grab') { if (mine) { if (!me.dead) { stats.caught++; thrown(me, e.dx, e.dz); scareLeft = 0.85; shake = 1.4; toastUntil = 0; $('toast').classList.remove('on'); hush(); sfx.scare(); } } else toast(`Pip caught ${NAMES(e.id)}`, 3); }
}
let shake = 0, kick = 0, pantIn = 0, fallVoice = false;
const LOUD = { walk: 0.08, run: 0.35, climb: 0.1, jump: 0.15, fall: 0.2, tumble: 0.45, pull: 0.5 }, BURST = { land: 0.35, hurt: 0.8, leap: 0.25 };
function closeMic() { voice.setTrack(null); stopMic(); }
async function micSettings() {
  const wanted = $('voice').value, hears = $('mic').checked;
  if (wanted === 'off' && !hears) closeMic();
  else try { await startMic(); voice.setTrack(wanted === 'off' ? null : sendTrack); } catch {
    $('voice').value = 'off'; $('mic').checked = false; voiceMode = 'off'; pipHears = false; closeMic(); toast('Your microphone is blocked or missing', 4); return;
  }
  if (state !== 'play') { closeMic(); return; }
  voiceMode = $('voice').value; pipHears = $('mic').checked;
}
$('mic').onchange = micSettings;
// Turning voice on also lets Pip listen. That is the game! It can be switched off again.
$('voice').onchange = () => { if ($('voice').value !== 'off' && voiceMode === 'off') $('mic').checked = true; micSettings(); };

// ---------- controls ----------
function pause(on) { paused = on; $('pause').hidden = !on || !$('ending').hidden; if (on) { keys.clear(); grabbing = false; jumpPressed = false; } }
async function resume() {
  startSound(); $('ending').hidden = true; pause(false);
  if (greet) { greet = false; toast('“Come up. I saved you a seat.”  Pip', 6); }
  // Some browsers refuse to lock the mouse. Then you look around by moving it with the right button held.
  try { await $('view').requestPointerLock(); dragLook = false; } catch { dragLook = true; }
}
$('home').onclick = () => toMenu(); $('replay').onclick = () => { const { slot } = me; me = createPlayer(0, slot); camYaw = Math.PI; campSaid = 0; zone = -1; zonesSeen.clear(); stats = { secs: 0, caught: 0, died: 0 }; if (!room) { haunt = createHaunt(Math.floor(Math.random() * 1e9)); fin = null; haunting.show(null); } resume(); };
$('resume').onclick = $('again').onclick = resume; $('quit').onclick = () => toMenu();
$('unstick').onclick = () => { const { camp, slot } = me; me = createPlayer(camp, slot); resume(); };
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && state === 'play' && !paused) pause(true); });
addEventListener('blur', () => { keys.clear(); grabbing = false; });
addEventListener('mousemove', (e) => {
  if (state !== 'play' || paused || !(document.pointerLockElement || (dragLook && e.buttons & 2))) return;
  camYaw -= e.movementX * 0.0024; camPitch = THREE.MathUtils.clamp(camPitch + e.movementY * 0.0022, -1.1, 1.25);
});
addEventListener('contextmenu', (e) => { if (state === 'play') e.preventDefault(); });
addEventListener('mousedown', (e) => { if (state === 'play' && !paused && e.button === 0) grabbing = true; });
addEventListener('mouseup', (e) => { if (e.button === 0) grabbing = false; });
addEventListener('wheel', (e) => { if (state === 'play') camDist = THREE.MathUtils.clamp(camDist + Math.sign(e.deltaY) * 0.5, 3, 8); });
addEventListener('keydown', (e) => {
  if (state === 'film') { if (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter') { e.preventDefault(); film.stop(); } return; }
  if (state !== 'play') return;
  if (e.code === 'Escape' && !paused && !document.pointerLockElement) { pause(true); return; }
  if (paused) return;
  if (['Space', 'Tab'].includes(e.code)) e.preventDefault();
  if (e.repeat) return; keys.add(e.code);
  if (e.code === 'Space') jumpPressed = true;
  if (e.code === 'KeyF') light = !light;
  if (e.code === 'KeyQ' && avatar.laugh <= 0 && !me.dead) { avatar.laugh = 1.3; burst = 1; sfx.laugh(); net.send({ t: 'laugh' }); }
  if (e.code === 'KeyE') interact();
});
addEventListener('keyup', (e) => keys.delete(e.code));
const atBell = () => Math.hypot(me.x - BELL.x, me.z - BELL.z) < 4 && Math.abs(me.y - BELL.y) < 4;
function nearest() { let best = null, bd = 3.6; for (const o of others.values()) if (o.s) { const d = Math.hypot(o.s[0] - me.x, o.s[1] - me.y, o.s[2] - me.z); if (d < bd) { bd = d; best = o; } } return best; }
function interact() { if (me.dead) return; if (atBell()) return; if (reading >= 0) closeNote(); else if (pageNear() >= 0) openNote(pageNear()); else { const o = nearest(); if (o) net.send({ t: 'help', id: o.id }); } }

function readInput() {
  const k = (...c) => (c.some((x) => keys.has(x)) ? 1 : 0), fwd = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), side = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft');
  const sx = Math.sin(camYaw), cz = Math.cos(camYaw), l = Math.hypot(fwd, side) || 1;
  const i = { fwd, side, mx: (sx * fwd - cz * side) / l, mz: (cz * fwd + sx * side) / l, run: !!k('ShiftLeft', 'ShiftRight'), climb: grabbing, jump: jumpPressed, hold: keys.has('Space'), wind: wind.push }; jumpPressed = false; return i;
}
const LINES = { smooth: 'This ice is too smooth to climb. Go through the cave', exhausted: 'Your arms give out!', died: 'The mountain got you', respawn: 'You wake up beside the fire' };
function events() {
  for (const e of me.events) { if (e === 'died') stats.died++; sfx[e]?.(); burst = Math.max(burst, BURST[e] ?? 0); if (LINES[e]) toast(LINES[e]);
    if (e === 'land' || e === 'hurt') { const on = surface(me.x, me.z); footstep(on, 1.6); scenery.dust.burst(me.x, me.y, me.z, e === 'hurt' ? 22 : 11, 1.7, DUST[on]); shake = Math.max(shake, e === 'hurt' ? 1.1 : 0.3); kick = -0.22; }
    if (e === 'grab' || e === 'slip') scenery.dust.burst(me.x, me.y + 0.9, me.z, 5, 0.6, DUST[inCave(me.x, me.z) ? 'ice' : 'rock'], 0.3);
    if (e === 'hurt' && clock - lastHurt > 25) { lastHurt = clock; setTimeout(() => { if (state === 'play' && !me.dead) speak(char, HURT_LINES[char][(Math.random() * 2) | 0], { mood: 0.4 }); }, 1500); }
    if (e === 'camp' && me.camp > campSaid) { campSaid = me.camp; const l = PIP_LINES[me.camp], line = typeof l === 'string' ? l : l?.[char]; if (line) setTimeout(() => { if (state === 'play' && !me.dead) speak('pip', line, { mood: -0.25, vol: 0.2, send: 1.3 }); }, 3800); } if (e === 'camp') toast(`${CAMP_NAMES[me.camp]}: progress saved`, 4); }
  me.events.length = 0;
}

// ---------- every frame ----------
let danger = 0, creakIn = 0, acc = 0, sendIn = 0, beatIn = 0, clock = 0;
function sample(o, now) {
  const at = now - 130, b = o.buf; if (!b.length) return;
  let i = b.length - 1; while (i > 0 && b[i].at > at) i--;
  const p = b[i], q = b[i + 1]; if (!q) { o.s = p.s; return; }
  const f = THREE.MathUtils.clamp((at - p.at) / (q.at - p.at || 1), 0, 1), far = Math.hypot(p.s[0] - q.s[0], p.s[1] - q.s[1], p.s[2] - q.s[2]) > 8;
  const turn = Math.atan2(Math.sin(q.s[3] - p.s[3]), Math.cos(q.s[3] - p.s[3]));
  o.s = far ? q.s : [0, 1, 2].map((n) => p.s[n] + (q.s[n] - p.s[n]) * f).concat(p.s[3] + turn * f, q.s.slice(4));
}
function aim(l, x, y, z, yaw, pitch, on) {
  const dx = Math.sin(yaw), dz = Math.cos(yaw); l.visible = true; l.intensity = on ? 48 : 0;
  l.position.set(x + dx * 0.35, y + 1.25, z + dz * 0.35); l.target.position.set(x + dx * 8, y + 1.1 + Math.sin(pitch) * 8, z + dz * 8);
}
const damp = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt));

function tick(dt) {
  dt = Math.min(dt, 0.1); clock += dt; const now = performance.now();
  if (state === 'play') {
    acc += dt; const none = { mx: 0, mz: 0, fwd: 0, side: 0, climb: me.mode === 'climb' || wind.near, wind: wind.push };
    const game = asking(), was = me.pulling; me.pulling = !paused && !game && keys.has('KeyE') && canPull();
    while (acc >= 1 / 60) { const i = readInput(); step(me, paused || game || me.pulling ? none : i, 1 / 60); acc -= 1 / 60; }
    if (me.pulling) { // step up to the rope
      const dx = me.x - BELL.x, dz = me.z - BELL.z, d = Math.hypot(dx, dz) || 1, k = 1 - Math.exp(-6 * dt); me.x += (BELL.x + (dx / d) * 0.62 - me.x) * k; me.z += (BELL.z + (dz / d) * 0.62 - me.z) * k; me.y = heightAt(me.x, me.z); me.yaw = Math.atan2(-dx, -dz); if (!was) creakIn = 0; if ((creakIn -= dt) <= 0) { creakIn = 1.08; sfx.creak(); scenery.ringBell(0.012, 1.2); }
    }
    const at = performance.now(); if (!paused || room) stats.secs += (at - (stats.at ?? at)) / 1000; stats.at = at; events(); pipsGame(dt);
  }
  if (state === 'play') {
    places(dt, now); const a = animMe(), g = haunting.data; burst = Math.max(0, burst - dt * (burst > 0.9 ? 0.09 : 1.3));
    noise = me.dead ? 0 : Math.max(LOUD[a] ?? 0, burst, pipHears ? micLevel(dt) : 0);
    const talking = voiceMode === 'open' || (voiceMode === 'hold' && keys.has('KeyV')); if (sendTrack) sendTrack.enabled = talking;
    const label = voiceMode === 'off' ? '' : talking ? (voiceMode === 'open' ? 'Microphone on' : 'Talking') : 'Hold V to talk';
    if ($('talk').textContent !== label) { $('talk').textContent = label; $('talk').hidden = !label; } $('talk').classList.toggle('on', talking);
    if (g?.slice(1).some((m) => m[4] === 'cling' && m[5] === myId)) { me.stamina = Math.max(0, me.stamina - 11 * dt); me.rest = 0.7; noise = Math.max(noise, 0.3); if ((giggleIn -= dt) <= 0) { giggleIn = 1.3; sfx.giggle(); } }
    if (!room && haunt && !(paused && (!$('ending').hidden || fin?.[0] === 'ask'))) {
      tick.h = (tick.h ?? 0) + dt; if (tick.h > 0.066) {
        const e = stepHaunt(haunt, [{ id: myId, x: me.x, y: me.y, z: me.z, yaw: me.yaw, look: a === 'climb' || a === 'hang' ? me.yaw : camYaw, light, noise, dead: me.dead > 0, jumping: a === 'jump', pull: a === 'pull' }], Math.min(0.2, tick.h)); tick.h = 0;
        haunting.data = packHaunt(haunt); fin = packFinale(haunt); e.forEach(ghostEvent);
      }
    }
    const pip = g?.[0]; if (pip && pip[4] !== 'sleep' && pip[4] !== 'ask' && (tuneIn -= dt) <= 0) { tuneIn = pip[4] === 'hunt' ? 0.28 : 0.9 + Math.random() * 1.4; sfx.tune({ x: pip[0], y: pip[1], z: pip[2] }, pip[4] === 'hunt'); }
    tick.hunted = pip?.[4] === 'hunt' && pip[5] === myId; danger = !pip ? 0 : tick.hunted ? 1 : pip[4] === 'hunt' ? 0.55 : pip[4] === 'listen' ? 0.5 * near(pip) + 0.1 : 0.35 * near(pip);
    $('noise').querySelector('i').style.transform = `scaleX(${asking() ? giggle : noise})`; $('noise').classList.toggle('loud', asking() ? giggle > 0.7 : noise > 0.3); $('shade').classList.toggle('hunted', !!tick.hunted);
  } else $('shade').classList.remove('hunted');
  const anim = state === 'menu' ? 'idle' : animMe(), a2 = anim, r = avatar.root, weak = me.stamina < 25;
  const jumpFar = r.position.distanceTo(eye.set(me.x, me.y, me.z)) > 6;
  if (jumpFar) r.position.set(me.x, me.y, me.z); else { r.position.x = damp(r.position.x, me.x, 26, dt); r.position.y = damp(r.position.y, me.y, 20, dt); r.position.z = damp(r.position.z, me.z, 26, dt); }
  let focus = r.position; portrait.color.set(state === 'menu' ? '#ffd2a6' : '#9fe8d2'); if (state === 'menu') portrait.intensity = 5;
  if (state === 'film') { film.update(clock, dt); focus = film.focus; }
  else if (state === 'menu') {
    if (camera.fov !== 62) { camera.fov = 62; camera.updateProjectionMatrix(); } const f = CAMPFIRES[0], a = 0.5 + Math.sin(clock * 0.12) * 0.12; r.rotation.y = a;
    r.position.set(f.x + 1.1, heightAt(f.x + 1.1, f.z + 0.6), f.z + 0.6);
    camera.position.set(r.position.x + Math.sin(a) * 3.7, r.position.y + 1.35, r.position.z + Math.cos(a) * 3.7);
    portrait.position.copy(camera.position).add({ x: 0.8, y: 0.9, z: 0 });
    camera.lookAt(r.position.x - 1.25 * Math.cos(a), r.position.y + 1.05, r.position.z + 1.25 * Math.sin(a));
  } else {
    r.rotation.y = me.yaw;
    const tx = r.position.x, ty = r.position.y + 1.45, tz = r.position.z, cp = Math.cos(camPitch), dx = -Math.sin(camYaw) * cp, dy = Math.sin(camPitch), dz = -Math.cos(camYaw) * cp;
    let d = 0.6; const roofed = ty < ceilingAt(tx, tz);
    const reach = asking() ? 2.1 : camDist; while (d < reach && ty + dy * d > heightAt(tx + dx * d, tz + dz * d) + 0.35 && !inHouse(tx + dx * d, ty + dy * d, tz + dz * d) && (!roofed || ty + dy * d < ceilingAt(tx + dx * d, tz + dz * d) - 0.4)) d += 0.15;
    tick.d ??= d; tick.d = damp(tick.d, d, d < tick.d ? 22 : 5, dt);
    camera.position.set(tx + dx * tick.d, ty + dy * tick.d, tz + dz * tick.d); camera.position.y = Math.max(camera.position.y, heightAt(camera.position.x, camera.position.z) + 0.25);
    // In Pip's game the camera looks past your shoulder, so you can see each other.
    tick.side = damp(tick.side ?? 0, asking() ? 0.95 : 0, 3, dt); const ox = -Math.cos(camYaw) * tick.side, oz = Math.sin(camYaw) * tick.side; camera.position.x += ox; camera.position.z += oz;
    camera.lookAt(tx + ox * 0.75, ty, tz + oz * 0.75); avatar.root.visible = tick.d > 1;
    // The camera feels weight: it dips on landings, widens at speed and shakes when it hurts.
    shake = Math.max(0, shake - dt * 1.8); kick = damp(kick, 0, 7, dt); const sp = Math.hypot(me.vx, me.vz), fov = 62 + (a2 === 'run' ? 5 : 0) + (me.mode === 'air' ? Math.min(14, Math.max(0, -me.vy - 4) * 0.9) : 0) + (tick.hunted ? 3 : 0), bob = me.mode === 'ground' && sp > 1 ? Math.abs(Math.sin(avatar.phase)) * 0.028 : 0;
    camera.fov = damp(camera.fov, fov, 5, dt); camera.updateProjectionMatrix(); camera.position.y += kick + bob; const q = shake * shake * 0.16; camera.position.x += Math.sin(clock * 61) * q; camera.position.y += Math.sin(clock * 73) * q; camera.rotation.z += Math.sin(clock * 47) * q * 0.35;
    aim(torches[me.slot], me.x, me.y, me.z, me.mode === 'climb' ? me.yaw : camYaw, me.mode === 'climb' ? 0.6 : -camPitch * 0.7, light && !me.dead);
  }
  if (state !== 'film') { avatar.talk = performance.now() < (avatar.talkUntil ?? 0) ? 0.1 : 0; avatar.update(clock, dt, anim, weak); }
  if (state === 'play') {
    foot(avatar, me.x, me.y, me.z, anim, true); if (speechUntil && speechUntil < now) hush();
    if (me.stamina < 40 && !me.dead && (pantIn -= dt) <= 0) { pantIn = 0.95; sfx.pant(1.4 - me.stamina / 40); }
    if (anim === 'fall' && me.vy < -12) { if (!fallVoice) { fallVoice = true; sfx.fall(); } } else if (me.mode !== 'air') fallVoice = false;
    if ((weak || me.health < 35 || tick.hunted) && !me.dead && (beatIn -= dt) <= 0) { beatIn = 0.8; sfx.beat(); }
    if (online && (sendIn -= dt) <= 0) { sendIn = 0.066; const q = (v) => Math.round(v * 100) / 100; net.send({ t: 's', s: [q(me.x), q(me.y), q(me.z), q(me.yaw), anim, light ? 1 : 0, me.stamina, q(noise), q(me.mode === 'climb' ? me.yaw : camYaw)] }); }
    $('stamina').firstChild.style.transform = `scaleX(${me.stamina / 100})`; $('health').firstChild.style.transform = `scaleX(${me.health / 100})`;
    $('stamina').classList.toggle('low', weak || me.tired); $('shade').classList.toggle('weak', me.health < 35);
    const label = `${Math.max(0, Math.round(me.y - CAMPFIRES[0].y))} m`; if (tick.label !== label) { tick.label = label; $('height').replaceChildren(label, Object.assign(document.createElement('small'), { textContent: `Bell at ${Math.round(BELL.y - CAMPFIRES[0].y)} m` })); }
    const friend = nearest(), hint = paused || me.dead || asking() ? '' : canPull() ? (me.pulling ? '' : `Hold E  Pull the bell rope (${fin[1]} of ${RINGS} rings)`) : atBell() ? 'The bell is resting' : reading < 0 && pageNear() >= 0 ? 'E  Read the page' : friend ? `E  Give ${friend.name} energy` : ''; if ($('prompt').textContent !== hint) $('prompt').textContent = hint;
    const pl = canPull() && fin[2] > 0 ? fin[2] : 0; $('pull').hidden = !pl; if (pl) $('pull').firstChild.style.transform = `scaleX(${pl})`;
    if (toastUntil < now) $('toast').classList.remove('on');
  } else $('shade').classList.remove('weak');
  if (state === 'play') for (const o of others.values()) {
    sample(o, now); if (!o.s) continue; const [x, y, z, yaw, an, on, st, , look] = o.s; o.view.root.visible = true; o.view.root.position.set(x, y, z); o.view.root.rotation.y = yaw;
    const vx = x - me.x, vz = z - me.z, vd = Math.hypot(vx, vz), right = vd > 0.1 ? (-Math.cos(camYaw) * vx + Math.sin(camYaw) * vz) / vd : 0;
    o.view.talk = voice.place(o.id, Math.hypot(vd, y - me.y), right, dt); o.li?.classList.toggle('talking', o.view.talk > 0.02);
    o.view.update(clock, dt, an, st < 25); foot(o.view, x, y, z, an, false); aim(torches[o.slot], x, y, z, look, 0, on && an !== 'dead');
  }
  listen(camera.position.x, camera.position.y, camera.position.z, state === 'film' ? Math.PI : camYaw); scenery.update(clock, dt, focus, camera.position, state === 'play' ? wind.push : 0);
  const F = state === 'film' ? focus : me, fire = Math.min(...CAMPFIRES.map((c) => Math.hypot(c.x - F.x, c.y - F.y, c.z - F.z))); ambience(dt, clock, F.y, Math.max(0, 1 - fire / 11), inCave(F.x, F.z) && F.y < ceilingAt(F.x, F.z) ? 1 : 0, state === 'play' ? Math.abs(wind.push) / 2.7 : 0, zoneAt(F.z));
  music(dt, state === 'play' ? danger : 0, state === 'film' ? film.music : state === 'menu' ? 'menu' : asking() ? 'none' : 'climb'); haunting.pip.chat = speechUntil > now + 1500 ? 1 : 0;
  if (asking()) torches.forEach((l) => { l.intensity *= 0.1; }); // Pip dims your lights while he plays
  if (state !== 'film') haunting.update(clock, dt); if (scareLeft > 0) { scareLeft -= dt; torches[me.slot].intensity = 0; haunting.scare(camera, clock, dt, scareLeft); avatar.root.visible = false; }
  tick.n = (tick.n ?? 0) + 1; renderer.shadowMap.needsUpdate = tick.n % (level > 2 ? 3 : 2) === 1;
  filmTime.value = clock; composer.render(dt);
}
setAvatar();
let last = performance.now();
renderer.setAnimationLoop((t) => { const dt = (t - last) / 1000; last = t; if (dt > 0) { watchSpeed(dt * 1000); tick(dt); } });
if (import.meta.env.DEV) window.__game = { film, playStory, ending, get stats() { return stats; }, get giggle() { return giggle; }, get state() { return state; }, camera, scenery, get avatar() { return avatar; }, tick, renderer, composer, scene, torches, haunting, voice, get haunt() { return haunt; }, get noise() { return noise; }, get scare() { return scareLeft; }, others, net, get me() { return me; }, set yaw(v) { camYaw = v; }, set pitch(v) { camPitch = v; }, get level() { return level; }, get online() { return online; } };
