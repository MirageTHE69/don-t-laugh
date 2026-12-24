// Friends on the big mountain: their bodies, powers, names and finds. The room server decides what the ghosts do and who hit them.
import * as THREE from 'three';
import { CHARS, Climber } from './climber.js';
import { CliffContact } from './cliff.js';
import { Equipment } from './equipment.js';
import { sample } from './net.js';
import { soft } from './scenery.js';
import { ThorSuit } from './thor.js';
import { footstep, sfx } from './sound.js';
import { SWORD } from '../shared/backpack.js';
import { CHARGE_MS, TAP_MS } from '../shared/combat.js';
import { CAMPS, LAND2 } from '../shared/rock.js';
import { Thunder, WAKE } from '../shared/thor.js';

const $ = (id) => document.getElementById(id), V = THREE.Vector3, r2 = (v) => Math.round(v * 100) / 100;
export class Friends {
  // m: the server's welcome. mutes: draws the mute buttons.
  constructor({ net, voice, mutes, m }) {
    Object.assign(this, { net, voice, mutes, peers: new Map(), L: null, next: 0, n: 0 }); this.join(m);
    this.on = {
      welcome: (w) => { this.join(w); this.L?.say('Back online'); }, joined: ({ p }) => { this.meet(p); this.L?.say(`${p.name} joined the climb`); }, left: ({ id }) => { const o = this.peers.get(id); if (o) this.L?.say(`${o.name} is gone`); this.drop(id); },
      w: (w) => this.world(w), rtc: ({ from, d }) => { if (this.peers.has(from)) voice.receive(from, d); }, mask() {}, waking() {},
      smash: ({ events }) => this.L?.powers.tell(events), punch: ({ id, hand }) => { const o = this.seen(id); if (o) { o.view.punch = { hand, time: 0 }; sfx.punch(o.view.root.position); } },
      attack: ({ id, stage = 0 }) => { const o = this.seen(id); if (o) { o.view.equipment.charge = 0; o.view.equipment.attack(stage); sfx.slash(o.view.root.position, stage); } },
      bolt: ({ x, y, z, power }) => this.L?.powers.flash(new V(x, y, z), power), hammer: ({ id, from, dir }) => { const o = this.seen(id); if (o?.suit) { o.thunder.hammer = null; o.thunder.throwHammer(from, dir); o.throwing = 0.35; o.aim = new V(dir.x, dir.y, dir.z); } },
      laugh: ({ id }) => { const o = this.seen(id); if (o) { o.view.laugh = 1.3; sfx.laugh(o.view.root.position, o.char); } }, found: ({ k, i, by }) => this.L?.found(k, i, this.name(by)),
      help: ({ from, to }) => { const { L } = this, o = this.peers.get(from); if (o?.view) o.view.reach = 0.9; if (!L) return; if (from === this.id) { L.avatar.reach = 0.9; sfx.help(); L.say(`You helped ${this.name(to)}`, 2); } if (to === this.id && !L.me.dead) { L.me.stamina = Math.min(100, L.me.stamina + 50); L.me.tired = false; sfx.help(); L.say(`${this.name(from)} gave you energy`, 2); } },
      lost: () => { for (const id of [...this.peers.keys()]) this.drop(id); this.L?.say('Connection lost. Trying again…', 4); }, fail: (msg) => { this.failed = msg.msg ?? msg; if (this.L) this.alone(); },
    };
  }
  join(m) {
    for (const id of [...this.peers.keys()]) this.drop(id); this.id = m.id; this.slot = m.slot; this.code = m.code; this.voice.ice = m.ice ?? [];
    for (const p of m.players) { this.meet(p); this.voice.call(p.id); } this.quest = m.quest; if (this.L) { this.L.me.slot = m.slot; this.L.share(m.quest); }
  }
  attach(L) { this.L = L; for (const o of this.peers.values()) this.dress(o); this.list(); $('wall-room').hidden = false; $('wall-code').hidden = false; $('wall-room').lastElementChild.textContent = $('wall-code').lastElementChild.textContent = this.code; if (this.failed) this.alone(); }
  name(id) { return id === this.id ? 'you' : this.peers.get(id)?.name ?? 'A friend'; }
  seen(id) { const o = this.peers.get(id); return this.L && o?.s && o.view ? o : null; }
  get near() { const { me } = this.L; let best = null, bd = 3.6; for (const o of this.peers.values()) if (o.s && o.s[4] !== 'dead') { const d = Math.hypot(o.s[0] - me.x, o.s[1] - me.y, o.s[2] - me.z); if (d < bd) { bd = d; best = o; } } return best; }
  get roots() { return [...this.peers.values()].filter((o) => o.s && o.s[4] !== 'dead' && o.view?.root.visible).map((o) => o.view.root); }
  byRoot(root) { return [...this.peers.values()].find((o) => o.view?.root === root); }
  meet(p) { this.drop(p.id); const o = { ...p, char: CHARS[p.char] ? p.char : 'bruno', buf: [], s: null }; if (p.s) o.buf.push({ at: performance.now(), s: p.s }); this.peers.set(p.id, o); if (this.L) { this.dress(o); this.list(); } }
  dress(o) {
    const { scene } = this.L, v = o.view = new Climber(o.char, o.name); v.equipment = new Equipment(v.frame); o.hold = { n: new V(0, 0, -1), l: new V(0, 1, 0) }; v.contact = new CliffContact(LAND2, o.hold); v.root.visible = false; scene.add(v.root); o.thunder = Object.assign(new Thunder(), { owned: true }); o.throwing = 0; o.beats = 0;
    o.lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: '#ffe2a6', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); o.lamp.scale.setScalar(1.5); o.lamp.visible = false; scene.add(o.lamp);
    const ready = () => { if (!this.L || o.gone) return; v.root.visible = true; const wait = this.L.warm(v.root, scene, this.L.camera); v.root.visible = false; wait.then(() => { o.ready = true; }); }, late = setTimeout(ready, 1500); // the sword and mask need a moment to load
    const look = setInterval(() => { if (o.gone || v.equipment.sword) { clearInterval(look); clearTimeout(late); ready(); } }, 50); setTimeout(() => clearInterval(look), 1500);
  }
  drop(id) { const o = this.peers.get(id); this.voice.drop(id); if (!o) return; this.peers.delete(id); o.gone = true; o.suit?.dispose(); o.flying?.removeFromParent(); o.lamp?.removeFromParent(); o.lamp?.material.dispose(); o.view?.dispose(); if (this.L) this.list(); }
  list() {
    $('wall-party').replaceChildren(...[...this.peers.values()].map((o) => { const li = o.li = document.createElement('li'), far = document.createElement('small'); li.append(o.name, far); li.style.setProperty('--c', CHARS[o.char].color); return li; })); this.mutes([...this.peers.values()]);
    $('wall-friends').replaceChildren(...[...this.peers.values()].map((o) => Object.assign(document.createElement('button'), { type: 'button', className: 'plain', textContent: `Go to ${o.name}`, onclick: () => this.visit(o) })));
  }
  // Wake up at the campfire closest to a friend.
  visit(o) { const { L } = this; if (!o.s) return L.say(`${o.name} is not on the mountain yet`); const [x, y, z] = o.s, far = CAMPS.map((c) => Math.hypot(c.x - x, c.y - y, c.z - z)), i = far.indexOf(Math.min(...far)); L.reached.add(i); L.travel(i); L.resume(); }

  world({ p, g, e }) {
    const { L } = this, at = performance.now(); for (const [id, ...s] of p) { const o = this.peers.get(id); if (o) { o.buf.push({ at, s }); if (o.buf.length > 20) o.buf.shift(); } } if (!L) return;
    const by = p.find((row) => row[14] === this.id); if (by && !L.me.tow) L.say(`${this.name(by[0])} hooked you!`, 1.2); L.me.tow = by ? { x: by[1], y: by[2], z: by[3], left: 0.24 } : null; L.powers.mirror(g); if (e) L.powers.tell(e);
  }
  soon() { this.next = 0; } // a dive or a landing must not wait for its turn
  send(m) { this.net.send(m); }
  tell(dt) { // where I am and what I hold, 15 times a second
    if ((this.next -= dt) > 0) return; this.next = 0.066; const { L } = this, { me, powers, thunder } = L, { pack } = powers, anim = L.anim(), wall = anim === 'climb' || anim === 'hang';
    this.send({ t: 's', item: pack.equipped, masked: pack.masked, giant: pack.giant, diving: me.diving, impact: me.impactDrop != null, anchor: me.web?.point, target: me.web?.target, thor: thunder.on ? (thunder.waking > 0 ? 1 : me.fly > 0 ? 3 : 2) : 0, ...(wall && { hold: [me.n.x, me.n.y, me.n.z, me.l.x, me.l.y, me.l.z].map(r2) }), s: [r2(me.x), r2(me.y), r2(me.z), r2(me.yaw), anim, L.light ? 1 : 0, me.stamina, r2(powers.noise), r2(wall ? me.yaw : L.yaw)] }); me.impactDrop = null;
  }

  update(dt, t, wind) {
    const { L } = this, { me } = L, now = performance.now(); this.tell(dt); this.n++;
    for (const o of this.peers.values()) {
      sample(o, now); if (!o.s) continue; const v = o.view, [x, y, z, yaw, anim, on, st] = o.s, d = Math.hypot(x - me.x, y - me.y, z - me.z), gear = v.equipment, thor = o.s[16] ?? 0, fresh = !o.was; o.was = true;
      v.root.position.set(x, y, z); v.root.rotation.y = yaw; const vx = x - me.x, vz = z - me.z, flat = Math.hypot(vx, vz), right = flat > 0.1 ? (-Math.cos(L.yaw) * vx + Math.sin(L.yaw) * vz) / flat : 0; v.talk = this.voice.place(o.id, d, right, dt); o.li?.classList.toggle('talking', v.talk > 0.02);
      if (this.n % 12 === 1 && o.li) o.li.lastElementChild.textContent = ` ${Math.round(d)} m`; v.root.visible = !!o.ready && d < 320; o.lamp.visible = v.root.visible && !!on && anim !== 'dead'; if (!v.root.visible) { if (o.suit) o.suit.cape.visible = o.flying.visible = false; continue; }
      const h = o.s[17]; if (h) { const k = fresh || anim !== o.anim ? 1 : 1 - Math.exp(-12 * dt); o.hold.n.lerp(new V(h[0], h[1], h[2]), k).normalize(); o.hold.l.lerp(new V(h[3], h[4], h[5]), k).normalize(); } o.anim = anim;
      const charge = o.s[10] ?? 0; v.diving = o.s[15] === true; v.giant = o.s[14] === true; v.masked = o.s[11] === true; v.anchor = v.masked ? o.s[12] : null; v.equipped = o.s[9] === SWORD ? SWORD : null; v.smashCharge = v.giant ? Math.max(0, (charge * CHARGE_MS - TAP_MS) / (CHARGE_MS - TAP_MS)) : 0; v.thorCharge = thor ? charge : 0; gear.charge = v.giant || thor || (gear.stage === 2 && gear.elapsed < 0.4) ? 0 : charge;
      v.update(t, dt, anim, st < 25); if (v.footfall) { v.footfall = false; if (d < 40) footstep(anim === 'climb' ? 'rock' : L.surface(x, y, z), anim === 'run' ? 0.9 : 0.5, v.root.position); }
      const k = Math.max(1, d / 13); v.tag.scale.set(1.7 * k, 0.34 * k, 1); v.tag.position.y = 2.15 + (k - 1) * 0.2 + (v.guardian?.amount ?? 0) * 0.95; o.lamp.position.set(x + Math.sin(yaw) * 0.45, y + 1.25, z + Math.cos(yaw) * 0.45); if (thor || o.suit) this.thor(o, thor, d, dt, t, wind);
    }
  }
  // A friend wears the mask: the same armour, sky fire and hammer that they see themselves.
  thor(o, state, d, dt, t, wind) {
    const { L } = this, { thunder: q, view: v } = o, { x, y, z } = v.root.position;
    if (!o.suit) { o.suit = new ThorSuit(v); o.suit.glow.removeFromParent(); L.scene.add(o.suit.cape); o.flying = o.suit.hammer.clone(); L.scene.add(o.flying); o.suit.onPiece = (key, p) => { if (d < 40) L.sparks.burst(p.x, p.y, p.z, 14, 2.4, [0.6, 1.3, 2], 0.6); }; } // no extra lamp: every light costs speed for the whole land
    if (state && !q.on) { q.on = true; q.waking = state === 1 ? WAKE : 0; o.beats = 0; } if (!state && q.on) q.remove(); if (state > 1) q.waking = 0; q.waking = Math.max(0, q.waking - dt);
    if (q.waking > 0) { const f = 1 - q.waking / WAKE; [0.1, 0.38, 0.62].forEach((k, i) => { if (f >= k && o.beats <= i) { o.beats = i + 1; const a = i * 2.1, X = x + Math.cos(a) * (5 + i), Z = z + Math.sin(a) * (5 + i); L.powers.flash(new V(X, LAND2.floorAt(X, y + 3, Z, 0.2, 9) ?? y, Z), 0.8); } }); }
    const hand = L.powers.hand(v), h = q.hammer; if (h) { q.stepHammer(dt, hand, LAND2.cast); if ((o.trail = (o.trail ?? 0) - dt) <= 0) { o.trail = 0.05; L.sparks.burst(h.x, h.y, h.z, 4, 0.8, [0.5, 1.1, 1.9], 0.4); } if ((o.whirl = (o.whirl ?? 0) - dt) <= 0) { o.whirl = 0.15; sfx.whirl(h); } } q.events.length = 0;
    o.flying.visible = !!q.hammer; if (q.hammer) { o.flying.position.set(q.hammer.x, q.hammer.y, q.hammer.z); o.flying.rotation.set(t * 24, Math.atan2(q.hammer.dx, q.hammer.dz), 0, 'YXZ'); }
    o.throwing = Math.max(0, o.throwing - dt); const up = v.thorCharge > 0 || q.waking > 0, fly = state === 3; v.thorAim = THREE.MathUtils.damp(v.thorAim ?? 0, up || fly ? 1 : o.throwing > 0 ? -0.2 : 0, 12, dt); if (up || fly || o.throwing > 0) L.powers.raise(v, up ? new V(0.1, 1, 0.1) : fly && v.vel.length() > 1 ? v.vel.clone().normalize() : o.aim ?? new V(0, 1, 0)); o.suit.update(q, dt, wind);
  }
  // The server is gone for good: keep playing alone, with your own ghosts.
  alone() { const { L } = this; for (const id of [...this.peers.keys()]) this.drop(id); $('wall-room').hidden = $('wall-code').hidden = true; L.friends = null; L.me.tow = null; L.powers.solo(); L.say(`${this.failed} You are climbing alone.`, 6); }
  dispose() { for (const id of [...this.peers.keys()]) this.drop(id); $('wall-room').hidden = $('wall-code').hidden = true; $('wall-friends').replaceChildren(); this.L = null; }
}
