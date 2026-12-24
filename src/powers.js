// Sword, web, Hulk and Thor in Level 2: keys, charging, hits, and the ghosts they are used on. Alone, everything runs here. With friends, the room server moves the ghosts and decides who was hit.
import * as THREE from 'three';
import { Backpack, SWORD, canCarry } from '../shared/backpack.js';
import { CHARGE_MS, TAP_MS, POWER_COST, smash, startPunch, startSwing, strike } from '../shared/combat.js';
import { createHaunt, packHaunt, stepHaunt } from '../shared/ghosts.js';
import { shock, spend, startFly, thrown } from '../shared/rock-physics.js';
import { BOLT, COST, HAMMER, THOR, inBolt } from '../shared/thor.js';
import { releaseWeb } from '../shared/web.js';
import { Equipment } from './equipment.js';
import { Haunting } from './ghosts.js';
import { Quakes } from './hulk.js';
import { Waves } from './waves.js';
import { WebAim } from './webcrawler.js';
import { Bolts, ThorSuit } from './thor.js';
import { sfx } from './sound.js';

const $ = (id) => document.getElementById(id), V = THREE.Vector3;
const LOUD = { walk: 0.08, run: 0.35, climb: 0.1, jump: 0.15, fall: 0.2, tumble: 0.45 };
class Pack extends Backpack { // slot 4 fills when you find the mask of Thor
  constructor(thunder) { super(); this.thunder = thunder; }
  get thor() { return this.thunder.on; }
  own() { this.slots[3] = THOR; }
}

export class Powers {
  // L: the level (scene, camera, me, avatar, land, thunder, dust, woods, say, shake)
  constructor(L) {
    this.L = L; const { scene, avatar } = L; this.pack = new Pack(L.thunder); if (L.thunder.owned) this.pack.own(); avatar.equipment = new Equipment(avatar.frame); avatar.prepareHulk();
    this.waves = new Waves(scene); this.quakes = new Quakes(scene); this.haunting = new Haunting(scene); this.bolts = new Bolts(scene); this.suit = new ThorSuit(avatar); scene.add(this.suit.cape); this.suit.onPiece = (key, p) => { sfx.clank(key === 'hammer' ? 1.5 : 1); L.sparks.burst(p.x, p.y, p.z, 22, 2.4, [0.6, 1.3, 2], 0.6); };
    this.aim = new WebAim([...L.woods.solid], L.land); this.solo(); if (L.friends) this.haunt = { pip: { mode: 'sleep', x: 0, y: -99, z: 0 }, minis: [], swings: new Map() }; this.pressed = null; this.ready = 0; this.noise = this.burst = 0; this.h = 0; this.shot = null; this.scare = 0; this.tuneIn = 2; this.giggle = 0; this.throwing = 0; this.trail = 0; this.next = 0;
    this.flying = this.suit.hammer.clone(); this.flying.visible = false; scene.add(this.flying); this.showSlots();
  }
  solo() { this.haunt = createHaunt(Math.floor(Math.random() * 1e9)); this.haunting.data = packHaunt(this.haunt); }
  // The ghosts as the server last saw them.
  mirror(g) { this.haunting.data = g; const all = g.map(([x, y, z, yaw, mode, target]) => ({ x, y, z, yaw, mode, target })); this.haunt.pip = all[0]; this.haunt.minis = all.slice(1); }
  get id() { return this.L.friends?.id ?? 1; }
  get anim() { return this.L.anim(); }
  get free() { const { L } = this; return !L.paused && !L.me.dead && canCarry(this.anim); }
  get thunder() { return this.L.thunder; }
  get canSmash() { return this.pack.giant && this.free && this.L.me.mode === 'ground' && !this.L.grab && (this.L.avatar.guardian?.amount ?? 0) >= 0.6; }
  get canSlash() { return this.free && this.pack.equipped === SWORD; }
  showSlots() {
    const { pack } = this, on = [pack.equipped === SWORD, pack.masked, pack.giant, pack.thor]; [...$('wall-slots').children].forEach((o, i) => { o.classList.toggle('on', on[i]); o.classList.toggle('none', !pack.slots[i]); });
    $('wall-tip').innerHTML = pack.thor ? '<b>R</b> Throw hammer <b>Hold R</b> Lightning, or dive in the air <b>C</b> Fly' : pack.giant ? '<b>R</b> Punch <b>Hold R</b> Smash, or dive in the air' : [pack.equipped && '<b>R</b> Slash <b>Hold R</b> Energy wave', pack.masked && '<b>Hold C</b> Swing on a web'].filter(Boolean).join(' ');
  }

  // ---------- choosing a power ----------
  use(i) {
    const { L, pack, thunder } = this, { me, avatar } = L; if (L.paused || me.dead) return; if (i === 3 && !thunder.owned) return L.say('Slot 4 is empty. Wake the three rune stones first'); if (!this.free) return L.say('Free your hands first');
    if (i === 3) {
      if (thunder.on) { thunder.remove(); this.cancel(); return this.changed(); } if (thunder.energy < 8) return L.say('The mask is empty. Rest at a campfire');
      if (pack.giant) return L.say('Press 3 to become small again first'); if (me.mode !== 'ground') return L.say('Land first to call the storm'); this.cancel(); pack.stow(); pack.masked = false; me.web = null; thunder.wear(); return this.changed();
    }
    if (thunder.on) return L.say('Press 4 to take off the mask of Thor first');
    if (i === 2) {
      if (!pack.giant) {
        if (!avatar.hulkAsset) { L.say('Loading Hulk…'); if (avatar.hulkFailed) { avatar.hulkReady = null; avatar.hulkFailed = false; } avatar.prepareHulk().then(() => { if (!this.gone && avatar.hulkAsset && !pack.giant && this.free) this.use(2); }); return; }
        if (me.mode !== 'ground') return L.say('Land first to transform'); if (L.land.cast(me.x, me.y + 1, me.z, 0, 1, 0, 3) >= 0) return L.say('Find more headroom');
      }
      this.cancel(); pack.toggle(2); me.web = this.shot = null; sfx.grow(pack.giant); return this.changed();
    }
    if (pack.giant) return L.say('Press 3 to return to normal first'); const gear = avatar.equipment;
    if (i === 1) { if (!gear.web.mask) return L.say(gear.web.failed ? 'Could not load the mask' : 'Loading the mask…'); pack.toggle(1); if (!pack.masked) me.web = null; }
    if (i === 0) { if (me.web) return L.say('Release the web first'); if (!gear.sword) return L.say(gear.failed ? 'Could not load the sword' : 'Loading the sword…'); this.cancel(); pack.toggle(0); if (!pack.equipped) this.haunt.swings.delete(1); }
    sfx.page(); this.changed();
  }
  changed() { this.showSlots(); }
  stow() { if (this.pack.equipped) { this.cancel(); this.pack.stow(); this.haunt.swings.delete(1); this.changed(); } }

  // ---------- keys ----------
  cancel(fired = false) { if (this.pressed !== null && !fired) this.L.friends?.send({ t: 'charge', active: false }); this.pressed = null; const { avatar } = this.L; avatar.smashCharge = avatar.equipment.charge = avatar.thorCharge = 0; $('wall-power').hidden = true; }
  tap() { if (this.pack.thor) this.throwHammer(); else if (this.pack.giant) this.punch(); else this.slash(); }
  press() {
    const { L, pack } = this, { me } = L; if (this.pressed !== null || L.paused || me.dead) return;
    if (pack.thor) { if (this.thunder.waking > 0 || !this.free) return; } else if (pack.giant) { if (me.mode === 'air') { if (me.stamina < POWER_COST || me.tired) L.say('A dive needs more stamina'); return; } if (!this.canSmash || performance.now() < this.ready) return; } else if (!this.canSlash || L.avatar.equipment.amount < 1) return;
    this.pressed = performance.now(); L.friends?.send({ t: 'charge', active: true });
  }
  charge(released = false) {
    if (this.pressed === null) return; const { L, pack } = this, { me, avatar } = L, now = performance.now(), ms = now - this.pressed, held = L.keys.has('KeyR'), tap = ms < TAP_MS;
    if (!held && !released) return this.cancel(); if (pack.thor ? !this.free : pack.giant ? !this.canSmash : !this.canSlash) return this.cancel();
    if (tap) { if (released) { this.cancel(); this.tap(); } return; }
    if (pack.thor) { // on the ground: lightning. In the air the dive takes over.
      if (me.mode !== 'ground') return this.cancel(); const f = Math.min(1, (ms - TAP_MS) / (BOLT.charge * 1000)); avatar.thorCharge = f; if (!this.humming) { this.humming = true; sfx.charge(); } if (f >= 1) { this.cancel(true); this.humming = false; return this.lightning(); } if (released) { this.humming = false; return this.cancel(); } return this.meter('Lightning', f);
    }
    if (me.stamina < POWER_COST || me.tired) { this.cancel(); return L.say('You need more stamina'); }
    const f = Math.min(1, (ms - TAP_MS) / (CHARGE_MS - TAP_MS));
    if (f >= 1) { this.cancel(true); if (pack.giant) { spend(me, POWER_COST); this.ready = now + 450; avatar.aerialImpact = false; avatar.impact = 1; this.burst = 1; if (L.friends) L.friends.send({ t: 'smash' }); else this.tell(smash(this.haunt, { ...me, id: 1 })); } else this.slash(true); return; }
    if (released) return this.cancel(); if (pack.giant) { avatar.smashCharge = f; this.meter('Ground smash', f); } else { avatar.equipment.queued = false; avatar.equipment.charge = ms / CHARGE_MS; this.meter('Energy wave', f); }
  }
  meter(name, f) { const m = $('wall-power'); m.hidden = false; m.firstElementChild.textContent = name; m.querySelector('i').style.transform = `scaleX(${f})`; }
  punch() { const { avatar } = this.L; if (!this.canSmash || performance.now() < this.ready || this.pressed !== null) return; if (avatar.punch) { avatar.punchQueued = true; return; } const hand = avatar.nextHand ?? 1; avatar.nextHand = -hand; avatar.punch = { hand, time: 0 }; sfx.punch(); if (this.L.friends) this.L.friends.send({ t: 'punch', hand }); else startPunch(this.haunt, 1, hand, this.h); }
  slash(power = false) { const { me, avatar } = this.L; if (!this.canSlash || this.pressed !== null || !avatar.equipment.attack(power ? 2 : null)) return; if (power) spend(me, POWER_COST); const { stage } = avatar.equipment; sfx.slash(null, stage); if (this.L.friends) this.L.friends.send({ t: 'attack', stage }); else startSwing(this.haunt, 1, this.h, stage); }
  web(down) {
    const { L, pack } = this, { me } = L; if (!down) { this.shot = null; if (me.web) releaseWeb(me, L.yaw); return; }
    if (pack.thor) return this.fly(); if (!pack.masked || me.dead || me.web) return; if (me.stamina < 9 || me.tired) return L.say('Rest to recover stamina'); if (me.tumble > 0 || !['ground', 'air'].includes(me.mode)) return L.say('Let go of the wall first'); if (L.grab) return;
    this.stow(); this.shot = this.aim.shoot(L.camera, me, [...this.haunting.all.map((g) => g.root), ...(L.friends?.roots ?? [])]); const pal = this.aim.tracked && L.friends?.byRoot(this.aim.tracked.root); if (this.shot && this.aim.tracked) this.shot.target = pal ? { player: pal.id } : { ghost: this.haunting.all.findIndex((g) => g.root === this.aim.tracked.root) }; if (!this.shot) { sfx.webcast(); L.avatar.equipment.web.miss(this.aim.missEnd); }
  }

  // ---------- Thor ----------
  hand(avatar = this.L.avatar) { const { motion, bones } = avatar; return motion ? motion.arms[0][2].localToWorld(new V(0, 0.09, 0)) : bones[4].localToWorld(new V(0, -0.305, 0)); }
  // What the middle of the screen points at: a ghost, rock, or a point in the air.
  target(range) {
    const { camera, land, me } = this.L, o = camera.position, d = camera.getWorldDirection(new V()), skip = Math.max(0, o.distanceTo(new V(me.x, me.y + 1.4, me.z)) - 0.3), s = o.clone().addScaledVector(d, skip); let t = land.cast(s.x, s.y, s.z, d.x, d.y, d.z, range); const wall = t >= 0; if (!wall) t = range; let found = null;
    this.ghosts.forEach((g, i) => { if (['sleep', 'banished'].includes(g.mode)) return; const p = new V(g.x, g.y + (i ? 0.1 : 0.65), g.z).sub(s), a = p.dot(d); if (a > 0 && a < t + 1 && p.addScaledVector(d, -a).length() < 1 + a * 0.045) { t = a; found = i; } }); return { p: s.addScaledVector(d, t), wall, ghost: found };
  }
  get ghosts() { return [this.haunt.pip, ...this.haunt.minis]; }
  throwHammer() { const { L, thunder } = this; if (!thunder.on || thunder.waking > 0 || thunder.hammer || L.me.dead) return; const from = this.hand(), to = this.target(HAMMER.range).p; const dir = to.sub(from).normalize(); if (thunder.throwHammer(from, dir)) { L.friends?.send({ t: 'hammer', from, dir }); this.throwing = 0.35; L.me.yaw = L.me.mode === 'ground' ? L.yaw : L.me.yaw; this.burst = Math.max(this.burst, 0.4); } }
  lightning() {
    const { L } = this, { me } = L; if (!this.thunder.spend(COST.bolt)) return L.say('Not enough thunder left'); const { p } = this.target(BOLT.range), y = L.land.floorAt(p.x, p.y + 0.6, p.z, 0.2, 30); if (y !== null) p.y = y; me.yaw = L.yaw; this.bolt(p, 1); this.throwing = 0.3;
  }
  // Lightning at a point: light, sparks and thunder.
  flash(p, power = 1) {
    const { L } = this, { me, camera } = L, d = Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z); this.bolts.strike(new V(p.x + 9, p.y + 95, p.z + 6), p.clone(), camera.position, { width: 0.5 + power * 0.25, light: 1.2 }); sfx.thunder(Math.max(0.25, 1 - d / 90), Math.min(1.4, d / 340)); L.sparks.burst(p.x, p.y + 0.2, p.z, 80, 7, [0.7, 1.4, 2.2], 1); L.dust.burst(p.x, p.y, p.z, 16, 2, [0.3, 0.29, 0.31], 0.8); L.shake(Math.max(0, 1 - d / 40) * 0.8 * power);
  }
  // Your own lightning also makes noise, and everything close to it is hit.
  bolt(p, power = 1, hurt = true) {
    this.flash(p, power); this.burst = 1; if (!hurt) return; const { friends } = this.L;
    if (friends) friends.send({ t: 'bolt', x: p.x, y: p.y, z: p.z, power }); else { const events = []; this.ghosts.forEach((g, i) => { if (inBolt(g, p, BOLT.radius * power)) strike(g, i, 1, true, p, events, BOLT.damage); }); this.tell(events); }
  }
  fly() { const { L, thunder } = this, { me } = L; if (thunder.waking > 0) return; if (thunder.hammer) return L.say('Wait for the hammer'); if (thunder.energy < COST.fly) return L.say('Not enough thunder left'); if (startFly(me)) { thunder.spend(COST.fly); this.cancel(); } }

  // ---------- things that happened ----------
  impact(drop) { // a dive has landed
    const { L, pack } = this, { me, avatar } = L; this.ready = performance.now() + 450; this.burst = 1; if (pack.giant) { avatar.aerialImpact = true; avatar.impact = 1; } if (!L.friends) this.tell(smash(this.haunt, { ...me, id: 1 }, [], drop)); if (pack.thor) { this.bolt(new V(me.x, me.y, me.z), 1.3, !L.friends); for (let i = 0; i < 4; i++) { const a = i * 1.57 + Math.random(), x = me.x + Math.cos(a) * 6, z = me.z + Math.sin(a) * 6; this.bolts.strike(new V(me.x, me.y + 0.6, me.z), new V(x, L.land.floorAt(x, me.y + 2, z, 1, 6) ?? me.y, z), L.camera.position, { width: 0.16, secs: 0.3, light: 0, rough: 0.16 }); } }
  }
  tell(list) {
    const { L } = this, { me } = L, g = this.haunt.pip, at = { x: g.x, y: g.y, z: g.z };
    for (const e of list) {
      const mine = e.id === undefined || e.id === this.id;
      if (e.e === 'wake') { sfx.wake(); L.say('Something small is singing in the valley…', 4); } if (e.e === 'heard') { sfx.heard(at); if (mine) L.say('Pip heard you'); } if (e.e === 'hunt') { sfx.hunt(mine ? null : at); L.say(mine ? 'Pip is after you! Fight, freeze, or run to a fire' : `Pip is after ${L.friends?.name(e.id)}!`, 3); } if (e.e === 'lost' && mine) L.say('He lost you…'); if (e.e === 'cling' && mine) { sfx.giggle(); L.say('A little ghost is on your back! Jump!', 3); } if (e.e === 'eek' && mine) sfx.eek();
      if (e.e === 'grab' && !mine) L.say(`Pip caught ${L.friends?.name(e.id)}`, 3); if (e.e === 'shock' && mine) { shock(me, e.x, e.z, e.power); L.say('Caught in the shockwave!', 1.5); }
      if (e.e === 'grab' && mine) { if (this.thunder.on && !this.thunder.waking) { this.bolt(new V(g.x, g.y, g.z), 0.8); L.say('The armour bites back!'); } else { thrown(me, e.dx, e.dz); this.scare = 0.85; sfx.scare(); L.shake(0.8); } }
      if (e.e === 'smash') { const pal = !mine && L.friends?.seen(e.id)?.view; if (pal) { pal.aerialImpact = e.power > 0; pal.impact = 1; } const n = Math.max(0, 1 - Math.hypot(e.x - me.x, e.y - me.y, e.z - me.z) / 24); this.quakes.emit(e); sfx.smash(n * (1 + e.power * 0.45)); L.shake(n * (1.1 + e.power * 0.4)); L.dust.burst(e.x, e.y, e.z, 40, 2.2, [0.3, 0.27, 0.23], 1); }
      if (e.e === 'wave') this.waves.emit(e);
      if (e.e === 'strike') { const y = e.y + (e.index ? 0.1 : 0.7); if (e.finisher) L.sparks.burst(e.x, y, e.z, 50, 5, this.pack.thor ? [0.5, 1.1, 1.9] : [1, 0.65, 0.16], 0.64); L.sparks.burst(e.x, y, e.z, e.hp ? 18 : 40, 2.6, [0.44, 0.95, 1], 0.7); sfx.impact(e); if (mine) L.shake(e.finisher ? 0.5 : 0.25); if (!e.hp && !e.index) L.say('Pip is gone… for a moment', 2.5); }
    }
  }

  // ---------- every frame ----------
  before(dt) { // before the physics
    const { L, pack } = this, { me } = L; if (pack.giant && (me.dead || L.land.cast(me.x, me.y + 1, me.z, 0, 1, 0, 2.1) >= 0)) { this.cancel(); pack.giant = false; this.changed(); } if (me.dead && pack.thor) { this.thunder.remove(); this.cancel(); this.changed(); }
    if (me.web) { const { target } = me.web, pal = target?.player ? L.friends?.seen(target.player) : null; if (!this.aim.follow(me, dt) || (target?.player && pal?.s[4] !== undefined && pal.s[4] === 'dead') || (target?.player && !pal) || (target && this.aim.tracked.root.position.distanceTo(new V(me.x, me.y + (pal ? 0 : 1), me.z)) < 1.65)) me.web = null; } me.giant = pack.giant; me.thor = pack.thor && !this.thunder.waking;
  }
  input(i) { const { L, pack } = this, held = pack.masked && L.keys.has('KeyC'); i.webHeld = held; i.anchor = held ? this.shot : null; this.shot = null; i.dive = L.keys.has('KeyR') && performance.now() >= this.ready; i.look = L.camera.getWorldDirection(new V()); if (this.thunder.waking > 0) i.mx = i.mz = i.fwd = i.side = 0, i.jump = i.climb = false; return i; }
  // before the climber is drawn
  update(dt, t, near, storm) {
    const { L, pack, haunt, thunder } = this, { me, avatar } = L, anim = this.anim; if (!canCarry(anim)) this.stow(); this.charge(); if (this.pressed === null) this.humming = false; if (!this.canSmash) { avatar.punch = null; avatar.punchQueued = false; } else if (avatar.punchQueued && !avatar.punch) { avatar.punchQueued = false; this.punch(); }
    Object.assign(avatar, { diving: me.diving, giant: pack.giant, equipped: pack.equipped, masked: pack.masked, anchor: pack.masked ? me.web?.point : null }); if (L.paused && !L.friends) return; const was = thunder.on; thunder.update(dt, near < 7, storm); this.wakeUp(dt); for (const e of thunder.events.splice(0)) { sfx[{ off: 'unwear', empty: 'unwear', awake: 'awake' }[e] ?? e]?.(); if (e === 'empty') L.say('The thunder is used up. Rest at a campfire', 3); if (e === 'awake') L.say('You are Thor!', 2); if (e === 'clang' && thunder.hammer) { const h = thunder.hammer; L.sparks.burst(h.x, h.y, h.z, 34, 4.5, [1.6, 1.1, 0.5], 0.7); L.shake(0.2); } } if (was !== thunder.on) this.changed();
    this.burst = Math.max(0, this.burst - dt * (this.burst > 0.9 ? 0.09 : 1.3)); this.noise = me.dead ? 0 : Math.max(LOUD[anim] ?? 0, this.burst, L.mic?.level(dt) ?? 0); if (haunt.minis.some((m) => m.mode === 'cling' && m.target === this.id)) { this.noise = Math.max(this.noise, 0.3); me.stamina = Math.max(0, me.stamina - 11 * dt); me.rest = 0.7; if ((this.giggle -= dt) <= 0) { this.giggle = 1.3; sfx.giggle(); } }
    this.h += dt; if (!L.friends && this.h > 0.066) { const look = anim === 'climb' || anim === 'hang' ? me.yaw : L.yaw, e = stepHaunt(haunt, [{ id: 1, giant: pack.giant && ['idle', 'walk', 'run'].includes(anim), ghost: me.web?.target?.ghost, armed: pack.equipped === SWORD && canCarry(anim), x: me.x, y: me.y, z: me.z, yaw: me.yaw, look, light: L.light, noise: this.noise, dead: me.dead > 0, jumping: anim === 'jump' }], Math.min(0.2, this.h)); this.h = 0; this.haunting.data = packHaunt(haunt); this.tell(e); }
    const p = haunt.pip, close = Math.max(0, 1 - Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z) / 38); if (!['sleep', 'banished', 'stunned'].includes(p.mode) && (this.tuneIn -= dt) <= 0) { this.tuneIn = p.mode === 'hunt' ? 0.28 : 0.9 + Math.random() * 1.4; sfx.tune({ x: p.x, y: p.y, z: p.z }, p.mode === 'hunt'); } this.danger = { sleep: 0, banished: 0, hunt: p.target === this.id ? 1 : 0.55, listen: 0.5 * close + 0.1 }[p.mode] ?? 0.35 * close;
    const h = thunder.hammer; if (h) { const hit = thunder.stepHammer(dt, this.hand(), L.land.cast, L.friends ? [] : this.ghosts), events = []; for (const i of hit) strike(this.ghosts[i], i, 1, true, { x: h.x - h.dx * 2, y: h.y - 1, z: h.z - h.dz * 2 }, events, HAMMER.damage); this.tell(events); if ((this.trail -= dt) <= 0) { this.trail = 0.03; L.sparks.burst(h.x, h.y, h.z, 5, 0.8, [0.5, 1.1, 1.9], 0.4); } if ((this.next -= dt) <= 0) { this.next = 0.15; sfx.whirl(h); } }
    this.flying.visible = !!thunder.hammer; if (thunder.hammer) { const q = thunder.hammer; this.flying.position.set(q.x, q.y, q.z); this.flying.rotation.set(t * 24, Math.atan2(q.dx, q.dz), 0, 'YXZ'); }
  }
  // The sky answers when the mask goes on.
  wakeUp(dt) { const { thunder, L } = this, f = thunder.waking > 0 ? 1 - thunder.waking / 2.6 : -1; L.sky.dark += ((f >= 0 ? 1 : thunder.on ? 0.25 : 0) - L.sky.dark) * (1 - Math.exp(-(f >= 0 ? 3.5 : 0.8) * dt)); if (f < 0) { this.beats = 0; return; } const { me } = L; for (const [i, k] of [0.1, 0.38, 0.62, 0.92].entries()) if (f >= k && (this.beats ?? 0) <= i) { this.beats = i + 1; const a = i * 2.1, r = i === 3 ? 0 : 5 + i, x = me.x + Math.cos(a) * r, z = me.z + Math.sin(a) * r; this.bolt(new V(x, i === 3 ? me.y + 2.3 : L.land.floorAt(x, me.y + 3, z, 0.2, 9) ?? me.y, z), i === 3 ? 1.5 : 0.8, i === 3); } }
  // Point the hammer arm along a direction.
  raise(avatar, d) { const p = avatar.root.position.clone(); p.y += 1.3; if (avatar.motion) avatar.motion.swing(p.addScaledVector(d, 6), 0, true); else { avatar.root.updateWorldMatrix(true, true); avatar.point(3, d.clone()); avatar.point(4, d.clone()); } }
  // after the climber is drawn: arms that throw, the armour, and all the effects
  after(dt, t, wind) {
    const { L, thunder } = this, { avatar, me, camera } = L; this.throwing = Math.max(0, this.throwing - dt); const c = avatar.thorCharge ?? 0, show = thunder.on && (this.throwing > 0 || c > 0 || me.fly > 0 || thunder.waking > 0 || thunder.hammer?.back) && !avatar.guardian?.amount; avatar.thorAim = THREE.MathUtils.damp(avatar.thorAim ?? 0, me.fly > 0 || c > 0 || thunder.waking > 0 ? 1 : this.throwing > 0 ? -0.2 : 0, 12, dt);
    if (show && (canCarry(this.anim) || this.anim === 'fall')) { const a = avatar.root.position.clone(); a.y += 1.3; const d = c > 0 || thunder.waking > 0 ? new V(0.1, 1, 0.1) : thunder.hammer?.back ? new V(thunder.hammer.x, thunder.hammer.y, thunder.hammer.z).sub(a).normalize() : camera.getWorldDirection(new V()); this.raise(avatar, d); }
    this.suit.update(thunder, dt, wind); this.waves.update(dt, true, L.sparks); this.quakes.update(dt, true); this.haunting.update(t, dt); this.bolts.update(dt); if (this.scare > 0) { this.scare -= dt; this.haunting.scare(camera, t, dt, this.scare); avatar.root.visible = false; }
    $('wall-aim').hidden = L.paused || !(this.pack.masked || this.pack.thor) || !!me.dead; $('wall-aim').classList.toggle('on', !!me.web); const bar = $('wall-thunder'); bar.hidden = !thunder.owned; bar.querySelector('i').style.transform = `scaleX(${thunder.energy / thunder.full})`; $('wall-noise').querySelector('i').style.transform = `scaleX(${this.noise})`;
  }
  dispose() { this.gone = true; this.suit.dispose(); this.haunting.show(null); }
}
