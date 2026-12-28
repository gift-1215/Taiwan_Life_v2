// Everything that flies. A flight is one smooth curve from here to there; the bird is always placed on the curve and
// always faces along it, so it cannot drift sideways or go backwards.
import { groundAt, randomFrom, surfaceAt, waterLevel, SEA } from '../world/geo.js';
import { ROOSTS } from '../world/flora.js';
import { gapOf, strip } from './company.js';
import { Creature, TAU, clamp, face, lerp, swerve, wrapAngle } from './body.js';

const ease = (v, a, b) => { const u = clamp((v - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
export class Flight {
  // `from` and `to`: {x, y, z, heading}. `clear`: how far to stay above the ground between.
  constructor(from, to, { pace, clear = 5.5, start = .35, end = .30 }) {
    const far = Math.max(.5, Math.hypot(to.x - from.x, to.z - from.z)), chord = Math.atan2(to.x - from.x, to.z - from.z), arm = Math.min(16, far * .38), h1 = to.heading ?? chord;
    const a = [from.x, from.z], b = [from.x + Math.sin(from.heading) * arm, from.z + Math.cos(from.heading) * arm], c = [to.x - Math.sin(h1) * arm, to.z - Math.cos(h1) * arm], d = [to.x, to.z], n = this.n = Math.max(20, Math.ceil(far * 1.1));
    const at = t => { const u = 1 - t; return [0, 1].map(k => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]); };
    this.points = Array.from({ length: n + 1 }, (_, i) => at(i / n)); this.run = [0]; for (let i = 1; i <= n; i++) this.run.push(this.run[i - 1] + Math.hypot(this.points[i][0] - this.points[i - 1][0], this.points[i][1] - this.points[i - 1][1]));
    this.length = this.run[n]; Object.assign(this, { pace, start, end, y0: from.y, y1: to.y, s: 0, i: 0, v: pace * start });
    const L = this.length; this.rise = Math.min(L * .42, 15); this.fall = Math.min(L * .46, 19);
    let top = Math.max(from.y, to.y) + Math.min(clear, L * .28); for (let i = 0; i <= n; i += 2) if (this.run[i] > this.rise * .7 && this.run[i] < L - this.fall * .7) top = Math.max(top, groundAt(...this.points[i]) + clear); this.top = top;
    // Over a summit on the way up or down: how much higher it has to be, spread out so it is one smooth bump.
    const need = this.points.map((p, i) => this.run[i] < 2.5 || this.run[i] > L - 2.5 ? 0 : Math.max(0, surfaceAt(...p) + 1.8 - this.plain(this.run[i]))); this.over = null;
    if (need.some(v => v > 0)) { const wide = need.map((_, i) => Math.max(...need.slice(Math.max(0, i - 5), i + 6))); this.over = wide.map((_, i) => { let sum = 0, w = 0; for (let k = -5; k <= 5; k++) { const g = 6 - Math.abs(k); sum += (wide[i + k] ?? 0) * g; w += g; } return sum / w; }); }
  }
  plain(s) { const { length: L } = this, up = ease(s, 0, this.rise), down = ease(s, L - this.fall, L); return lerp(lerp(this.y0, this.top, up), this.y1, down); }
  height(s) { const y = this.plain(s); if (!this.over) return y; const u = s / this.length * this.n, i = Math.min(this.n - 1, Math.floor(u)); return y + lerp(this.over[i], this.over[i + 1], u - i) * ease(s, 0, 3) * (1 - ease(s, this.length - 3, this.length)); }
  where(s) { while (this.i < this.n - 1 && this.run[this.i + 1] < s) this.i++; const a = this.points[this.i], b = this.points[this.i + 1], k = clamp((s - this.run[this.i]) / (this.run[this.i + 1] - this.run[this.i] || 1), 0, 1), h0 = Math.atan2(b[0] - a[0], b[1] - a[1]), c = this.points[Math.min(this.n, this.i + 2)], h1 = c === b ? h0 : Math.atan2(c[0] - b[0], c[1] - b[1]); return { x: lerp(a[0], b[0], k), z: lerp(a[1], b[1], k), heading: h0 + wrapAngle(h1 - h0) * k }; }
  // Moves the creature on; returns true once it is down.
  carry(c, dt) {
    const left = this.length - this.s, want = Math.min(this.pace, this.pace * this.start + this.s * .8 + .4, this.pace * this.end + left * .62); this.v += clamp(want - this.v, -this.pace * 1.6 * dt, this.pace * 1.4 * dt); const rise = (this.height(Math.min(this.length, this.s + .3)) - this.height(this.s)) / .3; this.s = Math.min(this.length, this.s + Math.max(.35, this.v) / Math.hypot(1, rise) * dt);
    const p = this.where(this.s), y = this.height(this.s), ahead = this.height(Math.min(this.length, this.s + .6)), swing = wrapAngle(p.heading - c.heading); c.at.set(p.x, y, p.z);
    c.heading = wrapAngle(c.heading + clamp(swing, -4.5 * dt, 4.5 * dt)); c.turn = lerp(c.turn, clamp(swing / dt, -2.2, 2.2), Math.min(1, dt * 6)); c.speed = this.v; c.climb = lerp(c.climb ?? 0, Math.atan2(ahead - y, .6), Math.min(1, dt * 6)); this.left = this.length - this.s;
    return this.s >= this.length - 1e-4;
  }
}

// Shared by all birds: getting up, flying and coming down.
export class Flyer extends Creature {
  // The outline counts the spread wings; folded, a bird is about half as wide.
  constructor(id, index, options) { super(id, index, options); if (id !== 'bat') this.radius *= .48; this.random = randomFrom((options.seed ?? 1) * 7727 + index * 131 + id.length * 53); this.climb = 0; this.beat = this.random(); this.flapping = 1; }
  // Turn towards the goal first, crouch, and go.
  leave(to, more = {}) { const chord = Math.atan2(to.x - this.at.x, to.z - this.at.z); this.going = { to, more, chord }; this.flight = null; }
  // Returns true while the bird is still turning or in the air.
  fly(dt, { flare = 3.4, glide = .28 } = {}) {
    if (!this.flight) {
      if (Math.abs(wrapAngle(this.going.chord - this.heading)) > .55 && !this.airborne) { this.passing = .3; face(this, dt, this.going.chord, 5); this.play(this.traits.gait === 'hop' ? 'hop' : 'walk'); return true; }
      this.flight = new Flight({ x: this.at.x, y: this.at.y, z: this.at.z, heading: this.heading }, this.going.to, { pace: this.traits.fly, ...this.going.more }); this.airborne = true; this.gliding = 0;
    }
    const done = this.flight.carry(this, dt), left = this.flight.left, near = ease(left, flare, .25), up = this.climb > .10;
    // Beats hard to climb and to land; glides in between now and then.
    this.gliding -= dt; if (this.gliding < -2.2 - this.random() * 1.5) this.gliding = .7 + this.random() * .9; const resting = this.gliding > 0 && !up && left > 7 ? glide : 1; this.flapping += (Math.max(near > .3 ? .9 : 0, resting) - this.flapping) * Math.min(1, dt * 5);
    this.beat += dt * (this.traits.beat ?? 2.5) * (up ? 1.12 : 1) * (this.flapping < .4 ? .35 : 1);
    this.pitch = lerp(this.pitch, -clamp(this.climb * .62, -.42, .50) * (1 - near), Math.min(1, dt * 7)); this.roll = lerp(this.roll, clamp(-this.turn * .42, -.55, .55) * (1 - near), Math.min(1, dt * 5));
    this.play('fly', 99, { phase: this.beat, flap: this.flapping, flare: near, legsAway: 1 - near * .6 });
    if (done) { this.airborne = false; this.flight = null; this.going = null; this.pitch = this.roll = this.climb = 0; this.speed = 0; this.turn = 0; this.play('stand', 4); return false; }
    return true;
  }
}

// 臺灣藍鵲, 帝雉, 五色鳥 and 大冠鷲 belong to no home. They cross the island as they like, land in any crown, on rocks
// and on the ground, and drop in where the player happens to be looking more often than anywhere else.
const LIVES = {
  magpie: { ground: .55, stay: [6, 12], on: [['peck', 4, 'walk'], ['hop', 4, 'walk'], ['call', 1.6, 'walk']], up: [['stand', 3, 'rest'], ['preen', 3, 'rest'], ['call', 2, 'rest'], ['sleep', 1, 'rest']], moves: [3, 6] },
  pheasant: { ground: 1, stay: [7, 13], on: [['walk', 7, 'walk'], ['peck', 5, 'peck'], ['preen', 1.4, 'rest'], ['sleep', 1, 'rest']], up: [['stand', 1, 'rest']], moves: [9, 15], far: 26 },
  barbet: { ground: .06, stay: [6, 11], on: [['hop', 3, 'rest'], ['preen', 1, 'rest']], up: [['call', 5, 'call'], ['peck', 2.6, 'fruit'], ['preen', 2, 'rest'], ['stand', 2, 'rest']], moves: [3, 5] },
  eagle: { ground: 0, stay: [8, 14], on: [['stand', 1, 'perch']], up: [['stand', 4, 'perch'], ['stretch', 3, 'stretch'], ['preen', 2, 'perch'], ['call', 1.4, 'perch']], moves: [2, 4] },
};
export class IslandBird extends Flyer {
  constructor(id, index, crowd, options) {
    super(id, index, options); this.crowd = crowd; this.life = LIVES[id]; this.free = true; this.home = null; this.key = `${id}:${index}`;
    const spot = crowd.landing(this, { ground: this.random() < this.life.ground }) ?? { x: 0, y: 8, z: 0 }; this.at.set(spot.x, spot.y, spot.z); this.spot = spot; this.heading = this.random() * TAU; this.todo = 2 + Math.floor(this.random() * 3); this.stay(true);
  }
  // On its way from somewhere off the island.
  comeIn(from, to) { this.at.set(from.x, from.y, from.z); this.heading = Math.atan2(to.x - from.x, to.z - from.z); this.airborne = true; this.speed = this.traits.fly; this.behaviorKey = this.id === 'eagle' ? 'soar' : 'fly'; this.wish = { barbet: 'fruit', pheasant: 'peck' }[this.id] ?? null; this.spot = to; this.mode = 'fly'; this.flight = null; this.going = { to: { ...to }, more: { clear: 6, start: .95 }, chord: this.heading }; this.settle(0, true); }
  // Another of the flock close by on the ground: now and then the two turn to each other and argue.
  quarrel() {
    if (this.id !== 'magpie' || !this.spot.ground || this.wish !== 'squabble' && this.random() > .4) return false;
    const other = this.crowd.all.find(o => o.id === 'magpie' && o !== this && ['do', 'roam'].includes(o.mode) && o.spot.ground && Math.hypot(o.at.x - this.at.x, o.at.z - this.at.z) < 7); if (!other) return false;
    const time = 4 + this.random() * 3; for (const [a, b] of [[this, other], [other, this]]) { a.mode = 'quarrel'; a.rival = b; a.left = time; a.behaviorKey = 'squabble'; a.wish = null; a.close = false; } return true;
  }
  argue(dt) {
    const { rival } = this, dx = rival.at.x - this.at.x, dz = rival.at.z - this.at.z, d = Math.hypot(dx, dz), off = wrapAngle(Math.atan2(dx, dz) - this.heading), far = gapOf(strip(this), strip(rival)).gap > .17; if (rival.mode !== 'quarrel') { this.done(); return; }
    if (!far && Math.abs(off) < .3 && !this.close) { this.close = true; this.restart('squabble', this.left = Math.max(this.left, 3.5)); }
    this.turn += (clamp(off * 3.4, -3, 3) - this.turn) * Math.min(1, dt * 8); this.heading = wrapAngle(this.heading + this.turn * dt); this.speed += clamp((far && Math.abs(off) < .9 ? this.traits.run : 0) - this.speed, -4 * dt, 3 * dt); this.at.x += Math.sin(this.heading) * this.speed * dt; this.at.z += Math.cos(this.heading) * this.speed * dt; this.at.y += (groundAt(this.at.x, this.at.z) - this.at.y) * Math.min(1, dt * 12);
    if (!this.close) { this.play(this.speed > .12 ? 'hop' : 'stand'); if (this.left < -3 || this.lost(dt, true)) this.done(); } else if (this.left < 0) this.done();
  }
  stay(first = false) {
    if (!first && this.quarrel()) return;
    const fruit = this.spot.fruit !== false, list = this.spot.ground ? this.life.on : this.life.up.filter(([, , show]) => show !== 'fruit' || fruit).map(([act, w, show]) => [act, show === 'fruit' ? w * 2 : w, show]), wish = this.wish && list.some(([, , show]) => show === this.wish) ? this.wish : null; let pick = this.random() * list.reduce((s, [, w, show]) => s + w * (wish && show === wish ? 12 : 1), 0); const [act, , show] = list.find(([, w, s]) => (pick -= w * (wish && s === wish ? 12 : 1)) <= 0) ?? list[0], [a, b] = this.life.stay;
    if (wish) this.wish = null; this.behaviorKey = show; this.mode = act === 'hop' || act === 'walk' ? 'roam' : 'do'; this.left = (a + this.random() * (b - a)) * (first ? .5 : 1); if (this.mode === 'roam') this.goal = this.crowd.stroll(this); else this.restart(act, this.left);
  }
  // The rest of the flock follows whoever leaves first.
  depart(to, wait = 0) { this.next = to; this.wait = wait; this.mode = 'wait'; }
  go() { const to = this.next; this.next = null; this.leave({ ...to, heading: to.heading ?? undefined }, { clear: 5 + this.random() * 2.5 }); this.spot = to; this.mode = 'fly'; this.lift = 0; }
  update(dt, near) {
    this.left -= dt;
    if (this.mode === 'fly') { const up = this.fly(dt); if (this.airborne) this.behaviorKey = this.id === 'eagle' ? 'soar' : 'fly'; if (!up) { this.landed?.(); this.landed = null; this.at.y = this.spot.y; this.todo = this.life.moves[0] + Math.floor(this.random() * (this.life.moves[1] - this.life.moves[0] + 1)); this.stay(); } this.settle(dt, near); return; }
    if (this.mode === 'soar') { this.soar(dt); this.settle(dt, near); return; }
    if (this.mode === 'wait') { this.wait -= dt; this.speed = 0; this.play('stand'); if (this.wait <= 0) this.go(); this.settle(dt, near); return; }
    if (this.mode === 'quarrel') { this.argue(dt); this.settle(dt, near); return; }
    if (this.mode === 'roam') {
      const dx = this.goal.x - this.at.x, dz = this.goal.z - this.at.z, d = Math.hypot(dx, dz), hop = this.traits.gait === 'hop', off = wrapAngle(Math.atan2(dx, dz) - this.heading); this.turn += (clamp(off * 3.4, -3, 3) - this.turn) * Math.min(1, dt * 8); this.heading = wrapAngle(this.heading + this.turn * dt);
      if (this.hold > 0) this.hold -= dt; const top = d < .15 || this.hold > 0 ? 0 : this.traits.walk * (Math.abs(off) > .9 ? .15 : 1); this.speed += clamp(top - this.speed, -3 * dt, 2.4 * dt); this.at.x += Math.sin(this.heading) * this.speed * dt; this.at.z += Math.cos(this.heading) * this.speed * dt; this.at.y += (groundAt(this.at.x, this.at.z) - this.at.y) * Math.min(1, dt * 12); this.play(this.speed > .05 ? (hop ? 'hop' : 'walk') : 'stand');
      if (d < .2 || this.left < 0 || this.lost(dt, true)) { this.speed = Math.min(this.speed, .1); this.done(); }
    } else {
      this.speed = Math.max(0, this.speed - dt * 3); this.turn *= .85; if (this.left < 0) this.done();
      // Too close to somebody on the ground: hop aside.
      else if (this.spot?.ground && (this.crowded = (this.crowded ?? 1) - dt) < 0) { this.crowded = 1.2; if (!this.crowd.company.free(this, this.at.x, this.at.z, this.heading, -.08)) { this.goal = this.crowd.stroll(this); this.mode = 'roam'; this.left = 4; this.behaviorKey = 'walk'; } }
    }
    this.settle(dt, near);
  }
  done() {
    if (this.wish === (this.id === 'eagle' ? 'soar' : 'fly')) this.todo = 0;
    if (--this.todo > 0 && !(this.mode === 'roam' && this.random() < .1)) { this.stay(); return; }
    if (this.wish !== 'fruit') this.wish = null; if (this.id === 'eagle') { this.rise(); return; } this.crowd.moveOn(this);
  }
  // 大冠鷲 circles on rising air with hardly a beat.
  rise() { const c = this.crowd.sky(this); this.mode = 'soar'; this.airborne = true; this.circle = { ...c, way: this.random() < .5 ? 1 : -1, r: 9 + this.random() * 4 }; this.left = 34 + this.random() * 26; this.behaviorKey = 'soar'; this.speed = Math.max(this.speed, 1.2); }
  soar(dt) {
    const { circle, at } = this, dx = at.x - circle.x, dz = at.z - circle.z, d = Math.hypot(dx, dz) || 1, out = Math.atan2(dx, dz), pull = clamp((d - circle.r) / circle.r, -1, 1.2), want = out + circle.way * (Math.PI / 2 + pull * 1.15), off = wrapAngle(want - this.heading), low = Math.max(circle.y, surfaceAt(at.x + Math.sin(this.heading) * 7, at.z + Math.cos(this.heading) * 7) + 4) - at.y;
    this.turn += (clamp(off * 1.5, -.95, .95) - this.turn) * Math.min(1, dt * 2.6); this.heading = wrapAngle(this.heading + this.turn * dt); this.speed += (this.traits.fly - this.speed) * Math.min(1, dt * 1.1); at.x += Math.sin(this.heading) * this.speed * dt; at.z += Math.cos(this.heading) * this.speed * dt;
    const lift = clamp(low * .35, -1.0, 2.3); this.climb += (lift - this.climb) * Math.min(1, dt * 1.6); at.y += this.climb * dt; const floor = surfaceAt(at.x, at.z) + .6; if (at.y < floor) at.y += Math.min(floor - at.y, 4 * dt);
    const hard = low > 2.5 ? 1 : 0; this.flapping += (hard - this.flapping) * Math.min(1, dt * 2.2); this.beat += dt * this.traits.beat * (this.flapping > .1 ? 1 : .2); this.pitch = lerp(this.pitch, -clamp(this.climb / this.speed * .6, -.3, .45), Math.min(1, dt * 4)); this.roll = lerp(this.roll, clamp(-this.turn * .52, -.5, .5), Math.min(1, dt * 2.5));
    this.play('fly', 99, { phase: this.beat, flap: this.flapping, flare: 0, legsAway: 1 });
    // Leaves the circle where it points towards the perch, so the way down starts with no sharp turn.
    if (this.left < 0 || this.wish && this.wish !== 'soar') { this.aim ??= this.crowd.landing(this, { ground: false, far: 60 }); const { aim } = this; if (!aim) { this.left = 8; return; } if (this.left < -14) { this.aim = null; this.left = 0; return; } if (Math.hypot(aim.x - at.x, aim.z - at.z) < 12 || Math.abs(wrapAngle(Math.atan2(aim.x - at.x, aim.z - at.z) - this.heading)) > .7) return; this.aim = null; this.spot = aim; this.going = { to: { ...aim }, more: { clear: 6, start: .9 } }; this.mode = 'fly'; this.flight = null; }
  }
}

// 黑面琵鷺: wades the lagoon in a loose line, sweeping its open bill, rests on the bank on one leg, and now and
// then the whole flock takes a turn round the lagoon and comes down again.
const WADING = [['sweep', 5, 'sweep', [9, 14]], ['walk', 2.4, 'wade', [7, 10]], ['one-leg', 1.8, 'one-leg', [9, 14]], ['sleep', 1.5, 'sleep', [10, 15]], ['preen', 1.6, 'preen', [6, 9]], ['bathe', 1.4, 'bathe', [7, 9]], ['stretch', 1.3, 'stretch', [4, 5]]];
export class Spoonbill extends Flyer {
  constructor(index, place, options) {
    super('spoonbill', index, { ...options, home: place.id }); this.place = place; this.pool = place.pools[0]; const s = this.water(); this.at.set(s.x, groundAt(s.x, s.z), s.z); this.heading = this.random() * TAU; this.mode = 'do'; this.left = 1 + this.random() * 3; this.behaviorKey = 'wade'; this.play('stand');
  }
  // A place to stand: in the shallows, or on the bank to rest.
  water(bank = false) { const { pool, random } = this; for (let i = 0; i < 40; i++) { const a = random() * TAU, k = bank ? 1.06 + random() * .1 : .25 + random() * .6, x = pool.x + Math.cos(a) * pool.rx * k, z = pool.z + Math.sin(a) * pool.rz * k; if (this.place.open(x, z, .5, 1.0, true) && !(this.crowd?.near(this) ?? []).some(o => o !== this && Math.hypot((o.spotTo ?? o.at).x - x, (o.spotTo ?? o.at).z - z) < 2.5) && (!this.crowd || this.crowd.company.free(this, x, z))) return { x, z }; } return { x: pool.x + (random() - .5) * pool.rx, z: pool.z + (random() - .5) * pool.rz * .8 }; }
  choose() {
    const list = WADING, wish = this.wish; this.wish = null;
    if (wish === 'fly' || !wish && this.index === 0 && this.random() < .14) { this.crowd.lap(this); return; }
    let pick = this.random() * list.reduce((s, [, w]) => s + w, 0); const [act, , show, [a, b]] = list.find(e => e[2] === wish) ?? list.find(([, w]) => (pick -= w) <= 0) ?? list[0]; this.left = a + this.random() * (b - a); this.behaviorKey = show; this.then = null;
    if (act === 'sweep' || act === 'walk') { this.mode = 'wade'; this.how = act; this.goal = this.water(); this.spotTo = this.goal; }
    else { this.mode = 'wade'; this.how = 'walk'; const bank = act === 'one-leg' || act === 'sleep' ? this.random() < .5 : false; this.goal = act === 'bathe' ? this.water() : bank ? this.water(true) : { x: this.at.x, z: this.at.z }; this.spotTo = this.goal; this.then = { act: { 'one-leg': 'oneLeg' }[act] ?? act, T: this.left, show }; this.behaviorKey = 'wade'; this.left = 12; }
  }
  update(dt, near) {
    this.left -= dt; const { at } = this;
    if (this.mode === 'air') { this.air(dt); this.settle(dt, near); return; }
    if (this.mode === 'fly') { if (!this.fly(dt, { flare: 4.2, glide: .12 })) { this.mode = 'do'; this.left = 1.5; this.behaviorKey = 'wade'; if (groundAt(at.x, at.z) < waterLevel(this.place.site) - .05) this.crowd.splash(at, waterLevel(this.place.site), .55); } this.settle(dt, near); return; }
    if (this.mode === 'wait') { this.wait -= dt; this.speed = 0; this.play('stand'); if (this.wait <= 0) { this.mode = 'air'; this.airborne = true; this.speed = 1.6; this.climb = 0; this.behaviorKey = 'fly'; this.airTime = 0; } this.settle(dt, near); return; }
    if (this.mode === 'wade') {
      const dx = this.goal.x - at.x, dz = this.goal.z - at.z, d = Math.hypot(dx, dz), off = wrapAngle(Math.atan2(dx, dz) - this.heading + (d < .8 ? 0 : swerve(this, this.crowd.company.round(this)))); this.turn += ((d < .25 ? 0 : clamp(off * 2, -1.3, 1.3)) - this.turn) * Math.min(1, dt * 6); this.heading = wrapAngle(this.heading + this.turn * dt); if (this.hold > 0) this.hold -= dt; const top = d < .25 || this.hold > 0 ? 0 : this.traits.walk * (this.how === 'sweep' ? .72 : 1.15) * (Math.abs(off) > .9 ? .2 : 1); this.speed += clamp(top - this.speed, -1.6 * dt, 1.1 * dt); at.x += Math.sin(this.heading) * this.speed * dt; at.z += Math.cos(this.heading) * this.speed * dt;
      if (this.lost(dt, d >= .3)) { this.goal = this.then && d < 2.5 ? { x: at.x, z: at.z } : this.water(); this.spotTo = this.goal; }
      this.play(this.how === 'sweep' ? 'sweep' : this.speed > .06 ? 'walk' : 'stand');
      if (d < .3 && this.speed < .08) { if (this.then) { this.mode = 'do'; const { act, T, show } = this.then; this.restart(act, T); this.left = T; this.behaviorKey = show; } else if (this.left > 2) { this.goal = this.water(); this.spotTo = this.goal; } } if (this.left < 0) { if (this.how === 'sweep' && !this.then) { this.mode = 'do'; this.restart('swallow', 2.2); this.left = 2.2; } else if (!this.then) this.choose(); else { this.goal = { x: at.x, z: at.z }; this.left = 3; } }
    } else { this.speed = Math.max(0, this.speed - dt); this.turn *= .85; if (this.act === 'bathe' && this.random() < dt * 3.2) this.crowd.splash({ x: at.x + (this.random() - .5) * 1.1, z: at.z + (this.random() - .5) * 1.1 }, waterLevel(this.place.site), .35); if (this.left < 0) this.choose(); else if ((this.crowded = (this.crowded ?? 1) - dt) < 0) { this.crowded = 1.2; if (!this.crowd.company.free(this, at.x, at.z, this.heading, -.08)) { this.mode = 'wade'; this.how = 'walk'; this.then = null; this.goal = this.spotTo = this.water(); this.left = 9; this.behaviorKey = 'wade'; } } }
    at.y += (groundAt(at.x, at.z) - at.y) * Math.min(1, dt * 9); this.settle(dt, near);
  }
  // Round the lagoon in the air: each bird holds its own place in the circle.
  air(dt) {
    const { at, pool } = this, R = 13 + this.index * .9, dx = at.x - pool.x, dz = at.z - pool.z, d = Math.hypot(dx, dz) || 1, out = Math.atan2(dx, dz), pull = clamp((d - R) / R, -1, 1.2), off = wrapAngle(out + Math.PI / 2 + pull * 1.15 - this.heading), high = this.place.site.floor + 8.5 + this.index * .45; this.airTime += dt;
    this.turn += (clamp(off * 1.7, -1.1, 1.1) - this.turn) * Math.min(1, dt * 3); this.heading = wrapAngle(this.heading + this.turn * dt); this.speed += (this.traits.fly - this.speed) * Math.min(1, dt * 1.0); at.x += Math.sin(this.heading) * this.speed * dt; at.z += Math.cos(this.heading) * this.speed * dt; this.climb += (clamp((high - at.y) * .7, -1.2, 2.6) - this.climb) * Math.min(1, dt * 2.2); at.y += this.climb * dt;
    this.flapping = high - at.y > .8 ? 1 : .72; this.beat += dt * this.traits.beat; this.pitch = lerp(this.pitch, -clamp(this.climb / Math.max(1.5, this.speed) * .6, -.3, .45), Math.min(1, dt * 5)); this.roll = lerp(this.roll, clamp(-this.turn * .40, -.4, .4), Math.min(1, dt * 3)); this.play('fly', 99, { phase: this.beat, flap: this.flapping, flare: 0, legsAway: 1 });
    if (this.airTime > 15 + this.index * 1.1) { const s = this.water(); this.spotTo = s; this.going = { to: { x: s.x, y: groundAt(s.x, s.z), z: s.z, heading: undefined }, more: { clear: 3, start: .95, end: .24 } }; this.flight = null; this.mode = 'fly'; }
  }
}

// 臺灣狐蝠: hangs in the figs by day wrapped in its wings, feeds and flies between the trees after dusk.
export class Bat extends Flyer {
  constructor(index, place, options) {
    super('bat', index, { ...options, home: place.id }); this.place = place; const figs = place.thing('fig'); this.perches = figs.flatMap(({ x, z, size, turn }, n) => ROOSTS.map(([a, y, b]) => ({ x: x + (Math.cos(turn) * a + Math.sin(turn) * b) * size, y: groundAt(x, z) + y * size, z: z + (-Math.sin(turn) * a + Math.cos(turn) * b) * size, n }))).filter(p => p.z > figs[p.n].z - .2);
    this.hangAt(this.perches[[2, 7, 4, 8, 3][index] ?? index % this.perches.length] ?? this.perches[0]); this.heading = (this.random() - .5) * 1.2; this.mode = 'hang'; this.left = 3 + this.random() * 8; this.behaviorKey = 'rest'; this.play('hang', 20);
  }
  // The feet hold the branch; the body hangs below it.
  hangAt(p) { this.perch = p; this.at.set(p.x, p.y - .05 * this.scale, p.z); }
  free() { const taken = (this.crowd?.near(this) ?? []).filter(o => o !== this).map(o => o.perch), list = this.perches.filter(p => taken.every(o => Math.hypot(o.x - p.x, o.z - p.z) > 2.05)); return list[Math.floor(this.random() * list.length)] ?? this.perch; }
  update(dt, near) {
    this.left -= dt; const night = this.crowd.time !== 'day', { at } = this;
    if (this.mode === 'fly') {
      this.airTime += dt; const { place } = this, { site } = place;
      if (!this.flight && !this.going) { // Circles above the trees first.
        const dx = at.x - site.x, dz = at.z - site.z - 2, d = Math.hypot(dx, dz) || 1, R = 10 + this.index, off = wrapAngle(Math.atan2(dx, dz) + this.way * (Math.PI / 2 + clamp((d - R) / R, -1, 1.2) * 1.1) - this.heading), high = site.floor + 7.8 + this.index * .7; this.turn += (clamp(off * 1.8, -1.4, 1.4) - this.turn) * Math.min(1, dt * 3.5); this.heading = wrapAngle(this.heading + this.turn * dt); this.speed += (this.traits.fly - this.speed) * Math.min(1, dt * 1.4); at.x += Math.sin(this.heading) * this.speed * dt; at.z += Math.cos(this.heading) * this.speed * dt; this.climb += (clamp((high - at.y) * .8, -1.4, 2.4) - this.climb) * Math.min(1, dt * 2.5); at.y += this.climb * dt; this.beat += dt * this.traits.beat; this.pitch = lerp(this.pitch, -clamp(this.climb / Math.max(1.4, this.speed) * .6, -.4, .5), Math.min(1, dt * 5)); this.roll = lerp(this.roll, clamp(-this.turn * .35, -.45, .45), Math.min(1, dt * 4)); this.play('fly', 99, { phase: this.beat, flap: 1 });
        if (this.airTime > 9 + this.index * 2) { const p = this.free(); this.perch = p; this.going = { to: { x: p.x, y: p.y - .05 * this.scale, z: p.z, heading: undefined }, more: { clear: 2.4, start: .95, end: .22 } }; }
      } else if (!this.fly(dt, { flare: .01, glide: 1 })) { this.hangAt(this.perch); this.heading = wrapAngle(this.heading); this.mode = 'hang'; this.left = 6 + this.random() * 6; this.behaviorKey = 'rest'; this.play('hang', 20); }
    } else {
      this.speed = 0; this.turn = 0; this.pitch = this.roll = 0;
      if (this.left < 0) {
        const wish = this.wish; this.wish = null; const pick = wish ?? (() => { let r = this.random() * (night ? 7 : 4.6); for (const [k, w] of [['rest', 2.4], ['stretch', 1.4], ['feed', night ? 1.8 : .8], ['fly', 1.4]]) if ((r -= w) <= 0) return k; return 'rest'; })();
        if (pick === 'fly') { this.mode = 'fly'; this.way = this.random() < .5 ? 1 : -1; this.airTime = 0; this.going = null; this.flight = null; this.airborne = true; this.speed = .9; this.climb = -.5; this.behaviorKey = 'fly'; } else { const [act, T] = { rest: ['hang', 10], stretch: ['stretch', 5.5], feed: ['feed', 9] }[pick] ?? ['hang', 8]; this.behaviorKey = pick; this.left = T; this.restart(act, T); }
      }
    }
    this.settle(dt, near);
  }
}
void SEA;
