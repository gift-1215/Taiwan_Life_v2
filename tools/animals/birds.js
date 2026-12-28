// Birds: one body plan. A bird at rest wears a folded wing that lies along its side; in the air the folded wing is
// put away and a broad two-part wing opens. The tail is one rounded wedge.
import { Sculpt, lerp } from './sculpt.js';

const sides = [1, -1];
// A wing's outline drawn as a curve through its stations, with a round tip.
function rounded(chord) {
  const n = chord.length, at = i => chord[Math.max(0, Math.min(n - 1, i))], out = [];
  for (let i = 0; i < n - 1; i++) for (const t of [0, .34, .67]) out.push(chord[0].map((_, k) => { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)].map(r => r[k]); return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); }));
  const [far, front, back, thick] = at(n - 1), last = at(n - 2), middle = (front + back) / 2, half = (front - back) / 2, lean = (middle - (last[1] + last[2]) / 2) / (far - last[0]); out.push([far, front, back, thick]);
  for (const [step, k] of [[.42, .88], [.76, .62], [.96, .30]]) { const m = middle + lean * half * step; out.push([far + half * step, m + half * k, m - half * k, thick * .9]); }
  return out;
}

export function bird(id, spec, decorate) {
  const f = new Sculpt({ points: 1700 }), { torso, neck, head, tail, wing, fold, leg } = spec;
  f.bone('body', null, torso.at); f.bone('neck', 'body', neck.points[0]);
  if (neck.points.length > 2) f.bone('neck2', 'neck', neck.points[1]);
  const top = neck.points.at(-1), nape = neck.points.length > 2 ? 'neck2' : 'neck';
  f.bone('head', nape, top);
  const trunk = f.loft({ paint: torso.paint, rings: torso.rings.map(([z, y, w, up, down]) => ({ c: [0, y, z], w, up, down, sq: 0, skin: 'body' })) });
  f.loft({ paint: neck.paint ?? torso.paint, k: .14, axis: neck.points.length > 2 ? 'y' : 'z', rings: neck.points.flatMap((p, i) => {
    const next = neck.points[i + 1], skin = i === 0 ? [['body', .5], ['neck', .5]] : next ? [['neck', .5], [nape, .5]] : 'head'; if (!next) return [{ c: p, w: neck.r[i], up: neck.r[i], sq: 0, skin }];
    return [{ c: p, w: neck.r[i], up: neck.r[i], sq: 0, skin }, { c: p.map((v, k) => lerp(v, next[k], .5)), w: lerp(neck.r[i], neck.r[i + 1], .5), up: lerp(neck.r[i], neck.r[i + 1], .5), sq: 0, skin: i === 0 ? 'neck' : nape }];
  }) });
  const about = ([x, y, z]) => [top[0] + x, top[1] + y, top[2] + z];
  const skull = f.loft({ paint: head.paint, k: .10, rings: head.rings.map(([z, y, w, up, down]) => ({ c: about([0, y, z]), w, up, down, sq: 0, skin: 'head' })) });
  f.eyes({ ...head.eyes, x: head.eyes.at[0], y: top[1] + head.eyes.at[1], z: top[2] + head.eyes.at[2] });
  f.bone('jaw', 'head', about(head.beak.at));
  const beak = (rings, skin, piece) => { f.fine[piece] = { grain: .009, points: 330 }; const [z0, y0] = rings[0], b = head.beak.big ?? 1; f.loft({ piece, k: .02, caps: .9, paint: head.beak.paint, rings: rings.map(([z, y, w, up, down]) => ({ c: about([0, y0 + (y - y0) * b, z0 + (z - z0) * b]), w: w * b, up: Math.max(.016, up * b), down: Math.max(.016, down * b), sq: 0, skin })) }); };
  beak(head.beak.upper, 'head', 'beak'); beak(head.beak.lower, 'jaw', 'jaw');

  f.bone('tail1', 'body', tail.at); f.fine.tail = { grain: .012, points: 420 };
  f.loft({ piece: 'tail', caps: .7, paint: tail.paint, rings: tail.rings.map(([t, w, thick]) => ({ c: [0, tail.at[1] - tail.drop * t * t, tail.at[2] - tail.length * t], w, up: thick, down: thick * .8, sq: 0, skin: 'tail1' })) });

  for (const [side, s] of [[1, 'L'], [-1, 'R']]) {
    const [wx, wy, wz] = wing.at, open = `wing${s}`, tip = `tip${s}`, shut = `fold${s}`;
    f.bone(open, 'body', [wx * side, wy, wz]); f.bone(tip, open, [(wx + wing.joint) * side, wy, wz + wing.bend]);
    f.fine[open] = { grain: .014, points: 700 };
    f.loft({ piece: open, caps: .8, paint: p => wing.paint({ ...p, along: (Math.abs(p.x) - wx) / wing.chord.at(-1)[0], top: p.rise > 0, front: (p.z - wz) }), rings: rounded(wing.chord).map(([out, front, back, thick]) => ({ c: [(wx + out) * side, wy, wz + (front + back) / 2], w: (front - back) / 2, up: thick, down: thick * .7, sq: 0, skin: out < wing.joint - .06 ? open : out > wing.joint + .06 ? tip : [[open, .5], [tip, .5]] })) });
    f.bone(shut, 'body', [fold.rings[0][0] * side, fold.rings[0][1], fold.rings[0][2]]); f.fine[shut] = { grain: .014, points: 420 };
    f.loft({ piece: shut, caps: .8, paint: p => fold.paint({ ...p, high: p.rise }), rings: fold.rings.map(([x, y, z, w, up, down]) => ({ c: [x * side, y, z], w, up, down, sq: 0, skin: shut })) });

    const { hip, knee, foot, r, color, thigh, toes, web } = leg, at = ([x, y, z]) => [x * side, y, z];
    f.bone(`h${s}U`, 'body', at(hip)); f.bone(`h${s}L`, `h${s}U`, at(knee)); f.bone(`h${s}F`, `h${s}L`, at(foot));
    f.loft({ axis: 'y', k: .08, paint: thigh.color, rings: [{ c: [hip[0] * side, hip[1] + thigh.r * .6, hip[2]], w: thigh.r, up: thigh.r * 1.1, sq: 0, skin: 'body' }, { c: at(hip), w: thigh.r, up: thigh.r * 1.15, sq: 0, skin: [['body', .4], [`h${s}U`, .6]] }, { c: at(knee.map((v, i) => lerp(hip[i], v, .80))), w: thigh.r * .52, up: thigh.r * .55, sq: 0, skin: `h${s}U` }] });
    f.tube({ points: [at(knee.map((v, i) => lerp(hip[i], v, .82))), at(knee)], r: [r * .90, r * 1.08], skin: `h${s}U`, paint: color, sides: 10 });
    f.tube({ points: [at(knee.map((v, i) => lerp(v, foot[i], -.03))), at(foot)], r: [r * 1.12, r * 1.05], skin: `h${s}L`, paint: color, sides: 10 });
    f.blob({ c: at(foot), r: r * 1.15, skin: `h${s}F`, paint: color, shell: true, detail: 2 });
    for (const angle of [-.5, 0, .5, Math.PI]) { const long = angle === Math.PI ? toes * .62 : toes, end = k => at([foot[0] + Math.sin(angle) * long * k, lerp(foot[1], .018, Math.min(1, k * 1.6)), foot[2] + Math.cos(angle) * long * k]); f.tube({ points: [end(0), end(.5), end(1)], r: [r * .95, r * .85, r * .55], skin: `h${s}F`, paint: color, sides: 8, per: 3 }); }
    if (web) f.sheet({ points: [at(foot), ...[-.5, 0, .5].map(a => at([foot[0] + Math.sin(a) * toes * .8, .016, foot[2] + Math.cos(a) * toes * .8]))], skins: Array(4).fill(`h${s}F`), faces: [[0, 1, 2], [0, 2, 3]], paint: color, thickness: .016 });
  }
  decorate?.({ f, trunk, skull, about });
  return Object.assign(f.finish(id), { legs: ['hL', 'hR'], plan: 'bird' });
}

export const birds = {
  // 臺灣藍鵲: deep blue, black head and breast, coral beak and feet, a very long tail with white tips.
  magpie() {
    const blue = '#3f74d6', light = '#6d9bea', ink = '#231f29', red = '#ec5140', white = '#ffffff';
    return bird('magpie', {
      torso: { at: [0, .62, 0], paint: ({ y, z }) => z > .06 + (y - .62) * .40 ? ink : y < .475 + z * .10 ? '#dfe8fb' : blue, rings: [[-.52, .64, .07, .07, .07], [-.36, .63, .20, .17, .17], [-.08, .62, .275, .24, .24], [.16, .66, .255, .24, .23], [.32, .73, .165, .17, .16], [.38, .77, .08, .09, .08]] },
      neck: { points: [[0, .76, .20], [0, .97, .30]], r: [.20, .20], paint: ink },
      head: { paint: ink, rings: [[-.22, .05, .12, .12, .12], [-.10, .06, .230, .215, .20], [.05, .05, .250, .220, .20], [.17, .01, .175, .15, .15], [.23, -.01, .10, .09, .09]],
        eyes: { at: [.190, .070, .120], r: .058, turn: .82, ring: '#ffe28a', halo: 1.20, lid: '#8d8798' },
        beak: { big: 1.25, at: [0, -.03, .16], paint: red, upper: [[.12, .010, .084, .068, .03], [.27, -.004, .064, .052, .022], [.41, -.050, .024, .020, .016]], lower: [[.12, -.020, .070, .01, .048], [.26, -.030, .050, .008, .036], [.35, -.048, .018, .006, .014]] } },
      tail: { at: [0, .67, -.42], length: 1.42, drop: .16, rings: [[-.06, .09, .055], [.12, .125, .050], [.45, .150, .040], [.75, .130, .034], [1, .070, .026]], paint: ({ t, across }) => { const u = t * 1.06 - .06, a = Math.abs(across); return u > .90 || a > .55 && (u > .60 && u < .70 || u > .30 && u < .40) ? white : blue; } },
      wing: { at: [.17, .72, .12], joint: .46, bend: -.04, chord: [[-.06, .14, -.32, .055], [.22, .21, -.40, .052], [.46, .21, -.42, .046], [.74, .12, -.38, .038], [.94, .0, -.30, .030]], paint: ({ along, top, front }) => !top ? '#9dbcf2' : front < -.30 + Math.max(0, along - .20) * .42 ? ink : blue },
      fold: { rings: [[.205, .74, .20, .045, .09, .09], [.250, .72, .04, .062, .14, .15], [.235, .68, -.18, .060, .13, .14], [.155, .66, -.42, .045, .075, .08], [.085, .655, -.62, .026, .035, .035]], paint: ({ t, high }) => t > .93 ? white : t > .56 && high < .1 ? ink : high < -.25 ? light : blue },
      leg: { hip: [.12, .48, -.02], knee: [.12, .30, -.10], foot: [.12, .045, .02], r: .032, color: red, toes: .15, thigh: { r: .105, color: '#dfe8fb' } },
    });
  },

  // 臺灣帝雉: glossy blue-black, red skin round the eye, a white bar on the wing, a long tail crossed with white.
  pheasant() {
    const ink = '#2c2f58', sheen = '#3d4a8c', red = '#e8453c', white = '#ffffff', tail = '#2b2c50';
    return bird('pheasant', {
      torso: { at: [0, .72, 0], paint: ({ y, z }) => y > .66 + z * .12 ? sheen : ink, rings: [[-.60, .80, .09, .09, .09], [-.42, .76, .25, .22, .22], [-.10, .72, .335, .29, .29], [.20, .76, .315, .29, .28], [.40, .86, .20, .21, .19], [.47, .91, .10, .11, .10]] },
      neck: { points: [[0, .90, .26], [0, 1.25, .40]], r: [.24, .185], paint: sheen },
      head: { paint: sheen, rings: [[-.20, .04, .12, .12, .12], [-.09, .05, .215, .205, .19], [.05, .04, .230, .205, .19], [.16, .0, .160, .14, .14], [.22, -.02, .09, .08, .08]],
        eyes: { at: [.205, .070, .115], r: .052, turn: .90, lid: '#2a1016' },
        beak: { big: 1.2, at: [0, -.03, .15], paint: '#e9dfc4', upper: [[.12, .0, .076, .060, .03], [.23, -.018, .052, .042, .02], [.32, -.066, .020, .018, .014]], lower: [[.12, -.024, .062, .01, .040], [.22, -.034, .042, .008, .030], [.28, -.054, .016, .006, .012]] } },
      tail: { at: [0, .82, -.48], length: 1.75, drop: .52, rings: [[-.05, .12, .075], [.12, .165, .080], [.40, .165, .070], [.72, .115, .055], [1, .045, .030]], paint: ({ t }) => { const u = t * 1.05 - .05; return u > .14 && u < .97 && (u * 8.2) % 1 > .70 ? white : tail; } },
      wing: { at: [.20, .82, .14], joint: .50, bend: -.04, chord: [[-.06, .18, -.46, .062], [.24, .26, -.54, .058], [.50, .25, -.55, .052], [.80, .15, -.50, .042], [1.02, .0, -.40, .032]], paint: ({ along, top, front }) => Math.abs(front + .05 - along * .10) < .050 && along < .78 ? white : top && front > -.05 ? sheen : ink },
      fold: { rings: [[.250, .86, .22, .050, .10, .10], [.310, .83, .02, .070, .16, .17], [.290, .80, -.20, .066, .15, .16], [.185, .80, -.42, .046, .08, .09], [.11, .80, -.56, .028, .04, .04]], paint: ({ t, high }) => t > .42 && t < .54 ? white : t > .54 ? ink : sheen },
      leg: { hip: [.15, .54, -.02], knee: [.15, .34, -.12], foot: [.15, .05, .02], r: .038, color: '#8a8690', toes: .20, thigh: { r: .14, color: ink } },
    }, ({ f, about }) => { for (const side of sides) { f.spot({ at: about([.21 * side, .060, .115]), size: .088, stretch: 1.10, color: red, along: [0, 1, 0] }); f.spot({ at: about([.20 * side, -.015, .135]), size: .050, color: red }); } });
  },

  // 五色鳥: a small stout green bird whose head carries all the colours.
  barbet() {
    const green = '#57b947', dark = '#3b9444', pale = '#8fd45f', blue = '#3f9fe0', yellow = '#ffd23f', red = '#ec4b41', ink = '#262129';
    return bird('barbet', {
      torso: { at: [0, .50, 0], paint: ({ y, z }) => y < .385 + z * .22 ? pale : green, rings: [[-.38, .48, .08, .08, .08], [-.27, .48, .20, .18, .18], [-.05, .49, .275, .25, .25], [.14, .54, .255, .24, .23], [.27, .62, .165, .17, .16], [.32, .66, .09, .09, .09]] },
      neck: { points: [[0, .62, .14], [0, .80, .21]], r: [.225, .225], paint: green },
      head: { paint: blue, rings: [[-.22, .05, .13, .13, .13], [-.10, .07, .250, .235, .215], [.06, .06, .270, .235, .22], [.18, .01, .195, .165, .17], [.24, -.01, .12, .11, .11]],
        eyes: { at: [.205, .070, .135], r: .058, turn: .78 },
        beak: { big: 1.12, at: [0, -.03, .17], paint: ink, upper: [[.14, .005, .108, .086, .03], [.30, -.015, .080, .064, .024], [.42, -.060, .028, .024, .016]], lower: [[.14, -.030, .092, .012, .058], [.28, -.042, .066, .01, .044], [.37, -.060, .022, .008, .016]] } },
      tail: { at: [0, .50, -.28], length: .44, drop: .10, rings: [[-.1, .10, .055], [.3, .125, .050], [.75, .120, .042], [1, .085, .032]], paint: dark },
      wing: { at: [.17, .60, .08], joint: .32, bend: -.03, chord: [[-.06, .13, -.28, .050], [.16, .19, -.33, .046], [.34, .19, -.34, .042], [.54, .11, -.31, .034], [.70, .0, -.24, .028]], paint: ({ top, front, along }) => !top ? '#a9df83' : front < -.22 + Math.max(0, along - .25) * .42 ? dark : green },
      fold: { rings: [[.215, .62, .15, .042, .08, .08], [.262, .60, .01, .058, .125, .135], [.232, .57, -.16, .052, .11, .12], [.140, .54, -.32, .034, .055, .06], [.09, .53, -.40, .022, .03, .03]], paint: ({ t, high }) => t > .62 || high < -.35 ? dark : green },
      leg: { hip: [.11, .34, -.02], knee: [.11, .20, -.07], foot: [.11, .04, .01], r: .029, color: '#7c8790', toes: .12, thigh: { r: .095, color: pale } },
    }, ({ f, about }) => {
      // Yellow brow and throat, a black line above the eye, red at the corner of the beak and on the breast.
      f.stripe([[-.115, .195, .165, .034], [0, .215, .185, .072], [.115, .195, .165, .034]].map(([x, y, z, w]) => [...about([x, y, z]), w]), yellow);
      f.stripe([[-.21, -.105, .08, .060], [-.12, -.150, .19, .070], [0, -.165, .22, .070], [.12, -.150, .19, .070], [.21, -.105, .08, .060]].map(([x, y, z, w]) => [...about([x, y, z]), w]), yellow);
      f.stripe([[-.16, .54, .28, .055], [0, .52, .33, .060], [.16, .54, .28, .055]], blue); f.stripe([[-.08, .455, .30, .045], [0, .45, .32, .050], [.08, .455, .30, .045]], red);
      for (const side of sides) { f.spot({ at: about([.140 * side, -.010, .205]), size: .046, color: red }); f.stripe([[.135, .155, .195, .018], [.190, .185, .125, .026], [.235, .180, .040, .026], [.250, .150, -.040, .018]].map(([x, y, z, w]) => [...about([x * side, y, z]), w]), ink); }
    });
  },

  // 大冠鷲: a broad brown raptor, spotted breast, yellow skin in front of the eye, a black-and-white crest; one pale
  // band runs the length of the wing from below.
  eagle() {
    const brown = '#7b5539', dark = '#4f382a', pale = '#f7ecd6', yellow = '#ffc93c', ink = '#2a2020', warm = '#a3754f';
    return bird('eagle', {
      torso: { at: [0, .98, 0], paint: ({ y, z }) => y < .90 + z * .42 ? warm : brown, rings: [[-.66, .92, .14, .13, .13], [-.46, .92, .31, .28, .28], [-.08, .96, .42, .37, .37], [.24, 1.02, .39, .36, .35], [.46, 1.12, .25, .26, .24], [.54, 1.17, .13, .14, .13]] },
      neck: { points: [[0, 1.14, .26], [0, 1.43, .38]], r: [.33, .31], paint: ({ y, z }) => y < .90 + z * .42 ? warm : brown },
      head: { paint: dark, rings: [[-.30, .06, .17, .17, .16], [-.13, .09, .335, .305, .27], [.07, .08, .355, .300, .275], [.22, .02, .265, .21, .22], [.30, -.01, .16, .14, .14]],
        eyes: { at: [.262, .090, .190], r: .066, turn: .70 },
        beak: { big: 1.12, at: [0, -.04, .22], paint: ({ t }) => t > .74 ? '#4a4648' : '#f1bf3a', upper: [[.18, .01, .124, .104, .04], [.36, -.01, .092, .080, .035], [.46, -.080, .054, .048, .034], [.46, -.165, .020, .026, .016]], lower: [[.18, -.038, .104, .012, .062], [.33, -.054, .074, .01, .046], [.39, -.070, .026, .008, .022]] } },
      tail: { at: [0, .94, -.54], length: .84, drop: .10, rings: [[-.08, .17, .085], [.25, .215, .080], [.70, .245, .066], [1, .205, .046]], paint: ({ t }) => { const u = t * 1.08 - .08; return u > .56 && u < .74 ? pale : dark; } },
      wing: { at: [.26, 1.12, .16], joint: .82, bend: -.02, chord: [[-.10, .22, -.52, .095], [.40, .32, -.64, .085], [.82, .34, -.66, .074], [1.24, .26, -.62, .060], [1.60, .08, -.52, .046], [1.82, -.10, -.36, .032]], paint: ({ top, front, along }) => { const back = -.30 - .10 * Math.sin(Math.min(1, along) * Math.PI) + (along > .6 ? (along - .6) * .55 : 0); return top ? (front < back + .06 ? dark : brown) : front < back - .13 ? ink : front < back + .03 ? pale : front < back + .12 ? ink : warm; } },
      fold: { rings: [[.32, 1.16, .30, .06, .13, .13], [.405, 1.12, .06, .085, .21, .22], [.380, 1.05, -.24, .080, .20, .21], [.250, 1.00, -.52, .058, .115, .12], [.15, .98, -.76, .036, .05, .05]], paint: ({ t, high }) => t > .60 || high < -.30 ? dark : brown },
      leg: { hip: [.18, .70, -.04], knee: [.18, .40, -.14], foot: [.18, .07, .02], r: .056, color: yellow, toes: .22, thigh: { r: .195, color: warm } },
    }, ({ f, trunk, about }) => {
      for (const side of [0, 1]) for (const [along, turn] of [[.34, .70], [.46, .64], [.46, .74], [.58, .69], [.70, .64], [.70, .74], [.82, .70]]) f.patch(trunk, along, side ? 1.5 - turn : turn, { size: .034, color: pale });
      f.spot({ at: about([0, -.02, .32]), size: .20, stretch: .72, color: yellow, along: [0, 1, 0] }); for (const side of sides) f.stripe([[.13, .000, .315, .070], [.20, .040, .265, .062], [.245, .065, .215, .045]].map(([x, y, z, w]) => [...about([x * side, y, z]), w]), yellow);
      // The crest: a short rounded fan standing off the nape, black with white bars.
      f.fine.crest = { grain: .012, points: 420 }; f.loft({ piece: 'crest', axis: [0, .8, .6], k: .03, caps: .9, rings: [[.215, -.02, .15, .050], [.300, -.15, .24, .062], [.325, -.29, .275, .060], [.300, -.43, .25, .050], [.250, -.53, .17, .036]].map(([y, z, w, up]) => ({ c: about([0, y, z]), w, up, down: up, sq: 0, skin: 'head' })), paint: ({ t, across }) => t > .86 ? ink : t > .42 && Math.abs(across) < .92 && Math.cos(across * 10.2) > .20 ? pale : ink });
    });
  },

  // 黑面琵鷺: white, long black legs, a black spoon of a beak that runs into a black face.
  spoonbill() {
    const white = '#ffffff', shade = '#eceeed', ink = '#26242a', cream = '#ffe39a';
    return bird('spoonbill', {
      torso: { at: [0, 1.16, 0], paint: white, rings: [[-.62, 1.10, .10, .10, .10], [-.44, 1.12, .27, .25, .24], [-.08, 1.14, .365, .33, .33], [.24, 1.20, .33, .31, .30], [.44, 1.30, .20, .21, .19], [.51, 1.35, .11, .12, .11]] },
      neck: { points: [[0, 1.32, .30], [0, 1.68, .54], [0, 2.04, .50]], r: [.215, .135, .165], paint: ({ y }) => y < 1.50 && y > 1.36 ? cream : white },
      head: { paint: white, rings: [[-.24, .05, .13, .13, .12], [-.10, .07, .250, .230, .205], [.07, .05, .265, .220, .21], [.20, .0, .190, .160, .165], [.27, -.02, .115, .10, .10]],
        eyes: { at: [.195, .070, .140], r: .050, turn: .80, ring: '#8e3a35', halo: 1.22, lid: '#77717f' },
        beak: { at: [0, -.03, .22], paint: ({ z }) => z > 1.28 ? '#514c58' : ink, upper: [[.18, .0, .100, .070, .03], [.44, -.075, .064, .044, .022], [.70, -.17, .072, .044, .020], [.86, -.235, .138, .052, .020], [.98, -.28, .138, .048, .018], [1.06, -.308, .080, .034, .016]], lower: [[.18, -.025, .090, .010, .044], [.44, -.105, .056, .008, .032], [.70, -.186, .064, .010, .040], [.86, -.250, .126, .010, .046], [.97, -.294, .124, .008, .042], [1.04, -.318, .066, .006, .030]] } },
      tail: { at: [0, 1.12, -.50], length: .36, drop: .06, rings: [[-.1, .12, .075], [.4, .145, .060], [.8, .125, .046], [1, .085, .032]], paint: white },
      wing: { at: [.22, 1.26, .16], joint: .66, bend: -.03, chord: [[-.08, .17, -.42, .075], [.32, .24, -.48, .068], [.66, .24, -.48, .060], [1.00, .16, -.44, .048], [1.32, -.02, -.35, .034]], paint: ({ top, along }) => along > .93 ? '#6a6670' : top ? white : shade },
      fold: { rings: [[.255, 1.29, .28, .050, .11, .11], [.345, 1.26, .06, .072, .175, .19], [.325, 1.20, -.20, .068, .165, .175], [.205, 1.15, -.46, .048, .095, .10], [.12, 1.13, -.64, .030, .045, .045]], paint: ({ t, high }) => high < -.45 || t > .8 ? shade : white },
      leg: { hip: [.14, .92, -.04], knee: [.14, .50, -.14], foot: [.14, .045, -.02], r: .036, color: ink, toes: .20, web: true, thigh: { r: .13, color: white } },
    }, ({ f, about }) => {
      // The black face curves round the eye; a loose crest falls from the nape.
      f.spot({ at: about([0, .02, .30]), size: .27, stretch: .90, color: ink, along: [0, 1, 0] }); for (const side of sides) f.stripe([[.13, .03, .27, .115], [.175, .050, .19, .105], [.200, .062, .125, .080]].map(([x, y, z, w]) => [...about([x * side, y, z]), w]), ink);
      for (const [x, d] of [[0, 0], [.10, .05], [-.10, .05]]) f.loft({ axis: 'z', k: .05, caps: .8, paint: cream, rings: [[.17, -.14, .070], [.13, -.29, .062], [.02 - d, -.42, .050], [-.12 - d, -.49, .026]].map(([y, z, r]) => ({ c: about([x * (1 + (z + .14) * -.6), y, z]), w: r, up: r * .8, sq: 0, skin: 'head' })) });
    });
  },
};
