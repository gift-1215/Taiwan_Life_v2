import test from 'node:test';
import assert from 'node:assert/strict';
import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { HOME, clearTilt, lens } from '../src/camera.js';
import { BOUNDS, SITES, getTrails, groundAt, landDistance, mapPoint, rawGround, siteDistance } from '../src/world/geo.js';
import { plan } from '../src/world/flora.js';
import { PAPER, onPaper, pinOf, spread } from '../src/map.js';

const lands = Object.values(SITES).filter(({ sea }) => !sea);

test('地圖是橫的：北在左、南在右，西海岸靠近玩家', () => {
  assert.ok(BOUNDS.x1 - BOUNDS.x0 > (BOUNDS.z1 - BOUNDS.z0) * 1.6); const [taipei] = mapPoint(121.5, 25.05), [kenting] = mapPoint(120.8, 21.95); assert.ok(kenting > taipei + 300); assert.ok(mapPoint(120.2, 23)[1] > mapPoint(121.4, 23)[1]);
});

test('每個棲地都在陸地或海上該在的位置，彼此不重疊', () => {
  for (const site of Object.values(SITES)) { const land = landDistance(site.x, site.z); assert.ok(site.sea ? land < -4 : land > 3, `${site.id} ${land.toFixed(1)}`); }
  for (const a of lands) for (const b of lands) if (a !== b) for (const [x, z] of a.polygon) assert.ok(siteDistance(b, x, z) < 1, `${a.id} and ${b.id}`);
});

test('小路兩端都接到棲地地面，坡度走得上去，不會穿過山壁', () => {
  for (const { a, b, points } of getTrails()) { const label = `${a}–${b}`; assert.ok(Math.abs(points[0][1] - SITES[a].floor) < .3, label); assert.ok(Math.abs(points.at(-1)[1] - SITES[b].floor) < .3, label);
    for (let i = 1; i < points.length; i++) { const [p, q] = [points[i - 1], points[i]], run = Math.hypot(q[0] - p[0], q[2] - p[2]); assert.ok(Math.abs(q[1] - p[1]) < run * .62, `${label} is too steep at ${i}`); for (const t of [.25, .5, .75]) assert.ok(rawGround(p[0] + (q[0] - p[0]) * t, p[2] + (q[2] - p[2]) * t) < Math.max(p[1], q[1]) + .6, `${label} runs into the hill at ${i}`); } }
});

test('植物都種在地上，不在水裡', () => { const all = plan(); assert.ok(all.length > 1500); for (const { kind, x, y, z } of all) assert.ok(landDistance(x, z) > -3 && Math.abs(y - groundAt(x, z)) < 1.6, `${kind} at ${x.toFixed(0)},${z.toFixed(0)}`); });

test('手機直拿時，一個棲地剛好在畫面裡', () => {
  for (const [width, height] of [[390, 844], [360, 640], [430, 932]]) { const { tilt, fov } = lens(1, width / height), camera = new PerspectiveCamera(MathUtils.radToDeg(fov), width / height, 1, 2000), site = SITES.foothill; camera.position.set(site.x, site.floor + Math.sin(tilt) * HOME, site.z + Math.cos(tilt) * HOME); camera.lookAt(site.x, site.floor, site.z); camera.updateMatrixWorld(); const inside = [[-.62, 0], [.62, 0], [0, -.9], [0, .9]].filter(([a, b]) => { const p = new Vector3(site.x + a * site.rx, site.floor, site.z + b * site.rz).project(camera); return Math.abs(p.x) < 1 && Math.abs(p.y) < .7; }); assert.ok(inside.length >= 3, `${width}x${height}: ${inside.length}`); }
});

test('山擋在前面時鏡頭會抬高', () => { const target = new Vector3(0, .5, 0), hill = (x, z) => z > 3 && z < 12 ? 6 : 0; assert.ok(clearTilt(target, hill, .38) > .8); assert.ok(Math.abs(clearTilt(target, () => 0, .38) - .38) < .01); });

test('全島小地圖是直的，北在上；圖釘不會疊在一起', () => {
  assert.ok(PAPER < 1); assert.ok(pinOf('mist').v < pinOf('cape').v); assert.ok(pinOf('gorge').u > pinOf('dune').u); for (const id of Object.keys(SITES)) { const { u, v } = pinOf(id); assert.ok(u > 2 && u < 98 && v > 1 && v < 99, `${id} ${u.toFixed(0)},${v.toFixed(0)}`); }
  const width = 440, height = 780, pins = spread(Object.keys(SITES).map(pinOf), width, height); for (let i = 0; i < pins.length; i++) for (let j = i + 1; j < pins.length; j++) assert.ok(Math.abs(pins[i].u - pins[j].u) / 100 * width > 40 || Math.abs(pins[i].v - pins[j].v) / 100 * height > 34, `${Object.keys(SITES)[i]} on ${Object.keys(SITES)[j]}`); void onPaper;
});
