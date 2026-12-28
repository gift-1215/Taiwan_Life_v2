// Two things that come by sea and air: a bottle with a letter in it, and the purple crow butterflies on their way north.
import * as THREE from 'three';
import { groundAt, randomFrom } from './geo.js';

const { clamp, smoothstep } = THREE.MathUtils, TAU = Math.PI * 2;
export function messageBottle() {
  const bottle = new THREE.Group(), plain = color => new THREE.MeshLambertMaterial({ color });
  const profile = [[0, -.34], [.14, -.32], [.16, -.27], [.16, .12], [.134, .20], [.057, .29], [.054, .35], [0, .35]];
  bottle.add(new THREE.Mesh(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 22), new THREE.MeshLambertMaterial({ color: '#a8e0cc', transparent: true, opacity: .62 })));
  const paper = new THREE.Mesh(new THREE.CapsuleGeometry(.07, .24, 6, 12), plain('#f7e6b8')); paper.position.set(0, -.055, .02); bottle.add(paper);
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(.062, .055, .12, 12), plain('#b87d57')); cork.position.y = .37; bottle.add(cork);
  bottle.scale.setScalar(2.1); return bottle;
}
function wing(side) {
  const positions = [], colors = [], indices = [], vertex = (x, y, z, ink) => { positions.push(x * side, y, z); colors.push(...new THREE.Color(ink).toArray()); };
  const lobe = (outline, center, edge, sheen) => { const first = positions.length / 3; vertex(...center, sheen); for (const [x, y, z] of outline) vertex(x, y, z, edge); for (let i = 0; i < outline.length; i++) indices.push(first, first + 1 + i, first + 1 + (i + 1) % outline.length); };
  lobe([[0, 0, -.08], [.19, .012, .32], [.36, .017, .45], [.48, .010, .39], [.52, .004, .23], [.47, .001, .07], [.34, 0, -.056], [.17, 0, -.14]], [.28, .025, .158], '#3a2f44', '#7a5cc4');
  lobe([[0, 0, 0], [.29, -.009, .017], [.40, -.009, -.10], [.39, -.011, -.26], [.28, -.010, -.36], [.14, -.008, -.38], [.045, -.006, -.25]], [.19, .008, -.172], '#40323c', '#5d4a80');
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); g.setIndex(indices); g.computeVertexNormals(); return g;
}
// 紫斑蝶: a stream of them crosses the view from south to north, following the lie of the land.
export function purplePassage(count = 150) {
  const flock = new THREE.Group(), material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), wings = [-1, 1].map(side => new THREE.InstancedMesh(wing(side), material, count)), bodies = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6).scale(.044, .038, .254), new THREE.MeshLambertMaterial({ color: '#31262a' }), count);
  for (const mesh of [...wings, bodies]) { mesh.frustumCulled = false; flock.add(mesh); }
  const random = randomFrom(88_037), seeds = Array.from({ length: count }, () => ({ offset: random() * TAU, delay: random() * .30, scale: .62 + random() * .28, side: (random() - .5) * 9, depth: (random() - .5) * 8, rise: random() * 3.4 }));
  const insect = new THREE.Object3D(), hinge = new THREE.Object3D(), matrix = new THREE.Matrix4(); insect.rotation.order = 'YXZ'; let route = null;
  return {
    flock, reset() { route = null; },
    update(fraction, focus, time) {
      route ??= new THREE.CatmullRomCurve3([[52, 9, -14], [28, 6, -3], [8, 5, 4], [-14, 5.5, 1], [-34, 7, -6], [-58, 10, -16]].map(([x, y, z]) => new THREE.Vector3(focus.x + x, Math.max(0, groundAt(focus.x + x, focus.z + z)) + y, focus.z + z)));
      seeds.forEach((life, i) => {
        const u = clamp((fraction - life.delay) / .70, 0, 1), at = route.getPointAt(u), way = route.getTangentAt(u), drift = Math.sin(time * 1.3 + life.offset), show = smoothstep(u, 0, .04) * (1 - smoothstep(u, .96, 1));
        insect.position.set(at.x + life.side + drift * .8, at.y + life.rise + Math.sin(time * 1.9 + life.offset * 2) * .45, at.z + life.depth + Math.cos(time * 1.1 + life.offset) * .8); insect.position.y = Math.max(insect.position.y, groundAt(insect.position.x, insect.position.z) + 1);
        insect.rotation.set(-.2 * way.y, Math.atan2(way.x, way.z) + drift * .2, drift * .2); insect.scale.setScalar(Math.max(.001, life.scale * show)); insect.updateMatrix(); bodies.setMatrixAt(i, insect.matrix);
        for (const [side, mesh] of wings.entries()) { hinge.rotation.z = (side ? 1 : -1) * (.25 + Math.sin(time * 11 + life.offset) * .95); hinge.updateMatrix(); mesh.setMatrixAt(i, matrix.multiplyMatrices(insect.matrix, hinge.matrix)); }
      });
      for (const mesh of [...wings, bodies]) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
