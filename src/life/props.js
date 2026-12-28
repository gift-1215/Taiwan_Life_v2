// Things the animals handle: food held in the paws, and a turtle's nest.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundAt } from '../world/geo.js';

const tinted = (g, color) => { const c = new THREE.Color(color), n = g.getAttribute('position').count; g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3)); g.deleteAttribute('uv'); return g; };
const ball = (r, [x, y, z], color, [a, b, c] = [1, 1, 1]) => tinted(new THREE.SphereGeometry(r, 16, 12).scale(a, b, c).translate(x, y, z), color);
const material = new THREE.MeshLambertMaterial({ vertexColors: true }), sided = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), shapes = new Map();
const twig = fruit => mergeGeometries([...fruit, tinted(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, -.75, -.42], [0, -.32, -.10], [.01, .02, .10], [0, .11, .04], [0, .085, 0]].map(p => new THREE.Vector3(...p))), 14, .018, 7), '#7a6a42'), ball(.12, [.10, .10, .12], '#5fa84e', [1.25, .16, .62]).rotateZ(.25), ball(.12, [-.11, .06, .14], '#74bb58', [1.25, .16, .62]).rotateZ(-.35), ball(.10, [.09, -.20, -.02], '#5fa84e', [1.2, .16, .6]).rotateZ(-.3)]);
const SHAPE = {
  fruit: () => mergeGeometries([ball(.125, [0, 0, 0], '#f0a03c', [1, .92, 1]), ball(.03, [0, .115, 0], '#6f8f3c'), ball(.055, [.055, .135, .01], '#79b04f', [1.3, .28, .7])]),
  fig: () => mergeGeometries([ball(.085, [.045, 0, 0], '#c8463f'), ball(.075, [-.055, .012, .02], '#e06a4a'), ball(.02, [0, .085, 0], '#7a5a3a', [1, 2.4, 1])]),
  // Figs on a leafy twig that grows out of the crown in front of a bird.
  sprig: () => twig([ball(.085, [.045, 0, 0], '#c8463f'), ball(.075, [-.055, .012, .02], '#e06a4a')]),
  // The small dark fruit of 樟樹 and 杜英.
  berries: () => twig([ball(.055, [.05, .01, 0], '#3d3358'), ball(.05, [-.045, .02, .03], '#4b3d6b'), ball(.048, [.0, -.05, .03], '#54457a')]),
  // Two young leaves on a stalk, cupped towards the nose.
  leaf: () => mergeGeometries([ball(.13, [0, .10, 0], '#b9dd5c', [.72, 1.05, .22]).rotateX(.5).rotateZ(.55), ball(.12, [0, .10, 0], '#e2a45e', [.70, 1.0, .22]).rotateX(.5).rotateZ(-.6), ball(.018, [0, -.04, 0], '#7d9a45', [1, 3.5, 1])]),
};
export function food(kind) { if (!shapes.has(kind)) shapes.set(kind, SHAPE[kind]()); const m = new THREE.Mesh(shapes.get(kind), material); m.castShadow = true; m.name = 'food'; return m; }

// Where it is held: between the front paws, or at the mouth.
const spot = new THREE.Vector3(), other = new THREE.Vector3();
export function holdAt(mesh, model, rig, where, scale) {
  // Growing on the twig in front of a bird.
  if (where === 'front') { mesh.position.set(0, .06, .78); mesh.scale.setScalar(1 / scale); return; }
  model.updateWorldMatrix(true, false);
  if (where === 'paws') { rig.fLF.updateWorldMatrix(true, false); rig.fRF.updateWorldMatrix(true, false); rig.fLF.getWorldPosition(spot); rig.fRF.getWorldPosition(other); spot.add(other).multiplyScalar(.5); } else { rig.head.updateWorldMatrix(true, false); spot.set(...where); rig.head.localToWorld(spot); }
  mesh.position.copy(model.worldToLocal(spot)); if (where === 'paws') { mesh.position.z += .10; mesh.position.y += .05; } mesh.scale.setScalar(1 / scale);
}

// 綠蠵龜's nest: a pit with eggs in it, then a patch of turned sand, and after they hatch a hollow with the empty shells.
export class Nest {
  constructor({ x, z }) {
    this.group = new THREE.Group(); this.t = 0; this.stage = 'dig'; this.at = { x, z }; const y = groundAt(x, z); this.group.position.set(x, y + .01, z); const slope = new THREE.Vector3(groundAt(x - .5, z) - groundAt(x + .5, z), 1, groundAt(x, z - .5) - groundAt(x, z + .5)).normalize(); this.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), slope);
    const mesh = (g, m = material) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; this.group.add(o); return o; };
    this.pit = mesh(mergeGeometries([tinted(new THREE.CircleGeometry(.50, 28).rotateX(-Math.PI / 2).translate(0, .012, 0).toNonIndexed(), '#b98f5a'), tinted(new THREE.CircleGeometry(.36, 28).rotateX(-Math.PI / 2).translate(0, .020, 0).toNonIndexed(), '#8f6a41')]), sided); this.rim = mesh(tinted(new THREE.TorusGeometry(.62, .17, 12, 40).rotateX(-Math.PI / 2).scale(1, .42, 1), '#f3deac'));
    this.eggs = Array.from({ length: 13 }, (_, i) => { const a = i * 2.4, r = Math.sqrt(i / 13) * .29, e = mesh(ball(.085, [0, 0, 0], '#fffaf0')); e.position.set(Math.cos(a) * r, .06 + (i > 8 ? .07 : 0), Math.sin(a) * r); e.visible = false; return e; });
    this.mound = mesh(ball(.62, [0, 0, 0], '#e9cf9b', [1, .20, 1])); this.mound.visible = false;
    this.shells = Array.from({ length: 9 }, (_, i) => { const a = i * 2.4 + .5, r = .12 + (i % 4) * .13, e = mesh(tinted(new THREE.SphereGeometry(.085, 12, 7, 0, Math.PI * 2, 0, Math.PI * (.42 + (i % 3) * .1)), '#fff8ea'), sided); e.position.set(Math.cos(a) * r, .05, Math.sin(a) * r); e.rotation.set(1.2 + i * .9, i, i * 1.7); e.visible = false; return e; });
  }
  show(stage) { this.stage = stage; this.t = 0; const open = stage !== 'cover'; this.pit.visible = this.rim.visible = open; this.mound.visible = !open; this.eggs.forEach(e => { e.visible = false; }); this.shells.forEach(e => { e.visible = stage === 'hatch'; }); }
  update(dt) { this.t += dt; if (this.stage === 'dig') { const k = Math.min(1, this.t / 3.5); this.rim.scale.set(k, k, k); this.pit.scale.set(k, 1, k); this.eggs.forEach((e, i) => { e.visible = this.t > 4.5 + i * .55; }); } }
}

// The mouth of a fiddler crab's burrow, with the pellets of mud it has carried out.
export function burrow({ x, z }, seed = 0) {
  const parts = [tinted(new THREE.CircleGeometry(.21, 22).rotateX(-Math.PI / 2).translate(0, .024, 0).toNonIndexed(), '#3d2c20'), tinted(new THREE.TorusGeometry(.23, .055, 8, 24).rotateX(-Math.PI / 2).scale(1, .6, 1).translate(0, .012, 0).toNonIndexed(), '#a98c68')];
  for (let i = 0; i < 11; i++) { const a = i * 2.4 + seed, r = .40 + (i % 4) * .09; parts.push(ball(.045 + (i % 3) * .012, [Math.cos(a) * r, .03, Math.sin(a) * r], i % 2 ? '#a08462' : '#8f7454').toNonIndexed()); }
  const m = new THREE.Mesh(mergeGeometries(parts), sided); m.receiveShadow = true; m.position.set(x, groundAt(x, z), z); m.name = 'burrow'; return m;
}
