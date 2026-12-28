// Draws the island and turns touches into looking around. What lives here is in life/, the land itself in world/.
import * as THREE from 'three';
import { HABITATS, getAnimal } from './data.js';
import { FIELD_HEART_MS, growthOf, residentCount } from './game.js';
import { makeLand, world } from './world/land.js';
import { lens as nearLens, makeFlora, makePeaks, peakMaterial, plan } from './world/flora.js';
import { makeFresh, makeSea, makeSky, waterUniforms } from './world/water.js';
import { makeClouds, mist } from './world/clouds.js';
import { SEA, SITES, SITE_ORDER, groundAt, landDistance, polygonDistance, randomFrom, surfaceAt, terraces } from './world/geo.js';
import { makeLitter } from './world/litter.js';
import { messageBottle, purplePassage } from './world/visitors.js';
import { Crowd } from './life/crowd.js';
import { BIRD_IDS, featherNow, flocks, growthAt } from './birds.js';
import { BirdTrees } from './world/birdtrees.js';
import { Canopy, blocked, eyeTowards, plantsAround, shapeOf } from './life/seen.js';
import { surface } from './critters/library.js';
import { bodyOf, createAnimal, heightOf, lengthOf, painted } from './critters/index.js';
import { ZOOM, clamp, clearTilt, lens, lerp } from './camera.js';

export const PHOTO_WIDTH = 580, PHOTO_HEIGHT = 440;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), toward = (dt, rate) => 1 - Math.exp(-dt * rate);
const LIGHTS = {
  day: { sky: '#f4fbff', earth: '#d9cba6', sun: '#fff3d8', power: 2.35, ambient: 1.62, water: ['#8fe6d8', '#57cfd1', '#35b3cb', '#ffffff'], horizon: '#cfeef2', zenith: '#7fcdf0', cloud: '#ffffff', cloudShade: '#a9c8dc' },
  dusk: { sky: '#ffe9dc', earth: '#dcb49c', sun: '#ffc48c', power: 2.25, ambient: 1.55, water: ['#b9d9c8', '#7cc3cf', '#5a9fc0', '#fff1dc'], horizon: '#ffdcc0', zenith: '#8fb4dc', cloud: '#fff0ea', cloudShade: '#b79fc4' },
  night: { sky: '#b9ccff', earth: '#8f9cc4', sun: '#c3d6ff', power: 1.30, ambient: 1.62, water: ['#78b2bd', '#4f8fb0', '#356f98', '#d6e8f2'], horizon: '#7c9ac4', zenith: '#33508a', cloud: '#b4c4ec', cloudShade: '#4c5c96' },
  dawn: { sky: '#fff3ee', earth: '#e2cdb2', sun: '#ffdcb0', power: 2.20, ambient: 1.57, water: ['#aee4d2', '#76cfd0', '#52b2c6', '#fff6e6'], horizon: '#ffe8d4', zenith: '#9ad0ea', cloud: '#fff6f0', cloudShade: '#c3b4d4' },
};
const SUN = new THREE.Vector3(-30, 52, 26), RISE_SECONDS = 3.4;
const breathe = () => new Promise(resolve => { let done = false; const go = () => { if (!done) { done = true; resolve(); } }; requestAnimationFrame(() => setTimeout(go)); setTimeout(go, 60); });

export class IslandScene {
  // The island takes a moment to build, so it is made in pieces with a breath between them.
  static async create(container, state, callbacks = {}, progress = () => {}) {
    const scene = new IslandScene(container, state, callbacks), step = async (share, work) => { progress(share); await breathe(); work(); };
    await step(.12, () => terraces());
    await step(.34, () => { scene.land = makeLand(); scene.world.add(scene.land.group); });
    await step(.52, () => { scene.plants = plan(); });
    await step(.60, () => { scene.flora = makeFlora(scene.plants); scene.canopy = new Canopy(scene.plants); scene.world.add(scene.flora.group); const peaks = new THREE.Mesh(makePeaks(), peakMaterial()); peaks.receiveShadow = true; peaks.name = 'peaks'; scene.peaks = peaks; scene.world.add(peaks); });
    await step(.82, () => { scene.sea = makeSea(); surface.value = SEA; scene.fresh = makeFresh(); scene.sky = makeSky(); scene.world.add(scene.sea, scene.fresh, scene.sky); });
    await step(.90, () => { scene.clouds = makeClouds(); scene.world.add(scene.clouds.group); });
    await step(.96, () => { scene.crowd = new Crowd(scene.plants); scene.grown = new BirdTrees(scene, scene.plants); scene.world.add(scene.crowd.group, scene.grown.group); scene.sync({ immediate: true }); for (const id of BIRD_IDS) bodyOf(id); });
    await painted(); progress(1); scene.start(); return scene;
  }
  constructor(container, state, callbacks) {
    Object.assign(this, { container, state, callbacks, mode: 'home', following: null, insets: { left: 0, right: 0, top: 0, bottom: 0 } });
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }); this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.shadowMap.autoUpdate = false;
    this.canvas = this.renderer.domElement; this.canvas.className = 'island-canvas'; this.canvas.tabIndex = 0; this.canvas.setAttribute('aria-label', '臺灣島。左右滑動沿著島嶼移動，雙指或滾輪調整遠近。'); container.prepend(this.canvas);
    this.world = new THREE.Scene(); this.world.fog = new THREE.Fog('#cfeef2', 190, 620); this.camera = new THREE.PerspectiveCamera(45, 1, .5, 2400);
    this.ambient = new THREE.HemisphereLight('#f4fbff', '#d9cba6', 1.62); this.sun = new THREE.DirectionalLight('#fff3d8', 2.35); this.sun.castShadow = true; const { shadow } = this.sun; shadow.mapSize.set(2048, 2048); shadow.bias = -.0006; shadow.normalBias = .05; shadow.camera.near = 1; shadow.camera.far = 190; this.world.add(this.ambient, this.sun, this.sun.target);
    // Where the player is looking, how closely, and how all of that is still moving.
    this.at = new THREE.Vector3(SITES.foothill.x, SITES.foothill.floor, SITES.foothill.z); this.zoom = 1; this.wantZoom = 1; this.glide = { x: 0, z: 0 }; this.yaw = 0; this.wantYaw = 0; this.lean = 0; this.tiltNow = .58; this.goal = null; this.shift = { x: 0, y: 0 };
    this.alive = new Array(SITE_ORDER.length).fill(0); this.marks = new Map(); this.debris = new Map(); this.choices = []; this.time = 'day'; this.clock = 0; this.frame = 0; this.slow = 0; this.ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.ray = new THREE.Raycaster(); this.frustum = new THREE.Frustum(); this.bindControls(); this.resize(); this.watch = new ResizeObserver(() => this.resize()); this.watch.observe(container);
  }
  start() { const loop = now => { this.request = requestAnimationFrame(loop); this.tick(now); }; this.last = performance.now(); this.request = requestAnimationFrame(loop); }
  stop() { cancelAnimationFrame(this.request); }
  get calm() { return this.state.settings.reducedMotion; }

  resize() {
    const { width, height } = this.container.getBoundingClientRect(); this.width = Math.max(1, width); this.height = Math.max(1, height); this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(this.width, this.height, false); this.camera.aspect = this.width / this.height;
    const across = Math.min(this.width * .88, 620, this.height * (this.width > this.height ? .66 : .50) * PHOTO_WIDTH / PHOTO_HEIGHT); this.photoFrame = { width: across, height: across * PHOTO_HEIGHT / PHOTO_WIDTH }; this.callbacks.onPhotoFrameSize?.(this.photoFrame);
  }
  setInsets(next = {}, immediate = false) { this.insets = { left: 0, right: 0, top: 0, bottom: 0, ...next }; if (immediate) this.shift = this.wantedShift(); }
  // The middle of what is not covered by panels.
  wantedShift() { if (this.mode === 'photo') return { x: 0, y: 0 }; const { left, right, top, bottom } = this.insets; return { x: (left - right) / 2, y: (top - bottom) / 2 }; }

  setTime(time) { if (!LIGHTS[time]) return; const first = !this.palette; this.time = time; const l = LIGHTS[time]; this.palette = { ...l, colors: [l.sky, l.earth, l.sun, ...l.water, l.horizon, l.horizon, l.zenith, l.cloud, l.cloudShade].map(c => new THREE.Color(c)) }; if (this.crowd) this.crowd.time = time; if (first) this.light(1); }
  light(blend) {
    const u = waterUniforms, list = [this.ambient.color, this.ambient.groundColor, this.sun.color, u.shallow.value, u.middle.value, u.deep.value, u.foam.value, u.horizon.value, this.world.fog.color, this.sky?.material.uniforms.zenith.value, this.clouds?.tone, this.clouds?.shade];
    list.forEach((color, i) => color?.lerp(this.palette.colors[i], blend)); this.sun.intensity = lerp(this.sun.intensity, this.palette.power, blend); this.ambient.intensity = lerp(this.ambient.intensity, this.palette.ambient, blend);
  }

  // Brings the picture in line with the game: which homes are back, how far each has grown, who lives there.
  sync({ immediate = false, raised = null } = {}) {
    const homes = {};
    for (const { id } of HABITATS) { const entry = this.state.habitats[id]; if (!entry) continue; const i = SITES[id].region; homes[id] = residentCount(entry.animalLevel); this.alive[i] = 1; if (immediate || this.calm && raised !== id) { world.alive.value[i] = 1; world.growth.value[i] = growthOf(entry.level); } }
    if (raised && !this.calm) { this.rising = { id: raised, t: 0 }; }
    if (this.crowd) { if (raised && !this.calm) { this.later = homes; } else this.crowd.sync(homes, flocks(this.state)); this.crowd.time = this.time; this.syncTrees(immediate); }
    this.syncLitter(immediate); this.syncBottle(immediate); this.showNext(); if (immediate && this.nextId) { mist.thin.value[SITES[this.nextId].region] = 1; mist.next.value.z = 1; }
  }
  // The next home's animal waits as a shape in thin mist.
  showNext() {
    const id = HABITATS.find(area => !this.state.habitats[area.id])?.id ?? null; if (id === this.nextId) return; this.nextId = id; if (this.shade) { this.world.remove(this.shade.group); this.shade = null; } if (!id || !this.crowd) return;
    const site = SITES[id], group = new THREE.Group(), material = new THREE.MeshBasicMaterial({ color: SITES[id].sea ? '#3d6d87' : '#68838f', fog: false }), { animal } = HABITATS.find(area => area.id === id), made = createAnimal(animal, { index: 0, seed: 3 });
    material.transparent = true; made.mesh.material = material; made.mesh.renderOrder = 9; made.mesh.castShadow = false; // Drawn over the cloud and seen through it a little, so the shape is always clear.
    group.add(made.model); const sea = site.sea, x = site.x + (sea ? 0 : 1.5), z = site.z + (sea ? 3 : site.rz * .30); group.position.set(x, sea ? SEA + .1 : groundAt(x, z) + .1, z); group.rotation.y = animal === 'bat' ? 0 : 1.32; const tall = heightOf(animal), size = clamp((sea ? 12 : 6) / Math.max(tall, lengthOf(animal)), sea ? .8 : 1.4, 4); group.scale.setScalar(size); this.shade = { top: group.position.y + tall * size + 1.1, group, made, act: { bat: 'fly', dolphin: 'swim', whale: 'swim', turtle: 'rest', salmon: 'swim', frog: 'stand', macaque: 'sit' }[animal] ?? 'stand' }; if (animal === 'bat') { group.position.y += 3; this.shade.top += 3; } if (animal === 'salmon') group.position.y += .5; if (sea) { group.position.y += animal === 'dolphin' ? 2.4 : .7; made.model.rotation.x = animal === 'dolphin' ? .42 : 0; made.model.rotation.order = 'YXZ'; this.shade.top = group.position.y + tall * size + (animal === 'dolphin' ? 5.5 : 3.6); } this.world.add(group); mist.next.value.set(x, z, 0);
  }

  // ------------------------------------------------------------ litter, the bottle and the butterflies
  litterSpot(item) { const place = this.crowd.place(item.habitat), random = randomFrom(Math.round(item.angle * 9973) + item.slot * 7717 + 5); return place.spot(random, { room: .5, edge: 1.4 }); }
  syncLitter() {
    if (!this.crowd) return; const wanted = new Set(this.state.litter.map(item => item.id)); for (const [id, entry] of this.debris) if (!wanted.has(id) && !entry.going) { this.world.remove(entry.model); this.debris.delete(id); }
    for (const item of this.state.litter) { if (this.debris.has(item.id) || SITES[item.habitat]?.sea) continue; const model = makeLitter(item.style), s = this.litterSpot(item); model.scale.setScalar(1.9); model.position.set(s.x, groundAt(s.x, s.z) + .03, s.z); model.rotation.y = item.angle; this.world.add(model); this.debris.set(item.id, { id: item.id, style: item.style, model, t: 0 }); }
  }
  clearLitterEffect(id) { const entry = this.debris.get(id); if (!entry) return null; const point = this.project(entry.model.position.clone().add(up(.5))); entry.going = true; entry.t = 0; this.crowd.spray.puff({ x: entry.model.position.x, y: entry.model.position.y + .2, z: entry.model.position.z }, .5); return point; }
  focusLitter(id) { const entry = this.debris.get(id); if (entry) this.travel(entry.model.position.x, entry.model.position.z, 1.7); }
  // ------------------------------------------------------------ trees for the birds
  syncTrees(immediate = false) { this.grown?.sync(this.state, featherNow(this.state), Date.now(), immediate); }
  focusTree(key, zoom = 1.25) { const spot = this.grown?.places.get(key); if (spot) this.travel(spot.x, spot.z - 1.2, zoom); }
  focusFeather() { const { feather } = this.grown ?? {}; if (feather) this.travel(feather.spot.x, feather.spot.z, 1.7); }
  // The birds that a grown tree has drawn come in over the sea.
  // `entrance` is where they would start, or null while there is nowhere out of the picture.
  entrance(key, count) { const spot = this.grown.places.get(key); return spot && this.crowd.offStage(spot, count, (x, y, z) => this.project(tmp.set(x, y, z)).near); }
  welcome({ bird, key, count }, starts, landed) { const first = this.crowd.arrive(bird, count, this.grown.places.get(key), starts); if (first) { first.landed = landed; this.arrival = { key: first.key, until: this.clock + 20 }; } }
  syncBottle() { if (!this.crowd) return; if (this.state.bottle && !this.bottle) { this.bottle = messageBottle(); const { x, z } = SITES.dune; this.bottle.position.set(x + 12, SEA, z + 17); this.world.add(this.bottle); } if (!this.state.bottle && this.bottle) { this.world.remove(this.bottle); this.bottle = null; } }
  focusBottle() { if (this.bottle) this.travel(this.bottle.position.x, this.bottle.position.z - 3, 1.3); }
  passage(now) {
    const m = this.state.migration; if (!m) { if (this.flock?.flock.visible) { this.flock.flock.visible = false; this.flock.reset(); } return; }
    this.flock ??= (() => { const f = purplePassage(); this.world.add(f.flock); return f; })(); this.flock.flock.visible = true; this.flock.update(clamp((now - m.startedAt) / (m.endsAt - m.startedAt), 0, 1), this.at, this.clock);
  }

  // ------------------------------------------------------------ subjects
  describe(c) { const { behaviors } = getAnimal(c.id); return { id: c.id, key: c.key, model: c.model, creature: c, behavior: behaviors.find(b => b.key === c.behaviorKey) ?? behaviors[0] }; }
  subjectByKey(key) { const c = key && this.crowd?.byKey(key); return c ? this.describe(c) : null; }
  nearestSubject(id = null) { let best = null, least = Infinity; for (const c of this.crowd.all) { if (id && c.id !== id || c.gone || !id && c.free) continue; const d = Math.hypot(c.at.x - this.at.x, c.at.z - this.at.z) + (c.airborne ? 12 : 0) + (c.key === this.following ? 40 : 0); if (d < least) { least = d; best = c.key; } } return best; }
  // The next animal along, nearest first, of those not looked at lately.
  nextSubject() { const seen = this.seenKeys ??= []; if (this.following) seen.push(this.following); const near = this.crowd.all.filter(c => !c.gone && !c.airborne && !seen.includes(c.key)).sort((a, b) => Math.hypot(a.at.x - this.at.x, a.at.z - this.at.z) - Math.hypot(b.at.x - this.at.x, b.at.z - this.at.z))[0]; if (seen.length > 7) seen.shift(); return near?.key ?? this.nearestSubject(); }
  setChoices(ids) { this.choices = ids; }

  // ------------------------------------------------------------ moving the view
  setMode(mode) { if (mode === this.mode) return; this.mode = mode; if (mode === 'home') { this.follow(null); this.wantYaw = 0; this.lean = 0; this.wantZoom = clamp(this.wantZoom, .7, 1.7); } this.glide.x = this.glide.z = 0; }
  isOverview() { return false; }
  travel(x, z, zoom = null) { this.follow(null, true); this.goal = { x, z: z + 1.5 }; if (zoom) this.wantZoom = clamp(zoom, ...ZOOM); this.glide.x = this.glide.z = 0; }
  focusArea(id) { const site = SITES[id]; if (site) this.travel(site.x, site.z, site.sea ? .85 : 1.05); }
  focusSite(id) { this.focusArea(id); }
  focusLandmark(id) { this.focusArea(id); }
  focusResident(key) { const c = this.crowd.byKey(key); if (c) { this.travel(c.at.x, c.at.z, 1.7); this.arrival = { key, until: this.clock + 9 }; } }
  // Goes along with an animal without opening the camera.
  accompany(key) { const c = key && this.crowd.byKey(key); if (!c) return; this.travel(c.at.x, c.at.z, 1.6); this.beside = { key, until: this.clock + 14 }; }
  overview() { this.follow(null); this.wantZoom = ZOOM[0]; }
  start0() { const last = HABITATS.filter(area => this.state.habitats[area.id]).sort((a, b) => this.state.habitats[b.id].order - this.state.habitats[a.id].order)[0]?.id ?? 'foothill', site = SITES[last]; this.at.set(site.x, site.floor, site.z + 1.5); this.goal = null; }
  follow(key, quiet = false) {
    const c = key && this.crowd?.byKey(key), was = this.following; this.beside = null; this.following = c ? key : null;
    if (c) { this.met = this.clock; this.pitch = lowFor(c); this.lifted = 0; this.goal = null; this.ownZoom = false; this.wantZoom = this.portraitZoom(c); this.lean = 0; this.aimed = 0; this.aim(c, true); }
    if (was !== this.following && !quiet) this.callbacks.onFollow?.();
  }
  // Close enough that the animal, in the pose it is in, takes up a little over half of the frame.
  portraitZoom(c) { const { close: fov } = lens(2.4, this.camera.aspect), o = shapeOf(c, this.clock), wings = c.airborne ? c.animal.body.box.max.x * 2 * c.scale : 0, across = Math.max(o.wide, wings * (c.id === 'bat' ? .6 : .8)), long = Math.max(o.long * .80 + across * .22, across * .92), tall = Math.max(o.tall * 1.06, wings * .55), pxAtOne = this.height / (2 * Math.tan(fov / 2)), d = (c.act === 'forage' ? 1.12 : 1) * Math.max(long * pxAtOne / (this.photoFrame.width * .62), tall * pxAtOne / (this.photoFrame.height * .62), 3.8); return clamp(62 / d, .5, 16); }
  // Picks the side that shows the face, with nothing in the way.
  aim(c, first = false) {
    const target = this.focusOf(c, tmp).clone(), o = shapeOf(c, this.clock), some = o.points.filter((_, i) => i % 18 === 7), scene = this.around(c); let best = this.wantYaw, least = Infinity; const d = 62 / this.wantZoom, eye = new THREE.Vector3(), lead = c.speed > .3 && !c.airborne ? new THREE.Vector3(Math.sin(c.heading), 0, Math.cos(c.heading)).multiplyScalar(Math.min(2.4, c.speed * 1.1)) : null;
    // Low down where the face is best seen, or higher where bushes and leaves stand in between.
    // The height is chosen once, when it starts to go along. After that it only looks for another side, unless nothing else has helped for some time.
    let high = this.pitch ?? LOW; const now = high, low = lowFor(c), heights = first || this.stuck > 2 ? [low, low + .16, low + .32] : [now], walls = [0, 0];
    for (let i = 0; i < 24; i++) for (const pitch of heights) {
      const yaw = this.wantYaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 12, side = Math.abs(wrap(yaw - c.heading)), tilt = pitch; let cost = (c.act === 'nest' ? Math.abs(side - 1.95) * 1.1 : side < .35 ? .25 : side < 1.45 ? 0 : side < 1.8 ? .3 : side < 2.05 ? .7 : 1.6) + Math.abs(wrap(yaw - this.wantYaw)) * (first ? .10 : .60) + Math.abs(wrap(yaw)) * .05 + Math.abs(pitch - low) * .85 + (pitch !== now && !first ? .12 : 0); if (cost >= least) continue;
      eye.set(target.x + Math.sin(yaw) * Math.cos(tilt) * d, target.y + Math.sin(tilt) * d, target.z + Math.cos(yaw) * Math.cos(tilt) * d); eye.y = Math.max(eye.y, surfaceAt(eye.x, eye.z) + .6); const rise = this.canopy?.rise(eye.x, eye.y, eye.z) ?? 0; cost += Math.min(2.4, rise * .9);
      // Not from behind a cliff or a summit: it would only be seen from straight above, or not at all.
      // Nor where the way there leads past one.
      const wall = Math.max(0, clearTilt(target, summits, pitch, yaw, Math.min(46, d), 1.5, .5) - pitch), way = i % 2; cost += wall * 5 + (walls[way] > .25 ? 1.2 : 0); walls[way] = Math.max(walls[way], pitch === heights[0] ? wall : 0); if (cost >= least) continue;
      if (blocked(eye, eyeTowards(o, eye), { ...scene, using: null })) cost += 1.7;
      // Where it will be in a moment counts as well.
      if (lead && cost < least) { const face = tmp4.copy(eyeTowards(o, eye)).add(lead); eye.add(lead); if (blocked(eye, face, { ...scene, using: null })) cost += 1.1; eye.sub(lead); }
      if (cost < least) for (const p of some) { if (blocked(eye, tmp3.copy(p).lerp(target, .12), scene)) cost += 3.6 / some.length; if (cost >= least) break; }
      if (cost < least - 1e-6) { least = cost; best = yaw; high = pitch; } if (!i && !first && cost < .95) { i = 99; break; } // Good enough: the view stays where it is.
    }
    this.stuck = heights.length > 1 || least < 1.5 ? 0 : (this.stuck ?? 0) + 1; this.pitch = high;
    this.wantYaw = this.yaw + wrap(best - this.yaw); this.aimCost = least;
  }
  // What can get between the camera and an animal: plants, rocks and whoever else is about.
  around(c) { const n = this.plantsNear; if (!n || Math.hypot(n.x - c.at.x, n.z - c.at.z) > 3 || n.growth !== world.growth.value[SITES[c.place?.id ?? 'foothill']?.region ?? 0]) this.plantsNear = { x: c.at.x, z: c.at.z, growth: world.growth.value[SITES[c.place?.id ?? 'foothill']?.region ?? 0], list: plantsAround(this.plants, c.at.x, c.at.z, { small: c.height < .6 }) }; return { plants: this.plantsNear.list, others: this.crowd.all.filter(o => o !== c && !o.gone && !o.shy && Math.hypot(o.at.x - c.at.x, o.at.z - c.at.z) < 24), self: c, ground: !c.wet, using: ['reachUp', 'rub', 'climb', 'dig', 'forage', 'sleep'].includes(c.act) && c.thing || c.act === 'pick' && c.mate || null }; }
  focusOf(c, out) { const o = shapeOf(c, this.clock), on = c.act === 'forage' ? .62 : 0; return out.set(c.at.x + (o.x - c.at.x) * .7 + Math.sin(c.heading) * on, o.y + (c.at.y + c.lift - o.lift), c.at.z + (o.z - c.at.z) * .7 + Math.cos(c.heading) * on); } // What it is digging at belongs in the picture.
  changeZoom(multiplier, at = null) {
    const before = this.wantZoom; this.easy = 0; this.wantZoom = clamp(before * multiplier, this.mode === 'photo' ? .6 : ZOOM[0], this.mode === 'photo' ? 17 : ZOOM[1]); if (this.following) this.ownZoom = true; if (!at || this.following) return;
    // What is under the fingers stays there.
    const p = this.groundUnder(at); if (p) { const k = 1 - before / this.wantZoom; this.at.x = this.bound('x', this.at.x + (p.x - this.at.x) * k); this.at.z = this.bound('z', this.at.z + (p.z - this.at.z) * k); this.goal = null; }
  }
  bound(axis, v) { return axis === 'x' ? clamp(v, -205, 212) : clamp(v, -108, 118); }
  groundUnder({ x, y }) { this.ray.setFromCamera(ndc.set(x / this.width * 2 - 1, 1 - y / this.height * 2), this.camera); const { origin, direction } = this.ray.ray; if (direction.y > -.02) return null; const t = (this.at.y - origin.y) / direction.y; return t > 0 && t < 900 ? origin.clone().addScaledVector(direction, t) : null; }
  // How large the lens makes things, next to the one used for portraits.
  get scale() { return Math.tan((this.fov ?? .9) / 2) / Math.tan(26 * Math.PI / 180); }
  // One screen pixel in the world, at the middle of the view.
  get perPixel() { return 2 * this.distance * Math.tan(this.fov / 2) / this.height; }
  pan(dx, dy) {
    if (this.following) { this.wantYaw -= dx * .0062; this.yaw = lerp(this.yaw, this.wantYaw, .5); this.lean = clamp(this.lean + dy * .0032, -.30, .75); this.aimed = this.clock + 7; this.turned = this.clock; return; }
    this.beside = null; this.goal = null; const k = this.perPixel, c = Math.cos(this.yaw), s = Math.sin(this.yaw), ax = -dx * k, az = -dy * k / Math.max(.45, Math.sin(this.tiltNow)); this.at.x = this.bound('x', this.at.x + ax * c + az * s); this.at.z = this.bound('z', this.at.z - ax * s + az * c);
  }

  bindControls() {
    const pointers = new Map(); let tap = null, spread = 0, lock = null, history = [];
    const { canvas } = this, point = e => ({ x: e.clientX, y: e.clientY });
    canvas.addEventListener('pointerdown', e => {
      if (e.button !== 0 && e.pointerType === 'mouse') return; try { canvas.setPointerCapture(e.pointerId); } catch { /* A pointer can be gone already. */ } pointers.set(e.pointerId, point(e)); this.glide.x = this.glide.z = 0; this.held = true;
      if (pointers.size === 1) { tap = { ...point(e), moved: false }; lock = null; history = []; } else { const [a, b] = pointers.values(); spread = Math.hypot(a.x - b.x, a.y - b.y); if (tap) tap.moved = true; }
      this.container.classList.add('dragging');
    });
    canvas.addEventListener('pointermove', e => {
      const old = pointers.get(e.pointerId); if (!old) return; const now = point(e); pointers.set(e.pointerId, now);
      if (pointers.size === 2) { const [a, b] = pointers.values(), d = Math.hypot(a.x - b.x, a.y - b.y); if (spread > 8 && d > 8) this.changeZoom(d / spread, this.localPoint((a.x + b.x) / 2, (a.y + b.y) / 2)); spread = d; if (!this.following) this.pan((now.x - old.x) / 2, (now.y - old.y) / 2); return; }
      if (!tap) return; if (!tap.moved && Math.hypot(now.x - tap.x, now.y - tap.y) <= 8) return;
      if (!tap.moved) { tap.moved = true; const dx = now.x - tap.x, dy = now.y - tap.y; lock = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'x' : 'free'; }
      let dx = now.x - old.x, dy = now.y - old.y; history.push({ t: performance.now(), dx, dy }); if (history.length > 8) history.shift();
      // A sideways swipe stays on its line until the finger clearly goes up or down.
      if (lock === 'x' && !this.following) { tap.drift = (tap.drift ?? 0) + dy; if (Math.abs(tap.drift) > 56 && Math.abs(tap.drift) > Math.abs(now.x - tap.x) * .8) lock = 'free'; else dy = 0; }
      this.along = lock === 'x'; this.pan(dx, dy);
    });
    // A drag may begin on a marker that stands over the island: `from` is where the finger came down.
    this.grab = (e, from) => { try { canvas.setPointerCapture(e.pointerId); } catch { return; } pointers.set(e.pointerId, from); this.glide.x = this.glide.z = 0; this.held = true; tap = { ...from, moved: false }; lock = null; history = []; this.container.classList.add('dragging'); };
    const end = e => {
      if (!pointers.delete(e.pointerId) || pointers.size) return; this.held = false; this.container.classList.remove('dragging');
      if (tap && !tap.moved && e.type === 'pointerup') this.pick(e); else if (tap?.moved && !this.following) { const now = performance.now(), recent = history.filter(h => now - h.t < 110), span = Math.max(16, now - (recent[0]?.t ?? now)), v = recent.reduce((s, h) => [s[0] + h.dx, s[1] + h.dy], [0, 0]).map(d => d / span * 1000); if (recent.length > 1) { this.glide.x = clamp(v[0], -3200, 3200); this.glide.z = lock === 'x' ? 0 : clamp(v[1], -2200, 2200); } }
      tap = null;
    };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', e => { e.preventDefault(); if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { this.along = true; this.pan(-e.deltaX, 0); } else this.changeZoom(Math.exp(-e.deltaY * .0012), this.localPoint(e.clientX, e.clientY)); }, { passive: false });
    canvas.addEventListener('keydown', e => { const arrows = { ArrowLeft: [70, 0], ArrowRight: [-70, 0], ArrowUp: [0, 55], ArrowDown: [0, -55] }; if (arrows[e.key]) { e.preventDefault(); this.along = e.key === 'ArrowLeft' || e.key === 'ArrowRight'; this.pan(...arrows[e.key]); } if (['+', '=', '-'].includes(e.key)) { e.preventDefault(); this.changeZoom(e.key === '-' ? .86 : 1.16); } });
  }
  localPoint(x, y) { const box = this.canvas.getBoundingClientRect(); return { x: x - box.left, y: y - box.top }; }

  // A tap: the nearest thing under the finger, animals first.
  pick(event) {
    const p = this.localPoint(event.clientX, event.clientY), reach = event.pointerType === 'mouse' ? 26 : 38; let best = null, least = Infinity;
    for (const c of this.crowd.all) { if (!c.near) continue; const q = this.project(c.middle); if (!q.near) continue; const r = Math.max(reach, (Math.max(c.height, c.length) * .5) / (this.perPixel * q.depth / this.distance)), d = Math.hypot(p.x - q.x, p.y - q.y); if (d < r && d / r < least) { least = d / r; best = c; } }
    if (this.mode === 'home') {
      for (const { id, model, going } of this.debris.values()) { const q = this.project(model.position); if (!going && q.near && Math.hypot(p.x - q.x, p.y - q.y) < 30 && (!best || least > .5)) { this.callbacks.onLitter?.(id); return; } }
      if (this.bottle) { const q = this.project(this.bottle.position); if (q.near && Math.hypot(p.x - q.x, p.y - q.y) < 40) { this.callbacks.onBottle?.(); return; } }
      if (best) { best.wave?.(); this.callbacks.onAnimal?.(best.id, this.describe(best).behavior, best.key); return; }
      const g = this.groundUnder(p); if (!g) return; let area = null; for (const { id } of HABITATS) { const site = SITES[id]; if (site.sea ? Math.hypot((g.x - site.x) / site.rx, (g.z - site.z) / site.rz) < 1 : polygonDistance(site.polygon, g.x, g.z) > -4) { area = id; break; } } this.callbacks.onGround?.(area, landDistance(g.x, g.z) > 0); return;
    }
    if (best) this.follow(this.following === best.key ? null : best.key);
  }
  project(v) { const q = tmp2.copy(v).project(this.camera), depth = this.camera.position.distanceTo(v); return { x: (q.x + 1) * this.width / 2, y: (1 - q.y) * this.height / 2, depth, visible: Math.abs(q.x) < .97 && Math.abs(q.y) < .95 && q.z < 1, near: Math.abs(q.x) < 1.15 && Math.abs(q.y) < 1.15 && q.z < 1 }; }

  // ------------------------------------------------------------ every frame
  tick(now) {
    const real = Math.min(.25, (now - this.last) / 1000), dt = Math.min(.05, real); this.last = now; if (document.hidden) return; this.frame++; this.clock += dt; this.pace(real); this.step(dt, Date.now()); this.draw();
  }
  // Fewer pixels when the phone cannot keep up.
  pace(real) { this.slow += ((real > .030 ? 1 : 0) - this.slow) * .02; if (this.frame > 120 && this.frame % 60 === 0 && this.slow > .55 && this.ratio > 1) { this.ratio = Math.max(1, this.ratio - .25); this.slow = .2; this.resize(); } }
  step(dt, now) {
    world.time.value = this.clock * (this.calm ? .4 : 1); this.light(toward(dt, .9)); this.grow(dt);
    // The sea is drawn first where something swims under it, and otherwise last, so hidden water costs nothing.
    this.sea.renderOrder = ['estuary', 'deep-water', 'turtle-shore'].some(id => this.state.habitats[id] && Math.hypot(SITES[id].x - this.at.x, SITES[id].z - this.at.z) < 100) ? -2 : 1;
    this.move(dt); this.place(dt); this.frustum.setFromProjectionMatrix(matrix.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    this.crowd.update(dt, { eye: this.camera.position, focus: this.at, frustum: this.frustum, far: 210 / this.scale, fine: 52 / this.scale, subject: this.following }); if (this.frame % 8 === 1) this.flora.focus(this.camera.position, this.scale);
    if (this.shade) { this.shade.made.puppet.update(dt, { act: this.shade.act, T: 6, speed: 0, turn: 0, arch: this.shade.act === 'swim' ? .9 : 0, effort: .5, phase: this.clock * .35 }); }
    for (const [id, entry] of this.debris) { entry.t += dt; for (const { mesh, phase, offsetX } of entry.model.userData.stink ?? []) { const u = (entry.t * .45 + phase) % 1; mesh.position.y = .2 + u * .55; mesh.position.x = offsetX + Math.sin(entry.t * 2 + phase) * .05; mesh.material.opacity = .45 * Math.sin(u * Math.PI); } if (entry.going) { entry.model.scale.setScalar(1.9 * Math.max(0, 1 - entry.t * 3)); if (entry.t > .35) { this.world.remove(entry.model); this.debris.delete(id); } } }
    if (this.bottle) { this.bottle.position.y = SEA + .28 + Math.sin(this.clock * 1.6) * .10; this.bottle.rotation.set(Math.sin(this.clock) * .16, this.clock * .2, 1.0 + Math.sin(this.clock * 1.2) * .14); }
    this.grown.update(this.state, now, dt, this.clock); this.passage(now); this.report(now);
  }
  // Colours spread, clouds roll away and plants come up, each in its own time.
  grow(dt) {
    const { alive, growth } = world, rise = this.calm ? 9 : 1 / RISE_SECONDS;
    for (const { id } of HABITATS) { const entry = this.state.habitats[id], i = SITES[id].region; if (!entry) { alive.value[i] = growth.value[i] = 0; continue; } alive.value[i] = Math.min(1, alive.value[i] + dt * rise); const want = alive.value[i] < .30 ? 0 : growthOf(entry.level); growth.value[i] = Math.min(want, growth.value[i] + dt * (this.calm ? 9 : .55)); }
    const next = this.nextId ? SITES[this.nextId].region : -1; mist.thin.value.forEach((v, i) => { mist.thin.value[i] = lerp(v, i === next ? 1 : 0, toward(dt, 1.4)); }); mist.next.value.z = lerp(mist.next.value.z, this.shade ? 1 : 0, toward(dt, 1.1));
    if (this.rising) { this.rising.t += dt; if (this.rising.t > RISE_SECONDS * .62 && this.later) { this.crowd.sync(this.later, flocks(this.state)); this.later = null; } if (this.rising.t > RISE_SECONDS) this.rising = null; }
  }
  move(dt) {
    const c = this.following && this.crowd.byKey(this.following); if (this.following && !c) this.follow(null); this.zoom = Math.exp(lerp(Math.log(this.zoom), Math.log(this.wantZoom), toward(dt, c && this.clock < (this.easy ?? 0) ? 1.1 : 5)));
    let y;
    if (c) {
      // What it moves, the view moves with it, so a bird in full flight stays where it is in the frame; the rest is eased.
      const last = this.lastAt; if (last && last.c === c && Math.hypot(c.at.x - last.x, c.at.z - last.z) < 1) { this.at.x += c.at.x - last.x; this.at.z += c.at.z - last.z; this.at.y += (c.at.y - last.y) * (c.airborne || c.wet || c.jump ? .9 : 0); } this.lastAt = { c, x: c.at.x, y: c.at.y, z: c.at.z };
      const f = this.focusOf(c, tmp), k = toward(dt, 7); this.at.x = lerp(this.at.x, f.x, k); this.at.z = lerp(this.at.z, f.z, k); y = f.y; // A new side is looked for now and then, and soon when something has come in between. The player's own choice is left alone for a while.
      if (this.clock > (this.aimed ?? 0) || !this.held && this.clock > (this.turned ?? -9) + 2.2 && this.clock > (this.lookedAt ?? 0) + .7 && this.covered(c)) { this.lookedAt = this.clock; this.aimed = this.clock + 1.6; this.aim(c); if (!this.ownZoom) { const z = this.portraitZoom(c); if (z / this.wantZoom > 1.6 || z / this.wantZoom < .78) { this.wantZoom = z; this.easy = this.clock + 4; } } } }
    else {
      const b = this.beside && this.crowd.byKey(this.beside.key); if (b && this.clock < this.beside.until) this.goal = { x: b.at.x, z: b.at.z + 1 }; else this.beside = null;
      if (this.goal) { const k = toward(dt, 3.4), { x } = this.goal, z = this.goal.z + (this.lookHeight() - .8 - Math.max(SEA, groundAt(x, this.goal.z))) / Math.tan(this.tiltNow); this.at.x = lerp(this.at.x, x, k); this.at.z = lerp(this.at.z, z, k); if (!this.beside && Math.hypot(x - this.at.x, z - this.at.z) < .05 && Math.abs(this.lookHeight() - this.at.y) < .05) this.goal = null; }
      else {
        if (Math.abs(this.glide.x) + Math.abs(this.glide.z) > 4) { const { along } = this; this.pan(this.glide.x * dt, this.glide.z * dt); this.along = along; const drag = Math.exp(-dt * 3.1); this.glide.x *= drag; this.glide.z *= drag; } else this.glide.x = this.glide.z = 0;
        // Sweeping along the island, the view drifts in or out to the homes it passes.
        if (this.mode === 'home' && this.along && (this.held || this.glide.x)) { let best = null, least = Infinity; for (const { id } of HABITATS) { const s = SITES[id], d = Math.abs(s.x - this.at.x) + Math.abs(s.z - this.at.z) * .55 + (this.state.habitats[id] || id === this.nextId ? 0 : 14); if (d < least) { least = d; best = s; } } this.at.z = lerp(this.at.z, best.z + 1.5, toward(dt, Math.max(.7, 2.2 * (1 - least / 50)))); this.at.x = clamp(this.at.x, SHORE[0], SHORE[1]); }
      }
      y = this.lookHeight();
    }
    if (c) this.at.y = lerp(this.at.y, y, toward(dt, c.airborne || c.wet || c.jump || c.aloft || this.clock < this.met + 1.5 ? 7 : 2)); // A bob of the back is not worth a bob of the whole view.
    else {
      // Where the land rises or falls, the camera slides along its own line of sight. What is in the middle of the picture stays there,
      // and the coast and the sky beyond it keep still, instead of the whole view bobbing up and down with every terrace.
      const sought = !!this.goal, rise = (y - this.at.y) * toward(dt, this.goal ? 3.4 : this.held || this.glide.x || this.glide.z ? .8 : Math.abs(this.wantZoom / this.zoom - 1) > .02 ? 1.2 : 0), back = rise / Math.tan(this.tiltNow); this.at.y += rise; if (!sought) { this.at.x += Math.sin(this.yaw) * back; this.at.z += Math.cos(this.yaw) * back; }
    }
    const swing = (this.wantYaw - this.yaw) * toward(dt, c ? 3.0 : 5), most = c && this.clock > (this.met ?? 0) + 1.5 ? 1.25 * dt : c ? 9 : 2.2 * dt; this.yaw += clamp(swing, -most, most); const s = this.wantedShift(), k = toward(dt, 6); this.shift.x = lerp(this.shift.x, s.x, k); this.shift.y = lerp(this.shift.y, s.y, k);
  }
  // The height of the land in view, evened out over some distance.
  lookHeight() { const { x, z } = this.goal ?? this.at; let sum = 0; for (const [a, b] of AROUND) sum += Math.max(SEA, groundAt(x + a, z + b)); return sum / AROUND.length + .8; }
  place(dt = 1 / 60) {
    const l = lens(this.zoom, this.camera.aspect), c = this.following && this.crowd.byKey(this.following); // Changing over from one lens to the other keeps everything the same size on the screen.
    this.long = lerp(this.long ?? 1, c ? 0 : 1, .09); this.fov = lerp(l.close, l.fov, this.long); this.distance = lerp(62 / this.zoom, l.distance * Math.tan(l.fov / 2) / Math.tan(l.close / 2), this.long) * Math.tan(l.close / 2) / Math.tan(this.fov / 2); let tilt = l.tilt;
    // Only a portrait looks further down to see over a cliff. The view of the land keeps its angle: homes are laid out so that nothing stands in front of them.
    if (c && (this.frame % 2 || !this.needTilt)) this.needTilt = clearTilt(this.at, summits, LOW, this.wantYaw, Math.min(46, this.distance), 1.1, .5); if (!c) this.needTilt = 0;
    // While it goes along with an animal the camera keeps its height: if it rose and sank with every bush in between, the trees would seem to
    // grow and shrink. Leaves that come
    // right in front of the lens dissolve instead. Only where a cliff would hide the animal does it glide up, and then stays there for a while.
    if (c) {
      const need = this.needTilt; if (need > this.pitch + .01 && this.clock > this.met + 1.5) { this.lifted = Math.max(this.lifted ?? 0, need); this.liftedAt = this.clock; } else if (this.clock > (this.liftedAt ?? 0) + 4) this.lifted = 0;
      const want = Math.max(this.pitch ?? LOW, this.lifted ?? 0), first = this.clock < this.met + 1.4, most = first ? 1.2 : this.needTilt > this.level + .2 ? .45 : .11, pace = clamp((want - this.level) * (first ? 4 : 1.1), -most, most); this.tip = lerp(this.tip ?? 0, pace, toward(dt, first ? 9 : 2.2)); this.level += this.tip * dt; this.tiltNow = this.level + this.lean;
    } else { this.tiltNow = lerp(this.tiltNow, tilt, .10); this.level = this.tiltNow; this.tip = 0; }
    const { camera, distance: d, yaw } = this, t = this.tiltNow; camera.position.set(this.at.x + Math.sin(yaw) * Math.cos(t) * d, this.at.y + Math.sin(t) * d, this.at.z + Math.cos(yaw) * Math.cos(t) * d); const floor = surfaceAt(camera.position.x, camera.position.z) + .6;
    if (c) { this.over = lerp(this.over ?? 0, Math.max(0, floor - camera.position.y), toward(dt, 5)); camera.position.y += this.over; this.back = 0; }
    else {
      // Close to a summit it backs away along the same line, and never tips up.
      let far = 0; for (let i = 0; i < 24 && this.at.y + Math.sin(t) * (d + far) < surfaceAt(this.at.x + Math.sin(yaw) * Math.cos(t) * (d + far), this.at.z + Math.cos(yaw) * Math.cos(t) * (d + far)) + .8; i++) far += 1.5;
      this.back = lerp(this.back ?? 0, far, .10); if (this.back > .01) camera.position.set(this.at.x + Math.sin(yaw) * Math.cos(t) * (d + this.back), this.at.y + Math.sin(t) * (d + this.back), this.at.z + Math.cos(yaw) * Math.cos(t) * (d + this.back));
    }
    camera.lookAt(this.at); nearLens.value = 1.4;
    camera.fov = this.fov / RAD; camera.near = Math.max(.12, d * .02); camera.setViewOffset(this.width, this.height, -this.shift.x, -this.shift.y, this.width, this.height); camera.updateMatrixWorld(); this.sky.position.copy(camera.position); this.world.fog.near = 150 + d; this.world.fog.far = 520 + d * 2;
    const span = clamp(d * this.scale * .72, 9, 62), snap = span / 512; this.sun.target.position.set(Math.round(this.at.x / snap) * snap, this.at.y, Math.round((this.at.z - span * .12) / snap) * snap); this.sun.position.copy(this.sun.target.position).add(SUN); this.sun.target.updateMatrixWorld(); const cam = this.sun.shadow.camera; if (Math.abs(cam.right - span) > span * .06) { cam.left = cam.bottom = -span; cam.right = cam.top = span; cam.updateProjectionMatrix(); this.sun.shadow.normalBias = .02 + span * .0011; }
  }
  draw() { if (this.frame % (this.slow > .5 ? 3 : 1) === 0) this.renderer.shadowMap.needsUpdate = true; this.renderer.render(this.world, this.camera); }

  // Tells the page where its markers go.
  report(now) {
    const { callbacks, state } = this;
    const head = c => tmp.set(c.at.x, c.at.y + c.lift + c.height + .35, c.at.z);
    if (this.mode === 'home') {
      callbacks.onHeartPositions?.(Object.entries(state.fieldHearts).flatMap(([key, heart]) => { if (now < heart.opensAt || now >= heart.opensAt + FIELD_HEART_MS) return []; const c = this.crowd.byKey(key); return c ? [{ id: key, point: c.near ? this.project(head(c)) : null }] : []; }));
      callbacks.onLitterPositions?.([...this.debris.values()].filter(e => !e.going).map(e => ({ id: e.id, style: e.style, point: this.project(tmp.copy(e.model.position).add(up(.9))) }))); callbacks.onBottlePosition?.(this.bottle ? this.project(tmp.copy(this.bottle.position).add(up(1.4))) : null);
      callbacks.onChoicePositions?.(this.choices.map(id => { const s = SITES[id]; return { id, point: this.shade && id === this.nextId ? this.project(tmp.set(this.shade.group.position.x, this.shade.top, this.shade.group.position.z)) : this.project(tmp.set(s.x, s.floor + 4, s.z)) }; }));
      const { feather, trees } = this.grown; callbacks.onFeatherPosition?.(feather ? this.project(tmp.set(feather.spot.x, feather.spot.y + feather.high + .2, feather.spot.z)) : null);
      callbacks.onTreePositions?.([...trees.values()].filter(({ key }) => state.trees[key] && !state.trees[key].arrived).map(entry => ({ id: entry.key, share: growthAt(state.trees[entry.key], now), point: this.project(tmp.set(entry.item.x, this.grown.top(entry) + .3, entry.item.z)) })));
      const a = this.arrival && this.clock < this.arrival.until ? this.crowd.byKey(this.arrival.key) : null; callbacks.onArrivalPosition?.(this.arrival?.key, a ? this.project(head(a)) : null);
      const down = (this.at.y - .8 - Math.max(SEA, groundAt(this.at.x, this.at.z))) / Math.tan(this.tiltNow); callbacks.onView?.({ x: this.at.x - Math.sin(this.yaw) * down, z: this.at.z - Math.cos(this.yaw) * down });
    } else if (this.frame % 2 === 0) { const subject = this.framedWildlife(); callbacks.onFramedWildlife?.(subject, subject ? this.framing(subject) : null); }
  }

  // ------------------------------------------------------------ the camera
  // How an animal sits in the frame, in frame widths: 1 is the edge.
  measure(c) {
    const fx = this.photoFrame.width / this.width, fy = this.photoFrame.height / this.height; let left = 9, right = -9, low = 9, high = -9; const o = shapeOf(c, this.clock, .02);
    for (const p of o.points) { const q = tmp2.copy(p).project(this.camera); if (q.z > 1) return null; left = Math.min(left, q.x / fx); right = Math.max(right, q.x / fx); low = Math.min(low, q.y / fy); high = Math.max(high, q.y / fy); }
    const f = tmp2.copy(eyeTowards(o, this.camera.position)).project(this.camera); return { left, right, low, high, size: Math.max((right - left) / 2, (high - low) / 2), x: (left + right) / 2, y: (low + high) / 2, face: Math.max(Math.abs(f.x / fx), Math.abs(f.y / fy)) };
  }
  framedWildlife() {
    if (this.following) { const c = this.crowd.byKey(this.following); return c?.near ? this.describe(c) : null; }
    let best = null, least = Infinity; for (const c of this.crowd.all) { if (!c.near || c.gone) continue; const q = tmp2.copy(c.middle).project(this.camera), x = q.x * this.width / this.photoFrame.width, y = q.y * this.height / this.photoFrame.height; if (Math.abs(x) > 1 || Math.abs(y) > 1 || q.z > 1) continue; const d = Math.hypot(x, y); if (d < least) { least = d; best = c; } } return best && this.describe(best);
  }
  // 'good', or what to change.
  framing(subject = this.framedWildlife()) {
    if (!subject) return null; const c = subject.creature, m = this.measure(c); if (!m || m.size < .14) return 'tiny'; if (this.isUnder(c)) return 'under'; if (m.size > 1.02) return 'near'; if (m.size < .35) return 'far'; if (Math.max(Math.abs(m.x), Math.abs(m.y)) > .46 || m.face > .94) return 'edge'; if (this.tiltNow > .95) return 'steep'; return this.covered(c) ? 'hidden' : this.turnedAway(c) ? 'back' : 'good';
  }
  // A dolphin or a whale that is wholly under water is only a shape: no picture until it comes up.
  isUnder(c) { if (!['dolphin', 'whale'].includes(c.id)) return false; const { points } = shapeOf(c, this.clock); return points.filter(p => p.y > SEA + .02).length < points.length * (c.id === 'whale' ? .03 : .20); }
  // Its face, or most of its body, is behind something.
  covered(c) {
    if (this.cover?.key === c.key && Math.abs(this.clock - this.cover.at) < .2) return this.cover.is; const o = shapeOf(c, this.clock), eye = this.camera.position, goal = this.at, scene = this.around(c), middle = new THREE.Vector3(o.x, o.y, o.z);
    let is = !!blocked(eye, eyeTowards(o, eye), { ...scene, using: null }); if (!is) { const some = o.points.filter((_, i) => i % 12 === 5); is = some.filter(p => blocked(eye, tmp3.copy(p).lerp(middle, .12), scene)).length > some.length * .30; } this.cover = { key: c.key, at: this.clock, is }; return is;
  }
  // Seen from behind there is no face in the picture.
  turnedAway(c) { const { x, z } = this.camera.position; return c.act !== 'curl' && Math.abs(wrap(Math.atan2(x - c.at.x, z - c.at.z) - c.heading)) > 2.12; }
  // Another kind of animal in the same picture, clearly visible.
  companion(subject) { const own = this.measure(subject.creature), eye = this.camera.position; let best = null, size = .16; for (const c of this.crowd.all) { if (!c.near || c.id === subject.id || c.middle.distanceTo(eye) > this.distance * 3) continue; const m = this.measure(c); if (!m || m.size < size || Math.abs(m.x) > .92 || Math.abs(m.y) > .92 || m.size > 1.2) continue; const w = Math.min(m.right, own?.right ?? 0) - Math.max(m.left, own?.left ?? 0), h = Math.min(m.high, own?.high ?? 0) - Math.max(m.low, own?.low ?? 0); if (own && w > 0 && h > 0 && w * h > .45 * (m.right - m.left) * (m.high - m.low)) continue; if (blocked(eye, eyeTowards(c.shape, eye), { ...this.around(subject.creature), others: [subject.creature], self: c })) continue; size = m.size; best = c; } return best ? this.describe(best) : null; }
  capture() {
    const subject = this.framedWildlife(); if (!subject) return null; this.renderer.render(this.world, this.camera);
    const paper = document.createElement('canvas'); paper.width = PHOTO_WIDTH; paper.height = PHOTO_HEIGHT; const source = this.canvas, w = this.photoFrame.width / this.width * source.width, h = this.photoFrame.height / this.height * source.height; paper.getContext('2d').drawImage(source, (source.width - w) / 2, (source.height - h) / 2, w, h, 0, 0, PHOTO_WIDTH, PHOTO_HEIGHT);
    return { subject, framing: this.framing(subject), companion: this.companion(subject), image: paper.toDataURL('image/jpeg', .76) };
  }
}
const summits = (x, z) => surfaceAt(x, z, .97);
// How far a sweep goes: to just past the last home at either end.
const SHORE = [Math.min(...HABITATS.map(({ id }) => SITES[id].x)) - 4, Math.max(...HABITATS.map(({ id }) => SITES[id].x)) + 4];
const AROUND = [[0, 0], ...[4, 9, 14].flatMap((r, k) => Array.from({ length: 6 }, (_, i) => [Math.cos(i * 1.047 + k * .5) * r, Math.sin(i * 1.047 + k * .5) * r]))], LOW = .36, lowFor = c => c.height < 1.35 ? .52 : c.height < 2 ? .44 : LOW, RAD = Math.PI / 180, tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), tmp3 = new THREE.Vector3(), tmp4 = new THREE.Vector3(), ndc = new THREE.Vector2(), matrix = new THREE.Matrix4(), upward = new THREE.Vector3(), up = h => upward.set(0, h, 0);
