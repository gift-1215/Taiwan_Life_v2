// How bodies move. A pose is a plain set of named numbers; each action writes the numbers it wants and the
// puppet blends from what it was doing before. Feet are placed on the ground and the legs are solved to reach
// them, so a walking animal never skates.
import * as THREE from 'three';

const { clamp, lerp, smoothstep } = THREE.MathUtils, TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos;
const ease = (t, a, b) => smoothstep(t, a, b), pulse = (t, a, b, c, d) => ease(t, a, b) * (1 - ease(t, c, d));
const wrap = t => t - Math.floor(t);
// Digging for ants goes in turns of so many seconds: scraping first, then a while with the snout in the hole. 0 scraping … 1 lapping.
export const FORAGE = 5.2;
export const lapping = (t, T) => pulse(wrap((t - .3) / FORAGE), .50, .60, .92, 1) * Math.min(ease(t, 0, .7), 1 - ease(t, T - .7, T));
const X = new THREE.Vector3(1, 0, 0);

export const chance = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// Footfall order for each gait: left fore, right fore, left hind, right hind.
const GAITS = {
  walk: { phase: { fL: .25, fR: .75, hL: 0, hR: .5 }, duty: .64 },
  trot: { phase: { fL: .5, fR: 0, hL: 0, hR: .5 }, duty: .50 },
  bound: { phase: { fL: .46, fR: .56, hL: 0, hR: .07 }, duty: .36 },
  hop: { phase: { fL: .52, fR: .60, hL: 0, hR: .02 }, duty: .42 },
};

// ---------------------------------------------------------------- four legs
function stand(p, c) {
  for (const leg of c.legs) { p[`${leg}.k`] = 1; p[`${leg}.x`] = 0; p[`${leg}.y`] = 0; p[`${leg}.z`] = 0; p[`${leg}.p`] = 0; }
  p['body.py'] = sin(c.time * 1.9 + c.seed) * .006 * c.H;
}

function stepping(p, c, { gait, stride, lift, sway = 1 }) {
  const { phase, duty } = GAITS[gait], amount = c.moving, running = gait === 'bound' || gait === 'hop';
  for (const leg of c.legs) {
    const u = wrap(c.cycle + phase[leg]), travel = stride * duty, rest = c.foot[leg], front = leg[0] === 'f';
    let z, y = 0, pitch = 0, s;
    if (u < duty) { s = u / duty; z = travel * (.5 - s); pitch = s > .78 ? (s - .78) / .22 * .5 : 0; }
    else {
      s = (u - duty) / (1 - duty); z = travel * (-.5 + ease(s, 0, 1)); y = lift * sin(Math.PI * s) ** .85 * (front ? 1 : .85);
      pitch = lerp(.5, -.25, ease(s, .1, .8)) * (1 - ease(s, .85, 1));
    }
    // Turning moves each foot along a small arc around the middle of the body.
    const swing = c.turn * (stride * duty) / Math.max(.25, c.speed + Math.abs(c.turn) * .4) * (u < duty ? .5 - u / duty : -.5 + ease(s, 0, 1));
    const dx = clamp(swing, -.6, .6) * rest.z, dz = -clamp(swing, -.6, .6) * rest.x;
    p[`${leg}.x`] = dx * amount - Math.sign(rest.x) * (gait === 'trot' ? .03 : .0) * amount;
    p[`${leg}.z`] = (z + dz) * amount; p[`${leg}.y`] = y * amount; p[`${leg}.p`] = pitch * amount;
  }
  const a = c.cycle * TAU, H = c.H;
  if (running) {
    // The spine folds as the hind feet swing forward and opens as they push.
    const gather = cos(a - .5), leap = gait === 'hop' ? .22 : .16;
    p['body.py'] += amount * H * leap * Math.max(0, sin(a - .9)) ** 1.0; p['body.x'] = amount * -.13 * sin(a - .4) + amount * .05 * gather;
    p['chest.x'] = amount * .24 * gather; p['neck.x'] = -amount * .20 * gather; p['head.x'] = amount * .10 * sin(a);
    p['tail1.x'] = amount * .25 * sin(a + .8); p['earL.x'] = p['earR.x'] = -.45 * amount;
  } else {
    const two = a * 2, bob = gait === 'trot' ? .045 : .022;
    p['body.py'] += amount * H * bob * cos(two + .6); p['body.px'] = amount * c.W * .10 * sin(a + 1.2) * sway; p['body.z'] = amount * .045 * sin(a + 1.2) * sway;
    p['body.y'] = amount * .055 * sin(a + .3) * sway; p['chest.y'] = -amount * .10 * sin(a + .3) * sway; p['chest.x'] = amount * .02 * sin(two);
    p['neck.x'] = amount * (.05 * sin(two + 1.1)); p['neck.y'] = amount * .045 * sin(a + .3); p['head.x'] = -amount * .05 * sin(two + .4);
    p['tail1.y'] = amount * .16 * sin(a - .6); p['tail2.y'] = amount * .14 * sin(a - 1.3); p['tail3.y'] = amount * .12 * sin(a - 2);
  }
}

const quad = {
  stand,
  walk(p, c) { stand(p, c); stepping(p, c, { gait: 'walk', stride: c.stride, lift: c.H * .17 }); },
  trot(p, c) { stand(p, c); stepping(p, c, { gait: 'trot', stride: c.stride, lift: c.H * .24 }); p['neck.x'] -= .06; },
  bound(p, c) { stand(p, c); stepping(p, c, { gait: 'bound', stride: c.stride, lift: c.H * .30 }); },
  hop(p, c) { stand(p, c); stepping(p, c, { gait: 'hop', stride: c.stride, lift: c.H * .26 }); },
  // Creeping low with the head level with the back.
  stalk(p, c) {
    stand(p, c); stepping(p, c, { gait: 'walk', stride: c.stride * .8, lift: c.H * .13, sway: .6 });
    p['body.py'] -= c.H * .26; p['neck.x'] += .55; p['head.x'] -= .45; p['tail1.x'] = .05; p['tail3.y'] = .35 * sin(c.time * 3); p['earL.x'] = p['earR.x'] = .12;
  },
  alert(p, c) {
    stand(p, c); const up = ease(c.t, 0, .22);
    p['neck.x'] = -.22 * up; p['head.x'] = .10 * up; p['earL.y'] = .22 * up; p['earR.y'] = -.22 * up; p['body.py'] += .02 * c.H * up; p['tail1.x'] = c.flag * up;
  },
  graze(p, c) {
    stand(p, c); const down = Math.min(ease(c.t, 0, .9), 1 - ease(c.t, c.T - .8, c.T)), bite = Math.max(0, sin(c.t * 5.2)) * pulse(wrap(c.t / 3.1), .1, .2, .8, .95);
    p['body.x'] = (.05 + c.kneel * .26) * down; p['body.py'] -= c.H * (.05 + c.kneel * .16) * down; p['neck.x'] = c.reach * down; p['head.x'] = (c.reachHead - .10 * bite) * down; p['neck.y'] = .07 * sin(c.t * .7 + c.seed) * down;
    p['jaw.x'] = .18 * bite; p['fR.z'] = c.H * .20 * down; p.lock = down; p['fL.z'] = -c.H * .06 * down; for (const leg of ['fL', 'fR']) p[`${leg}.x`] = Math.sign(c.foot[leg].x) * c.H * .14 * c.kneel * down; p['tail1.y'] = .3 * sin(c.time * 5.5) * pulse(wrap(c.time / 4.3 + c.seed), .7, .74, .9, .96);
  },
  drink(p, c) { quad.graze(p, c); const sip = sin(c.t * 7) * pulse(wrap(c.t / 2.6), .05, .15, .75, .9); p['head.x'] += .05 * sip; p['neck.x'] += .03 * sip; p['neck.y'] *= .2; },
  sniffUp(p, c) { stand(p, c); const up = Math.min(ease(c.t, 0, .6), 1 - ease(c.t, c.T - .5, c.T)); p['neck.x'] = -.30 * up; p['head.x'] = (-.30 + .05 * sin(c.t * 9)) * up; p['head.y'] = .30 * sin(c.t * 1.1) * up; p['earL.x'] = p['earR.x'] = -.12 * up; },
  sniffDown(p, c) { quad.graze(p, c); p['neck.y'] = .16 * sin(c.t * 2.1); p['head.x'] += .04 * sin(c.t * 11) - .25 * ease(c.t, 0, .9); },
  // Sitting: the pelvis drops between the hind feet and the chest rises.
  sit(p, c) {
    const d = ease(c.t, 0, .55), H = c.H, up = c.sitUp ?? .52; stand(p, c);
    p['body.py'] -= H * c.sitDrop * d; p['body.pz'] = H * .02 * d; p['body.x'] = -up * d; p['chest.x'] = .10 * d; p['neck.x'] = (up * (c.chinUp ?? .55)) * d; p['head.x'] = up * .28 * d;
    for (const leg of ['hL', 'hR']) { p[`${leg}.z`] = H * .26 * d; p[`${leg}.x`] = Math.sign(c.foot[leg].x) * H * .10 * d; }
    for (const leg of ['fL', 'fR']) p[`${leg}.z`] = -H * .12 * d;
    p.tailLie = d; p['tail1.x'] = c.tailDown * d; p['tail2.y'] = .5 * d; p['tail3.y'] = .55 * d; p['tail4.y'] = .45 * d;
  },
  // Lying on the breast with the legs folded.
  lie(p, c) {
    const d = ease(c.t, 0, 1.0), H = c.H; stand(p, c);
    p['body.py'] = -c.drop * d + sin(c.time * 1.5) * .008 * d; p['body.x'] = .14 * pulse(c.t, 0, .3, .5, 1.0);
    for (const leg of c.legs) { const front = leg[0] === 'f', s = Math.sign(c.foot[leg].x);
      if (!front && c.haunch) { p[`${leg}.z`] = H * .10 * d; continue; }
      if (front && c.paws) { p[`${leg}.z`] = H * .34 * d; p[`${leg}.y`] = .015 * d; p[`${leg}.t`] = lerp(1, .92, d); continue; }
      // Folded under: knee forward, foot back, all of it beneath the belly.
      const f = ease(d, .15, .9); p[`${leg}.k`] = 1 - f; p[`${leg}.ux`] = front ? -.55 : -.95; p[`${leg}.lx`] = front ? 2.05 : 2.15; p[`${leg}.fx`] = front ? .5 : .35; p[`${leg}.uz`] = (front ? .05 : .16) * s; p[`${leg}.t`] = lerp(1, .84, f);
    }
    p['neck.x'] = .06 * d; p.tailLie = d; p['tail1.x'] = c.tailDown * .4 * d; p['tail2.y'] = .22 * d; p['tail3.y'] = .30 * d; p['tail4.y'] = .30 * d;
  },
  sleep(p, c) { quad.lie(p, c); const d = ease(c.t, .8, 2.2); p['neck.x'] += c.nap * d; p['neck.y'] = .30 * d; p['head.x'] = .12 * d; p.blink = ease(c.t, 1.3, 2.0); p.lock = d; p['earL.x'] = p['earR.x'] = c.earsBack * d; },
  // Washing the face with both front paws, sitting up.
  groom(p, c) {
    const d = Math.min(ease(c.t, 0, .5), 1 - ease(c.t, c.T - .5, c.T)), rub = sin(c.t * 7.5); quad.sit(p, c);
    p['body.x'] = -.80 * d; p['neck.x'] = .52 * d + .06 * rub * d; p['head.x'] = .45 * d;
    for (const [leg, s] of [['fL', 1], ['fR', -1]]) { p[`${leg}.m`] = d; p[`${leg}.mx`] = .16 * s; p[`${leg}.my`] = .10 + .11 * rub; p[`${leg}.mz`] = .03; }
    p['earL.x'] = p['earR.x'] = -.35 * d; p['earL.z'] = .15 * rub; p.lock = d; p.blink = ease(d, .5, .9);
  },
  // A cat's wash: one paw to the mouth and over the ear.
  lick(p, c) {
    const d = Math.min(ease(c.t, 0, .7), 1 - ease(c.t, c.T - .6, c.T)), lap = sin(c.t * 6); quad.sit(p, c);
    p['fL.m'] = d; p['fL.mx'] = .05; p['fL.my'] = -.03 + .03 * lap; p['fL.mz'] = .07; p['neck.x'] += .22 * d; p['neck.y'] = .12 * d; p['head.x'] += (.20 + .10 * lap) * d; p.lock = d; p.blink = ease(d, .5, .9);
  },
  // Rubbing the brow and the scent gland along a trunk.
  rub(p, c) {
    const d = Math.min(ease(c.t, 0, .6), 1 - ease(c.t, c.T - .5, c.T)), s = sin(c.t * 4.2); stand(p, c);
    p['neck.x'] = .30 * d + .12 * s * d; p['head.x'] = .22 * d; p['neck.z'] = .18 * s * d; p['head.y'] = .32 * s * d; p['body.pz'] = .06 * s * d; p['fL.z'] = .12 * c.H * d; p['fR.z'] = -.08 * c.H * d; p.lock = d; p.blink = pulse(wrap(c.t / 3), .3, .4, .7, .8);
  },
  // Digging: the front feet scrape one after the other, the head works low.
  dig(p, c) {
    const d = Math.min(ease(c.t, 0, .6), 1 - ease(c.t, c.T - .5, c.T)), H = c.H; stand(p, c);
    p['body.x'] = .12 * d; p['body.py'] -= H * .06 * d; p['neck.x'] = c.digDown * d; p['head.x'] = c.digDown * .7 * d;
    for (const [leg, o] of [['fL', 0], ['fR', .5]]) { const u = wrap(c.t * 1.9 + o); p[`${leg}.z`] = H * (u < .55 ? lerp(.42, -.10, u / .55) : lerp(-.10, .42, ease(u, .55, 1))) * d; p[`${leg}.y`] = H * (u < .55 ? 0 : .30 * sin((u - .55) / .45 * Math.PI)) * d; p[`${leg}.p`] = (u < .55 ? .5 : -.3) * d; }
    p['body.pz'] = .02 * sin(c.t * 24) * d; p['chest.y'] = .07 * sin(c.t * 12) * d; p.lock = d;
  },
  // At an ants' nest: a spell of scraping with both front claws, then the snout goes into the hole and the long tongue works.
  // `lapping` tells how far the snout is in.
  forage(p, c) {
    const d = Math.min(ease(c.t, 0, .7), 1 - ease(c.t, c.T - .7, c.T)), H = c.H, lap = lapping(c.t, c.T), dig = d * (1 - ease(lap, 0, .5)), sway = sin(c.t * 1.9 * TAU); stand(p, c);
    p['body.x'] = .14 * d + .05 * lap; p['body.py'] -= H * (.07 * d + .05 * lap); p['body.pz'] = H * .05 * d + H * .10 * lap + .018 * sin(c.t * 24) * dig; p['chest.y'] = .10 * sway * dig; p['chest.z'] = .05 * sway * dig;
    p['neck.x'] = (c.digDown - .10) * d + .16 * lap; p['head.x'] = (c.digDown * .5) * d + .10 * lap + .035 * sin(c.t * 15) * lap; p['head.y'] = .10 * sin(c.t * 2.6) * lap - .08 * sway * dig;
    for (const [leg, o] of [['fL', 0], ['fR', .5]]) { const u = wrap(c.t * 1.9 + o), back = u < .5 ? ease(u, 0, .5) : 1 - ease(u, .5, 1); p[`${leg}.z`] = H * (lerp(.46, -.16, back) * dig + .20 * lap); p[`${leg}.y`] = H * (u < .5 ? .05 * sin(u * TAU) : .34 * sin((u - .5) * TAU)) * dig; p[`${leg}.p`] = (u < .5 ? .6 : -.4) * dig; }
    p['tail1.x'] = -.06 * d; p['tail1.y'] = .06 * sway * dig; p.blink = Math.max(p.blink ?? 0, .35 * lap); p.lock = d;
  },
  // A boar ploughs: nose in the soil, short shoves forward and up.
  root(p, c) {
    const d = Math.min(ease(c.t, 0, .6), 1 - ease(c.t, c.T - .5, c.T)), u = wrap(c.t * .85), shove = pulse(u, .05, .35, .45, .75); stand(p, c);
    p['neck.x'] = (.40 - .10 * shove) * d; p['head.x'] = (.10 - .32 * shove) * d; p.lock = d; p['body.pz'] = c.H * .16 * shove * d; p['body.x'] = (.10 - .05 * shove) * d; p['body.py'] -= c.H * .10 * d; p['neck.y'] = .10 * sin(c.t * .9) * d; p['tail1.y'] = .5 * sin(c.t * 9) * d; p['earL.z'] = .12 * sin(c.t * 7); p['earR.z'] = -p['earL.z'];
  },
  // Rolling in the mud: down, over on to the back with the legs in the air, and up again.
  wallow(p, c) {
    const down = Math.min(ease(c.t, 0, .9), 1 - ease(c.t, c.T - 1.0, c.T)), over = pulse(c.t, .9, 1.7, c.T - 1.9, c.T - 1.1), wriggle = sin(c.t * 6.5) * over; quad.lie(p, { ...c, t: down * .9 });
    p['body.py'] = -c.drop * .92 * down; p['body.z'] = (c.rollOver + .35 * wriggle) * over; p['chest.z'] = -.16 * wriggle; p['body.y'] = .14 * wriggle;
    for (const [i, leg] of c.legs.entries()) { p[`${leg}.k`] = 1 - over * Math.min(1, c.rollOver); p[`${leg}.ux`] = (leg[0] === 'f' ? -.5 : .4) + .5 * sin(c.t * 7 + i * 1.7); p[`${leg}.lx`] = (leg[0] === 'f' ? .9 : -.8) + .3 * sin(c.t * 7 + i); }
    p['neck.x'] = (c.rollOver > 1.5 ? .26 : -.10) * over; p['head.y'] = .3 * wriggle; p.blink = .8 * over; if (c.rollOver > 1.5) p['body.py'] += c.H * .10 * over;
  },
  // Up on the hind legs: the feet stay where they are and the body swings upright over them.
  rear(p, c) {
    const d = Math.min(ease(c.t, 0, 1.0), 1 - ease(c.t, c.T - .9, c.T)), H = c.H, up = c.rearUp ?? 1.22; stand(p, c);
    p['body.x'] = -up * d; p['body.pz'] = c.back * d; p['body.py'] = H * (c.lift ?? .06) * d + sin(c.time * 2) * .01; p.tailLie = d; p['chest.x'] = .10 * d; p['neck.x'] = (up * (c.chinUp ?? .52)) * d; p['head.x'] = (up * (c.chinUp ? c.chinUp * .62 : .36) + .06 * sin(c.t * 7) * pulse(wrap(c.t / 2.2), .1, .25, .75, .9)) * d; p['head.y'] = .32 * sin(c.t * 1.2) * d;
    for (const [leg, s] of [['fL', 1], ['fR', -1]]) { p[`${leg}.k`] = 1 - ease(d, .05, .5); p[`${leg}.ux`] = (c.armsUp ?? -.30) + .07 * sin(c.t * 1.7 + s); p[`${leg}.uz`] = .06 * s; p[`${leg}.lx`] = -.72; p[`${leg}.fx`] = .75; }
  },
  // Reaching up a trunk for honey or fruit, pulling with both arms.
  reachUp(p, c) { quad.rear(p, c); const d = Math.min(ease(c.t, .4, 1.2), 1 - ease(c.t, c.T - 1.2, c.T - .4)); for (const [leg, s, o] of [['fL', 1, 0], ['fR', -1, 1.9]]) { const u = sin(c.t * 3.0 + o); p[`${leg}.ux`] = lerp(p[`${leg}.ux`], -.80 + .14 * u, d); p[`${leg}.lx`] = lerp(p[`${leg}.lx`], .10 - .10 * u, d); p[`${leg}.s`] = lerp(1, 1.18, d); p[`${leg}.fx`] = lerp(p[`${leg}.fx`], .55, d); p[`${leg}.uz`] = .10 * s; } p['head.x'] -= .34 * d; p['jaw.x'] = .2 * d; p['head.y'] *= .3; p.lock = d;
    // Two short steps bring it right up to the trunk, and two more take it back.
    const near = c.stepIn, on = (a, b) => Math.min(ease(c.t, a, b), 1 - ease(c.t, c.T - b, c.T - a)); p['body.pz'] += near * on(.5, 1.5); for (const [leg, a, b] of [['hL', .5, .95], ['hR', 1.0, 1.45]]) { const u = on(a, b); p[`${leg}.z`] = near * u; p[`${leg}.y`] = c.H * .16 * sin(u * Math.PI); } },
  // A leap on to prey: gather, spring, land on the front paws and hold.
  pounce(p, c) {
    const t = c.t, crouch = pulse(t, 0, .35, .42, .55), air = pulse(t, .45, .58, .82, .95), hold = pulse(t, .92, 1.05, c.T - .5, c.T), H = c.H; stand(p, c);
    p['body.py'] = -H * .34 * crouch - H * .20 * hold; p['body.x'] = -.10 * crouch - .32 * pulse(t, .45, .58, .62, .75) + .38 * pulse(t, .68, .80, .92, 1.05) + .15 * hold; p['tail1.x'] = -.3 * air; p['body.pz'] = -H * .10 * crouch + .015 * sin(t * 38) * crouch;
    for (const leg of ['fL', 'fR']) { p[`${leg}.k`] = 1 - air; p[`${leg}.ux`] = -1.0; p[`${leg}.lx`] = .10; p[`${leg}.z`] = H * .22 * hold; }
    for (const leg of ['hL', 'hR']) { p[`${leg}.k`] = 1 - air; p[`${leg}.ux`] = .95; p[`${leg}.lx`] = -.25; }
    p['neck.x'] = .30 * hold + .20 * crouch; p['head.x'] = .12 * hold - .25 * crouch; p.lock = 1;
  },
  // 穿山甲 shuts itself into a ball: head under, tail wrapped over the face.
  curl(p, c) {
    const a = Math.min(ease(c.t, 0, .55), 1 - ease(c.t, c.T - 1.15, c.T - .15)), shut = pulse(c.t, .38, .80, c.T - 1.55, c.T - 1.05), round = ease(shut, 0, .62), small = ease(shut, .5, 1); stand(p, c);
    p['body.py'] = -c.drop * .36 * a; p['chest.x'] = .30 * a; p['neck.x'] = .42 * a; p['head.x'] = .34 * a;
    ['tail1', 'tail2', 'tail3', 'tail4', 'tail5'].forEach((name, i) => { p[`${name}.x`] = -[.42, .46, .46, .42, .36][i] * a; p[`${name}.y`] = .10 * a; p[`${name}.x`] -= 1.1 * small; });
    for (const leg of c.legs) { p[`${leg}.z`] = (leg[0] === 'f' ? -.10 : .16) * c.H * a; p[`${leg}.t`] = 1 - .35 * a; }
    // The ball closes round the body before the body grows small inside it, and the other way about when it opens.
    p['ball.s'] = Math.max(.001, round * (1 + .04 * sin(c.t * 1.7) * shut)); p['body.s'] = lerp(1, .28, small); p['ball.z'] = .07 * sin(c.t * 1.3); p['ball.x'] = .05 * sin(c.t * .9);
    p.blink = a;
  },
  // Sitting back to eat from the hands.
  nibble(p, c) {
    const d = ease(c.t, 0, .5), chew = sin(c.t * 9), bring = pulse(wrap(c.t / 2.4), .05, .25, .55, .75); quad.sit(p, c); p['body.x'] = -.86 * d; p['neck.x'] = (.42 + .10 * bring) * d; p['head.x'] = (.34 + .10 * bring + .03 * chew) * d;
    for (const [leg, s] of [['fL', 1], ['fR', -1]]) { p[`${leg}.m`] = d; p[`${leg}.mx`] = .09 * s; p[`${leg}.my`] = -.10 - .16 * (1 - bring) + .02 * chew; p[`${leg}.mz`] = .10 + .06 * (1 - bring); }
    p.lock = .7 * d;
  },
  // Picking through a neighbour's fur.
  pick(p, c) {
    quad.nibble(p, c); const d = ease(c.t, 0, .5);
    for (const [leg, s, o] of [['fL', 1, 0], ['fR', -1, 1.6]]) { const q = sin(c.t * 4.6 + o); p[`${leg}.mx`] = (.13 + .05 * q) * s; p[`${leg}.my`] = -.26 + .05 * q; p[`${leg}.mz`] = .24 + .06 * q; }
    p['head.x'] = .52 * d + .04 * sin(c.t * 3); p['head.y'] = .10 * sin(c.t * 1.3); p['neck.x'] = .50 * d;
  },
  // Clinging to a trunk; the mover turns the whole animal to face up it.
  climb(p, c) {
    stand(p, c); const H = c.H, a = c.cycle * TAU;
    for (const leg of c.legs) { const right = leg[1] === 'R', front = leg[0] === 'f', u = wrap(c.cycle + (right === front ? 0 : .5)), reach = u < .55 ? lerp(.22, -.22, u / .55) : lerp(-.22, .22, ease(u, .55, 1)); p[`${leg}.z`] = H * (reach * c.moving + (front ? .34 : -.10)); p[`${leg}.y`] = H * (u < .55 ? 0 : .16 * sin((u - .55) / .45 * Math.PI)) * c.moving - H * .20; p[`${leg}.x`] = Math.sign(c.foot[leg].x) * -H * .10; }
    p['body.py'] = -H * .26; p['neck.x'] = .55; p['head.x'] = -.62; p['body.y'] = .08 * sin(a) * c.moving; p['tail1.x'] = .20; p['tail2.x'] = .06; p['tail3.x'] = -.10; p.lock = .6;
  },
  // 鼯鼠 spreads every limb and the skin between them becomes a sail.
  glide(p, c) {
    const d = ease(c.t, 0, .28), sway = sin(c.t * 2.1); stand(p, c);
    for (const leg of c.legs) { const s = Math.sign(c.foot[leg].x), front = leg[0] === 'f'; p[`${leg}.k`] = 1 - d; p[`${leg}.uz`] = 1.42 * s; p[`${leg}.ux`] = front ? -.55 : .45; p[`${leg}.lz`] = -.05 * s; p[`${leg}.lx`] = front ? -.1 : .1; p[`${leg}.s`] = 1 + 1.35 * d; }
    p['neck.x'] = -.12 * d; p['head.x'] = -.05; p['body.z'] = .10 * sway - c.turn * .35; for (const [i, name] of ['tail1', 'tail2', 'tail3', 'tail4'].entries()) { p[`${name}.y`] = .10 * sin(c.t * 2.1 - i * .7) - c.turn * .15; p[`${name}.x`] = .04; }
    p['gown.s'] = Math.max(.001, ease(c.t, .04, .30));
  },
};

// ---------------------------------------------------------------- birds
// A folded wing lies along the body; to open, it gives way to the spread one, which grows out of the shoulder.
const fold = (p, amount = 1) => { const out = 1 - amount; for (const [s, side] of [['L', 1], ['R', -1]]) { p[`fold${s}.s`] = Math.max(.001, 1 - ease(out, .04, .30)); p[`wing${s}.s`] = Math.max(.001, ease(out, .02, .55)); p[`tip${s}.s`] = lerp(.55, 1, out); p[`wing${s}.y`] = .95 * amount * side; p[`wing${s}.z`] = -.10 * side * amount; p[`wing${s}.x`] = .35 * amount; p[`tip${s}.y`] = .55 * amount * side; } };
const spread = (p, { up = 0, out = up, sweep = 0, twist = 0 }) => { for (const [s, side] of [['L', 1], ['R', -1]]) { p[`fold${s}.s`] = .001; p[`wing${s}.x`] = twist; p[`wing${s}.y`] = sweep * side; p[`wing${s}.z`] = up * side; p[`tip${s}.z`] = out * side; p[`tip${s}.y`] = sweep * side * .6; p[`tip${s}.s`] = 1; p[`wing${s}.s`] = 1; } };
const standing = (p, c) => { for (const leg of c.legs) { p[`${leg}.k`] = 1; p[`${leg}.x`] = 0; p[`${leg}.y`] = 0; p[`${leg}.z`] = 0; p[`${leg}.p`] = 0; } fold(p); p['body.py'] = .004 * sin(c.time * 2.4 + c.seed); };
const tucked = (p, amount = 1) => { for (const leg of ['hL', 'hR']) { p[`${leg}.k`] = 1 - amount; p[`${leg}.ux`] = 1.25; p[`${leg}.lx`] = .55; p[`${leg}.fx`] = .7; } };

const avian = {
  stand(p, c) { standing(p, c); },
  alert(p, c) { standing(p, c); p['neck.x'] = -.16; p['body.x'] = -.08; p['tail1.x'] = -.10 * pulse(wrap(c.time / 1.4), 0, .08, .12, .3); },
  // A bird's head stays still over the ground while the body catches up.
  walk(p, c) {
    standing(p, c); const travel = c.stride * .60, a = c.cycle * TAU * 2;
    for (const [leg, o] of [['hL', 0], ['hR', .5]]) { const u = wrap(c.cycle + o), s = u < .6 ? u / .6 : (u - .6) / .4; p[`${leg}.z`] = c.moving * travel * (u < .6 ? .5 - s : -.5 + ease(s, 0, 1)); p[`${leg}.y`] = c.moving * (u < .6 ? 0 : c.H * .26 * sin(s * Math.PI)); p[`${leg}.p`] = c.moving * (u < .6 ? 0 : .8 * sin(s * Math.PI)); }
    const hold = wrap(c.cycle * 2), shift = hold < .7 ? lerp(.5, -.5, hold / .7) : lerp(-.5, .5, ease(hold, .7, 1));
    p['neck.x'] = c.moving * -.22 * shift * c.nod; p['head.x'] = c.moving * .22 * shift * c.nod; p['body.py'] += c.moving * c.H * .03 * cos(a); p['body.px'] = c.moving * c.W * .10 * sin(c.cycle * TAU); p['body.z'] = c.moving * .05 * sin(c.cycle * TAU); p['tail1.y'] = c.moving * .06 * sin(c.cycle * TAU);
  },
  hop(p, c) { standing(p, c); const u = wrap(c.cycle * 2), air = sin(Math.PI * clamp((u - .25) / .6, 0, 1)); p['body.py'] = c.moving * c.H * (.42 * air - .16 * pulse(u, .85, .95, 1, 1.2)); for (const leg of c.legs) { p[`${leg}.y`] = c.moving * c.H * .34 * air; p[`${leg}.z`] = c.moving * c.H * .16 * (air - .5); } p['body.x'] = c.moving * .10 * (1 - air); p['tail1.x'] = c.moving * .12 * air; },
  peck(p, c) { standing(p, c); const d = Math.min(ease(c.t, 0, .3), 1 - ease(c.t, c.T - .3, c.T)), jab = pulse(wrap(c.t / 1.15), .25, .36, .42, .56); const deep = c.deep ?? 1; p['body.x'] = (.50 + .30 * jab) * d * Math.min(1.1, deep); p['neck.x'] = (.42 + .30 * jab) * d * deep; p['neck2.x'] = .25 * d; p['head.x'] = (-.10 + .10 * jab) * d; p['tail1.x'] = -.20 * d; p.lock = d; p['jaw.x'] = .2 * pulse(wrap(c.t / 1.15), .3, .36, .38, .46); p['body.py'] -= c.H * (.10 + .14 * jab) * d; },
  // Turning the head back to run the beak through the feathers.
  preen(p, c) { standing(p, c); const d = Math.min(ease(c.t, 0, .5), 1 - ease(c.t, c.T - .5, c.T)), s = sin(c.t * 7) * pulse(wrap(c.t / 2.2), .1, .2, .7, .85); p['neck.y'] = (c.long ? 1.05 : .75) * d; p['neck.x'] = (.10 + .04 * s) * d; p['neck2.x'] = .35 * d; p['head.y'] = (c.long ? .95 : 1.05) * d; p['head.x'] = (.42 + .10 * s) * d; p['head.z'] = -.10 * d; p['body.z'] = -.05 * d; p.lock = d; },
  sleep(p, c) {
    standing(p, c); const d = ease(c.t, 0, 1.4); p['body.py'] -= c.H * .05 * d; p.blink = ease(c.t, 1.0, 1.8); p.lock = d;
    if (c.long) { p['neck.x'] = -.10 * d; p['neck.y'] = .55 * d; p['neck2.y'] = .95 * d; p['neck2.x'] = .55 * d; p['head.y'] = 1.30 * d; p['head.x'] = .30 * d; } else { p['neck.y'] = .80 * d; p['neck.x'] = .05 * d; p['head.y'] = 1.15 * d; p['head.x'] = .30 * d; }
  },
  oneLeg(p, c) { standing(p, c); const d = ease(c.t, 0, .7); p['hR.k'] = 1 - d; p['hR.ux'] = -.95; p['hR.lx'] = 2.45; p['hR.fx'] = -.3; p['hR.uz'] = .10; p['body.px'] = c.W * .22 * d; p['body.z'] = -.05 * d; p['neck.x'] = -.05; },
  // Two of a kind arguing: low in front, beak wide open, shoulders lifted, tail flicking, with short jabs forward.
  squabble(p, c) { standing(p, c); const d = Math.min(ease(c.t, 0, .35), 1 - ease(c.t, c.T - .4, c.T)), v = wrap(c.t / 1.3), jab = pulse(v, .12, .22, .36, .52), shout = pulse(wrap(c.t / .65), .1, .2, .55, .8); p['body.x'] = (.20 + .16 * jab) * d; p['neck.x'] = (-.05 + .32 * jab) * d; p['head.x'] = (-.24 - .10 * shout) * d; p['jaw.x'] = .55 * shout * d; p['tail1.x'] = (.10 - .26 * jab) * d; p['foldL.z'] = (.34 + .12 * jab) * d; p['foldR.z'] = -(.34 + .12 * jab) * d; p['body.pz'] = .05 * jab * d; p.lock = .4 * d; },
  call(p, c) { standing(p, c); const s = pulse(wrap(c.t / .9), .1, .2, .6, .8); p['body.x'] = -.14; p['neck.x'] = -.14 - .10 * s; p['head.x'] = -.10; p['jaw.x'] = .42 * s; p['tail1.x'] = -.12 * s; p['foldL.z'] = .05 * s; p['foldR.z'] = -.05 * s; },
  // Wings up and out, then folded again.
  stretch(p, c) { standing(p, c); const d = Math.min(ease(c.t, 0, .7), 1 - ease(c.t, c.T - .7, c.T)); fold(p, 1 - d); for (const [s, side] of [['L', 1], ['R', -1]]) { p[`wing${s}.z`] = (.62 * d - .10 * (1 - d)) * side; p[`tip${s}.z`] = .20 * side * d; } p['neck.x'] = -.10 * d; p['body.x'] = -.20 * d; },
  bathe(p, c) { standing(p, c); const d = Math.min(ease(c.t, 0, .6), 1 - ease(c.t, c.T - .6, c.T)), f = sin(c.t * 15) * pulse(wrap(c.t / 1.9), .15, .25, .7, .85); p['body.py'] -= c.H * .42 * d; fold(p, 1 - .92 * d); for (const [s, side] of [['L', 1], ['R', -1]]) { p[`wing${s}.z`] = (.34 + .30 * f) * d * side; p[`tip${s}.z`] = (-.30 + .20 * f) * d * side; p[`wing${s}.y`] = .32 * d * side; } p['neck.x'] = (.60 + .30 * sin(c.t * 3)) * d; p['head.x'] = .30 * d; p['body.z'] = .07 * f * d; p['tail1.y'] = .25 * f * d; },
  // 琵鷺 sweeps the open spoon from side to side while it wades.
  sweep(p, c) { avian.walk(p, c); const d = ease(c.t, 0, .8), s = sin(c.t * 2.5); p['body.x'] = .28 * d; p['neck.x'] = .95 * d; p['neck2.x'] = .55 * d; p['neck.y'] = .30 * s * d; p['neck2.y'] = .18 * s * d; p['head.x'] = -.72 * d; p['head.y'] = .10 * s * d; p['jaw.x'] = 0; p.lock = d; },
  swallow(p, c) { standing(p, c); const u = c.t / c.T, up = pulse(u, .1, .25, .75, .95); p['neck.x'] = -.30 * up; p['head.x'] = -.75 * up + .10 * sin(c.t * 12) * up; p['jaw.x'] = .30 * pulse(u, .15, .25, .4, .55); },
  // Flying: `flap` 0…1 is how hard the wings beat; at 0 they are held out to glide.
  fly(p, c) {
    const a = c.beat * TAU, down = cos(a), force = c.flap; tucked(p, c.legsAway); const lift = c.dihedral;
    spread(p, { up: lift + force * c.amp * down, out: force * c.amp * .85 * cos(a - 1.05) - .10 * (1 - force), sweep: -.10 * force * sin(a) + .10, twist: force * .22 * sin(a) });
    p['body.py'] = -force * c.H * .10 * down; p['body.x'] = c.stoop + c.level; p['neck.x'] = c.neckFly - c.stoop * .5 - c.level * .5; p['neck2.x'] = c.neck2Fly; p['head.x'] = c.headFly - c.stoop * .5 - c.level * .5; p['tail1.x'] = -.05 + force * .06 * down; p['tail1.s'] = 1;
    if (c.flare > 0) { const w = c.flare; p['body.x'] = lerp(p['body.x'], -.50, w); p['neck.x'] = lerp(p['neck.x'], c.long ? .35 : .30, w); p['neck2.x'] = lerp(p['neck2.x'] ?? 0, .10, w); p['head.x'] = lerp(p['head.x'], .10, w); p['tail1.x'] = lerp(p['tail1.x'], .55, w); const drop = ease(w, .45, 1); for (const leg of ['hL', 'hR']) { p[`${leg}.ux`] = lerp(1.25, -.10, drop); p[`${leg}.lx`] = lerp(.55, .12, drop); p[`${leg}.fx`] = lerp(.7, -.20, drop); } }
  },
};

// ---------------------------------------------------------------- swimmers, frogs, bats, crabs
const wave = (p, c, axis, { amp, lag, rate }) => { const a = c.beat * TAU * rate, n = c.spine.length; c.spine.forEach((name, i) => { p[`${name}.${axis}`] = amp * (.35 + .65 * (i + 1) / n) * sin(a - i * lag) - (axis === 'y' ? clamp(c.turn * c.bend, -.24, .24) : 0); }); };
const fish = {
  swim(p, c) { wave(p, c, 'y', { amp: .12 + .22 * c.effort, lag: .95, rate: 1 }); p['head.y'] = clamp(c.turn * c.bend, -.24, .24) * 1.2 - .05 * sin(c.beat * TAU + .6) * (.4 + c.effort); p['body.y'] = .03 * sin(c.beat * TAU + 1.4); p['body.z'] = -c.turn * .10; for (const [s, side] of [['L', 1], ['R', -1]]) { p[`fin${s}.z`] = side * (.10 + .20 * sin(c.time * 5 + side)); p[`fin${s}.y`] = side * .25 * (1 - c.effort); } },
  dart(p, c) { fish.swim(p, { ...c, effort: 1 }); p['jaw.x'] = .3; p['body.x'] = -.12; },
  leap(p, c) { fish.swim(p, { ...c, effort: .9 }); },
};
const cetacean = {
  swim(p, c) { wave(p, c, 'x', { amp: .07 + .10 * c.effort, lag: .75, rate: 1 }); c.spine.forEach((name, i) => { p[`${name}.y`] = -c.turn * c.bend * (i + 1) / c.spine.length; p[`${name}.x`] += c.arch * .22; }); p['head.y'] = c.turn * c.bend; p['body.z'] = -c.turn * .35; p['head.x'] = -.04 * sin(c.beat * TAU + .8) + c.arch * .10; for (const [s, side] of [['L', 1], ['R', -1]]) { p[`fin${s}.z`] = side * (-.10 + .12 * sin(c.time * 1.3 + side)); p[`fin${s}.y`] = side * .15 * sin(c.time * .9); } },
  // Head straight up out of the water, looking round.
  spy(p, c) { cetacean.swim(p, { ...c, effort: .25 }); p['head.y'] = .25 * sin(c.t * 1.1); },
};
const reptile = {
  swim(p, c) {
    // Both front flippers beat together like wings; the hind ones trail and steer.
    const a = c.beat * TAU, d = cos(a);
    for (const [s, side] of [['L', 1], ['R', -1]]) { p[`f${s}U.z`] = side * (.02 + .40 * d); p[`f${s}U.y`] = side * (.16 - .26 * sin(a)); p[`f${s}U.x`] = .14 * sin(a); p[`f${s}L.z`] = side * .20 * cos(a - .9); p[`h${s}U.y`] = side * (.30 + .10 * sin(a + 1)) + c.turn * .5; p[`h${s}U.z`] = side * -.10; }
    p['body.py'] = -.045 * d; p['body.z'] = -c.turn * .4; p['neck.y'] = c.turn * .4; p['neck.x'] = -.05 + .04 * d;
  },
  // Ashore she drags herself on all four flippers at once, a heave at a time.
  crawl(p, c) {
    const u = wrap(c.beat), pull = pulse(u, .10, .25, .55, .75), reach = 1 - ease(u, .15, .60) + ease(u, .72, 1);
    for (const [s, side] of [['L', 1], ['R', -1]]) { p[`f${s}U.y`] = side * lerp(.62, -.42, reach); p[`f${s}U.z`] = side * (-.20 + .34 * pulse(u, .66, .78, .92, 1.02)); p[`f${s}L.z`] = side * -.12; p[`h${s}U.y`] = side * (.35 * pull); p[`h${s}U.z`] = side * -.14; }
    p['body.py'] = -.10 + .06 * pull; p['body.x'] = -.10 * pull; p['neck.x'] = -.12 * pull; p['head.x'] = .10 * pull;
  },
  rest(p, c) { for (const [s, side] of [['L', 1], ['R', -1]]) { p[`f${s}U.y`] = side * .30; p[`f${s}U.z`] = side * -.20; p[`h${s}U.z`] = side * -.12; } p['body.py'] = -.10; p['neck.x'] = -.05 + .03 * sin(c.time * 1.2); },
  // Hind flippers take turns scooping out the nest.
  nest(p, c) { reptile.rest(p, c); for (const [s, side, o] of [['L', 1, 0], ['R', -1, .5]]) { const u = wrap(c.t * .42 + o), scoop = pulse(u, .05, .3, .45, .6); p[`h${s}U.y`] = side * (.2 - .9 * scoop); p[`h${s}U.z`] = side * (-.25 + .55 * pulse(u, .4, .5, .6, .7)); } p['body.z'] = .05 * sin(c.t * .42 * TAU); p['body.x'] = -.06; },
};
// A frog's hind leg opens out sideways and straightens behind the body.
const kicked = (p, leg, s, out) => { p[`${leg}.uy`] = 2.15 * out * s; p[`${leg}.ux`] = .12 * out; p[`${leg}.ly`] = -2.55 * out * s; p[`${leg}.lx`] = .52 * out; p[`${leg}.fy`] = 3.30 * out * s; p[`${leg}.fx`] = .46 * out; };
const anuran = {
  stand(p, c) { for (const leg of c.legs) { p[`${leg}.k`] = 1; p[`${leg}.x`] = p[`${leg}.y`] = p[`${leg}.z`] = p[`${leg}.p`] = 0; } const g = Math.max(0, sin(c.time * 6.5)) * .5; p['sac.s'] = .72 + .10 * g; p['body.py'] = .004 * sin(c.time * 3); },
  // The throat fills and the whole body shakes with each note.
  call(p, c) { anuran.stand(p, c); const u = wrap(c.t / 1.5), puff = u < .62 ? .55 + .45 * Math.abs(sin(u / .62 * Math.PI * 4)) : lerp(.55, 0, ease(u, .62, .9)), d = ease(c.t, 0, .4); p['sac.s'] = 1 + 1.25 * puff * d; p['body.x'] = -.18 * d; p['head.x'] = -.06 * d; p['body.pz'] = .010 * sin(c.t * 40) * puff; p['body.py'] = .02 * d; },
  hop(p, c) {
    anuran.stand(p, c); const u = c.hop, crouch = pulse(u, 0, .10, .14, .22), push = pulse(u, .14, .24, .52, .72), reach = pulse(u, .48, .68, .86, .97);
    p['body.py'] = -.09 * crouch - .06 * pulse(u, .86, .93, .95, 1.0); p['body.x'] = -.30 * crouch - .42 * pulse(u, .14, .24, .36, .55) + .30 * reach;
    for (const [leg, s] of [['hL', 1], ['hR', -1]]) { p[`${leg}.k`] = 1 - push; kicked(p, leg, s, 1); }
    for (const [leg, s] of [['fL', 1], ['fR', -1]]) { p[`${leg}.k`] = 1 - Math.max(push, reach); p[`${leg}.ux`] = lerp(.85, -.65, ease(u, .40, .66)); p[`${leg}.uz`] = -.15 * s; p[`${leg}.lx`] = lerp(.2, -.25, ease(u, .40, .66)); }
    p.blink = .8 * pulse(u, .12, .18, .75, .9);
  },
  // Both hind legs kick together, then the frog slides with them trailing.
  swim(p, c) { anuran.stand(p, c); const u = wrap(c.beat), kick = ease(u, .02, .24), draw = ease(u, .58, .96), out = kick * (1 - draw); for (const [leg, s] of [['hL', 1], ['hR', -1]]) { p[`${leg}.k`] = 0; kicked(p, leg, s, out); } for (const [leg, s] of [['fL', 1], ['fR', -1]]) { p[`${leg}.k`] = 0; p[`${leg}.ux`] = lerp(-.2, 1.1, out); p[`${leg}.uz`] = -.1 * s; p[`${leg}.lx`] = .2; } p['body.x'] = -.06; },
  tongue(p, c) { anuran.stand(p, c); const u = c.t / c.T, lunge = pulse(u, .30, .38, .44, .60); p['body.pz'] = .12 * lunge; p['body.x'] = .10 * lunge; p['head.x'] = -.30 * lunge; p['jaw.x'] = .6 * lunge; p.blink = pulse(u, .45, .52, .70, .85); },
};
const chiropter = {
  // Hanging by the feet with the wings wrapped round like a cloak.
  hang(p, c) { const s = sin(c.time * 1.1 + c.seed); p['body.x'] = Math.PI / 2 + .06 * s; p['body.py'] = -.62; p['head.x'] = -.75 + .10 * sin(c.time * .7); p['head.y'] = .45 * sin(c.time * .53 + c.seed); for (const [w, side] of [['L', 1], ['R', -1]]) { p[`cloak${w}.s`] = 1; p[`wing${w}.s`] = .001; p[`tip${w}.s`] = 1; p[`foot${w}.x`] = -.25; } },
  feed(p, c) { chiropter.hang(p, c); const u = sin(c.t * 5); p['head.x'] = -1.10 + .10 * u; p['head.y'] = .1 * sin(c.t); p['body.z'] = .10 * sin(c.t * 1.4); },
  stretch(p, c) { chiropter.hang(p, c); const d = pulse(c.t / c.T, .05, .3, .7, .95); for (const [w, side] of [['L', 1], ['R', -1]]) { p[`cloak${w}.s`] = Math.max(.001, 1 - ease(d, .05, .4)); p[`wing${w}.s`] = Math.max(.001, ease(d, .02, .55)); p[`wing${w}.z`] = lerp(-.6, .10, d) * side; p[`wing${w}.y`] = lerp(.5, .08, d) * side; p[`tip${w}.z`] = lerp(-1.1, .08, d) * side; } },
  fly(p, c) { const a = c.beat * TAU, d = cos(a); for (const [w, side] of [['L', 1], ['R', -1]]) { p[`wing${w}.z`] = side * (.14 + .78 * d * c.flap); p[`tip${w}.z`] = side * (.62 * cos(a - 1.1) * c.flap - .06); p[`wing${w}.y`] = side * (-.12 * sin(a)); p[`tip${w}.y`] = side * .22 * Math.max(0, -sin(a)); p[`wing${w}.s`] = 1; p[`tip${w}.s`] = 1; p[`foot${w}.x`] = .1; } p['body.py'] = -.07 * d * c.flap; p['body.x'] = c.stoop; p['head.x'] = -c.stoop * .7 - .1; p['body.z'] = -c.turn * .5; },
};
const decapod = {
  scuttle(p, c) { for (const [s, side] of [['L', 1], ['R', -1]]) for (let i = 0; i < 4; i++) { const u = c.cycle * TAU + i * Math.PI + (side > 0 ? 0 : Math.PI * .5), lift = Math.max(0, sin(u)) * c.moving; p[`leg${s}${i}U.z`] = side * (.34 * lift + .16 * cos(u) * c.moving); p[`leg${s}${i}L.z`] = side * (-.30 * lift - .22 * cos(u) * c.moving); } p['body.py'] = .015 * Math.abs(sin(c.cycle * TAU)) * c.moving; p['body.z'] = .04 * sin(c.cycle * TAU) * c.moving; decapod.eyes(p, c); },
  eyes(p, c) { p['eyeL.x'] = .10 * sin(c.time * 1.3); p['eyeR.x'] = .10 * sin(c.time * 1.1 + 1); p['eyeL.z'] = .08 * sin(c.time * .7); p['eyeR.z'] = -.08 * sin(c.time * .8); },
  rest(p, c) { decapod.scuttle(p, { ...c, moving: 0 }); p['body.py'] = -.05; const u = wrap(c.time * .9); p['mitt.x'] = -.9 * pulse(u, .2, .4, .6, .8); },
  // The great claw sweeps out, up, and back in: one beat of the courtship wave.
  wave(p, c) { decapod.scuttle(p, { ...c, moving: 0 }); const u = wrap(c.t / 1.55), out = pulse(u, .04, .30, .46, .70), up = pulse(u, .20, .44, .52, .80); p['claw.z'] = .42 * up; p['claw.y'] = .60 * out; p['pincer.z'] = -1.70 * up; p['pincer.y'] = .25 * out; p['body.py'] = .075 * up; p['body.x'] = -.18 * up; p['mitt.z'] = -.5 * up; },
};
const goby = {
  // One push of both fins, then a slide: the front half lifts, the tail drags.
  crutch(p, c) { const u = wrap(c.beat), push = pulse(u, .08, .30, .42, .66), swing = pulse(u, .60, .74, .90, 1.0); for (const [s, side] of [['L', 1], ['R', -1]]) { p[`fin${s}.y`] = side * lerp(-.55, .70, ease(u, .08, .46) * (1 - ease(u, .66, .98))); p[`fin${s}.z`] = side * (-.35 * push + .30 * swing); } p['body.x'] = -.16 * push; p['body.py'] = .045 * push; c.spine.forEach((name, i) => { p[`${name}.x`] = .10 * push / (i + 1); p[`${name}.y`] = -c.turn * .5; }); p['sail.x'] = -1.06; p['sail.py'] = -.17; p['head.y'] = c.turn * .4; },
  rest(p, c) { p['sail.x'] = -1.06; p['sail.py'] = -.17; p['body.py'] = -.02; p['head.y'] = .3 * sin(c.time * .6 + c.seed) * pulse(wrap(c.time / 5), .2, .3, .7, .8); p[`${c.spine.at(-1)}.y`] = .25 * pulse(wrap(c.time / 3.7), .8, .86, .9, .98); for (const [s, side] of [['L', 1], ['R', -1]]) p[`fin${s}.z`] = -.1 * side; },
  display(p, c) { goby.rest(p, c); const d = Math.min(ease(c.t, 0, .3), 1 - ease(c.t, c.T - .4, c.T)), s = sin(c.t * 13) * pulse(wrap(c.t / 1.5), .3, .4, .7, .8); p['sail.x'] = lerp(-1.06, -.05, d); p['sail.py'] = -.17 * (1 - d); p['body.x'] = -.30 * d; p['body.py'] = .10 * d; c.spine.forEach((name, i) => { p[`${name}.x`] = (.30 * d) / c.spine.length * (i ? 1.15 : .7); }); p['body.z'] = .05 * s; p['jaw.x'] = .3; p['finL.z'] = -.45 * d; p['finR.z'] = .45 * d; },
};
const PLANS = { quadruped: quad, bird: avian, swimmer: fish, turtle: reptile, frog: anuran, bat: chiropter, crab: decapod };
export const actionsOf = (body, kind) => kind === 'cetacean' ? cetacean : kind === 'goby' ? goby : PLANS[body.plan];

// ---------------------------------------------------------------- the puppet
const matrix = new THREE.Matrix4(), chestMatrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), hip = new THREE.Vector3(), goal = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), euler = new THREE.Euler(0, 0, 0, 'YXZ'), spot = new THREE.Vector3();
const slope = v => Math.atan2(v.z, -v.y);

export class Puppet {
  constructor({ body, rig, rest, traits = {}, seed = 1 }) {
    Object.assign(this, { body, rig, rest, traits });
    this.random = chance(seed * 7919 + 13); this.actions = actionsOf(body, traits.kind);
    this.now = {}; this.last = null; this.act = null; this.blend = 1; this.blendTime = .3;
    const legs = body.legs, foot = {}, at = name => body.bones[body.index.get(name)].at;
    const H = legs.length ? at(`${legs[0]}U`).y : .4, W = legs.length ? Math.abs(at(`${legs[0]}U`).x) : .2;
    this.limbs = legs.map(leg => {
      const h = at(`${leg}U`), k = at(`${leg}L`), f = at(`${leg}F`), upper = k.clone().sub(h), lower = f.clone().sub(k); foot[leg] = f;
      const bend = slope(k.clone().sub(h)) > slope(f.clone().sub(h)) ? 1 : -1;
      return { leg, parent: body.bones[body.bones[body.index.get(`${leg}U`)].parent].name, foot: f, A: Math.hypot(upper.y, upper.z), B: Math.hypot(lower.y, lower.z), upper: slope(upper), lower: slope(lower), bend,
        side: Math.atan2(f.x - h.x, Math.hypot(f.y - h.y, f.z - h.z)), keys: ['k', 'x', 'y', 'z', 'p', 'ux', 'uy', 'uz', 'lx', 'ly', 'lz', 'fx', 'fy', 'm', 'mx', 'my', 'mz', 't'].map(key => `${leg}.${key}`) };
    });
    const solved = new Set(legs.flatMap(leg => [`${leg}U`, `${leg}L`, `${leg}F`]));
    this.free = body.bones.filter(({ name }) => !solved.has(name) && !/^(eye|lid)/.test(name) || /^eye/.test(name) && body.plan === 'crab').map(({ name }) => ({ bone: rig[name], x: `${name}.x`, y: `${name}.y`, z: `${name}.z`, s: `${name}.s`, name }));
    this.loose = body.plan === 'turtle' ? [] : this.limbs;
    if (body.plan === 'turtle') this.free = body.bones.filter(({ name }) => !/^(eye|lid)/.test(name)).map(({ name }) => ({ bone: rig[name], x: `${name}.x`, y: `${name}.y`, z: `${name}.z`, s: `${name}.s`, name }));
    const bottom = body.trunkBottom ?? Math.max(.05, H * .62);
    this.c = { legs, foot, H, W, seed: this.random() * 10, time: this.random() * 50, cycle: this.random(), beat: this.random(), moving: 0, speed: 0, turn: 0, t: 0, T: 4, flag: 0, spine: body.spine ?? [], bend: .5, effort: .3, arch: 0, hop: 0,
      reach: 1.05, reachHead: .35, noseDown: 1.22, digDown: .24, stepIn: 1.12, kneel: 0, sitDrop: .50, level: 0, rollOver: 2.35, earsBack: -.25, tailDown: -.35, drop: bottom - .01, nap: .50, back: -.1, paws: false, stride: H, nod: 1, flap: 1, amp: .85, dihedral: .08, stoop: 0, legsAway: 1, flare: 0, neckFly: 0, neck2Fly: 0, headFly: 0, long: body.index.has('neck2'), ...traits.pose };
    if (body.nose) this.findReach(at);
    this.look = { yaw: 0, pitch: 0, toYaw: 0, toPitch: 0, wait: 1 }; this.blinkAt = 1 + this.random() * 3; this.flick = { L: 0, R: 0, next: 1.5 };
    this.smoothTurn = 0;
  }

  // How the mouth reaches the ground: the neck swings down, the nose points down and a little ahead, and if
  // that is not enough the shoulders drop as well.
  findReach(at) {
    const { c, body } = this, chest = at('chest').clone().sub(at('body')), neck = at('neck').clone().sub(at('chest')), head = at('head').clone().sub(at('neck')), nose = new THREE.Vector3(...body.nose).sub(at('head'));
    const turn = (v, a) => v.y * cos(a) - v.z * sin(a), face = c.noseDown;
    for (let kneel = 0; kneel <= 1; kneel += .1) for (let a = 0; a < 1.75; a += .02) {
      const tilt = .05 + kneel * .26, y = at('body').y - c.H * (.05 + kneel * .16) + turn(chest, tilt) + turn(neck, tilt) + turn(head, tilt + a) + turn(nose, face);
      if (y < .06) { c.reach = a; c.reachHead = face - tilt - a; c.kneel = kneel; return; }
    }
    c.reach = 1.7; c.reachHead = face - 1.96; c.kneel = 1;
  }

  // `state`: { act, T, speed (body units per second), turn (radians per second), attention: {yaw, pitch} | null,
  // hold: keep the head where the action puts it, and anything an action reads such as flap or hop }.
  update(dt, state) {
    const { c, now } = this;
    if (state.act !== this.act) { this.last = { ...now }; this.blend = this.act === null ? 1 : 0; this.blendTime = state.blend ?? this.traits.blends?.[state.act] ?? .32; this.act = state.act; c.t = 0; }
    c.t = state.t ?? c.t + dt; c.time += dt; c.T = state.T ?? 4; c.speed = state.speed ?? 0;
    this.smoothTurn += ((state.turn ?? 0) - this.smoothTurn) * (1 - Math.exp(-dt * 7)); c.turn = this.smoothTurn;
    for (const key of ['flap', 'hop', 'flare', 'stoop', 'legsAway', 'effort', 'arch', 'dihedral']) if (state[key] !== undefined) c[key] = state[key];
    const effort = c.speed + Math.abs(c.turn) * c.W * 1.6; c.moving += ((effort > .03 ? 1 : 0) - c.moving) * (1 - Math.exp(-dt * 11));
    c.stride = this.strideFor(state.act, c.speed); c.cycle += effort / c.stride * dt; if (state.phase !== undefined) c.beat = state.phase; else c.beat += (state.beat ?? this.traits.beat ?? 1) * dt;
    const p = {}; (this.actions[state.act] ?? this.actions.stand ?? this.actions.rest ?? this.actions.swim)(p, c);
    if (p.tailLie) this.layTail(p, p.tailLie);
    this.attend(p, dt, state);
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / this.blendTime); const w = smoothstep(this.blend, 0, 1), old = this.last;
      for (const key of new Set([...Object.keys(p), ...Object.keys(old)])) p[key] = lerp(old[key] ?? neutral(key), p[key] ?? neutral(key), w);
    }
    this.now = p; this.apply(p);
  }

  // When the body tips up, the tail runs down to the ground and along it instead of through it.
  layTail(p, amount) {
    const { body, rest } = this, at = name => body.bones[body.index.get(name)].at, names = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5'].filter(name => body.index.has(name)); if (names.length < 3) return;
    const pitch = p['body.x'] ?? 0, root = at('tail1').clone().sub(at('body')), thick = .13; let high = rest.body.y + (p['body.py'] ?? 0) + root.y * cos(pitch) - root.z * sin(pitch), before = pitch;
    names.forEach((name, i) => {
      const from = at(name), to = names[i + 1] ? at(names[i + 1]) : null, way = to ? to.clone().sub(from) : new THREE.Vector3(0, 0, -.2), long = Math.hypot(way.y, way.z), own = Math.atan2(way.y, -way.z);
      const down = Math.asin(clamp((high - thick) / long, -.9, .88)), sum = -down - own; high -= sin(down) * long; p[`${name}.x`] = lerp(p[`${name}.x`] ?? 0, sum - before, amount); before = sum;
    });
  }

  mouth(x, y, z) {
    const { rig, rest, body } = this, at = rest.head, tip = body.nose; headMatrix.copy(chestMatrix); matrix2.compose(rest.neck, quaternion2.setFromEuler(rig.neck.rotation), one); headMatrix.multiply(matrix2); matrix2.compose(at, quaternion2.setFromEuler(rig.head.rotation), rig.head.scale); headMatrix.multiply(matrix2);
    const joint = this.joint ??= body.bones[body.index.get('head')].at; return hand.set(x, tip[1] - joint.y + y, tip[2] - joint.z + z).applyMatrix4(headMatrix);
  }

  strideFor(act, speed) {
    const { H } = this.c, k = this.traits.stride ?? 1;
    if (act === 'bound' || act === 'hop') return Math.max(H * 1.5, speed * (act === 'hop' ? .52 : .42)) * k;
    if (act === 'trot') return Math.max(H * 1.3, speed * .52) * k;
    return clamp(speed * .95, H * .75, H * 1.65) * k;
  }

  // Looking around, blinking and twitching an ear: the small things that keep a still animal alive.
  attend(p, dt, state) {
    const { look, random, c } = this, still = c.moving < .3;
    look.wait -= dt;
    if (state.attention) { look.toYaw = state.attention.yaw; look.toPitch = state.attention.pitch ?? 0; look.wait = .5; }
    else if (look.wait <= 0) { look.wait = 1.2 + random() * 3.4; const home = random() < .35; look.toYaw = home ? 0 : (random() - .5) * (still ? 1.7 : .7); look.toPitch = home ? 0 : (random() - .55) * .35; }
    const k = 1 - Math.exp(-dt * 7.5), amount = state.hold ? 0 : 1 - (p.lock ?? 0);
    look.yaw += (clamp(look.toYaw, -1.15, 1.15) * amount - look.yaw) * k; look.pitch += (clamp(look.toPitch, -.5, .4) * amount - look.pitch) * k;
    const lead = clamp(c.turn * .28, -.4, .4) * c.moving, plan = this.body.plan;
    if (plan === 'quadruped' || plan === 'bird') {
      const neck = plan === 'bird' ? .35 : .42;
      p['neck.y'] = (p['neck.y'] ?? 0) + look.yaw * neck + lead * .5; p['head.y'] = (p['head.y'] ?? 0) + look.yaw * (1 - neck) + lead * .5; p['head.x'] = (p['head.x'] ?? 0) + look.pitch;
      if (plan === 'quadruped') { p['chest.y'] = (p['chest.y'] ?? 0) + lead * .45; p['tail1.y'] = (p['tail1.y'] ?? 0) - lead * .9; p['tail2.y'] = (p['tail2.y'] ?? 0) - lead * .7 + .10 * sin(c.time * 1.4 + c.seed) * (this.traits.tail ?? .6); }
    } else if (plan === 'frog' || plan === 'turtle') p['head.y'] = (p['head.y'] ?? 0) + look.yaw * .35;
    this.blinkAt -= dt; if (this.blinkAt < -.16) this.blinkAt = 2 + random() * 4.5;
    const wink = this.blinkAt < 0 ? sin(clamp(-this.blinkAt / .16, 0, 1) * Math.PI) : 0; p.blink = Math.max(p.blink ?? 0, wink);
    this.flick.next -= dt; if (this.flick.next < 0) { this.flick[random() < .5 ? 'L' : 'R'] = 1; this.flick.next = 1.2 + random() * 4; }
    for (const [s, side] of [['L', 1], ['R', -1]]) if (this.rig[`ear${s}`]) { this.flick[s] = Math.max(0, this.flick[s] - dt / .26); const f = sin(this.flick[s] * Math.PI * 2) * this.flick[s]; p[`ear${s}.z`] = (p[`ear${s}.z`] ?? 0) + f * .34 * side; p[`ear${s}.y`] = (p[`ear${s}.y`] ?? 0) + look.yaw * .10; }
  }

  apply(p) {
    const { rig, rest } = this;
    for (const { bone, x, y, z, s } of this.free) { bone.rotation.set(p[x] ?? 0, p[y] ?? 0, p[z] ?? 0); const size = p[s]; bone.scale.setScalar(size === undefined ? (HIDDEN.has(bone.name) ? .001 : 1) : Math.max(.001, size)); }
    rig.body.position.set(rest.body.x + (p['body.px'] ?? 0), rest.body.y + (p['body.py'] ?? 0), rest.body.z + (p['body.pz'] ?? 0));
    if (this.childish) rig.head.scale.setScalar(this.childish * (p['head.s'] ?? 1));
    if (this.body.plan !== 'crab') for (const s of ['L', 'R']) { const shut = (p.blink ?? 0) > .55, eye = rig[`eye${s}`], lid = rig[`lid${s}`]; eye?.scale.set(shut ? .001 : 1, shut ? .001 : 1 - .55 * (p.blink ?? 0), shut ? .001 : 1); lid?.scale.setScalar(shut ? 1 : .001); }
    else for (const s of ['L', 'R']) rig[`lid${s}`]?.scale.setScalar(.001);
    if (!this.loose.length) return;
    matrix.compose(rig.body.position, quaternion.setFromEuler(rig.body.rotation), one);
    if (rig.chest) { spot.copy(rest.chest); chestMatrix.compose(spot, quaternion.setFromEuler(rig.chest.rotation), one).premultiply(matrix); }
    for (const limb of this.loose) {
      const [kk, kx, ky, kz, kp, ux, uy, uz, lx, ly, lz, fx, fy, km, mx, my, mz, kt] = limb.keys, { leg } = limb, U = rig[`${leg}U`], L = rig[`${leg}L`], F = rig[`${leg}F`], parent = limb.parent === 'chest' ? chestMatrix : matrix, k = p[kk] ?? 0;
      let a = 0, b = 0, side = 0, f = 0;
      if (k > 0) {
        hip.copy(rest[`${leg}U`]).applyMatrix4(parent);
        goal.set(limb.foot.x + (p[kx] ?? 0), limb.foot.y + (p[ky] ?? 0), limb.foot.z + (p[kz] ?? 0));
        // A hand that goes to the mouth aims at a point just in front of it, wherever the head is.
        if (p[km] > 0) goal.lerp(this.mouth(p[mx] ?? 0, p[my] ?? 0, p[mz] ?? 0), p[km]);
        goal.sub(hip);
        quaternion.setFromRotationMatrix(parent).invert(); goal.applyQuaternion(quaternion);
        side = clamp(Math.atan2(goal.x, Math.hypot(goal.y, goal.z)) - limb.side, -1.2, 1.2);
        const reach = clamp(Math.hypot(goal.x, goal.y, goal.z), Math.abs(limb.A - limb.B) + .02, limb.A + limb.B - .004), along = slope(goal);
        const open = Math.acos(clamp((limb.A ** 2 + reach ** 2 - limb.B ** 2) / (2 * limb.A * reach), -1, 1)) * limb.bend, upper = along + open;
        const kneeZ = sin(upper) * limb.A, kneeY = -cos(upper) * limb.A, lower = Math.atan2(sin(along) * reach - kneeZ, cos(along) * reach + kneeY);
        const turnOf = angle => Math.atan2(sin(angle), cos(angle)); a = -turnOf(upper - limb.upper); b = -turnOf(lower - limb.lower) - a;
        euler.setFromRotationMatrix(parent); f = (p[kp] ?? 0) - euler.x - a - b;
      }
      const thin = p[kt] ?? 1; U.scale.set(thin, (p[`${leg}.s`] ?? 1) * thin, thin); F.scale.set(1, 1 / (p[`${leg}.s`] ?? 1), 1);
      U.rotation.set(lerp(p[ux] ?? 0, a, k), lerp(p[uy] ?? 0, 0, k), lerp(p[uz] ?? 0, side, k)); L.rotation.set(lerp(p[lx] ?? 0, b, k), lerp(p[ly] ?? 0, 0, k), lerp(p[lz] ?? 0, 0, k)); F.rotation.set(lerp(p[fx] ?? 0, f, k), lerp(p[fy] ?? 0, 0, k), 0);
    }
    void X;
  }
}
// Parts that stay put away until an action takes them out.
const HIDDEN = new Set(['ball', 'gown', 'cloakL', 'cloakR']);
const headMatrix = new THREE.Matrix4(), matrix2 = new THREE.Matrix4(), quaternion2 = new THREE.Quaternion(), hand = new THREE.Vector3();
const neutral = key => key.endsWith('.s') && HIDDEN.has(key.slice(0, -2)) ? .001 : /\.[skt]$/.test(key) ? 1 : 0;
