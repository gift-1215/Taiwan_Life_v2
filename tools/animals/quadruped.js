// The shared body plan of every four-legged animal. A species gives its proportions and colours; the bones,
// their names and the way legs are attached are the same for all, so one motion system moves them all.
import { Sculpt } from './sculpt.js';

const lerp = (a, b, t) => a + (b - a) * t;

// `squat` shortens the legs and lowers everything above them; `head.size` enlarges the head around its joint.
function proportion(spec) {
  const { squat = 1, short = .88 } = spec, hipY = spec.legs.f.hip[1], size = spec.head.size ?? 1;
  const y = v => v < hipY ? v * squat : v - hipY * (1 - squat), up = ([a, b, c]) => [a, y(b), c * short], big = p => p?.map(v => v * size);
  const leg = part => ({ ...part, hip: up(part.hip), knee: up(part.knee), foot: [part.foot[0], Math.max(.09, part.foot[1] * Math.max(squat, .85)), part.foot[2] * short] });
  const head = { ...spec.head, rings: spec.head.rings.map(([z, h, w, a, b, sq]) => [z * size, h * size, w * size, a * size, b * size, sq]),
    nose: spec.head.nose && { ...spec.head.nose, at: big(spec.head.nose.at), r: big(spec.head.nose.r) },
    eyes: { ...spec.head.eyes, at: big(spec.head.eyes.at), r: spec.head.eyes.r * size },
    ears: spec.head.ears && { ...spec.head.ears, at: big(spec.head.ears.at), tip: big(spec.head.ears.tip), w: spec.head.ears.w * size },
    jaw: spec.head.jaw && { ...spec.head.jaw, at: big(spec.head.jaw.at), rings: spec.head.jaw.rings.map(ring => ring.map(v => v * size)) } };
  return { ...spec, head, torso: { ...spec.torso, hip: spec.torso.hip * short, chest: spec.torso.chest * short, rings: spec.torso.rings.map(([z, h, ...rest]) => [z * short, y(h), ...rest]) },
    neck: { ...spec.neck, from: up(spec.neck.from), to: up(spec.neck.to) }, tail: spec.tail && { ...spec.tail, points: spec.tail.points.map(up) },
    legs: { f: leg(spec.legs.f), h: leg(spec.legs.h) }, size, y, short };
}

export function quadruped(id, original, decorate) {
  const spec = proportion(original), f = new Sculpt({ ground: true, grain: original.grain, points: original.points }), { torso, neck, head, tail, legs } = spec;
  const hipZ = torso.hip, chestZ = torso.chest, back = torso.rings;
  const heightAt = z => { let i = 0; while (i < back.length - 2 && back[i + 1][0] < z) i++; const [a, b] = [back[i], back[i + 1]]; return lerp(a[1], b[1], Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0])))); };
  f.bone('body', null, [0, heightAt(hipZ), hipZ]);
  f.bone('chest', 'body', [0, heightAt(chestZ), chestZ]);
  f.bone('neck', 'chest', neck.from); f.bone('head', 'neck', neck.to);

  // Trunk: the pelvis end follows `body`, the shoulder end follows `chest`.
  const trunk = f.loft({ paint: torso.paint, caps: torso.caps ?? .85, rings: back.map(([z, y, w, up, down, sq]) => {
    const t = Math.min(1, Math.max(0, (z - hipZ * .55) / (chestZ - hipZ * .55)));
    return { c: [0, y, z], w, up, down, sq: sq ?? .15, skin: [['body', 1 - t], ['chest', t]] };
  }) });

  const [r0, r1] = neck.r, steps = 4;
  const wrap = neck.paint ?? torso.paint, throat = f.loft({ paint: typeof wrap === 'function' ? p => wrap(p.u > 2.8 ? { ...p, out: { x: 0, y: 1, z: 0 } } : p) : wrap, k: .16, axis: neck.to[1] - neck.from[1] > (neck.to[2] - neck.from[2]) * 1.2 ? 'y' : 'z', rings: Array.from({ length: steps }, (_, i) => {
    const t = i / (steps - 1) * 1.12 - .12, r = lerp(r0, r1, Math.max(0, t));
    return { c: [0, lerp(neck.from[1], neck.to[1], t), lerp(neck.from[2], neck.to[2], t)], w: r * (neck.slim ?? .92), up: r, sq: 0,
      skin: i === 0 ? 'chest' : i === 1 ? [['chest', .4], ['neck', .6]] : i === 2 ? [['neck', .7], ['head', .3]] : 'head' };
  }) });

  // Head: rings are given around the head joint.
  const [hx, hy, hz] = neck.to, around = ([x, y, z]) => [hx + x, hy + y, hz + z], k = spec.size;
  const about = ([x, y, z]) => [hx + x * k, hy + y * k, hz + z * k];
  const skull = f.loft({ paint: head.paint, k: .10, caps: head.end ?? .85, rings: head.rings.map(([z, y, w, up, down, sq]) => ({ c: [0, hy + y, hz + z], w, up, down, sq: sq ?? .1, skin: 'head' })) });
  if (head.nose) f.nose({ at: around([head.nose.at[0], head.nose.at[1] + .02 * spec.size, head.nose.at[2] + .06]), r: head.nose.r, color: head.nose.color ?? '#2a1d18' });
  f.eyes({ ...head.eyes, x: head.eyes.at[0], y: hy + head.eyes.at[1], z: hz + head.eyes.at[2] });
  if (head.ears) for (const [side, name] of [[1, 'earL'], [-1, 'earR']]) {
    const { at, tip, w, deep = .07, color, inner, round = .7, face = .5, end, back } = head.ears, base = around([at[0] * side, at[1], at[2]]);
    f.bone(name, 'head', base);
    f.ear({ base, tip: around([tip[0] * side, tip[1], tip[2]]), w, thick: deep === .07 ? .36 : deep, front: [Math.sin(face) * side, .1, Math.cos(face)], skin: name, color, inner: inner ?? color, point: Math.min(1, Math.max(0, 1.9 - round * 2)), end, back });
  }

  if (tail) {
    const count = tail.points.length - 1;
    for (let i = 0; i < count; i++) f.bone(`tail${i + 1}`, i ? `tail${i}` : 'body', tail.points[i]);
    f.loft({ paint: tail.paint, k: .08, rings: tail.points.map((c, i) => {
      const r = tail.r[i], skin = i === 0 ? [['body', .5], ['tail1', .5]] : i >= count ? `tail${count}` : [[`tail${i}`, .5], [`tail${i + 1}`, .5]];
      return { c, w: r * (tail.flat ?? 1), up: r, sq: 0, skin };
    }) });
  }

  for (const [prefix, front] of [['f', true], ['h', false]]) for (const [side, letter] of [[1, 'L'], [-1, 'R']]) {
    const leg = legs[prefix], place = ([x, y, z]) => [x * side, y, z];
    f.leg(`${prefix}${letter}`, front ? 'chest' : 'body', { ...leg, hip: place(leg.hip), knee: place(leg.knee), foot: place(leg.foot), front });
  }
  decorate?.({ f, trunk, skull, throat, around: about, k, y: spec.y, z: v => v * spec.short });
  const body = f.finish(id);
  body.legs = ['fL', 'fR', 'hL', 'hR'];
  body.plan = 'quadruped';
  body.trunkBottom = Math.min(...back.map(([, y, , , down]) => y - down));
  const tip = head.rings.at(-1); body.nose = [0, hy + tip[1] - tip[4], hz + tip[0]];
  return body;
}
