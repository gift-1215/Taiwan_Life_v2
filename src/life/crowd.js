// Everyone on the island. Decides who lives where, lets neighbours visit each other, sends the birds across the
// island, and only animates what the camera can see.
import * as THREE from 'three';
import { SEA, SITES, groundAt, surfaceAt, landDistance, poolsOf, randomFrom, regionOf, siteAt, stepAt } from '../world/geo.js';
import { KINDS, plantGeometry } from '../world/flora.js';
import { world } from '../world/land.js';
import { Place } from './place.js';
import { Walker, trailsFrom } from './walkers.js';
import { Crab, Dolphin, Frog, Hatchling, Mudskipper, Trout, Turtle, Whale } from './water.js';
import { Bat, IslandBird, Spoonbill } from './flight.js';
import { Mouse, Spray, makeFly } from './spray.js';
import { AntHole, Nest, burrow } from './props.js';
import { lapping } from '../critters/motion.js';
import { TAU } from './body.js';
import { Company, gapOf, reach, strip } from './company.js';

export const RESIDENTS = { foothill: 'muntjac', dune: 'hare', 'spoonbill-lagoon': 'spoonbill', coral: 'macaque', 'fern-ridge': 'civet', cape: 'sika', 'log-valley': 'pangolin', rift: 'boar', gorge: 'serow', mist: 'squirrel', 'rain-pool': 'frog', ridge: 'leopardcat', 'spring-creek': 'salmon', alpine: 'sambar', saddle: 'marten', 'cloud-forest': 'bear', estuary: 'dolphin', grove: 'bat', 'turtle-shore': 'turtle', 'deep-water': 'whale' };
const SWIMMERS = { salmon: Trout, frog: Frog, turtle: Turtle, bat: Bat, spoonbill: Spoonbill }, SEAGOING = { dolphin: Dolphin, whale: Whale };
// Where a barbet finds fruit.
const LEAFY = new Set(['camphor', 'round', 'cherry', 'koelreuteria', 'elaeocarpus', 'lagerstroemia', 'fig', 'fig-bird', 'cherry-bird', 'bischofia', 'oak', 'rubtree', 'beetree']);
const BEARING = new Set(['fig', 'fig-bird', 'camphor', 'elaeocarpus']);
const ROCKS = new Set(['boulder', 'coralrock', 'marble']);
const PERCHES = new Set(['rubtree', 'beetree', 'camphor', 'round', 'cherry', 'koelreuteria', 'elaeocarpus', 'lagerstroemia', 'fig', 'oak', 'cypress', 'fir', 'hemlock', 'boulder', 'coralrock', 'marble']), HIGH = new Set(['mist', 'alpine', 'saddle', 'cloud-forest', 'gorge', 'spring-creek']);

export class Crowd {
  constructor(plants, { seed = 7 } = {}) {
    this.group = new THREE.Group(); this.spray = new Spray(); this.group.add(this.spray.group); this.plants = plants; this.random = randomFrom(seed * 911); this.time = 'day'; this.all = []; this.places = new Map(); this.homes = {}; this.birds = {}; this.own = []; this.holes = new Map(); this.focus = new THREE.Vector3(); this.visitAt = 14; this.clock = 0; this.fly2 = makeFly(); this.group.add(this.fly2); this.company = new Company(this);
    // The feet rest on whatever is highest right above the stem.
    const top = this.tops = new Map(), ray = new THREE.Raycaster(new THREE.Vector3(0, 40, 0), new THREE.Vector3(0, -1, 0)), height = this.heightOver = kind => { if (!top.has(kind)) { const g = plantGeometry(kind, 1), hit = ray.intersectObject(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })))[0]; top.set(kind, hit ? 40 - hit.distance : g.boundingBox.max.y); } return top.get(kind); };
    this.perches = plants.filter(p => PERCHES.has(p.kind)).map(p => ({ x: p.x, y: p.y + height(p.kind) * p.size - .03, z: p.z, region: p.region, rank: p.rank, kind: p.kind }));
  }
  // A tree the player planted stands in fruit: a place to come down, liked best by the birds it was planted for.
  perch({ x, y, z, region, home, kind, size, bird }) { this.own.push({ x, z, home, bird, y }); if (bird !== 'pheasant') this.perches.push({ x, y: y + this.heightOver(kind) * size - .03, z, region, rank: -9, kind, bird }); }
  place(id) { if (!this.places.has(id)) this.places.set(id, new Place(id, this.plants)); return this.places.get(id); }
  add(c) {
    c.crowd = this; if (c instanceof Walker) { this.company.count(); for (let i = 0; i < 14 && !this.company.free(c, c.at.x, c.at.z); i++) { const s = c.place.spot(this.random, { room: c.radius + .3 }); c.at.set(s.x, groundAt(s.x, s.z), s.z); } }
    else if (c.offshore ?? c.anywhere) { this.company.count(); for (let i = 0; i < 14 && !this.company.free(c, c.at.x, c.at.z); i++) { const s = c.offshore?.() ?? c.somewhere(); c.at.x = s.x; c.at.z = s.z; } }
    this.all.push(c); this.group.add(c.model); c.settle(0, true); return c; }
  remove(c) { this.all.splice(this.all.indexOf(c), 1); this.group.remove(c.model); }

  // `homes`: {id: number of residents}, `flocks`: {bird: number of them on the island}.
  sync(homes, flocks = {}) {
    for (const [id, count] of Object.entries(homes)) {
      const animal = RESIDENTS[id]; let have = this.homes[id] ?? 0; const options = { seed: 11 + SITES[id].region, home: id };
      for (; have < count; have++) { const make = SEAGOING[animal]; const c = make ? new make(have, options) : SWIMMERS[animal] ? new SWIMMERS[animal](have, this.place(id), options) : new Walker(animal, have, this.place(id), options); this.add(c); }
      this.homes[id] = have;
      if (id === 'spoonbill-lagoon' && !this.tidal) { this.tidal = true; const p = this.place(id); for (let i = 0; i < 3; i++) { this.add(new Mudskipper(i, p, options)); const crab = this.add(new Crab(i, p, options)); this.group.add(burrow(crab.hole, i)); } }
    }
    for (const [id, flock] of Object.entries(flocks)) for (let have = this.birds[id] ?? 0; have < flock; have++) { this.birds[id] = have + 1; this.add(new IslandBird(id, have, this, { seed: 29 + have })); }
  }
  // Where the new ones start: off to one side of the tree, over the sea if there is a choice, and far enough out that none of them is in
  // the picture (`seen`) when it sets off. Null when there is no such place, as when the whole island is in view.
  offStage(spot, count, seen = null) {
    const low = side => surfaceAt(spot.x + side * 16, spot.z + 4) + surfaceAt(spot.x + side * 28, spot.z + 6), first = low(1) < low(-1) ? 1 : -1;
    const row = (side, far) => Array.from({ length: count }, (_, k) => { const x = spot.x + side * (far + k * 3.4), z = spot.z + 6 + (k % 2) * 1.6; return { x, y: Math.max(spot.y, surfaceAt(x, z)) + 11 + (k % 3) * .7, z }; });
    if (!seen) return row(first, 44); for (let far = 26; far < 150; far += 6) for (const side of [first, -first]) { const line = row(side, far); if (!line.some(({ x, y, z }) => seen(x, y, z))) return line; } return null;
  }
  // They fly in from there one behind the other, to the tree that was planted for them. `starts` comes from `offStage`. Returns the first.
  arrive(id, flock, spot, starts = this.offStage(spot, flock)) {
    let first = null;
    for (let have = this.birds[id] ?? 0, k = 0; have < flock; have++, k++) {
      this.birds[id] = have + 1; const c = this.add(new IslandBird(id, have, this, { seed: 29 + have })), tree = k ? null : this.perches.find(p => p.bird === id && p.x === spot.x && p.z === spot.z), to = tree ? { x: tree.x, y: tree.y, z: tree.z, ground: false, kind: tree.kind, fruit: BEARING.has(tree.kind) } : this.landing(c, { ground: id === 'pheasant', by: spot }) ?? { x: spot.x + 2, y: groundAt(spot.x + 2, spot.z + 1), z: spot.z + 1, ground: true };
      c.comeIn(starts[Math.min(k, starts.length - 1)], to); first ??= c;
    }
    return first;
  }
  get open() { return Object.keys(this.homes).filter(id => !SITES[id].sea); }
  near(c) { return this.all.filter(o => o.home === c.home && o.id === c.id); }
  count(id) { return this.all.filter(c => c.id === id).length; }
  byKey(key) { return this.all.find(c => c.key === key) ?? null; }

  // A free place for a bird to come down: where the player is looking twice out of three times.
  landing(bird, { ground = false, far = 70, by = null } = {}) {
    const { random } = this, homes = this.open.filter(id => bird.id !== 'pheasant' || HIGH.has(id)); if (!homes.length) return null;
    const from = by ?? (random() < .62 ? this.focus : bird.at), ranked = homes.map(id => ({ id, d: Math.hypot(SITES[id].x - from.x, SITES[id].z - from.z) })).sort((a, b) => a.d - b.d), pick = ranked[Math.min(ranked.length - 1, Math.floor(random() ** 2.4 * ranked.length))].id, site = SITES[pick], range = by ? 7 : 24;
    const taken = (x, z, r) => Math.hypot(bird.at.x - x, bird.at.z - z) < 4 || this.all.some(o => o !== bird && (o.free === true || o.perched) && Math.hypot((o.next ?? o.spot ?? o.at).x - x, (o.next ?? o.spot ?? o.at).z - z) < r + reach(bird) + reach(o) - .8) || this.all.some(o => o.thing && (o.leap || o.step?.go === 'perch') && Math.hypot(o.thing.x - x, o.thing.z - z) < 1) || !this.company.free(bird, x, z);
    if (!ground) { const list = this.perches.filter(p => (bird.id === 'eagle' || (bird.id === 'barbet' ? LEAFY.has(p.kind) : !ROCKS.has(p.kind))) && world.growth.value[p.region] > p.rank + .3 && this.homes[Object.keys(SITES)[p.region]] && Math.hypot(p.x - (by?.x ?? site.x), p.z - (by?.z ?? site.z)) < range && !taken(p.x, p.z, 1.4)); const own = by ? [] : list.filter(p => p.bird === bird.id); if (own.length && random() < .5) { const p = own[Math.floor(random() * own.length)]; return { x: p.x, y: p.y, z: p.z, ground: false, kind: p.kind, fruit: BEARING.has(p.kind) }; } if (list.length) { const figs = bird.id === 'barbet' ? list.filter(p => BEARING.has(p.kind)) : [], from = figs.length && (bird.wish === 'fruit' || random() < .75) ? figs : list, p = from[Math.floor(random() * from.length)]; return { x: p.x, y: p.y, z: p.z, ground: false, kind: p.kind, fruit: BEARING.has(p.kind) || !this.figs() }; } }
    // 帝雉 likes to look for its food where raspberries were planted for it.
    by ??= bird.id === 'pheasant' && random() < .4 ? this.own.find(t => t.bird === 'pheasant' && t.home === pick) ?? null : null;
    const place = this.place(pick); for (let i = 0; i < 30; i++) { const s = by ? { x: by.x + (random() - .5) * 6, z: by.z + (random() - .5) * 5 } : place.spot(random, { room: .5 }), home = siteAt(s.x, s.z, .6); if (!home || !this.homes[home.id] || !this.place(home.id).open(s.x, s.z, .4, .8) || taken(s.x, s.z, 1)) continue; return { x: s.x, y: groundAt(s.x, s.z), z: s.z, ground: true, id: home.id }; }
    const s = place.spot(random, { room: .4 }); return { x: s.x, y: groundAt(s.x, s.z), z: s.z, ground: true, id: pick };
  }
  // Whether anything bears fruit for it yet. Until then a barbet makes do with other trees.
  figs() { return this.perches.some(p => BEARING.has(p.kind) && this.homes[Object.keys(SITES)[p.region]] && world.growth.value[p.region] > p.rank + .3); }
  // A few steps on from here, on the same floor.
  stroll(bird) { const site = siteAt(bird.at.x, bird.at.z), place = site && this.homes[site.id] ? this.place(site.id) : null; for (let i = 0; i < 20 && place; i++) { const a = this.random() * TAU, r = 1 + this.random() * (bird.id === 'pheasant' ? 5 : 2.4), x = bird.at.x + Math.sin(a) * r, z = bird.at.z + Math.cos(a) * r; if (place.open(x, z, .35, .8) && this.company.free(bird, x, z)) { if (bird.spot) { bird.spot = { ...bird.spot, x, z }; } return { x, z }; } } return { x: bird.at.x, z: bird.at.z }; }
  sky(bird) { const { random } = this, near = random() < .66 ? this.focus : bird.at, homes = this.open.map(id => SITES[id]).sort((a, b) => Math.hypot(a.x - near.x, a.z - near.z) - Math.hypot(b.x - near.x, b.z - near.z)), s = homes[Math.floor(random() ** 2 * Math.min(3, homes.length))]; return { x: s.x + (random() - .5) * 8, z: s.z - 2 + (random() - .5) * 6, y: s.floor + 11 + random() * 3 }; }
  // Whoever is ready first goes; 藍鵲 follow each other in a long line.
  moveOn(bird) {
    const ground = this.random() < bird.life.ground, to = this.landing(bird, { ground, far: bird.life.far }); if (!to) { bird.stay(); return; } bird.depart(to, .1); if (bird.id !== 'magpie') { if (bird.id === 'pheasant') for (const o of this.all) if (o.id === 'pheasant' && o !== bird && o.mode !== 'fly' && Math.hypot(o.at.x - to.x, o.at.z - to.z) > 16) o.depart(this.landing(o, { ground: true, by: to }) ?? to, .8 + this.random()); return; }
    let wait = .5; for (const o of this.all) if (o.id === 'magpie' && o !== bird && ['do', 'roam'].includes(o.mode)) { const spot = this.landing(o, { ground: this.random() < .6, by: to }); if (spot) { o.depart(spot, wait += .55 + this.random() * .5); } }
  }
  lap(first) { let wait = .2; for (const o of this.near(first)) if (o.mode === 'do' || o.mode === 'wade') { o.mode = 'wait'; o.wait = wait; wait += .6 + this.random() * .3; o.speed = 0; } }

  // What the swimmers and hunters ask for.
  splash(at, level, size) { if (this.seen(at.x, at.z)) this.spray.splash(at, level, size); }
  puff(...a) { if (this.seen(a[0].x, a[0].z)) this.spray.puff(...a); }
  seen(x, z) { return Math.hypot(x - this.focus.x, z - this.focus.z) < 60; }
  spawnPrey(cat) { if (this.prey) return null; const s = cat.place.spot(this.random, { from: cat.at, far: 7, room: .6 }); this.prey = new Mouse(s, cat.place, this.random); this.group.add(this.prey.model); this.hunter = cat; return this.preySpot(cat); }
  // Where the cat has to stand so that one leap reaches the mouse.
  preySpot(cat) { const { at } = this.prey, a = Math.atan2(cat.at.x - at.x, cat.at.z - at.z), d = 1.5 + cat.front; cat.facing = cat.goalHeading = a + Math.PI; return { x: at.x + Math.sin(a) * d, z: at.z + Math.cos(a) * d }; }
  fly(frog) { this.snack = { frog, t: 0 }; }
  digNest(at) { this.clearNest(); this.nest = new Nest(at); this.group.add(this.nest.group); }
  layEggs() { this.nest?.show('cover'); }
  clearNest() { if (this.nest) { this.group.remove(this.nest.group); this.nest = null; } }

  update(dt, view = null) {
    this.clock += dt; if (view) this.focus.copy(view.focus);
    this.company.count();
    for (const c of this.all) { const near = !view || this.visible(c, view); c.near = near; if (c.model.visible !== near) c.model.visible = near; if (near) c.animal.detail(view ? c.middle.distanceTo(view.eye) > view.fine : false); was.x = c.at.x; was.z = c.at.z; was.heading = c.heading; was.dt = dt; c.update(dt, near); this.company.check(c, was); }
    this.company.count(); this.company.part(dt);
    this.all.filter(c => c.gone).forEach(c => this.remove(c));
    if (this.prey) { const m = this.prey, cat = this.hunter; m.update(dt); if (!m.vanish && cat.act === 'pounce' && cat.t > .92) m.vanish = .01; if (!m.vanish && cat.behaviorKey !== 'stalk' && cat.behaviorKey !== 'hunt' && m.life > 2) { m.fleeing = true; m.vanish = .01; } if (m.gone) { this.group.remove(m.model); m.model.geometry.dispose(); this.prey = null; } }
    if (this.snack) { const s = this.snack, f = s.frog; s.t += dt; const reach = f.front + .5; this.fly2.visible = s.t < .95 && f.near; this.fly2.position.set(f.at.x + Math.sin(f.heading) * reach + Math.sin(s.t * 21) * .05, f.at.y + f.height * .62 + Math.sin(s.t * 17) * .05, f.at.z + Math.cos(f.heading) * reach + Math.cos(s.t * 19) * .05); if (s.t > 1) { this.snack = null; this.fly2.visible = false; } }
    if (this.nest) { const { nest } = this; nest.update(dt); if (nest.stage === 'cover' && nest.t > 50) { nest.show('hatch'); const p = this.place('turtle-shore'); for (let i = 0; i < 6; i++) this.add(new Hatchling(i, p, nest.at, { seed: Math.floor(this.random() * 9999) })); } else if (nest.stage === 'hatch' && nest.t > 45 || nest.stage === 'dig' && nest.t > 40) this.clearNest(); }
    this.visitAt -= dt; if (this.visitAt < 0) { this.visitAt = 22 + this.random() * 26; this.sendVisitor(); }
    for (const c of this.all) if (c instanceof Walker) this.tend(c, dt);
    for (const c of this.all) if (c.act === 'forage' && c.thing) { const hole = this.holes.get(c.thing) ?? this.holes.set(c.thing, new AntHole(c.thing)).get(c.thing); if (!hole.group.parent) this.group.add(hole.group); if (c.t > .6 && c.t < c.T - .5) hole.work(c, dt, lapping(c.t, c.T)); }
    for (const hole of this.holes.values()) hole.update(dt);
    this.spray.update(dt);
  }
  visible(c, { eye, frustum, far = 190, subject = null }) {
    const d = c.middle.distanceTo(eye); if (d > far) return false; c.shy = subject !== null && c.key !== subject && d < Math.max(1.4, c.length * .8) + .3; if (c.shy) return false; // Nobody walks right in front of the lens.
    ball.center.copy(c.middle); ball.radius = Math.max(c.height, c.length) * 1.1 + .5; return !frustum || frustum.intersectsSphere(ball); }
  // One animal at a time sets off for the home next door, and goes back when it has seen enough.
  sendVisitor() { const list = this.all.filter(c => c instanceof Walker && !c.path && !c.guest && !c.aloft && !c.leap && !c.perched && !c.spring && !(c.meeting > 0) && !(c.hush > 0) && c.step?.act !== 'pick' && c.index < 2 && trailsFrom(c.place.id).some(({ to }) => this.homes[to] && !SITES[to].sea)); if (list.length) { const near = list.filter(c => this.seen(c.at.x, c.at.z)), pool = near.length && this.random() < .7 ? near : list; this.invite(pool[Math.floor(this.random() * pool.length)]); } }
  invite(c, wanted = null) { const ways = trailsFrom(c.place.id).filter(({ to, trail }) => this.homes[to] && (!wanted || to === wanted) && !this.all.some(o => o.path?.trail === trail)); if (!ways.length) return false; const { trail, to } = ways[Math.floor(this.random() * ways.length)]; return c.visit(trail, this.place(to)); }
  tend(c, dt) {
    if (c.meeting > 0) c.meeting -= dt;
    if (!c.guest || c.path) return; c.stayUntil -= dt;
    if (c.stayUntil < 0 && !c.aloft && !c.leap && !c.perched && !c.spring) { const back = trailsFrom(c.place.id).find(({ to }) => to === c.origin.id); if (back && this.all.some(o => o.path?.trail === back.trail)) c.stayUntil = 3; else if (back) { c.guest = false; c.visit(back.trail, c.origin); } return; }
    // Two kinds that come face to face stop and look at one another.
    if ((c.greeted ?? 0) > this.clock || c.meeting > 0 || c.leap || c.aloft || c.perched) return; const host = this.all.find(o => o instanceof Walker && o.id !== c.id && o.place === c.place && !o.path && !o.leap && !o.aloft && !o.perched && !o.spring && !(o.meeting > 0) && Math.hypot(o.at.x - c.at.x, o.at.z - c.at.z) < 3.4 + o.radius + c.radius); if (host) { c.greet(host); host.greet(c); c.greeted = this.clock + 24; }
    else if (c.step?.go === 'any' && c.since < .05 && this.random() < .6) { const o = this.all.find(h => h instanceof Walker && h.home === c.place.id && h.place === c.place && !h.path && !h.leap && !h.aloft && !h.perched); if (o) { const a = Math.atan2(c.at.x - o.at.x, c.at.z - o.at.z), r = reach(o) + reach(c) + 1.2; c.goal = { x: o.at.x + Math.sin(a) * r, z: o.at.z + Math.cos(a) * r }; } }
  }
}
const ball = new THREE.Sphere(), was = { x: 0, z: 0, heading: 0, dt: 0 };
void KINDS; void SEA; void gapOf; void strip; void landDistance; void poolsOf; void regionOf; void stepAt;
