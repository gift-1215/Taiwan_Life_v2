// The daily lives of everything that walks: what it likes to do, where, and how it gets there.
import { getTrails, groundAt, polygonDistance } from '../world/geo.js';
import { world } from '../world/land.js';
import { randomFrom } from '../world/geo.js';
import { Creature, TAU, clamp, face, steer, wrapAngle } from './body.js';
import { reach } from './company.js';
import { AntHole } from './props.js';

// Each habit is a list of steps. `go` finds a spot, `act` plays an action there. `show` names what a photograph
// of it records. Weights say how often a habit is chosen; `when` limits it to a time of day.
const stay = (act, T, show, more = {}) => ({ act, T, show, ...more });
const wander = (w = 5, show = 'walk') => ({ w: w * .55, steps: [{ go: 'any', show }, stay('stand', [1.2, 3], show)] });
const graze = (w = 4, show = 'graze') => ({ w, steps: [{ go: 'any', show: 'walk' }, stay('graze', [5, 8], show)] });
const nap = (act, w = 1.6, more = {}) => ({ w, calm: true, steps: [{ go: 'any', wide: true, show: 'walk' }, stay(act, [12, 20], 'rest', more)] });
const sip = (w = 1.8, show = 'drink') => ({ w, need: 'water', steps: [{ go: 'bank', show: 'walk' }, { turn: true }, stay('drink', [6, 9], show)] });
const at = (kinds, gap, act, T, show, w, more = {}) => ({ w, need: kinds, steps: [{ go: 'beside', kinds, gap, show: 'walk', ...more.go }, { turn: true }, stay(act, T, show, { ...more.act, ...(more.go?.nose ? { nose: more.go.nose } : {}) })] });

const HABITS = {
  muntjac: [wander(), graze(3, 'walk'), nap('sleep'), at(['camphor'], .95, 'rub', [5, 7], 'mark', 2, { go: { sides: [1.05, 1.7] } }), sip(2), { w: 1, steps: [stay('alert', [2, 3], 'walk'), { go: 'any', run: true, show: 'walk' }] }],
  sika: [wander(4), graze(5), nap('lie'), { ...at(['rubtree'], .95, 'rub', [5, 7], 'rub', 4.2, { go: { sides: [1.05, 1.7] } }), male: true }, sip(1.6, 'walk'), { w: 1.6, steps: [stay('alert', [2.4, 3.4], 'alert'), { go: 'any', run: true, show: 'walk' }, stay('alert', [1.5, 2.5], 'alert')] }],
  sambar: [wander(4), graze(4), nap('lie'), { w: 2.4, steps: [{ go: 'mud', show: 'walk' }, stay('wallow', [9, 12], 'mud')] }, sip(2), { w: 1.4, steps: [stay('alert', [2.5, 3.5], 'walk'), { go: 'any', run: true, show: 'walk' }] }],
  serow: [wander(4), graze(3), nap('lie'), at(['marble'], .75, 'rub', [5, 7], 'mark', 2, { go: { sides: [1.05, 1.7] } }), { w: 3, need: ['marble'], steps: [{ go: 'any', show: 'walk' }, { go: 'perch', kinds: ['marble'], show: 'walk' }, stay('alert', [8, 12], 'climb', { keep: true }), { go: 'down' }] }],
  boar: [wander(4), { w: 5, steps: [{ go: 'any', show: 'walk' }, stay('root', [6, 10], 'root')] }, nap('lie'), { w: 2.4, steps: [{ go: 'mud', show: 'walk' }, stay('wallow', [9, 13], 'mud')] }, sip(1, 'walk')],
  bear: [wander(5), nap('sit', 2.2), { w: 2, steps: [{ go: 'any', show: 'walk' }, stay('rear', [6, 8], 'stand')] }, at(['beetree'], .55, 'reachUp', [8, 11], 'honey', 1.8, { go: { sides: [1.3, 1.62] } }), sip(1.4, 'walk')],
  leopardcat: [wander(4), nap('sleep'), { w: 1.4, steps: [stay('sit', [2.5, 3.5], 'walk'), stay('lick', [5, 7], 'walk')] }, { w: 2.6, steps: [{ go: 'any', creep: true, show: 'stalk' }, stay('sit', [1.6, 2.4], 'stalk')] }, { w: 1.8, hunt: true, steps: [{ go: 'any', show: 'walk' }, { prey: true, go: 'prey', creep: true, show: 'stalk' }, { turn: true }, stay('pounce', [2.2, 2.4], 'hunt', { spring: 1.5 }), stay('sit', [2, 3], 'walk')] }],
  civet: [wander(5), nap('sleep'), { w: 2.6, steps: [{ go: 'any', show: 'walk' }, stay('sniffUp', [4, 6], 'sniff')] }, at(['fig', 'berry'], .8, 'nibble', [7, 10], 'fruit', 2)],
  hare: [wander(5), nap('sleep'), { w: 2.4, steps: [{ go: 'any', show: 'walk' }, stay('groom', [5, 7], 'groom')] }, { w: 1.8, need: ['form'], steps: [{ go: 'inside', kinds: ['form'], show: 'walk' }, { turn: true }, stay('lie', [9, 14], 'shelter')] }, { w: 1.4, steps: [stay('alert', [1.6, 2.4], 'walk'), { go: 'any', run: true, show: 'walk' }] }],
  pangolin: [wander(5), nap('curl', 1.8), at(['anthill'], .62, 'forage', [13, 17], 'dig', 2.6, { go: { nose: AntHole.edge } }), at(['mound'], .2, 'dig', [6, 9], 'den', 1.8, { go: { mouth: true } }), { w: 1.4, steps: [stay('rear', [3, 4], 'walk')] }],
  marten: [wander(4), nap('lie', 1.2), { w: 3, steps: [{ go: 'any', show: 'walk' }, stay('sniffDown', [4, 6], 'track'), { go: 'any', show: 'walk', run: true }, stay('sniffDown', [3, 4], 'track')] }, { w: 2, steps: [{ go: 'any', show: 'walk' }, stay('rear', [3.4, 4.6], 'look')] }, { w: 2.4, need: 'friend', steps: [{ go: 'friend', run: true, show: 'chase' }, { go: 'any', run: true, show: 'chase' }, { go: 'any', run: true, show: 'chase' }] }],
  macaque: [wander(4), nap('sit', 2.4), { w: 3, steps: [{ go: 'any', show: 'walk' }, stay('nibble', [7, 10], 'fruit')] }, { w: 3.4, need: 'friend', steps: [{ go: 'friend', gap: .62, show: 'walk' }, { turn: 'friend' }, stay('pick', [10, 14], 'groom')] }, { w: 1.6, need: ['coralrock'], steps: [{ go: 'perch', kinds: ['coralrock'], show: 'walk' }, stay('sit', [8, 12], 'climb', { keep: true }), { go: 'down' }] }],
  squirrel: [wander(3), { w: 3, steps: [{ go: 'any', show: 'walk' }, stay('nibble', [7, 10], 'nibble')] }, { w: 5, steps: [{ go: 'trunk', show: 'walk' }, { turn: true }, { climb: true, show: 'climb' }, stay('alert', [2, 4], 'climb', { keep: true }), { glide: true, show: 'glide' }] }, { w: 1.6, steps: [{ go: 'trunk', show: 'walk' }, { turn: true }, { climb: true, show: 'climb' }, stay('sleep', [10, 15], 'rest', { keep: true }), { glide: true, show: 'glide' }] }],
  pheasant: [wander(6), { w: 4, steps: [{ go: 'any', show: 'walk' }, stay('peck', [5, 8], 'peck')] }, nap('sleep', 1)],
};
const GREET = { muntjac: 'sniffUp', sika: 'sniffUp', sambar: 'sniffUp', serow: 'alert', boar: 'sniffDown', bear: 'sit', leopardcat: 'sit', civet: 'sniffUp', hare: 'alert', pangolin: 'rear', marten: 'rear', macaque: 'sit', squirrel: 'nibble' };
// How high the standing place on each rock is.
const TOP = { marble: 2.58, coralrock: 1.50 };
const TIMID = { bear: .95, boar: 1, sambar: 1.05 };

export class Walker extends Creature {
  constructor(id, index, place, options) {
    super(id, index, { ...options, home: place.id }); this.place = place; this.host = place.id; this.random = randomFrom((options.seed ?? 1) * 7919 + index * 101 + id.length * 37); this.gait = { rate: this.length > 2.4 ? 1.75 : 2.6, walk: this.traits.walk * (this.animal.cast.young ? .92 : 1), run: this.traits.run };
    const s = place.spot(this.random, { room: this.radius + .4, wade: false }); this.at.set(s.x, groundAt(s.x, s.z), s.z); this.heading = (this.random() - .5) * 2.4; this.plan(true);
  }
  tell(show) { this.behaviorKey = show ?? this.behaviorKey; }
  plan(first = false) {
    const { crowd } = this, night = crowd?.time === 'night' || crowd?.time === 'dawn';
    if (first) { this.steps = [stay('stand', [.5, 2], 'walk')]; this.next(); return; }
    const habits = HABITS[this.id].filter(h => !h.need || (h.need === 'water' ? this.place.pools.length : h.need === 'friend' ? this.friend() : this.place.thing(...h.need).length)).filter(h => !h.hunt || !crowd?.prey).filter(h => !h.male || this.animal.cast.male).map(h => ({ h, w: h.w * (h.calm && !night ? .8 : 1) * (h === this.last ? .12 : 1) * (this.wish && h.steps.some(s => s.show === this.wish) ? 14 : 1) }));
    let pick = this.random() * habits.reduce((s, { w }) => s + w, 0); const { h } = habits.find(({ w }) => (pick -= w) <= 0) ?? habits[0]; this.last = h; this.wish = null; this.steps = [...h.steps]; this.next();
  }
  // Someone of its own kind to go to; not the same one every time, and nobody who has only just been groomed.
  friend() { const list = (this.crowd?.near(this) ?? []).filter(o => o !== this && o.id === this.id && !o.guest && !o.aloft && !o.perched && !o.leap && !o.path && o.place === this.place && !(o.hush > 0) && !((o.calm ?? -1) > this.crowd.clock)); return list[Math.floor(this.random() * list.length)] ?? null; }
  next() {
    const step = this.step = this.steps.shift(); if (!step) { this.plan(); return; }
    this.since = 0; this.goal = null; this.goalHeading = null; this.claim = null; this.still = false; const { place, random } = this, company = this.crowd?.company;
    // The same try up to nine times, until nobody is standing there or on the way there. Nothing free: wait a moment and think of something else.
    const pick = (find, facing = true) => { for (let i = 0; i < 14; i++) { const s = find(); if (s && (!company || company.free(this, s.x, s.z, facing ? s.heading ?? null : null) && (i > 7 || company.clear(this, s) && place.lane(this.at, s, Math.max(this.radius, this.front * .42) + .1, s.thing)))) return s; } return null; }, give = () => { this.leap = null; this.steps = []; this.step = stay('stand', [1, 2], 'walk'); this.restart('stand', 1 + random()); this.tell('walk'); };
    if (step.go === 'any') { this.goal = pick(() => place.spot(random, { from: this.at, far: 7, room: step.wide ? Math.max(this.radius + .3, reach(this) * .9) : Math.max(this.radius + .3, this.front * .7) })); if (!this.goal) { give(); return; } }
    else if (step.go === 'bank') { const b = pick(() => place.bank(this.front * .62, random)); if (!b) { give(); return; } this.goal = b; this.goalHeading = b.heading; }
    else if (step.go === 'mud') { const m = place.mud, b = m && pick(() => ({ x: m.x + (random() - .5) * m.rx * .7, z: m.z + (random() - .5) * m.rz * .6 })); if (!b) { give(); return; } this.goal = b; }
    else if (step.go === 'inside') { const t = place.thing(...step.kinds)[0], b = t && pick(() => ({ x: t.x + Math.sin(t.turn) * .12, z: t.z + Math.cos(t.turn) * .12, heading: t.turn })); if (!b) { give(); return; } this.goal = b; this.goalHeading = b.heading; }
    else if (step.go === 'beside') { const list = place.thing(...step.kinds), b = pick(() => { const thing = list[Math.floor(random() * list.length)]; if (!thing) return null; if (!step.mouth) { const way = random() < .5 ? 1 : -1, s = place.beside(thing, step.nose ? step.nose * thing.size + this.front * .885 + .12 - thing.r : this.front * step.gap, random, step.sides ? { sides: step.sides.map(a => a * way) } : {}); return s && { ...s, thing }; } const a = thing.turn, d = 1.50 * thing.size + this.front * .885, x = thing.x + Math.sin(a) * d, z = thing.z + Math.cos(a) * d; return { x, z, heading: Math.atan2(thing.x - x, thing.z - z), thing }; }); if (!b) { give(); return; }
      // From behind a mound or a nest it first walks round it, a part of the way at a time, and never through it.
      if ((step.mouth || step.nose) && !place.lane(this.at, b, this.radius + .1)) {
        const { x, z } = b.thing, block = place.solid.find(o => o.x === x && o.z === z)?.r ?? b.thing.r, far = block + this.radius + .75, from = Math.atan2(this.at.x - x, this.at.z - z), whole = wrapAngle(Math.atan2(b.x - x, b.z - z) - from), way = [whole, whole - Math.sign(whole) * Math.PI * 2].map(turn => { const a = from + Math.sign(turn) * Math.min(Math.abs(turn), .95); return { x: x + Math.sin(a) * far, z: z + Math.cos(a) * far }; }).find(p => place.open(p.x, p.z, this.radius * .8, .8));
        this.rounds = (this.rounds ?? 0) + 1; if (!way || this.rounds > 7) { this.rounds = 0; give(); return; } this.steps.unshift(step); this.step = { go: 'round', show: step.show }; this.goal = way; this.thing = null; return;
      }
      this.rounds = 0; this.goal = b; this.goalHeading = b.heading; this.thing = b.thing; }
    else if (step.go === 'friend') { const f = this.friend(); if (!f || !step.gap && f.still) { give(); return; } this.mate = f; const side = random() < .5 ? 1.57 : -1.57, d = f.radius * .92 + (step.gap ? this.front * .96 + .02 : 1.1 + this.radius), at = [side, -side].map(way => ({ x: f.at.x + Math.sin(f.heading + way) * d, z: f.at.z + Math.cos(f.heading + way) * d })).find(({ x, z }) => place.open(x, z, .3, .8)); if (!at) { give(); return; } this.goal = at; if (step.gap) { this.flank = Math.sign(wrapAngle(Math.atan2(at.x - f.at.x, at.z - f.at.z) - f.heading)) || 1; f.hush = 2; f.calm = this.crowd.clock + 60; } }
    else if (step.go === 'perch') { const list = place.thing(...step.kinds).filter(t => TOP[t.kind] * t.size < 3 && !(this.crowd?.all ?? []).some(o => o !== this && (o.perched || o.free === true) && Math.hypot((o.free === true ? o.next ?? o.spot ?? o.at : o.at).x - t.x, (o.free === true ? o.next ?? o.spot ?? o.at : o.at).z - t.z) < t.r * .8 + o.radius || o !== this && o.thing === t && (o.perched || o.leap || o.step?.go === 'perch' || o.step?.go === 'down'))), thing = list[Math.floor(random() * list.length)], b = thing && pick(() => place.beside(thing, this.front * .7, random, { sides: [-1.2, 1.2] })); if (!b) { give(); return; } this.goal = b; this.goalHeading = b.heading; this.thing = thing; this.leap = { up: true }; }
    else if (step.go === 'down') { this.leap = { up: false, ready: true }; }
    else if (step.go === 'prey') { this.goal = this.crowd.spawnPrey(this); if (!this.goal) { give(); return; } }
    else if (step.go === 'trunk') { const trees = place.thing('cypress').filter(t => !(this.crowd?.all ?? []).some(o => o !== this && (o.aloft?.thing === t || o.thing === t && o.step?.go === 'trunk'))), thing = trees[Math.floor(random() * trees.length)], b = thing && pick(() => place.beside(thing, this.front * .8, random, { sides: [-.9, .9] })); if (!b) { give(); return; } this.goal = b; this.goalHeading = b.heading; this.thing = thing; }
    if (this.goal && step.go !== 'prey') this.claim = { x: this.goal.x, z: this.goal.z };
    if (step.act === 'pick' && !this.mate) { give(); return; }
    // At an ants' nest everything depends on where the snout is: too close or too far, and it comes back another time.
    if (step.act && step.nose) { const { x, z } = this.thing ?? this.at, far = Math.hypot(x - this.at.x, z - this.at.z) - this.reachFor(step), off = Math.abs(wrapAngle(Math.atan2(x - this.at.x, z - this.at.z) - this.heading)); if (!this.thing || Math.abs(far) > .30 || off > .22) { give(); return; } }
    if (step.act) this.still = ['sleep', 'lie', 'curl', 'wallow', 'nibble', 'pick', 'reachUp'].includes(step.act);
    if (step.act) { const [a, b] = step.T; this.restart(step.act, (a + random() * (b - a)) * (step.act === 'stand' || step.spring ? 1 : 1.2), {}); if (step.spring) this.spring = { from: this.at.clone(), far: step.spring }; }
    if (step.show) this.tell(step.show);
  }
  // Where to stand so that the snout is just at the hole.
  reachFor(step) { return step.nose * this.thing.size + this.front * .885; }
  // Walk, trot or bound, whichever suits the speed.
  stride(creep) {
    const { traits, gait } = this, stroll = traits.stroll ?? 'walk';
    if (this.speed < .04 && Math.abs(this.turn) < .12) this.play(creep ? 'stalk' : 'stand', 4);
    else if (creep) this.play('stalk'); else this.play(this.speed > gait.walk * 1.35 ? traits.gait : stroll);
  }
  update(dt, near) {
    const { step } = this; this.since += dt; let { at } = this;
    // Getting nowhere, whatever the reason: close enough counts as there; otherwise it stands still for a moment and thinks of something else. On a trail there is nowhere else to go, so it squeezes past.
    if (this.lost(dt, (this.goal || this.path) && !(this.hush > 0))) {
      if (this.path) this.passing = 2.5; else if (step.go !== 'any' && step.go !== 'prey' && !step.nose && this.goal && Math.hypot(this.goal.x - at.x, this.goal.z - at.z) < this.front * .8 + .3) { this.goal.x = at.x; this.goal.z = at.z; }
      else if (this.goal && !(this.leap?.t !== undefined)) { this.leap = null; this.goal = null; this.steps = []; this.step = stay('stand', [.6, 1.6], 'walk'); this.restart('stand', .6 + this.random() * 1.2); this.tell('walk'); this.claim = null; this.speed = 0; this.settle(dt, near); return; }
    }
    if (this.path) { this.travel(dt); this.settle(dt, near); return; }
    if (this.hush > 0) { this.hush -= dt; if (!step.act && !this.leap) { this.speed = Math.max(0, this.speed - dt * 2); this.turn *= .8; this.play('sit', 9); this.tell('rest'); if (this.hush <= 0) this.tell(step.show ?? 'walk'); this.settle(dt, near); return; } }
    if (this.mate && (step.go === 'friend' && step.gap || step.turn === 'friend' || step.act === 'pick')) { this.tendTo(step); if (this.step !== step) { this.settle(dt, near); return; } }
    if (this.leap?.ready || this.leap?.t !== undefined) { this.jump(dt); this.settle(dt, near); return; }
    if (step.climb || step.glide || this.aloft) { this.aloftMove(dt); this.settle(dt, near); return; }
    if (this.goal) {
      const { rate, walk, run } = this.gait, pace = step.creep ? walk * .5 : step.run ? run * .82 : walk;
      if (step.go === 'prey' && this.crowd.prey) this.goal = this.crowd.preySpot(this) ?? this.goal;
      const left = steer(this, dt, this.goal, { pace, rate, blocks: [...this.place.blocks, ...this.crowd.company.round(this, step.go === 'friend' && step.gap && Math.hypot(this.goal.x - at.x, this.goal.z - at.z) < 1.2 ? this.mate : null)], fence: this.place.fence, stop: .14 }); at.y = this.rest(dt); this.stride(step.creep);
      if (this.since > 30 && left > .8) { this.leap = null; this.plan(); this.settle(dt, near); return; }
      if (left < .2 || this.since > 30) { if (this.leap && left < .3) { this.leap.ready = true; this.settle(dt, near); return; } this.goal = null; if (this.goalHeading === null || this.steps[0]?.turn !== true) this.next(); else this.facing = this.goalHeading, this.next(); }
    } else if (step.turn) {
      const heading = step.turn === 'friend' && this.mate ? Math.atan2(this.mate.at.x - at.x, this.mate.at.z - at.z) : this.goalHeading ?? this.facing ?? this.heading; const off = face(this, dt, heading, this.gait.rate); this.stride(); const t = this.spun ??= { h: this.heading, t: 0 }; t.t += dt; let jammed = false; if (t.t > .6) { jammed = Math.abs(wrapAngle(this.heading - t.h)) < .15; this.spun = null; } if (off < .10 || jammed || this.since > 4) { this.turn = 0; this.spun = null; if (off > .45 && this.steps.length && !(this.meeting > 0)) { this.steps = []; this.step = stay('stand', [1, 2], 'walk'); this.restart('stand', 1.2); this.tell('walk'); this.thing = null; } else this.next(); }
    } else {
      this.speed = Math.max(0, this.speed - dt * this.gait.walk * 3); this.turn *= Math.max(0, 1 - dt * 6);
      if (this.speed > 0) { at.x += Math.sin(this.heading) * this.speed * dt; at.z += Math.cos(this.heading) * this.speed * dt; }
      // A last small step brings the snout to the hole.
      if (step.nose && this.thing) { const dx = this.thing.x - at.x, dz = this.thing.z - at.z, l = Math.hypot(dx, dz), gap = clamp((l - this.reachFor(step)) * dt * 2.6, -.10 * dt, .30 * dt); at.x += dx / l * gap; at.z += dz / l * gap; this.heading = wrapAngle(this.heading + clamp(wrapAngle(Math.atan2(dx, dz) - this.heading), -dt * .5, dt * .5)); }
      // The leap on to prey carries the cat forward while it is in the air.
      if (this.spring) { const k = clamp((this.t - .48) / .42, 0, 1); at.x = this.spring.from.x + Math.sin(this.heading) * this.spring.far * k; at.z = this.spring.from.z + Math.cos(this.heading) * this.spring.far * k; this.lift = Math.sin(k * Math.PI) * .55; if (k >= 1) { this.spring = null; this.lift = 0; } }
      if (!step.keep) at.y = this.rest(dt);
      if (this.t >= this.T) { if (step.act === 'pick') this.passing = 1.4; this.next(); }
    }
    this.settle(dt, near);
  }
  // Grooming takes two: the partner sits still from the first step towards it until the end, and if it is out of reach after all, it is over.
  tendTo(step) {
    const f = this.mate, d = f.radius * .92 + this.front * .97 + .10; if (this.crowd.byKey(f.key) !== f || f.path || f.aloft || f.leap || f.place !== this.place) { this.mate = null; this.steps = []; this.next(); return; }
    f.hush = Math.max(f.hush ?? 0, 1.2); if (step.go === 'friend') { const a = f.heading + this.flank * 1.57; if (f.speed < .05) this.goal = this.claim = { x: f.at.x + Math.sin(a) * d, z: f.at.z + Math.cos(a) * d }; return; }
    if (step.act === 'pick') { const dx = f.at.x - this.at.x, dz = f.at.z - this.at.z; if (Math.hypot(dx, dz) > d + .3 || Math.abs(wrapAngle(Math.atan2(dx, dz) - this.heading)) > .6) this.t = this.T; }
  }
  // Feet follow the ground, eased over small steps.
  rest(dt) { const y = groundAt(this.at.x, this.at.z), gap = y - this.at.y; return this.at.y + clamp(gap * Math.min(1, dt * 11), -5.5 * dt, 5.5 * dt); }
  // Up on to a rock and down again in one bound.
  jump(dt) {
    const { leap, at } = this;
    if (leap.t === undefined) {
      // No room to turn towards it: leave it for now, or if it is up there already, turn anyway.
      leap.wait = (leap.wait ?? 0) + dt; if (leap.wait > 1.6) { if (leap.up) { this.leap = null; this.goal = null; this.steps = []; this.step = stay('stand', [1, 2], 'walk'); this.restart('stand', 1); this.tell('walk'); return; } this.passing = .3; }
      const top = this.perchTop(); if (leap.up) { const off = face(this, dt, Math.atan2(this.thing.x - at.x, this.thing.z - at.z), this.gait.rate); this.stride(); if (off > .12) return; leap.to = { x: this.thing.x, y: top, z: this.thing.z }; } else { const b = this.place.beside(this.thing, this.length * .6, this.random, { sides: [-1.3, 1.3] }) ?? { x: this.thing.x, z: this.thing.z + this.thing.r + 1.2 }; const heading = Math.atan2(b.x - at.x, b.z - at.z), off = face(this, dt, heading, this.gait.rate); this.play('stand'); if (off > .12) return; leap.to = { x: b.x, y: groundAt(b.x, b.z), z: b.z }; }
      this.tell('climb'); leap.from = { x: at.x, y: at.y, z: at.z }; leap.t = 0; leap.long = .42 + Math.abs(leap.to.y - at.y) * .17 + Math.hypot(leap.to.x - at.x, leap.to.z - at.z) * .11;
    }
    leap.t += dt; const k = clamp(leap.t / leap.long, 0, 1), { from, to } = leap; at.x = from.x + (to.x - from.x) * k; at.z = from.z + (to.z - from.z) * k; at.y = from.y + (to.y - from.y) * k; this.lift = Math.sin(k * Math.PI) * .75; this.speed = Math.hypot(to.x - from.x, to.z - from.z) / leap.long * .6; this.turn = 0; this.pitch = -Math.cos(k * Math.PI) * .35; this.play(this.traits.gait === 'trot' ? 'bound' : this.traits.gait);
    if (k >= 1) { this.perched = !!leap.up; this.lift = 0; this.pitch = 0; this.speed = 0; this.leap = null; this.goal = null; this.next(); }
  }
  perchTop() { const { kind, size } = this.thing; return groundAt(this.thing.x, this.thing.z) + TOP[kind] * size; }

  // 鼯鼠 only: up a trunk, a wait, and a long glide to somewhere else.
  aloftMove(dt) {
    const { at, step } = this;
    if (step.climb) {
      if (!this.aloft) { const { thing } = this, a = Math.atan2(at.x - thing.x, at.z - thing.z); this.aloft = { a, y: 0, top: 2.95 * thing.size - this.front, thing, from: at.clone(), k: 0 }; }
      const { a, thing, top } = this.aloft; this.aloft.y = Math.min(top, this.aloft.y + dt * .95); const up = this.aloft.y, r = (.41 - up / thing.size * .036) * thing.size; const { from } = this.aloft, k = this.aloft.k = Math.min(1, this.aloft.k + dt * 1.15), to = wrapAngle(a + Math.PI - this.heading); this.heading = wrapAngle(this.heading + clamp(to, -4 * dt, 4 * dt)); this.pitch = -Math.PI / 2 * clamp(up / .5, 0, 1);
      at.x = from.x + (thing.x + Math.sin(a) * (r + .02) - from.x) * k; at.z = from.z + (thing.z + Math.cos(a) * (r + .02) - from.z) * k; at.y = groundAt(thing.x, thing.z) + up; this.speed = .95; this.turn = 0; this.play('climb'); if (up >= top) { this.speed = 0; this.next(); } return;
    }
    if (step.act) { this.speed = 0; if (this.t >= this.T) this.next(); if (this.aloft && step.act !== 'sleep') this.play('climb', 9); return; }
    // The glide: out, down, and a flare at the end.
    if (!this.aloft.glide) { const s = this.place.spot(this.random, { from: null, far: 30, room: .7 }), g = groundAt(s.x, s.z); this.aloft.glide = { t: 0, spin: .62, from: at.clone(), to: s, y: g, heading: Math.atan2(s.x - at.x, s.z - at.z) }; this.restart('glide', 6); }
    // Pushes off backwards and twists round in the air before it opens out.
    if (this.aloft.glide.spin > 0) { const g = this.aloft.glide, off = wrapAngle(g.heading - this.heading); g.way ??= Math.sign(off) || 1; g.spin -= dt; this.heading = wrapAngle(this.heading + (Math.abs(off) < .12 ? off : g.way * 5.3 * dt)); this.pitch += (-.1 - this.pitch) * Math.min(1, dt * 6); at.y += dt * .35; at.x += Math.sin(g.heading) * .22 * dt; at.z += Math.cos(g.heading) * .22 * dt; this.speed = .2; if (g.spin <= 0 && Math.abs(off) > .3) g.spin = .05; g.from.copy(at); this.play('glide', 9); return; }
    const g = this.aloft.glide, far = Math.hypot(g.to.x - g.from.x, g.to.z - g.from.z), long = Math.max(1.6, far / 4.4), k = clamp((g.t += dt) / long, 0, 1); this.heading = wrapAngle(this.heading + clamp(wrapAngle(g.heading - this.heading) * 5, -5, 5) * dt);
    at.x = g.from.x + (g.to.x - g.from.x) * k; at.z = g.from.z + (g.to.z - g.from.z) * k; at.y = g.from.y + (g.y - g.from.y) * (k * .35 + k * k * .65); this.pitch = clamp(this.pitch + (((k > .82 ? -.75 : .22) - this.pitch) * dt * 5), -1.6, .5); this.speed = far / long; this.turn = 0; this.play('glide', 9);
    if (k >= 1) { this.aloft = null; this.pitch = 0; this.speed *= .2; at.y = groundAt(at.x, at.z); this.next(); }
  }

  // Going visiting: along the trail to the neighbours, a while there, and home again.
  visit(trail, place) { if (this.path || this.aloft || this.leap || this.perched || this.guest) return false; const out = trail.a === this.place.id, points = out ? trail.points : [...trail.points].reverse(); this.path = { points, i: 0, place, trail }; this.origin ??= this.place; this.hush = 0; this.tell('walk'); return true; }
  travel(dt) {
    const { path } = this, { points } = path, { rate, walk } = this.gait; let goal = points[path.i];
    while (path.i < points.length - 1 && Math.hypot(goal[0] - this.at.x, goal[2] - this.at.z) < 1.2) goal = points[++path.i];
    const far = path.i === 0 && Math.hypot(goal[0] - this.at.x, goal[2] - this.at.z) > 3.4, inside = [...path.i === 0 ? this.place.blocks.filter(b => !b.bank) : path.i > points.length - 5 ? path.place.blocks.filter(b => !b.bank) : [], ...this.crowd.company.round(this)], left = steer(this, dt, { x: goal[0], z: goal[2] }, { pace: walk * 1.35, rate, blocks: inside, fence: far ? this.place.fence : null, stop: .1, ease: path.i === points.length - 1 }); this.at.y = this.rest(dt); this.stride();
    if (path.i === points.length - 1 && left < 1.3) { this.place = path.place; this.path = null; this.guest = this.place !== this.origin; this.stayUntil = this.guest ? 55 + this.random() * 50 : 0; this.steps = [{ go: 'any', show: 'walk' }]; if (this.guest) this.steps.push({ meet: true, go: 'any' }); this.next(); }
  }
  // Meeting whoever lives there: both stop and look at each other.
  greet(other) { const act = GREET[this.id] ?? 'alert'; this.goal = null; this.facing = this.goalHeading = Math.atan2(other.at.x - this.at.x, other.at.z - this.at.z); this.steps = [stay(act, [5, 7], 'walk'), ...(this.steps ?? [])]; this.step = { turn: true }; this.since = 0; this.meeting = 9; }
  // Easing aside never leads off the home, into the water or into a tree.
  may(x, z) { if (this.path) return true; const before = this.place.fence(this.at.x, this.at.z, this.radius)?.deep ?? 0; return (this.place.fence(x, z, this.radius)?.deep ?? 0) <= Math.max(before, .02); }
  timid() { return TIMID[this.id] ?? 1; }
}
export function trailsFrom(id) { return getTrails().filter(t => t.a === id || t.b === id).map(trail => ({ trail, to: trail.a === id ? trail.b : trail.a })).filter(({ to }) => world.alive.value[0] !== undefined && to); }
void polygonDistance; void TAU;
