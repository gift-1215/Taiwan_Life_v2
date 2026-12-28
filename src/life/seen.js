// What a photograph can see of an animal: its real outline in whatever pose it is in, where its face is, and what
// stands in front of it.
import * as THREE from 'three';
import { lens, plantGeometry } from '../world/flora.js';
import { surfaceAt } from '../world/geo.js';
import { world } from '../world/land.js';

const v = new THREE.Vector3(), w = new THREE.Vector3(), way = new THREE.Vector3(), hits = [], ray = new THREE.Raycaster();

// About 150 points of the skin where they are at this moment, and how much room they take up along and across the body.
export function outline(c) {
  const { mesh, puppet, model } = c.animal, skin = mesh.isSkinnedMesh ? mesh : mesh.children.find(o => o.isSkinnedMesh) ?? mesh, position = skin.geometry.getAttribute('position'), step = Math.max(1, Math.floor(position.count / 150)), points = c.skin ??= [];
  model.updateMatrixWorld(true); let n = 0; const sin = Math.sin(c.heading), cos = Math.cos(c.heading), box = { long0: 9e9, long1: -9e9, wide0: 9e9, wide1: -9e9, low: 9e9, high: -9e9 };
  for (let i = 0; i < position.count; i += step) { const p = points[n] ??= new THREE.Vector3(); n++; skin.getVertexPosition(i, p); p.applyMatrix4(skin.matrixWorld); const dx = p.x - c.at.x, dz = p.z - c.at.z, a = dx * sin + dz * cos, b = dx * cos - dz * sin; box.long0 = Math.min(box.long0, a); box.long1 = Math.max(box.long1, a); box.wide0 = Math.min(box.wide0, b); box.wide1 = Math.max(box.wide1, b); box.low = Math.min(box.low, p.y); box.high = Math.max(box.high, p.y); }
  points.length = n; const a = (box.long0 + box.long1) / 2, b = (box.wide0 + box.wide1) / 2; const face = c.faceAt ??= new THREE.Vector3(), { rig } = puppet, eyes = c.eyesAt ??= [new THREE.Vector3(), new THREE.Vector3()]; face.set(0, 0, 0); (rig.head ?? rig.body).localToWorld(face); eyes.forEach((e, i) => { const bone = i ? rig.eyeR : rig.eyeL; if (bone) { e.set(0, 0, 0); bone.localToWorld(e); } else e.copy(face); });
  return c.shape = { points, long: box.long1 - box.long0, wide: box.wide1 - box.wide0, tall: box.high - box.low, low: box.low, high: box.high, x: c.at.x + sin * a + cos * b, y: (box.low + box.high) / 2, z: c.at.z + cos * a - sin * b, face, eyes, lift: c.at.y + c.lift };
}
// The eye on the viewer's side.
export const eyeTowards = (o, eye) => o.eyes[0].distanceToSquared(eye) < o.eyes[1].distanceToSquared(eye) ? o.eyes[0] : o.eyes[1];
// The same outline for a moment while the pose changes little.
export const shapeOf = (c, now, every = .12) => { if (!c.shape || Math.abs(now - (c.shapeTime ?? -9)) > every) { c.shapeTime = now; outline(c); } return c.shape; };

const solid = new Map();
const bodyOfPlant = kind => { if (!solid.has(kind)) { const g = plantGeometry(kind, 0), mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); const { max, min } = g.boundingBox, wide = Math.max(max.x, -min.x, max.z, -min.z), p = g.getAttribute('position'); let low = max.y; for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i), p.getZ(i)) > wide * .62) low = Math.min(low, p.getY(i)); solid.set(kind, { mesh, tall: max.y, wide, low: Math.max(0, low) }); } return solid.get(kind); };
// Grass and flowers are thin enough to look through, unless the animal itself is no bigger than a crab.
const THIN = new Set(['sapling', 'raspberry', 'raspberry-young', 'grass', 'flower', 'silvergrass', 'fern', 'reed', 'lily', 'form']), STALKS = new Set(['silvergrass', 'reed']);
// The crowns the camera has to go round. It never enters one: coming near, it rises and passes over the leaves.
export class Canopy {
  constructor(plants) { this.squares = new Map(); for (const p of plants) { if (THIN.has(p.kind)) continue; const { tall, wide, low } = bodyOfPlant(p.kind), item = { x: p.x, z: p.z, region: p.region, rank: p.rank, low: p.y + low * p.size, top: p.y + tall * p.size, wide: wide * p.size }, key = Math.floor(p.x / 8) * 1000 + Math.floor(p.z / 8); if (!this.squares.has(key)) this.squares.set(key, []); this.squares.get(key).push(item); } }
  // Trees that still grow are told again each time they are larger.
  keep(key, p) { if (THIN.has(p.kind)) return; const { tall, wide, low } = bodyOfPlant(p.kind); (this.own ??= new Map()).set(key, { x: p.x, z: p.z, region: p.region, rank: p.rank, low: p.y + low * p.size, top: p.y + tall * p.size, wide: wide * p.size }); }
  // How much higher the lens has to be at this place.
  rise(x, y, z) {
    const i = Math.floor(x / 8), j = Math.floor(z / 8); let most = 0;
    const see = p => {
      const h = Math.hypot(p.x - x, p.z - z), out = p.wide + 1.9; if (h > out || y > p.top + 1 || y < p.low - 1 || world.growth.value[p.region] < p.rank) return;
      const middle = (p.low + p.top) / 2, over = middle + (p.top + .9 - middle) * Math.sqrt(Math.max(0, 1 - (h / out) ** 2)), near = ease(out, p.wide + .5, h) * ease(p.low - 1, p.low - .2, y); most = Math.max(most, (over - y) * near);
    };
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) this.squares.get(a * 1000 + b)?.forEach(see);
    this.own?.forEach(see);
    return most;
  }
}
const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export function plantsAround(plants, x, z, { reach = 24, small = false } = {}) { return plants.filter(p => (!THIN.has(p.kind) || small && STALKS.has(p.kind)) && Math.hypot(p.x - x, p.z - z) < reach && world.growth.value[p.region] > p.rank).map(p => { const { tall, wide } = bodyOfPlant(p.kind); return { ...p, tall: tall * p.size, wide: wide * p.size }; }); }

// Is something between the eye and this point of the animal?
export function blocked(eye, point, { plants, others = [], self = null, ground = true, using = null }) {
  way.copy(point).sub(eye); const far = way.length(); way.divideScalar(far);
  if (ground) for (let i = 2; i < 32; i++) { const t = i / 32; if (surfaceAt(eye.x + (point.x - eye.x) * t, eye.z + (point.z - eye.z) * t, .97) > eye.y + (point.y - eye.y) * t + ((1 - t) * far < 1.3 ? .34 : .06)) return 'ground'; }
  for (const p of plants) {
    if (using && p.x === using.x && p.z === using.z) continue; // What it is busy with may cover a paw or a flank.
    const rx = p.x - eye.x, rz = p.z - eye.z, flat = way.x * way.x + way.z * way.z || 1e-6, t = (rx * way.x + rz * way.z) / flat; if (t < -p.wide || t > far + p.wide) continue; if (Math.hypot(rx - way.x * t, rz - way.z * t) > p.wide + .1) continue;
    const { mesh } = bodyOfPlant(p.kind), c = Math.cos(-p.turn), s = Math.sin(-p.turn), put = (o, x, y, z) => o.set((x * c + z * s) / p.size, y / p.size, (-x * s + z * c) / p.size); put(ray.ray.origin, eye.x - p.x, eye.y - p.y, eye.z - p.z); put(ray.ray.direction, way.x, way.y, way.z).normalize(); ray.near = lens.value * .6 / p.size; ray.far = (far - .02) / p.size; hits.length = 0; mesh.raycast(ray, hits); if (hits.length) return p.kind;
  }
  // Everyone else as a few balls along the body, low and high.
  for (const o of others) { if (o === self || using && o === using) continue; const sin = Math.sin(o.heading), cos = Math.cos(o.heading), r = Math.max(o.radius * .92, o.height * .22); for (const k of [-.5 * o.back, 0, .6 * o.front]) for (const h of [.32, .70]) { v.set(o.at.x + sin * k, o.at.y + o.lift + o.height * h, o.at.z + cos * k).sub(eye); const t = v.dot(way); if (t < 0 || t > far - .1) continue; if (w.copy(way).multiplyScalar(t).distanceTo(v) < r) return o.id; } }
  return null;
}
