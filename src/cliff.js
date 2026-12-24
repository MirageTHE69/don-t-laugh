import * as THREE from 'three';
import { gradAt, heightAt } from '../shared/world.js';

// Index the same near-detail geometry and transforms as the instanced scenery.
// A short ray only needs to visit the rocks in the climber's neighbourhood.
const cells = new Map();
const cell = x => Math.floor(x / 4);
const key = (x, z) => x * 1024 + z;
const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
const empty = [];
const reach = 2.4;

export function clearRockIndex() { cells.clear(); }

export function indexRocks(instances) {
  const bounds = new THREE.Box3();
  for (let i = 0; i < instances.count; i++) {
    const rock = new THREE.Mesh(instances.geometry, material);
    instances.getMatrixAt(i, rock.matrixWorld);
    rock.matrixAutoUpdate = false;
    const geo = rock.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    bounds.copy(geo.boundingBox).applyMatrix4(rock.matrixWorld).expandByScalar(reach);
    for (let x = cell(bounds.min.x); x <= cell(bounds.max.x); x++) {
      for (let z = cell(bounds.min.z); z <= cell(bounds.max.z); z++) {
        const id = key(x, z);
        if (!cells.has(id)) cells.set(id, []);
        cells.get(id).push(rock);
      }
    }
  }
}

const ray = new THREE.Raycaster(), hits = [];
const sample = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);

// Keep the physics anchor on the height field for movement and networking.
// Resolve the character's volume and grip points in a frame along the cliff.
export class CliffContact {
  normal = new THREE.Vector3();
  along = new THREE.Vector3();
  right = new THREE.Vector3();
  offset = new THREE.Vector3();
  tilt = new THREE.Quaternion();

  begin(position, yaw) {
    this.origin = position;
    const g = gradAt(position.x, position.z, .6);
    const a = g.s > .1 ? Math.atan2(g.gx, g.gz) : yaw;
    const lean = Math.min(.45, Math.atan2(1, g.s));
    this.right.set(Math.cos(a), 0, -Math.sin(a));
    this.along.copy(up).applyAxisAngle(this.right, lean);
    this.normal.crossVectors(this.along, this.right);
  }

  // Signed distance from a point to the outermost rock or terrain, measured
  // along the outward normal. Never use the hidden back face as a handhold.
  depth(point) {
    const n = this.normal;
    let lo = -1, hi = reach;
    for (let i = 0; i < 10; i++) {
      const mid = (lo + hi) / 2;
      const x = point.x + mid * n.x, z = point.z + mid * n.z;
      if (point.y + mid * n.y < heightAt(x, z)) lo = mid;
      else hi = mid;
    }
    ray.ray.origin.copy(point).addScaledVector(n, reach);
    ray.ray.direction.copy(n).negate();
    ray.far = reach - hi;
    for (const rock of cells.get(key(cell(point.x), cell(point.z))) ?? empty) {
      hits.length = 0;
      rock.raycast(ray, hits);
      for (const hit of hits) ray.far = Math.min(ray.far, hit.distance);
    }
    return reach - ray.far;
  }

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
      if (attached) this.tilt.setFromUnitVectors(up, this.along);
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
