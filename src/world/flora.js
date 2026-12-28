// Everything that grows, and the rocks between: soft rounded crowns on simple trunks. Each kind is one small model
// drawn many times. A plant appears once its part of the island is back, and more come as a home is cared for.
import * as THREE from 'three';
import { MUD, groundAt, surfaceAt, BOUNDS, ISLES, PEAKS, POOLS, RIVER, SITES, STEPS, isSandy, landDistance, noise, openGround, polygonDistance, poolDistance, poolsOf, randomFrom, regionOf, riverDistance, siteAt, siteFloor, stepAt, terraces, trailAt } from './geo.js';
import { REGION_COUNT, world } from './land.js';
import { keepPlaces } from './birdtrees.js';
import { Sprout, leafy } from './sprout.js';

const TAU = Math.PI * 2, { sin, cos, max, min, hypot, abs, sqrt } = Math, V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = v => min(1, max(0, v));

let fineness = 2;
const S = () => new Sprout(fineness), BARK = '#8d6a4b', PALE = '#b59a78', DARK = '#6d5140';
// Leaves in shade, in even light and in the sun.
const LEAF = { camphor: ['#357f45', '#5fae50', '#94d06a'], fresh: ['#418c46', '#74bf58', '#aadd72'], deep: ['#23684a', '#3f9458', '#76bd6e'], fig: ['#2c7043', '#4f9c4e', '#86c465'], cherry: ['#bf3f70', '#e8709a', '#fba6bf'], gold: ['#3f8746', '#86b24b', '#d8d05c'], olive: ['#4c7f3c', '#7fae50', '#b4d272'], cypress: ['#2f6b45', '#569552', '#9cc471'], fir: ['#1d5a48', '#347f5f', '#66ab7e'], hemlock: ['#2a6b46', '#4d9858', '#8cc670'], mangrove: ['#23694a', '#459c5c', '#80c878'], bamboo: ['#5d9a3e', '#93c958', '#c8e67f'], shore: ['#377f47', '#66b058', '#a4d678'], shrub: ['#448d48', '#7ac45c', '#b1df79'] };
// A trunk that is wider at its foot, and the branches that carry the crown.
const trunk = (s, path, r0, r1, color, options = {}) => s.limb(path, [r0, (r0 + r1) * .5, r1], color, { flare: .55, ...options });
// Little sprays of blossom or fruit: a few beads side by side.
const spray = (s, at, d, size, colors, n, seed = 0) => { for (let i = 0; i < n; i++) { const a = i * 2.4 + seed, r = i ? size * (.75 + (i % 3) * .28) : 0, up = V(0, 1, 0), side = V(0, 0, 0).crossVectors(d, up).normalize(), over = V(0, 0, 0).crossVectors(side, d), p = at.clone().addScaledVector(side, cos(a) * r).addScaledVector(over, sin(a) * r).addScaledVector(d, size * (.25 - (i ? .18 : 0))); s.bead(p.toArray(), size * (i ? .62 + (i % 2) * .12 : .78), colors[i % colors.length], { shade: .12, detail: [1, 1, 0, 0] }); } return s; };

// Long leaves hanging out of the crown all round.
const fringe = (s, n, long, wide, colors, { tip, ...where }) => s.scatter(n, (at, d, i) => s.blade(Math.atan2(d.x, d.z) + (i % 3 - 1) * .35, long * (.8 + (i % 4) * .12), wide, .16 - (i % 3) * .04, 2.6, colors[i % colors.length], at.addScaledVector(d, -long * .22).toArray(), { tip, joints: [6, 4, 3, 2] }), where);

// Where the flying foxes hang: bare ends of branches below the crown of a fig, in its own measure.
export const ROOSTS = [[1.55, 2.30, 1.0], [-1.45, 2.32, 1.05], [.1, 2.16, 1.75], [-2.45, 2.36, .1], [2.45, 2.36, .05]];
// Bunches of fruit all over the crown just made, larger and fewer from afar.
const cluster = (s, n, size, colors, each) => { let i = 0; const near = fineness > 1, r = near ? size : size * 1.5; return s.scatter(near ? n : fineness ? Math.round(n * .7) : Math.round(n * .4), (at, d) => { const k = i++, m = near ? each : 1; for (let j = 0; j < m; j++) { const a = j * 2.4 + k, w = m > 1 ? r * 1.05 : 0; s.bead([at.x + d.x * r * .7 + cos(a) * w, at.y + d.y * r * .5 - j * r * .8, at.z + d.z * r * .7 + sin(a) * w], r, colors[(k + j) % colors.length], { detail: [2, 2, 1, 0] }); } }, { from: .03, to: .92, seed: 11 }); };
// Parts shared by a tree and its younger self.
const figStem = () => { const s = trunk(S(), [[0, -.2, 0], [.05, .8, 0], [0, 1.7, 0], [0, 2.7, 0]], .46, .28, BARK, { flare: .75 }).limb([[0, 1.2, 0], [.7, 1.95, .12], [1.5, 2.8, .2]], [.22, .17, .11], BARK).limb([[0, 1.2, 0], [-.7, 1.95, -.05], [-1.5, 2.8, -.1]], [.22, .17, .11], BARK);
    for (const [x, z] of [[.95, .5], [-1.05, .45], [1.6, -.1], [-1.6, .1], [.3, .8], [-.4, -.7]]) s.limb([[x, -.1, z], [x * .98, 1.2, z * .92], [x * .92, 2.7, z * .8]], [.062, .042, .055], PALE, { sides: [8, 6, 5, 3], flare: .5 });
    for (const [x, y, z] of ROOSTS) s.limb([[x * .25, 2.95, z * .25], [x * .86, y + .12, z * .86], [x * 1.2, y + .03, z * 1.2]], [.08, .055, .032], BARK, { sides: [8, 6, 5, 3] });
  return s; };
const FIG_CROWN = [[0, 3.35, 0, 1.70, .98], [1.5, 3.05, .2, 1.25, .78], [-1.5, 3.08, .1, 1.3, .82], [.15, 3.05, 1.1, 1.12, .70], [-.1, 3.1, -1.1, 1.12, .74], [.1, 3.85, 0, 1.15, .72]];
const cherryStem = () => trunk(S(), [[0, -.2, 0], [.10, .7, 0], [.02, 1.4, .02], [.16, 2.2, 0]], .20, .11, DARK).limb([[.05, 1.1, 0], [-.4, 1.65, .06], [-.95, 2.35, .1]], [.12, .09, .05], DARK).limb([[.06, 1.5, 0], [.5, 1.9, .16], [1.0, 2.35, .3]], [.09, .07, .045], DARK);
const CHERRY_CROWN = [[.1, 2.95, 0, 1.10, .88], [-.98, 2.62, .1, .84, .66], [1.0, 2.60, .28, .84, .66], [.1, 3.5, -.15, .78, .62], [-.1, 2.75, -.75, .8, .62], [.05, 2.7, .72, .75, .58]];
const bishopWood = ripe => {
  const bark = '#8a5744', mark = (t, a) => sin(a * 5 + t * 23) * cos(t * 31 - a * 2) > .35 ? ['#5f3a30', .45] : null, s = trunk(S(), [[0, -.2, 0], [-.04, .9, 0], [.05, 1.9, 0], [0, 3.0, 0]], .34, .20, bark, { flare: .7, mark }).limb([[0, 1.5, 0], [.55, 2.2, .1], [1.25, 3.0, .2]], [.18, .13, .08], bark).limb([[0, 1.7, 0], [-.55, 2.3, -.05], [-1.25, 3.05, -.12]], [.17, .12, .08], bark).limb([[.02, 2.2, 0], [.1, 2.8, -.5], [.15, 3.2, -1.0]], [.12, .09, .06], bark);
  s.foliage([[0, 3.75, 0, 1.62, 1.12], [1.3, 3.35, .2, 1.18, .84], [-1.32, 3.38, -.1, 1.2, .86], [.1, 3.3, 1.02, 1.1, .78], [-.05, 3.35, -1.08, 1.12, .82], [.05, 4.35, -.05, 1.05, .80]], LEAF.deep, { clumps: 32, swell: .16, seed: 21, flat: .16 });
  if (ripe) cluster(s, 26, .058, ['#a5713f', '#8a5a33', '#b98450'], 6);
  return s.limb([[.02, 3.9, 0], [.06, 4.9, .02], [-.05, 5.75, 0]], [.085, .062, .045], '#a8937c', { sides: [12, 8, 6, 4], sway: .6 }).limb([[-.05, 5.70, 0], [-.42, 5.86, .06], [-.80, 6.04, .10]], [.044, .034, .018], '#a8937c', { sides: [10, 7, 5, 3], sway: .6 }).limb([[-.05, 5.72, 0], [.30, 5.84, -.05], [.62, 6.0, -.06]], [.042, .032, .016], '#a8937c', { sides: [10, 7, 5, 3], sway: .6 }).limb([[.05, 4.95, .02], [.34, 5.22, .10], [.52, 5.50, .16]], [.040, .028, .014], '#a8937c', { sides: [10, 7, 5, 3], sway: .6 });
};
// Yushan raspberry creeps over the ground: small round leaves, white flowers, orange fruit.
const raspberry = ripe => {
  const s = S().puff([0, -.05, 0], [1.42, .15, 1.16], '#5e9a4b', { detail: 3, lump: .12, seed: 3, sway: 0, shade: .3 }); const n = fineness > 1 ? 120 : fineness ? 74 : 40;
  for (let i = 0; i < n; i++) { const a = i * 2.39996, r = sqrt((i + .5) / n), x = cos(a) * r * 1.42, z = sin(a) * r * 1.16, y = .07 + (1 - r * r) * .10 + (i % 4) * .018, b = a + (i % 5) * 1.3, long = .20 + (i % 3) * .028; s.petal([x - cos(b) * long * .5, y, z - sin(b) * long * .5], V(cos(b), .22, sin(b)), V(0, 1, 0), long * 1.25, long * .62, ['#4f9a4a', '#67b257', '#86c866'][i % 3], { curl: .18, tip: '#a9dc7c', rows: [5, 4, 3, 2], blunt: .7 }); }
  const spots = fineness > 1 ? 15 : 11; for (let i = 0; i < spots; i++) { const a = i * 2.39996 + .8, r = sqrt((i + .6) / spots) * .92, x = cos(a) * r * 1.4, z = sin(a) * r * 1.14, y = .20 + (1 - r * r) * .10;
    if (ripe && i % 3) { if (fineness > 1) { for (let k = 0; k < 12; k++) { const b = k * 2.4, h = 1 - (k + .5) / 12 * 1.5, w = sqrt(max(0, 1 - h * h)); s.bead([x + cos(b) * w * .062, y + h * .062, z + sin(b) * w * .062], .036, k % 3 ? '#f0672b' : '#f98a3c', { sway: .3, detail: [1, 1, 0, 0] }); } } else s.bead([x, y, z], .095, '#f0672b', { sway: .3 }); }
    else { for (let k = 0; k < 5; k++) { const b = k / 5 * TAU + i; s.petal([x, y, z], V(cos(b), .28, sin(b)), V(0, 1, 0), .105, .052, '#ffffff', { curl: .1, rows: [3, 2, 2, 1], blunt: .8 }); } s.bead([x, y + .02, z], .030, '#f6d657', { sway: .3, detail: [2, 1, 0, 0] }); } }
  return s;
};
export const KINDS = {
  camphor: () => trunk(S(), [[0, -.2, 0], [.05, 1.0, 0], [-.02, 2.1, 0], [.05, 3.0, 0]], .30, .16, BARK).limb([[0, 1.5, 0], [.42, 2.05, .06], [.95, 2.8, .14]], [.15, .11, .07], BARK).limb([[0, 1.75, 0], [-.4, 2.2, -.04], [-.95, 2.8, -.1]], [.13, .10, .06], BARK)
    .foliage([[0, 3.7, 0, 1.55, 1.35], [1.2, 3.15, .3, 1.15, .95], [-1.2, 3.2, -.15, 1.2, 1.0], [.2, 3.05, 1.0, 1.05, .85], [-.1, 3.15, -1.05, 1.05, .9], [.15, 4.55, -.1, 1.05, .9]], LEAF.camphor, { clumps: 28, swell: .16, seed: 1 }),
  round: () => trunk(S(), [[0, -.2, 0], [.06, .8, 0], [-.02, 1.6, 0], [0, 2.3, 0]], .20, .11, BARK).limb([[0, 1.2, 0], [.25, 1.6, .15], [.5, 2.1, .3]], [.09, .07, .05], BARK)
    .foliage([[0, 2.85, 0, 1.25, 1.15], [.62, 2.45, .42, .85, .72], [-.55, 2.5, -.3, .85, .75], [.05, 3.45, 0, .85, .75]], LEAF.fresh, { clumps: 22, swell: .16, seed: 2 }),
  // Mountain cherry in bloom, in January before the leaves.
  cherry: () => cherryStem().foliage(CHERRY_CROWN, LEAF.cherry, { clumps: 28, swell: .17, seed: 4, bloom: () => ['#ffc4d3', .70] }),
  // Flamegold: yellow flowers and rosy capsules stand over green leaves in autumn.
  koelreuteria: () => trunk(S(), [[0, -.2, 0], [-.05, .7, 0], [.04, 1.5, 0], [0, 2.3, 0]], .21, .11, BARK).limb([[0, 1.3, 0], [.4, 1.75, .1], [.85, 2.35, .25]], [.10, .08, .05], BARK).limb([[0, 1.5, 0], [-.35, 1.85, -.02], [-.8, 2.4, -.08]], [.09, .07, .05], BARK)
    .foliage([[0, 2.85, 0, 1.3, 1.08], [.9, 2.55, .28, .88, .74], [-.88, 2.58, -.1, .88, .74], [.05, 3.55, .05, .88, .72], [.1, 2.6, -.8, .82, .7], [-.1, 2.55, .8, .8, .68]], LEAF.gold, { clumps: 26, swell: .16, seed: 5, paint: (p, n, h) => { const rosy = clamp((noise(p.x * 1.1 + 9, p.z * 1.1 + p.y * .7, 5) - .50) * 9), top = clamp((h - .26) * 2.4 + n.y * .3); return [rosy > .5 ? '#de7f62' : '#efc046', top * (rosy > .5 ? rosy * .80 : (1 - rosy) * .62)]; }, bloom: (p, n, h) => { const rosy = noise(p.x * 1.1 + 9, p.z * 1.1 + p.y * .7, 5) > .555, top = clamp((h - .22) * 2.4 + n.y * .3); return [rosy ? '#f3a78c' : '#ffe37a', top * .75]; } }),
  // Its old leaves turn red one by one, all year round.
  elaeocarpus: () => { const s = trunk(S(), [[0, -.2, 0], [.04, .9, 0], [-.02, 1.9, 0], [0, 3.2, 0]], .19, .09, PALE).foliage([[0, 2.6, 0, 1.15, .80], [0, 3.35, .05, .98, .76], [.02, 4.0, 0, .72, .64], [.55, 2.55, .35, .72, .54], [-.55, 2.55, -.3, .74, .56]], LEAF.shore, { clumps: 26, swell: .16, seed: 7, melt: 9 }); return s.scatter(fineness > 1 ? 22 : fineness ? 14 : 9, (at, d, i) => s.petal(at.toArray(), V(d.x * .5 + cos(i * 2.4) * .6, -.9, d.z * .5 + sin(i * 2.4) * .6), d, .30, .062, i % 3 ? '#d9503a' : '#ec8246', { curl: .25, rows: [4, 3, 2, 1], blunt: .8 }), { from: .06, to: .95, seed: 3 }); },
  // Smooth pale bark; white panicles stand up all over the crown in early summer.
  lagerstroemia: () => { const skin = { flare: .4, mark: (t, a) => sin(a * 2 + t * 9) * cos(t * 17 + a) > .45 ? ['#c79f78', .55] : null }, s = trunk(S(), [[0, -.2, 0], [.14, .7, 0], [.08, 1.5, .02], [.3, 2.5, 0]], .19, .10, '#ead1b3', skin); return s.limb([[.1, .8, 0], [-.3, 1.45, .08], [-.75, 2.4, .16]], [.12, .09, .06], '#ead1b3', { mark: skin.mark }).limb([[.12, 1.5, 0], [.5, 1.95, .22], [.9, 2.45, .45]], [.08, .06, .045], '#e2c6a6')
    .foliage([[.3, 3.15, 0, 1.12, .92], [-.8, 2.95, .18, .90, .76], [1.0, 2.82, .45, .80, .64], [.15, 2.85, -.72, .85, .68], [.1, 2.8, .75, .8, .62], [.15, 3.65, .05, .75, .6]], LEAF.fresh, { clumps: 26, swell: .16, seed: 8, bloom: (p, n, h) => ['#fffdf2', clamp((h - .30) * 1.6 + n.y * .12) * .95] }); },
  fig: () => { const s = figStem();
    s.foliage(FIG_CROWN, LEAF.fig, { clumps: 34, swell: .14, seed: 9, flat: .22 }); let i = 0; for (const [x, y, z] of [[1.0, 2.62, 1.15], [-.7, 2.66, 1.3], [.2, 2.52, 1.75], [1.9, 2.66, .95], [-1.8, 2.70, .95], [.6, 2.6, 1.55], [-1.25, 2.68, 1.2]]) spray(s, V(x, y, z), V(0, -.4, 1).normalize(), .085, ['#e2574e', '#f0894f'], 3, i++); return s; },
  // What the player plants for the birds (see birds.js): a young stem, the tree before it bears, and the tree in flower or fruit.
  sapling: () => { const s = S().puff([0, -.02, 0], [.62, .13, .56], '#8a5a3c', { detail: 3, lump: .10, seed: 6, sway: 0, shade: .2 }).limb([[0, -.05, 0], [.03, .45, 0], [-.02, .95, .02]], [.045, .034, .018], '#7f8f4a', { sides: [10, 8, 6, 4] }); for (let i = 0; i < 9; i++) { const a = i * 2.4, y = .34 + i * .075; s.petal([cos(a) * .03, y, sin(a) * .03], V(cos(a), .55, sin(a)), V(-cos(a) * .4, 1, -sin(a) * .4), .34 - i * .012, .105, i % 2 ? '#7cc65a' : '#92d46a', { curl: .5, tip: '#c4ea8e', rows: [6, 5, 4, 2] }); } return s; },
  'cherry-young': () => cherryStem().foliage([[.1, 2.95, 0, 1.02, .84], [-.98, 2.62, .1, .78, .62], [1.0, 2.60, .28, .78, .62], [.1, 3.45, -.15, .72, .58], [-.1, 2.75, -.75, .76, .58], [.05, 2.7, .72, .72, .55]], LEAF.fresh, { clumps: 28, swell: .17, seed: 4 }),
  'cherry-bird': () => cluster(cherryStem().foliage(CHERRY_CROWN, LEAF.cherry, { clumps: 28, swell: .17, seed: 4, bloom: () => ['#ffc4d3', .70] }), 34, .062, ['#c4122f', '#df3a2c', '#a80f2b'], 2),
  'fig-young': () => figStem().foliage(FIG_CROWN, LEAF.fig, { clumps: 34, swell: .14, seed: 9, flat: .22 }),
  'fig-bird': () => cluster(KINDS.fig(), 40, .082, ['#e2574e', '#f08a6a', '#d6455a'], 3),
  // Bishop wood: a wide dense crown on rough red-brown bark, with one old bare branch standing out on top to look out from.
  'bischofia-young': () => bishopWood(false),
  bischofia: () => bishopWood(true),
  'raspberry-young': () => raspberry(false),
  raspberry: () => raspberry(true),
  // Alishan prickly ash: a flat airy top and a trunk set with corky thorns.
  zanthoxylum: () => { const s = trunk(S(), [[0, -.2, 0], [.03, .8, 0], [.0, 1.7, 0], [.06, 2.7, 0]], .16, .10, '#9b8d78').limb([[.04, 1.6, 0], [.4, 2.15, .1], [.95, 2.85, .25]], [.085, .065, .045], '#9b8d78').limb([[.04, 1.5, 0], [-.35, 2.05, -.04], [-.9, 2.8, -.1]], [.085, .065, .045], '#9b8d78').limb([[.04, 1.9, 0], [.05, 2.3, -.35], [.1, 2.75, -.72]], [.07, .055, .04], '#9b8d78'); if (fineness) for (let i = 0; i < 16; i++) { const a = i * 2.4, y = .2 + i * .14; s.bead([.02 + cos(a) * .135, y, sin(a) * .135], [.05, .04, .05], '#766856', { sway: .2, detail: [1, 1, 0, 0] }); }
    s.foliage([[.05, 3.18, 0, .95, .52], [.92, 3.02, .25, .74, .40], [-.88, 2.96, -.1, .76, .40], [.1, 2.94, -.70, .68, .38], [.0, 2.96, .68, .68, .38], [.1, 3.42, 0, .62, .36]], LEAF.olive, { clumps: 24, swell: .16, seed: 10, flat: .10 });
    // Leaves like long feathers arch out all round and over the top.
    return s.scatter(28, (at, d, i) => s.frond(Math.atan2(d.x, d.z) + (i % 3 - 1) * .3, .92 - (i % 3) * .12, .19, .24 + max(0, d.y) * .12, 2.1 - d.y * .5, i % 2 ? '#b4d978' : '#9ecb64', at.addScaledVector(d, -.08).toArray(), { tip: '#d9efa2', pairs: [10, 7, 5, 3] }), { from: .25, seed: 5 }); },
  oak: () => trunk(S(), [[0, -.2, 0], [-.05, .8, 0], [.04, 1.7, 0], [0, 2.8, 0]], .27, .15, DARK).limb([[0, 1.4, 0], [.42, 1.95, .1], [.9, 2.6, .24]], [.13, .10, .06], DARK).limb([[0, 1.6, 0], [-.4, 2.05, .02], [-.85, 2.65, .06]], [.12, .09, .06], DARK)
    .foliage([[0, 3.3, 0, 1.42, 1.25], [1.0, 2.8, .28, 1.0, .84], [-.98, 2.85, .1, 1.0, .84], [0, 4.15, 0, .95, .82], [.05, 2.8, -.9, .95, .8], [-.05, 2.75, .85, .9, .76]], LEAF.deep, { clumps: 28, swell: .16, seed: 11 }),
  // A tall clean stem with the crown well above a stag's antlers.
  rubtree: () => trunk(S(), [[0, -.2, 0], [.04, 1.4, 0], [.0, 2.8, 0], [.04, 4.0, 0]], .22, .14, BARK).limb([[.02, 2.8, 0], [.35, 3.3, .06], [.8, 3.95, .14]], [.10, .075, .05], BARK)
    .foliage([[0, 4.7, 0, 1.32, 1.02], [.92, 4.38, .28, .90, .70], [-.9, 4.4, -.1, .90, .72], [.05, 5.35, 0, .85, .70], [0, 4.35, -.8, .82, .66], [.05, 4.35, .78, .8, .64]], LEAF.fresh, { clumps: 26, swell: .16, seed: 12 }),
  // An old oak with bees in it: the crown sits high, and a comb hangs on either side of the trunk.
  beetree: () => { const s = trunk(S(), [[0, -.2, 0], [.02, 1.2, 0], [0, 2.4, 0], [0, 4.0, 0]], .32, .20, DARK).limb([[0, 3.0, 0], [.4, 3.45, .1], [.95, 4.0, .22]], [.14, .10, .07], DARK).limb([[0, 3.0, 0], [-.4, 3.45, .04], [-.95, 4.05, .1]], [.14, .10, .07], DARK).foliage([[0, 4.75, 0, 1.45, 1.15], [1.05, 4.4, .28, 1.0, .80], [-1.0, 4.42, .1, 1.0, .82], [0, 5.45, 0, .95, .80], [.05, 4.4, -.9, .95, .78], [-.05, 4.38, .85, .9, .74]], LEAF.deep, { clumps: 28, swell: .16, seed: 13 });
    for (const x of [-1, 1]) { s.puff([x * .40, 1.98, .04], [.20, .34, .24], '#e9ab3e', { detail: 3, lump: .05, sway: 0 }).puff([x * .44, 1.72, .06], [.15, .16, .19], '#f3c25c', { detail: 2, lump: .04, sway: 0 }).bead([x * .57, 1.94, .10], [.045, .06, .06], '#6b3f22', { sway: 0 }); } return s; },
  // A hare's form: a scrape in the grass with tufts leaning over it, open to the front.
  form: () => { const s = S().puff([0, -.02, .1], [1.2, .05, .95], '#d8bd7f', { detail: 2, lump: .05, sway: 0, shade: 0 }); for (let i = 0; i < 26; i++) { const a = Math.PI * (.94 + i / 25 * 1.12), r = 1.22 + (i % 3) * .16; s.blade(a + Math.PI / 2 + (i % 2 ? .3 : -.3), .75 + (i % 4) * .14, .10, .72 + (i % 3) * .12, -.5, i % 2 ? '#b9b65a' : '#cfc36c', [Math.cos(a) * r, 0, Math.sin(a) * r * .85]); } return s; },
  // Old red cypress: a massive, fluted, ruddy trunk, its boughs bare below and holding separate shelves of leaves above.
  cypress: () => { const s = trunk(S(), [[0, -.2, 0], [.03, 1.6, 0], [-.04, 3.6, 0], [.06, 5.4, 0], [.02, 7.0, 0]], .44, .10, '#9a6448', { flare: .8, mark: (t, a) => sin(a * 7 + t * 3) > .3 ? ['#74452f', .5] : null });
    [[1.02, 4.35, .28, .88, 1], [-1.05, 4.75, -.12, .92, 2], [.30, 5.05, -.82, .80, 3], [-.25, 5.35, .78, .82, 4], [.86, 5.85, .0, .82, 5], [-.66, 6.25, -.15, .78, 6], [.10, 7.05, .05, .88, 7]].forEach(([x, y, z, r, k]) => { if (k < 7) s.limb([[x * .06, y - .45, z * .06], [x * .5, y - .28, z * .5], [x, y - .08, z]], [.12, .085, .05], '#8a5a42', { sides: [8, 6, 5, 3] }); s.foliage([[x, y, z, r * .80, r * .40, r * .76], [x + x * .34, y - .10, z + z * .34, r * .54, r * .30, r * .52], [x - z * .4, y + .10, z + x * .35, r * .52, r * .32, r * .5], [x + z * .4, y - .04, z - x * .35, r * .5, r * .3, r * .5]], LEAF.cypress, { clumps: 13, swell: .20, seed: k, detail: [6, 5, 4, 2], flat: .08 }); }); return s; },
  fir: () => { const s = trunk(S(), [[0, -.2, 0], [0, 1.2, 0], [0, 3.2, 0]], .17, .06, DARK); [[1.60, 1.22, .92], [2.20, 1.05, .90], [2.80, .86, .88], [3.38, .65, .84], [3.92, .43, .80], [4.32, .24, .62]].forEach(([y, r, d], i) => s.skirt(y, r, d, LEAF.fir, { lobes: 8 - (i >> 1), seed: i * 2.1 })); return s; },
  // Taiwan hemlock: level plates of leaves on a leaning stem.
  hemlock: () => { const s = trunk(S(), [[0, -.2, 0], [-.04, 1.2, 0], [.12, 2.6, 0], [.08, 4.1, 0]], .27, .08, '#8a6552'); [[.62, 2.35, .1, 1.25], [-.68, 2.95, -.1, 1.15], [.46, 3.5, .1, .98], [-.05, 4.1, 0, .82]].forEach(([x, y, z, r], i) => { s.limb([[.06, y - .35, 0], [x * .5, y - .16, z * .5], [x * 1.1, y - .06, z]], [.08, .06, .035], '#8a6552', { sides: [8, 6, 5, 3] }).foliage([[x, y, z, r, r * .30, r * .82], [x * .4 + .02, y + .05, z - .1, r * .74, r * .29, r * .66], [x + (x > 0 ? .3 : -.3), y - .04, z + .15, r * .62, r * .22, r * .6]], LEAF.hemlock, { clumps: 18, swell: .15, seed: i + 14, detail: [7, 5, 4, 2], flat: .10 }); }); return s; },
  treefern: () => { const s = S().limb([[0, -.2, 0], [.06, .8, 0], [.02, 1.7, 0], [.1, 2.65, 0]], [.20, .15, .14, .15], '#6b4c3a', { flare: .3, mark: (t, a) => sin(a * 3 + t * 40) > .35 ? ['#8a6750', .6] : null }), n = 13; for (let i = 0; i < n; i++) s.limb([[.1, 2.5, 0], [.1 + sin(i / n * TAU) * .5, 2.5 + (.82 + (i % 2) * .40) * .37, cos(i / n * TAU) * .5]], [.03, .018], '#6f8a45', { sides: [5, 4, 3, 3] }).frond(i / n * TAU, 1.95 - (i % 2) * .30, .36, .82 + (i % 2) * .40, 1.15, i % 2 ? '#58b45f' : '#6cc46b', [.1, 2.52, 0], { tip: '#a5dd80' }); for (let i = 0; i < 3; i++) { const a = i * 2.1 + .5; s.limb([[.1, 2.6, 0], [.1 + cos(a) * .10, 2.95, sin(a) * .10], [.1 + cos(a) * .26, 3.10, sin(a) * .26], [.1 + cos(a) * .30, 2.96, sin(a) * .30]], [.035, .03, .05, .035], '#a8b45c', { sides: [7, 6, 5, 3] }); } return s; },
  pandanus: () => { const s = S().limb([[0, .45, 0], [.04, 1.1, 0], [.05, 1.75, 0]], [.15, .13, .14], PALE); for (const [x, z] of [[.4, .2], [-.38, .22], [.1, -.42], [-.2, .45], [.34, -.22]]) s.limb([[x, -.2, z], [x * .55, .35, z * .55], [0, .85, 0]], [.055, .06, .07], PALE, { sides: [8, 6, 5, 3] }); s.limb([[.04, 1.15, 0], [-.35, 1.45, .1], [-.62, 1.85, .18]], [.09, .08, .085], PALE); for (let i = 0; i < 14; i++) s.blade(i / 14 * TAU + (i % 2) * .2, 1.2 - (i % 2) * .2, .10, i % 2 ? 1.0 : .55, .95, i % 2 ? '#7fbf6a' : '#64a95a', [.05, 1.68, 0], { tip: '#aad980' }); for (let i = 0; i < 9; i++) s.blade(i / 9 * TAU + .3, .78, .08, i % 2 ? .7 : .4, .95, i % 2 ? '#88c670' : '#6bae5e', [-.62, 1.80, .18], { tip: '#aad980' });
    // The fruit is a ball of many blunt orange keys.
    const n = fineness > 1 ? 34 : fineness ? 18 : 1; if (n === 1) return s.bead([.34, 1.42, .34], .22, '#f2913f'); s.bead([.34, 1.42, .34], .17, '#c96a2a', { detail: [1, 1, 1, 0] }); for (let i = 0; i < n; i++) { const y = 1 - (i + .5) / n * 2, r = Math.sqrt(1 - y * y), a = i * 2.4; s.bead([.34 + cos(a) * r * .175, 1.42 + y * .19, .34 + sin(a) * r * .175], n > 20 ? .052 : .072, i % 3 ? '#f2913f' : '#ffae58', { shade: .16, detail: [1, 1, 1, 0] }); } return s; },
  // Grey mangrove: a low, wide tree branching near the mud, with breathing roots standing up like pencils all round it.
  mangrove: () => { const s = trunk(S(), [[0, -.4, 0], [.04, .3, 0], [-.02, .9, .02], [0, 1.7, 0]], .17, .09, '#a08e74').limb([[.02, .3, 0], [.38, .85, .12], [.75, 1.6, .26]], [.11, .085, .05], '#a08e74').limb([[0, .35, 0], [-.34, .9, -.02], [-.74, 1.6, -.1]], [.11, .08, .05], '#a08e74'); for (let i = 0; i < (fineness > 1 ? 30 : fineness ? 18 : 9); i++) { const a = i * 2.4, r = .42 + (i % 7) * .13, h = .13 + (i % 4) * .05; s.limb([[cos(a) * r, -.35, sin(a) * r], [cos(a) * r * 1.01, h, sin(a) * r * 1.01]], [.030, .017], '#8a755c', { sides: [7, 5, 4, 3], sway: 0 }); }
    return s.foliage([[0, 2.0, 0, 1.08, .80], [.78, 1.80, .28, .74, .54], [-.78, 1.80, -.1, .74, .56], [.05, 1.78, -.68, .7, .52], [-.05, 1.76, .66, .68, .5], [.05, 2.42, 0, .68, .5]], LEAF.mangrove, { clumps: 26, swell: .16, seed: 18, flat: .14}); },
  bamboo: () => { const s = S(), canes = [[0, 0, 4.1, .25], [.35, .2, 3.6, .75], [-.35, .15, 3.7, -.65], [.1, -.35, 3.5, .15], [-.2, -.25, 3.9, -.3], [.22, -.08, 3.8, .45], [.05, .38, 3.5, -.05]]; canes.forEach(([x, z, h, l]) => s.limb([[x, -.2, z], [x + l * .06, h * .4, z], [x + l * .3, h * .7, z * 1.2], [x + l * .8, h * .92, z * 1.4]], [.072, .070, .058, .03], '#8fbf55', { sides: [9, 7, 6, 4], mark: t => fineness && (t * 9) % 1 < .16 ? ['#dfe9a4', .7] : null }));
    s.foliage([[0, 3.35, 0, .80, .85], ...canes.map(([x, z, h, l]) => [x * 1.2 + l * .75, h * .95, z * 1.5, .42, .56, .42])], LEAF.bamboo, { clumps: 24, swell: .16, seed: 20, melt: 10, sway: 1.2 }); return fringe(s, fineness > 1 ? 64 : 44, .62, .075, ['#a5d363', '#8ac04f', '#b9df77'], { from: .02, seed: 8, tip: '#d6ee94' }); },
  // Cheesewood on the shore: a low dome with small cream flowers in tight heads.
  pittosporum: () => { const s = S().limb([[0, -.2, 0], [.02, .3, 0], [0, .7, 0]], [.12, .10, .08], BARK).foliage([[0, .95, 0, .85, .68], [.55, .78, .3, .56, .46], [-.55, .78, .1, .58, .47], [.05, .75, -.5, .55, .45], [-.1, .72, .5, .52, .42]], LEAF.shore, { clumps: 22, swell: .16, seed: 26, flat: .10, bloom: (p, n, h) => ['#fbf0c4', clamp((h - .25) * 1.4) * .62], grain: 2 }); return s; },
  shrub: () => S().foliage([[0, .44, 0, .60, .48], [.46, .34, .14, .42, .35], [-.42, .34, .2, .42, .35], [.02, .32, -.36, .40, .32]], LEAF.shrub, { clumps: 15, swell: .16, seed: 27, detail: [8, 6, 5, 3], flat: .10, grain: 2 }),
  berry: () => { const s = S().foliage([[0, .48, 0, .64, .52], [.45, .36, .2, .44, .36], [-.40, .36, -.05, .44, .36]], LEAF.shrub, { clumps: 16, swell: .16, seed: 28, detail: [8, 6, 5, 3], flat: .10, grain: 2 }); return s.scatter(fineness > 1 ? 18 : 10, (at, d, i) => spray(s, at, d, fineness > 1 ? .040 : .052, ['#e4483f', '#f26a4e'], fineness > 1 ? 3 : 1, i), { from: .25, seed: 7 }); },
  // Shell ginger: broad leaves, drooping white buds tipped with pink, and round orange fruit.
  alpinia: () => { const s = S(); for (let i = 0; i < 11; i++) s.blade(i * 2.4, .92 + (i % 3) * .12, .17, 1.10 + (i % 2) * .28, .45, i % 2 ? '#5cb75a' : '#76ca69', [0, 0, 0], { tip: '#a4dc7e' }); s.limb([[.03, .2, .04], [.12, .85, .14], [.24, 1.22, .28], [.36, 1.12, .42]], [.03, .026, .022, .016], '#7fbf62', { sides: [7, 6, 5, 3] }); for (let i = 0; i < 8; i++) { const t = i / 7, a = i * 2.4; s.bead([.24 + t * .15 + cos(a) * .045, 1.24 - t * .24, .28 + t * .17 + sin(a) * .045], [.040, .062 - t * .015, .040], i % 3 === 2 ? '#ffb9b0' : '#fff6ee', { shade: .08 }); } for (let i = 0; i < 6; i++) { const a = i * 2.4; s.bead([-.20 + cos(a) * .055, .92 - i * .035, .30 + sin(a) * .055], .042, i % 2 ? '#f59a3e' : '#ffb35c'); } return s; },
  fern: () => { const s = S(); for (let i = 0; i < 11; i++) s.frond(i * 2.4, .80 - (i % 3) * .10, .17, .44 + (i % 3) * .16, .95, i % 2 ? '#5cb65e' : '#7ccb6f', [0, 0, 0], { tip: '#b2e38a', pairs: [12, 9, 7, 4] }); return s; },
  grass: () => { const s = S(); for (let i = 0; i < 11; i++) s.blade(i * 2.4, .40 + (i % 3) * .1, .042, .58 + (i % 4) * .12, .35, i % 2 ? '#a3cb55' : '#b9d863', [cos(i) * .06, 0, sin(i) * .06], { tip: '#e0eb94' }); return s; },
  silvergrass: () => { const s = S(); for (let i = 0; i < 13; i++) s.blade(i * 2.4, .65 + (i % 3) * .14, .040, .98 + (i % 4) * .16, .45, i % 2 ? '#b7c062' : '#cfd074', [cos(i) * .06, 0, sin(i) * .06], { tip: '#ece7a2' }); for (const [x, z, h] of [[.12, .05, 1.75], [-.15, .12, 1.6], [.02, -.16, 1.9], [.20, -.10, 1.55]]) { s.limb([[x * .5, .1, z * .5], [x * 1.1, h * .6, z * 1.1], [x * 1.7, h - .1, z * 1.7]], [.018, .015, .012], '#d9c988', { sides: [6, 5, 4, 3], sway: 1 }); for (let k = 0; k < (fineness > 1 ? 7 : 5); k++) { const n = fineness > 1 ? 7 : 5, a = Math.atan2(z, x) + (k - (n - 1) / 2) * .34; s.blade(Math.PI / 2 - a, .20 + (k % 2) * .05, .032, .34 - abs(k - (n - 1) / 2) * .05, .9, k % 2 ? '#fbf0dd' : '#f2dfca', [x * 1.6, h - .16, z * 1.6], { tip: '#fffaf0', pinch: .3 }); } } return s; },
  cane: () => { const s = S(); for (let i = 0; i < (fineness > 1 ? 15 : 12); i++) { const a = i * 2.4, r = .05 + (i % 5) * .055, h = .72 + (i % 4) * .13, lx = cos(a) * (.10 + (i % 3) * .05), lz = sin(a) * (.10 + (i % 3) * .05), x = cos(a) * r, z = sin(a) * r; s.limb([[x, -.05, z], [x + lx * .4, h * .55, z + lz * .4], [x + lx, h, z + lz]], [.012, .010, .006], i % 3 ? '#b4b65c' : '#93a552', { sides: [5, 4, 3, 3], sway: 1 }); for (let k = 0; k < (fineness ? 5 : 3); k++) { const t = .45 + k * .14, b = a + k * 2.2; s.blade(b, .26, .019, .10 - k * .01, 1.6, k % 2 ? '#c6d56c' : '#a0c056', [x + lx * t * t, h * t, z + lz * t * t], { tip: '#e4e6a0', joints: [4, 3, 2, 1] }); } } return s; },
  reed: () => { const s = S(); for (let i = 0; i < 10; i++) s.blade(i * 2.4, .3, .034, 1.2 + (i % 3) * .2, .2, i % 2 ? '#84ba5e' : '#9ccb6d', [cos(i) * .05, 0, sin(i) * .05], { tip: '#c9e08d' }); for (const [x, z] of [[.1, .1], [-.12, .02]]) { s.limb([[x * .4, 0, z * .4], [x, 1.62, z]], [.014, .012], '#9ccb6d', { sides: [6, 5, 4, 3], sway: 1 }).bead([x, 1.45, z], [.048, .19, .048], '#9d6a43', { detail: [3, 2, 2, 1] }); } return s; },
  flower: () => { const s = S(); [[0, 0, '#ffffff', .34], [.24, .12, '#ffd95a', .28], [-.2, .16, '#ff9fb4', .30], [.05, -.22, '#ffffff', .26], [-.16, -.12, '#ffd95a', .22]].forEach(([x, z, c, h], k) => { s.limb([[x * .8, 0, z * .8], [x, h, z]], [.014, .012], '#6fb95d', { sides: [6, 5, 4, 3], sway: 1 }); if (!fineness) { s.bead([x, h, z], [.085, .045, .085], c); return; } for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + k; s.bead([x + cos(a) * .052, h + .008, z + sin(a) * .052], [.034, .018, .034], c, { shade: .06, detail: [2, 1, 0, 0] }); } s.bead([x, h + .018, z], [.028, .022, .028], c === '#ffd95a' ? '#f0a53a' : '#ffce4d', { shade: .1, detail: [2, 1, 0, 0] }); }); for (let i = 0; i < 6; i++) s.blade(i * 2.4, .2, .035, .15, .6, i % 2 ? '#6fbd5f' : '#8ccc6c'); return s; },
  // Taiwan lily: white trumpets that nod to the side.
  lily: () => { const s = S(); for (let i = 0; i < 9; i++) s.blade(i * 2.4, .30, .036, .30 + (i % 3) * .06, .5, '#6fbd66', [0, 0, 0], { tip: '#a3d886' }); [[.02, 0, .75, .5], [.17, .1, .58, 1.6], [-.12, .06, .64, -1.0]].forEach(([x, z, h, a]) => { s.limb([[0, 0, 0], [x * .7, h * .6, z * .7], [x, h, z]], [.018, .016, .014], '#6fbd66', { sides: [6, 5, 4, 3], sway: 1 }); const way = V(sin(a), -.18, cos(a)).normalize(), side = V(0, 0, 0).crossVectors(way, V(0, 1, 0)).normalize(), over = V(0, 0, 0).crossVectors(side, way), at = k => [x + way.x * k, h + .01 + way.y * k, z + way.z * k];
      s.limb([at(0), at(.07), at(.17)], [.016, .026, .046], '#fbfcf2', { sway: 1, shade: .10 }); for (let i = 0; i < 6; i++) { const b = i / 6 * TAU, out = side.clone().multiplyScalar(cos(b)).addScaledVector(over, sin(b)), from = V(...at(.14)).addScaledVector(out, .038); s.petal(from.toArray(), way.clone().addScaledVector(out, .75), out.clone().multiplyScalar(-1).addScaledVector(way, .75), .125, .040, '#ffffff', { curl: -.42, rows: [4, 3, 2, 2] }); } for (let i = 0; i < 3; i++) { const b = i * 2.1; s.bead([at(.20)[0] + side.x * cos(b) * .018, at(.20)[1] + sin(b) * .018, at(.20)[2] + side.z * cos(b) * .018], .012, '#e9a83c', { shade: .1, detail: [1, 0, 0, 0] }); } }); return s; },
  rock: () => S().puff([0, .32, 0], [.85, .55, .7], '#bdb7ac', { detail: 3, lump: .11, seed: 4, sway: 0, shade: .26 }).puff([.72, .18, .25], [.42, .30, .38], '#aba59a', { detail: 2, lump: .10, seed: 7, sway: 0, shade: .24 }),
  boulder: () => S().puff([0, .75, 0], [1.6, 1.2, 1.3], '#aeaba6', { detail: 3, lump: .12, seed: 2.4, sway: 0, shade: .28 }).puff([1.35, .4, .5], [.8, .6, .7], '#9f9c96', { detail: 3, lump: .10, seed: 8, sway: 0, shade: .26 }).foliage([[-.15, 1.72, 0, .85, .22, .7], [.45, 1.62, .25, .5, .18, .42]], ['#5b8f4a', '#86b85c', '#b3d577'], { clumps: 22, swell: .16, seed: 3, detail: [6, 4, 3, 1], sway: 0, grain: 2 }),
  marble: () => S().slab([0, -.1, 0], .82, 2.7, '#f3f4f3', .3, .05).slab([1.05, -.1, .25], .62, 1.7, '#dfe6e8', .8, -.06).slab([-.95, -.1, .15], .58, 1.35, '#e9eceb', .1, .08).slab([.35, -.1, .85], .45, .8, '#cfd9dd', .5),
  coralrock: () => S().puff([0, .5, 0], [1.05, .8, .9], '#efe7d4', { detail: 3, lump: .15, seed: 6, sway: 0, shade: .28 }).puff([.7, .3, .4], [.55, .5, .5], '#e2d8c2', { detail: 3, lump: .14, seed: 2, sway: 0, shade: .28 }).puff([.1, 1.15, 0], [.5, .4, .45], '#f7f0e0', { detail: 3, lump: .14, seed: 1, sway: 0 }).puff([-.62, .3, .5], [.42, .36, .38], '#eadfc9', { detail: 2, lump: .14, seed: 9, sway: 0, shade: .24 }),
  log: () => S().limb([[-1.3, .34, 0], [-.4, .36, .03], [.5, .33, -.02], [1.3, .34, 0]], [.40, .37, .36, .38], '#a07650', { sway: 0, sides: [18, 14, 10, 7], mark: (t, a) => sin(a * 6 + t * 2) > .45 ? ['#83593b', .5] : null }).puff([1.29, .34, 0], [.05, .355, .355], '#e3c08f', { detail: 2, lump: 0, sway: 0, shade: .08 }).puff([-1.29, .34, 0], [.05, .375, .375], '#e3c08f', { detail: 2, lump: 0, sway: 0, shade: .08 }).puff([1.325, .34, 0], [.02, .16, .16], '#c99c68', { detail: 2, lump: 0, sway: 0, shade: 0 }).foliage([[.3, .66, .05, .55, .12, .28], [-.25, .66, -.02, .4, .10, .24]], ['#4f8f49', '#84c062', '#b3dc7c'], { clumps: 20, swell: .16, seed: 5, detail: [6, 4, 3, 1], sway: 0, grain: 2 }),
  stump: () => S().limb([[0, -.1, 0], [0, .55, 0]], [.38, .34], '#a07650', { sway: 0, flare: .4, sides: [18, 14, 10, 7], mark: (t, a) => sin(a * 7) > .45 ? ['#83593b', .5] : null }).puff([0, .54, 0], [.335, .05, .335], '#e3c08f', { detail: 2, lump: 0, sway: 0, shade: 0 }).puff([.03, .575, .02], [.15, .022, .15], '#c99c68', { detail: 2, lump: 0, sway: 0, shade: 0 }),
  // A bank of earth with the mouth of a burrow at its foot, and the soil that came out of it.
  mound: () => { const s = S().puff([0, .1, 0], [1.9, .95, 1.4], '#cf8f5d', { detail: 3, lump: .08, seed: 3, sway: 0, shade: .2, flat: .3 }).puff([0, .20, 1.17], [.62, .52, .20], '#a96a40', { detail: 3, lump: .06, sway: 0, shade: .1 }).puff([0, .20, 1.24], [.47, .41, .19], '#33201a', { detail: 3, lump: .02, sway: 0, shade: 0 }); for (let i = 0; i < 15; i++) { const side = i % 2 ? 1 : -1, r = .55 + (i % 5) * .13; s.bead([side * r, .03 + (i % 3) * .02, 1.30 + (i * 7 % 6) * .09], [.12 - (i % 4) * .015, .075, .11], ['#c98253', '#b9713f', '#dda070'][i % 3], { sway: 0, detail: [2, 1, 1, 0] }); } return s; },
  // An ants' nest: a rough cone of carried earth, wide at the foot, with a few small doors.
  anthill: () => { const s = S().puff([0, .02, 0], [.70, .30, .68], '#c07a4b', { detail: 3, lump: .07, seed: 5, sway: 0, shade: .16 }).puff([.02, .20, 0], [.50, .42, .48], '#c98455', { detail: 3, lump: .08, seed: 8, sway: 0, shade: .12 }).puff([-.02, .46, .01], [.28, .32, .27], '#d39363', { detail: 2, lump: .08, seed: 2, sway: 0, shade: .10 }); if (fineness) for (let i = 0; i < 30; i++) { const a = i * 2.4, t = (i % 10) / 10, r = .70 - t * .46; s.bead([cos(a) * r, .05 + t * .56, sin(a) * r * .97], [.050 - (i % 3) * .008, .034, .048], i % 3 ? '#dba372' : '#ad6b3d', { sway: 0, detail: [1, 1, 0, 0] }); } for (const [a, y, r] of [[.5, .40, .40], [2.6, .34, .45], [4.4, .52, .29]]) s.bead([cos(a) * r, y, sin(a) * r], [.045, .038, .045], '#3a2318', { sway: 0, shade: 0, detail: [2, 1, 1, 0] }); return s; },
  hive: () => S().puff([0, 0, 0], [.36, .46, .34], '#f0b340', { detail: 3, lump: .04, sway: .1 }).bead([0, -.12, .30], [.10, .09, .06], '#6b3f22', { sway: .1 }),
};
const SOLID = { sapling: .3, 'cherry-young': .4, 'cherry-bird': .4, 'fig-young': .9, 'fig-bird': .9, bischofia: .55, 'bischofia-young': .55, shrub: .62, berry: .66, beetree: .5, rubtree: .42,  camphor: .55, round: .4, cherry: .4, koelreuteria: .4, elaeocarpus: .4, lagerstroemia: .4, fig: .9, oak: .5, cypress: .62, fir: .7, hemlock: .5, treefern: .4, pandanus: .6, mangrove: .8, bamboo: .7, pittosporum: .85, rock: 1.0, boulder: 1.85, marble: 1.5, coralrock: 1.25, log: 1.35, stump: .5, mound: 1.45, anthill: .75 };
export const solidRadius = kind => SOLID[kind] ?? 0;

// What grows where: `open` between the homes, `home` round the edge of the home, `low` on its floor, and `extra`
// what each milestone brings.
const PLANTING = {
  foothill: { open: ['camphor', 'round', 'round', 'round'], home: ['camphor', 'round', 'round'], low: ['alpinia', 'flower', 'grass', 'shrub'], extra: ['cherry', 'boulder', 'fig'], rock: 'rock' },
  dune: { open: ['pittosporum', 'round', 'silvergrass'], home: ['pittosporum', 'pandanus', 'silvergrass'], low: ['silvergrass', 'grass', 'grass', 'flower'], extra: ['alpinia', 'silvergrass', 'pandanus'], rock: 'rock' },
  'spoonbill-lagoon': { open: ['round', 'pittosporum', 'silvergrass'], home: ['mangrove', 'mangrove', 'reed'], low: ['reed', 'grass'], extra: ['mangrove', 'reed', 'mangrove'], rock: 'rock' },
  coral: { open: ['fig', 'round', 'camphor'], home: ['fig', 'round', 'pandanus'], low: ['shrub', 'berry', 'fern', 'flower'], extra: ['fig', 'coralrock', 'bamboo'], rock: 'coralrock' },
  'fern-ridge': { open: ['fig', 'elaeocarpus', 'camphor'], home: ['elaeocarpus', 'camphor', 'bamboo'], low: ['alpinia', 'fern', 'grass', 'fern', 'berry', 'flower'], extra: ['fig', 'berry', 'elaeocarpus'], rock: 'rock' },
  cape: { open: ['pandanus', 'silvergrass', 'round'], home: ['pandanus', 'pittosporum', 'round'], low: ['grass', 'silvergrass', 'flower', 'grass'], extra: ['pandanus', 'coralrock', 'round'], rock: 'coralrock' },
  'log-valley': { open: ['lagerstroemia', 'zanthoxylum', 'round', 'silvergrass'], home: ['zanthoxylum', 'lagerstroemia', 'camphor', 'zanthoxylum'], low: ['fern', 'alpinia', 'grass'], extra: ['lagerstroemia', 'mound', 'bamboo'], rock: 'rock' },
  rift: { open: ['round', 'camphor', 'koelreuteria'], home: ['koelreuteria', 'round', 'bamboo'], low: ['grass', 'silvergrass', 'flower'], extra: ['koelreuteria', 'boulder', 'bamboo'], rock: 'rock' },
  gorge: { open: ['hemlock', 'oak', 'marble'], home: ['oak', 'zanthoxylum', 'hemlock'], low: ['fern', 'lily', 'shrub'], extra: ['marble', 'oak', 'marble'], rock: 'marble' },
  mist: { open: ['cypress', 'cypress', 'treefern'], home: ['cypress', 'cypress', 'treefern'], low: ['fern', 'fern', 'shrub'], extra: ['cypress', 'treefern', 'boulder'], rock: 'boulder' },
  'rain-pool': { open: ['treefern', 'round', 'elaeocarpus'], home: ['treefern', 'elaeocarpus', 'lagerstroemia'], low: ['alpinia', 'fern', 'flower', 'reed'], extra: ['pittosporum', 'lagerstroemia', 'treefern'], rock: 'rock' },
  ridge: { open: ['lagerstroemia', 'round', 'silvergrass'], home: ['lagerstroemia', 'pittosporum', 'zanthoxylum'], low: ['silvergrass', 'grass', 'shrub'], extra: ['pittosporum', 'boulder', 'elaeocarpus'], rock: 'boulder' },
  'spring-creek': { open: ['fir', 'hemlock', 'oak'], home: ['oak', 'fir', 'hemlock'], low: ['fern', 'lily', 'shrub'], extra: ['elaeocarpus', 'boulder', 'cherry'], rock: 'boulder' },
  alpine: { open: ['cane', 'fir', 'cane'], home: ['fir', 'cane', 'cane'], low: ['cane', 'cane', 'lily', 'flower'], extra: ['fir', 'boulder', 'lily'], rock: 'boulder' },
  saddle: { open: ['hemlock', 'fir', 'oak'], home: ['hemlock', 'fir', 'oak'], low: ['cane', 'fern', 'lily', 'grass', 'fern', 'cane', 'shrub'], extra: ['hemlock', 'log', 'boulder'], rock: 'rock' },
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

// Plants keep their place and their size however the view moves. Only leaves right in front of the lens dissolve, so that
// a camera pushed into a crown does not end up looking at the inside of it: `lens` is how far that reaches.
export const lens = { value: 2.6 };
const material = new THREE.MeshLambertMaterial({ vertexColors: true });
material.onBeforeCompile = shader => {
  Object.assign(shader.uniforms, { growth: world.growth, sway: world.time, lens });
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute float bend; attribute vec3 place; uniform float growth[${REGION_COUNT}], sway;`)
    .replace('#include <begin_vertex>', `float up = clamp((growth[int(place.x + .5)] - place.y) * 1.6, 0., 1.), pop = up <= 0. ? 0. : 1. + 1.6 * pow(up - 1., 3.) + .6 * pow(up - 1., 2.);
      vec3 transformed = position * max(pop, .0001); float gust = sin(sway * 1.25 + place.z) * .5 + sin(sway * 2.3 + place.z * 1.7) * .25; transformed.x += gust * bend * bend * .0062; transformed.z += gust * bend * bend * .0035;`);
  leafy(shader);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float lens;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  if (length(vViewPosition) < lens && smoothstep(lens * .35, lens, length(vViewPosition)) < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard;`);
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
    if (Object.values(SITES).some(site => !site.sea && Math.abs(px - site.x) < site.rx + 1 && pz > site.z && pz < site.z1 + (STEPS[step] + 7 - site.floor) / .66)) { if (random() < .5) add('grass', px, openGround(px, pz) - .03, pz, .9 + random() * .4, region, .5 + random() * .4); continue; }
    if (inSummit(px, pz)) continue;
    // Nor behind a cliff that would hide its stem: only a crown would stick out of the ground.
    if ([1.5, 3, 4.5, 6, 8, 10, 13].some(d => groundAt(px, pz + d) - groundAt(px, pz) > d * .67 + .8)) continue;
    const kind = kit.open[Math.floor(random() * kit.open.length)]; add(kind, px, openGround(px, pz) - .05, pz, .8 + random() * .55, region, .2 + random() * .75, { open: true });
  }
  random = randomFrom(90_211); for (const fill of later) fill();
  list.places = keepPlaces(list); void ISLES; void POOLS; void RIVER; void free; void terraces;
  return list;
}

const models = new Map();
export function plantGeometry(kind, fine = 2) { const key = `${kind}:${fine}`; if (!models.has(key)) { fineness = fine; models.set(key, KINDS[kind]().done(kind)); fineness = 2; } return models.get(key); }

// Shadows shrink and grow with the plants.
const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = shader => { Object.assign(shader.uniforms, { growth: world.growth }); shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 place; uniform float growth[${REGION_COUNT}];`).replace('#include <begin_vertex>', 'vec3 transformed = position * max(clamp((growth[int(place.x + .5)] - place.y) * 1.6, 0., 1.), .0001);'); };
// One plant on its own, that can be made larger while it grows. `level(eye, scale)` picks how finely it is drawn.
export function soloPlant(kind, { x, y, z, turn = 0, region = 0 }) {
  const place = new THREE.InstancedBufferAttribute(new Float32Array([region, -1, x * .11 + z * .07]), 3), levels = [4, 2, 1, 0].map(fine => { const base = plantGeometry(kind, fine), g = new THREE.BufferGeometry(); g.setIndex(base.index); for (const [name, value] of Object.entries(base.attributes)) g.setAttribute(name, value); g.setAttribute('place', place); g.boundingSphere = base.boundingSphere; g.boundingBox = base.boundingBox; return g; });
  const mesh = new THREE.InstancedMesh(levels[1], material, 1); mesh.setMatrixAt(0, new THREE.Matrix4()); mesh.computeBoundingSphere(); mesh.position.set(x, y, z); mesh.rotation.y = turn; mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = depth; mesh.name = kind;
  mesh.level = (eye, scale = 1) => { const d = (mesh.position.distanceTo(eye) - 3) * scale; mesh.geometry = levels[d < 7 ? 0 : d < 24 ? 1 : d < 58 ? 2 : 3]; }; return mesh;
}

const SLABS = 12;
export function makeFlora(list = plan()) {
  const all = new THREE.Group(), group = new THREE.Group(), shade = new THREE.Group(), slots = new Map(), dummy = new THREE.Object3D(), tone = new THREE.Color();
  for (const item of list) { const slab = min(SLABS - 1, max(0, Math.floor((item.x - BOUNDS.x0) / (BOUNDS.x1 - BOUNDS.x0) * SLABS))) * 10 + max(0, min(9, Math.floor((item.z - BOUNDS.z0) / 48))), key = `${item.kind}:${slab}`; if (!slots.has(key)) slots.set(key, []); slots.get(key).push(item); }
  for (const [key, items] of slots) {
    const kind = key.split(':')[0], place = new THREE.InstancedBufferAttribute(new Float32Array(items.flatMap(({ region, rank, x, z }) => [region, rank, x * .11 + z * .07])), 3);
    const levels = [4, 2, 1, 0, -1].map(fine => { const base = plantGeometry(kind, fine), g = new THREE.BufferGeometry(); g.setIndex(base.index); for (const [name, value] of Object.entries(base.attributes)) g.setAttribute(name, value); g.setAttribute('place', place); g.boundingSphere = base.boundingSphere; g.boundingBox = base.boundingBox; return g; });
    const mesh = new THREE.InstancedMesh(levels[2], material, items.length); mesh.receiveShadow = true; mesh.name = kind; mesh.userData.levels = levels;
    items.forEach(({ x, y, z, size, turn }, i) => { dummy.position.set(x, y, z); dummy.rotation.y = turn; dummy.scale.setScalar(size); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); mesh.setColorAt(i, tone.setScalar(.93 + noise(x, z, 5) * .14)); });
    mesh.computeBoundingSphere(); group.add(mesh);
    // Its shadow is cast by a simpler twin, which is there only while shadows are drawn.
    const twin = mesh.userData.twin = new THREE.InstancedMesh(levels[4], material, 0); twin.instanceMatrix = mesh.instanceMatrix; twin.boundingSphere = mesh.boundingSphere; twin.castShadow = true; twin.name = `${kind} shadow`; twin.onBeforeShadow = () => { twin.count = items.length; }; twin.onAfterShadow = () => { twin.count = 0; }; shade.add(twin);
  }
  for (const twin of shade.children) twin.customDepthMaterial = depth;
  group.name = 'flora'; shade.name = 'flora shadows'; all.add(group, shade);
  return { group: all, list, focus(eye, scale = 1) { for (const mesh of group.children) { const d = (mesh.boundingSphere.center.distanceTo(eye) - mesh.boundingSphere.radius * .8) * scale, level = d < 7 ? 0 : d < 22 ? 1 : d < 54 ? 2 : 3; const { levels, twin } = mesh.userData; if (mesh.geometry !== levels[level]) { mesh.geometry = levels[level]; twin.geometry = levels[level < 2 ? 2 : 4]; } } } };
}

// Bare summits above the highest terrace, capped with snow.
export function makePeaks() {
  const shape = S(), white = new THREE.Color('#ffffff');
  for (const [x, z, r, h] of PEAKS) {
    const g = new THREE.ConeGeometry(r, h, 56, 22, true), p = g.getAttribute('position'), y0 = STEPS[max(1, stepAt(x, z))] - .6;
    // Rounded shoulders and a few broad ridges, all of it smooth.
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) + h / 2, t = 1 - y / h, a = Math.atan2(p.getZ(i), p.getX(i)), ridge = (cos(a * 3 + x) * .5 + cos(a * 5 + z * 2 + t * 2) * .3) * .17 * min(1, t * 2.4), w = 1 + ridge + (noise(cos(a) * 2.4 + x, sin(a) * 2.4 + y * .22, 70) - .5) * .26 * min(1, t * 3); p.setXYZ(i, p.getX(i) * w, h * (1 - (t * t * .32 + t * .68)) * (t < .12 ? .985 : 1), p.getZ(i) * w); }
    g.computeVertexNormals(); const n = g.getAttribute('normal'), row = 57; for (let i = 0; i < p.count; i += row) for (const key of ['X', 'Y', 'Z']) { const v = (n[`get${key}`](i) + n[`get${key}`](i + row - 1)) / 2; n[`set${key}`](i, v); n[`set${key}`](i + row - 1, v); }
    const flat = g.toNonIndexed(), q = flat.getAttribute('position'), m = flat.getAttribute('normal'), c = white;
    for (let i = 0; i < q.count; i++) { shape.color.push(c.r, c.g, c.b); shape.position.push(q.getX(i) + x, q.getY(i) + y0, q.getZ(i) + z); shape.normal.push(m.getX(i), m.getY(i), m.getZ(i)); shape.bend.push(0); shape.leaf.push(q.getY(i) / h, 0, 0, -1); }
  }
  return shape.done('peaks');
}
// Meadow, scrub, bare rock and snow by height; where they meet, each point is worked out for itself, so the snow line is a clean soft curve.
export function peakMaterial() {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 leaf; varying float rise; varying vec3 spot;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  rise = leaf.x; spot = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float rise; varying vec3 spot;').replace('#include <color_fragment>', `float tongue = sin(spot.x * .83 + sin(spot.z * .61) * 1.3) * .055 + sin(spot.z * .97 - spot.x * .43 + 2.) * .045 + sin(spot.x * 2.1 + spot.z * 1.7) * .018, y = rise + tongue * smoothstep(.05, .3, rise);
      vec3 tone = mix(vec3(.153, .392, .125), vec3(.212, .310, .174), smoothstep(.05, .17, y)); tone = mix(tone, vec3(.300, .283, .323), smoothstep(.24, .37, y)); tone *= .96 + .08 * sin(spot.y * 2.3 + spot.x * .6); diffuseColor.rgb = mix(tone, vec3(1.), smoothstep(.605, .64, y));`);
  };
  return material;
}
