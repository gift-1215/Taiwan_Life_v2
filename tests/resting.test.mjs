import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, MathUtils, PerspectiveCamera, Texture, Vector3 } from 'three';
import { HABITATS } from '../src/data.js';
import { newGame } from '../src/game.js';
import { createIslandSurface } from '../src/landscape.js';
import { oceanSurface } from '../src/terrain.js';
import { IslandWildlife } from '../src/ecosystem.js';
import { IslandScene } from '../src/scene.js';
import { IslandCollisions, bodiesOverlap, readBody } from '../src/collision.js';
import { ANIMAL_IDS } from '../src/glb-animals.js';
import { HOME_YAW, cameraDistance, lens } from '../src/camera.js';
import { animalModel, poseAnimal } from '../src/models.js';
import { loadRealModels } from './real-models.mjs';

const MAMMALS = ['muntjac', 'hare', 'pangolin', 'civet', 'leopardcat', 'bear'];

function island(level, species = MAMMALS, care = 12) {
  const surface = createIslandSurface();
  const scene = Object.assign(Object.create(IslandScene.prototype), {
    state: newGame(), world: new Group(), subjects: new Group(), scenery: new Map(), residents: new Map(),
    surface, collisions: new IslandCollisions(surface.height), time: 'day', motionSeed: 40127, age: 0,
    subjectShadow: new Texture(), water: oceanSurface(surface.shore), height: 720, span: 30, callbacks: {},
  });
  scene.field = new IslandWildlife(scene);
  scene.state.settings.reducedMotion = true;
  for (const { id, animal } of HABITATS) if (species.includes(animal)) scene.state.habitats[id] = { level, animalLevel: care, restoredAt: 0 };
  scene.sync();
  return scene;
}

test('用遊戲實際的模型跑場景，每種陸地哺乳類都能好好躺下或坐下休息', async () => {
  await loadRealModels(MAMMALS);
  const longest = {}, share = {}, STEP = .033;
  for (const [level, time] of [[1, 'day'], [50, 'night']]) {
    const scene = island(level), run = new Map();
    scene.time = time;
    for (let frame = 0; frame < 170 / STEP; frame++) {
      scene.age = frame * STEP;
      scene.field.advance(STEP);
      scene.locateAnimals(frame * STEP * 1000, STEP, 1);
      for (const { key, id, behavior, model } of scene.residents.values()) {
        const resting = model.visible && behavior.key === 'rest';
        run.set(key, resting ? (run.get(key) ?? 0) + STEP : 0);
        longest[id] = Math.max(longest[id] ?? 0, run.get(key));
        share[id] = (share[id] ?? 0) + (resting ? 1 : 0);
        if (run.get(key) > 1.2) {
          const ground = scene.landUnder(model.position.x, model.position.z);
          assert.ok(Math.abs(model.position.y - ground) < .16, `${key} rests on the ground, not ${(model.position.y - ground).toFixed(2)} above it`);
        }
      }
    }
  }
  for (const id of MAMMALS) assert.ok(longest[id] >= 5, `${id} held a rest for ${longest[id].toFixed(1)} s`);
  if (process.env.SHOW) console.log(Object.fromEntries(MAMMALS.map(id => [id, `${longest[id].toFixed(1)} s, ${(share[id] * STEP / (2 * 170 * 3) * 100).toFixed(0)}%`])));
});

test('滿員的島上，每隻動物都看得到、會走動，也不會互相穿過', async () => {
  await loadRealModels(ANIMAL_IDS);
  for (const level of [10, 50]) {
    const scene = island(level, ANIMAL_IDS, 25), before = new Map(), moved = new Map(), shown = new Map();
    let looks = 0;
    for (let frame = 0; frame < 1700; frame++) {
      scene.age = frame * .05;
      scene.field.advance(.05);
      scene.locateAnimals(frame * 50, .05, 1);
      if (frame % 20) continue;
      looks++;
      const animals = [...scene.residents.values()].filter(({ model }) => model.visible);
      for (const [index, { key, model }] of animals.entries()) {
        const { x, z } = model.position, last = before.get(key);
        moved.set(key, (moved.get(key) ?? 0) + (last ? Math.hypot(x - last.x, z - last.z) : 0));
        before.set(key, { x, z });
        shown.set(key, (shown.get(key) ?? 0) + 1);
        readBody(model);
        for (const other of animals.slice(0, index)) if (other.model.position.distanceTo(model.position) < 9)
          assert.equal(bodiesOverlap(model.userData.collider, other.model.userData.collider, null, .03), false, `${key} and ${other.key}`);
      }
    }
    for (const { key, id } of scene.residents.values()) {
      // Whales spend much of their time under water, hares and pangolins some of it in a burrow.
      assert.ok((shown.get(key) ?? 0) > looks * ({ whale: .2, hare: .5, pangolin: .5 }[id] ?? .85), `${key} was seen ${shown.get(key) ?? 0} of ${looks} times on level ${level}`);
      if (['salmon', 'turtle', 'whale'].includes(id)) assert.ok(moved.get(key) > 1.5, `${key} swam ${moved.get(key).toFixed(1)} on level ${level}`);
    }
    // On land one animal may sleep for a while, but never the whole group.
    for (const id of MAMMALS) {
      const total = [...moved].reduce((sum, [key, way]) => sum + (key.startsWith(id + ':') ? way : 0), 0);
      assert.ok(total > 20, `the ${id} group walked ${total.toFixed(1)} on level ${level}`);
    }
  }
});

test('在平地躺下的動物，走一圈一定找得到構圖剛好的角度', async () => {
  await loadRealModels(MAMMALS);
  const width = 1180, height = 760, frame = height * .56, ground = 1;
  for (const id of MAMMALS) for (const pose of ['watch', 'rest']) {
    const model = animalModel(id), subject = { id, model };
    model.position.set(3, ground + .017, -4); model.rotation.y = .7;
    for (let i = 0; i < 40; i++) poseAnimal(model, pose, i * .1);
    model.updateMatrixWorld(true);
    const scene = Object.assign(Object.create(IslandScene.prototype), {
      width, height, photoFrame: { width: frame * 580 / 440, height: frame }, viewTilt: .38, landUnder: () => ground, camera: new PerspectiveCamera(),
    });
    const zoom = scene.portraitZoom(subject) * .42 * 1.96, { fov } = lens(zoom), distance = cameraDistance(scene.spanAt(zoom) * .9, fov);
    const center = scene.visibleBody(subject).getCenter(new Vector3()), seen = [];
    for (let turn = 0; turn < 8; turn++) {
      const yaw = HOME_YAW + turn * Math.PI / 4;
      Object.assign(scene.camera, { fov: MathUtils.radToDeg(fov), aspect: width / height, near: .1, far: 900 });
      scene.camera.updateProjectionMatrix();
      scene.camera.position.set(center.x + Math.sin(yaw) * Math.cos(.38) * distance, center.y + Math.sin(.38) * distance, center.z + Math.cos(yaw) * Math.cos(.38) * distance);
      scene.camera.lookAt(center); scene.camera.updateMatrixWorld();
      seen.push(scene.framing(subject));
    }
    assert.ok(seen.filter(item => item === 'good').length >= 2, `${id} ${pose}: ${seen}`);
    assert.ok(!seen.includes('hidden'), `${id} ${pose} is on open ground: ${seen}`);
  }
});
