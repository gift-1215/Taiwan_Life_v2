// Lives spent in or beside the water: the trout, the frogs, the lagoon, the turtles, and the two whales.
import * as THREE from 'three';
import { SEA, SITES, groundAt, landDistance, poolDistance, randomFrom, waterLevel } from '../world/geo.js';
import { Creature, TAU, clamp, face, lerp, steer, swerve, wrapAngle } from './body.js';
import { gapOf, reach, strip } from './company.js';

// Swims towards a point, or on along a heading when `goal` has an `aim`. A fish or a turtle turns by swimming round, never on the spot: how fast it can turn
// depends on how fast it goes. So it looks two seconds ahead along a few bends, and takes the one that meets nobody and no bank. `shore(x, z)` is how far a point is
// into the bank, below zero in open water.
const BENDS = [0, -.35, .35, -.7, .7, -1, 1], AHEAD = [.35, .8, 1.3, 1.9], ROUND = .42;
const bend = (c, speed, rate) => Math.min(rate, speed / (c.length * ROUND));
function swimTo(c, dt, goal, pace, rate, shore = null) {
  c.look = (c.look ?? c.index * .03) - dt; let best = c.look > 0 && c.course?.goal === (goal.aim === undefined ? goal : 'aim') ? c.course : null; if (!best) { c.look = .12;
  const others = c.crowd.company.list.filter(({ c: o }) => o !== c && Math.abs(o.at.y - c.at.y) < 1.6 && Math.hypot(o.at.x - c.at.x, o.at.z - c.at.z) < 4 + reach(c) + reach(o)); let least = Infinity;
  for (const slow of others.length ? [1, .55] : [1]) for (const k of BENDS) {
    const speed = (c.speed + pace * slow) / 2, turn = bend(c, speed, rate) * k; let x = c.at.x, z = c.at.z, heading = c.heading, at = 0, cost = (1 - slow) * .5 + Math.abs(turn - c.turn) * .06;
    for (const t of AHEAD) {
      const step = t - at, off = goal.aim ?? Math.atan2(goal.x - x, goal.z - z), left = wrapAngle(off - heading), most = Math.abs(k) < .01 ? clamp(left / step, -bend(c, speed, rate), bend(c, speed, rate)) : turn; at = t;
      x += Math.sin(heading + most * step / 2) * speed * step; z += Math.cos(heading + most * step / 2) * speed * step; heading += most * step; const mine = strip(c, x, z, heading);
      for (const { c: o, s } of others) { const go = o.speed * t, dx = Math.sin(o.heading) * go, dz = Math.cos(o.heading) * go, { gap } = gapOf(mine, { ...s, ax: s.ax + dx, az: s.az + dz, bx: s.bx + dx, bz: s.bz + dz }); if (gap < .7) cost += (Math.max(0, .32 - gap) * 5 + (.7 - gap) * 1.1) / (t + .4); }
      const deep = shore ? Math.max(shore(mine.bx, mine.bz), shore(x, z)) : -1; if (deep > 0) cost += deep * 7;
    }
    cost += Math.abs(wrapAngle((goal.aim ?? Math.atan2(goal.x - x, goal.z - z)) - heading)) * .4; if (cost < least) { least = cost; best = { slow, k, goal: goal.aim === undefined ? goal : 'aim' }; }
  } c.course = best; }
  const straight = wrapAngle((goal.aim ?? Math.atan2(goal.x - c.at.x, goal.z - c.at.z)) - c.heading), most = bend(c, c.speed, rate), want = best.k ? Math.sign(best.k) * most * Math.abs(best.k) : clamp(straight * 2.2, -most, most);
  c.speed += clamp(pace * best.slow - c.speed, -pace * 1.4 * dt, pace * 1.6 * dt); c.turn = clamp(c.turn + (want - c.turn) * Math.min(1, dt * 5), -most, most); c.heading = wrapAngle(c.heading + c.turn * dt); c.at.x += Math.sin(c.heading) * c.speed * dt; c.at.z += Math.cos(c.heading) * c.speed * dt;
  return goal.aim === undefined ? Math.hypot(goal.x - c.at.x, goal.z - c.at.z) : Math.abs(straight);
}
// The first of a few tries that nobody else has taken, or the last one.
const unclaimed = (c, find, tries = 10) => { let s; for (let i = 0; i < tries; i++) { s = find(); if (s && (!c.crowd || c.crowd.company.free(c, s.x, s.z))) break; } c.claim = s ? { x: s.x, z: s.z } : null; return s; };
const choose = (random, list) => { let pick = random() * list.reduce((s, [w]) => s + w, 0); return (list.find(([w]) => (pick -= w) <= 0) ?? list[0])[1]; };

// 櫻花鉤吻鮭: cruises the pool, holds its place against the current, darts up for insects.
export class Trout extends Creature {
  constructor(index, place, options) { super('salmon', index, { ...options, home: place.id }); this.place = place; this.random = randomFrom(options.seed * 31 + index * 977); this.pool = place.pools[0]; this.deep = -this.animal.body.box.max.y * this.scale - .05 - this.random() * .14; const p = this.somewhere(); this.at.set(p.x, waterLevel(place.site) + this.deep, p.z); this.heading = this.random() * TAU; this.shadow = .0; this.mode = 'swim'; this.goal = this.somewhere(); this.left = 6; this.beat = this.random(); }
  somewhere() { return unclaimed(this, () => this.anywhere(), 6); }
  anywhere() { const { pool, random } = this; for (let i = 0; i < 20; i++) { const a = random() * TAU, r = Math.sqrt(random()) * .72, x = pool.x + Math.cos(a) * pool.rx * r, z = pool.z + Math.sin(a) * pool.rz * r; if (poolDistance(pool.raw, x - this.place.site.x, z - this.place.site.z) < -1.1) return { x, z }; } return { x: pool.x, z: pool.z }; }
  shore = (x, z) => poolDistance(this.pool.raw, x - this.place.site.x, z - this.place.site.z) + 1;
  // Somewhere to go next, rather ahead than behind.
  onward() { this.sought = 0; let best = null, least = Infinity; for (let i = 0; i < 4; i++) { const p = this.somewhere(), d = Math.hypot(p.x - this.at.x, p.z - this.at.z), off = Math.abs(wrapAngle(Math.atan2(p.x - this.at.x, p.z - this.at.z) - this.heading)) + (d < 2 ? 2 : 0); if (off < least) { least = off; best = p; } } this.claim = best; return best; }
  // Will the place where a leap from here comes down be open water, with nobody in it?
  landing() { const far = 1.9 * .82, x = this.at.x + Math.sin(this.heading) * far, z = this.at.z + Math.cos(this.heading) * far, mine = strip(this, x, z); return this.shore(mine.bx, mine.bz) < 0 && this.crowd.company.list.every(({ c, s }) => { if (c === this) return true; const dx = Math.sin(c.heading) * c.speed * .82, dz = Math.cos(c.heading) * c.speed * .82; return gapOf(mine, { ...s, ax: s.ax + dx, az: s.az + dz, bx: s.bx + dx, bz: s.bz + dz }).gap > .3; }); }
  update(dt, near) {
    this.left -= dt; this.sought = (this.sought ?? 0) + dt; const level = waterLevel(this.place.site), calm = this.traits.swim; let effort = .45, act = 'swim', rate = 1.9;
    if (this.mode === 'swim') { this.behaviorKey = 'swim'; if (swimTo(this, dt, this.goal, calm, rate, this.shore) < .9 || this.sought > 14) this.goal = this.onward(); if (this.left < 0) { this.mode = this.wish === 'feed' ? 'rise' : this.wish === 'station' ? 'station' : choose(this.random, [[3, 'station'], [2, 'rise'], [2, 'swim']]); this.wish = null; this.left = this.mode === 'station' ? 7 + this.random() * 5 : 6 + this.random() * 6; } }
    else if (this.mode === 'station') { // Nose to the current, which runs from the back of the pool to the outlet in front.
      this.behaviorKey = 'station'; const aim = Math.PI - .15, off = Math.abs(wrapAngle(aim - this.heading)); swimTo(this, dt, { aim }, off > .25 ? .55 : .06, 1.6, this.shore); effort = .35; if (this.shore(this.at.x, this.at.z) > -.15 || this.left < 0) { this.mode = 'swim'; this.goal = this.onward(); this.left = 7; } }
    else if (this.mode === 'rise') { // A short rush, a leap clear of the water, and back in.
      this.behaviorKey = 'feed'; if (!this.jump) { this.goal = { x: this.pool.x + (this.random() - .5) * this.pool.rx * .5, z: this.pool.z + (this.random() - .5) * this.pool.rz * .3 }; this.jump = { t: -1.4, y0: this.at.y }; }
      const j = this.jump; j.t += dt; effort = 1; act = 'dart'; const left = Math.hypot(this.goal.x - this.at.x, this.goal.z - this.at.z);
      if (j.t < 0) { swimTo(this, dt, left > .7 ? this.goal : { aim: this.heading }, 1.9, 2.4, this.shore); if (left <= .7) j.t = Math.max(j.t, -.01); this.pitch = lerp(this.pitch, -.3, dt * 3); }
      else if (!j.out && j.t <= dt && !this.landing()) { this.jump = null; this.mode = 'swim'; this.goal = this.onward(); this.left = 1.5 + this.random() * 2; this.wish = 'feed'; }
      else { const k = j.t / .82, h = 1.15 - this.deep; this.speed = 1.9; this.turn = 0; this.at.x += Math.sin(this.heading) * this.speed * dt; this.at.z += Math.cos(this.heading) * this.speed * dt; this.at.y = level + this.deep + Math.sin(Math.min(1, k) * Math.PI) * h; this.pitch = -Math.cos(Math.min(1, k) * Math.PI) * .85; act = 'leap'; if (!j.out && k > .1) { j.out = true; this.crowd.splash(this.at, level, .5); } if (k >= 1) { this.crowd.splash(this.at, level, .8); this.jump = null; this.mode = 'swim'; this.goal = this.onward(); this.left = 7 + this.random() * 6; } this.beat += dt * 3; this.play(act, 9, { phase: this.beat, effort }); this.settle(dt, near); return; }
    }
    this.at.y += (level + this.deep + Math.sin(this.beat * .7) * .03 - this.at.y) * Math.min(1, dt * 3); if (!this.jump) this.pitch *= 1 - Math.min(1, dt * 3); this.roll = -this.turn * .12;
    this.beat += dt * (1.0 + this.speed * .8 + effort * .5); this.play(act, 9, { phase: this.beat, effort }); this.settle(dt, near);
  }
}

// 臺北樹蛙: sits about the edge of its pool, sings at dusk and at night, now and then goes for a swim.
export class Frog extends Creature {
  constructor(index, place, options) { super('frog', index, { ...options, home: place.id }); this.place = place; this.random = randomFrom(options.seed * 53 + index * 331); this.pool = place.pools[0]; const s = place.bank(.5 + this.random() * .8, this.random) ?? place.site; this.at.set(s.x, groundAt(s.x, s.z), s.z); this.heading = this.random() * TAU; this.mode = 'sit'; this.left = 2 + this.random() * 4; this.behaviorKey = 'walk'; }
  // One hop towards `to`, turning a little first; `far` limits the length.
  hopTo(to, far = .95) { const dx = to.x - this.at.x, dz = to.z - this.at.z, d = Math.hypot(dx, dz), aim = Math.atan2(dx, dz), r = Math.min(far, d); this.hop = { t: 0, wait: true, aim, from: null, x: this.at.x + Math.sin(aim) * r, z: this.at.z + Math.cos(aim) * r, high: .30 + r * .22, long: .62 + r * .10 }; }
  choose() {
    const night = this.crowd.time !== 'day', { random } = this, pick = this.wish ? { call: 'call', splash: 'splash', insect: 'insect', rest: 'rest' }[this.wish] ?? 'walk' : choose(random, [[4, 'walk'], [2, 'rest'], [night ? 5 : .001, 'call'], [1.7, 'splash'], [1.8, 'insect']]); this.wish = null;
    if (pick === 'walk') { this.mode = 'walk'; this.goal = unclaimed(this, () => this.place.bank(.3 + random() * 1.8, random)) ?? this.place.spot(random, { from: this.at, room: .4 }); this.behaviorKey = 'walk'; }
    else if (pick === 'splash') { this.mode = 'approach'; this.goal = this.place.bank(.18, random); this.behaviorKey = 'walk'; if (!this.goal) this.mode = 'sit'; }
    else { this.mode = 'sit'; const [act, T] = { rest: ['stand', 9], call: ['call', 8 + random() * 5], insect: ['tongue', 1.9] }[pick]; this.behaviorKey = pick; this.left = T; if (pick === 'insect') this.crowd.fly?.(this); this.restart(act, T); }
  }
  update(dt, near) {
    const { at } = this; this.left -= dt;
    if (this.hop) { const h = this.hop;
      if (h.wait) { const off = face(this, dt, h.aim, 4.2); this.play('stand'); if (off < .09) { h.wait = false; if (h.water) this.behaviorKey = 'splash'; h.from = { x: at.x, y: at.y, z: at.z }; h.y = h.water ? waterLevel(this.place.site) - .10 : groundAt(h.x, h.z); this.turn = 0; } }
      else { h.t += dt / h.long; const u = Math.min(1, h.t), k = clamp((u - .17) / .70, 0, 1); at.x = h.from.x + (h.x - h.from.x) * k; at.z = h.from.z + (h.z - h.from.z) * k; at.y = h.from.y + (h.y - h.from.y) * k; this.lift = Math.sin(k * Math.PI) * h.high; this.play('hop', 9, { hop: u }); if (u >= 1) { const wet = h.water; this.hop = null; this.lift = 0; this.pauseFor = .25 + this.random() * .5; if (wet) { this.mode = 'swim'; this.left = 6 + this.random() * 4; this.beat = 0; this.crowd.splash(at, waterLevel(this.place.site), .6); this.goal = this.inPool(); } } }
      this.settle(dt, near); return;
    }
    if (this.pauseFor > 0) { this.pauseFor -= dt; this.play('stand'); this.settle(dt, near); return; }
    if (this.mode === 'walk' || this.mode === 'approach') { const d = Math.hypot(this.goal.x - at.x, this.goal.z - at.z); if (d < .3) { if (this.mode === 'approach') { this.hopTo({ x: this.pool.x, z: this.pool.z }, 1.5); this.hop.water = true; } else { this.mode = 'sit'; this.left = 2 + this.random() * 3; this.play('stand', 9); } } else this.hopTo(this.goal); }
    else if (this.mode === 'swim') { // Kick and slide: speed comes with each kick.
      const u = this.beat % 1, thrust = u < .24 ? 1.35 : .55, off = wrapAngle(Math.atan2(this.goal.x - at.x, this.goal.z - at.z) - this.heading); this.turn += (clamp(off * 1.8, -1.6, 1.6) - this.turn) * Math.min(1, dt * 4); this.heading = wrapAngle(this.heading + this.turn * dt); this.speed += (thrust - this.speed) * Math.min(1, dt * 5); at.x += Math.sin(this.heading) * this.speed * dt; at.z += Math.cos(this.heading) * this.speed * dt; at.y += (waterLevel(this.place.site) - .13 - at.y) * Math.min(1, dt * 5); this.beat += dt * 1.05; this.play('swim', 9, { phase: this.beat });
      // When it has had enough it makes for the nearest bank, once, and climbs out there.
      if (this.left < 0 && !this.exit) { let best = null, least = Infinity; for (let i = 0; i < 14; i++) { const o = this.place.bank(.55 + this.random() * .5, this.random); if (!o) continue; const d = Math.hypot(o.edge.x - at.x, o.edge.z - at.z) + (this.crowd.company.free(this, o.x, o.z) ? 0 : 6); if (d < least) { least = d; best = o; } } this.exit = best ?? this.place.spot(this.random, { from: at }); const e = this.exit.edge ?? this.exit; this.goal = { x: lerp(e.x, this.pool.x, .16), z: lerp(e.z, this.pool.z, .16) }; }
      const near2 = Math.hypot(this.goal.x - at.x, this.goal.z - at.z); if (this.exit && (near2 < .6 || this.left < -7 && Math.hypot(this.exit.x - at.x, this.exit.z - at.z) < 2.6)) { this.hopTo(this.exit, 2.6); this.exit = null; this.mode = 'sit'; this.left = 3; this.speed = 0; this.behaviorKey = 'walk'; } else if (!this.exit && near2 < .5) this.goal = this.inPool(); }
    else { this.speed = 0; this.turn *= .85; at.y += (groundAt(at.x, at.z) - at.y) * Math.min(1, dt * 8); if (this.left < 0) this.choose(); }
    // Landed on somebody: hop on at once.
    if (this.mode === 'sit' && !this.hop && !(this.moved > 0) && !this.crowd.company.free(this, at.x, at.z, this.heading, -.12)) { this.moved = 1.5; this.wish = 'walk'; this.choose(); } this.moved = (this.moved ?? 0) - dt;
    this.settle(dt, near);
  }
  inPool() { const a = this.random() * TAU; return { x: this.pool.x + Math.cos(a) * this.pool.rx * .5, z: this.pool.z + Math.sin(a) * this.pool.rz * .5 }; }
}

// 彈塗魚 and 招潮蟹 on the mud round the lagoon.
const mudRing = (place, random, near = null) => { const pool = place.pools[0]; for (let i = 0; i < 40; i++) { const a = near ? near + (random() - .5) * .5 : random() * TAU, k = 1.02 + random() * .16, x = pool.x + Math.sin(a) * pool.rx * k, z = pool.z + Math.cos(a) * pool.rz * k, d = poolDistance(pool.raw, x - place.site.x, z - place.site.z); if (d > -.15 && d < 1.3 && place.open(x, z, .25, .9, true)) return { x, z, a }; } return { x: pool.x + pool.rx * 1.05, z: pool.z, a: 1.57 }; };
export class Mudskipper extends Creature {
  constructor(index, place, options) { super('mudskipper', index, { ...options, home: place.id }); this.place = place; this.random = randomFrom(options.seed * 71 + index * 613); const s = mudRing(place, this.random); this.ring = s.a; this.at.set(s.x, groundAt(s.x, s.z), s.z); this.heading = this.random() * TAU; this.mode = 'rest'; this.left = 1 + this.random() * 4; this.behaviorKey = 'rest'; }
  update(dt, near) {
    this.left -= dt;
    if (this.mode === 'hop') { this.behaviorKey = 'hop'; const u = this.beat % 1, off = wrapAngle(Math.atan2(this.goal.x - this.at.x, this.goal.z - this.at.z) - this.heading), slide = u > .08 && u < .55 ? .72 : .06; this.turn += (clamp(off * 2, -2, 2) - this.turn) * Math.min(1, dt * 6); this.heading = wrapAngle(this.heading + this.turn * dt); this.speed += (slide * (Math.abs(off) > 1 ? .3 : 1) - this.speed) * Math.min(1, dt * 12); this.at.x += Math.sin(this.heading) * this.speed * dt; this.at.z += Math.cos(this.heading) * this.speed * dt; this.beat += dt * 1.25; this.play('crutch', 9, { phase: this.beat }); if (this.lost(dt, true) || Math.hypot(this.goal.x - this.at.x, this.goal.z - this.at.z) < .25 || this.left < 0) { this.mode = 'rest'; this.left = 3 + this.random() * 5; } }
    else { this.speed = 0; this.turn *= .8; if (this.mode === 'show') { this.behaviorKey = 'display'; this.play('display', 3.4); if (this.t > 3.4) { this.mode = 'rest'; this.left = 3 + this.random() * 3; } } else { this.behaviorKey = 'rest'; this.play('rest', 9); if (this.left < 0) { const pick = this.wish === 'display' ? 'show' : this.wish === 'hop' ? 'hop' : choose(this.random, [[3, 'hop'], [2, 'show']]); this.wish = null; this.mode = pick; this.t = 0; if (pick === 'hop') { this.goal = unclaimed(this, () => mudRing(this.place, this.random, this.ring)); this.ring = this.goal.a; this.left = 7; } } } }
    this.at.y += (Math.max(groundAt(this.at.x, this.at.z), waterLevel(this.place.site) - .1) - this.at.y) * Math.min(1, dt * 8); this.settle(dt, near);
  }
}
export class Crab extends Creature {
  constructor(index, place, options) { super('fiddlercrab', index, { ...options, home: place.id }); this.place = place; this.random = randomFrom(options.seed * 83 + index * 419); const s = mudRing(place, this.random); this.at.set(s.x, groundAt(s.x, s.z), s.z); this.hole = { x: s.x, z: s.z }; this.heading = (this.random() - .5) * 1.4; this.mode = 'rest'; this.left = 2 + this.random() * 4; this.side = 1; this.behaviorKey = 'rest'; }
  update(dt, near) {
    this.left -= dt;
    if (this.mode === 'go') { // Sideways, claw or no claw in front.
      this.behaviorKey = 'scuttle'; const dx = this.goal.x - this.at.x, dz = this.goal.z - this.at.z, d = Math.hypot(dx, dz), aim = Math.atan2(dx, dz) - this.side * Math.PI / 2, off = wrapAngle(aim - this.heading); this.turn = clamp(off * 4, -3, 3); this.heading = wrapAngle(this.heading + this.turn * dt); const top = Math.abs(off) > .5 ? .1 : this.traits.walk; this.speed += clamp(Math.min(top, d * 3) - this.speed, -4 * dt, 4 * dt); const way = this.heading + this.side * Math.PI / 2; this.at.x += Math.sin(way) * this.speed * dt; this.at.z += Math.cos(way) * this.speed * dt; this.play('scuttle'); if (d < .08 || this.left < 0 || this.lost(dt, d > .2)) { this.mode = 'rest'; this.left = 2 + this.random() * 3; } }
    else { this.speed = Math.max(0, this.speed - dt * 5); this.turn = 0; if (this.mode === 'wave') { this.behaviorKey = 'wave'; this.play('wave', 7.75); if (this.t > 7.7) { this.mode = 'rest'; this.left = 2 + this.random() * 2; } } else { this.behaviorKey = Math.hypot(this.at.x - this.hole.x, this.at.z - this.hole.z) < 1.1 ? 'rest' : 'scuttle'; this.play('rest', 9); if (this.left < 0) { const pick = this.wish === 'wave' ? 'wave' : this.wish === 'scuttle' ? 'go' : choose(this.random, [[3, 'go'], [3, 'wave']]); this.wish = null; this.mode = pick; this.t = 0; if (pick === 'go') { this.left = 5; const home = Math.hypot(this.at.x - this.hole.x, this.at.z - this.hole.z) > .9 && this.random() < .7; if (home) { const a = this.random() * TAU; this.goal = { x: this.hole.x + Math.sin(a) * .62, z: this.hole.z + Math.cos(a) * .62 }; } else for (let i = 0; i < 20; i++) { const a = this.random() * TAU, r = .5 + this.random() * 1.6, x = this.hole.x + Math.sin(a) * r, z = this.hole.z + Math.cos(a) * r; if (this.place.open(x, z, .2, .7, true) && poolDistance(this.place.pools[0].raw, x - this.place.site.x, z - this.place.site.z) > -.3 && this.crowd.company.free(this, x, z)) { this.goal = { x, z }; break; } } this.goal ??= this.hole; this.side = this.random() < .5 ? 1 : -1; } } } }
    this.at.y += (groundAt(this.at.x, this.at.z) - this.at.y) * Math.min(1, dt * 8); this.settle(dt, near);
  }
}

// 綠蠵龜: grazes in the cove, comes ashore to nest after dark; later the hatchlings run for the sea.
export class Turtle extends Creature {
  constructor(index, place, options) { super('turtle', index, { ...options, home: place.id }); this.radius *= .74; /* the shell, without the flippers */ this.place = place; this.random = randomFrom(options.seed * 97 + index * 211); this.beat = this.random(); this.sole = this.animal.body.box.min.y * this.scale; this.swimAt = SEA - this.animal.body.box.max.y * this.scale * .80; const p = this.offshore(); this.at.set(p.x, this.swimAt, p.z); this.heading = this.random() * TAU; this.mode = 'swim'; this.goal = this.offshore(); this.left = 14 + this.random() * 16; this.behaviorKey = 'swim'; this.wet = true; }
  offshore() { return unclaimed(this, () => this.sea()); }
  shoal = (x, z) => landDistance(x, z) + 1.2;
  sea() { const { site } = this.place; for (let i = 0; i < 40; i++) { const x = site.x + (this.random() * 2 - 1) * 15, z = site.z + 13 + this.random() * 11, d = -landDistance(x, z); if (d > 2.2 && d < 15) return { x, z }; } return { x: site.x, z: site.z + 18 }; }
  update(dt, near) {
    const { at, place: { site } } = this; this.left -= dt; const night = this.crowd.time !== 'day';
    if (this.mode === 'swim') { this.behaviorKey = 'swim'; this.sought = (this.sought ?? 0) + dt; if (swimTo(this, dt, this.goal, this.traits.swim, .9, this.shoal) < 1.4 || this.sought > 30) { this.goal = this.offshore(); this.sought = 0; } at.y += (this.swimAt + Math.sin(this.beat * 1.7) * .05 - at.y) * Math.min(1, dt * 2); this.pitch *= 1 - Math.min(1, dt * 2); this.roll = -this.turn * .25; this.beat += dt * .55; this.play('swim', 9, { phase: this.beat }); if (this.left < 0) { if ((night || this.wish === 'nest') && !this.crowd.nest && !this.crowd.ashore) { this.wish = null; this.crowd.ashore = this; this.mode = 'in'; this.goal = { x: site.x + (this.random() - .5) * 9, z: site.z + 6.5 }; } else this.left = 8; } }
    else if (this.mode === 'in') { swimTo(this, dt, this.goal, this.traits.swim * .8, 1); this.beat += dt * .5; at.y = Math.max(this.swimAt, groundAt(at.x, at.z)); this.play('swim', 9, { phase: this.beat }); if (at.z < site.z + 9.2 || groundAt(at.x, at.z) > SEA - .12) { this.mode = 'crawl'; this.goal = { x: at.x + (this.random() - .5) * 1.5, z: site.z + .8 + this.random() * 1.2 }; } }
    else if (this.mode === 'crawl' || this.mode === 'back') { this.behaviorKey = groundAt(at.x, at.z) > SEA + .12 ? 'nest' : 'swim'; const off = wrapAngle(Math.atan2(this.goal.x - at.x, this.goal.z - at.z) - this.heading), u = this.beat % 1, heave = u > .12 && u < .60 ? .82 : .02; this.turn += (clamp(off * 1.2, -.55, .55) * (heave > .1 ? 1 : .2) - this.turn) * Math.min(1, dt * 4); this.heading = wrapAngle(this.heading + this.turn * dt); this.speed += (heave * (Math.abs(off) > .9 ? .35 : 1) - this.speed) * Math.min(1, dt * 7); at.x += Math.sin(this.heading) * this.speed * dt; at.z += Math.cos(this.heading) * this.speed * dt; const y = groundAt(at.x, at.z), ahead = groundAt(at.x + Math.sin(this.heading) * .8, at.z + Math.cos(this.heading) * .8); at.y += (Math.max(y - this.sole, this.swimAt) - at.y) * Math.min(1, dt * 7); this.pitch += (-Math.atan2(ahead - y, .8) - this.pitch) * Math.min(1, dt * 3); this.roll = 0; this.beat += dt * .62; this.play('crawl', 9, { phase: this.beat });
      if (this.mode === 'crawl' && at.z < this.goal.z + .3) { this.mode = 'nest'; this.still = true; this.restart('nest', 14); this.crowd.digNest({ x: at.x - Math.sin(this.heading) * (this.back * 1.28), z: at.z - Math.cos(this.heading) * (this.back * 1.28) }); } if (this.mode === 'back' && at.y < this.swimAt + .02) { this.mode = 'swim'; this.goal = this.offshore(); this.left = 40 + this.random() * 40; this.crowd.ashore = null; } }
    else if (this.mode === 'nest') { this.behaviorKey = 'nest'; this.speed = 0; this.turn = 0; this.play('nest', 14); if (this.t > 14) { this.crowd.layEggs(); this.still = false; this.mode = 'back'; this.goal = { x: at.x + (this.random() - .5) * 4, z: site.z + 14 }; } }
    this.settle(dt, near);
  }
}
// Freshly hatched turtles are dark above.
let dark = null; const HATCHLING = coat => { if (!dark) { dark = coat.clone(); dark.onBeforeCompile = coat.onBeforeCompile; dark.color.set('#6a727a'); } return dark; };
export class Hatchling extends Creature {
  constructor(index, place, nest, options) { super('turtle', index, { ...options, home: place.id }); this.key = `hatchling:${index}`; this.sole = this.animal.body.box.min.y * this.scale * .3; this.animal.mesh.material = HATCHLING(this.animal.mesh.material); this.scale *= .30; this.height *= .3; this.length *= .3; this.radius *= .3; this.place = place; this.random = randomFrom(options.seed + index * 77); const a = this.random() * TAU; this.at.set(nest.x + Math.cos(a) * .3, groundAt(nest.x, nest.z) - .2, nest.z + Math.sin(a) * .3); this.heading = (this.random() - .5) * 1.6; this.wait = index * .7 + this.random(); this.beat = this.random(); this.behaviorKey = 'hatch'; this.life = 0; this.lane = this.at.x + (this.random() - .5) * 5; }
  update(dt, near) {
    const { at } = this; this.life += dt; const ground = groundAt(at.x, at.z);
    if (this.life < this.wait + 1.6) { const up = clamp((this.life - this.wait) / 1.6, 0, 1); at.y = ground - .2 + (.2 - this.sole) * up; this.beat += dt * 1.2; this.pitch = -.35 * (1 - up); this.speed = 0; this.play('crawl', 9, { phase: this.beat }); }
    else { this.behaviorKey = 'rush'; const wet = at.y < SEA - .02 && ground < SEA, goalX = this.lane, off = wrapAngle(Math.atan2(goalX - at.x, 8) - this.heading); this.turn = clamp(off * 2, -1.6, 1.6); this.heading = wrapAngle(this.heading + this.turn * dt); const pace = wet ? 1.1 : .85; this.speed += (pace - this.speed) * Math.min(1, dt * 4); at.x += Math.sin(this.heading) * this.speed * dt; at.z += Math.cos(this.heading) * this.speed * dt; at.y += (Math.max(ground - this.sole, SEA - .10) - at.y) * Math.min(1, dt * 9); this.pitch *= .9; this.beat += dt * (wet ? 1.4 : 2.2); this.play(wet ? 'swim' : 'crawl', 9, { phase: this.beat }); if (-landDistance(at.x, at.z) > 5) this.fade -= dt * .5; if (this.fade <= 0) this.gone = true; }
    this.settle(dt, near);
  }
}

// 臺灣白海豚 and 抹香鯨: up for air, along, and down again; always nose first along the path.
export class Dolphin extends Creature {
  constructor(index, options) { super('dolphin', index, { ...options, home: 'estuary' }); this.site = SITES.estuary; this.random = randomFrom(options.seed * 41 + index * 509); const calf = index === 2 || index === 4, mother = calf ? index - 1 : index; this.phase = mother * .32 + (calf ? .06 : 0); this.beat = this.random(); this.angle = [0, -.62, -.65, -1.30, -1.33][index] ?? mother * -.6; this.off = [0, 3.0, 5.0, -3.0, -5.0][index] ?? 0; /* a lane for each group */ this.wide = .62; const p = this.track(this.angle); this.at.set(p.x, SEA - .7, p.z); this.heading = p.heading; this.behaviorKey = 'swim'; this.wet = true; this.clock = mother * .32 * 6 - (calf ? .35 : 0); }
  // A mother with her calf at her side.
  beside() { const partner = { 1: 2, 2: 1, 3: 4, 4: 3 }[this.index], o = partner && this.crowd.byKey(`dolphin:${partner}`); return !!o && Math.hypot(o.at.x - this.at.x, o.at.z - this.at.z) < 3.4; }
  track(a) { const { site, wide } = this, x = site.x + Math.cos(a) * site.rx * wide, z = site.z + Math.sin(a) * site.rz * wide, tx = -Math.sin(a) * site.rx, tz = Math.cos(a) * site.rz, l = Math.hypot(tx, tz); return { x: x + tz / l * this.off, z: z - tx / l * this.off, heading: Math.atan2(tx, tz), l: l * wide }; }
  update(dt, near) {
    this.clock += dt; const { at } = this, u = this.clock % 6.4, leaping = this.leapAt && this.clock > this.leapAt, pace = this.traits.swim;
    if (this.mode === 'spy') { // Straight up to look about.
      this.behaviorKey = 'spy'; this.spy += dt; const k = clamp(Math.min(this.spy / 1.1, (7 - this.spy) / 1.1), 0, 1), s = k * k * (3 - 2 * k); this.pitch = -Math.PI / 2 * s * .94; this.speed = Math.max(0, pace * (1 - s)); at.y = lerp(SEA - .8, SEA + .07, s) + Math.sin(this.spy * 2) * .07 * s; at.x += Math.sin(this.heading) * this.speed * dt; at.z += Math.cos(this.heading) * this.speed * dt; this.beat += dt * .7; this.play('spy', 7, { phase: this.beat }); if (this.spy > 7) { this.mode = null; this.rejoin = 1; } this.settle(dt, near); return; }
    // A calf goes by its mother: at her flank, a little behind, wherever she has been. Everyone else steers for a point further along their own lane.
    const calf = this.index === 2 || this.index === 4, mother = calf && this.crowd.byKey(`dolphin:${this.index - 1}`);
    if (mother) {
      this.clock += (mother.clock - .35 - this.clock) * Math.min(1, dt * .8); const side = this.off > 0 ? 2.0 : -2.0, wake = mother.wake ?? [], then = wake[Math.max(0, wake.length - 1 - Math.round(.5 / dt))] ?? { x: mother.at.x, z: mother.at.z, heading: mother.heading }, x = then.x + Math.cos(then.heading) * side, z = then.z - Math.sin(then.heading) * side, k = this.joined ? 1 : Math.min(1, dt * 2), was = { x: at.x, z: at.z };
      at.x += (x - at.x) * k; at.z += (z - at.z) * k; if (Math.hypot(x - at.x, z - at.z) < .1) this.joined = true; const swing = wrapAngle(then.heading - this.heading); this.turn = clamp(swing / dt, -.9, .9); this.heading = wrapAngle(this.heading + swing * k); this.speed = Math.min(pace * 1.5, Math.hypot(at.x - was.x, at.z - was.z) / dt);
    } else {
      const { site } = this, here = Math.atan2((at.z - site.z) / site.rz, (at.x - site.x) / site.rx), p = this.track(here + 3.4 / this.track(here).l), off = wrapAngle(Math.atan2(p.x - at.x, p.z - at.z) - this.heading); this.turn += (clamp(off * 1.6, -.9, .9) - this.turn) * Math.min(1, dt * 3); this.heading = wrapAngle(this.heading + this.turn * dt); this.speed += (pace * .8 - this.speed) * Math.min(1, dt * 1.5); at.x += Math.sin(this.heading) * this.speed * dt; at.z += Math.cos(this.heading) * this.speed * dt;
      const wake = this.wake ??= []; wake.push({ x: at.x, z: at.z, heading: this.heading }); if (wake.length > 90) wake.shift();
    }
    // The path in the water: a long shallow roll, or a leap clear of it.
    const high = leaping ? 2.1 : .60, long = leaping ? 1.6 : 3.4, start = leaping ? 2.2 : 1.6, k = (u - start) / long, up = v => v > 0 && v < 1 ? Math.sin(v * Math.PI) : 0, depth = leaping ? -.80 : -.66, y = depth + up(k) * (high - depth), dy = v => (up(v + .02) - up(v - .02)) / .04 * (high - depth) / long; at.y = SEA + y; const climb = k > -.12 && k < 1.12 ? Math.atan2(dy(k), Math.max(1, this.speed)) : 0; this.pitch += (-climb - this.pitch) * Math.min(1, dt * 9); this.roll = -this.turn * .4;
    const above = y > -.1; if (above !== this.above) { if (this.above !== undefined && (leaping || !above)) this.crowd.splash(at, SEA, leaping ? 2 : .7); if (above && !leaping) this.crowd.puff({ x: at.x + Math.sin(this.heading) * 1.1, y: SEA + 1.25, z: at.z + Math.cos(this.heading) * 1.1 }, .6, 0, this.heading); this.above = above; }
    this.behaviorKey = leaping && k > -.3 ? 'leap' : this.beside() ? 'calf' : 'swim'; if (leaping && u > 5.3) this.leapAt = null;
    if (u < dt * 1.5 && this.index === 0 | this.random() < .25) { const pick = this.wish === 'leap' ? 'leap' : this.wish === 'spy' ? 'spy' : choose(this.random, [[4, 'swim'], [2.2, 'leap'], [1.4, 'spy']]); this.wish = null; if (pick === 'leap') this.leapAt = this.clock + 1; else if (pick === 'spy' && this.index === 0) { this.mode = 'spy'; this.spy = 0; } }
    this.beat += dt * (.65 + this.speed * .14); this.play('swim', 9, { phase: this.beat, effort: leaping ? 1 : .55, arch: k > 0 && k < 1 ? Math.cos(k * Math.PI) * -.0 + (leaping ? 1.2 : .5) : 0 }); this.settle(dt, near);
  }
}
export class Whale extends Creature {
  constructor(index, options) { super('whale', index, { ...options, home: 'deep-water' }); this.site = SITES['deep-water']; this.random = randomFrom(options.seed * 59 + index * 811); this.angle = Math.PI + index * -1.26; this.wide = .66; this.off = [0, 2.2, -1.8, 1.4, -2.4][index] ?? 0; this.beat = this.random(); const p = Dolphin.prototype.track.call(this, this.angle); this.at.set(p.x, SEA - .3, p.z); this.heading = p.heading; this.stage = 'surface'; this.clock = index * 5; this.breaths = 0; this.behaviorKey = 'swim'; this.wet = true; }
  update(dt, near) {
    this.clock += dt; const { at } = this, pace = this.traits.swim, { site } = this, here = Math.atan2((at.z - site.z) / site.rz, (at.x - site.x) / site.rx), along = angle => Dolphin.prototype.track.call(this, angle), p = along(here + 7.5 / along(here).l), off = wrapAngle(Math.atan2(p.x - at.x, p.z - at.z) - this.heading); this.turn += (clamp(off * .9, -.28, .28) - this.turn) * Math.min(1, dt * 1.2); this.heading = wrapAngle(this.heading + this.turn * dt); this.here = here; const lead = this.crowd.byKey('whale:0'), late = this.index && lead?.here !== undefined ? wrapAngle(lead.here - 1.26 * this.index - here) : 0; this.speed += (pace * .85 * (1 + clamp(late * .7, -.35, .35)) - this.speed) * Math.min(1, dt * .6); at.x += Math.sin(this.heading) * this.speed * dt; at.z += Math.cos(this.heading) * this.speed * dt;
    const H = this.height, float = SEA - H * .34; let pitch = 0, y = float + Math.sin(this.clock * .8) * .08, effort = .5;
    if (this.stage === 'surface') { this.behaviorKey = this.blowing > 0 ? 'blow' : 'swim'; this.blowing = Math.max(0, (this.blowing ?? 0) - dt); if (this.clock > 6) { this.clock = 0; this.breaths++; this.blowing = 2.2; const f = this.front * .88; this.crowd.puff({ x: at.x + Math.sin(this.heading) * f + Math.cos(this.heading) * .3, y: SEA + 1.0, z: at.z + Math.cos(this.heading) * f - Math.sin(this.heading) * .3 }, 1.5, .85, this.heading); if (this.breaths > 3 + this.index || this.wish === 'dive') { this.wish = null; this.breaths = 0; this.stage = 'down'; } } }
    else if (this.stage === 'down') { // Head down, back arched, and last of all the flukes.
      this.behaviorKey = 'dive'; const k = clamp(this.clock / 5.2, 0, 1), s = k * k * (3 - 2 * k); pitch = 1.02 * Math.sin(Math.min(1, s * 1.25) * Math.PI * .5); y = float - s * s * this.length * .74 + Math.sin(Math.min(1, s * 1.6) * Math.PI) * .5; effort = .9; if (k >= 1) { this.stage = 'under'; this.clock = 0; this.crowd.splash({ x: at.x - Math.sin(this.heading) * this.back * .4, y: SEA, z: at.z - Math.cos(this.heading) * this.back * .4 }, SEA, 2.4); } }
    else if (this.stage === 'under') { this.behaviorKey = 'swim'; pitch = lerp(1.02, -.35, clamp(this.clock / 7, 0, 1)); y = float - this.length * .74; if (this.clock > 9) { this.stage = 'up'; this.clock = 0; } }
    else { const k = clamp(this.clock / 5, 0, 1), s = k * k * (3 - 2 * k); pitch = -.35 * (1 - s); y = float - this.length * .74 * (1 - s); if (k >= 1) { this.stage = 'surface'; this.clock = 4; } }
    at.y += (y - at.y) * Math.min(1, dt * 3); this.pitch += (pitch - this.pitch) * Math.min(1, dt * 2.2); this.roll = -this.turn * .5; this.beat += dt * (.28 + effort * .18); this.play('swim', 9, { phase: this.beat, effort, arch: this.stage === 'down' ? .9 : 0 }); this.settle(dt, near);
  }
}
void THREE; void steer;
