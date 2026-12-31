// Runs the whole island without a screen and watches how everyone moves.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import test from 'node:test';
import assert from 'node:assert/strict';
import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { lens } from '../src/camera.js';
import { ANIMALS } from '../src/data.js';
import { createAnimal, unpack } from '../src/critters/index.js';
import { Crowd } from '../src/life/crowd.js';
import { Flight } from '../src/life/flight.js';
import { SITES, SITE_ORDER, groundAt, poolDistance, poolsOf } from '../src/world/geo.js';
import { gapOf, strip } from '../src/life/company.js';
import { plan, solidRadius } from '../src/world/flora.js';
import { world } from '../src/world/land.js';

const file = gunzipSync(readFileSync(new URL('../src/critters/animals.bin', import.meta.url))); unpack(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

test('每種動物都是一整片平滑的皮，近看夠細、遠看夠輕', () => {
  for (const { id, name } of ANIMALS) {
    const { mesh, body } = createAnimal(id); const [near, far] = body.geometry(false), triangles = near.index.count / 3; assert.ok(triangles > 2000 && triangles < 16000, `${name} ${triangles}`); assert.ok(far.index.count < near.index.count * .5, name);
    // Smooth: neighbouring corners of a triangle point nearly the same way almost everywhere.
    const n = near.getAttribute('normal'), at = near.index.array; let sharp = 0; for (let i = 0; i < at.length; i += 3) { const [a, b] = [at[i], at[i + 1]]; if (n.getX(a) * n.getX(b) + n.getY(a) * n.getY(b) + n.getZ(a) * n.getZ(b) < .5) sharp++; }
    assert.ok(sharp / triangles < .10, `${name} has ${(sharp / triangles * 100).toFixed(0)}% sharp corners`); assert.ok(mesh.isSkinnedMesh);
  }
});

test('飛行時頭永遠朝著前進的方向，轉彎不急', () => {
  let seed = 3; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 60; k++) {
    const from = { x: r() * 100 - 50, y: 4, z: r() * 60 - 30 }, to = { x: r() * 100 - 50, y: 6, z: r() * 60 - 30 }; if (Math.hypot(to.x - from.x, to.z - from.z) < 6) continue;
    from.heading = Math.atan2(to.x - from.x, to.z - from.z) + (r() - .5) * 1.1; const flight = new Flight(from, to, { pace: 6 }), bird = { at: { x: from.x, y: 4, z: from.z, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }, heading: from.heading, turn: 0 };
    for (let i = 0; i < 4000; i++) { const { x, z } = bird.at, done = flight.carry(bird, 1 / 30), dx = bird.at.x - x, dz = bird.at.z - z; if (Math.hypot(dx, dz) > .02) assert.ok(Math.abs(wrap(Math.atan2(dx, dz) - bird.heading)) < .8, `flight ${k}`); if (done) break; } assert.ok(Math.hypot(bird.at.x - to.x, bird.at.z - to.z) < .1);
  }
});

test('全島跑四分鐘：沒有動物倒退、橫移、瞬移或離開地面，鳥會飛也會下地，動物會去鄰居家', () => {
  world.alive.value.fill(1); world.growth.value.fill(13); const crowd = new Crowd(plan()); crowd.sync(Object.fromEntries(SITE_ORDER.map(id => [id, 3])), { magpie: 5, barbet: 3, eagle: 2, pheasant: 3 });
  const dt = 1 / 20, last = new Map(), bad = {}, seen = {}, ground = new Set(), air = new Set(); let guests = 0, frames = 0; const fault = (c, what) => { const key = `${c.id} ${what}`; bad[key] = (bad[key] ?? 0) + 1; };
  for (let f = 0; f < 4 * 60 / dt; f++) {
    crowd.time = ['day', 'dusk', 'night', 'dawn'][Math.floor(f * dt / 60) % 4]; const s = SITES[SITE_ORDER[Math.floor(f * dt / 13) % SITE_ORDER.length]]; crowd.focus.set(s.x, s.floor, s.z); if (f % 600 === 300) crowd.sendVisitor?.(); crowd.update(dt); frames++;
    for (const c of crowd.all) {
      (seen[c.id] ??= new Set()).add(c.behaviorKey); if (c.guest) guests++; const now = { x: c.at.x, y: c.at.y + c.lift, z: c.at.z }, was = last.get(c); last.set(c, now); if (![now.x, now.y, now.z, c.heading, c.pitch].every(Number.isFinite)) { fault(c, 'NaN'); continue; }
      if (c.free) (c.airborne ? air : c.spot?.ground ? ground : air).add(c.id); if (!was) continue; const dx = now.x - was.x, dz = now.z - was.z, speed = Math.hypot(dx, dz) / dt; if (speed > 9) fault(c, 'jumps'); if (Math.abs(now.y - was.y) / dt > 9) fault(c, 'falls');
      if (speed > .3 && c.id !== 'fiddlercrab' && !c.aloft && !c.nudged) { const off = Math.abs(wrap(Math.atan2(dx, dz) - c.heading)); if (off > 1.2) fault(c, 'goes backwards'); }
      if (!c.airborne && !c.free && !c.wet && !c.perched && !c.leap && !c.aloft && !c.lift && !['turtle', 'salmon', 'frog', 'bat', 'dolphin', 'whale', 'spoonbill'].includes(c.id) && Math.abs(now.y - groundAt(now.x, now.z)) > .6) fault(c, 'is off the ground');
    }
  }
  for (const [what, n] of Object.entries(bad)) assert.ok(n < 12, `${what}, ${n} times`); assert.ok(guests > frames * .2, 'someone is usually visiting'); assert.deepEqual([...ground].sort(), ['barbet', 'eagle', 'magpie', 'pheasant'].filter(id => ground.has(id))); assert.ok(ground.has('magpie') && ground.has('pheasant') && air.has('magpie') && air.has('eagle'));
  for (const { id, name, behaviors } of ANIMALS) assert.ok([...seen[id] ?? []].some(key => behaviors.some(b => b.key === key)), `${name} does nothing known`);
});

test('牠們不會疊在一起，不會穿過灌木和岩石，不會走進水裡，也不會原地踏步或被推著滑', () => {
  world.alive.value.fill(1); world.growth.value.fill(13); const list = plan(), solid = list.filter(p => solidRadius(p.kind) > 0), crowd = new Crowd(list); crowd.sync(Object.fromEntries(SITE_ORDER.map(id => [id, 5])), { magpie: 5, barbet: 3, eagle: 2, pheasant: 3 });
  const dt = 1 / 20, all = {}, together = {}, inside = {}, swims = {}, treads = {}, slides = {}, trace = new Map(), WALKS = new Set(['walk', 'bound', 'hop', 'trot', 'gallop', 'scuttle', 'crutch']), add = (o, id) => { o[id] = (o[id] ?? 0) + 1; }, wades = new Set(['frog', 'salmon', 'spoonbill', 'turtle', 'mudskipper', 'fiddlercrab']);
  for (let f = 0; f < 3.5 * 60 / dt; f++) {
    crowd.time = ['day', 'dusk', 'night', 'dawn'][Math.floor(f * dt / 52) % 4]; const s = SITES[SITE_ORDER[Math.floor(f * dt / 13) % SITE_ORDER.length]]; crowd.focus.set(s.x, s.floor, s.z); crowd.update(dt);
    // Legs that walk take the body somewhere, and nothing is pushed backwards or sideways over the ground.
    for (const c of crowd.all) {
      if (c.gone || c.airborne) { trace.delete(c); continue; } const t = trace.get(c) ?? []; trace.set(c, t); const was = t.at(-1); t.push({ x: c.at.x, z: c.at.z, act: c.act }); if (t.length > 21) t.shift(); if (f * dt < 8 || !was) continue; add(all, `${c.id}*`);
      if (t.length === 21 && WALKS.has(c.act) && t.every(e => e.act === c.act) && Math.hypot(c.at.x - t[0].x, c.at.z - t[0].z) < .12) add(treads, c.id);
      const dx = c.at.x - was.x, dz = c.at.z - was.z; if (c.id !== 'fiddlercrab' && Math.hypot(dx, dz) / dt > .05 && Math.abs(wrap(Math.atan2(dx, dz) - c.heading)) > 1) add(slides, c.id);
    }
    if (f % 10 || f * dt < 8) continue;
    const here = crowd.all.filter(c => !c.gone && !c.key.startsWith('hatchling')).map(c => ({ c, s: strip(c), y: c.at.y + c.lift })), touching = new Set(); for (const { c } of here) add(all, c.id);
    for (let i = 0; i < here.length; i++) for (let j = i + 1; j < here.length; j++) { const a = here[i], b = here[j]; if (Math.abs(a.c.at.x - b.c.at.x) > 7 || Math.abs(a.c.at.z - b.c.at.z) > 7 || (a.c.id === 'bat') !== (b.c.id === 'bat') || Math.abs(a.y - b.y) > Math.min(a.c.height, b.c.height) * .8) continue; if (a.c.act !== 'pick' && b.c.act !== 'pick' && gapOf(a.s, b.s).gap < -.12) touching.add(a.c).add(b.c); }
    for (const c of touching) add(together, c.id);
    for (const { c } of here) {
      if (c.wet || c.airborne || c.aloft || c.perched || c.lift || c.free || c.leap) continue;
      if (solid.some(p => Math.hypot(p.x - c.at.x, p.z - c.at.z) < solidRadius(p.kind) * p.size * .6)) add(inside, c.id);
      if (!wades.has(c.id)) for (const site of Object.values(SITES)) if (!site.sea && Math.abs(c.at.x - site.x) < 25 && Math.abs(c.at.z - site.z) < 25 && poolsOf(site.id).some(p => poolDistance(p, c.at.x - site.x, c.at.z - site.z) < -.35)) add(swims, c.id);
    }
  }
  for (const [what, counts, most] of [['原地踏步', treads, .05], ['滑行', slides, .03]]) for (const [id, n] of Object.entries(counts)) assert.ok(n / all[`${id}*`] < most, `${id} ${what} ${(n / all[`${id}*`] * 100).toFixed(1)}%`);
  for (const [what, counts, most] of [['疊在別隻身上', together, .06], ['站在灌木或岩石裡', inside, .02], ['走進水裡', swims, .01]]) for (const [id, n] of Object.entries(counts)) assert.ok(n / all[id] < most, `${id} ${what} ${(n / all[id] * 100).toFixed(1)}%`);
});

test('鮭魚和海龜邊游邊轉彎：不會在原地打轉，擠在一起時也不會疊著游', () => {
  world.alive.value.fill(1); world.growth.value.fill(13); const list = plan(), dt = 1 / 20, SECONDS = 180;
  for (const [home, id] of [['spring-creek', 'salmon'], ['turtle-shore', 'turtle']]) {
    const crowd = new Crowd(list), trace = new Map(); crowd.sync({ [home]: 5 }); crowd.focus.set(SITES[home].x, SITES[home].floor, SITES[home].z); let spins = 0, over = 0;
    for (let f = 0; f < SECONDS / dt; f++) {
      crowd.update(dt); const all = crowd.all.filter(c => c.id === id && (id === 'salmon' || c.mode === 'swim'));
      // A turn of 100 degrees has to take it at least a sixth of its own length along.
      for (const c of all) { const t = trace.get(c) ?? []; trace.set(c, t); const was = t.at(-1), now = { x: c.at.x, z: c.at.z, h: c.heading, sum: was ? was.sum + wrap(c.heading - was.h) : 0 }; t.push(now); if (t.length > 200) t.shift(); const from = t.findLast(e => Math.abs(now.sum - e.sum) > 1.745); if (from && Math.hypot(now.x - from.x, now.z - from.z) < c.length * .16) { spins++; t.length = 0; } }
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (gapOf(strip(all[i]), strip(all[j])).gap < -.05 && Math.abs(all[i].at.y - all[j].at.y) < 1) over += dt;
    }
    assert.equal(spins, 0, `${id} spins on the spot`); assert.ok(over < SECONDS * .03, `${id} overlap for ${over.toFixed(1)} s`);
  }
});

test('新來的鳥從島外一隻接一隻飛進來，停到為牠種的樹上', () => {
  world.alive.value.fill(1); world.growth.value.fill(13); const list = plan(), crowd = new Crowd(list), dt = 1 / 20; crowd.sync(Object.fromEntries(SITE_ORDER.map(id => [id, 1]))); assert.ok(crowd.all.every(c => !['magpie', 'barbet', 'eagle', 'pheasant'].includes(c.id)), 'no bird before a tree');
  for (const [key, spot] of list.places) {
    const [home, bird] = key.split(':'), kind = { magpie: 'cherry-bird', barbet: 'fig-bird', eagle: 'bischofia', pheasant: 'raspberry' }[bird]; crowd.perch({ ...spot, kind, size: 1.1, home, bird }); const had = crowd.birds[bird] ?? 0, first = crowd.arrive(bird, had + 2, spot), came = crowd.all.filter(c => c.id === bird).slice(-2); assert.equal(came.length, 2); assert.equal(first, came[0]);
    for (const c of came) { assert.ok(Math.hypot(c.at.x - spot.x, c.at.z - spot.z) > 36, 'starts well off'); assert.ok(c.airborne); } let down = null, was = first.at.clone(); for (let t = 0; t < 30 && !down; t += dt) { crowd.update(dt); assert.ok(first.at.distanceTo(was) / dt < 12, `${key} jumps`); was.copy(first.at); if (!first.airborne) down = t; }
    assert.ok(down, `${key} never comes down`); assert.ok(Math.hypot(first.at.x - spot.x, first.at.z - spot.z) < (bird === 'pheasant' ? 6 : .5), `${key} comes down ${Math.hypot(first.at.x - spot.x, first.at.z - spot.z).toFixed(1)} away`);
  }
});

test('不管鏡頭看著哪裡、拉多近多遠，新來的鳥都不會在畫面裡憑空出現', () => {
  const list = plan(), crowd = new Crowd(list), camera = new PerspectiveCamera(45, 1, .5, 2400), v = new Vector3(); let waits = 0, all = 0;
  for (const aspect of [390 / 844, 844 / 390, 1280 / 800]) for (const zoom of [.32, .6, 1.05, 2, 3.4]) for (const site of Object.values(SITES)) {
    const { tilt, fov, distance: d } = lens(zoom, aspect); camera.aspect = aspect; camera.fov = MathUtils.radToDeg(fov); camera.position.set(site.x, site.floor + Math.sin(tilt) * d, site.z + 1.5 + Math.cos(tilt) * d); camera.lookAt(site.x, site.floor, site.z + 1.5); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    const seen = (x, y, z, edge = 1.15) => { v.set(x, y, z).project(camera); return Math.abs(v.x) < edge && Math.abs(v.y) < edge && v.z < 1; };
    for (const [key, spot] of list.places) { all++; const starts = crowd.offStage(spot, 3, seen); if (!starts) { waits++; continue; } assert.equal(starts.length, 3); for (const { x, y, z } of starts) assert.ok(!seen(x, y, z, 1), `${key} seen from ${site.id} at ${zoom}`); }
  }
  assert.ok(waits < all * .1, `${waits} of ${all} have to wait`);
});
