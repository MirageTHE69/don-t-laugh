import * as THREE from 'three';
import { noise } from '../shared/world.js';

// Tiling noise used to give every surface grain and small bumps.
const N = 256, px = new Uint8Array(N * N * 4);
const tile = (x, y, f, o) => { // seamless: blends four shifted copies
  const u = x / N, v = y / N, n = (a, b) => noise(a * f + o, b * f + o * 1.7);
  return n(u, v) * (1 - u) * (1 - v) + n(u - 1, v) * u * (1 - v) + n(u, v - 1) * (1 - u) * v + n(u - 1, v - 1) * u * v;
};
const height = new Float32Array(N * N), fine = new Float32Array(N * N);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = y * N + x; height[k] = tile(x, y, 8, 3) * 0.56 + tile(x, y, 19, 50) * 0.27 + tile(x, y, 43, 90) * 0.17; fine[k] = tile(x, y, 25, 33) * 0.55 + tile(x, y, 61, 140) * 0.45; }
// red: height, green: finer noise, blue and alpha: the slope of the height, for smooth bumps
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = y * N + x, q = k * 4, at = (a, b) => height[((b + N) % N) * N + ((a + N) % N)]; px[q] = 255 * height[k]; px[q + 1] = 255 * fine[k]; px[q + 2] = 127.5 + Math.max(-127, Math.min(127, (at(x + 1, y) - at(x - 1, y)) * 1000)); px[q + 3] = 127.5 + Math.max(-127, Math.min(127, (at(x, y + 1) - at(x, y - 1)) * 1000)); }
export const noiseTex = new THREE.DataTexture(px, N, N); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter; noiseTex.generateMipmaps = true; noiseTex.anisotropy = 2; noiseTex.needsUpdate = true;
export const uTime = { value: 0 }, uWind = { value: 0 };

const f = (n) => Number(n).toFixed(4);
// A soft, matte material with real surface detail. space: 'world' for scenery, 'local' for things that move.
export function rich(color, o = {}) {
  const { bump = 0.5, scale = 0.45, grain = 0.3, snow = 0, space = 'world', rim = 0, streak = 1, sway = 0, sharp = false, lite = false, code = '', head = '', vhead = '', vcode = '', ...rest } = o;
  const m = new THREE.MeshLambertMaterial({ color, ...rest });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNoise = { value: noiseTex }; s.uniforms.uTime = uTime; s.uniforms.uWind = uWind;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN; uniform float uTime; uniform float uWind; ${vhead}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        mat4 dm = modelMatrix;
        #ifdef USE_INSTANCING
        dm = modelMatrix * instanceMatrix;
        #endif
        ${sway ? `{ vec3 o0 = dm[3].xyz; float w = uTime * 1.7 + o0.x * .35 + o0.z * .27; float k = pow(max(position.y, 0.), 1.4) * ${f(sway)}; transformed.x += (sin(w) + sin(w * 2.3) * .4 + uWind * 3.) * k; transformed.z += cos(w * .8) * k * .6; }` : ''}
        ${vcode}
        vWP = ${space === 'world' ? '(dm * vec4(transformed, 1.)).xyz' : 'position * 1.0'};
        vWN = ${space === 'world' ? 'normalize(mat3(dm) * normal)' : 'normal'};`);
    if (lite) return; // tiny things: plain colour, only the swaying
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN; uniform sampler2D uNoise; uniform float uTime;
      vec4 tri(vec3 p, vec3 w, out vec3 g) { vec4 a = texture2D(uNoise, p.zy) * w.x, b = texture2D(uNoise, p.xz) * w.y, c = texture2D(uNoise, p.xy) * w.z; g = vec3(b.b + c.b, a.a + c.a, a.b + b.a) - .5 * vec3(w.y + w.z, w.x + w.z, w.x + w.y); return a + b + c; }
      // One look-up instead of three: only the side that faces you most.
      vec4 one(vec3 p, vec3 w, out vec3 g) { vec3 dx = dFdx(p), dy = dFdy(p); vec4 a; if (w.y > w.x && w.y > w.z) { a = textureGrad(uNoise, p.xz, dx.xz, dy.xz); g = vec3(a.b - .5, 0., a.a - .5); } else if (w.x > w.z) { a = textureGrad(uNoise, p.zy, dx.zy, dy.zy); g = vec3(0., a.a - .5, a.b - .5); } else { a = textureGrad(uNoise, p.xy, dx.xy, dy.xy); g = vec3(a.b - .5, a.a - .5, 0.); } return a; } ${head}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 wn = normalize(vWN), tw = pow(abs(${sharp ? 'normalize(cross(dFdx(vWP), dFdy(vWP)) + wn * 1e-7)' : 'wn'}), vec3(${sharp ? '3.' : '5.'})); tw /= tw.x + tw.y + tw.z;
        vec3 q = vWP * ${f(scale)}; q.y *= ${f(streak)};
        vec3 g1, g2; vec4 n1 = ${sharp || space === 'local' ? 'tri' : 'one'}(q, tw, g1), n2 = one(q * 3.7 + .31, tw, g2); n1.b = n1.g; n2.b = n2.g; float hgt = n1.r * .6 + n2.r * .4; float bumpK = ${f(bump)}, grainK = ${f(grain)};
        ${code}
        diffuseColor.rgb *= 1. + (hgt - .5) * 2. * grainK;
        ${snow ? `float sn = smoothstep(.42, .66, wn.y + (n1.b - .5) * .7) * ${f(snow)}; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .5, .6) * (.92 + n2.g * .16), sn);` : ''}
        ${space === 'world' ? `vec3 G = g1 + g2 * .6 * smoothstep(26., 6., vViewPosition.z); G -= wn * dot(G, wn); normal = normalize(normal - mat3(viewMatrix) * G * bumpK * 2.3);`
    : `vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection; float hh = hgt * bumpK * .07 / ${f(scale)}; vec3 gr = sign(det) * (dFdx(hh) * r1 + dFdy(hh) * r2); normal = normalize(abs(det) * normal - gr);`}
        ${rim ? `totalEmissiveRadiance += vec3(.42, .58, .8) * pow(1. - max(dot(normal, normalize(vViewPosition)), 0.), 3.2) * ${f(rim)} * (.35 + .65 * max(wn.y, 0.));` : ''}
      }`);
  };
  m.customProgramCacheKey = () => JSON.stringify([bump, scale, grain, snow, space, rim, streak, sway, sharp, lite, code, head, vhead, vcode]);
  return m;
}
