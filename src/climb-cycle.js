import { Vector3, MathUtils } from 'three';
import { CLIMB_STEP } from '../shared/physics.js';

// The two diagonals take turns. A planted limb stays at its world-space
// contact while the opposite hand and foot swing, even on a moving camera.
const diagonal = [0, 1, 1, 0]; // right hand, left hand, right boot, left boot
const swingEnd = .84;
const smooth = t => t * t * (3 - 2 * t);

export class ClimbCycle {
  constructor(wall, scale) {
    this.scale = scale;
    this.last = wall.origin.clone();
    this.travel = new Vector3();
    this.phase = 0;
    this.limbs = diagonal.map((_, i) => {
      const p = this.hold(wall, i);
      return { p, from: p.clone(), lift: 0 };
    });
  }

  hold(wall, i, up = 0, across = 0) {
    const hand = i < 2, sign = i % 2 ? 1 : -1;
    const y = (hand ? 1.30 : .265) + up;
    const x = sign * (hand ? .25 : .19) + across;
    return wall.surface(y * this.scale, x * this.scale, (hand ? .08 : .18) * this.scale);
  }

  update(wall, dt, moving) {
    const delta = this.travel.subVectors(wall.origin, this.last);
    const distance = delta.length();
    this.last.copy(wall.origin);
    if (distance > 1.5) {
      this.phase = 0;
      this.limbs.forEach((l, i) => {
        l.p.copy(this.hold(wall, i));
        l.from.copy(l.p);
        l.lift = 0;
      });
      return false;
    }
    const old = this.phase;
    // Cap cadence on a leap. Finish an in-flight step when the player stops.
    const advance = moving ? Math.min(distance / (CLIMB_STEP * this.scale), 4.5 * dt) :
      Math.min(4 * dt, Math.ceil(old) - old);
    this.phase += advance;
    if (!advance) return false;
    const arrived = Math.floor(old - swingEnd) !== Math.floor(this.phase - swingEnd);
    const along = delta.dot(wall.along) / Math.max(.0001, distance);
    const across = delta.dot(wall.right) / Math.max(.0001, distance);
    const lead = moving ? .19 : 0;

    for (const [i, limb] of this.limbs.entries()) {
      const hand = i < 2;
      // Unwrapped time lets a low frame rate finish one pair's plant and
      // start the next swing within the same update.
      const pair = diagonal[i];
      const start = 2 * Math.floor((this.phase - pair) / 2) + pair;
      const end = start + swingEnd;
      limb.lift = 0;
      if (old < end) {
        if (old <= start) limb.from.copy(limb.p);
        const delay = hand ? 0 : .08;
        const u = MathUtils.clamp((this.phase - start - delay) / (swingEnd - delay), 0, 1);
        limb.lift = Math.sin(Math.PI * u);
        const ahead = lead - Math.max(0, this.phase - end) * CLIMB_STEP;
        const goal = this.hold(wall, i, along * ahead, across * ahead * .7);
        limb.p.lerpVectors(limb.from, goal, smooth(u))
          .addScaledVector(wall.normal, limb.lift * (hand ? .13 : .115) * this.scale)
          .addScaledVector(wall.right, (i % 2 ? 1 : -1) * limb.lift * (hand ? .04 : .085) * this.scale);
      }
      // Recheck the path between holds against protruding rock faces.
      const correction = wall.depth(limb.p) + (hand ? .08 : .18) * this.scale;
      if (correction > .003) limb.p.addScaledVector(wall.normal, correction);
    }
    if (arrived && moving) {
      this.planted = this.limbs[3 - Math.floor(this.phase - swingEnd) % 2].p;
      return true;
    }
    return false;
  }
}
