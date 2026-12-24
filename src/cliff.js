import * as THREE from 'three';
import { LAND1 } from '../shared/land1.js';

const sample = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), way = { x: 0, y: 0, z: 1 };
const face = new THREE.Vector3(), basis = new THREE.Matrix4(), turned = new THREE.Quaternion();

// Hands, boots and chest against rock that can lean any way, even over your head.
// Your own climber brings its physics state; for everybody else the wall is felt from where they are.
export class CliffContact {
  normal = new THREE.Vector3();
  along = new THREE.Vector3();
  right = new THREE.Vector3();
  offset = new THREE.Vector3();
  tilt = new THREE.Quaternion();

  constructor(land = LAND1, state = null) { this.land = land; this.state = state; }

  begin(position, yaw) {
    this.origin = position; const { normal: n, along: l } = this;
    if (this.state) { n.copy(this.state.n); l.copy(this.state.l); } else {
      l.copy(up);
      for (let i = 0; i < 2; i++) { // feel for the wall in front of the chest
        const s = this.land.slope(position.x + l.x * 0.95, position.y + l.y * 0.95, position.z + l.z * 0.95, 0.36, way), w = Math.hypot(s.x, s.z); n.set(s.x, s.y, s.z);
        if (w > 0.3) l.set((-s.x * s.y) / w, w, (-s.z * s.y) / w).normalize(); else l.set(Math.sin(yaw), 0, Math.cos(yaw)).addScaledVector(n, -(Math.sin(yaw) * s.x + Math.cos(yaw) * s.z)).normalize();
      }
    }
    this.right.crossVectors(n, l).normalize();
  }

  // From this point to the outermost rock along the way out. Positive: the point is inside.
  depth(p) {
    const { dist } = this.land, { x, y, z } = this.normal; let d = dist(p.x, p.y, p.z), t = 0;
    if (d < 0) { for (let i = 0; i < 14 && d < -0.005 && t < 0.9; i++) { t += Math.max(0.02, -d * 0.8); d = dist(p.x + x * t, p.y + y * t, p.z + z * t); } return Math.min(t, 0.9); }
    for (let i = 0; i < 14 && d > 0.006 && t < 0.8; i++) { t += Math.max(0.012, d * 0.8); d = dist(p.x - x * t, p.y - y * t, p.z - z * t); } return -Math.min(t, 0.8);
  }

  // How the body leans while it holds the wall.
  lean(root) { basis.makeBasis(this.right, this.along, face.copy(this.normal).negate()); this.tilt.setFromRotationMatrix(basis).multiply(turned.copy(root.quaternion).invert()); }

  at(height, side, target) {
    return target.copy(this.origin).addScaledVector(this.along, height).addScaledVector(this.right, side);
  }

  surface(height, side, pad) {
    const point = this.at(height, side, new THREE.Vector3());
    return point.addScaledVector(this.normal, this.depth(point) + pad);
  }

  resolve(frame, root, scale, dt, attached, mantle = false) {
    if (attached || mantle) {
      if (attached || !this.normal.lengthSq()) this.begin(root.position, root.rotation.y);
      if (mantle) {
        // Hold the last wall normal while the ground gradient flattens at the lip.
        this.origin = root.position;
        this.along.copy(up);
      }
      let distance = attached ? .22 : 0;
      // Sample across the boots, hips, chest and head. A single ray through
      // the hips misses ledges that project into the chest or face.
      for (const h of [.12, .36, .6, .84, 1.08, 1.32, 1.56, 1.78]) {
        for (const side of [-.19, 0, .19]) {
          const radius = (h >= 1.32 ? .39 : .31) - (side ? .055 : 0) + (mantle && h >= .84 ? .32 : 0);
          distance = Math.max(distance, this.depth(this.at(h * scale, side * scale, sample)) + radius * scale);
        }
      }
      // Push out immediately. Ease back in once a protrusion is behind us.
      const previous = this.offset.dot(this.normal);
      this.offset.copy(this.normal).multiplyScalar(distance + Math.max(0, previous - distance) * Math.exp(-14 * dt));
      if (attached) this.lean(root);
      else this.tilt.slerp(identity, 1 - Math.exp(-16 * dt));
    } else {
      this.offset.multiplyScalar(Math.exp(-13 * dt));
      this.tilt.slerp(identity, 1 - Math.exp(-13 * dt));
      if (this.offset.lengthSq() < 1e-6) {
        this.offset.set(0, 0, 0);
        this.tilt.identity();
      }
    }
    const inv = root.quaternion.clone().invert();
    frame.position.copy(this.offset).applyQuaternion(inv);
    frame.quaternion.copy(inv).multiply(this.tilt).multiply(root.quaternion);
  }
}
const identity = new THREE.Quaternion();
