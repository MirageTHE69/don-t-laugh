import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { ground } from '../shared/ground.js';

let asset;
export function loadBruno() {
  return asset ??= new GLTFLoader().loadAsync(new URL('./assets/bruno.glb', import.meta.url).href)
    .catch(error => {
      asset = null;
      throw error;
    });
}

const V = THREE.Vector3, Q = THREE.Quaternion;
const up = new V(0, 1, 0), down = new V(0, -1, 0);
const once = new Set(['jump', 'land', 'mantle', 'laugh']);
const grounded = new Set(['idle', 'walk', 'run']);
const gait = name => name === 'walk' || name === 'run';

// Rotate from the sampled pose, retaining the artist's twist around the limb.
function point(bone, axis, direction, weight = 1) {
  if (direction.lengthSq() < 1e-9) return;
  const local = direction.applyQuaternion(bone.parent.getWorldQuaternion(new Q()).invert()).normalize();
  const from = axis.clone().applyQuaternion(bone.quaternion);
  const q = new Q().setFromUnitVectors(from, local).multiply(bone.quaternion);
  bone.quaternion.slerp(q, weight);
}

// Blender's bone axis is +Y. Solve with Bruno's own segment lengths, including
// the mitten beyond the wrist, rather than the procedural rig's proportions.
function reach([a, b, end], target, pole, extra, weight) {
  const start = a.getWorldPosition(new V());
  const dir = new V().subVectors(target, start);
  const la = b.position.length(), lb = end.position.length() + extra;
  const len = THREE.MathUtils.clamp(dir.length(), Math.abs(la - lb) + .001, la + lb - .001);
  if (dir.lengthSq() < 1e-9) return;
  dir.normalize();
  const x = (la * la - lb * lb + len * len) / (2 * len);
  const joint = pole.addScaledVector(dir, -pole.dot(dir)).normalize()
    .multiplyScalar(Math.sqrt(Math.max(0, la * la - x * x))).addScaledVector(dir, x);
  point(a, up, joint, weight);
  point(b, up, start.addScaledVector(dir, len).sub(b.getWorldPosition(new V())), weight);
}

export class BrunoMotion {
  constructor(gltf) {
    this.model = clone(gltf.scene);
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    for (const clip of gltf.animations) {
      const key = clip.name.toLowerCase();
      const action = this.actions[key] = this.mixer.clipAction(clip);
      if (once.has(key)) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
    }
    const find = name => this.model.getObjectByName(name);
    this.face = find('Expressions');
    this.hips = find('Hips');
    this.chest = find('Chest');
    this.head = find('Head');
    this.pack = find('Pack');
    // GLTFLoader strips dots from Blender names. Negative X is the right arm.
    this.arms = ['R', 'L'].map(s => ['Arm', 'Forearm', 'Hand'].map(n => find(n + s)));
    this.legs = ['R', 'L'].map(s => ['Thigh', 'Shin', 'Boot'].map(n => find(n + s)));
    this.bootRest = this.legs.map(([, , boot]) => boot.getWorldQuaternion(new Q()));
    this.pose = [];
    this.model.traverse(o => {
      if (o.isSkinnedMesh) {
        o.castShadow = o.receiveShadow = true;
        o.frustumCulled = false;
      }
      if (o.isBone) this.pose.push({ bone: o, q: o.quaternion.clone() });
    });
    this.hipBase = this.hips.position.clone();
    this.faceBase = this.face.morphTargetInfluences.slice();
    this.landing = 0;
    this.gripping = 0;
  }

  play(name, dt, player) {
    if (name !== this.current) {
      const action = this.actions[name];
      const duration = name === 'land' || name === 'jump' ? .065 : .14;
      action.reset().play();
      if (this.current) {
        const old = this.actions[this.current];
        old.fadeOut(duration);
        action.fadeIn(duration);
      }
      this.current = name;
    }
    const active = this.actions[name];
    if (gait(name)) {
      // Share the exact footstep phase used for sound, dust and camera bob.
      active.paused = true;
      active.time = ((player.phase / (2 * Math.PI) + .75) % 1) * active.getClip().duration;
    } else if (name === 'climb' && player.cycle) {
      active.paused = true;
      active.time = ((player.cycle.phase / 2 + .5) % 1) * active.getClip().duration;
    } else if (name === 'laugh') {
      active.paused = true;
      active.time = active.getClip().duration * (1 - .64 * Math.min(1, player.laugh / 1.3));
    }
    this.mixer.update(dt);
  }

  update(player, dt, tired, t) {
    // The mixer skips unchanged tracks. Undo last frame's procedural offsets
    // before sampling so a stationary pose cannot accumulate IK or face edits.
    for (const { bone, q } of this.pose) bone.quaternion.copy(q);
    this.hips.position.copy(this.hipBase);
    const weights = this.face.morphTargetInfluences;
    for (let i = 0; i < weights.length; i++) weights[i] = this.faceBase[i];

    const anim = player.anim;
    if (grounded.has(anim) && (this.previous === 'jump' || this.previous === 'fall')) this.landing = this.actions.land.getClip().duration;
    if (!grounded.has(anim)) this.landing = 0;
    this.previous = anim;
    const gripping = anim === 'climb' || anim === 'hang';
    const limp = anim === 'dead' || anim === 'tumble';
    let name = limp ? 'idle' : anim;
    if (this.landing > 0) name = 'land';
    else if (anim === 'idle' && player.laugh > 0) name = 'laugh';
    else if (anim === 'idle' && tired) name = 'exhausted';
    this.play(this.actions[name] ? name : 'idle', dt, player);
    this.landing -= dt * (gait(anim) ? 2.4 : 1);
    for (const { bone, q } of this.pose) q.copy(bone.quaternion);
    this.hipBase.copy(this.hips.position);
    for (let i = 0; i < weights.length; i++) this.faceBase[i] = weights[i];

    const { Blink, Laugh, Puff } = this.face.morphTargetDictionary;
    if (player.blink < 0 || anim === 'dead') weights[Blink] = 1;
    if (player.laugh > 0 && name !== 'laugh') weights[Laugh] = .84 + .15 * Math.sin(21 * t);
    if (player.talk > .02) weights[Laugh] = Math.max(weights[Laugh], Math.min(.55, player.talk * 5) * (.65 + .35 * Math.sin(t * 24)));
    if (player.puff > 0) weights[Puff] = player.puff;

    this.gripping = gripping ? Math.min(1, this.gripping + dt * 8) : 0;
    if (limp && player.rag) this.tumble(player);
    else if (gripping && player.limbs) this.grip(player);
    else {
      if (name === 'idle' || name === 'brace' || name === 'exhausted') this.plant(player);
      if (player.mood || player.reach > 0) this.gesture(player);
      if (gait(name)) this.chest.rotateZ(THREE.MathUtils.clamp(-player.turn * .03, -.19, .19));
    }
  }


  swing(target, speed, missed = false) {
    const lean = missed ? -.15 : Math.min(.46, speed * .036);
    this.chest.rotateX(-lean);
    this.head.rotateX(lean * .65);
    const frame = this.model.getWorldQuaternion(new Q());
    const [arm, elbow, hand] = this.arms[0];
    const dir = target.clone().sub(arm.getWorldPosition(new V())).normalize();
    point(arm, up, dir.clone().add(new V(-.18, 0, 0).applyQuaternion(frame)));
    point(elbow, up, dir.clone());
    point(hand, up, dir);
    if (missed) {
      this.head.rotateZ(.18);
      point(this.arms[1][0], up, new V(.85, .52, -.15).applyQuaternion(frame));
      return;
    }
    point(this.arms[1][0], up, new V(.7, -.4, -.65).applyQuaternion(frame));
    for (let i = 0; i < 2; i++) {
      const [thigh, shin] = this.legs[i];
      point(thigh, up, new V(i ? .2 : -.2, -.8, i ? .74 : -.28).applyQuaternion(frame));
      point(shin, up, new V(0, -.52, i ? -.55 : -.98).applyQuaternion(frame));
    }
  }

  carrySword(weight, swing, guard, { wind, cut, raise, chop, stance }, lunge, player) {
    this.focus(guard);
    if (!weight) return;
    const planted = guard * stance;
    const twist = .32 * guard - .77 * wind + .58 * cut - .38 * raise + .08 * chop;
    this.chest.rotateY(twist);
    this.chest.rotateX(.12 * guard + .13 * lunge - .18 * raise + .22 * chop);
    this.head.rotateY(-.88 * twist);
    this.head.rotateX(-.06 * guard - .11 * lunge + .10 * raise - .10 * chop);
    if (planted > .001) {
      this.hips.position.y -= planted * (.085 + .03 * lunge + .055 * chop);
      this.hips.position.z += planted * (.025 - .06 * wind + .065 * lunge);
      this.plant(player, planted);
    }
    const [upper, lower, hand] = this.arms[0];
    const frame = this.model.getWorldQuaternion(new Q());
    const forward = new V(-.43 - .55 * wind + .94 * cut - .24 * raise + .48 * chop,
      -.74 + .95 * swing + .98 * wind + .48 * lunge + 1.65 * raise + .12 * chop, .57 - .88 * swing - .72 * wind - .38 * raise + .44 * chop).applyQuaternion(frame);
    const lift = new V(.16 - .63 * wind + .75 * cut + .18 * raise - .02 * chop,
      .36 + .59 * swing + .54 * wind - .57 * cut + .52 * raise - .94 * chop, .94 - 1.42 * swing - .49 * cut - .62 * raise).applyQuaternion(frame);
    point(upper, up, forward, weight * .94);
    point(lower, up, lift.clone(), weight);
    point(hand, up, lift, weight);
    if (!player.reach) {
      const [arm, elbow, fist] = this.arms[1];
      point(arm, up, new V(.62, -.77, .06 + .62 * wind - .58 * cut + .8 * raise - .85 * chop).applyQuaternion(frame), guard);
      const balance = new V(-.45 + .81 * cut, .62, .72 - 1.05 * cut).applyQuaternion(frame);
      point(elbow, up, balance.clone(), guard);
      point(fist, up, balance, guard);
    }
  }

  // The Expressions mesh is shared between players. Keep the guard's
  // brow and lip offsets local and leave the three animated weights intact.
  focus(amount) {
    if (amount === (this.focusAmount ?? 0)) return;
    this.focusAmount = amount;
    if (!this.features) {
      this.features = [];
      this.face.geometry = this.face.geometry.clone();
      const { position, color } = this.face.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i), y = position.getY(i);
        if (color.getX(i) > .05) continue;
        if (y > 1.55) this.features.push([i, y, .5 * (Math.abs(x) - .09) - .01]);
        else if (y < 1.37 && color.getX(i) < .023)
          this.features.push([i, y, -5 * x * x - .11 * x]);
      }
    }
    const { position } = this.face.geometry.attributes;
    for (const [i, y, offset] of this.features) position.setY(i, y + offset * amount);
    position.needsUpdate = true;
  }

  grip(player) {
    const yaw = player.root.rotation.y;
    const back = new V(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = player.contact?.right ?? new V(Math.cos(yaw), 0, -Math.sin(yaw));
    const shift = (player.limbs[3].lift ?? 0) - (player.limbs[2].lift ?? 0);
    // Put the weight over the supporting boot while the free knee comes up.
    this.hips.position.x = this.hipBase.x * .45 - .065 * shift;
    this.chest.rotateZ(.075 * shift);
    const frame = this.model.getWorldQuaternion(new Q());
    for (let i = 0; i < 2; i++) {
      const side = (i ? 1 : -1) * .8;
      const elbow = back.clone().add(new V(side * Math.cos(yaw), -.55, -side * Math.sin(yaw)));
      const arm = this.arms[i], hold = player.limbs[i].p;
      reach(arm, hold, elbow, .10, this.gripping);
      point(arm[2], up, hold.clone().sub(arm[2].getWorldPosition(new V())), this.gripping);
      const leg = this.legs[i], foot = player.limbs[i + 2], lift = foot.lift ?? 0;
      const knee = right.clone().multiplyScalar(i ? 1 : -1).addScaledVector(back, -.24).setY(.32 + .48 * lift);
      reach(leg, foot.p, knee, 0, this.gripping);
      // Keep the sole facing down as the shin folds, then point the toe on release.
      const rotation = leg[1].getWorldQuaternion(new Q()).invert().multiply(frame)
        .multiply(new Q().setFromAxisAngle(new V(1, 0, 0), .17 + .48 * lift))
        .multiply(this.bootRest[i]);
      leg[2].quaternion.slerp(rotation, this.gripping);
    }
  }

  plant(player, stance = 0) {
    const spots = this.legs.map(([, , boot], i) => {
      const pos = boot.getWorldPosition(new V());
      if (stance) {
        const side = i ? 1 : -1;
        pos.lerp(this.model.localToWorld(new V(side * .19, .11, -side * .155)), stance);
        pos.y = player.root.position.y + .11;
      }
      const delta = ground.feetAt(pos.x, pos.z, player.root.position.y) - player.root.position.y;
      pos.y += Math.abs(delta) < .5 ? delta : 0;
      return pos;
    });
    const low = Math.min(...spots.map(p => p.y - player.root.position.y - .11));
    this.hips.position.y += Math.max(-.17, Math.min(0, low));
    const yaw = player.root.rotation.y;
    for (let i = 0; i < 2; i++) {
      const leg = this.legs[i];
      const bootRotation = leg[2].getWorldQuaternion(new Q());
      reach(leg, spots[i], new V(i ? .25 : -.25, 0, 1).applyAxisAngle(up, yaw), 0, 1);
      leg[2].quaternion.copy(leg[1].getWorldQuaternion(new Q()).invert().multiply(bootRotation));
    }
  }

  gesture(player) {
    // Custom story poses and the help gesture are authored on Climber's bones.
    const [hips, chest, head, ...limbs] = player.bones;
    if (player.mood) {
      this.chest.quaternion.copy(chest.quaternion);
      this.head.quaternion.copy(head.quaternion);
      this.hips.position.y += hips.position.y - player.hipT.y;
    }
    for (const i of player.mood ? [0, 1] : [1]) {
      for (let j = 0; j < 2; j++) {
        const dir = down.clone().applyQuaternion(limbs[2 * i + j].getWorldQuaternion(new Q()));
        point(this.arms[i][j], up, dir);
      }
    }
  }

  tumble(player) {
    const p = player.rag.p;
    this.hips.position.copy(player.bones[0].position);
    this.hips.quaternion.copy(player.bones[0].quaternion);
    this.chest.quaternion.copy(player.bones[1].quaternion);
    this.head.quaternion.copy(player.bones[2].quaternion);
    for (const [limb, a, b, c] of [
      [this.arms[0], 3, 7, 8], [this.arms[1], 4, 9, 10],
      [this.legs[0], 5, 11, 12], [this.legs[1], 6, 13, 14],
    ]) {
      point(limb[0], up, p[b].clone().sub(p[a]));
      point(limb[1], up, p[c].clone().sub(p[b]));
    }
  }

  dispose() {
    if (this.features) this.face.geometry.dispose();
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    this.model.removeFromParent();
    // SkeletonUtils clones skeletons, but geometry and materials are shared.
    this.model.traverse(o => { if (o.isSkinnedMesh) o.skeleton.dispose(); });
  }
}
