import { quadruped } from './quadruped.js';
import { TAU } from './sculpt.js';

const under = (top, pale, line = -.45) => ({ out }) => out.y < line ? pale : top;
const hoofed = (coat, sock, hoof, line) => ({ part, y }) => part === 'foot' ? hoof : y < line ? sock : coat;
const pawed = (coat, paw) => ({ part }) => part === 'foot' ? paw : coat;
const sides = [1, -1];
// The pale underside of a jaw narrows to nothing where the jaw meets the neck.
const chin = (edge, u) => edge - Math.max(0, 2.5 - u) * .42;

// A branching antler: a curved beam through `points`, and tines [from point, to]. Coordinates are for the left side.
function antler(f, around, points, tines, r, color) {
  f.optional = true;
  for (const side of sides) {
    const at = ([x, y, z]) => around([x * side, y, z]);
    f.tube({ points: points.map(at), r: [r * 1.15, r * .95, r * .78, r * .30], skin: 'head', paint: color, sides: 9 });
    for (const [from, to] of tines) f.tube({ points: [at(from), at(to)], r: [r * .78, r * .26], skin: 'head', paint: color, sides: 8 });
  }
  f.optional = false;
}

export const builders = {
  // 山羌: rusty coat, black V on the brow, short antlers on long furry stalks, white under the tail.
  muntjac() {
    const coat = '#cd8147', dark = '#8d5330', pale = '#f6dcb4', ink = '#3a231a';
    return quadruped('muntjac', { squat: .80,
      torso: { hip: -.48, chest: .38, sides: 10, paint: under(coat, pale, -.74),
        rings: [[-.82, 1.02, .16, .16, .18], [-.67, 1.03, .35, .32, .34], [-.36, 1.00, .42, .37, .39], [.02, .98, .40, .35, .39], [.38, 1.00, .41, .37, .39], [.62, 1.06, .30, .31, .31], [.75, 1.10, .16, .18, .16]] },
      neck: { from: [0, 1.17, .54], to: [0, 1.56, .80], r: [.32, .28], paint: coat },
      head: { size: 1.16, paint: ({ out, ring, u }) => out.y < chin(-.55, u) ? pale : ring >= 4 ? dark : coat,
        rings: [[-.24, .05, .17, .16, .16], [-.12, .07, .30, .27, .25], [.10, .07, .335, .29, .27], [.29, .02, .27, .22, .23], [.41, -.04, .18, .15, .16], [.54, -.07, .15, .115, .12], [.60, -.07, .09, .07, .08]],
        nose: { at: [0, -.03, .595], r: [.085, .06, .05] },
        eyes: { at: [.262, .072, .262], r: .088, turn: .80, deep: .48 },
        ears: { at: [.22, .22, -.05], tip: [.47, .56, -.12], w: .165, color: coat, inner: '#f6dcc2', round: .74, face: .45 } },
      tail: { points: [[0, 1.16, -.80], [0, 1.18, -.98], [0, 1.06, -1.14]], r: [.085, .105, .055], paint: ({ out }) => out.y < .20 ? '#fffaf0' : coat },
      legs: {
        f: { hip: [.25, .86, .40], knee: [.25, .46, .44], foot: [.25, .13, .40], r: [.175, .105, .090, .098], paint: hoofed(coat, dark, ink, .34), paw: 'hoof' },
        h: { hip: [.26, .88, -.48], knee: [.26, .48, -.62], foot: [.26, .13, -.52], r: [.22, .110, .092, .100], paint: hoofed(coat, dark, ink, .34), paw: 'hoof' } },
    }, ({ f, around, y, z }) => {
      f.spot({ at: around([0, -.30, .10]), size: .175, stretch: 1.15, color: pale, along: [0, 1, 0] });
      f.spot({ at: [0, y(.93), z(-.84)], size: .14, stretch: 1.2, color: '#fffaf0', along: [0, 1, 0] });
      for (const side of sides) {
        // The dark lines run from between the eyes up the antler stalks.
        f.stripe([[.060 * side, .15, .36, .030], [.105 * side, .27, .22, .042], [.150 * side, .36, .06, .050]].map(([x, y, z, w]) => [...around([x, y, z]), w]), ink);
        f.optional = true;
        f.cone({ from: around([.13 * side, .30, .04]), to: around([.19 * side, .54, -.12]), r: .072, tip: .058, skin: 'head', paint: coat, sides: 10 });
        f.cone({ from: around([.19 * side, .53, -.11]), to: around([.17 * side, .74, -.19]), r: .054, tip: .018, skin: 'head', paint: '#e6d5b2' });
        f.cone({ from: around([.19 * side, .55, -.10]), to: around([.21 * side, .64, .03]), r: .036, tip: .014, skin: 'head', paint: '#e6d5b2' });
        f.optional = false;
      }
    });
  },

  // 臺灣梅花鹿: bright chestnut with white spots, a dark line on the back, a white rump.
  sika() {
    const coat = '#d58a45', back = '#9a5a2c', pale = '#fff1d8', ink = '#3a271c', white = '#fffaf0';
    return quadruped('sika', { squat: .82,
      torso: { hip: -.60, chest: .50, sides: 10, paint: under(coat, pale, -.76),
        rings: [[-1.00, 1.36, .19, .18, .20], [-.84, 1.37, .39, .36, .38], [-.46, 1.34, .46, .41, .43], [.02, 1.31, .44, .39, .43], [.48, 1.34, .45, .41, .43], [.78, 1.42, .33, .34, .33], [.92, 1.47, .17, .20, .18]] },
      neck: { from: [0, 1.56, .68], to: [0, 2.12, 1.02], r: [.36, .28], paint: coat },
      head: { size: 1.18, paint: ({ out, ring, u }) => out.y < chin(-.5, u) ? pale : ring >= 4 ? '#b9763f' : coat,
        rings: [[-.24, .05, .17, .16, .16], [-.12, .07, .30, .27, .25], [.10, .07, .33, .28, .27], [.30, .02, .26, .21, .23], [.44, -.04, .175, .15, .16], [.60, -.07, .15, .12, .125], [.66, -.07, .09, .07, .08]],
        nose: { at: [0, -.03, .655], r: [.085, .06, .05] },
        eyes: { at: [.256, .072, .268], r: .088, turn: .80, deep: .48 },
        ears: { at: [.24, .20, -.06], tip: [.58, .46, -.14], w: .150, color: coat, inner: '#ffe9d2', round: .70, face: .5 } },
      tail: { points: [[0, 1.50, -.98], [0, 1.50, -1.18], [0, 1.34, -1.32]], r: [.095, .11, .055], paint: ({ out }) => out.z > 0 || out.y < .2 ? white : back },
      legs: {
        f: { hip: [.28, 1.16, .52], knee: [.28, .62, .56], foot: [.28, .14, .52], r: [.195, .110, .092, .102], paint: hoofed(coat, pale, ink, .42), paw: 'hoof' },
        h: { hip: [.29, 1.18, -.60], knee: [.29, .64, -.76], foot: [.29, .14, -.64], r: [.245, .118, .094, .104], paint: hoofed(coat, pale, ink, .42), paw: 'hoof' } },
    }, ({ f, trunk, around, y, z }) => {
      f.spot({ at: around([0, -.33, .06]), size: .19, stretch: 1.35, color: pale, along: [0, 1, 0] });
      f.spot({ at: [0, y(1.36), z(-1.02)], size: .235, stretch: 1.15, color: white, along: [0, 1, 0] });
      f.ribbon(trunk, [[.16, .25, .035], [.35, .25, .050], [.6, .25, .050], [.86, .25, .035]], back);
      for (const side of [0, 1]) for (const [along, turn, size] of [[.20, .13, .062], [.31, .17, .066], [.43, .15, .068], [.55, .17, .066], [.67, .15, .064], [.79, .13, .055], [.26, .075, .056], [.37, .085, .060], [.49, .08, .060], [.61, .085, .058], [.73, .075, .054], [.35, .02, .052], [.50, .015, .054], [.65, .02, .050]])
        f.patch(trunk, along, side ? .5 - turn : turn, { size, color: white, stretch: 1.15 });
      antler(f, around, [[.12, .30, .02], [.25, .56, -.16], [.42, .82, -.20], [.47, 1.08, -.08]], [[[.16, .40, -.02], [.17, .62, .18]], [[.36, .76, -.19], [.36, 1.00, .06]]], .080, '#c7a06d');
    });
  },

  // 臺灣水鹿: the largest deer, plain dark brown, shaggy neck, big scent gland under the eye.
  sambar() {
    const coat = '#8a6248', dark = '#5e4032', pale = '#d9b98f', ink = '#2f211b';
    return quadruped('sambar', { squat: .74,
      torso: { hip: -.72, chest: .60, sides: 10, paint: under(coat, dark, -.76),
        rings: [[-1.20, 1.60, .24, .23, .24], [-1.00, 1.62, .47, .43, .46], [-.55, 1.59, .56, .49, .53], [.02, 1.56, .54, .47, .54], [.58, 1.60, .55, .50, .54], [.94, 1.70, .41, .42, .42], [1.10, 1.76, .22, .25, .24]] },
      neck: { from: [0, 1.84, .80], to: [0, 2.40, 1.18], r: [.50, .40], paint: coat },
      head: { size: 1.46, paint: ({ out, u }) => out.y < chin(-.6, u) ? pale : u > 4.2 ? dark : coat,
        rings: [[-.26, .05, .18, .17, .17], [-.13, .07, .32, .28, .27], [.10, .07, .355, .30, .29], [.32, .02, .29, .23, .25], [.48, -.04, .21, .17, .185], [.68, -.07, .185, .14, .15], [.75, -.07, .11, .08, .09]],
        nose: { at: [0, -.03, .745], r: [.105, .072, .055] },
        eyes: { at: [.276, .088, .275], r: .082, turn: .80, deep: .48 },
        ears: { at: [.26, .20, -.06], tip: [.66, .36, -.10], w: .185, color: coat, inner: '#e8cfae', round: .78, face: .5 } },
      tail: { points: [[0, 1.78, -1.16], [0, 1.70, -1.42], [0, 1.38, -1.52]], r: [.11, .15, .08], paint: ({ out }) => out.z > 0 ? pale : dark },
      legs: {
        f: { hip: [.34, 1.38, .62], knee: [.34, .72, .68], foot: [.34, .15, .62], r: [.24, .135, .112, .125], paint: hoofed(coat, '#b99872', ink, .44), paw: 'hoof' },
        h: { hip: [.35, 1.40, -.72], knee: [.35, .74, -.90], foot: [.35, .15, -.76], r: [.30, .142, .114, .127], paint: hoofed(coat, '#b99872', ink, .44), paw: 'hoof' } },
    }, ({ f, around, y, z }) => {
      f.spot({ at: around([0, -.42, .10]), size: .27, stretch: 1.25, color: dark, along: [0, 1, 0] });
      f.spot({ at: [0, y(1.56), z(-1.22)], size: .20, stretch: 1.2, color: pale, along: [0, 1, 0] });
      antler(f, around, [[.13, .31, .0], [.28, .56, -.18], [.45, .84, -.22], [.47, 1.12, -.04]], [[[.18, .40, -.05], [.20, .66, .20]], [[.43, .86, -.21], [.60, 1.06, -.20]]], .078, '#b08d62');
    });
  },

  // 臺灣野山羊: compact and shaggy, short swept-back horns on both sexes, yellow throat.
  serow() {
    const coat = '#6f4f3d', dark = '#4a3429', throat = '#e8b866', ink = '#2a1e1a';
    return quadruped('serow', { squat: .80,
      torso: { hip: -.52, chest: .44, sides: 10, paint: coat,
        rings: [[-.92, 1.16, .21, .21, .22], [-.76, 1.17, .42, .38, .42], [-.38, 1.14, .50, .43, .48], [.04, 1.12, .48, .42, .48], [.44, 1.16, .49, .45, .48], [.72, 1.24, .36, .38, .36], [.86, 1.29, .19, .22, .20]] },
      neck: { from: [0, 1.36, .62], to: [0, 1.74, .92], r: [.42, .33], paint: coat },
      head: { size: 1.16, paint: ({ out, ring, u }) => out.y < chin(-.5, u) ? throat : ring >= 4 ? dark : coat,
        rings: [[-.24, .05, .18, .17, .17], [-.12, .07, .32, .28, .27], [.10, .06, .35, .29, .29], [.30, .0, .29, .22, .26], [.44, -.07, .205, .16, .19], [.58, -.10, .175, .13, .14], [.64, -.10, .10, .08, .09]],
        nose: { at: [0, -.05, .635], r: [.095, .066, .05] },
        eyes: { at: [.274, .068, .250], r: .086, turn: .80, deep: .48 },
        ears: { at: [.27, .16, -.04], tip: [.62, .30, -.10], w: .145, color: coat, inner: '#e9cfae', round: .72, face: .55 } },
      tail: { points: [[0, 1.32, -.90], [0, 1.28, -1.10], [0, 1.10, -1.18]], r: [.08, .11, .06], paint: ({ u }) => u > .85 ? dark : coat },
      legs: {
        f: { hip: [.30, .98, .46], knee: [.30, .52, .50], foot: [.30, .14, .46], toe: .14, r: [.215, .135, .120, .132], paint: hoofed(coat, '#a9805a', ink, .36), paw: 'hoof' },
        h: { hip: [.31, 1.00, -.52], knee: [.31, .54, -.66], foot: [.31, .14, -.54], toe: .14, r: [.265, .140, .122, .134], paint: hoofed(coat, '#a9805a', ink, .36), paw: 'hoof' } },
    }, ({ f, around }) => {
      for (const side of sides) {
        f.tube({ points: [[.105, .27, .04], [.130, .48, -.08], [.145, .64, -.28]].map(([x, y, z]) => around([x * side, y, z])), r: [.074, .056, .016], skin: 'head', paint: ink, sides: 10 });
      }
      // A stiff dark mane from the crown to the shoulders.
      f.spot({ at: around([0, -.30, .10]), size: .215, stretch: 1.05, color: throat, along: [0, 1, 0] });
      f.stripe([[0, .36, .02, .030], [0, .33, -.16, .075], [0, .20, -.34, .100], [0, .04, -.52, .092], [0, -.12, -.70, .034]].map(([x, y, z, w]) => [...around([x, y, z]), w]), dark);
      f.loft({ axis: 'z', k: .10, caps: .9, paint: coat, rings: [[[0, -.16, -.66], .06, .03, 'chest'], [[0, .00, -.50], .075, .07, [['chest', .5], ['neck', .5]]], [[0, .14, -.34], .080, .08, 'neck'], [[0, .27, -.18], .070, .06, [['neck', .4], ['head', .6]]], [[0, .31, -.02], .045, .03, 'head']].map(([c, w, up, skin]) => ({ c: around(c), w, up, down: .12, sq: 0, skin })) });
    });
  },

  // 臺灣野豬: wedge head on a barrel, bristles along the back, small tusks, a pale stripe on the cheek.
  boar({ young = false } = {}) {
    const coat = young ? '#b5794a' : '#6b554a', dark = young ? '#7c4a2c' : '#40332f', pale = young ? '#f0cf9b' : '#8f7767', snout = '#b98479', ink = '#241b1a';
    return quadruped('boar', { squat: .78,
      torso: { hip: -.56, chest: .44, sides: 10, paint: young ? under(coat, pale, -.78) : coat,
        rings: [[-.98, .92, .22, .22, .22], [-.80, .93, .43, .38, .40], [-.40, .92, .51, .45, .47], [.04, .94, .53, .50, .49], [.46, .98, .52, .53, .50], [.78, .98, .43, .46, .42], [.94, .96, .28, .32, .28]] },
      neck: { from: [0, 1.02, .70], to: [0, 1.02, 1.00], r: [.46, .42], paint: coat },
      head: { size: 1.10, sides: 9, paint: coat,
        rings: [[-.22, .06, .26, .30, .26], [-.04, .06, .37, .35, .33], [.16, .02, .35, .29, .31], [.36, -.05, .26, .20, .23], [.54, -.10, .185, .140, .155], [.68, -.13, .150, .118, .122]], end: .5,
        eyes: { at: [.305, .115, .250], r: .070, turn: .80 },
        ears: { at: [.22, .28, -.04], tip: [.38, .56, .02], w: .165, color: dark, inner: '#c39a8c', round: .74, face: .2 } },
      tail: { points: [[0, 1.10, -.95], [0, 1.00, -1.12], [0, .78, -1.20], [0, .64, -1.18]], r: [.06, .045, .038, .058], paint: ({ ring }) => ring >= 2 ? dark : coat },
      legs: {
        f: { hip: [.31, .74, .50], knee: [.31, .40, .54], foot: [.31, .12, .50], r: [.225, .130, .108, .118], paint: hoofed(coat, dark, ink, .26), paw: 'hoof' },
        h: { hip: [.32, .76, -.56], knee: [.32, .42, -.68], foot: [.32, .12, -.58], r: [.275, .135, .110, .120], paint: hoofed(coat, dark, ink, .26), paw: 'hoof' } },
    }, ({ f, trunk, around, z }) => {
      f.blob({ c: around([0, -.125, .735]), r: [.172, .140, .060], skin: 'head', paint: snout, k: .02 });
      for (const side of sides) {
        f.blob({ c: around([.062 * side, -.120, .792]), r: [.024, .040, .010], skin: 'head', paint: '#7a4a47', shell: true });
        f.stripe([[.200 * side, -.10, .44, .050], [.285 * side, -.12, .26, .085], [.345 * side, -.16, .04, .075]].map(([x, y, z, w]) => [...around([x, y, z]), w]), pale);
        if (!young) f.tube({ points: [[.15, -.19, .54], [.215, -.13, .58], [.225, -.01, .60]].map(([x, y, z]) => around([x * side, y, z])), r: [.034, .028, .010], skin: 'head', paint: '#fff8e4' });
      }
      if (young) for (const side of [0, 1]) for (const turn of [.03, .115, .195]) for (let i = 0; i < 9; i++) f.patch(trunk, .15 + i * .083, side ? .5 - turn : turn, { size: .034, stretch: 2.2, color: pale });
      else {
        const crest = [[-.74, .28], [-.40, .37], [0, .43], [.36, .50], [.66, .49], [.92, .34]];
        f.loft({ k: .05, paint: dark, rings: crest.map(([a, h]) => ({ c: [0, .80 + h, z(a)], w: .06, up: .12, down: .24, skin: a > 0 ? 'chest' : 'body' })) });
      }
    });
  },

  // 臺灣黑熊: a heavy black body, round ears, a brown muzzle and the cream V on the chest.
  bear() {
    const coat = '#544d52', cream = '#fff0c4', snout = '#c69a68', paw = '#3d363a';
    return quadruped('bear', { squat: .74,
      torso: { hip: -.62, chest: .48, sides: 10, paint: coat,
        rings: [[-1.12, 1.18, .30, .28, .30], [-.92, 1.18, .60, .54, .56], [-.45, 1.14, .74, .64, .67], [.05, 1.12, .72, .62, .66], [.50, 1.17, .71, .64, .64], [.84, 1.24, .54, .52, .50], [1.00, 1.28, .30, .30, .28]] },
      neck: { from: [0, 1.34, .76], to: [0, 1.56, 1.06], r: [.52, .46], paint: () => coat },
      head: { size: 1.14, sides: 10, paint: coat,
        rings: [[-.36, .04, .30, .28, .28], [-.18, .08, .50, .44, .40], [.10, .08, .55, .46, .43], [.34, .01, .44, .35, .36], [.46, -.09, .28, .19, .22], [.64, -.12, .24, .16, .17], [.72, -.12, .15, .10, .12]],
        nose: { at: [0, -.025, .715], r: [.115, .078, .06], color: '#1b1514' },
        eyes: { at: [.285, .105, .425], r: .076, turn: .45, tall: 1.08 } },
      tail: { points: [[0, 1.30, -1.06], [0, 1.24, -1.20], [0, 1.14, -1.26]], r: [.14, .13, .08], paint: coat },
      legs: {
        f: { hip: [.42, .98, .50], knee: [.44, .52, .56], foot: [.44, .13, .50], toe: .28, r: [.32, .235, .215, .245], paint: pawed(coat, paw) },
        h: { hip: [.42, .98, -.62], knee: [.44, .48, -.72], foot: [.44, .13, -.60], toe: .30, r: [.38, .245, .215, .245], paint: pawed(coat, paw) } },
    }, ({ f, around }) => {
      f.spot({ at: around([0, -.12, .74]), size: .285, stretch: .86, color: snout, along: [0, 1, 0] });
      for (const side of sides) {
        const ear = side > 0 ? 'earL' : 'earR';
        f.bone(ear, 'head', around([.36 * side, .38, -.04]));
        f.blob({ c: around([.40 * side, .47, -.04]), r: [.185, .185, .095], skin: ear, paint: coat, turn: [0, .25 * side, 0], k: .05 });
        f.blob({ c: around([.418 * side, .475, .040]), r: [.112, .112, .045], skin: ear, paint: '#8d7a72', turn: [0, .25 * side, 0], shell: true });
      }
      // The V hangs from the shoulders to the breastbone, low enough to clear the chin.
      for (const side of sides) f.stripe([[.47, 1.10, 1.00, .060], [.36, .92, 1.06, .100], [.20, .72, .96, .122], [0, .56, .74, .115]].map(([x, y, z, w]) => [x * side, y * .985, z, w]), cream);
    });
  },

  // 石虎: yellow-brown with big dark blotches, two white lines on the brow, a white spot behind each ear.
  leopardcat() {
    const coat = '#e3ac63', dark = '#5b3a22', pale = '#fff6e4', ink = '#33211a';
    return quadruped('leopardcat', { squat: .80,
      torso: { hip: -.46, chest: .34, paint: under(coat, pale, -.72),
        rings: [[-.76, .74, .16, .15, .15], [-.60, .75, .29, .27, .26], [-.28, .73, .33, .29, .30], [.06, .72, .32, .28, .30], [.36, .74, .33, .30, .31], [.56, .79, .24, .24, .24], [.66, .82, .13, .13, .13]] },
      neck: { from: [0, .84, .46], to: [0, 1.06, .68], r: [.26, .25], paint: ({ out }) => out.z > .4 && out.y < .4 ? pale : coat },
      head: { size: 1.12, sides: 10, paint: ({ out, u }) => out.y < chin(-.42, u) ? pale : coat,
        rings: [[-.28, .04, .19, .18, .18], [-.14, .06, .34, .29, .26], [.08, .06, .39, .31, .285], [.26, .01, .32, .24, .25], [.35, -.06, .19, .125, .145], [.41, -.075, .12, .08, .10]],
        nose: { at: [0, -.02, .405], r: [.055, .040, .035], color: '#d17f75' },
        eyes: { at: [.212, .078, .286], r: .078, turn: .52 },
        ears: { at: [.24, .27, -.02], tip: [.33, .54, -.05], w: .160, color: ink, inner: '#ffdcc0', round: .80, face: .25, back: '#ffffff' } },
      tail: { points: [[0, .84, -.70], [0, .82, -.98], [0, .70, -1.26], [0, .62, -1.54], [0, .66, -1.82], [0, .80, -2.02]], r: [.120, .145, .155, .155, .150, .110], paint: ({ u }) => u > 4.35 ? ink : u > 1 && (u * 1.55) % 1 > .56 ? dark : coat },
      legs: {
        f: { hip: [.19, .62, .36], knee: [.19, .36, .41], foot: [.19, .09, .38], toe: .15, r: [.155, .110, .100, .120], paint: pawed(coat, pale) },
        h: { hip: [.20, .64, -.44], knee: [.20, .34, -.56], foot: [.20, .09, -.46], toe: .15, r: [.195, .114, .100, .122], paint: pawed(coat, pale) } },
    }, ({ f, trunk, around }) => {
      for (const side of [0, 1]) for (const [along, turn, size, stretch] of [[.24, .10, .085, 1.5], [.38, .16, .092, 1.35], [.50, .08, .085, 1.4], [.63, .15, .090, 1.35], [.76, .09, .075, 1.3], [.45, .225, .060, 1.2], [.57, .02, .066, 1.2], [.31, .03, .062, 1.2]])
        f.patch(trunk, along, side ? .5 - turn : turn, { size, stretch, color: dark, turn: side ? -.35 : .35 });
      for (const side of sides) f.spot({ at: around([.085 * side, -.075, .40]), size: .108, stretch: 1.0, color: pale });
      for (const side of sides) {
        // Brow: dark, white, dark, white, dark.
        f.stripe([[.072 * side, .11, .34, .022], [.078 * side, .24, .25, .030], [.108 * side, .35, .06, .032]].map(([x, y, z, w]) => [...around([x, y, z]), w]), '#ffffff');
        f.stripe([[.150 * side, .215, .26, .020], [.160 * side, .29, .16, .028], [.185 * side, .35, .02, .030]].map(([x, y, z, w]) => [...around([x, y, z]), w]), dark);
        f.stripe([[.305 * side, -.035, .20, .014], [.360 * side, -.030, .10, .022], [.385 * side, .000, .0, .018]].map(([x, y, z, w]) => [...around([x, y, z]), w]), dark); f.stripe([[.285 * side, -.115, .20, .013], [.335 * side, -.125, .10, .020], [.360 * side, -.105, .0, .016]].map(([x, y, z, w]) => [...around([x, y, z]), w]), dark);
      }
      f.stripe([[0, .20, .30, .018], [0, .30, .18, .028], [0, .37, .04, .032]].map(([x, y, z, w]) => [...around([x, y, z]), w]), dark);
    });
  },

  // 白鼻心: grey-brown, dark face with one white line from brow to nose, long dark tail.
  civet() {
    const coat = '#a58a6d', dark = '#4b3a34', pale = '#e2ccab', white = '#fffaf0';
    return quadruped('civet', { squat: .80,
      torso: { hip: -.52, chest: .38, paint: under(coat, pale, -.76),
        rings: [[-.84, .70, .16, .15, .15], [-.68, .71, .30, .27, .26], [-.32, .69, .34, .30, .30], [.06, .68, .32, .28, .29], [.38, .70, .32, .29, .29], [.60, .75, .24, .23, .23], [.70, .78, .13, .13, .13]] },
      neck: { from: [0, .80, .50], to: [0, .98, .74], r: [.25, .23], paint: () => coat },
      head: { size: 1.12, sides: 9, paint: ({ out, u }) => out.y < chin(-.5, u) ? pale : coat,
        rings: [[-.26, .04, .18, .17, .17], [-.13, .06, .31, .27, .25], [.08, .05, .335, .27, .26], [.26, .0, .25, .19, .21], [.40, -.05, .15, .115, .13], [.50, -.065, .10, .07, .085]],
        nose: { at: [0, -.03, .495], r: [.060, .044, .035], color: '#8d5a55' },
        eyes: { at: [.232, .070, .240], r: .078, turn: .72 },
        ears: { at: [.23, .22, -.04], tip: [.36, .42, -.06], w: .135, color: dark, inner: '#d9b9a0', round: .84, face: .3 } },
      tail: { points: [[0, .78, -.80], [0, .74, -1.06], [0, .60, -1.32], [0, .50, -1.60], [0, .52, -1.88], [0, .62, -2.10]], r: [.13, .145, .145, .135, .115, .07], paint: ({ u }) => u > 2.6 ? dark : coat },
      legs: {
        f: { hip: [.19, .58, .40], knee: [.19, .33, .45], foot: [.19, .09, .42], toe: .15, r: [.155, .112, .100, .116], paint: ({ part, y }) => part === 'foot' || y < .26 ? dark : coat },
        h: { hip: [.20, .60, -.50], knee: [.20, .32, -.62], foot: [.20, .09, -.52], toe: .16, r: [.200, .116, .102, .118], paint: ({ part, y }) => part === 'foot' || y < .26 ? dark : coat } },
    }, ({ f, around }) => {
      f.spot({ at: around([0, .02, .44]), size: .335, stretch: .92, color: dark, along: [0, 1, 0] }); f.spot({ at: around([0, .26, .16]), size: .24, color: dark });
      for (const side of sides) f.spot({ at: around([.235 * side, .055, .215]), size: .165, color: dark });
      for (const side of sides) { f.spot({ at: around([.225 * side, -.055, .235]), size: .058, stretch: 1.1, color: pale }); f.spot({ at: around([.29 * side, .05, .03]), size: .055, stretch: 1.3, color: pale, along: [0, 1, 0] }); }
      const path = [[-.02, .485, .030], [.055, .42, .040], [.185, .28, .052], [.300, .13, .055], [.345, -.04, .045], [.250, -.22, .03]];
      f.stripe(path.map(([h, z, w]) => [...around([0, h, z]), w]), white);
    });
  },

  // 臺灣野兔: long black-tipped ears, long hind feet, grey-brown.
  hare() {
    const coat = '#b98f62', dark = '#4d382b', pale = '#fff2dc';
    return quadruped('hare', { squat: .86,
      torso: { hip: -.34, chest: .24, paint: under(coat, pale, -.72),
        rings: [[-.66, .56, .15, .15, .15], [-.52, .58, .32, .32, .30], [-.24, .58, .36, .36, .34], [.06, .55, .31, .30, .30], [.28, .55, .27, .26, .27], [.44, .59, .19, .19, .19], [.52, .61, .10, .10, .10]] },
      neck: { from: [0, .64, .34], to: [0, .86, .50], r: [.21, .21], paint: coat },
      head: { size: 1.18, sides: 9, paint: ({ out, u }) => out.y < chin(-.80, u) ? pale : coat,
        rings: [[-.22, .03, .15, .15, .15], [-.11, .05, .245, .225, .21], [.08, .04, .265, .23, .22], [.23, -.01, .21, .165, .18], [.33, -.05, .13, .10, .115], [.38, -.06, .08, .06, .07]],
        nose: { at: [0, -.025, .375], r: [.048, .034, .03], color: '#c98476' },
        eyes: { at: [.206, .056, .158], r: .080, turn: .92, deep: .46 },
        ears: { at: [.10, .20, -.06], tip: [.19, .86, -.22], w: .105, color: coat, inner: '#f3cdb4', round: .72, face: .3, end: dark } },
      tail: { points: [[0, .66, -.62], [0, .72, -.74], [0, .74, -.82]], r: [.10, .125, .075], paint: ({ out }) => out.y > .3 ? dark : pale },
      legs: {
        f: { hip: [.13, .46, .26], knee: [.13, .26, .30], foot: [.13, .07, .28], toe: .12, r: [.105, .075, .068, .080], paint: pawed(coat, pale) },
        h: { hip: [.21, .50, -.34], knee: [.23, .24, -.50], foot: [.23, .07, -.34], toe: .26, r: [.225, .112, .082, .092], paint: pawed(coat, pale) } },
    }, ({ f, around, y, z }) => { f.spot({ at: around([0, -.12, .36]), size: .115, stretch: .9, color: pale }); f.spot({ at: around([0, -.22, .06]), size: .150, stretch: 1.3, color: pale, along: [0, 1, 0] }); void y; void z; });
  },

  // 穿山甲: a long low animal roofed with big rounded scales from the crown to the tip of the tail, bare pointed face.
  pangolin() {
    const skin = '#e6c3a2', dark = '#5f4331', shades = ['#b98a5b', '#ad7f52', '#c2935f'], edge = '#80593a', shine = '#d3a673';
    // Rows of roof tiles: `s` runs from head to tail, `a` round the body; the tile nearer the head lies on top.
    const tiles = (s, a) => { for (let k = Math.floor(s) - 1; k <= Math.floor(s); k++) { const shift = k & 1 ? .5 : 0, c = Math.round(a - shift) + shift, d = Math.hypot((a - c) / .60, (s - k) / 1.52); if (d < 1 && s >= k - .1) return d > .90 ? edge : d > .74 && s > k + .55 ? shine : shades[Math.abs(k * 7 + Math.round(c * 2) * 3) % 3]; } return edge; };
    const round = ({ out }) => Math.atan2(out.x, out.y) / TAU * 13, body = p => p.out.y < -.50 ? skin : tiles((2.2 - p.z) / .150, round(p)), limb = p => p.part === 'foot' || p.y < .13 ? dark : tiles((1.2 - p.y) / .105, Math.atan2(p.out.z, p.out.x) / TAU * 8);
    return quadruped('pangolin', { squat: .84, points: 2500,
      torso: { hip: -.46, chest: .34, paint: body, rings: [[-.86, .54, .24, .23, .22], [-.66, .58, .38, .36, .30], [-.30, .60, .45, .42, .33], [.06, .58, .43, .40, .32], [.38, .54, .36, .34, .28], [.60, .52, .26, .25, .21], [.70, .51, .16, .16, .14]] },
      neck: { from: [0, .54, .54], to: [0, .55, .74], r: [.24, .21], paint: p => p.out.y < -.15 ? skin : tiles((2.2 - p.z) / .150, round(p)) },
      head: { size: 1.16, paint: p => p.u < 2.05 + p.out.y * .35 && p.out.y > .05 ? tiles((2.2 - p.z) / .125, round(p)) : skin,
        rings: [[-.20, .02, .17, .17, .15], [-.08, .03, .245, .225, .19], [.10, .02, .235, .20, .18], [.27, -.03, .165, .135, .13], [.41, -.075, .115, .092, .092], [.49, -.09, .085, .070, .072]],
        nose: { at: [0, -.075, .50], r: [.050, .038, .032], color: '#7b5247' },
        eyes: { at: [.192, .035, .180], r: .054, turn: .90 },
        ears: { at: [.21, .07, .03], tip: [.29, .13, -.01], w: .075, deep: .5, color: skin, inner: '#c99a80', round: .95, face: .8 } },
      tail: { points: [[0, .56, -.76], [0, .50, -1.04], [0, .40, -1.34], [0, .30, -1.64], [0, .22, -1.94], [0, .18, -2.16]], r: [.31, .30, .27, .22, .155, .075], flat: 1.18, paint: body },
      legs: {
        f: { hip: [.25, .42, .36], knee: [.27, .23, .42], foot: [.27, .08, .38], toe: .20, r: [.180, .125, .108, .118], paint: limb },
        h: { hip: [.27, .44, -.48], knee: [.29, .22, -.56], foot: [.29, .08, -.46], toe: .16, r: [.220, .135, .112, .122], paint: limb } },
    }, ({ f }) => {
      for (const side of sides) for (const x of [-.055, .0, .055]) f.tube({ points: [[(.27 + x) * side, .055, .48], [(.27 + x) * side, .045, .57], [(.27 + x) * side, .012, .64]], r: [.026, .022, .012], skin: side > 0 ? 'fLF' : 'fRF', paint: '#f1dfc0', sides: 7, per: 3 });
      // Shut tight it is a ball, tiled all round, with the tail laid over the seam.
      const c = [0, .40, -.08], R = .41; f.bone('ball', null, c); f.fine.ball = { grain: .016, points: 900 };
      f.blob({ c, r: [R * .94, R, R], skin: 'ball', piece: 'ball', paint: ({ x, y, z }) => tiles((Math.atan2(z - c[2], y - c[1]) / TAU + 1) * 15, x / R * 3.4) });
      f.loft({ piece: 'ball', axis: 'y', k: .03, paint: ({ x, y, z }) => tiles(20 - (Math.atan2(z - c[2], y - c[1]) / TAU + 1) * 15, x / R * 4.2 + .5), rings: Array.from({ length: 9 }, (_, i) => { const a = -.35 + i * .34, r = R * .97; return { c: [0, c[1] + Math.cos(a) * r, c[2] + Math.sin(a) * r], w: .235 - i * .020, up: .062, sq: 0, skin: 'ball' }; }) });
    });
  },

  // 黃喉貂: long and springy, blazing yellow throat, dark head, legs and tail.
  marten() {
    const coat = '#cf9447', dark = '#4a352d', yellow = '#ffd452', pale = '#fff6df';
    return quadruped('marten', { squat: .78,
      torso: { hip: -.52, chest: .42, sides: 9, paint: ({ out, z }) => out.y < -.62 + (z + .3) * 1.05 ? yellow : coat,
        rings: [[-.82, .64, .14, .14, .14], [-.68, .65, .25, .23, .22], [-.34, .63, .27, .24, .24], [.06, .62, .26, .23, .24], [.42, .64, .27, .24, .25], [.62, .69, .20, .20, .20], [.72, .72, .11, .11, .11]] },
      neck: { from: [0, .74, .54], to: [0, .96, .80], r: [.22, .20], paint: ({ out }) => out.y > .55 ? dark : yellow },
      head: { size: 1.12, sides: 9, paint: ({ out, ring, u }) => out.y < chin(-.3, u) ? pale : dark,
        rings: [[-.23, .03, .15, .15, .15], [-.11, .05, .27, .235, .22], [.08, .04, .29, .23, .22], [.24, -.01, .21, .16, .17], [.36, -.05, .125, .095, .105], [.43, -.06, .08, .055, .065]],
        nose: { at: [0, -.03, .425], r: [.050, .036, .03], color: '#1f1614' },
        eyes: { at: [.196, .062, .222], r: .070, turn: .66, glint: .40 },
        ears: { at: [.20, .19, -.04], tip: [.29, .37, -.06], w: .125, color: dark, inner: '#f3d6a8', round: .88, face: .3 } },
      tail: { points: [[0, .70, -.78], [0, .68, -1.04], [0, .58, -1.30], [0, .52, -1.56], [0, .56, -1.80], [0, .66, -1.98]], r: [.11, .135, .145, .14, .12, .06], paint: dark },
      legs: {
        f: { hip: [.16, .54, .44], knee: [.16, .30, .49], foot: [.16, .08, .46], toe: .14, r: [.130, .098, .090, .104], paint: ({ part, y }) => part === 'foot' || y < .30 ? dark : yellow },
        h: { hip: [.17, .56, -.50], knee: [.17, .29, -.61], foot: [.17, .08, -.51], toe: .15, r: [.165, .102, .090, .106], paint: () => dark } },
    });
  },

  // 臺灣獼猴: round grey-brown body, bare pink face with whiskers, long tail, hands instead of paws.
  macaque({ young = false } = {}) {
    const coat = '#a08a66', high = '#b39c74', dark = '#5c4d40', face = '#f0b49a', pale = '#e2d2b2';
    return quadruped('macaque', { squat: .90,
      torso: { hip: -.36, chest: .30, paint: coat,
        rings: [[-.62, .80, .16, .16, .16], [-.48, .82, .33, .32, .31], [-.20, .82, .37, .34, .35], [.10, .84, .35, .32, .34], [.34, .88, .33, .31, .31], [.50, .94, .23, .23, .22], [.58, .97, .12, .12, .12]] },
      neck: { from: [0, .98, .40], to: [0, 1.12, .60], r: [.25, .24], paint: () => coat },
      head: { size: 1.12, sides: 10, paint: coat,
        rings: [[-.26, .06, .20, .19, .18], [-.12, .08, .34, .31, .27], [.08, .08, .365, .32, .28], [.22, .04, .30, .25, .25], [.29, -.03, .20, .15, .17], [.37, -.075, .145, .095, .115], [.40, -.08, .09, .06, .07]],
        nose: { at: [0, -.015, .355], r: [.045, .030, .03], color: '#c77f6c' },
        eyes: { at: [.112, .085, .300], r: .060, turn: .24, tall: 1.2 } },
      tail: { points: [[0, .92, -.58], [0, .98, -.78], [0, .94, -1.00], [0, .82, -1.20], [0, .74, -1.40]], r: [.075, .078, .078, .078, .070], paint: ({ ring }) => ring >= 3 ? dark : coat },
      legs: {
        f: { hip: [.23, .78, .30], knee: [.25, .44, .33], foot: [.25, .08, .32], toe: .17, r: [.145, .100, .088, .092], paint: pawed(coat, dark) },
        h: { hip: [.24, .74, -.34], knee: [.27, .42, -.30], foot: [.27, .08, -.32], toe: .19, r: [.185, .115, .092, .095], paint: pawed(coat, dark) } },
    }, ({ f, around, trunk }) => {
      f.ribbon(trunk, [[.16, .75, .11], [.34, .75, .185], [.60, .75, .200], [.82, .75, .190], [.97, .72, .150]], pale);
      for (const side of sides) {
        const ear = side > 0 ? 'earL' : 'earR';
        f.bone(ear, 'head', around([.33 * side, .06, .02]));
        f.blob({ c: around([.385 * side, .07, .015]), r: [.095, .125, .055], skin: ear, paint: face, turn: [0, .5 * side, 0], k: .03 });
      }
      for (const [c, k] of [[face, 1.05]]) { f.spot({ at: around([0, -.045, .37]), size: .205 * k, stretch: .92, color: c, along: [0, 1, 0] }); for (const side of sides) f.spot({ at: around([.112 * side, .100, .30]), size: .125 * k, stretch: 1.12, color: c, along: [0, 1, 0] }); }
      f.tube({ points: [[-.095, -.055, .365], [-.05, -.098, .405], [0, -.112, .415], [.05, -.098, .405], [.095, -.055, .365]].map(around), r: .009, skin: 'head', paint: '#9c5748', sides: 6 });
      void young;
    });
  },

  // 白面鼯鼠: white face with big night eyes, red-brown back, long bushy tail, a gliding skin from wrist to ankle.
  squirrel() {
    const coat = '#a4502f', high = '#b96340', white = '#fffaf0', dark = '#3d2621', pink = '#f0b9a4';
    return quadruped('squirrel', { squat: .82,
      torso: { hip: -.38, chest: .32, sides: 9, paint: under(coat, white, -.72),
        rings: [[-.66, .56, .15, .15, .15], [-.52, .58, .31, .29, .27], [-.22, .58, .36, .32, .31], [.10, .57, .34, .30, .30], [.34, .60, .30, .28, .28], [.50, .65, .22, .21, .21], [.58, .68, .12, .12, .12]] },
      neck: { from: [0, .70, .38], to: [0, .88, .54], r: [.25, .25], paint: coat },
      head: { size: 1.18, sides: 10, paint: coat,
        rings: [[-.24, .05, .17, .17, .17], [-.12, .06, .31, .27, .25], [.07, .05, .335, .27, .26], [.21, .01, .27, .20, .22], [.30, -.05, .155, .11, .125], [.35, -.06, .09, .06, .075]],
        nose: { at: [0, -.03, .345], r: [.048, .034, .03], color: '#e08f83' },
        eyes: { at: [.200, .062, .236], r: .074, turn: .66 },
        ears: { at: [.20, .22, -.05], tip: [.29, .39, -.07], w: .105, color: coat, inner: pink, round: .80, face: .35 } },
      tail: { points: [[0, .62, -.62], [0, .60, -.92], [0, .56, -1.26], [0, .55, -1.62], [0, .62, -1.98], [0, .78, -2.24]], r: [.11, .180, .215, .215, .185, .11], paint: ({ u, out }) => u < .55 + out.y * .12 ? coat : dark },
      legs: {
        f: { hip: [.21, .46, .34], knee: [.24, .27, .40], foot: [.24, .07, .38], toe: .12, r: [.120, .082, .074, .086], paint: pawed(coat, pink) },
        h: { hip: [.23, .48, -.40], knee: [.27, .27, -.48], foot: [.27, .07, -.38], toe: .16, r: [.175, .098, .078, .090], paint: pawed(coat, pink) } },
    }, ({ f, around, y, z }) => {
      f.spot({ at: [0, y(.60), z(.62)], size: .190, stretch: 1.15, color: white, along: [0, 1, 0] });
      f.spot({ at: around([0, -.01, .37]), size: .285, stretch: .86, color: white, along: [0, 1, 0] });
      for (const side of sides) f.spot({ at: around([.21 * side, .04, .24]), size: .175, stretch: 1.05, color: white, along: [0, 1, 0] });
      // The gliding skin: one rounded square from wrist to ankle, opened only in the air.
      f.bone('gown', 'body', [0, y(.56), z(-.06)]); f.fine.gown = { grain: .014, points: 620 };
      // Wrist, waist and ankle on each side; the edge between them curves in, the middle is domed.
      const top = y(.56), half = [[.40, .20, .50], [.95, -.02, .46], [.78, .17, -.02], [.93, -.06, -.50], [.38, .16, -.58], [.44, .30, .02]], points = [[0, .22, .50], [0, .32, .02], [0, .20, -.58]];
      for (const side of sides) half.forEach(([a, h, b]) => points.push([a * side, h, b])); const faces = []; for (const s of [3, 9]) { const [c, w, e, a, r, i] = [0, 1, 2, 3, 4, 5].map(k => s + k), tri = [[0, c, i], [0, i, 1], [c, w, i], [w, e, i], [e, a, i], [a, r, i], [1, i, r], [1, r, 2]]; faces.push(...(s === 3 ? tri.map(([p, q, t]) => [p, t, q]) : tri)); }
      f.sheet({ points: points.map(([a, h, b]) => [a, top + h - .06, b]), faces: faces.map(([p, q, t]) => [q, p, t]), skins: points.map(() => 'gown'), thickness: .045, rounds: 3, paint: ({ up }) => up > 0 ? '#b85c38' : '#ffe9d3' });
    });
  },
};
