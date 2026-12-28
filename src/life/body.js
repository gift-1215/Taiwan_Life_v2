// One animal in the world. Whatever it does, it only ever moves the way it is facing: a mover turns first and then
// goes, so nothing can slide sideways or run backwards. (The crab is the exception: it is built to go sideways.)
import * as THREE from 'three';
import { food, holdAt } from './props.js';
import { createAnimal } from '../critters/index.js';
import { lapping } from '../critters/motion.js';

export const { clamp, lerp, smoothstep } = THREE.MathUtils;
export const TAU = Math.PI * 2, wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));

const EATS = { macaque: { nibble: ['fruit', 'paws', 1.15] }, squirrel: { nibble: ['leaf', 'paws', 1.5] }, civet: { nibble: ['fig', 'paws', 1.1] }, bat: { feed: ['fig', [0, -.03, .46], 1.1] }, barbet: { peck: ['sprig', 'front', 1.5] }, pangolin: { forage: ['tongue', 'tongue'] } };

export class Creature {
  constructor(id, index, { seed = 1, home = null } = {}) {
    Object.assign(this, { id, index, key: `${id}:${index}`, home, seed });
    this.animal = createAnimal(id, { index, seed }); this.model = this.animal.model; this.model.rotation.order = 'YXZ';
    this.traits = this.animal.traits; this.scale = this.animal.scale;
    const { box } = this.animal.body; this.height = (box.max.y - Math.min(0, box.min.y)) * this.scale; this.length = (box.max.z - box.min.z) * this.scale; this.radius = Math.max(.32, box.max.x * .7) * this.scale; this.front = box.max.z * this.scale; this.back = -box.min.z * this.scale;
    this.at = new THREE.Vector3(); this.heading = 0; this.speed = 0; this.turn = 0; this.pitch = 0; this.roll = 0; this.lift = 0; this.act = 'stand'; this.T = 4; this.t = 0; this.pose = {}; this.behaviorKey = null; this.shade = 1; this.beat = 0; this.shown = true; this.fade = 1;
  }
  // Starts an action from its beginning.
  play(act, T = 4, pose = {}) { if (this.act !== act) this.t = 0; this.act = act; this.T = T; this.pose = pose; }
  restart(act, T, pose) { this.play(act, T, pose); this.t = 0; }
  get middle() { return this.focus ??= new THREE.Vector3(); }
  settle(dt, near) {
    const { model, at } = this; model.position.set(at.x, at.y + this.lift, at.z); model.rotation.set(this.pitch, this.heading, this.roll); model.scale.setScalar(this.scale * Math.max(.001, this.fade));
    this.middle.set(at.x, at.y + this.lift + this.height * (this.id === 'bat' && !this.airborne ? -.95 : .5), at.z);
    this.t += dt;
    if (near) this.animal.puppet.update(dt, { act: this.act, T: this.T, t: this.t, speed: this.speed / this.scale, turn: this.turn, ...this.pose });
    if (near) this.handle();
  }
  // Has it been trying to walk for a second without going anywhere? Turning round takes a little longer.
  lost(dt, trying) {
    if (!trying) { this.trial = null; return false; } const t = this.trial ??= { x: this.at.x, z: this.at.z, h: this.heading, t: 0 }; t.t += dt;
    if (Math.hypot(this.at.x - t.x, this.at.z - t.z) > .14) { this.trial = null; return false; } if (t.t < .9 || t.t < 2.4 && Math.abs(wrapAngle(this.heading - t.h)) > .5 * t.t) return false; this.trial = null; return true;
  }
  // What it eats is there to be seen: in the paws or at the mouth, while it is eating.
  handle() {
    const what = EATS[this.id]?.[this.act]; if (!what) { if (this.meal) this.meal.visible = false; return; } const kind = what[0] === 'sprig' && this.spot?.kind !== 'fig' ? 'berries' : what[0]; if (this.meal?.kind !== kind) { if (this.meal) this.model.remove(this.meal); this.meal = food(kind); this.meal.kind = kind; this.model.add(this.meal); }
    if (kind === 'tongue') { const lap = lapping(this.t, this.T), out = lap > .55 ? .10 + .26 * Math.abs(Math.sin(this.t * 7.5)) : 0; this.meal.visible = out > 0; if (out) { const { rig } = this.animal.puppet; if (this.meal.parent !== rig.head) rig.head.add(this.meal); this.meal.position.copy(this.animal.body.nose); this.meal.position.y -= .03; this.meal.rotation.set(.35, .18 * Math.sin(this.t * 5), 0); this.meal.scale.set(1, 1, out); } return; }
    this.meal.visible = this.t > .5 && this.t < this.T - .4; if (this.meal.visible) holdAt(this.meal, this.model, this.animal.puppet.rig, what[1], this.scale / (what[2] ?? 1));
  }
}

// Steers along the ground towards a point: turns at a limited rate, slows for sharp turns, bends round trees and
// rocks. Returns the distance left.
export function steer(c, dt, goal, { pace, stop = .12, rate = 2.3, blocks = [], fence = null, ease: soft = true }) {
  if (c.passing > 0) { blocks = []; fence = null; } // Squeezing past: nothing but the way ahead counts.
  const dx = goal.x - c.at.x, dz = goal.z - c.at.z, left = Math.hypot(dx, dz), room = c.radius + .12, want = Math.atan2(dx, dz);
  const fx = Math.sin(c.heading), fz = Math.cos(c.heading), sight = 1.1 + c.speed * .9 + room; let push = 0, touch = null;
  // Against something solid, or at the edge of the home: slow down, turn along it, and go on from there.
  const lean = (nx, nz, deep) => { if (!touch || deep > touch.deep) touch = { nx, nz, deep }; };
  for (const b of blocks) {
    const rx = b.x - c.at.x, rz = b.z - c.at.z, near = b.r + (b.body || b.wet ? room : Math.max(room, c.front * .5 + .1)), along = rx * fx + rz * fz, aside = rx * fz - rz * fx, gap = Math.hypot(rx, rz), least = b.r + c.radius * .55;
    if (gap < least + .1 && gap > 1e-4) lean(-rx / gap, -rz / gap, least + .1 - gap);
    // The nose is ahead of the feet.
    if (!b.body && !b.wet && !(left < c.front * 1.4 && b.x === c.thing?.x && b.z === c.thing?.z) && gap < b.r + c.front + .4) { const nx = b.x - c.at.x - fx * c.front * .72, nz = b.z - c.at.z - fz * c.front * .72, n = Math.hypot(nx, nz), l = b.r * .8 + .12; if (n < l && n > 1e-4) lean(-nx / n, -nz / n, (l - n) * .8); }
    if (Math.hypot(goal.x - b.x, goal.z - b.z) < near && left < near + .8 || gap > sight + near || along < -.1 || Math.abs(aside) > near) continue;
    push += -Math.sign(aside || 1) * (1 - Math.abs(aside) / near * .55) * (1 - clamp((along - near) / sight, 0, 1)) * 1.7;
  }
  const edge = fence?.(c.at.x, c.at.z, c.radius); if (edge) lean(edge.nx, edge.nz, edge.deep);
  let off = wrapAngle(want - c.heading + clamp(push, -1.5, 1.5)), held = false;
  if (touch) {
    const { nx, nz } = touch, into = fx * nx + fz * nz, toGoal = (dx * nx + dz * nz) / (left || 1);
    if (into < .12 && toGoal < .35) { const side = (-nz * dx + nx * dz) >= 0 ? 1 : -1, away = clamp(touch.deep * 3, .12, .9), tx = -nz * side + nx * away, tz = nx * side + nz * away; off = wrapAngle(Math.atan2(tx, tz) - c.heading); held = into < -.12; }
  }
  // With the goal behind it, it keeps turning the way it began.
  if (Math.abs(off) > 2) { c.way ??= Math.sign(off); if (Math.sign(off) !== c.way) off = c.way * (TAU - Math.abs(off)); } else if (Math.abs(off) < 1.6) c.way = null;
  const turn = clamp(off * 3, -rate, rate) * (held ? 1.35 : 1);
  c.turn += (turn - c.turn) * Math.min(1, dt * 9);
  let top = pace * (Math.abs(off) > 1.7 ? .10 : Math.abs(off) > .8 ? .34 : 1 - Math.abs(off) * .45); if (soft) top = Math.min(top, .16 + Math.max(0, left - stop) * 1.5);
  if (c.tight > 0) { c.tight -= dt; top = Math.max(top, pace * .5); }
  if (c.hold > 0) { c.hold -= dt; top = 0; }
  if (left <= stop) top = 0; if (held) { top = 0; c.speed *= Math.max(0, 1 - dt * 7); }
  c.speed += clamp(top - c.speed, -pace * 3.2 * dt, pace * 1.9 * dt);
  c.heading = wrapAngle(c.heading + c.turn * dt); const x = c.at.x + Math.sin(c.heading) * c.speed * dt, z = c.at.z + Math.cos(c.heading) * c.speed * dt;
  // Never further into the water, over the rim or into something solid: it turns first.
  const solid = blocks.some(b => { if (b.body || b.wet || b.bank || left < c.front * 1.4 && b.x === c.thing?.x && b.z === c.thing?.z && Math.hypot(b.x - x, b.z - z) > b.r * .8 + c.radius * .3 || Math.abs(b.x - x) > 5 || Math.abs(b.z - z) > 5) return false; const f = c.front * .7, deeper = (px, pz, qx, qz, limit) => { const d = Math.hypot(b.x - qx, b.z - qz); return d < limit && d < Math.hypot(b.x - px, b.z - pz) - 1e-6; }; return deeper(c.at.x, c.at.z, x, z, b.r * .85 + c.radius * .3) || deeper(c.at.x + fx * f, c.at.z + fz * f, x + Math.sin(c.heading) * f, z + Math.cos(c.heading) * f, b.r * .76); });
  if (!(c.passing > 0) && (solid || edge && edge.deep > .04 && (fence(x, z, c.radius)?.deep ?? 0) > edge.deep + 1e-5)) { c.speed = 0; c.hold = .22; c.stuck = (c.stuck ?? 0) + dt; } else { c.at.x = x; c.at.z = z; c.stuck = Math.max(0, (c.stuck ?? 0) - dt * .5); }
  return left;
}
// How far to bend aside for what is ahead, for those that glide or wade and never have to stop.
export function swerve(c, others) {
  const fx = Math.sin(c.heading), fz = Math.cos(c.heading); let push = 0; for (const b of others) { const rx = b.x - c.at.x, rz = b.z - c.at.z, along = rx * fx + rz * fz, aside = rx * fz - rz * fx, near = b.r + c.radius + .25, sight = c.front + 1.6 + c.speed; if (along < -.2 || along > sight || Math.abs(aside) > near) continue; push -= Math.sign(aside || 1) * (1 - Math.abs(aside) / near * .6) * (1 - along / sight) * 1.5; }
  return clamp(push, -1.5, 1.5);
}
// Turning on the spot to face something, stepping round with the feet.
export function face(c, dt, heading, rate = 2.1) {
  const off = wrapAngle(heading - c.heading), turn = clamp(off * 4, -rate, rate); c.turn += (turn - c.turn) * Math.min(1, dt * 10); c.heading = wrapAngle(c.heading + c.turn * dt); c.speed = Math.max(0, c.speed - dt * 3); return Math.abs(off);
}
