// What the ground looks like: morning stone for Level 2, moonlit stone for Level 1. Both use the same layered rock.
import * as THREE from 'three';
import { rich } from './material.js';

const INFO = { vhead: 'attribute vec2 info; varying vec2 vInfo;', vcode: 'vInfo = info;', head: 'varying vec2 vInfo;' };

export const stone = () => rich('#ffffff', {
  bump: 0.62, scale: 0.34, streak: 1.5, grain: 0.34, ...INFO,
  code: `
    vec4 big = texture2D(uNoise, vWP.xz * .017 + vec2(vWP.y * .011, 0.)), mid = texture2D(uNoise, vec2(vWP.x + vWP.z, vWP.y * 2.6) * .045);
    float alt = vWP.y + (big.g - .5) * 46., pines = smoothstep(66., 92., alt) * (1. - smoothstep(158., 186., alt)), quarry = smoothstep(150., 176., alt) * (1. - smoothstep(236., 258., alt)), ice = smoothstep(236., 262., alt) * (1. - smoothstep(322., 342., alt)), teeth = smoothstep(318., 342., alt), cold = smoothstep(226., 262., alt);
    float bed = vWP.y * .19 + big.r * 1.6 + mid.r * .5, band = abs(fract(bed) - .5) * 2.;
    vec3 rock = mix(vec3(.245, .205, .215), vec3(.43, .315, .235), smoothstep(.25, .8, band));
    rock = mix(rock, mix(vec3(.20, .195, .185), vec3(.335, .30, .245), smoothstep(.25, .8, band)), pines);
    rock = mix(rock, mix(vec3(.34, .215, .16), vec3(.56, .40, .27), smoothstep(.25, .8, band)), quarry);
    rock = mix(rock, vec3(.15, .145, .185), smoothstep(.5, .72, mid.g) * .55);
    rock = mix(rock, mix(vec3(.13, .115, .165), vec3(.235, .205, .26), smoothstep(.25, .8, band)), teeth);
    // Fine cracks that run along the layers, and a few deep ones that cross them.
    float line = texture2D(uNoise, vec2((vWP.x - vWP.z) * .02, bed * .6)).g, crack = texture2D(uNoise, vec2((vWP.x + vWP.z) * .07, vWP.y * .02)).g;
    rock *= 1. - .13 * smoothstep(.09, .0, abs(line - .5)) * (1. - abs(wn.y)) - .12 * smoothstep(.06, .0, abs(crack - .5)) * (1. - abs(wn.y));
    rock = mix(rock, vec3(.47, .27, .17), smoothstep(.56, .74, big.r) * .5 * (1. - cold) * (1. - pines));
    float frozen = ice * smoothstep(.36, .56, big.r * .5 + mid.r * .5 + (.35 - abs(wn.y)) * .2);
    rock = mix(rock, mix(vec3(.13, .30, .43), vec3(.40, .62, .74), smoothstep(.3, .8, band * .5 + n1.g * .6)), frozen * .85);
    float up = wn.y + (hgt - .5) * .3;
    rock = mix(rock, vec3(.155, .2, .075), smoothstep(.12, .5, up) * smoothstep(.42, .62, big.g + n1.g * .25 - .08) * .75 * (1. - cold) * (1. - quarry * .8));
    vec3 snowy = mix(vec3(.52, .60, .72), vec3(.80, .85, .92), n1.g * .6 + n2.g * .4), shelf = mix(vec3(.5, .43, .25), vec3(.33, .34, .12), smoothstep(.4, .62, big.g + (n1.g - .5) * .5));
    shelf = mix(shelf, vec3(.60, .47, .33), quarry); shelf = mix(shelf, snowy, cold);
    rock = mix(rock, shelf, smoothstep(.5, .74, up));                                       // you can stand here: lighter
    rock += vec3(.10, .075, .05) * smoothstep(.62, .8, hgt);                                // worn edges
    vec3 meadow = mix(vec3(.15, .2, .06), vec3(.3, .29, .1), smoothstep(.35, .65, big.r + (n1.r - .5) * .5));
    meadow = mix(meadow, mix(vec3(.105, .125, .055), vec3(.21, .155, .085), smoothstep(.35, .65, n1.r)), pines);
    meadow = mix(meadow, mix(vec3(.33, .245, .175), vec3(.50, .38, .27), n1.g), quarry);
    meadow = mix(meadow, vec3(.24, .165, .105), smoothstep(.82, .6, wn.y + (hgt - .5) * .2) * (1. - quarry)); meadow = mix(meadow, snowy, cold * smoothstep(.5, .68, wn.y + (hgt - .5) * .3));
    vec2 lk = vWP.xz - vec2(-170., -45.); float lake = (1. - smoothstep(43., 46., length(lk) + (n1.r - .5) * 5.)) * (1. - smoothstep(-1.7, -1.2, vWP.y));
    float vein = smoothstep(.03, .0, abs(texture2D(uNoise, vWP.xz * .06).g - .5)) + smoothstep(.02, .0, abs(texture2D(uNoise, vWP.zx * .021).r - .5));
    meadow = mix(meadow, mix(vec3(.18, .36, .44), vec3(.36, .53, .58), big.r) + vein * .16, lake); bumpK *= 1. - lake * .85;
    float soil = smoothstep(.35, .65, vInfo.y + (hgt - .5) * .5);
    diffuseColor.rgb = mix(rock, meadow, soil); bumpK *= mix(1., .55, soil);
    vec3 vv = normalize(vViewPosition); totalEmissiveRadiance += vec3(.05, .13, .18) * frozen * (.3 + pow(1. - max(dot(normal, vv), 0.), 3.)) * vInfo.x;
    float open = vInfo.x; diffuseColor.rgb *= mix(vec3(.10, .115, .17), vec3(1.), smoothstep(.02, .95, open));`,
});

// Level 1 by moonlight. mk: path or cave floor, shade, slippery ice. ao: how open the place is.
export const night = (mk, ao, more = {}) => rich('#ffffff', { bump: 0.85, scale: 0.32, grain: 0.3, streak: 1.3, rim: 0.14, ...more, code: `
    vec3 mk = ${mk}; float p = 90. - vWP.z, ao = ${ao}; float big = texture2D(uNoise, vWP.xz * .035).r, fine = n2.r;
    float steep = 1. - smoothstep(.5, .74, wn.y + (n1.g - .5) * .3);
    float cave = smoothstep(124., 128., p) * (1. - smoothstep(171., 175., p)), ridge = smoothstep(180., 185., p) * (1. - smoothstep(212., 217., p));
    vec3 grass = mix(vec3(.055, .075, .042), vec3(.125, .125, .068), big * .7 + fine * .5); grass = mix(grass, vec3(.05, .072, .058), smoothstep(56., 66., p));
    vec3 dirt = mix(vec3(.10, .075, .054), vec3(.19, .15, .11), fine); vec3 ground = mix(grass, dirt, smoothstep(.25, .75, mk.r + (n1.r - .5) * .9));
    vec3 snowc = mix(vec3(.25, .33, .44), vec3(.39, .46, .55), fine);
    float sn = smoothstep(.4, .62, big * .55 + n1.r * .45 + (p - 104.) / 62. - ridge * .22 + (.8 - mk.g) * .4); ground = mix(ground, snowc, sn * (1. - cave * .8));
    vec4 mid = texture2D(uNoise, vec2(vWP.x + vWP.z, vWP.y * 2.6) * .05); float bed = vWP.y * .23 + big * 1.3 + mid.r * .5, band = abs(fract(bed) - .5) * 2.;
    vec3 rock = mix(vec3(.082, .085, .106), vec3(.235, .215, .205), smoothstep(.2, .85, band)); rock = mix(rock, vec3(.062, .066, .09), smoothstep(.5, .72, mid.g) * .6); rock = mix(rock, vec3(.16, .125, .175), ridge * .55);
    float line = texture2D(uNoise, vec2((vWP.x - vWP.z) * .02, bed * .6)).g, crack = smoothstep(.055, .0, abs(texture2D(uNoise, vec2((vWP.x + vWP.z) * .07, vWP.y * .02)).g - .5)); rock *= 1. - .3 * smoothstep(.09, .0, abs(line - .5)) - .28 * crack;
    rock += vec3(.05, .052, .058) * smoothstep(.6, .8, hgt);
    rock = mix(rock, snowc, smoothstep(.5, .75, n1.g + wn.y * .8 - .15) * smoothstep(95., 130., p) * .8);
    vec3 icew = mix(vec3(.05, .15, .25), vec3(.18, .38, .50), n1.r * .8 + band * .25) * (1. - crack * .4); rock = mix(rock, icew, cave);
    vec3 cfl = mix(vec3(.10, .17, .25), vec3(.22, .32, .42), fine); ground = mix(ground, cfl, cave * smoothstep(127., 130., p) * (1. - smoothstep(158., 166., p)));
    float slick = smoothstep(.45, .7, mk.b + (n1.r - .5) * .3); ground = mix(ground, vec3(.10, .34, .44) * (.8 + n1.b * .5), slick); bumpK *= 1. - slick * .85;
    vec3 vv = normalize(vViewPosition); float fr = pow(1. - max(dot(normal, vv), 0.), 3.); totalEmissiveRadiance += (vec3(.05, .16, .2) * slick * (1. - steep) + vec3(.02, .07, .11) * cave * steep) * (.25 + fr * 1.6);
    diffuseColor.rgb = mix(ground, rock, steep) * mix(.42, 1., mk.g) * mix(vec3(.2, .22, .3), vec3(1.), smoothstep(.05, .9, ao)); bumpK *= mix(.55, 1.15, steep); hgt = mix(hgt, hgt - crack * .25, steep);
    float gl = step(.80, texture2D(uNoise, vWP.xz * 2.7).g) * sn * (1. - steep) * step(vViewPosition.z, 14.); totalEmissiveRadiance += vec3(.35, .45, .6) * gl * (.5 + .5 * sin(uTime * 2. + vWP.x * 9.));` });
// The same, for land pieces: the marks come from a picture of the whole mountain.
export function nightRock(marks, at) {
  const m = night('texture2D(uMarks, (vWP.xz - uMarksAt.xy) / uMarksAt.zw).rgb', 'vInfo.x', { ...INFO, head: 'varying vec2 vInfo; uniform sampler2D uMarks; uniform vec4 uMarksAt;' });
  return also(m, { uMarks: { value: marks }, uMarksAt: { value: new THREE.Vector4(...at) } }, '');
}

// Add uniforms, and shader code at the start of every pixel.
export function also(m, uniforms, start, key = 'x') {
  const was = m.onBeforeCompile, name = m.customProgramCacheKey;
  m.onBeforeCompile = (s, r) => { was(s, r); Object.assign(s.uniforms, uniforms); if (start) s.fragmentShader = s.fragmentShader.replace('void main() {', `${start}`); };
  m.customProgramCacheKey = () => name() + key; return m;
}
// Far away there is only a simple version of the land. It steps aside wherever the real rock is loaded.
export const steppingAside = (m, cols) => also(m, cols, 'uniform sampler2D uCols; uniform vec3 uColsAt; void main() { if (texture2D(uCols, (vWP.xz - uColsAt.xy) / uColsAt.z).r > .5) discard;', 'aside');
