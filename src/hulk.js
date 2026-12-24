import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { ground } from '../shared/ground.js';
import { PUNCH_TIME, PUNCH_CONTACT, SMASH_RADIUS } from '../shared/combat.js';

let asset;
export function loadHulk() {
  return asset ??= new GLTFLoader().loadAsync(new URL('./assets/hulk.glb', import.meta.url).href)
    .then(gltf => {
      // Compensate for the orange campfire light and retain green in shadow.
      gltf.scene.traverse(o => {
        if (o.material?.name.startsWith('Olive')) {
          o.material.color.setHex(0x659747);
          o.material.emissive.setHex(0x092006);
        }
      });
      return gltf;
    })
    .catch(e => { asset = null; throw e; });
}

// The source actions begin at Blender frame 1. Physics owns the world-space
// trajectory, so the game export retains hip motion but strips root travel.
export class HulkMotion {
  constructor(gltf) {
    this.model = clone(gltf.scene);
    this.model.scale.setScalar(.009);
    this.model.traverse(o => {
      if (!o.isSkinnedMesh) return;
      o.frustumCulled = false;
      o.castShadow = o.receiveShadow = true;
    });
    this.mixer = new T.AnimationMixer(this.model);
    this.actions = {};
    for (const clip of gltf.animations) {
      const action = this.mixer.clipAction(clip);
      action.paused = true;
      this.actions[clip.name] = action;
    }
    // Reuse the clenched fingers from the smash on both hands.
    this.sample('Ground Smash', .5, 0, true);
    this.fists = new Map();
    this.basePose = new Map();
    this.model.traverse(b => {
      if (b.isBone && /^(Index|Middle|Ring|Little|Thumb)/.test(b.name))
        this.fists.set(b, b.quaternion.clone());
    });
    this.mixer.stopAllAction();
    this.current = null;
    this.grip = this.air = this.landing = 0;
  }

  sample(name, fraction, dt, snap = false) {
    const action = this.actions[name];
    if (this.current !== name) {
      if (snap) this.mixer.stopAllAction();
      else this.actions[this.current]?.fadeOut(.1);
      action.reset().play();
      if (this.current && !snap) action.fadeIn(.1);
      action.paused = true;
      this.current = name;
    }
    action.time = T.MathUtils.lerp(1/30, action.getClip().duration, T.MathUtils.clamp(fraction,0,1));
    this.mixer.update(dt);
  }

  jab({ hand, time }) {
    const extend = smooth(time,.055,PUNCH_CONTACT);
    const weight = smooth(time,0,.065) * (1-smooth(time,.20,PUNCH_TIME));
    const world = this.model.getWorldQuaternion(new T.Quaternion());
    const save = bone => this.basePose.set(bone,bone.quaternion.clone());
    const bone = name => this.model.getObjectByName(name);
    const chest = bone('Chest');
    save(chest);
    chest.rotateY(hand * (.22-.69*extend) * weight);
    // Aim along each bone's local Y axis in the moving character's frame.
    const aim = (name,x,y,z) => {
      const b = bone(name);
      save(b);
      const target = new T.Vector3(x,y,z).normalize().applyQuaternion(world)
        .applyQuaternion(b.parent.getWorldQuaternion(new T.Quaternion()).invert());
      const axis = new T.Vector3(0,1,0).applyQuaternion(b.quaternion);
      const rotation = new T.Quaternion().setFromUnitVectors(axis,target);
      b.quaternion.slerp(rotation.multiply(b.quaternion),weight);
    };
    for (const side of [1,-1]) {
      const suffix = side === 1 ? 'L' : 'R';
      const reach = side === hand ? extend : 0;
      aim('UpperArm'+suffix, side*(.38-.52*reach), -.9+.46*reach, -.26+1.26*reach);
      aim('Forearm'+suffix, -side*(.52-.43*reach), .54-1.06*reach, 1);
      aim('Hand'+suffix, -side*(.4-.33*reach), .48-1.0*reach, 1);
    }
    for (const [finger,closed] of this.fists) {
      save(finger);
      finger.quaternion.slerp(closed,weight);
    }
  }

  update(p, dt, anim) {
    // Restore mixer inputs even when a paused clip repeats the same frame.
    for (const [bone,q] of this.basePose) bone.quaternion.copy(q);
    this.basePose.clear();
    this.locomotion(p,dt,anim);
    if (p.punch && !p.smashCharge && !p.impact && ['idle','walk','run'].includes(anim))
      this.jab(p.punch);
  }

  locomotion(p, dt, anim) {
    const inAir = anim === 'jump' || anim === 'fall';
    if (!inAir && this.air && !p.impact) this.landing = .22;
    if (!inAir) this.air = 0;
    if (!p.diving) this.dive = 0;
    if (p.impact > 0) {
      const aerial = p.aerialImpact;
      const contact = aerial ? 36/52 : 31/44;
      this.landing = 0;
      return this.sample(aerial ? 'Aerial Smash' : 'Ground Smash', 1-(1-contact)*p.impact, dt, true);
    }
    if (p.smashCharge > 0) return this.sample('Ground Smash', p.smashCharge*31/44, dt);
    if (inAir) {
      this.landing = 0;
      if (p.diving) {
        this.dive = (this.dive || 0) + dt;
        return this.sample('Aerial Smash', Math.min(.664, .49+this.dive*1.35), dt, true);
      }
      this.air += dt;
      return this.sample('Jump', Math.min(.72, .245 + this.air*.44), dt);
    }
    if (['climb','hang','mantle'].includes(anim)) {
      this.landing = 0;
      if (anim !== 'hang') this.grip += dt*T.MathUtils.clamp(p.vel.length()/1.65,.36,1.75);
      return this.sample('Climb',this.grip%1,dt);
    }
    if (this.landing > 0) {
      this.landing -= dt;
      return this.sample('Jump', 1-this.landing, dt);
    }
    if (anim === 'walk' || anim === 'run') {
      return this.sample(anim === 'walk' ? 'Walk' : 'Run', (p.phase/(2*Math.PI))%1, dt);
    }
    // Rest in the first grounded pose with a subtle breath.
    this.sample('Ground Smash', .032+.031*Math.sin(this.mixer.time*2.7), dt);
  }

  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    this.model.traverse(o => o.skeleton?.dispose());
    this.model.removeFromParent();
  }
}

const smooth = T.MathUtils.smoothstep;
const crystal = new T.OctahedronGeometry(1);
const paint = (color, emissive = 0) => new T.MeshStandardMaterial({color, emissive, roughness:.82});
const leaf = paint(0x76c35f,0x10290b);
const lime = paint(0xd3ff79,0x8cfa30);
function joint(parent,x,y,z) {
  const o = new T.Group(); parent.add(o); o.position.set(x,y,z); return o;
}
function part(parent,mat,x,y,z,w,h,d,geo) {
  const o = new T.Mesh(geo,mat); parent.add(o);
  o.position.set(x,y,z); o.scale.set(w,h,d); o.castShadow = o.receiveShadow = true;
  return o;
}


export class Hulk {
  constructor(player, gltf) {
    this.root = joint(player.root,0,0,0);
    this.motion = new HulkMotion(gltf);
    this.root.add(this.motion.model);
    this.amount = 0;
    // A brief mineral glow bridges the two silhouettes in either direction.
    const glow = new T.ShaderMaterial({
      transparent:true, depthWrite:false, blending:T.AdditiveBlending,
      uniforms:{ strength:{value:0} },
      vertexShader: 'varying vec2 v; void main(){v=uv*2.-1.;vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);p.xy+=v*vec2(2.3,2.6);gl_Position=projectionMatrix*p;}',
      fragmentShader: 'varying vec2 v;uniform float strength;void main(){float f=max(0.,1.-dot(v,v));gl_FragColor=vec4(.42,1.,.15,strength*f*f);}'
    });
    this.glow=new T.Mesh(new T.PlaneGeometry(),glow);
    this.glow.position.y=1.68;
    this.root.add(this.glow);
    this.shards=Array.from({length:14},(_,i)=>part(this.root,i%2?lime:leaf,0,0,0,.08,.25,.08,crystal));
  }

  dispose() { this.motion.dispose(); this.root.removeFromParent(); this.glow.geometry.dispose(); this.glow.material.dispose(); }

  update(p,t,dt,anim) {
    const a = this.amount = T.MathUtils.clamp(this.amount + (p.giant ? 1 : -1)*dt/.85,0,1);
    const pulse = Math.sin(Math.PI*a), growth = smooth(a,0,1);
    this.root.visible = a>0;
    const flash = Math.exp(-(((a-.52)/.115)**2));
    this.glow.visible=flash>.01;
    this.glow.material.uniforms.strength.value=flash*1.65;
    p.frame.visible = a<.52;
    p.frame.scale.setScalar(1+.52*smooth(a,0,.55));
    if (p.tag) p.tag.position.y=2.25+growth*1.8;
    if (p.punch && (!p.giant || (p.punch.time += dt) >= PUNCH_TIME)) p.punch = null;
    if (!a) return;
    this.root.scale.setScalar(.48+.52*growth+.055*Math.sin(growth*Math.PI*2));
    this.shards.forEach((o,i)=>{
      const angle=i*2.4+t*4;
      o.position.set(Math.sin(angle)*1.7,(i/14+a)%1*3.9,Math.cos(angle)*1.7);
      o.scale.set(.12*pulse,.42*pulse,.12*pulse);
      o.rotation.z=Math.cos(angle)*.6;
    });

    this.root.position.copy(p.frame.position).multiplyScalar(1.75);
    this.root.quaternion.copy(p.frame.quaternion);
    this.motion.model.visible = a>=.52;
    if (this.motion.model.visible) this.motion.update(p,dt,anim);
  }
}

const soil=paint(0x685246), rim=paint(0x9b8a6c);
const slab=new T.DodecahedronGeometry(1);
export class Quakes {
  constructor(scene) { this.scene=scene; this.active=[]; }
  emit({x,y,z,radius=SMASH_RADIUS,power=0}) {
    const root=joint(this.scene,x,y,z);
    for(let ring=1;ring<=5;ring++) {
      const d=ring*radius/5;
      for(let i=0;i<ring*8;i++) {
        const angle=i*Math.PI/(4*ring)+ring;
        const dx=Math.sin(angle)*d,dz=Math.cos(angle)*d;
        const floor=ground.heightAt(x+dx,z+dz,y)-y;
        if (Math.abs(floor)>3) continue;
        const o=part(root,i%3?soil:rim,dx,floor,dz,.65*radius/SMASH_RADIUS,.8,.73*radius/SMASH_RADIUS,slab);
        o.rotation.set(.24,angle,i*.66);
        o.userData={floor,delay:ring*.058,height:.59+power*.36+Math.sin(i*7)*.16};
        part(o,lime,0,.82,0,.76,.08,.13,crystal);
      }
    }
    this.active.push({root,time:0});
  }
  update(dt,playing) {
    this.active=this.active.filter(q=>{
      q.time+=dt;
      if (!playing || q.time>1.12) {q.root.removeFromParent();return false;}
      for(const o of q.root.children) {
        const {floor,delay,height}=o.userData;
        const t=q.time-delay;
        o.visible=t>0 && t<.8;
        if(o.visible) o.position.y=floor-.84+height*1.6*smooth(t,0,.14)*(1-smooth(t,.23,.8));
      }
      return true;
    });
  }
}
