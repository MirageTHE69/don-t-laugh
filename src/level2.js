// Level 2: a big mountain you may climb from any side. Its own land, light, weather, camera and keys. Level 1 sleeps while this runs.
import * as THREE from 'three';
import { Climber } from './climber.js';
import { CliffContact } from './cliff.js';
import { Land, farLand } from './rock-land.js';
import { stone, steppingAside } from './land-mats.js';
import { uTime, uWind } from './material.js';
import { Dust, soft } from './scenery.js';
import { Finds, Heavens, Woods, buildings } from './level2-world.js';
import { Powers } from './powers.js';
import { thorMask } from './thor.js';
import { ambience, footstep, listen, music, sfx } from './sound.js';
import { useGround } from '../shared/ground.js';
import { ground2 } from '../shared/ground2.js';
import { ALTAR, BELLS, CAMPS, LAND2, PEAK, RUNES, SIGHTS, ZONES2, zoneOf, last } from '../shared/rock.js';
import { animRock, bounce, createClimber, stepRock, CHEST } from '../shared/rock-physics.js';
import { Thunder } from '../shared/thor.js';

const $ = (id) => document.getElementById(id), damp = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt)), { dist, cast, floorAt, field: F } = LAND2;
const saved = () => { try { return JSON.parse(localStorage.getItem('dl-level2')) ?? {}; } catch { return {}; } };
const away = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

const SAY = { exhausted: 'Your arms give out!', died: 'The mountain got you', respawn: 'You wake up beside the fire', smooth: 'This ice is too smooth. Find another way' };
const DUST = { snow: [0.6, 0.68, 0.78], dirt: [0.26, 0.2, 0.15], grass: [0.24, 0.22, 0.14], rock: [0.32, 0.27, 0.2], ice: [0.45, 0.65, 0.75] };
export class Level2 {
  static async open(o) {
    const w = new Level2(o); // wait for the land around the start, so nobody sees it being built
    for (const t0 = performance.now(); performance.now() - t0 < 20000;) { w.rock.update(w.me); w.woods.update(w.camera.position, 6); if (!w.rock.waiting && w.rock.built) break; await new Promise((r) => setTimeout(r, 4)); }
    w.start(); w.friends?.attach(w); return w;
  }
  // friends: the online room, if there is one. mic: how loud you are, and whether friends hear you.
  constructor({ renderer, view, char, low, leave, warm, friends = null, mic = null }) {
    const s = saved(), room = friends?.quest, scene = new THREE.Scene(); Object.assign(this, { renderer, view, low, leave, warm, friends, mic, scene, t: 0, n: 0, yaw: 0.02, pitch: 0.08, far: 5.2, d: 5, side: 0, keys: new Set(), grab: false, jump: false, paused: true, light: false, dark: 0, kick: 0, wind: 0, shook: 0, zone: -1, boing: 0 });
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1700); const first = CAMPS[s.camp] ? s.camp : 0, camp = room ? room.camp : first; this.me = createClimber(LAND2, camp, friends?.slot ?? 0); this.old = { scene: view.scene, camera: view.camera }; useGround(ground2(() => [this.me]));
    // Alone, what you find and what you save are the same thing. In a room you use what the room has found, and only what is found while you are there goes into your own save.
    this.own = { camp: first, camps: new Set([0, first, ...(s.camps ?? [])]), runes: [0, 1, 2].map((i) => !!s.runes?.[i]), mask: !!s.mask, bells: new Set(s.bells) };
    this.thunder = new Thunder(); this.thunder.runes = room ? [...room.runes] : this.own.runes; this.thunder.owned = this.own.mask || !!room?.mask; this.taken = room ? new Set(room.bells) : this.own.bells; this.reached = room ? new Set([...this.own.camps, camp]) : this.own.camps; this.seen = new Set(s.seen); this.thunder.bonus = Math.floor(this.taken.size / 10) * 10; this.thunder.energy = this.thunder.full;
    this.sky = new Heavens(scene); this.rock = new Land(scene, { land: LAND2, mat: stone(), fine: 32, far: 90, plants: true }); scene.add(farLand(F, steppingAside(stone(), this.rock.uniforms), 2, 40)); buildings(scene); this.woods = new Woods(scene); this.dust = new Dust(scene, 300); this.sparks = new Dust(scene, 420, 0.13); this.finds = new Finds(scene, this.taken); this.finds.gift = thorMask(); this.finds.mask.add(this.finds.gift);
    this.torch = new THREE.SpotLight('#ffe9bd', 0, 34, 0.62, 0.8, 1.1); scene.add(this.torch, this.torch.target);
    this.mist = Array.from({ length: 12 }, (_, i) => { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: '#d8cfc4', transparent: true, opacity: 0.1, depthWrite: false, fog: false })); o.scale.set(30 + (i % 4) * 10, 6 + (i % 3) * 3, 1); o.userData.a = i * 2.4; o.userData.r = 26 + i * 5; scene.add(o); return o; });
    this.avatar = new Climber(char); this.avatar.contact = new CliffContact(LAND2, this.me); scene.add(this.avatar.root); this.eye = new THREE.Vector3(this.me.x, this.me.y + 1.4, this.me.z); this.camera.position.set(this.me.x, this.me.y + 2, this.me.z - 5); this.powers = new Powers(this);
  }
  get land() { return LAND2; }
  save() { try { localStorage.setItem('dl-level2', JSON.stringify({ camp: this.own.camp, camps: [...this.own.camps], runes: this.own.runes, mask: this.own.mask, bells: [...this.own.bells], seen: [...this.seen] })); } catch { /* private mode */ } }
  start() {
    this.view.scene = this.scene; this.view.camera = this.camera; $('wall-hud').hidden = false; this.pause(true); const on = (target, type, f) => { target.addEventListener(type, f); this.off.push(() => target.removeEventListener(type, f)); }; this.off = []; const P = this.powers;
    on(document, 'pointerlockchange', () => { if (!document.pointerLockElement && !this.paused) this.pause(true); }); on(window, 'blur', () => { this.keys.clear(); this.grab = false; this.me.web = null; P.cancel(); });
    on(window, 'mousemove', (e) => { if (this.paused || !(document.pointerLockElement || e.buttons & 2)) return; this.yaw -= e.movementX * 0.0024; this.pitch = THREE.MathUtils.clamp(this.pitch + e.movementY * 0.0022, -1.45, 1.4); });
    on(window, 'mousedown', (e) => { if (this.paused) return; if (e.button === 2 && document.pointerLockElement) P.tap(); if (e.button === 0) { if (P.canSmash) this.grabAt = performance.now(); else this.grab = true; } });
    on(window, 'mouseup', (e) => { if (e.button) return; if (this.grabAt && performance.now() - this.grabAt < 180) P.punch(); this.grabAt = 0; this.grab = false; });
    on(window, 'contextmenu', (e) => { if (!this.paused) e.preventDefault(); }); on(window, 'wheel', (e) => { if (!this.paused) this.far = THREE.MathUtils.clamp(this.far + Math.sign(e.deltaY) * 0.5, 3, 10); });
    on(window, 'keydown', (e) => {
      if (this.paused) return; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); if (e.repeat) return; this.keys.add(e.code); const slot = /^(?:Digit|Numpad)([1-4])$/.exec(e.code); if (slot) P.use(slot[1] - 1);
      if (e.code === 'Space') this.jump = true; if (e.code === 'KeyF') this.light = !this.light; if (e.code === 'KeyR') P.press(); if (e.code === 'KeyC') P.web(true); if (e.code === 'KeyE') this.touch(); if (e.code === 'KeyQ' && this.avatar.laugh <= 0 && !this.me.dead) { this.avatar.laugh = 1.3; P.burst = 1; sfx.laugh(); this.friends?.send({ t: 'laugh' }); } if (e.code === 'Escape') this.pause(true);
    });
    on(window, 'keyup', (e) => { if (this.keys.has(e.code) && !this.paused) { if (e.code === 'KeyR') P.charge(true); if (e.code === 'KeyC') P.web(false); } this.keys.delete(e.code); });
    $('wall-resume').onclick = () => this.resume(); $('wall-quit').onclick = () => this.close(); $('wall-home').onclick = () => { this.travel(this.me.camp); this.resume(); };
    $('wall-all').textContent = 'Testing: give me everything'; $('wall-all').onclick = () => { if (this.friends) this.thunder.owned = true; else { this.thunder.runes.fill(true); this.thunder.take(); this.own.mask = true; } this.thunder.energy = this.thunder.full; this.powers.pack.own(); CAMPS.forEach((_, i) => this.reached.add(i)); this.save(); this.powers.changed(); this.camps(); $('wall-all').textContent = 'You have everything. Press 4 for Thor'; };
  }
  camps() { const box = $('wall-camps'); box.replaceChildren(...CAMPS.map((c, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'plain'; b.textContent = this.reached.has(i) ? c.name : '?'; b.disabled = !this.reached.has(i); b.onclick = () => { this.travel(i); this.resume(); }; return b; })); }
  // Wake up at a campfire you have already reached.
  travel(i) { const { me } = this, { events } = me; Object.assign(me, createClimber(LAND2, i, me.slot), { events, camp: i }); if (this.own.camps.has(i)) this.own.camp = i; this.thunder.hammer = null; this.eye.set(me.x, me.y + 1.4, me.z); this.avatar.root.position.set(me.x, me.y, me.z); this.travelled = true; this.save(); }
  pause(on) { this.paused = on; this.keys.clear(); this.grab = this.jump = false; this.me.web = null; this.powers.cancel(); $('wall-pause').hidden = !on; if (on) this.camps(); if (on && document.pointerLockElement) document.exitPointerLock(); }
  async resume() { this.pause(false); try { await $('view').requestPointerLock(); } catch { /* hold the right button to look around instead */ } }
  say(text, secs = 2.6) { const t = $('wall-toast'); t.textContent = text; t.classList.add('on'); clearTimeout(this.quiet); this.quiet = setTimeout(() => t.classList.remove('on'), secs * 1000); }
  shake(v) { this.shook = Math.max(this.shook, v); }
  anim() { return animRock(this.me); }
  input() {
    const k = (...c) => (c.some((x) => this.keys.has(x)) ? 1 : 0), fwd = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), side = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), s = Math.sin(this.yaw), c = Math.cos(this.yaw), l = Math.hypot(fwd, side) || 1;
    const i = { fwd, side, mx: (s * fwd - c * side) / l, mz: (c * fwd + s * side) / l, run: !!k('ShiftLeft', 'ShiftRight'), climb: this.grab, jump: this.jump, hold: this.keys.has('Space') }; this.jump = false; return this.powers.input(i);
  }
  surface(x, y, z) { if (y < 1 && LAND2.ice(x, z)) return 'ice'; dist(x, y, z); if (last.ice > 0.5) return 'ice'; if (y > 232 && last.soil > 0.2) return 'snow'; return last.soil > 0.5 ? (y > 160 ? 'dirt' : 'grass') : 'rock'; }

  // ---------- things to find ----------
  near() { const { me, thunder } = this; for (let i = 0; i < 3; i++) if (!thunder.runes[i] && Math.hypot(RUNES[i].x - me.x, RUNES[i].z - me.z) < 3.4 && Math.abs(RUNES[i].y - me.y) < 5) return { text: 'Touch the rune stone', do: () => this.rune(i) }; if (!thunder.owned && away(this.finds.altar, me) < 4) return { text: thunder.ready ? 'Take the mask of Thor' : 'The mask will not move. Wake all three rune stones', do: () => thunder.ready && this.mask() }; if (Math.hypot(PEAK.x - me.x, PEAK.z - me.z) < 4.5 && me.y > 400) return { text: 'Ring the second bell', do: () => this.ringBell() }; const pal = this.friends?.near; return pal && !me.dead ? { text: `Give ${pal.name} energy`, do: () => this.friends?.send({ t: 'help', id: pal.id }) } : null; }
  touch() { if (!this.me.dead) this.near()?.do(); }
  // Something was found, by you or by a friend. Friends share everything they find.
  found(k, i, who) { if (k === 'rune') this.rune(i, who); if (k === 'mask') this.mask(who); if (k === 'bell') this.bell(this.finds.bells[i], who); if (k === 'ring') this.ringBell(who); if (k === 'camp') { this.reached.add(i); this.own.camps.add(i); this.say(`${who} reached ${CAMPS[i].name}`, 3); this.save(); if (this.paused) this.camps(); } }
  // After a lost connection: catch up with the room without a sound.
  share(q) { const t = this.thunder; q.runes.forEach((on, i) => { if (on) t.runes[i] = true; }); q.bells.forEach((i) => this.taken.add(i)); if (q.mask && !t.owned) { t.take(); this.powers.pack.own(); this.powers.changed(); } this.reached.add(q.camp); }
  rune(i, who) { const { thunder } = this; if (!thunder.touch(i)) return; this.own.runes[i] = true; if (!who) this.friends?.send({ t: 'find', k: 'rune', i }); const q = RUNES[i], n = thunder.runes.filter(Boolean).length; sfx.rune(n); this.powers.flash(new THREE.Vector3(q.x, q.y + 3, q.z), 0.7); this.say(n < 3 ? `${who ? `${who} woke a stone` : 'The stone wakes up'}. ${n} of 3` : 'All three are awake! Go to the altar', 3.5); this.save(); }
  mask(who) { if (!this.thunder.take()) return; this.own.mask = true; this.own.runes.fill(true); if (!who) this.friends?.send({ t: 'find', k: 'mask' }); this.powers.pack.own(); this.powers.changed(); sfx.rune(4); this.powers.flash(this.finds.altar.clone(), 1); this.say(`${who || 'You'} found the mask of Thor! ${this.friends ? 'Everybody can wear it. ' : ''}Press 4 to wear it`, 6); this.save(); }
  ringBell(who) { if (this.finds.ring > 0) return; if (!who) this.friends?.send({ t: 'find', k: 'ring' }); this.finds.ring = 6; const near = Math.max(0.15, 1 - Math.hypot(PEAK.x - this.me.x, PEAK.z - this.me.z) / 300); sfx.bell(0.9 * near, 1); if (!who) { this.shake(0.35); this.powers.burst = 1; } else this.say(`${who} rang the second bell!`, 5); if (who) return; this.say(this.taken.size === BELLS.length ? 'The whole valley hears it. You found every bell!' : `The whole valley hears it. ${this.taken.size} of ${BELLS.length} lost bells found`, 6); this.save(); }
  bell(b, who) {
    if (!b || this.taken.has(b.i)) return; this.taken.add(b.i); this.own.bells.add(b.i); if (!who) this.friends?.send({ t: 'find', k: 'bell', i: b.i }); const n = this.taken.size; sfx.lostbell(n); this.sparks.burst(b.x, b.y, b.z, 30, 2.6, [1.5, 1, 0.35], 0.8);
    if (n % 10 === 0) { this.thunder.bonus += 10; this.say(`${n} lost bells! Thor lasts 10 seconds longer`, 3.5); } else this.say(`${who ? `${who} found lost bell` : 'Lost bell'} ${n} of ${BELLS.length}`, 1.6); this.save();
  }
  collect(dt) {
    const { me, finds } = this; if (me.dead) return; const c = { x: me.x, y: me.y + 0.8, z: me.z };
    for (const b of finds.bells) if (!this.taken.has(b.i) && away(b, c) < 1.7) this.bell(b);
    this.boing = Math.max(0, this.boing - dt); if (!this.boing && ['ground', 'air'].includes(me.mode)) for (const m of finds.mush) { const k = m.s * 1.15, top = m.y + k * 0.96; if (Math.hypot(m.x - me.x, m.z - me.z) < k * 1.08 && me.y < top + 0.3 && me.y > (me.mode === 'air' ? m.y : m.y - 0.5) && me.vy < 2) { bounce(me, 13 + m.s * 3); me.y = Math.max(me.y, top); m.squash = 1; this.boing = 0.4; this.powers.burst = Math.max(this.powers.burst, 0.3); break; } }
    for (const [i, s] of SIGHTS.entries()) if (!this.seen.has(i) && Math.hypot(s.x - me.x, s.z - me.z) < 17) { this.seen.add(i); this.banner(s.name, `Discovered ${this.seen.size} of ${SIGHTS.length} old places`); sfx.camp(); this.save(); }
    const z = zoneOf(me.y); if (z !== this.zone && (this.zone < 0 || Math.abs(me.y - ZONES2[Math.max(z, this.zone)].from) > 4)) { this.zone = z; this.banner(ZONES2[z].name, ZONES2[z].hint); }
  }
  banner(a, b) { const o = $('wall-zone'); o.firstElementChild.textContent = a; o.lastElementChild.textContent = b; o.classList.add('on'); clearTimeout(this.shown); this.shown = setTimeout(() => o.classList.remove('on'), 5200); }
  // The next place worth going: a sleeping rune stone, the altar, or the next campfire.
  goal() {
    const { me, thunder } = this; if (!thunder.owned && me.y < 110) { const r = RUNES.filter((_, i) => !thunder.runes[i]).sort((a, b) => away(a, me) - away(b, me))[0]; return r ? { ...r, blue: true, text: `Rune stone ${thunder.runes.filter(Boolean).length + 1} of 3` } : { x: ALTAR.x, y: this.finds.y0, z: ALTAR.z, blue: true, text: 'The altar' }; }
    const c = CAMPS[me.camp + 1]; return c ? { x: c.x, y: c.y, z: c.z, text: c.name } : { x: PEAK.x, y: F.heightAt(PEAK.x, PEAK.z), z: PEAK.z, text: 'The second bell' };
  }
  events() {
    const { me } = this;
    for (const e of me.events.splice(0)) {
      sfx[e]?.(); if (SAY[e]) this.say(SAY[e]); if (e === 'camp') { this.reached.add(me.camp); this.own.camps.add(me.camp); this.own.camp = this.friends ? Math.max(this.own.camp, me.camp) : me.camp; this.friends?.send({ t: 'find', k: 'camp', i: me.camp }); this.say(`${CAMPS[me.camp].name} · Checkpoint`, 3); this.save(); } if (e === 'respawn') { this.eye.set(me.x, me.y + 1.4, me.z); this.travelled = true; }
      if (e === 'dive') { this.kick = 0.12; this.friends?.soon(); } if (e === 'diveImpact') { this.friends?.soon(); this.powers.impact(me.impactDrop ?? 6); if (!this.friends) me.impactDrop = null; }
      if (e === 'land' || e === 'hurt') { const on = this.surface(me.x, me.y, me.z); footstep(on, 1.6); this.dust.burst(me.x, me.y, me.z, e === 'hurt' ? 22 : 11, 1.7, DUST[on]); this.kick = -0.22; this.shake(e === 'hurt' ? 1 : 0.2); this.powers.burst = Math.max(this.powers.burst, e === 'hurt' ? 0.8 : 0.35); }
      if (e === 'grab' || e === 'slip' || e === 'leap') this.dust.burst(me.x + me.l.x * 1.3, me.y + me.l.y * 1.3, me.z + me.l.z * 1.3, 5, 0.5, [0.27, 0.215, 0.165], 0.3);
    }
  }

  // ---------- every frame ----------
  tick(dt) {
    const { me, avatar, camera, powers } = this; this.t += dt; const t = this.t, high = Math.min(1, me.y / 400); uTime.value = t; this.wind = Math.sin(t * 0.31) * Math.sin(t * 0.17) * (1 + high); uWind.value = this.wind * 0.3;
    const aspect = innerWidth / innerHeight; if (Math.abs(camera.aspect - aspect) > 1e-3) { camera.aspect = aspect; camera.updateProjectionMatrix(); }
    if (this.grabAt && performance.now() - this.grabAt >= 180) { this.grab = true; this.grabAt = 0; }
    if (!this.paused || this.friends) { powers.before(dt); // with friends the world never stops
      this.acc = Math.min(0.1, (this.acc ?? 0) + dt); while (this.acc >= 1 / 60) { const i = this.input(); if (this.paused) i.climb = me.mode === 'climb'; stepRock(me, i, 1 / 60, LAND2); this.acc -= 1 / 60; } this.collect(dt); } this.events();
    const r = avatar.root, anim = this.anim(), to = new THREE.Vector3(me.x, me.y, me.z); if (this.travelled || r.position.distanceTo(to) > 6) { r.position.copy(to); this.travelled = false; } else { const k = 1 - Math.exp(-30 * dt); r.position.lerp(to, k); } r.rotation.y = me.yaw;
    const fire = Math.min(...CAMPS.map((c) => away(c, me))); powers.update(dt, t, fire, this.sky.now.storm); avatar.update(t, dt, anim, me.stamina < 25);
    if (avatar.footfall) { avatar.footfall = false; if (anim === 'climb') footstep('rock', 0.35); else if (['walk', 'run'].includes(anim)) footstep(this.surface(me.x, me.y, me.z), anim === 'run' ? 0.9 : 0.55); }

    // Camera: follow the chest, and stop before going into the rock.
    const wall = me.mode === 'climb', big = avatar.guardian?.amount ?? 0, off = wall ? 0.75 : 0, tx = wall ? me.x + me.l.x * CHEST + me.n.x * off : me.x, ty = (wall ? me.y + me.l.y * CHEST + me.n.y * off + 0.3 : me.y + 1.4) + big * 0.82, tz = wall ? me.z + me.l.z * CHEST + me.n.z * off : me.z;
    const e = this.eye, quick = me.mode === 'air' ? 26 : 14; e.set(damp(e.x, tx, quick, dt), damp(e.y, ty, quick, dt), damp(e.z, tz, quick, dt)); if (Math.hypot(e.x - tx, e.y - ty, e.z - tz) > 4) e.set(tx, ty, tz);
    const cp = Math.cos(this.pitch), dx = -Math.sin(this.yaw) * cp, dy = Math.sin(this.pitch), dz = -Math.cos(this.yaw) * cp, want = this.far + big * 2.4 + (me.fly > 0 ? 1.5 : 0), room = Math.max(0.05, Math.min(0.24, dist(e.x, e.y, e.z) * 0.8)), hit = cast(e.x, e.y, e.z, dx, dy, dz, want, room), far = hit < 0 ? want : Math.max(0.3, hit);
    this.d = far < this.d ? damp(this.d, far, 30, dt) : damp(this.d, far, 4, dt); if (this.d > far + 0.35) this.d = far + 0.35; this.side = damp(this.side, (powers.pack.masked || powers.pack.thor) && !wall ? 0.8 : 0, 8, dt); let sx = -Math.cos(this.yaw) * this.side, sz = Math.sin(this.yaw) * this.side; const px = e.x + dx * this.d, py = e.y + dy * this.d, pz = e.z + dz * this.d; if (this.side > 0.02 && dist(px + sx, py, pz + sz) < 0.2) { sx *= 0.1; sz *= 0.1; }
    camera.position.set(px + sx, py + this.kick, pz + sz); camera.lookAt(e.x + sx, e.y, e.z + sz); this.kick = damp(this.kick, 0, 9, dt); this.shook = Math.max(0, this.shook - dt * 1.8); const q = this.shook ** 2 * 0.16; camera.position.x += Math.sin(t * 61) * q; camera.position.y += Math.sin(t * 73) * q; camera.rotation.z += Math.sin(t * 47) * q * 0.35; r.visible = this.d > 0.85;
    const speed = Math.hypot(me.vx, me.vy, me.vz), fov = 62 + (anim === 'run' ? 4 : 0) + (me.mode === 'air' ? Math.min(16, Math.max(0, speed - 6) * 0.9) : 0); if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = damp(camera.fov, fov, 5, dt); camera.updateProjectionMatrix(); }

    // Deep inside the rock the sky does not reach you.
    if (this.n % 8 === 0) { this.roof = 0; for (const [a, b, c] of [[0, 1, 0], [0.5, 0.8, 0.3], [-0.5, 0.8, 0.3], [0, 0.8, -0.6], [0.93, 0.37, 0], [-0.93, 0.37, 0], [0, 0.37, 0.93], [0, 0.37, -0.93]]) if (cast(e.x, e.y, e.z, a, b, c, 16) >= 0) this.roof++; } this.dark = damp(this.dark, this.roof >= 7 ? 1 : 0, 2, dt);
    this.torch.intensity = (this.light || this.dark > 0.5) && !me.dead ? 40 : 0; const fx = Math.sin(this.yaw) * cp, fz = Math.cos(this.yaw) * cp; this.torch.position.set(tx + (wall ? me.n.x * 0.4 + me.l.x * 0.9 : fx * 0.3), ty + (wall ? me.l.y * 0.9 : 0), tz + (wall ? me.n.z * 0.4 + me.l.z * 0.9 : fz * 0.3)); this.torch.target.position.set(tx + fx * 8, ty - Math.sin(this.pitch) * 8, tz + fz * 8);
    const storm = this.sky.update(t, dt, me, camera.position, this.wind, this.dark, powers.bolts, (d) => sfx.thunder(Math.max(0.15, 0.7 - d / 260), d / 340));
    this.mist.forEach((o) => { const a = o.userData.a + t * 0.004, x = me.x + Math.cos(a) * o.userData.r, z = me.z + Math.sin(a) * o.userData.r; o.position.set(x, damp(o.position.y || me.y, Math.max(F.heightAt(x, z), me.y - 25) + 2.5, 1.5, dt), z); o.material.color.copy(this.sky.now.f).multiplyScalar(1.5); o.material.opacity = (0.1 + storm * 0.08) * THREE.MathUtils.smoothstep(o.position.distanceTo(camera.position), 8, 28) * (1 - this.dark); });
    powers.after(dt, t, this.wind); this.friends?.update(dt, t, this.wind); this.rock.update(me); this.woods.update(camera.position); const goal = this.goal(); this.finds.update(t, dt, me, camera.position, this.thunder, goal); this.dust.update(dt); this.sparks.update(dt); this.n++; this.renderer.shadowMap.needsUpdate = this.n % (this.low() ? 3 : 2) === 1;

    listen(camera.position.x, camera.position.y, camera.position.z, this.yaw); ambience(dt, t, Math.max(0, me.y * 0.3), Math.max(0, 1 - fire / 11), this.dark, storm * 0.12 + (me.mode === 'air' ? Math.min(0.5, Math.max(0, speed - 9) * 0.035) : 0), this.zone < 2 ? Math.max(0, this.zone) : 2); music(dt, this.paused ? 0 : powers.danger ?? 0, 'climb');
    if (this.mic) { const { label, on } = this.mic.talk(this.keys), o = $('wall-talk'); if (o.textContent !== label) { o.textContent = label; o.hidden = !label; } o.classList.toggle('on', on); }
    const near = this.paused ? null : this.near(), text = near ? near.text : ''; if (this.asked !== text) { this.asked = text; $('wall-prompt').hidden = !text; $('wall-prompt').lastElementChild.textContent = text; }
    if (this.n % 6 === 0) { $('wall-height').textContent = `${Math.max(0, Math.round(me.y - CAMPS[0].y))} m`; $('wall-bells').textContent = `${this.taken.size} / ${BELLS.length} lost bells`; const d = Math.hypot(goal.x - me.x, goal.z - me.z), a = Math.atan2(goal.x - me.x, goal.z - me.z) - this.yaw; $('wall-goal').lastElementChild.textContent = `${goal.text}, ${Math.round(d)} m`; $('wall-goal').firstElementChild.style.transform = `rotate(${-a}rad)`; }
    $('wall-health').firstChild.style.transform = `scaleX(${me.health / 100})`; $('wall-stamina').firstChild.style.transform = `scaleX(${me.stamina / 100})`; $('wall-stamina').classList.toggle('low', me.stamina < 25 || me.tired);
  }
  close() {
    this.save(); this.off.forEach((f) => f()); useGround(null); if (document.pointerLockElement) document.exitPointerLock(); clearTimeout(this.quiet); clearTimeout(this.shown); for (const id of ['wall-toast', 'wall-zone']) $(id).classList.remove('on'); $('wall-hud').hidden = $('wall-pause').hidden = true; Object.assign(this.view, this.old);
    this.friends?.dispose(); this.powers.dispose(); this.rock.dispose(); this.avatar.dispose?.(); this.scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.isLight) o.dispose?.(); if (o.isMesh && o.parent?.userData.land) o.geometry.dispose(); }); this.leave();
  }
}
