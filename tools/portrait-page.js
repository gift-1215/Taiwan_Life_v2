// Runs in the browser for tools/portraits.mjs: one picture of each animal and plant, made from the models in the game.
import * as THREE from 'three';
import { createAnimal, loadAnimals, painted } from '../src/critters/index.js';
import { ANIMALS, PLANTS } from '../src/data.js';
import { plantGeometry } from '../src/world/flora.js';
import { leafy } from '../src/world/sprout.js';

const leaves = Object.assign(new THREE.MeshLambertMaterial({ vertexColors: true }), { onBeforeCompile: leafy });

const POSE = { salmon: 'swim', dolphin: 'swim', whale: 'swim', turtle: 'rest', bat: 'fly', fiddlercrab: 'rest', mudskipper: 'crutch', eagle: 'perch', magpie: 'perch', barbet: 'perch' };
const VIEW = { macaque: [.55, .16, 1], hare: [.8, .24, 1], bear: [.75, .22, 1], fiddlercrab: [.35, .55, 1], salmon: [.95, .22, .45], dolphin: [.95, .16, .45], whale: [.92, .30, .5], bat: [.35, .30, 1], turtle: [.8, .75, .85], frog: [.75, .4, 1], eagle: [.6, .12, 1], pheasant: [1, .22, .55], magpie: [1, .2, .5] };

export async function portraits(only = []) {
  await loadAnimals('/src/critters/animals.bin');
  const W = 480, H = 360, renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); renderer.setSize(W * 2, H * 2); renderer.setClearColor(0, 0);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(22, W / H, .1, 200); scene.add(new THREE.HemisphereLight('#f4fbff', '#d9cba6', 1.75)); const sun = new THREE.DirectionalLight('#fff3d8', 2.3); scene.add(sun, sun.target);
  const small = document.createElementNS('http://www.w3.org/1999/xhtml', 'canvas'); small.width = W; small.height = H; const pen = small.getContext('2d'); pen.imageSmoothingQuality = 'high'; const files = {};
  const take = (id, thing, view) => {
    scene.add(thing); thing.updateMatrixWorld(true); const way = new THREE.Vector3(...view).normalize(), side = new THREE.Vector3(0, 1, 0).cross(way).normalize(), rise = way.clone().cross(side); let l = Infinity, r = -Infinity, b = Infinity, t = -Infinity; const v = new THREE.Vector3();
    thing.traverse(o => { if (!o.isMesh || !o.visible) return; const p = o.geometry.getAttribute('position'), index = o.geometry.index, n = index?.count ?? p.count; for (let i = 0; i < n; i++) { o.getVertexPosition(index ? index.getX(i) : i, v).applyMatrix4(o.matrixWorld); l = Math.min(l, v.dot(side)); r = Math.max(r, v.dot(side)); b = Math.min(b, v.dot(rise)); t = Math.max(t, v.dot(rise)); } });
    const at = side.clone().multiplyScalar((l + r) / 2).addScaledVector(rise, (b + t) / 2), span = Math.max(t - b, (r - l) * H / W) * 1.12, d = span / 2 / Math.tan(11 * Math.PI / 180); camera.position.copy(at).addScaledVector(way, d + 2); camera.lookAt(at); sun.target.position.copy(at); sun.position.copy(at).addScaledVector(side, -3).addScaledVector(rise, 6).addScaledVector(way, 4); sun.target.updateMatrixWorld();
    renderer.render(scene, camera); pen.clearRect(0, 0, W, H); pen.drawImage(renderer.domElement, 0, 0, W, H); files[id] = small.toDataURL('image/webp', .9); scene.remove(thing);
  };
  for (const { id } of ANIMALS) { if (only.length && !only.includes(id)) continue; const { model, puppet } = createAnimal(id, { index: 0, seed: 5 }); await painted(); for (let i = 0; i < 70; i++) puppet.update(1 / 60, { act: POSE[id] ?? 'stand', T: 4, speed: 0, turn: 0 }); take(id, model, VIEW[id] ?? [.95, .26, .80]); }
  for (const { id } of PLANTS) { if (only.length && !only.includes(id)) continue; take(id, new THREE.Mesh(plantGeometry(id, 4), leaves), [.5, .24, 1]); }
  return files;
}
