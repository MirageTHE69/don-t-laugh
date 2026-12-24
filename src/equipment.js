import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Webcrawler } from './webcrawler.js';
import { PowerFX } from './power-fx.js';
import { swingStart, TAP_MS, CHARGE_MS, nextCut, SWING, CONTACT, FOLLOW, RESET, recovery, pose, pitch, yaw } from '../shared/combat.js';
import { SWORD, canCarry } from '../shared/backpack.js';

let assets;
function loadEquipment() {
  const loader = new GLTFLoader();
  return assets ??= Promise.all([
    loader.loadAsync(new URL('./assets/summit-bell.glb', import.meta.url).href),
    loader.loadAsync(new URL('./assets/scabbard.glb', import.meta.url).href),
  ]).then(models => models.map(({ scene }) => {
    scene.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      // The mountain has no reflection probe. Preserve some diffuse light on steel.
      o.material.metalness *= .55;
    });
    return scene;
  })).catch(error => { assets = null; throw error; });
}

const V = THREE.Vector3, Q = THREE.Quaternion;
const packed = new Q().setFromEuler(new THREE.Euler(-.018, 0, -2.56));
const smooth = THREE.MathUtils.smoothstep;

// Both GLBs have the same origin at the centre of the handle. The scabbard
// follows the pack while the blade moves between sockets in character space.
export class Equipment {
  constructor(frame) {
    this.frame = frame;
    this.web = new Webcrawler(frame);
    this.amount = 0;
    this.ready = loadEquipment().then(([blade, sheath]) => {
      if (this.disposed) return;
      this.sword = blade.clone();
      this.sheath = sheath.clone();
      this.sword.visible = this.sheath.visible = false;
      frame.add(this.sword, this.sheath);
      this.fx = new PowerFX(frame, this.sword);
    }).catch(error => {
      this.failed = true;
      console.warn('Could not load sword equipment', error);
    });
  }

  elapsed = SWING;
  wind = 0;
  cut = 0;
  stance = 0;

  charge = 0;
  stage = -1;
  queued = false;
  raise = 0;
  chop = 0;

  get readyToChain() {
    return this.elapsed >= recovery(this.stage);
  }

  attack(remoteStage = null) {
    if (remoteStage === null) {
      if (this.amount < 1) return false;
      if (!this.readyToChain) {
        this.queued = true; // Only buffer one click, even if the player mashes.
        return false;
      }
    }
    this.queued = false;
    this.stage = remoteStage ?? nextCut(this.stage);
    this.previousPose = { wind: this.wind, cut: this.cut, raise: this.raise, chop: this.chop };

    this.elapsed = swingStart(this.stage);
    return true;
  }

  update(player, dt) {
    this.web?.update(player, dt);
    if (!this.sword) return;
    const { motion, bones, anim } = player;
    const free = canCarry(anim) && !player.mood;
    const held = free && player.equipped === SWORD;
    this.amount = free ? THREE.MathUtils.clamp(this.amount + (held ? dt : -dt) / .46, 0, 1) : 0;
    if (player.anchor) this.amount = 0;
    const u = this.amount, grip = smooth(u, .34, .93);
    this.elapsed = held ? Math.min(RESET, this.elapsed + dt) : RESET;
    if (this.elapsed >= RESET) { this.stage = -1; this.queued = false; }
    const t = this.elapsed, draw = smooth(t, 0, CONTACT), sweep = smooth(t, CONTACT, FOLLOW);
    const next = pose(this.stage, draw * (1 - sweep), sweep * (1 - smooth(t, .44, SWING)));
    // Blend from the previous follow-through without snapping back to guard.
    for (const key of ['wind', 'cut', 'raise', 'chop']) {
      this[key] = next[key] + (this.previousPose?.[key] ?? 0) * (1 - draw);
    }
    const lift = smooth(this.charge ?? 0, TAP_MS / CHARGE_MS, .9);
    this.chargeLift = held && this.readyToChain
      ? Math.max(lift, (this.chargeLift ?? 0) - dt * 5) : 0;
    if (this.chargeLift > 0) {
      const lift = this.chargeLift;
      this.raise += (1 - this.raise) * lift;
      this.wind *= 1 - lift;
      this.cut *= 1 - lift;
      this.chop *= 1 - lift;
    }
    this.fx?.update(held ? this.charge : 0, held && this.stage === 2 ? t : -1);
    const lunge = smooth(t, .19, .31) * (1 - smooth(t, .34, .58));
    this.stance = THREE.MathUtils.damp(this.stance, anim === 'idle' ? 1 : 0, 18, dt);
    const pack = motion ? motion.pack : bones[1];
    const guard = smooth(u, .35, 1);
    motion?.carrySword(smooth(u, 0, .29), Math.sin(Math.PI * u), guard, this, lunge, player);
    const socket = motion ? new V(-.262, .51, -.258) : new V(-.26, .42, -.39);
    const { frame, sword, sheath } = this;
    sword.visible = sheath.visible = true;
    sheath.position.copy(frame.worldToLocal(pack.localToWorld(socket)));
    sheath.quaternion.copy(frame.getWorldQuaternion(new Q()).invert())
      .multiply(pack.getWorldQuaternion(new Q())).multiply(packed);
    sword.position.copy(sheath.position);
    sword.quaternion.copy(sheath.quaternion);
    if (!u) return;

    const swing = Math.sin(Math.PI * u);
    const hand = motion ? motion.arms[0][2] : bones[4];
    const palm = motion ? new V(0, .09, 0) : new V(0, -.305, 0);
    const target = frame.worldToLocal(hand.localToWorld(palm));
    // Slide out along the sheath, then arc around the right shoulder.
    sword.translateY(-.59 * smooth(u, 0, .46));
    sword.position.lerp(target, grip);
    sword.position.x -= .12 * swing;
    const angle = new Q().setFromEuler(new THREE.Euler(.26, -.22, .87 + (target.y - 1) * .36));
    // Local +Y runs along the blade. Pitch it toward the character's +Z,
    // then apply the same orientation used for the damage sweep.
    const aim = new Q().setFromEuler(new THREE.Euler(
      pitch(this), yaw(this), 0, 'YXZ'));
    aim.multiply(new Q().setFromAxisAngle(new V(0, 1, 0), .7 - 1.1 * lunge + (this.raise + this.chop) * 1.2));
    sword.quaternion.slerp(angle, smooth(u, .36, .73)).slerp(aim, smooth(u, .65, 1));
  }

  dispose() {
    this.disposed = true;
    this.web.dispose();
    this.fx?.dispose();
    this.sword?.removeFromParent();
    this.sheath?.removeFromParent();
  }
}
