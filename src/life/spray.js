// Small things that come and go: rings and drops on the water, a whale's breath, the mouse a cat hunts and the fly a
// frog catches.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundAt } from '../world/geo.js';
import { clamp, steer, wrapAngle } from './body.js';

const flat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
export class Spray {
  constructor() {
    this.group = new THREE.Group(); this.live = [];
    this.ring = new THREE.RingGeometry(.72, 1, 28).rotateX(-Math.PI / 2); this.drop = new THREE.SphereGeometry(.07, 8, 6); this.cloud = new THREE.SphereGeometry(1, 14, 10);
  }
  add(mesh, life, step) { this.group.add(mesh); this.live.push({ mesh, life, t: 0, step }); step(mesh, 0, 0); if (this.live.length > 90) this.end(this.live.shift()); }
  end({ mesh }) { this.group.remove(mesh); mesh.material.dispose(); }
  splash(at, level, size = 1) {
    for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(this.ring, flat('#ffffff', .8)); m.position.set(at.x, level + .03, at.z); this.add(m, .95 + i * .35, (o, u) => { o.scale.setScalar(size * (.15 + u * (1.2 + i * .5))); o.material.opacity = .75 * (1 - u) ** 1.4; }); }
    const n = Math.round(4 + size * 5); for (let i = 0; i < n; i++) { const m = new THREE.Mesh(this.drop, flat('#e9fbff', .95)), a = i / n * 6.28 + Math.random(), v = size * (.5 + Math.random() * .6), up = 1.5 + Math.random() * 1.5 * Math.sqrt(size); m.scale.setScalar(.6 + size * .5); this.add(m, .7, (o, u, t) => { o.position.set(at.x + Math.cos(a) * v * t, level + up * t - 4.6 * t * t * .8, at.z + Math.sin(a) * v * t); o.material.opacity = 1 - u; }); }
  }
  // A breath of mist; `lean` tilts it forward and to the left, as a sperm whale's does.
  puff({ x, y, z }, size = 1, lean = 0, heading = 0) { const fx = Math.sin(heading), fz = Math.cos(heading), lx = Math.cos(heading), lz = -Math.sin(heading); for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(this.cloud, flat('#f6fdff', .6)), k = (i + 1) / 9, side = (Math.random() - .5) * .5; this.add(m, (1.3 + k * .7) * (size > 1 ? 1.7 : 1), (o, u) => { const r = (1 - (1 - u) ** 2.4) * k * size * 1.9; o.position.set(x + (fx * .75 + lx * .65) * lean * r + side * r * .4, y + r * (1 - lean * .25), z + (fz * .75 + lz * .65) * lean * r); o.scale.setScalar(size * (.10 + .30 * u) * (.6 + k * .6)); o.material.opacity = .62 * (1 - u) ** 1.3; }); } }
  // Earth thrown up where something is planted.
  soil({ x, y, z }) { for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(this.drop, flat(i % 3 ? '#8a5a3c' : '#6f452c', 1)), a = i * 2.4, v = .5 + (i % 5) * .22, up = 1.7 + (i % 4) * .5; m.scale.setScalar(1 + (i % 3) * .6); this.add(m, .85, (o, u, t) => { o.position.set(x + Math.cos(a) * v * t, y + .1 + up * t - 3.6 * t * t, z + Math.sin(a) * v * t); o.material.opacity = Math.min(1, (1 - u) * 3); }); } }
  // Petals or leaves drifting down round a crown.
  petals({ x, y, z }, wide, colors) { for (let i = 0; i < 34; i++) { const m = new THREE.Mesh(this.leaf ??= new THREE.CircleGeometry(.11, 7).scale(1, .62, 1), flat(colors[i % colors.length], 1)), a = i * 2.4, r = wide * Math.sqrt((i + .5) / 34) * 1.25, spin = 1.4 + (i % 5) * .7, late = (i % 6) * .13; m.material.side = THREE.DoubleSide; this.add(m, 3.4 + (i % 4) * .5, (o, u, t) => { const s = Math.max(0, t - late); o.position.set(x + Math.cos(a) * r + Math.sin(s * 1.6 + i) * .35, y - .1 - s * .95, z + Math.sin(a) * r + Math.cos(s * 1.3 + i) * .3); o.rotation.set(s * spin, i + s, s * spin * .7); o.material.opacity = Math.min(1, s * 6, (1 - u) * 4); }); } }
  update(dt) { this.live = this.live.filter(e => { e.t += dt; const u = e.t / e.life; if (u >= 1) { this.end(e); return false; } e.step(e.mesh, u, e.t); return true; }); }
}

const lump = (r, [x, y, z], [a, b, c], color) => { const g = new THREE.SphereGeometry(r, 14, 10).scale(a, b, c).translate(x, y, z), tone = new THREE.Color(color), n = g.getAttribute('position').count; g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => tone.toArray()).flat(), 3)); g.deleteAttribute('uv'); return g; };
const mouseShape = () => mergeVertices(mergeGeometries([lump(.17, [0, .15, 0], [1, .88, 1.45], '#a98b6e'), lump(.115, [0, .17, .25], [1, .95, 1.15], '#b39678'), lump(.055, [.085, .285, .20], [1, 1, .4], '#d9b09a'), lump(.055, [-.085, .285, .20], [1, 1, .4], '#d9b09a'), lump(.022, [0, .17, .385], [1, 1, 1], '#7a4e48'), lump(.022, [.075, .20, .325], [1, 1, 1], '#1d1716'), lump(.022, [-.075, .20, .325], [1, 1, 1], '#1d1716'), ...[0, 1, 2, 3, 4].map(i => lump(.026 - i * .003, [Math.sin(i) * .04, .07, -.24 - i * .075], [1, 1, 1.7], '#c79c86'))]));
// A field mouse that potters about, then either gets away or does not.
export class Mouse {
  constructor(at, place, random) { this.model = new THREE.Mesh(mouseShape(), new THREE.MeshLambertMaterial({ vertexColors: true })); this.model.castShadow = true; this.at = new THREE.Vector3(at.x, groundAt(at.x, at.z), at.z); this.heading = random() * 6.28; this.speed = 0; this.turn = 0; this.radius = .15; this.place = place; this.random = random; this.life = 0; this.left = 1; this.goal = null; this.gone = false; }
  update(dt) {
    this.life += dt; this.left -= dt; if (this.left < 0) { this.goal = this.goal ? null : { x: this.at.x + (this.random() - .5) * 1.4, z: this.at.z + (this.random() - .5) * 1.4 }; this.left = 1 + this.random() * 1.6; }
    if (this.goal) steer(this, dt, this.goal, { pace: this.fleeing ? 3 : .7, rate: 5, blocks: [] }); else this.speed = Math.max(0, this.speed - dt * 5); this.at.y = groundAt(this.at.x, this.at.z); this.model.position.copy(this.at); this.model.position.y += Math.abs(Math.sin(this.life * 16)) * .03 * Math.min(1, this.speed); this.model.rotation.y = this.heading = wrapAngle(this.heading);
    const k = clamp(this.life * 2, 0, 1) * (this.vanish ? Math.max(0, 1 - (this.vanish += dt * 3)) : 1); this.model.scale.setScalar(Math.max(.001, k) * 1.25); if (this.vanish > 1 || this.life > 40) this.gone = true;
  }
}
export function makeFly() { const m = new THREE.Mesh(new THREE.SphereGeometry(.045, 8, 6), new THREE.MeshBasicMaterial({ color: '#3a3140' })); m.visible = false; return m; }
