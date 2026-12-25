import assert from 'node:assert/strict';
import test from 'node:test';
import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { cameraDistance, clearTilt, fitView, lens, portraitYaw } from '../src/camera.js';
import { UNSURVEYED } from '../src/data.js';
import { ISLAND_AREAS, LAND_SCALE, OUTLINE, mapPoint } from '../src/landscape.js';

const spanFor = (width, height) => zoom => (width < height ? 10.25 / (width / height) : 10.8) * LAND_SCALE / zoom;

test('可以選的抹香鯨海域在手機的全島視角裡看得到', () => {
  const whales = ISLAND_AREAS.find(({ id }) => id === 'deep-water');
  for (const [width, height] of [[390, 844], [414, 896], [360, 640], [430, 932]]) {
    const spanAt = spanFor(width, height), labels = UNSURVEYED.map(({ label }) => [...mapPoint(...label), 48, 40]);
    const view = fitView([...OUTLINE, ...labels, [whales.x, whales.z, 16, 30]], { width, height, left: 12, right: 12, top: 210, bottom: 96 }, spanAt);
    const { tilt, fov } = lens(view.zoom), distance = cameraDistance(spanAt(view.zoom), fov);
    const camera = new PerspectiveCamera(MathUtils.radToDeg(fov), width / height, 1, 9000);
    camera.position.set(view.x, Math.sin(tilt) * distance, view.z + Math.cos(tilt) * distance);
    camera.lookAt(view.x, 0, view.z); camera.updateMatrixWorld();
    const spot = new Vector3(whales.x, 0, whales.z).project(camera);
    assert.ok(Math.abs(spot.x) < .94, `${width}x${height}: ${spot.x.toFixed(2)}`);
  }
});

test('全島視角裡，臺灣的輪廓和三個留白的地名都不會被卡片擋住', () => {
  const screens = [
    { width: 1180, height: 760, left: 460, right: 0, top: 62, bottom: 0 },     // opening card on a desktop
    { width: 1180, height: 760, left: 301, right: 0, top: 62, bottom: 97 },    // progress card
    { width: 390, height: 844, left: 0, right: 0, top: 62, bottom: 271 },      // opening card on a phone
    { width: 390, height: 844, left: 0, right: 0, top: 248, bottom: 84 },      // a full progress card on a phone
    { width: 844, height: 390, left: 234, right: 72, top: 0, bottom: 0 },      // a phone on its side
  ];
  for (const screen of screens) {
    const { width, height, left, right, top, bottom } = screen, spanAt = spanFor(width, height);
    const labels = UNSURVEYED.map(({ label }) => [...mapPoint(...label), 48, 40]);
    const view = fitView([...OUTLINE, ...labels], screen, spanAt);
    const { tilt, fov } = lens(view.zoom), distance = cameraDistance(spanAt(view.zoom), fov);
    const camera = new PerspectiveCamera(MathUtils.radToDeg(fov), width / height, 1, 9000);
    camera.position.set(view.x, Math.sin(tilt) * distance, view.z + Math.cos(tilt) * distance);
    camera.lookAt(view.x, 0, view.z);
    camera.setViewOffset(width, height, (right - left) / 2, (bottom - top) / 2, width, height);
    camera.updateMatrixWorld();
    let used = 0;
    for (const [x, z, half = 0, tall = 0] of [...OUTLINE, ...labels]) {
      const spot = new Vector3(x, 0, z).project(camera), px = (spot.x + 1) * width / 2, py = (1 - spot.y) * height / 2;
      assert.ok(px - half > left - 1 && px + half < width - right + 1, `${width}x${height}: ${px.toFixed(0)} across`);
      assert.ok(py - tall > top - 1 && py < height - bottom + 1, `${width}x${height}: ${py.toFixed(0)} down`);
      used = Math.max(used, py);
    }
    assert.ok(used > height - bottom - 90, 'the island fills the free part of the screen');
  }
});

test('跟拍時會繞到看得見臉、沒有山擋住的一側', () => {
  const target = new Vector3(0, .5, 0);
  const hill = (x, z) => z > 3 && z < 12 && Math.abs(x) < 9 ? 6 : 0;
  assert.ok(clearTilt(target, hill, .38, 0, 14, Math.PI / 2) > .9);
  const { yaw } = portraitYaw(target, hill, .38, 0, 0, 14);
  assert.ok(clearTilt(target, hill, .38, yaw, 14, Math.PI / 2) < .5);
  assert.ok(Math.abs(Math.atan2(Math.sin(yaw), Math.cos(yaw))) < 2);
  // On open ground the camera stays close to where it already was.
  const open = portraitYaw(target, () => 0, .38, .8, 0, 14).yaw;
  assert.ok(Math.abs(Math.atan2(Math.sin(open), Math.cos(open))) < .5);
});
