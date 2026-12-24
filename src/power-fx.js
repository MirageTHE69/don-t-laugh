import * as THREE from 'three';
import { CHARGE_MS, CONTACT, FOLLOW, swingStart } from '../shared/combat.js';

const smooth = THREE.MathUtils.smoothstep;
const glow = color => new THREE.MeshBasicMaterial({
  color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  side: THREE.DoubleSide, toneMapped: false,
});

// A curved sheet in the overhead cut's plane. UV.x follows the sword tip,
// UV.y runs outwards from the soft inner wake to the white-hot edge.
function crescent() {
  const geometry = new THREE.PlaneGeometry(1, 1, 80, 8);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    const angle = -.17 + 2.49 * u;
    const r = 1.42 - (1 - v) * .68 * Math.sin(Math.PI * u);
    position.setXYZ(i, -.24 + .24 * u + .12 * Math.sin(u * Math.PI),
      1.02 + r * Math.cos(angle), .27 + r * Math.sin(angle));
  }
  const material = new THREE.ShaderMaterial({
    uniforms: { head: { value: 0 }, fade: { value: 0 } },
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `varying vec2 v;
      void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 v;
      uniform float head,fade;
      void main(){
        float age=head-v.x;
        float wave=sin(32.*v.x-9.*head)+.4*sin(66.*v.x+6.*head);
        float y=v.y+.055*wave*(1.-v.y);
        float edge=exp(-pow(abs(y-.87)*19.,2.));
        float foam=exp(-abs(y-.58-.09*wave)*55.);
        float tail=smoothstep(0.,.045,age)*(1.-smoothstep(.22,1.08,age));
        vec3 light=vec3(.015,.32,1.7)*smoothstep(.04,.87,y)
          +vec3(.04,.9,1.4)*foam +vec3(2.,3.,3.)*edge;
        gl_FragColor=vec4(light,fade*tail*(1.-smoothstep(.94,1.,y)));
      }`,
  });
  return new THREE.Mesh(geometry, material);
}

export class PowerFX {
  constructor(frame, sword) {
    this.arc = crescent();
    this.ring = new THREE.Mesh(new THREE.RingGeometry(.945, 1, 72), glow(0x62efff));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.set(-.07, .12, 1.25);
    this.coils = new THREE.Group();
    for (let j = 0; j < 3; j++) {
      const points = Array.from({ length: 49 }, (_, i) => {
        const u = i / 48, a = u * 8 + j * Math.PI * 2 / 3, r = .045 + .1 * Math.sin(u * Math.PI);
        return new THREE.Vector3(r * Math.sin(a), .12 + .74 * u, r * Math.cos(a));
      });
      const path = new THREE.CatmullRomCurve3(points);
      this.coils.add(new THREE.Mesh(new THREE.TubeGeometry(path, 48, j ? .007 : .013, 5), glow(j ? 0x248aff : 0x9cffff)));
    }
    this.light = new THREE.PointLight(0x50cfff, 0, 3.4);
    this.light.position.y = .65;
    sword.add(this.coils, this.light);
    frame.add(this.arc, this.ring);
    this.update(0, -1);
  }

  update(charge, t) {
    const { arc, ring, coils, light } = this;
    const active = t >= 0 && t < .72;
    const strength = active ? 1 - smooth(t, .27, .55) : charge;
    coils.visible = strength > 0;
    coils.rotation.y = (active ? CHARGE_MS / 1000 + t - swingStart(2) : charge * CHARGE_MS / 1000) * 12;
    for (const coil of coils.children) coil.material.opacity = strength;
    light.intensity = strength ** 2 * (active ? 6 : 2.4);
    arc.visible = active && t >= CONTACT && t < .67;
    if (arc.visible) {
      arc.material.uniforms.head.value = smooth(t, CONTACT, FOLLOW) * 1.06 + Math.max(0, t - FOLLOW) * 2;
      arc.material.uniforms.fade.value = 1 - smooth(t, FOLLOW, .67);
    }
    ring.visible = active && t > .32;
    if (ring.visible) {
      const age = (t - .32) / .4;
      ring.scale.setScalar(.12 + 1.8 * (1 - (1 - age) ** 2));
      ring.material.opacity = (1 - age) ** 2;
    }
  }

  dispose() {
    for (const mesh of [this.arc, this.ring, ...this.coils.children]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for (const o of [this.arc, this.ring, this.coils, this.light]) o.removeFromParent();
    this.light.dispose();
  }
}
