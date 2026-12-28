// 種樹引鳥, the part one can see: a feather stuck in the ground, and the trees the player plants for the birds. Each stands in
// a place that was kept free for it, and grows from a young stem to a tree in flower or fruit while the clock runs.
import * as THREE from 'three';
import { BIRDS, growthAt, treesOf } from '../birds.js';
import { FEATHERS, spanAt, toneAt } from '../feather.js';
import { SITES, groundAt, poolDistance, poolsOf, polygonDistance, surfaceAt, trailAt, MUD } from './geo.js';
import { plantGeometry, soloPlant, solidRadius } from './flora.js';

const { lerp } = THREE.MathUtils;
// The plant before it bears, when it bears, how large it gets, how far it reaches, and what it looks like in blossom shortly before.
const LOOKS = { cherry: ['cherry-young', 'cherry-bird', 1.20, 1.9, 'cherry'], fig: ['fig-young', 'fig-bird', .95, 2.7], bischofia: ['bischofia-young', 'bischofia', 1.10, 2.6], raspberry: ['raspberry-young', 'raspberry', 1.25, 1.8] };
const LOW = new Set(['grass', 'flower', 'fern', 'alpinia', 'silvergrass', 'reed', 'lily', 'cane', 'shrub', 'berry']);
// Finds a place in every home for each bird's plant, where it is seen but does not stand in front of the animals, and clears
// what grows low there.
export function keepPlaces(list) {
  const places = new Map(), given = new Map();
  for (const [bird, { plant, homes }] of Object.entries(BIRDS)) for (const home of homes) {
    const site = SITES[home], flat = plant === 'raspberry', reach = LOOKS[plant][3], near = list.filter(p => Math.hypot(p.x - site.x, p.z - site.z) < site.rx + 8), pools = poolsOf(home), mud = MUD[home], others = given.get(home) ?? given.set(home, []).get(home); let best = null, least = -1e9;
    for (let x = -site.rx; x <= site.rx; x += .6) for (let z = -site.rz; z <= site.rz; z += .6) {
      const px = site.x + x, pz = site.z + z, edge = polygonDistance(site.polygon, px, pz); if (edge < (flat ? 1.7 : 1.4) || pools.some(p => poolDistance(p, x, z) < (flat ? 2.6 : 1.1)) || mud && poolDistance(mud, x, z) < 1 || trailAt(px, pz, 2.3) || surfaceAt(px, pz, 1.04) > groundAt(px, pz) + .25) continue;
      if (Math.abs(x) > 9.5) continue; let room = 9, crown = 9, hidden = 0, hides = 0; for (const p of near) { if (LOW.has(p.kind) && !solidRadius(p.kind)) continue; const d = Math.hypot(p.x - px, p.z - pz); room = Math.min(room, d - solidRadius(p.kind) * p.size); if (p.fixed && !flat && p.z < pz + 1 && pz - p.z < 7.5 && Math.abs(p.x - px) < reach + solidRadius(p.kind) * p.size) hides++; if (LOW.has(p.kind)) continue; crown = Math.min(crown, d); if (p.z > pz && p.z - pz < (flat ? 9 : 6) && Math.abs(p.x - px) < 2.3) hidden++; } if (room < (flat ? 1.0 : .95)) continue;
      const apart = Math.min(9, ...others.map(o => Math.hypot(o.x - px, o.z - pz)), 9), side = Math.abs(x) / site.rx, deep = z / site.rz;
      const score = Math.min(crown, reach * 1.9) * 1.9 + Math.min(apart, 6) * .7 - (flat ? Math.abs(deep - .22) * 3 + side * 1.4 : Math.abs(side - .50) * 3.4 + Math.abs(deep + .16) * 5 + Math.max(0, deep - .08) * 14) - (crown < 1.6 ? 4 : 0) - hidden * 5 - hides * 7 - (apart < 4.4 ? 30 : 0); if (score > least) { least = score; best = { x: px, z: pz }; }
    }
    best ??= { x: site.x + site.rx * .5, z: site.z - site.rz * .2 }; const spot = { ...best, y: groundAt(best.x, best.z) - .03, home, bird, plant, region: site.region }; others.push(spot); places.set(`${home}:${bird}`, spot);
    for (let i = list.length - 1; i >= 0; i--) { const p = list[i]; if (LOW.has(p.kind) && !p.fixed && Math.hypot(p.x - spot.x, p.z - spot.z) < (flat ? 1.9 : .85) + solidRadius(p.kind)) list.splice(i, 1); }
  }
  return places;
}

function featherModel(bird) {
  const { long } = FEATHERS[bird], n = 40, position = [], color = [], index = [], tone = new THREE.Color(), bend = t => (t - .5) ** 2 * .34 * .62 * 1.6 - .13;
  for (const face of [1, -1]) for (const side of [-1, 1]) { const first = position.length / 3; for (let i = 0; i <= n; i++) { const t = i / n, w = spanAt(bird, t, side); for (const u of [0, .5, 1]) { position.push(bend(t) + side * w * u, Math.min(1.02, t + u * .035) * long, Math.sin(u * 1.4) * .045 + face * .003); tone.set(toneAt(bird, Math.min(1, t))).multiplyScalar((i % 2 ? .95 : 1.05) * (u ? 1 : .9)); color.push(tone.r, tone.g, tone.b); } } for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { const a = first + i * 3 + k, b = a + 1, c = a + 3, d = a + 4; if (side * face > 0) index.push(a, b, c, b, d, c); else index.push(a, c, b, b, c, d); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); g.setIndex(index); g.computeVertexNormals();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); material.emissive.set('#ffffff'); material.emissiveIntensity = .05; const group = new THREE.Group(), vane = new THREE.Mesh(g, material); vane.castShadow = true;
  const quill = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, .25, .5, .75, .97].map(t => new THREE.Vector3(bend(t), t * long, .008))), 24, .022, 7), new THREE.MeshLambertMaterial({ color: '#f5ecd6' })); group.add(vane, quill); group.scale.setScalar(1.5); return group;
}

export class BirdTrees {
  constructor(scene, plants) { Object.assign(this, { scene, plants, places: plants.places, group: new THREE.Group(), trees: new Map(), feather: null, petals: [] }); this.group.name = 'bird trees'; }
  top(entry) { return plantGeometry(entry.kind, 0).boundingBox.max.y * entry.item.size + entry.item.y; }
  // Follows the save: plants what is new, `immediate` without any show.
  sync(state, feather, now, immediate = false) {
    for (const tree of treesOf(state)) if (!this.trees.has(tree.key)) {
      const spot = this.places.get(tree.key); if (!spot) continue; const item = { kind: 'sapling', x: spot.x, y: spot.y, z: spot.z, size: .6, turn: (spot.x * 1.7 + spot.z) % 6.28, region: spot.region, rank: -1, home: tree.home, tree: true }, entry = { key: tree.key, spot, item, tree, kind: null, pop: immediate ? 1 : 0 }; this.trees.set(tree.key, entry); this.plants.push(item); this.show(entry, state, now);
      if (!immediate) this.scene.crowd.spray.soil(spot);
    }
    if (feather?.bird === this.feather?.bird && feather?.home === this.feather?.home) return;
    if (this.feather) { this.group.remove(this.feather.model); this.feather = null; }
    if (feather) { const spot = this.places.get(`${feather.home}:${feather.bird}`), model = featherModel(feather.bird); model.position.set(spot.x, spot.y - .06, spot.z); model.rotation.set(.16, -.25, -.20); this.group.add(model); this.feather = { ...feather, spot, model, high: FEATHERS[feather.bird].long * 1.5 }; }
  }
  // Puts up the right model at the right size for its age.
  show(entry, state, now) {
    const tree = state.trees[entry.key]; if (!tree) return; const [young, grown, size, , bloom] = LOOKS[entry.spot.plant], g = growthAt(tree, now), kind = g >= 1 ? grown : g < .2 ? 'sapling' : bloom && g > .72 ? bloom : young, scale = g >= 1 ? size : g < .2 ? lerp(.75, 1.35, g / .2) : size * lerp(.34, .96, ((g - .2) / .8) ** .8);
    if (kind !== entry.kind) {
      const before = entry.kind; entry.kind = entry.item.kind = kind; if (entry.model) { this.group.remove(entry.model); entry.model.dispose(); } entry.model = soloPlant(kind, entry.item); this.group.add(entry.model); if (before) entry.pop = 0;
      const { crowd } = this.scene, { x, y, z, region, home } = entry.item; if (kind !== 'sapling' && !entry.solid) { entry.solid = true; crowd.place(home).stand({ x, z, r: solidRadius(kind) * size * .9, rank: -1, kind }); }
      if (kind === grown) { crowd.perch({ x, y, z, region, home, kind, size, bird: entry.spot.bird }); if (before) this.shed(entry); }
    }
    entry.item.size = scale; if (Math.abs((entry.told ?? 0) - scale) > .03) { entry.told = scale; this.scene.canopy.keep(entry.key, entry.item); }
  }
  // Petals or leaves come down as it opens.
  shed(entry) { const { x, z } = entry.item, high = this.top(entry), colors = { cherry: ['#ffb7ca', '#ff8fb0', '#ffd9e3'], fig: ['#9ed36a', '#e2574e'], bischofia: ['#7cc06a', '#c99a5a'], raspberry: ['#ffffff', '#ff9a4a'] }[entry.spot.plant]; this.scene.crowd.spray.petals({ x, y: high, z }, LOOKS[entry.spot.plant][3] * .8, colors); }
  update(state, now, dt, clock) {
    for (const entry of this.trees.values()) { if ((entry.next = (entry.next ?? 0) - dt) < 0) { entry.next = .5; this.show(entry, state, now); entry.model.level(this.scene.camera.position, this.scene.scale); } entry.pop = Math.min(1, entry.pop + dt * 1.5); const u = entry.pop, k = 1 + 1.6 * (u - 1) ** 3 + .6 * (u - 1) ** 2; entry.model.scale.setScalar(Math.max(.001, entry.item.size * k)); }
    if (this.feather) { const { model } = this.feather; model.rotation.z = -.20 + Math.sin(clock * 1.7) * .07; model.rotation.y = -.25 + Math.sin(clock * .8) * .22; }
  }
}
