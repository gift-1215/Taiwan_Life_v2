// Everything that is neither a walking mammal nor a bird.
import { Sculpt, TAU, cells, lerp, pebbles } from './sculpt.js';

const sides = [1, -1], hands = [[1, 'L'], [-1, 'R']];

// A swimmer is one long body with a chain of joints: `spine1` leads, the last one carries the tail fin.
function swimmer(id, { grain, points, rings, count, paint, at }, decorate) {
  const f = new Sculpt({ grain, points }), nose = rings.at(-1)[0], tail = rings[0][0], names = [];
  // The body turns about a point just ahead of its middle; joints run back from there.
  f.bone('body', null, at); f.bone('head', 'body', [0, at[1], at[2] + (nose - at[2]) * .30]);
  for (let i = 1; i <= count; i++) names.push(f.bone(`spine${i}`, i === 1 ? 'body' : `spine${i - 1}`, [0, lerp(at[1], rings[0][1], i / (count + .6)), at[2] + (tail - at[2]) * (i - .4) / (count + .2)]));
  const skinAt = z => {
    if (z >= f.at('head').z) return 'head';
    if (z >= at[2]) return [['body', 1 - (z - at[2]) / (f.at('head').z - at[2])], ['head', (z - at[2]) / (f.at('head').z - at[2])]];
    const chain = ['body', ...names], points = chain.map(name => f.at(name).z);
    for (let i = 0; i < chain.length - 1; i++) if (z >= points[i + 1]) { const t = (points[i] - z) / (points[i] - points[i + 1]); return [[chain[i], 1 - t], [chain[i + 1], t]]; }
    return names.at(-1);
  };
  const trunk = f.loft({ paint, rings: rings.map(([z, y, w, up, down, sq = 0]) => ({ c: [0, y, z], w, up, down, sq, skin: skinAt(z) })) });
  decorate({ f, trunk, skinAt, last: names.at(-1) });
  return Object.assign(f.finish(id), { plan: 'swimmer', legs: [], spine: names });
}

export const others = {
  // 櫻花鉤吻鮭: blue-black back, silver belly, a row of dark ovals along the side.
  salmon() {
    const back = '#5f7f92', side = '#dfe6e0', belly = '#fffaf0', mark = '#48606f', fin = '#e8b56c';
    return swimmer('salmon', { at: [0, .34, .16], count: 4, points: 1900, paint: ({ out, z }) => { const tail = Math.max(0, Math.min(1, (-.52 - z) / .36)); return out.y > .30 - tail * tail * 1.7 ? back : out.y < -.45 ? belly : side; },
      rings: [[-1.02, .34, .030, .070, .070], [-.84, .34, .052, .092, .090], [-.56, .34, .110, .165, .155], [-.14, .34, .185, .262, .250], [.24, .34, .200, .275, .262], [.54, .33, .180, .235, .230], [.76, .31, .128, .165, .165], [.90, .30, .070, .090, .090]] },
    ({ f, trunk, skinAt, last }) => {
      for (const s of [0, 1]) for (let i = 0; i < 8; i++) { const t = .17 + i * .085, wide = .030 + Math.sin((i + 1) / 9 * Math.PI) * .014; f.ribbon(trunk, [[t, (s ? .5 : 0) + (s ? 1 : -1) * .040, wide * .7], [t, s ? .5 : 0, wide * 1.1], [t, (s ? .5 : 0) + (s ? -1 : 1) * .045, wide * .7]], mark); }
      f.eyes({ x: .134, y: .372, z: .690, r: .046, turn: 1.10, parent: 'head', deep: .5, ring: '#f3d79a', halo: 1.22 });
      for (const up of sides) f.fin({ points: [[0, .34 + up * .03, -.94], [0, .34 + up * .11, -1.07], [0, .34 + up * .19, -1.19]], chords: [.15, .23, .15], thick: [.034, .026, .020], along: [0, .8, up * 1], skins: [[[last, 1]], last, last], paint: back, k: .05 });
      f.fin({ points: [[0, .54, .06], [0, .66, -.01], [0, .74, -.08]], chords: [.36, .28, .15], thick: [.036, .028, .018], skins: [skinAt(.06), skinAt(-.02), skinAt(-.10)], paint: back });
      f.fin({ points: [[0, .45, -.62], [0, .53, -.68], [0, .57, -.74]], chords: [.12, .10, .05], thick: .020, skin: skinAt(-.66), paint: back });
      f.fin({ points: [[0, .20, -.54], [0, .09, -.62], [0, .02, -.70]], chords: [.22, .17, .07], thick: .022, skin: skinAt(-.58), paint: fin });
      for (const [x, s] of hands) {
        f.bone(`fin${s}`, 'head', [.15 * x, .20, .44]);
        f.fin({ points: [[.14 * x, .20, .42], [.24 * x, .13, .32], [.34 * x, .08, .20]], chords: [.14, .16, .07], thick: [.032, .026, .018], skins: [[['head', .4], [`fin${s}`, .6]], `fin${s}`, `fin${s}`], paint: fin });
        f.fin({ points: [[.09 * x, .12, -.12], [.16 * x, .05, -.20], [.22 * x, .0, -.29]], chords: [.13, .13, .05], thick: .022, skin: skinAt(-.12), paint: fin });
      }
    });
  },

  // 抹香鯨: a third of the animal is its square head; blowhole at the left front, low hump, broad flukes.
  whale() {
    const slate = '#6d7a8e', pale = '#c4cddb', ink = '#39414f';
    return swimmer('whale', { grain: .055, points: 2300, at: [0, 0, .4], count: 4, paint: ({ out, z }) => out.y < -.78 && z > .2 && z < 3.0 ? pale : slate,
      rings: [[-3.75, .05, .13, .13, .13], [-3.1, .05, .22, .25, .24], [-2.1, .02, .50, .54, .48], [-.8, 0, .86, .82, .76], [.6, 0, 1.00, .94, .88, .15], [1.7, .06, .98, .92, .84, .35], [2.6, .12, .91, .87, .74, .5], [3.1, .14, .82, .78, .62, .5]] },
    ({ f, skinAt, last }) => {
      f.eyes({ x: .945, y: -.34, z: 1.62, r: .085, turn: 1.45, parent: 'head', deep: .5, lid: '#2c333e' });
      f.bone('jaw', 'head', [0, -.58, 1.7]); f.fine.jaw = { grain: .026, points: 300 };
      f.loft({ piece: 'jaw', caps: .8, paint: pale, rings: [[1.45, -.50, .28, .18, .24], [2.05, -.56, .24, .18, .22], [2.62, -.56, .16, .14, .16]].map(([z, y, w, up, down]) => ({ c: [0, y, z], w, up, down, sq: 0, skin: 'jaw' })) });
      f.spot({ at: [.24, .98, 2.72], size: .070, stretch: 1.7, color: ink, turn: .3 });
      f.fin({ points: [[0, .58, -.85], [0, .86, -1.05], [0, .98, -1.22]], chords: [1.05, .62, .22], thick: [.20, .14, .07], skin: skinAt(-1), paint: slate, k: .22 });
      for (const [z, h] of [[-1.75, .16], [-2.15, .13], [-2.5, .10]]) f.blob({ c: [0, .50 + (z + 1.75) * .30, z], r: [.10, h, .16], skin: skinAt(z), paint: slate, k: .14 });
      for (const [x] of hands) f.fin({ points: [[-.06 * x, .05, -3.60], [.46 * x, .06, -3.86], [.94 * x, .07, -4.16], [1.26 * x, .08, -4.42]], chords: [.70, .78, .60, .30], thick: [.13, .115, .085, .055], along: [0, 0, 1], skin: last, paint: slate, k: .16 });
      for (const [x, s] of hands) { f.bone(`fin${s}`, 'body', [.80 * x, -.48, 1.05]); f.fin({ points: [[.74 * x, -.44, 1.05], [1.12 * x, -.66, .84], [1.50 * x, -.86, .60]], chords: [.56, .58, .30], thick: [.13, .10, .06], skins: [[['body', .5], [`fin${s}`, .5]], `fin${s}`, `fin${s}`], paint: ink, k: .10 }); }
    });
  },

  // 臺灣白海豚: born dark grey, pink-white when grown, a low hump under the fin and a long beak.
  dolphin({ young = false } = {}) {
    const pink = young ? '#8d99aa' : '#ffc7c9', belly = young ? '#b7c1cc' : '#fff1ee', spot = young ? '#6b7686' : '#e0a5ab';
    return swimmer('dolphin', { grain: .034, points: 2000, at: [0, 0, .22], count: 4, paint: ({ out }) => out.y < -.45 ? belly : pink,
      rings: [[-1.66, .02, .060, .070, .070], [-1.34, .02, .105, .135, .125], [-.78, .01, .265, .285, .265], [-.14, 0, .380, .370, .360], [.44, 0, .390, .375, .362], [.84, .02, .340, .340, .306], [1.06, .02, .260, .260, .226], [1.20, -.04, .125, .095, .095], [1.46, -.07, .082, .058, .064], [1.54, -.075, .060, .044, .048]] },
    ({ f, trunk, last }) => {
      f.eyes({ x: .285, y: .050, z: .945, r: .050, turn: 1.05, parent: 'head', deep: .5, lid: '#8c5a62' });
      f.tube({ points: [[-.20, -.050, 1.06], [-.10, -.088, 1.30], [-.045, -.100, 1.52]], r: .010, skin: 'head', paint: '#c98d94', sides: 6 }); f.tube({ points: [[.20, -.050, 1.06], [.10, -.088, 1.30], [.045, -.100, 1.52]], r: .010, skin: 'head', paint: '#c98d94', sides: 6 });
      f.fin({ points: [[0, .28, .00], [0, .45, -.10], [0, .60, -.25]], chords: [1.10, .56, .22], thick: [.18, .095, .050], skin: 'body', paint: pink, k: .30 });
      for (const [x] of hands) f.fin({ points: [[0, .02, -1.60], [.24 * x, .02, -1.74], [.42 * x, .02, -1.86], [.56 * x, .02, -2.02]], chords: [.26, .32, .25, .09], thick: [.055, .045, .034, .022], skin: last, paint: pink, k: .08 });
      for (const [x, s] of hands) { f.bone(`fin${s}`, 'body', [.29 * x, -.17, .54]); f.fin({ points: [[.26 * x, -.15, .54], [.44 * x, -.27, .42], [.60 * x, -.38, .26]], chords: [.26, .26, .11], thick: [.060, .046, .028], skins: [[['body', .5], [`fin${s}`, .5]], `fin${s}`, `fin${s}`], paint: pink }); }
      for (const [along, turn, size] of [[.46, .13, .026], [.60, .09, .022], [.66, .39, .026], [.53, .36, .022]]) f.patch(trunk, along, turn, { size, color: spot });
    });
  },

  // 綠蠵龜: a smooth heart-shaped shell in big plates with pale seams, long front flippers like wings.
  turtle() {
    const plate = '#a07f49', dark = '#8a6b3c', seam = '#d9c08a', rim = '#cdb072', skin = '#a9b583', scale = '#6d7b56', belly = '#ffeebd';
    const f = new Sculpt({ points: 2300 }); f.bone('body', null, [0, .30, 0]); f.bone('neck', 'body', [0, .30, .60]); f.bone('head', 'neck', [0, .34, .84]);
    const scutes = [[0, .52], [0, .22], [0, -.10], [0, -.42], [0, -.72], ...sides.flatMap(x => [[.42 * x, .36], [.48 * x, .03], [.44 * x, -.32], [.32 * x, -.62]])], leather = (x, z) => pebbles(x, z, .125).near < .34 ? scale : skin;
    f.loft({ k: .04, paint: ({ out }) => out.y < .1 ? belly : skin, rings: [[-.82, .25, .14, .09, .07], [-.52, .25, .50, .15, .12], [0, .26, .64, .18, .16], [.44, .27, .50, .17, .15], [.70, .28, .24, .13, .12]].map(([z, y, w, up, down]) => ({ c: [0, y, z], w, up, down, skin: 'body', sq: 0 })) });
    f.loft({ k: .02, caps: .5, rings: [[-.88, .33, .20, .10, .06], [-.62, .34, .50, .24, .07], [-.18, .35, .73, .33, .08], [.26, .36, .72, .31, .08], [.58, .36, .52, .22, .07], [.74, .35, .28, .12, .06]].map(([z, y, w, up, down]) => ({ c: [0, y, z], w, up, down, sq: 0, skin: 'body' })),
      paint: ({ x, z, rise }) => { const wide = 1 - Math.hypot(x / .76, (z + .07) / .90), a = Math.atan2(x, z + .07) / TAU * 22; if (wide < .13 || rise < .22) return Math.abs(a - Math.round(a)) < .055 || Math.abs(wide - .13) < .012 && rise > .22 ? seam : rim; const { seam: gap, near } = cells(x, z, scutes); return gap < .030 ? seam : near < .115 ? plate : dark; } });
    f.loft({ axis: 'z', k: .08, paint: ({ out, x, z }) => out.y < -.3 ? belly : leather(x, z), rings: [{ c: [0, .29, .50], w: .20, up: .13, skin: 'body', sq: 0 }, { c: [0, .31, .68], w: .17, up: .13, skin: [['neck', .7], ['body', .3]], sq: 0 }, { c: [0, .34, .84], w: .17, up: .14, skin: 'head', sq: 0 }] });
    f.loft({ paint: ({ out, x, z }) => out.y < -.35 ? belly : out.y > .30 ? leather(x * 1.02, z + .03) : skin, rings: [[.78, .35, .15, .13, .12], [.90, .37, .225, .195, .17], [1.05, .37, .235, .195, .175], [1.18, .345, .180, .150, .145], [1.27, .32, .105, .09, .09]].map(([z, y, w, up, down]) => ({ c: [0, y, z], w, up, down, skin: 'head', sq: 0 })) });
    f.eyes({ x: .185, y: .385, z: 1.095, r: .054, turn: .90, parent: 'head', deep: .5 });
    for (const [x, s] of hands) {
      f.bone(`f${s}U`, 'body', [.44 * x, .28, .50]); f.bone(`f${s}L`, `f${s}U`, [.84 * x, .27, .42]); const wing = ({ x, z, rise, out }) => out.y < -.25 ? belly : leather(x, z);
      f.fin({ points: [[.40 * x, .28, .50], [.67 * x, .275, .49], [.94 * x, .27, .38], [1.19 * x, .26, .17], [1.38 * x, .25, -.08]], chords: [.30, .37, .36, .30, .19], thick: [.080, .072, .062, .050, .038], skins: [[['body', .4], [`f${s}U`, .6]], `f${s}U`, [[`f${s}U`, .55], [`f${s}L`, .45]], [[`f${s}U`, .15], [`f${s}L`, .85]], `f${s}L`], along: [.42 * x, 0, .90], paint: wing, k: .05 });
      f.bone(`h${s}U`, 'body', [.40 * x, .26, -.58]);
      f.fin({ points: [[.36 * x, .26, -.56], [.56 * x, .25, -.74], [.70 * x, .24, -.94]], chords: [.26, .27, .15], thick: [.066, .054, .034], skins: [[['body', .4], [`h${s}U`, .6]], `h${s}U`, `h${s}U`], along: [.80 * x, 0, .60], paint: wing, k: .05 });
    }
    f.loft({ rings: [[-.80, .26, .07], [-.92, .25, .05], [-1.02, .24, .028]].map(([z, y, r]) => ({ c: [0, y, z], w: r, up: r, sq: 0, skin: 'body' })), paint: skin });
    return Object.assign(f.finish('turtle'), { plan: 'turtle', legs: [] });
  },

  // 臺北樹蛙: fresh green, yellow flanks and thighs, golden eyes on top of a wide flat head, round toe pads.
  frog() {
    const green = '#6fd04b', yellow = '#ffe066', belly = '#fffbe2', gold = '#ffc83d';
    const f = new Sculpt({ grain: .020, points: 1500 }); f.bone('body', null, [0, .26, -.18]); f.bone('head', 'body', [0, .36, .12]); f.bone('jaw', 'head', [0, .26, .18]); f.bone('sac', 'head', [0, .235, .32]);
    f.loft({ k: .10, paint: ({ out }) => out.y < -.42 ? belly : green, rings: [[-.44, .21, .12, .10, .09], [-.32, .24, .22, .17, .15], [-.10, .29, .29, .21, .19], [.10, .33, .29, .20, .20], [.24, .35, .27, .17, .19]].map(([z, y, w, up, down], i) => ({ c: [0, y, z], w, up, down, sq: 0, skin: i < 3 ? 'body' : [['body', .4], ['head', .6]] })) });
    f.loft({ k: .10, paint: ({ out }) => out.y < -.30 ? belly : green, rings: [[.10, .35, .27, .17, .18], [.26, .36, .335, .165, .17], [.42, .335, .295, .130, .145], [.53, .315, .19, .090, .10]].map(([z, y, w, up, down]) => ({ c: [0, y, z], w, up, down, sq: .1, skin: 'head' })) });
    f.fine.sac = { grain: .013, points: 260 }; f.blob({ c: [0, .220, .33], r: [.15, .080, .13], skin: 'sac', paint: '#fff2b0', piece: 'sac' });
    for (const x of sides) { f.blob({ c: [.200 * x, .455, .285], r: [.100, .095, .100], skin: 'head', paint: green, k: .06 }); f.spot({ at: [.29 * x, .235, .0], size: .050, stretch: 1.7, color: yellow }); }
    f.eyes({ x: .245, y: .480, z: .335, r: .058, turn: .85, tall: 1, ring: gold, halo: 1.38, deep: .55 });
    const pad = (at, skin, spread, size) => { for (const a of spread) { const p = [at[0] + Math.sin(a) * size, .020, at[2] + Math.cos(a) * size]; f.tube({ points: [at, p.map((v, i) => (v + at[i]) / 2 + (i === 1 ? .010 : 0)), p], r: [.024, .019, .017], skin, paint: green, sides: 7, per: 3 }); f.blob({ c: p, r: [.036, .020, .036], skin, paint: yellow, shell: true }); } };
    for (const [x, s] of hands) {
      const joints = (name, hip, knee, foot) => { f.bone(`${name}U`, 'body', hip); f.bone(`${name}L`, `${name}U`, knee); f.bone(`${name}F`, `${name}L`, foot); };
      const segment = (piece, points, radii, skins, paint) => { f.fine[piece] = { grain: .011, points: 240 }; f.loft({ piece, k: .02, axis: [0, 1, .001], caps: 1, paint, rings: points.map((c, i) => ({ c, w: radii[i], up: radii[i], sq: 0, skin: skins[i] })) }); }, mid = (a, b, t = .5) => a.map((v, i) => lerp(v, b[i], t));
      // Folded legs are made in separate parts, so that they open without sticking to the body.
      f.blob({ c: [.195 * x, .262, .13], r: [.092, .085, .092], skin: 'body', paint: green, k: .07 });
      const a = [.21 * x, .27, .14], b = [.33 * x, .17, .16], c = [.30 * x, .045, .28], F = `f${s}`; joints(F, a, b, c);
      segment(`${F}a`, [a, mid(a, b), b], [.074, .062, .050], [[['body', .5], [`${F}U`, .5]], `${F}U`, `${F}U`], green); segment(`${F}b`, [b, mid(b, c), c], [.052, .044, .036], [`${F}L`, `${F}L`, [[`${F}L`, .5], [`${F}F`, .5]]], green); pad([.30 * x, .032, .28], `${F}F`, [-.7, 0, .7], .085);
      const h = [.17 * x, .20, -.30], k = [.38 * x, .24, .00], e = [.27 * x, .050, -.30], H = `h${s}`; joints(H, h, k, e);
      segment(`${H}a`, [h, mid(h, k, .4), mid(h, k, .8), k], [.096, .104, .078, .062], [[['body', .4], [`${H}U`, .6]], `${H}U`, `${H}U`, `${H}U`], ({ out }) => out.y < -.25 ? yellow : green); segment(`${H}b`, [k, mid(k, e, .4), mid(k, e, .85), e], [.064, .066, .046, .040], [`${H}L`, `${H}L`, `${H}L`, `${H}L`], ({ out }) => out.y < -.4 ? yellow : green);
      segment(`${H}c`, [e, [.29 * x, .040, -.20], [.31 * x, .036, -.09]], [.040, .034, .034], [[[`${H}L`, .3], [`${H}F`, .7]], `${H}F`, `${H}F`], green); pad([.31 * x, .03, -.10], `${H}F`, [-.5 * x, .1 * x, .7 * x], .13);
      f.sheet({ points: [[.31 * x, .030, -.12], ...[-.5 * x, .1 * x, .7 * x].map(a => [.31 * x + Math.sin(a) * .10, .022, -.10 + Math.cos(a) * .10])], skins: Array(4).fill(`${H}F`), faces: [[0, 1, 2], [0, 2, 3]], paint: '#8fdc6c', thickness: .012 });
    }
    return Object.assign(f.finish('frog'), { plan: 'frog', legs: ['fL', 'fR', 'hL', 'hR'] });
  },

  // 臺灣狐蝠: a foxy face, a broad golden collar, wide leathery wings; at rest it wraps itself in them.
  bat() {
    const fur = '#6b4735', dark = '#4a322b', collar = '#ffd27d', skin = '#5a4448', arm = '#4b383c';
    const f = new Sculpt({ points: 1500 }); f.bone('body', null, [0, 0, 0]); f.bone('head', 'body', [0, .04, .36]);
    f.loft({ k: .14, paint: ({ z, out }) => z > .10 + out.y * .04 ? collar : fur, rings: [[-.38, 0, .12, .11, .11], [-.24, 0, .235, .215, .205], [.02, 0, .290, .255, .255], [.24, .02, .270, .245, .240], [.36, .03, .215, .200, .195]].map(([z, y, w, up, down]) => ({ c: [0, y, z], w, up, down, sq: 0, skin: 'body' })) });
    f.loft({ k: .08, paint: ({ u, z }) => z < .47 ? collar : fur, rings: [[.30, .04, .20, .19, .18], [.46, .07, .280, .255, .225], [.62, .06, .260, .225, .205], [.75, .01, .165, .135, .14], [.86, -.02, .110, .090, .098], [.91, -.028, .080, .066, .072]].map(([z, y, w, up, down]) => ({ c: [0, y, z], w, up, down, sq: 0, skin: 'head' })) });
    f.nose({ at: [0, .0, .97], r: [.052, .038, .032], color: '#241a1a' });
    f.eyes({ x: .175, y: .100, z: .680, r: .056, turn: .72, parent: 'head', deep: .5 });
    for (const [x, s] of hands) {
      f.bone(`ear${s}`, 'head', [.15 * x, .23, .47]); f.ear({ base: [.145 * x, .21, .47], tip: [.225 * x, .43, .43], w: .100, front: [.45 * x, .1, .9], skin: `ear${s}`, color: dark, inner: '#a87c69', point: .35 });
      const W = `wing${s}`, T = `tip${s}`, q = list => list.map(([a, b, c]) => [a * x, b, c]); f.bone(W, 'body', [.18 * x, .05, .20]); f.bone(T, W, [.80 * x, .05, .34]);
      // Skin stretched from shoulder to finger tips, its hind edge scalloped.
      const p = [[.14, .05, .24], [.46, .05, .32], [.80, .05, .36], [1.16, .05, .32], [1.54, .05, .18], [1.86, .05, -.08], [1.94, .05, -.24], [1.66, .05, -.18], [1.42, .05, -.30], [1.20, .05, -.20], [.98, .05, -.34], [.74, .05, -.24], [.46, .05, -.38], [.14, .03, -.36], [.50, .06, -.02], [.90, .07, .04], [1.34, .07, .0]], joint = a => a < .70 ? (a < .3 ? [['body', .5], [W, .5]] : W) : a > .92 ? T : [[W, .5], [T, .5]];
      f.sheet({ points: q(p), skins: p.map(([a]) => joint(a)), thickness: .034, paint: skin, faces: [[0, 14, 13], [0, 1, 14], [1, 2, 14], [13, 14, 12], [12, 14, 11], [14, 15, 11], [2, 15, 14], [2, 3, 15], [15, 10, 11], [15, 9, 10], [3, 16, 15], [15, 16, 9], [3, 4, 16], [16, 8, 9], [4, 5, 16], [16, 7, 8], [16, 5, 7], [5, 6, 7]] });
      f.tube({ points: q([[.16, .06, .22], [.48, .065, .305], [.80, .07, .345]]), r: [.050, .044, .038], skins: [[['body', .5], [W, .5]], W, [[W, .5], [T, .5]]], paint: arm, sides: 9 });
      f.tube({ points: q([[.80, .07, .345], [1.18, .065, .305], [1.54, .058, .17], [1.84, .055, -.07]]), r: [.038, .032, .026, .018], skins: [[[W, .5], [T, .5]], T, T, T], paint: arm, sides: 8 });
      f.tube({ points: q([[.80, .07, .345], [.84, .09, .46]]), r: [.026, .016], skins: [[[W, .5], [T, .5]], [[W, .5], [T, .5]]], paint: arm, sides: 7 });
      f.bone(`cloak${s}`, 'body', [.12 * x, 0, .10]); f.fine[`cloak${s}`] = { grain: .014, points: 460 };
      f.loft({ piece: `cloak${s}`, caps: .75, paint: ({ x: a, y }) => Math.abs(a) < .055 && y < 0 ? arm : skin, rings: [[.115, -.02, .20, .150, .240, .245], [.150, -.02, .04, .180, .285, .290], [.140, -.01, -.18, .165, .255, .260], [.085, 0, -.40, .100, .150, .155], [.05, 0, -.50, .055, .08, .08]].map(([a, y, z, w, up, down]) => ({ c: [a * x, y, z], w, up, down, sq: 0, skin: `cloak${s}` })) });
      f.bone(`foot${s}`, 'body', [.10 * x, 0, -.40]); f.tube({ points: [[.09 * x, 0, -.32], [.10 * x, 0, -.46], [.11 * x, 0, -.60]], r: [.042, .034, .026], skin: `foot${s}`, paint: dark, sides: 9 });
      for (const k of [-1, 0, 1]) f.tube({ points: [[.11 * x, 0, -.58], [.11 * x + k * .028, .020, -.65], [.11 * x + k * .032, .055, -.68]], r: [.016, .013, .009], skin: `foot${s}`, paint: dark, sides: 6, per: 3 });
    }
    return Object.assign(f.finish('bat'), { plan: 'bat', legs: [] });
  },

  // 彈塗魚: big head, eyes on top, arm-like fins, a sail that goes up when it has something to say.
  mudskipper() {
    const mud = '#a5967a', back = '#8b7d64', pale = '#f0e6cd', spot = '#6b604d', edge = '#4b4238', sail = '#b6a27c';
    return swimmer('mudskipper', { grain: .020, points: 1500, at: [0, .17, .16], count: 3, paint: ({ out, z }) => out.y > .62 + Math.max(0, z - .1) * 1.6 ? back : out.y < -.45 ? pale : mud,
      rings: [[-.72, .14, .032, .070, .060], [-.46, .15, .080, .105, .095], [-.16, .165, .130, .140, .125], [.14, .19, .170, .165, .145], [.34, .21, .200, .180, .165], [.50, .195, .180, .140, .145], [.60, .175, .115, .085, .095]] },
    ({ f, trunk, skinAt, last }) => {
      for (const x of sides) f.blob({ c: [.112 * x, .368, .395], r: [.058, .056, .060], skin: 'head', paint: mud, k: .05 });
      f.eyes({ x: .146, y: .392, z: .418, r: .040, turn: .95, parent: 'head', deep: .6, tall: 1, ring: '#d9c9a2', halo: 1.30 });
      f.bone('sail', 'body', [0, .30, .06]); const web = ({ t }) => t > .66 && t < .82 ? edge : t >= .82 ? pale : sail;
      f.fine.sail = { grain: .010, points: 260 }; f.fine.sail = { grain: .009, points: 420 }; f.fin({ piece: 'sail', points: [[0, .26, .08], [0, .36, .065], [0, .45, .045], [0, .53, .02], [0, .585, -.01]], chords: [.30, .39, .41, .36, .25], thick: [.034, .032, .030, .028, .024], skin: 'sail', paint: web });
      f.fin({ points: [[0, .24, -.30], [0, .34, -.33], [0, .40, -.36]], chords: [.28, .30, .22], thick: .026, skins: [skinAt(-.30), skinAt(-.32), skinAt(-.34)], paint: web, k: .03, blunt: true });
      f.fin({ points: [[0, .14, -.66], [0, .145, -.80], [0, .145, -.95]], chords: [.14, .24, .22], thick: [.040, .032, .026], along: [0, 1, 0], skin: last, paint: ({ z }) => z < -.96 ? edge : mud, k: .05, blunt: true });
      for (const [x, s] of hands) { f.bone(`fin${s}`, 'body', [.13 * x, .13, .24]); f.fin({ points: [[.11 * x, .14, .25], [.20 * x, .105, .24], [.29 * x, .072, .225], [.37 * x, .048, .205]], chords: [.13, .15, .21, .22], thick: [.052, .046, .040, .034], skins: [[['body', .4], [`fin${s}`, .6]], `fin${s}`, `fin${s}`, `fin${s}`], paint: ({ t }) => t > .58 ? '#c8b894' : mud, k: .05 }); }
      for (const [along, turn] of [[.40, .12], [.52, .38], [.62, .10], [.30, .40], [.72, .36], [.46, .40]]) f.patch(trunk, along, turn, { size: .024, color: spot });
    });
  },

  // 網紋招潮蟹: a dark netted shell, the male's one huge claw with pale fingers, eyes on stalks, and eight legs that
  // walk sideways.
  fiddlercrab() {
    const shell = '#3c4358', net = '#8c97b4', claw = '#f0763f', pale = '#fff3e2', leg = '#c9693f';
    const f = new Sculpt({ grain: .020, points: 900 }); f.bone('body', null, [0, .24, 0]);
    f.loft({ axis: 'y', caps: .34, paint: ({ x, y, z, out }) => out.y > .05 && pebbles(x + 9, z + 4, .125).seam < .10 ? net : out.y < -.4 ? '#d8b48c' : shell, rings: [[.175, .22, .13, .15, 0], [.205, .315, .190, .200, 0], [.240, .335, .200, .210, 0], [.265, .27, .15, .17, -.01]].map(([y, w, up, down, z]) => ({ c: [0, y, z], w, up, down, sq: .1, skin: 'body' })) });
    for (const [x, name, lid] of [[1, 'eyeL', 'lidL'], [-1, 'eyeR', 'lidR']]) { f.bone(name, 'body', [.085 * x, .29, .16]); f.bone(lid, 'body', [.085 * x, .29, .16]); f.tube({ points: [[.080 * x, .27, .14], [.086 * x, .38, .185], [.094 * x, .475, .195]], r: [.020, .015, .016], skin: name, paint: '#d8b48c', sides: 9 }); f.blob({ c: [.080 * x, .285, .150], r: [.040, .032, .036], skin: 'body', paint: shell, k: .03 }); f.blob({ c: [.095 * x, .505, .197], r: [.032, .042, .032], skin: name, paint: '#17120f', shell: true, detail: 3 }); f.blob({ c: [.086 * x, .520, .225], r: [.010, .011, .006], skin: name, paint: 'glint', shell: true, detail: 1 }); }
    // The great claw folds across the face; the small one feeds.
    f.bone('claw', 'body', [.24, .24, .16]); f.bone('pincer', 'claw', [.38, .22, .30]); f.fine.claw = { grain: .012, points: 240 }; f.fine.pincer = { grain: .012, points: 620 };
    f.loft({ piece: 'claw', caps: 1, paint: claw, axis: 'y', rings: [[.21, .225, .12, .062], [.32, .235, .20, .070], [.385, .225, .295, .076]].map(([x, y, z, r]) => ({ c: [x, y, z], w: r, up: r, sq: 0, skin: 'claw' })) });
    f.loft({ piece: 'pincer', axis: 'z', caps: .8, k: .04, paint: claw, rings: [[.44, .235, .355, .060, .095], [.34, .235, .372, .082, .140], [.20, .235, .378, .080, .132], [.10, .240, .372, .064, .105]].map(([x, y, z, w, up]) => ({ c: [x, y, z], w, up, down: up, sq: 0, skin: 'pincer' })) });
    f.loft({ piece: 'pincer', axis: 'z', caps: .9, k: .04, paint: pale, rings: [[.12, .300, .374, .044], [-.02, .318, .372, .038], [-.16, .300, .364, .028], [-.25, .272, .356, .016]].map(([x, y, z, r]) => ({ c: [x, y, z], w: r, up: r * 1.1, sq: 0, skin: 'pincer' })) });
    f.loft({ piece: 'pincer', axis: 'z', caps: .9, k: .04, paint: pale, rings: [[.12, .176, .374, .040], [-.02, .170, .372, .034], [-.15, .188, .364, .026], [-.23, .212, .356, .016]].map(([x, y, z, r]) => ({ c: [x, y, z], w: r, up: r * 1.1, sq: 0, skin: 'pincer' })) });
    f.bone('mitt', 'body', [-.18, .20, .17]); f.tube({ points: [[-.18, .20, .15], [-.17, .17, .24], [-.13, .13, .30]], r: [.034, .032, .036], skin: 'mitt', paint: leg, sides: 9 }); f.blob({ c: [-.115, .122, .315], r: [.036, .030, .044], skin: 'mitt', paint: pale, shell: true });
    for (const [x, s] of hands) for (let i = 0; i < 4; i++) {
      const z = .12 - i * .085, reach = .30 + (i === 1 || i === 2 ? .05 : 0), a = [.25 * x, .205, z], b = [(.26 + reach * .55) * x, .315, z * 1.5], c = [(.26 + reach) * x, .012, z * 2.1], U = `leg${s}${i}U`, L = `leg${s}${i}L`; f.bone(U, 'body', a); f.bone(L, U, b);
      f.tube({ points: [a, a.map((v, k) => lerp(v, b[k], .5) + (k === 1 ? .024 : 0)), b], r: [.034, .040, .032], skin: U, paint: leg, sides: 9 }); f.tube({ points: [b, b.map((v, k) => lerp(v, c[k], .5) + (k === 0 ? .030 * x : 0)), c], r: [.033, .027, .011], skin: L, paint: leg, sides: 9 });
    }
    return Object.assign(f.finish('fiddlercrab'), { plan: 'crab', legs: [] });
  },
};
