import * as THREE from 'three';
import { WAVE_SPEED, WAVE_WIDTH, waveHeight } from '../shared/combat.js';

// Two crossing ribbons keep the luminous edge visible both from behind
// the climber and from another player's side view.
function ribbon(vertical) {
  const geometry = new THREE.PlaneGeometry(1, 1, 64, 10);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i) * 2 - 1, wake = 1 - uv.getY(i);
    const span = 1 - u * u;
    const z = .12 - .72 * u * u - wake * span * (vertical ? .93 : 1.48);
    const x = vertical ? -.18 * u : WAVE_WIDTH * u;
    const y = vertical ? u * .95 : .21 * u + .26 * u * u - .23 * wake;
    position.setXYZ(i, x, y, z);
  }
  return geometry;
}

const material = () => new THREE.ShaderMaterial({
  uniforms: { progress: { value: 0 }, opacity: { value: 1 } },
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  side: THREE.DoubleSide, toneMapped: false,
  vertexShader: `varying vec2 v;
    void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `varying vec2 v;
    uniform float progress, opacity;
    void main(){
      float x=2.*v.x-1., y=1.-v.y;
      float flow=sin(x*17.+progress*3.)*.07+sin(x*42.-progress*5.)*.03;
      float core=exp(-abs(y-.082)*42.);
      float filament=exp(-abs(y-.32-flow)*65.);
      float spray=pow(max(0.,sin(x*103.+progress*2.)),10.);
      float mask=(1.-smoothstep(.65,1.,abs(x)))*smoothstep(0.,.07,y);
      vec3 c=vec3(.018,.31,1.8)*exp(-y*4.)+vec3(1.5,3.,4.)*core
        +vec3(.08,1.,1.7)*filament+vec3(.06,.52,1.)*spray*y;
      gl_FragColor=vec4(c,opacity*mask*(1.-smoothstep(.38,1.,y)));
    }`,
});

export class Waves {
  constructor(scene) {
    this.scene = scene;
    this.geometry = [ribbon(false), ribbon(true)];
    this.pool = [];
  }

  emit({ path, distance }) {
    let wave = this.pool.find(w => !w.group.visible);
    if (!wave) {
      const group = new THREE.Group(), glow = material();
      for (const geometry of this.geometry) group.add(new THREE.Mesh(geometry, glow));
      this.scene.add(group);
      wave = { group, glow };
      this.pool.push(wave);
    }
    wave.path = path;
    wave.distance = distance;
    wave.fresh = true;
    wave.ended = false;
    wave.group.visible = true;
    wave.group.rotation.y = Math.atan2(path.dx, path.dz);
  }

  update(dt, enabled, sparks) {
    for (const w of this.pool) {
      const { group, glow, path } = w;
      if (!group.visible) continue;
      if (!enabled) { group.visible = false; continue; }
      if (!w.fresh) w.distance += WAVE_SPEED * dt;
      w.fresh = false;
      const d = Math.min(w.distance, path.range);
      group.position.set(path.x + d * path.dx, waveHeight(path, d), path.z + d * path.dz);
      const end = w.distance - path.range;
      if (end >= 0 && !w.ended) {
        const { x, y, z } = group.position;
        sparks.burst(x, y, z, 16, 2.1, [.22, .85, 1], .55);
      }
      w.ended = end >= 0;
      glow.uniforms.progress.value = d;
      glow.uniforms.opacity.value = 1 - THREE.MathUtils.smoothstep(end, 0, 1.45);
      group.scale.setScalar(.62 + .38 * THREE.MathUtils.smoothstep(d, 1, 2.5));
      if (end >= 1.45) group.visible = false;
    }
  }
}
