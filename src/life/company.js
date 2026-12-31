// Keeping a body's width from one another: everyone on the ground or in the water takes up the strip from its hips to
// its nose, and nobody walks into, lies down on or lands in the strip of somebody else.
import { clamp } from './body.js';

// How much of the back half is body and not tail.
const TAIL = { magpie: .34, pheasant: .30, barbet: .62, eagle: .6, civet: .52, marten: .55, leopardcat: .58, squirrel: .5, macaque: .62, pangolin: .72, mudskipper: .7, whale: .8, dolphin: .85, salmon: .85 };
export const strip = (c, x = c.at.x, z = c.at.z, heading = c.heading) => {
  // A bat hangs straight down, wrapped in its wings or with them held out.
  if (c.id === 'bat' && !c.airborne) return { ax: x, az: z, bx: x, bz: z, r: c.act === 'stretch' ? 1.05 : .42, y: c.at.y };
  const sx = Math.sin(heading), sz = Math.cos(heading), back = c.back * (TAIL[c.id] ?? .95) - c.radius * .6, front = c.front * .97 - c.radius * .6; return { ax: x - sx * back, az: z - sz * back, bx: x + sx * front, bz: z + sz * front, r: c.radius * .92, y: c.at.y }; };
export const reach = c => (c.front + c.back * (TAIL[c.id] ?? .95)) / 2;
const nearest = (px, pz, s) => { const dx = s.bx - s.ax, dz = s.bz - s.az, l = dx * dx + dz * dz, t = l ? clamp(((px - s.ax) * dx + (pz - s.az) * dz) / l, 0, 1) : 0; return [s.ax + dx * t, s.az + dz * t]; };
// The gap between two strips (below zero they overlap), and which way leads from the second to the first.
export function gapOf(s, t) {
  let best = Infinity, nx = 0, nz = 1; const cross = (ax, az, bx, bz, cx, cz) => (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  if (cross(s.ax, s.az, s.bx, s.bz, t.ax, t.az) * cross(s.ax, s.az, s.bx, s.bz, t.bx, t.bz) < 0 && cross(t.ax, t.az, t.bx, t.bz, s.ax, s.az) * cross(t.ax, t.az, t.bx, t.bz, s.bx, s.bz) < 0) { const mx = (s.ax + s.bx - t.ax - t.bx) / 2, mz = (s.az + s.bz - t.az - t.bz) / 2, l = Math.hypot(mx, mz) || 1; return { gap: -s.r - t.r, nx: mx / l, nz: mz / l }; }
  for (const [px, pz, o, way] of [[s.ax, s.az, t, 1], [s.bx, s.bz, t, 1], [t.ax, t.az, s, -1], [t.bx, t.bz, s, -1]]) { const [qx, qz] = nearest(px, pz, o), dx = (px - qx) * way, dz = (pz - qz) * way, d = Math.hypot(dx, dz); if (d < best) { best = d; if (d > 1e-5) { nx = dx / d; nz = dz / d; } } }
  return { gap: best - s.r - t.r, nx, nz };
}
// On the ground or in the water, where others can be bumped into.
export const settled = c => !c.gone && !c.key.startsWith('hatchling') && !c.airborne && !c.aloft && !c.perched && !(c.leap && c.leap.t !== undefined) && !c.hop?.from && !(c.jump?.t >= 0) && c.id !== 'bat' && !(c.free === true && c.spot && !c.spot.ground);

// These keep to lanes of their own and never stop.
const LANES = new Set(['dolphin', 'whale']);
const settledWet = c => c.wet || c.id === 'salmon';
// These steer clear by themselves and never stop to turn: see swimTo.
const glides = c => c.id === 'salmon' || c.id === 'turtle' && (c.mode === 'swim' || c.mode === 'in');
export class Company {
  constructor(crowd) { this.crowd = crowd; this.list = []; this.coming = []; }
  // Once a frame: who is where.
  count() { this.list = this.crowd.all.filter(settled).map(c => ({ c, s: strip(c) })); this.coming = this.crowd.all.filter(c => c.free === true && (c.next || c.airborne) && (c.next ?? c.spot)?.ground); }
  // Round things to steer clear of near `c`, three to a body.
  round(c, except = null, far = 5.5) {
    const out = []; for (const { c: o, s } of this.list) { if (o === c || o === except || Math.abs(o.at.y - c.at.y) > 1.6 || Math.abs(o.at.x - c.at.x) > far + 2 || Math.abs(o.at.z - c.at.z) > far + 2) continue; const n = o.front + o.back > 1.5 ? 3 : 2; for (let i = 0; i < n; i++) { const t = n === 1 ? .5 : i / (n - 1); out.push({ x: s.ax + (s.bx - s.ax) * t, z: s.az + (s.bz - s.az) * t, r: s.r + .08, body: true }); } } return out;
  }
  // Is there room for `c` at this spot? With no heading it has to fit whichever way it ends up facing. Where others are on their way to counts as taken.
  free(c, x, z, heading = null, gap = .16) {
    const mine = heading === null ? { ax: x, az: z, bx: x, bz: z, r: Math.max(c.radius, reach(c) * .82) } : strip(c, x, z, heading);
    for (const { c: o, s } of this.list) { if (o === c || Math.abs(o.at.x - x) > 7 || Math.abs(o.at.z - z) > 7) continue; if (!(o.claim && o.speed > .1) && gapOf(mine, s).gap < gap) return false; if (o.claim && Math.hypot(o.claim.x - x, o.claim.z - z) < mine.r + reach(o) * .8 + gap) return false; }
    return this.coming.every(o => { const p = o.next ?? o.spot; return o === c || Math.hypot(p.x - x, p.z - z) > mine.r + reach(o) * .8 + gap; });
  }
  // Is nobody standing on the straight way there?
  clear(c, goal) { const way = { ax: c.at.x, az: c.at.z, bx: goal.x, bz: goal.z, r: c.radius }; return this.list.every(({ c: o, s }) => o === c || Math.abs(o.at.y - c.at.y) > 1.6 || gapOf(way, s).gap > .05); }
  // After `c` has moved: if that brought it up against somebody, it stops where it was (or only turns). `blocked` counts how long it has been held up.
  check(c, was) {
    if (!settled(c) || c.spring || LANES.has(c.id) || glides(c)) { c.blocked = 0; c.held = false; const own = glides(c) && this.list.find(e => e.c === c); if (own) own.s = strip(c); return; } const mine = this.list.find(e => e.c === c); if (!mine) return; const except = c.step?.act === 'pick' || c.step?.turn === 'friend' || c.step?.go === 'friend' && c.step.gap && c.goal && Math.hypot(c.goal.x - c.at.x, c.goal.z - c.at.z) < .9 ? c.mate : null; let now = strip(c), old = null, held = false;
    const bumps = (s, before) => this.list.some(({ c: o, s: t }) => { if (o === c || o === except || Math.abs(o.at.x - c.at.x) > 7 || Math.abs(o.at.z - c.at.z) > 7 || Math.abs(o.at.y - c.at.y) > 1.6) return false; const g = gapOf(s, t).gap; return g < (settledWet(c) ? .30 : .07) && g < gapOf(before, t).gap - 1e-5; });
    if (!(c.passing > 0) && bumps(now, old = mine.s)) { held = true; const turned = strip(c, was.x, was.z, c.heading); let x = was.x, z = was.z;
      if (settledWet(c) || c.id === 'spoonbill' || !bumps(turned, old)) { now = turned; c.speed *= .5; c.hold = .15; } else {
        // No room to turn here: a step or two straight on, and turn there.
        const go = Math.max(c.speed, c.steps ? c.gait.walk * .4 : 0) * was.dt, ax = was.x + Math.sin(was.heading) * go, az = was.z + Math.cos(was.heading) * go, ahead = strip(c, ax, az, was.heading); c.heading = was.heading; c.turn *= .5;
        if (c.steps && c.goal && go > 0 && !bumps(ahead, old) && (!c.may || c.may(ax, az))) { x = ax; z = az; now = ahead; c.tight = .4; c.speed = go / was.dt; held = false; } else { now = old; c.speed *= .5; c.hold = .15; }
      }
      c.at.x = x; c.at.z = z; c.model.position.x = c.at.x; c.model.position.z = c.at.z; c.model.rotation.y = c.heading; }
    c.held = held; mine.s = now; c.blocked = held ? (c.blocked ?? 0) + (was.dt) : Math.max(0, (c.blocked ?? 0) - was.dt * 2); if (c.passing > 0) c.passing -= was.dt; else if (c.blocked > .7 && ['swim', 'station'].includes(c.mode) && (c.offshore ?? c.anywhere)) { c.mode = 'swim'; for (let i = 0; i < 12; i++) { c.goal = c.offshore?.() ?? c.somewhere(); if (this.clear(c, c.goal)) break; } c.blocked = 0; } else if (c.blocked > (c.id === 'frog' ? 1.6 : 5) && !c.steps && c.mode !== 'quarrel') { c.passing = 1.2; c.blocked = 0; }
  }
  // Whoever still ends up touching steps aside as it walks: a little to the left or right, never back, and never while it stands.
  aside(c, dx, dz, dt) {
    if (c.speed < .12 || c.held || c.id === 'fiddlercrab' || LANES.has(c.id)) return; const sin = Math.sin(c.heading), cos = Math.cos(c.heading), most = Math.min(.24, c.speed * .8) * dt, room = Math.max(0, most - (c.nudged ?? 0)), side = clamp(dx * cos - dz * sin, -room, room); if (Math.abs(side) < 1e-6) return;
    const x = c.at.x + cos * side, z = c.at.z - sin * side; if (c.may && !c.may(x, z)) return; c.at.x = x; c.at.z = z; c.nudged = (c.nudged ?? 0) + Math.abs(side);
  }
  part(dt) {
    const { list } = this; for (const { c } of list) c.nudged = 0;
    // The same with bushes and rocks that a nose or a tail has swung into.
    for (const { c, s } of list) { if (!c.steps || !c.place || c.path || c.spring || c.speed < .12) continue; for (const b of c.place.landBlocks) { if (b.bank || Math.abs(b.x - c.at.x) > 5 || Math.abs(b.z - c.at.z) > 5) continue; const [qx, qz] = nearest(b.x, b.z, s), d = Math.hypot(qx - b.x, qz - b.z), deep = b.r * .82 + s.r * .45 - d; if (deep < .03 || d < 1e-4) continue; const k = Math.min(.24, .08 + deep * 1.2) * dt / d; this.aside(c, (qx - b.x) * k, (qz - b.z) * k, dt); } }
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j]; if (Math.abs(a.c.at.x - b.c.at.x) > 7 || Math.abs(a.c.at.z - b.c.at.z) > 7 || Math.abs(a.c.at.y - b.c.at.y) > 1.6) continue; const { gap, nx, nz } = gapOf(a.s, b.s); if (gap > (settledWet(a.c) ? .22 : .06)) continue;
      const push = Math.min(.24, .16 - gap * 2.4) * dt; this.aside(a.c, nx * push, nz * push, dt); this.aside(b.c, -nx * push, -nz * push, dt);
    }
  }
}
