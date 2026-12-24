import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { WEB_RANGE } from '../shared/web.js';

let asset;
const rock = new THREE.Object3D();
const up = new THREE.Vector3(0, 1, 0);
const thread = new THREE.CylinderGeometry(1, 1, 1, 6);
const silk = new THREE.MeshBasicMaterial({ color: 0xdcfaff });
const vec = () => new THREE.Vector3();

export class Webcrawler {
  constructor(frame) {
    this.line = new THREE.Mesh(thread, silk);
    frame.add(this.line);
    this.line.visible = false;
    this.ready = (asset ??= new GLTFLoader().loadAsync(new URL('./assets/webcrawler.glb', import.meta.url).href))
      .then(({ scene }) => {
        this.mask = scene.clone();
        this.mask.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
      }).catch(error => { asset = null; this.failed = true; console.warn('Mask unavailable', error); });
  }

  miss(end) {
    this.missEnd = end;
    this.missTime = 0;
  }

  update(player, dt) {
    const { motion, bones, frame, masked, anchor } = player;
    if (this.mask) {
      const head = motion?.head ?? bones[2];
      if (this.mask.parent !== head) {
        head.add(this.mask);
        this.mask.position.set(0, motion ? 0 : -.04, motion ? 0 : .027);
        this.mask.scale.set(1, motion ? 1 : .84, motion ? 1 : 1.1);
      }
      this.mask.visible = !!masked;
      if (motion) motion.face.visible = !masked;
      else {
        for (const { e } of player.eyes) e.visible = !masked;
        for (const brow of player.brows) brow.visible = !masked;
        player.mouth.visible = !masked;
      }
    }
    if (anchor || !masked || player.anim === 'dead') this.missEnd = null;
    if (this.missEnd && (this.missTime += dt) > .27) this.missEnd = null;
    this.line.visible = !!(masked && (anchor || this.missEnd));
    if (!this.line.visible) { this.castTime = 0; return; }
    this.castTime = (this.castTime ?? 0) + dt;
    const target = vec().copy(anchor ?? this.missEnd);
    if (motion) motion.swing(target, player.speed, !anchor);
    const palm = motion ? motion.arms[0][2].localToWorld(new THREE.Vector3(0, .09, 0))
                        : bones[4].localToWorld(new THREE.Vector3(0, -.305, 0));
    const start = frame.worldToLocal(palm), end = frame.worldToLocal(target);
    if (anchor) {
      const progress = Math.min(1, this.castTime / .115);
      end.lerp(start, (1 - progress) ** 2);
    } else {
      const t = this.missTime / .27;
      end.lerp(start, Math.abs(t * 2 - 1));
      end.y -= Math.sin(t * Math.PI) * t * 3;
    }
    this.line.position.lerpVectors(start, end, .5);
    this.line.scale.set(.014, start.distanceTo(end), .014);
    this.line.quaternion.setFromUnitVectors(up, end.sub(start).normalize());
  }

  dispose() {
    this.mask?.removeFromParent();
    this.line.removeFromParent();
  }
}

// Only the physical scene is passed in. Skip hidden LODs, smoke, flames,
// name labels, the sky and the shooter's own model.
export class WebAim {
  constructor(scenery, land = null) {
    this.scenery = scenery;
    this.land = land; // the rock itself, asked directly instead of through its triangles
    this.ray = new THREE.Raycaster();
    this.ray.layers.enableAll();
  }

  trace(roots, skipTree) {
    const meshes = [];
    for (const root of roots) {
      root.traverseVisible(o => {
        if (o.isMesh && o.material.depthWrite !== false && o.geometry !== thread) meshes.push(o);
      });
    }
    // A branch on the anchored tree can pass through the strand as we swing.
    const hit = this.ray.intersectObjects(meshes, false).find(hit =>
      !skipTree || hit.object.userData.trees?.[hit.instanceId] !== skipTree);
    if (!this.land) return hit;
    const { origin: o, direction: d } = this.ray.ray, far = Math.min(this.ray.far, hit?.distance ?? Infinity);
    const t = this.land.cast(o.x, o.y, o.z, d.x, d.y, d.z, far, skipTree === undefined ? .02 : -.06);
    return t >= 0 && t < far ? { distance: t, point: this.ray.ray.at(t, vec()), object: rock } : hit;
  }

  // Use the actual centre pixel. A second ray from the climber prevents
  // the over-the-shoulder camera from shooting through a nearby wall.
  shoot(camera, player, moving = []) {
    camera.updateMatrixWorld();
    const start = vec().set(player.x, player.y + 1.25, player.z);
    const ray = this.ray;
    ray.setFromCamera({ x: 0, y: 0 }, camera);
    ray.near = .05;
    ray.far = camera.position.distanceTo(start) + WEB_RANGE;
    const roots = this.scenery.concat(moving);
    let hit = this.trace(roots);
    const end = hit?.point ?? ray.ray.at(ray.far, vec());
    const dir = end.clone().sub(start);
    this.missEnd = start.clone().addScaledVector(dir.clone().normalize(), WEB_RANGE);
    if (dir.dot(ray.ray.direction) < 0 || dir.length() < .55) return null;
    ray.set(start, dir.clone().normalize());
    ray.far = Math.min(dir.length() - .04, WEB_RANGE);
    hit = this.trace(roots) ?? hit;
    if (!hit || hit.point.distanceTo(vec().set(player.x, player.y + 1, player.z)) > WEB_RANGE) return null;

    this.tree = hit.object.userData.trees?.[hit.instanceId];
    let root = hit.object;
    while (root.parent && !moving.includes(root)) root = root.parent;
    this.tracked = moving.includes(root) ? { root, offset: root.worldToLocal(hit.point.clone()) } : null;
    this.checkIn = .09;
    return hit.point;
  }

  follow(player, dt) {
    const target = player.web.point;
    if (this.tracked) {
      const { root, offset } = this.tracked;
      if (!root.visible || !root.parent) return false;
      const pos = root.localToWorld(offset.clone());
      if (pos.distanceToSquared(target) > 9) return false;
      if (pos.distanceTo(vec().set(player.x, player.y + 1, player.z)) > WEB_RANGE + 1) return false;
      target.x = pos.x; target.y = pos.y; target.z = pos.z;
    }
    // Break a snag instead of dragging the player through scenery.
    if ((this.checkIn -= dt) > 0) return true;
    this.checkIn = .09;
    const start = vec().set(player.x, player.y + 1.25, player.z);
    const dir = vec().copy(target).sub(start);
    this.ray.near = .05;
    this.ray.far = dir.length() - .24;
    this.ray.set(start, dir.normalize());
    return !this.trace(this.scenery, this.tree ?? null);
  }
}
