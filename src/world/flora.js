// Everything that grows, and the rocks between: soft rounded crowns on simple trunks. Each kind is one small model
// drawn many times. A plant appears once its part of the island is back, and more come as a home is cared for.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { MUD, groundAt, surfaceAt, BOUNDS, ISLES, PEAKS, POOLS, RIVER, SITES, STEPS, isSandy, landDistance, noise, openGround, polygonDistance, poolDistance, poolsOf, randomFrom, regionOf, riverDistance, siteAt, siteFloor, stepAt, terraces, trailAt } from './geo.js';
import { REGION_COUNT, world } from './land.js';

const TAU = Math.PI * 2, { sin, cos, max, min, hypot } = Math, V = (x, y, z) => new THREE.Vector3(x, y, z);

// A small modelling kit: parts are joined into one geometry with a colour and a bend weight for every point.
class Sprout {
  // `fine` 2 is for close by, 1 for the middle distance, 0 for far away.
  constructor(fine = 2) { this.fine = fine; this.position = []; this.normal = []; this.color = []; this.bend = []; }
  add(geometry, color, { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1], shade = 0, sway = 1 } = {}) {
    let g = geometry.index ? geometry.toNonIndexed() : geometry.clone(); g.applyMatrix4(new THREE.Matrix4().compose(V(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), V(...size)));
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), low = new THREE.Color(color).multiplyScalar(1 - shade), high = new THREE.Color(color), box = new THREE.Box3().setFromBufferAttribute(p), tone = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); this.position.push(p.getX(i), y, p.getZ(i)); this.normal.push(n.getX(i), n.getY(i), n.getZ(i)); tone.copy(low).lerp(high, (y - box.min.y) / (box.max.y - box.min.y || 1)); this.color.push(tone.r, tone.g, tone.b); this.bend.push(max(0, y) * sway); }
    return this;
  }
  // A soft lump, a little uneven so no two sides are the same.
  puff(at, size, color, { detail = 2, lump = .10, seed = 1, shade = .16, sway = 1, flat = 0 } = {}) {
    const g = new THREE.IcosahedronGeometry(1, max(0, detail - (2 - this.fine))), p = g.getAttribute('position'), radius = Array.isArray(size) ? size : [size, size, size];
    for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)).normalize(), r = 1 + lump * (sin(v.x * 4.1 + seed) * cos(v.y * 3.7 - seed * 1.7) + sin(v.z * 4.6 + seed * 2.3) * .6); v.multiplyScalar(r); if (flat && v.y < -flat) v.y = -flat + (v.y + flat) * .15; p.setXYZ(i, v.x, v.y, v.z); }
    // Smooth normals from the shape itself.
    const n = g.getAttribute('normal'); const sum = new Map(), key = i => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`; for (let i = 0; i < p.count; i += 3) { const [a, b, c] = [0, 1, 2].map(k => V(p.getX(i + k), p.getY(i + k), p.getZ(i + k))), f = b.clone().sub(a).cross(c.sub(a)); for (let k = 0; k < 3; k++) { const q = key(i + k); if (!sum.has(q)) sum.set(q, V(0, 0, 0)); sum.get(q).add(f); } }
    for (let i = 0; i < p.count; i++) { const v = sum.get(key(i)).clone().normalize(); n.setXYZ(i, v.x, v.y, v.z); }
    return this.add(g, color, { at, size: radius, shade, sway });
  }
  stem(from, to, r0, r1, color, sides = 7) {
    const a = V(...from), b = V(...to), g = new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), sides, 1, true), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()), e = new THREE.Euler().setFromQuaternion(q);
    return this.add(g, color, { at: a.lerp(b, .5).toArray(), turn: [e.x, e.y, e.z], shade: .12, sway: .5 });
  }
  // A block of stone with flat faces and a bevelled top.
  slab([x, y, z], r, h, color, turn = 0, lean = 0) { for (const [r0, r1, a, b] of [[1, .94, 0, .84], [.94, .62, .84, 1]]) { const g = new THREE.CylinderGeometry(r * r1, r * r0, h * (b - a), 6, 1).toNonIndexed(); g.computeVertexNormals(); this.add(g, color, { at: [x + lean * h * (a + b) / 2, y + h * (a + b) / 2, z], turn: [0, turn, -lean], shade: b < 1 ? .14 : 0, sway: 0 }); } return this; }
  cone(y, r, h, color, sides = 12) { const g = new THREE.ConeGeometry(r, h, sides, 1); return this.add(g, color, { at: [0, y + h / 2, 0], shade: .22 }); }
  // A long leaf that arches over.
  blade(yaw, long, wide, rise, droop, color, from = [0, 0, 0], tip = null) {
    const n = 4, p = [], c = cos(yaw), s = sin(yaw), edge = i => { const t = i / n, y = rise * sin(t * Math.PI * .5) * (1 - droop * t * t), w = wide * sin(Math.PI * min(1, .18 + t * .82)) * (i === n ? .1 : 1), r = long * t; return [[from[0] + s * r + c * w, from[1] + y, from[2] + c * r - s * w], [from[0] + s * r, from[1] + y + wide * .30, from[2] + c * r], [from[0] + s * r - c * w, from[1] + y, from[2] + c * r + s * w]]; };
    for (let i = 0; i < n; i++) { const [a, m, b] = edge(i), [d, k, e] = edge(i + 1); p.push(a, d, m, m, d, k, m, k, b, b, k, e); }
    const both = [...p, ...Array.from({ length: p.length / 3 }, (_, i) => [p[i * 3], p[i * 3 + 2], p[i * 3 + 1]]).flat()], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(both.flat(), 3)); g.computeVertexNormals(); void tip;
    return this.add(g, color, { shade: .22, sway: 1.3 });
  }
  done(name) { let g = new THREE.BufferGeometry(); for (const [key, size] of [['position', 3], ['normal', 3], ['color', 3], ['bend', 1]]) g.setAttribute(key, new THREE.Float32BufferAttribute(this[key], size)); g = mergeVertices(g, 1e-3); g.computeBoundingSphere(); g.computeBoundingBox(); g.name = name; return g; }
}
let fineness = 2;
const S = () => new Sprout(fineness), BARK = '#8d6a4b', PALE = '#b59a78', DARK = '#6d5140';
const crown = (s, list, color, options = {}) => { list.forEach(([x, y, z, a, b = a * .86, c = a], i) => s.puff([x, y, z], [a, b, c], Array.isArray(color) ? color[i % color.length] : color, { seed: i * 2.1 + 1, ...options })); return s; };

// Where the flying foxes hang: bare ends of branches below the crown of a fig, in its own measure.
export const ROOSTS = [[1.55, 2.30, 1.0], [-1.45, 2.32, 1.05], [.1, 2.16, 1.75], [-2.45, 2.36, .1], [2.45, 2.36, .05]];
export const KINDS = {
  camphor: () => crown(S().stem([0, -.2, 0], [0, 2.3, 0], .34, .22, BARK).stem([0, 1.6, 0], [.8, 2.7, .1], .15, .09, BARK), [[0, 3.6, 0, 1.75], [1.15, 3.0, .35, 1.15], [-1.15, 3.05, -.2, 1.2], [.15, 3.1, 1.0, 1.1], [.1, 4.5, -.2, 1.1]], ['#6db957', '#62ad50', '#78c25d']),
  round: () => crown(S().stem([0, -.2, 0], [0, 1.9, 0], .22, .15, BARK), [[0, 2.9, 0, 1.35, 1.28], [.62, 2.45, .45, .85]], '#7cc45a'),
  cherry: () => crown(S().stem([0, -.2, 0], [.1, 1.8, 0], .22, .14, DARK).stem([.05, 1.3, 0], [-.8, 2.4, .1], .11, .06, DARK), [[.1, 2.9, 0, 1.25, 1.0], [-.95, 2.65, .1, .85, .7], [.95, 2.55, .3, .85, .7], [.05, 3.55, -.2, .8, .65]], ['#f58ba8', '#f9a5bb', '#ee7698']),
  koelreuteria: () => crown(S().stem([0, -.2, 0], [0, 1.9, 0], .22, .15, BARK), [[0, 2.8, 0, 1.4, 1.2], [.9, 2.5, .3, .85, .75], [-.85, 2.55, -.1, .85, .75], [.05, 3.65, .1, .85, .7]], ['#e6a13d', '#d9735a', '#f0bd48', '#d9735a']),
  elaeocarpus: () => crown(S().stem([0, -.2, 0], [0, 2.3, 0], .20, .13, PALE), [[0, 2.5, 0, 1.2, .8], [0, 3.35, 0, 1.0, .75], [0, 4.1, 0, .7, .6]], ['#5aa95c', '#69b664', '#5aa95c']).puff([.75, 2.75, .55], .22, '#e8604c', { detail: 1 }).puff([-.55, 3.55, .55], .18, '#e8604c', { detail: 1 }),
  lagerstroemia: () => crown(S().stem([0, -.2, 0], [.25, 2.3, 0], .20, .12, '#e0c3a2').stem([.1, 1.0, 0], [-.7, 2.5, .15], .12, .07, '#e0c3a2'), [[.35, 3.1, 0, 1.15, .95], [-.85, 2.95, .2, .85, .75], [.9, 2.8, .5, .7, .6]], ['#8cc968', '#9bd274']).puff([.55, 3.95, .35], .28, '#ffffff', { detail: 1 }).puff([-.85, 3.6, .55], .22, '#ffffff', { detail: 1 }),
  fig: () => { const s = S().stem([0, -.2, 0], [0, 2.0, 0], .50, .34, BARK).stem([0, 1.3, 0], [1.4, 2.7, .2], .22, .12, BARK).stem([0, 1.3, 0], [-1.4, 2.7, -.1], .22, .12, BARK); for (const [x, z] of [[.95, .5], [-1.05, .45], [1.6, -.1], [-1.6, .1], [.3, .8]]) s.stem([x, -.1, z], [x * .92, 2.6, z * .8], .05, .06, PALE, 5); for (const [x, y, z] of ROOSTS) { s.stem([x * .25, 2.95, z * .25], [x * .86, y + .12, z * .86], .075, .05, BARK, 6).stem([x * .86, y + .12, z * .86], [x * 1.2, y + .03, z * 1.2], .05, .032, BARK, 6); } crown(s, [[0, 3.3, 0, 1.75, 1.0], [1.5, 3.0, .2, 1.25, .8], [-1.5, 3.05, .1, 1.3, .85], [.1, 3.0, 1.1, 1.1, .7]], ['#5ba552', '#67b159']); for (const [x, y, z] of [[1.0, 2.55, 1.15], [-.7, 2.6, 1.3], [.2, 2.45, 1.75], [1.9, 2.6, .95], [-1.8, 2.65, .95]]) s.puff([x, y, z], .16, '#e2574e', { detail: 1, lump: 0 }); return s; },
  zanthoxylum: () => { const s = S().stem([0, -.2, 0], [.06, 2.5, 0], .17, .11, '#9b8d78').stem([.04, 1.9, 0], [.75, 2.9, .2], .08, .05, '#9b8d78', 6).stem([.04, 1.7, 0], [-.7, 2.8, -.1], .08, .05, '#9b8d78', 6); for (let i = 0; i < 14; i++) { const a = i * 2.4, y = .25 + i * .15; s.puff([.02 + cos(a) * .15, y, sin(a) * .15], [.05, .035, .05], '#6f6150', { detail: 0, sway: .2 }); } crown(s, [[.05, 3.15, 0, .95, .42], [.95, 3.0, .25, .72, .34], [-.9, 2.92, -.1, .74, .34], [.1, 2.85, -.7, .62, .30]], ['#7fae52', '#8fbc5e']); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; s.blade(a, .95, .13, .18, 1.9, i % 2 ? '#9cc668' : '#86b557', [cos(a) * .1 + sin(a) * .85, 2.95 + (i % 3) * .08, cos(a) * .75]); } return s; },
  oak: () => crown(S().stem([0, -.2, 0], [0, 2.0, 0], .30, .20, DARK), [[0, 3.2, 0, 1.5, 1.35], [1.0, 2.7, .3, 1.0], [-.95, 2.75, .1, 1.0], [0, 4.2, 0, .9]], ['#3f9a58', '#4aa662']),
  // A tall clean stem with the crown well above a stag's antlers.
  rubtree: () => crown(S().stem([0, -.2, 0], [.04, 3.5, 0], .24, .17, BARK).stem([.02, 2.9, 0], [.7, 3.9, .1], .10, .06, BARK, 6), [[0, 4.6, 0, 1.45, 1.15], [.95, 4.2, .3, .9, .75], [-.9, 4.25, -.1, .9, .75], [.05, 5.4, 0, .85, .7]], ['#7cc45a', '#70b952']),
  // An old oak with bees in it: the crown sits high, and a comb hangs on either side of the trunk.
  beetree: () => { const s = crown(S().stem([0, -.2, 0], [0, 3.6, 0], .34, .24, DARK), [[0, 4.6, 0, 1.55, 1.3], [1.05, 4.15, .3, 1.0], [-1.0, 4.2, .1, 1.0], [0, 5.5, 0, .9]], ['#3f9a58', '#4aa662']); for (const x of [-1, 1]) { s.puff([x * .40, 1.98, .04], [.20, .34, .24], '#e9ab3e', { detail: 3, lump: .05, sway: 0 }).puff([x * .44, 1.72, .06], [.15, .16, .19], '#f3c25c', { detail: 2, lump: .04, sway: 0 }).puff([x * .57, 1.94, .10], [.045, .06, .06], '#6b3f22', { detail: 1, lump: 0, sway: 0 }); } return s; },
  // A hare's form: a scrape in the grass with tufts leaning over it, open to the front.
  form: () => { const s = S().puff([0, -.02, .1], [1.2, .05, .95], '#d8bd7f', { detail: 2, lump: .05, sway: 0, shade: 0 }); for (let i = 0; i < 26; i++) { const a = Math.PI * (.94 + i / 25 * 1.12), r = 1.22 + (i % 3) * .16; s.blade(a + Math.PI / 2 + (i % 2 ? .3 : -.3), .75 + (i % 4) * .14, .10, .72 + (i % 3) * .12, -.5, i % 2 ? '#b9b65a' : '#cfc36c', [Math.cos(a) * r, 0, Math.sin(a) * r * .85]); } return s; },
  cypress: () => { const s = S().stem([0, -.2, 0], [0, 4.6, 0], .42, .24, '#9a6d50'); [[3.6, 1.45, 2.0], [4.9, 1.15, 1.8], [6.1, .82, 1.6]].forEach(([y, r, h], i) => s.cone(y, r, h, ['#3f8f63', '#489b6c', '#52a876'][i], 14)); return s; },
  fir: () => { const s = S().stem([0, -.2, 0], [0, 1.0, 0], .20, .16, DARK); [[.8, 1.20, 1.6], [1.8, .95, 1.5], [2.75, .68, 1.4]].forEach(([y, r, h], i) => s.cone(y, r, h, ['#3b8560', '#449169', '#4e9d72'][i], 12)); return s; },
  hemlock: () => { const s = S().stem([0, -.2, 0], [.15, 4.0, 0], .30, .14, '#8a6552'); [[.55, 2.3, .1, 1.25], [-.6, 2.9, -.1, 1.15], [.4, 3.5, .1, 1.0], [-.05, 4.15, 0, .85]].forEach(([x, y, z, r], i) => s.puff([x, y, z], [r, r * .34, r * .85], ['#4f9a5b', '#5aa564'][i % 2], { seed: i + 3 })); return s; },
  treefern: () => { const s = S().stem([0, -.2, 0], [.1, 2.6, 0], .20, .15, '#6b4c3a'); for (let i = 0; i < 9; i++) s.blade(i / 9 * TAU, 1.9, .24, .85, 1.15, i % 2 ? '#58b45f' : '#69c06a', [.1, 2.5, 0]); return s; },
  pandanus: () => { const s = S().stem([0, .5, 0], [.05, 1.8, 0], .16, .14, PALE); for (const [x, z] of [[.4, .2], [-.38, .22], [.1, -.42]]) s.stem([x, -.2, z], [0, .8, 0], .06, .08, PALE, 5); for (let i = 0; i < 11; i++) s.blade(i / 11 * TAU + (i % 2) * .2, 1.25, .10, i % 2 ? 1.0 : .55, .9, i % 2 ? '#7fbf6a' : '#6bae5e', [.05, 1.7, 0]); return s.puff([.35, 1.62, .35], .24, '#f2913f', { detail: 1 }); },
  mangrove: () => { const s = S(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; s.stem([cos(a) * .7, -.4, sin(a) * .7], [cos(a) * .12, 1.0, sin(a) * .12], .05, .06, '#8a6a55', 5); } return crown(s.stem([0, .8, 0], [0, 1.4, 0], .14, .10, '#8a6a55'), [[0, 2.0, 0, 1.15, .85], [.75, 1.75, .3, .7, .55], [-.75, 1.75, -.1, .7, .55]], ['#4fa765', '#5cb36f']); },
  bamboo: () => { const s = S(); for (const [x, z, h, l] of [[0, 0, 4.2, .5], [.35, .2, 3.6, .9], [-.35, .15, 3.8, -.7], [.1, -.35, 3.4, .2], [-.2, -.25, 4.0, -.3]]) { s.stem([x, -.2, z], [x + l * .5, h * .85, z], .075, .05, '#8fbf55', 6); s.puff([x + l * .7, h, z], [.55, .75, .5], '#9fd067', { seed: h }); } return s; },
  pittosporum: () => crown(S().stem([0, -.2, 0], [0, .5, 0], .12, .10, BARK, 5), [[0, .95, 0, .85, .70], [.55, .75, .3, .55, .45], [-.55, .75, .1, .58, .46]], ['#6cb95c', '#7ac566']).puff([.2, 1.55, .35], .13, '#fff6d8', { detail: 1 }).puff([-.4, 1.2, .5], .11, '#fff6d8', { detail: 1 }),
  shrub: () => crown(S(), [[0, .45, 0, .62, .52], [.48, .34, .15, .42, .36], [-.42, .34, .2, .42, .36]], ['#79c65f', '#88d06a']),
  berry: () => { const s = crown(S(), [[0, .5, 0, .66, .55], [.45, .36, .2, .44, .38]], '#6fb95d'); for (const [x, y, z] of [[.3, .8, .4], [-.25, .75, .45], [.0, .5, .66], [.62, .5, .45], [-.5, .5, .3]]) s.puff([x, y, z], .085, '#e4483f', { detail: 1, lump: 0 }); return s; },
  alpinia: () => { const s = S(); for (let i = 0; i < 9; i++) s.blade(i * 2.4, .95 + (i % 3) * .12, .17, 1.15 + (i % 2) * .25, .45, i % 2 ? '#5cb75a' : '#73c768'); return s.puff([.25, 1.15, .3], [.13, .22, .13], '#fff4ee', { detail: 1 }).puff([.27, .98, .38], .09, '#f7a04b', { detail: 1 }); },
  fern: () => { const s = S(); for (let i = 0; i < 8; i++) s.blade(i / 8 * TAU, .72, .11, .48, .9, i % 2 ? '#62bb62' : '#7ccb6f'); return s; },
  grass: () => { const s = S(); for (let i = 0; i < 9; i++) s.blade(i * 2.4, .42 + (i % 3) * .1, .045, .62 + (i % 4) * .12, .35, i % 2 ? '#a9cf57' : '#bcd964'); return s; },
  silvergrass: () => { const s = S(); for (let i = 0; i < 10; i++) s.blade(i * 2.4, .65 + (i % 3) * .12, .045, 1.05 + (i % 4) * .15, .45, i % 2 ? '#c4c765' : '#d3d274'); for (const [x, z, h] of [[.12, .05, 1.75], [-.15, .12, 1.6], [.02, -.16, 1.9]]) { s.stem([x * .5, .2, z * .5], [x * 1.6, h - .2, z * 1.6], .018, .014, '#d9c988', 4); s.puff([x * 1.8, h, z * 1.8], [.09, .30, .09], '#fff3df', { detail: 1 }); } return s; },
  cane: () => { const s = S(); for (let i = 0; i < 9; i++) s.blade(i * 2.4, .38, .05, .85 + (i % 3) * .15, .2, i % 2 ? '#b9c35a' : '#cfd06a'); return s; },
  reed: () => { const s = S(); for (let i = 0; i < 8; i++) s.blade(i * 2.4, .3, .035, 1.25 + (i % 3) * .2, .2, i % 2 ? '#8bbf62' : '#9ccb6d'); for (const [x, z] of [[.1, .1], [-.12, .02]]) s.puff([x, 1.5, z], [.055, .2, .055], '#a9754b', { detail: 1 }); return s; },
  flower: () => { const s = S(); for (const [x, z, c, h] of [[0, 0, '#ffffff', .34], [.24, .12, '#ffd95a', .28], [-.2, .16, '#ff9fb4', .30], [.05, -.22, '#ffffff', .26]]) { s.stem([x, 0, z], [x, h, z], .016, .014, '#6fb95d', 4); s.puff([x, h, z], [.085, .055, .085], c, { detail: 1, lump: 0 }); } return s; },
  lily: () => { const s = S(); for (let i = 0; i < 6; i++) s.blade(i, .3, .04, .34, .5, '#6fbd66'); for (const [x, z, h] of [[0, 0, .75], [.16, .1, .58]]) { s.stem([0, 0, 0], [x, h, z], .018, .016, '#6fbd66', 4); s.puff([x + .05, h + .05, z + .08], [.10, .09, .15], '#ffffff', { detail: 1, lump: 0 }); } return s; },
  rock: () => S().puff([0, .32, 0], [.85, .55, .7], '#b9b3a8', { detail: 2, lump: .13, seed: 4, sway: 0, shade: .22 }).puff([.72, .18, .25], [.42, .30, .38], '#a9a398', { detail: 1, lump: .12, seed: 7, sway: 0, shade: .22 }),
  boulder: () => S().puff([0, .75, 0], [1.6, 1.2, 1.3], '#a9a6a2', { lump: .13, seed: 2.4, sway: 0, shade: .25 }).puff([1.35, .4, .5], [.8, .6, .7], '#9c9994', { lump: .12, seed: 8, sway: 0, shade: .25 }),
  marble: () => S().slab([0, -.1, 0], .82, 2.7, '#f3f4f3', .3, .05).slab([1.05, -.1, .25], .62, 1.7, '#dfe6e8', .8, -.06).slab([-.95, -.1, .15], .58, 1.35, '#e9eceb', .1, .08).slab([.35, -.1, .85], .45, .8, '#cfd9dd', .5),
  coralrock: () => S().puff([0, .5, 0], [1.05, .8, .9], '#efe7d4', { lump: .2, seed: 6, sway: 0, shade: .28 }).puff([.7, .3, .4], [.55, .5, .5], '#e2d8c2', { lump: .2, seed: 2, sway: 0, shade: .28 }).puff([.1, 1.15, 0], [.5, .4, .45], '#f7f0e0', { lump: .2, seed: 1, sway: 0 }),
  log: () => S().add(new THREE.CylinderGeometry(.36, .40, 2.6, 12, 1), '#a07650', { at: [0, .34, 0], turn: [0, 0, Math.PI / 2], shade: .2, sway: 0 }).add(new THREE.CylinderGeometry(.27, .27, 2.63, 12, 1), '#e3c08f', { at: [0, .34, 0], turn: [0, 0, Math.PI / 2], sway: 0 }).puff([.3, .68, .05], [.65, .13, .3], '#86c064', { detail: 1, sway: 0 }),
  stump: () => S().stem([0, -.1, 0], [0, .55, 0], .42, .34, '#a07650', 12).add(new THREE.CircleGeometry(.34, 14), '#e3c08f', { at: [0, .551, 0], turn: [-Math.PI / 2, 0, 0], sway: 0 }),
  mound: () => S().puff([0, .1, 0], [1.9, .95, 1.4], '#cf8f5d', { lump: .08, seed: 3, sway: 0, shade: .2, flat: .3 }).puff([.15, .42, 1.12], [.46, .40, .26], '#4a3027', { detail: 2, lump: .02, sway: 0, shade: 0 }),
  anthill: () => S().puff([0, .1, 0], [.62, .62, .58], '#c47f50', { detail: 2, lump: .1, seed: 5, sway: 0, shade: .2 }).puff([.28, .02, .3], [.34, .30, .32], '#d08f5e', { detail: 1, lump: .1, sway: 0 }),
  hive: () => S().puff([0, 0, 0], [.36, .46, .34], '#f0b340', { detail: 2, lump: .04, sway: .1 }).puff([0, -.12, .30], [.10, .09, .06], '#6b3f22', { detail: 1, lump: 0, sway: .1 }),
};
const SOLID = { shrub: .62, berry: .66, beetree: .5, rubtree: .42,  camphor: .55, round: .4, cherry: .4, koelreuteria: .4, elaeocarpus: .4, lagerstroemia: .4, fig: .9, oak: .5, cypress: .62, fir: .7, hemlock: .5, treefern: .4, pandanus: .6, mangrove: .8, bamboo: .7, pittosporum: .85, rock: 1.0, boulder: 1.85, marble: 1.5, coralrock: 1.25, log: 1.35, stump: .5, mound: 1.45, anthill: .75 };
export const solidRadius = kind => SOLID[kind] ?? 0;

// What grows where: `open` between the homes, `home` round the edge of the home, `low` on its floor, and `extra`
// what each milestone brings.
const PLANTING = {
  foothill: { open: ['camphor', 'round', 'round', 'cherry'], home: ['camphor', 'round', 'cherry'], low: ['alpinia', 'flower', 'grass', 'shrub'], extra: ['cherry', 'boulder', 'fig'], rock: 'rock' },
  dune: { open: ['pittosporum', 'round', 'silvergrass'], home: ['pittosporum', 'pandanus', 'silvergrass'], low: ['silvergrass', 'grass', 'grass', 'flower'], extra: ['alpinia', 'silvergrass', 'pandanus'], rock: 'rock' },
  'spoonbill-lagoon': { open: ['round', 'pittosporum', 'silvergrass'], home: ['mangrove', 'mangrove', 'reed'], low: ['reed', 'grass'], extra: ['mangrove', 'reed', 'mangrove'], rock: 'rock' },
  coral: { open: ['fig', 'round', 'camphor'], home: ['fig', 'round', 'pandanus'], low: ['shrub', 'berry', 'fern', 'flower'], extra: ['fig', 'coralrock', 'bamboo'], rock: 'coralrock' },
  'fern-ridge': { open: ['fig', 'elaeocarpus', 'camphor'], home: ['elaeocarpus', 'camphor', 'bamboo'], low: ['alpinia', 'alpinia', 'fern', 'berry'], extra: ['fig', 'berry', 'elaeocarpus'], rock: 'rock' },
  cape: { open: ['pandanus', 'silvergrass', 'round'], home: ['pandanus', 'pittosporum', 'round'], low: ['grass', 'silvergrass', 'flower', 'grass'], extra: ['pandanus', 'coralrock', 'round'], rock: 'coralrock' },
  'log-valley': { open: ['lagerstroemia', 'zanthoxylum', 'round', 'silvergrass'], home: ['zanthoxylum', 'lagerstroemia', 'camphor', 'zanthoxylum'], low: ['fern', 'alpinia', 'grass'], extra: ['lagerstroemia', 'mound', 'bamboo'], rock: 'rock' },
  rift: { open: ['round', 'camphor', 'koelreuteria'], home: ['koelreuteria', 'round', 'bamboo'], low: ['grass', 'silvergrass', 'flower'], extra: ['koelreuteria', 'boulder', 'bamboo'], rock: 'rock' },
  gorge: { open: ['hemlock', 'oak', 'marble'], home: ['oak', 'zanthoxylum', 'hemlock'], low: ['fern', 'lily', 'shrub'], extra: ['marble', 'oak', 'marble'], rock: 'marble' },
  mist: { open: ['cypress', 'cypress', 'treefern'], home: ['cypress', 'cypress', 'treefern'], low: ['fern', 'fern', 'shrub'], extra: ['cypress', 'treefern', 'boulder'], rock: 'boulder' },
  'rain-pool': { open: ['treefern', 'round', 'elaeocarpus'], home: ['treefern', 'elaeocarpus', 'lagerstroemia'], low: ['alpinia', 'fern', 'flower', 'reed'], extra: ['pittosporum', 'lagerstroemia', 'treefern'], rock: 'rock' },
  ridge: { open: ['lagerstroemia', 'round', 'silvergrass'], home: ['lagerstroemia', 'pittosporum', 'zanthoxylum'], low: ['silvergrass', 'grass', 'shrub'], extra: ['pittosporum', 'boulder', 'elaeocarpus'], rock: 'boulder' },
  'spring-creek': { open: ['fir', 'hemlock', 'oak'], home: ['oak', 'fir', 'hemlock'], low: ['fern', 'lily', 'shrub'], extra: ['elaeocarpus', 'boulder', 'cherry'], rock: 'boulder' },
  alpine: { open: ['cane', 'fir', 'cane'], home: ['fir', 'cane', 'cane'], low: ['cane', 'cane', 'lily', 'flower'], extra: ['fir', 'boulder', 'lily'], rock: 'boulder' },
  saddle: { open: ['hemlock', 'fir', 'oak'], home: ['hemlock', 'hemlock', 'fir'], low: ['cane', 'fern', 'shrub', 'lily'], extra: ['hemlock', 'log', 'boulder'], rock: 'rock' },
  'cloud-forest': { open: ['cypress', 'oak', 'hemlock'], home: ['oak', 'cypress', 'camphor', 'zanthoxylum'], low: ['fern', 'shrub', 'berry'], extra: ['camphor', 'boulder', 'oak'], rock: 'boulder' },
  estuary: { open: ['round', 'pittosporum'], home: [], low: [], extra: [], rock: 'rock' },
  grove: { open: ['pandanus', 'round'], home: ['fig', 'fig', 'round'], low: ['fern', 'shrub', 'flower'], extra: ['fig', 'pandanus', 'fig'], rock: 'boulder' },
  'turtle-shore': { open: ['pandanus', 'round'], home: ['pandanus', 'pittosporum'], low: ['grass', 'shrub'], extra: ['pandanus', 'coralrock', 'fig'], rock: 'coralrock' },
  'deep-water': { open: ['round', 'camphor'], home: [], low: [], extra: [], rock: 'rock' },
};

// Fixed things animals use, in the home's own coordinates: [kind, x, z, size, turn].
export const FIXTURES = {
  foothill: [['camphor', -8.5, -5.5, 1.15], ['log', -4, 6.5, 1, .3], ['rock', 12, -3, 1.1]], dune: [['form', -5.5, 1.2, 1.25, .35], ['log', 7, 3.5, .9, -.4]], 'spoonbill-lagoon': [],
  coral: [['fig', -6.5, -5, 1.05], ['coralrock', 5.5, -2.5, 1.5], ['coralrock', 8.2, .5, 1.0]], 'fern-ridge': [['fig', 5.5, -5.5, 1.0], ['log', -5.5, 4.5, 1.15, .5], ['berry', 1.5, 3.8, 1.3]], cape: [['rubtree', -7.5, -3.5, 1.2], ['coralrock', 2.5, -4.8, 1.3]],
  'log-valley': [['mound', -8.0, -4.0, 1.25], ['anthill', 4.5, 1.5, 1.15], ['anthill', 9.2, -3.5, .95], ['log', -1.5, 6.5, 1.1, -.2]], rift: [['koelreuteria', -9, -3.5, 1.2], ['rock', 2, -5, 1.1]],
  gorge: [['marble', -6.5, -4.5, 1.9], ['marble', 5.8, -5.0, 1.6], ['marble', 10, 1.0, 1.1], ['marble', -1.0, 5.5, .8]], mist: [['cypress', -7.5, -2.5, 1.5], ['cypress', 7.0, -3.5, 1.45], ['cypress', 0.5, 5.2, 1.3], ['log', 3.8, 1.2, 1, .6]],
  'rain-pool': [['alpinia', -7.6, 1.5, 1.35], ['rock', 8.6, -2.0, .9], ['log', -2.0, -5.0, .9, .1]], ridge: [['boulder', -7.0, -4.0, 1.15], ['log', 6.5, 2.0, 1.05, .4], ['boulder', 9.0, -5.0, .8]],
  'spring-creek': [], alpine: [['boulder', -8.5, -3.5, 1.05], ['fir', -2.5, -7.0, 1.3]], saddle: [['hemlock', -6.5, -4.5, 1.25], ['log', 4.0, 3.5, 1.25, -.3], ['stump', 8.5, -2.5, 1.2]],
  'cloud-forest': [['beetree', -7.0, -2.6, 1.12], ['boulder', 3.5, -7.0, 1.0], ['log', -3.0, 6.5, 1.3, .2]], grove: [['fig', -4.5, -2.5, 1.35], ['fig', 6.0, -1.5, 1.25]], 'turtle-shore': [['pandanus', -9.0, -6.5, 1.2], ['pandanus', 8.5, -6.8, 1.1]],
};

// While an animal is being photographed, plants that stand between it and the camera bow out of the picture.
const IN_THE_WAY = `float inTheWay() { if (place.w < 0.) return 0.; if (distance(vec2(instanceMatrix[3].x, instanceMatrix[3].z), keep) < .1) return 0.; vec3 root = vec3(instanceMatrix[3]); float size = length(vec3(instanceMatrix[0])), tall = place.w * size; vec2 way = eye.xz - goal.xz; float far = max(length(way), .01), t = dot(root.xz - goal.xz, way) / (far * far), off = length(root.xz - goal.xz - way * t), wide = min(tall * .42, 2.6) + (1. - t) * far * .20; return smoothstep(.38, .62, looking * smoothstep(1.9, 2.7, t * far) * (1. - smoothstep(1.02, 1.25, t)) * (1. - smoothstep(wide * .9, wide * 1.25, off)) * smoothstep(-.4, .3, root.y + tall - mix(goal.y, eye.y, t) + .5)); }`;
// What an animal is busy with is part of the picture and never steps aside.
export const PROPS = new Set(['beetree', 'rubtree', 'mound', 'anthill']);
export const sight = { keep: { value: new THREE.Vector2(1e4, 1e4) }, eye: { value: new THREE.Vector3() }, goal: { value: new THREE.Vector3() }, on: { value: 0 } };
const material = new THREE.MeshLambertMaterial({ vertexColors: true });
material.onBeforeCompile = shader => {
  Object.assign(shader.uniforms, { growth: world.growth, sway: world.time, eye: sight.eye, goal: sight.goal, keep: sight.keep, looking: sight.on });
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute float bend; attribute vec4 place; uniform float growth[${REGION_COUNT}], sway, looking; uniform vec2 keep; uniform vec3 eye, goal;\n${IN_THE_WAY}`)
    .replace('#include <begin_vertex>', `float up = clamp((growth[int(place.x + .5)] - place.y) * 1.6, 0., 1.), pop = up <= 0. ? 0. : 1. + 1.6 * pow(up - 1., 3.) + .6 * pow(up - 1., 2.);
      pop *= 1. - inTheWay(); vec3 transformed = position * max(pop, .0001); float gust = sin(sway * 1.25 + place.z) * .5 + sin(sway * 2.3 + place.z * 1.7) * .25; transformed.x += gust * bend * bend * .0062; transformed.z += gust * bend * bend * .0035;`);
  shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * .10;');
};
export const floraMaterial = material;

// The whole island's planting, the same every time.
// The growth step (see GROWTH_LEVELS in game.js) at which each home's three landmarks come up.
const LANDMARK_RANK = [1, 2, 7], inSummit = (x, z) => surfaceAt(x, z, 1.04) > groundAt(x, z) + .25;
export function plan() {
  let random = randomFrom(77_013); const list = [], free = [], later = [];
  const add = (kind, x, y, z, size, region, rank, extra = {}) => { list.push({ kind, x, y, z, size, turn: extra.turn ?? random() * TAU, region, rank, ...extra }); };
  // Homes first.
  for (const site of Object.values(SITES)) {
    if (site.sea) continue;
    const kit = PLANTING[site.id], fixed = FIXTURES[site.id] ?? [], taken = fixed.map(([kind, x, z, size]) => ({ x, z, r: solidRadius(kind) * size + .8 })), pools = poolsOf(site.id), beach = site.id === 'turtle-shore', lagoon = site.id === 'spoonbill-lagoon', mud = MUD[site.id];
    for (const [kind, x, z, size, turn = 0] of fixed) add(kind, site.x + x, siteFloor(site, site.x + x, site.z + z) - .04, site.z + z, size, site.region, .15, { turn, home: site.id, fixed: true });
    const clear = (x, z, r, edge) => polygonDistance(site.polygon, site.x + x, site.z + z) > edge && pools.every(pool => poolDistance(pool, x, z) > r + .5) && (!mud || poolDistance(mud, x, z) > r + .4) && taken.every(t => hypot(t.x - x, t.z - z) > t.r + r) && !trailAt(site.x + x, site.z + z, 2.2 + r) && (!beach || z < -2.5);
    const place = (kinds, count, { edge, back, rank, sizes = [.85, 1.2] }) => { for (let tries = 0, made = 0; tries < count * 40 && made < count; tries++) {
      const x = (random() * 2 - 1) * site.rx, z = (random() * 2 - 1) * site.rz, kind = kinds[Math.floor(random() * kinds.length)], tall = !['alpinia', 'flower', 'grass', 'shrub', 'silvergrass', 'fern', 'berry', 'reed', 'cane', 'lily', 'rock'].includes(kind), size = sizes[0] + random() * (sizes[1] - sizes[0]), r = solidRadius(kind) * size;
      // Tall things keep to the back and the sides, so the animals stay in view.
      if (back && z > -site.rz * .28 && Math.abs(x) < site.rx * .74 || tall && z > site.rz * .45) continue;
      if (!clear(x, z, max(r, .35), edge) || inSummit(site.x + x, site.z + z)) continue;
      taken.push({ x, z, r: r + (tall ? 1.5 : .35) }); made++; add(kind, site.x + x, siteFloor(site, site.x + x, site.z + z) - .04, site.z + z, size, site.region, typeof rank === 'number' ? rank + random() * .5 : rank(), { home: site.id });
    } };
    place(kit.home, lagoon ? 9 : 8, { edge: 1.2, back: true, rank: .25 });
    place(kit.low, 17, { edge: .8, back: false, rank: .3, sizes: [.8, 1.25] });
    place([kit.rock], 2, { edge: 1.6, back: true, rank: .2, sizes: [.6, .9] });
    kit.extra.forEach((kind, i) => { const low = solidRadius(kind) === 0; place([kind], low ? 7 : ['boulder', 'marble', 'mound', 'log', 'coralrock'].includes(kind) ? 2 : 4, { edge: 1.0, back: !low, rank: LANDMARK_RANK[i] + .15, sizes: [.9, 1.25] }); place(kit.low, 5, { edge: .8, back: false, rank: LANDMARK_RANK[i] + .2 }); });
    // At the levels in between, some of what grows low here, now and then a tree at the back.
    later.push(() => { [3, 4, 5, 6, 8, 9, 10, 11, 12].forEach((rank, k) => { place(kit.low, 4, { edge: .7, back: false, rank: rank + .1, sizes: [.75, 1.15] }); if (k % 2) place(kit.home, 1, { edge: 1.1, back: true, rank: rank + .2, sizes: [.7, .95] }); }); });
  }
  // Then the land between.
  const gap = 4.6;
  for (let z = BOUNDS.z0; z < BOUNDS.z1; z += gap) for (let x = BOUNDS.x0; x < BOUNDS.x1; x += gap) {
    const px = x + random() * gap, pz = z + random() * gap, land = landDistance(px, pz); if (land < 2.2 || siteAt(px, pz, -1.6)) continue;
    const step = stepAt(px, pz), region = regionOf(px, pz), id = Object.keys(SITES)[region], kit = PLANTING[id], dense = noise(px * .06, pz * .06, 90), sandy = step === 0 && isSandy(px, pz);
    if (sandy && land < 5 || random() > (step === 0 ? .50 : .80) * (dense > .42 ? 1 : .35) || riverDistance(px, pz) < 1.6 || trailAt(px, pz, 2.6)) continue;
    if ([[1.1, 0], [-1.1, 0], [0, 1.1], [0, -1.1]].some(([a, b]) => stepAt(px + a, pz + b) !== step)) continue;
    // Nothing tall may stand right in front of a home and hide it.
    if (Object.values(SITES).some(site => !site.sea && Math.abs(px - site.x) < site.rx + 1 && pz > site.z && pz < site.z1 + 9 && STEPS[step] + 4 > site.floor)) { if (random() < .5) add('grass', px, openGround(px, pz) - .03, pz, .9 + random() * .4, region, .5 + random() * .4); continue; }
    if (inSummit(px, pz)) continue;
    const kind = kit.open[Math.floor(random() * kit.open.length)]; add(kind, px, openGround(px, pz) - .05, pz, .8 + random() * .55, region, .2 + random() * .75, { open: true });
  }
  random = randomFrom(90_211); for (const fill of later) fill();
  void ISLES; void POOLS; void RIVER; void free; void terraces;
  return list;
}

const models = new Map();
export function plantGeometry(kind, fine = 2) { const key = `${kind}:${fine}`; if (!models.has(key)) { fineness = fine; models.set(key, KINDS[kind]().done(kind)); fineness = 2; } return models.get(key); }

const SLABS = 12;
export function makeFlora(list = plan()) {
  const group = new THREE.Group(), slots = new Map(), dummy = new THREE.Object3D(), tone = new THREE.Color();
  for (const item of list) { const slab = min(SLABS - 1, max(0, Math.floor((item.x - BOUNDS.x0) / (BOUNDS.x1 - BOUNDS.x0) * SLABS))) * 10 + max(0, min(9, Math.floor((item.z - BOUNDS.z0) / 48))), key = `${item.kind}:${slab}`; if (!slots.has(key)) slots.set(key, []); slots.get(key).push(item); }
  for (const [key, items] of slots) {
    const kind = key.split(':')[0], tall = plantGeometry(kind, 1).boundingBox.max.y, place = new THREE.InstancedBufferAttribute(new Float32Array(items.flatMap(({ region, rank, x, z }) => [region, rank, x * .11 + z * .07, PROPS.has(kind) ? -tall : tall])), 4);
    const levels = [4, 2, 1, 0].map(fine => { const base = plantGeometry(kind, fine), g = new THREE.BufferGeometry(); g.setIndex(base.index); for (const [name, value] of Object.entries(base.attributes)) g.setAttribute(name, value); g.setAttribute('place', place); g.boundingSphere = base.boundingSphere; g.boundingBox = base.boundingBox; return g; });
    const mesh = new THREE.InstancedMesh(levels[2], material, items.length); mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = kind; mesh.userData.levels = levels;
    items.forEach(({ x, y, z, size, turn }, i) => { dummy.position.set(x, y, z); dummy.rotation.y = turn; dummy.scale.setScalar(size); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); mesh.setColorAt(i, tone.setScalar(.93 + noise(x, z, 5) * .14)); });
    mesh.computeBoundingSphere(); group.add(mesh);
  }
  // Shadows shrink and grow with the plants.
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = shader => { Object.assign(shader.uniforms, { growth: world.growth, eye: sight.eye, goal: sight.goal, keep: sight.keep, looking: sight.on }); shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 place; uniform float growth[${REGION_COUNT}], looking; uniform vec2 keep; uniform vec3 eye, goal;\n${IN_THE_WAY}`).replace('#include <begin_vertex>', 'vec3 transformed = position * max(clamp((growth[int(place.x + .5)] - place.y) * 1.6, 0., 1.) * (1. - inTheWay()), .0001);'); };
  for (const mesh of group.children) mesh.customDepthMaterial = depth;
  group.name = 'flora';
  return { group, list, focus(eye) { for (const mesh of group.children) { const d = mesh.boundingSphere.center.distanceTo(eye) - mesh.boundingSphere.radius * .8, level = d < 12 ? 0 : d < 34 ? 1 : d < 95 ? 2 : 3; if (mesh.geometry !== mesh.userData.levels[level]) mesh.geometry = mesh.userData.levels[level]; } } };
}

// Bare summits above the highest terrace, capped with snow.
export function makePeaks() {
  const shape = S(), snow = new THREE.Color('#ffffff'), rock = new THREE.Color('#95919a'), scrub = new THREE.Color('#7f9774'), grass = new THREE.Color('#6da863'), mix = (v, a, b) => { const t = min(1, max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (const [x, z, r, h] of PEAKS) {
    const g = new THREE.ConeGeometry(r, h, 56, 22, true), p = g.getAttribute('position'), y0 = STEPS[max(1, stepAt(x, z))] - .6;
    // Rounded shoulders and a few broad ridges, all of it smooth.
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) + h / 2, t = 1 - y / h, a = Math.atan2(p.getZ(i), p.getX(i)), ridge = (cos(a * 3 + x) * .5 + cos(a * 5 + z * 2 + t * 2) * .3) * .17 * min(1, t * 2.4), w = 1 + ridge + (noise(cos(a) * 2.4 + x, sin(a) * 2.4 + y * .22, 70) - .5) * .26 * min(1, t * 3); p.setXYZ(i, p.getX(i) * w, h * (1 - (t * t * .32 + t * .68)) * (t < .12 ? .985 : 1), p.getZ(i) * w); }
    g.computeVertexNormals(); const n = g.getAttribute('normal'), row = 57; for (let i = 0; i < p.count; i += row) for (const key of ['X', 'Y', 'Z']) { const v = (n[`get${key}`](i) + n[`get${key}`](i + row - 1)) / 2; n[`set${key}`](i, v); n[`set${key}`](i + row - 1, v); }
    const flat = g.toNonIndexed(), q = flat.getAttribute('position'), m = flat.getAttribute('normal'), c = new THREE.Color();
    for (let i = 0; i < q.count; i++) { const y = q.getY(i) / h, edge = (noise(q.getX(i) * .5 + x, q.getZ(i) * .5, 4) - .5) * .16; c.copy(grass).lerp(scrub, mix(y + edge, .06, .16)).lerp(rock, mix(y + edge, .26, .36)).lerp(snow, mix(y + edge, .62, .68)); shape.color.push(c.r, c.g, c.b); shape.position.push(q.getX(i) + x, q.getY(i) + y0, q.getZ(i) + z); shape.normal.push(m.getX(i), m.getY(i), m.getZ(i)); shape.bend.push(0); }
  }
  return shape.done('peaks');
}
