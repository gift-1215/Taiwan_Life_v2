// Unpacks the animals made by tools/animals: one smooth skinned mesh each, with its painted colours, in a near and
// a far version.
import * as THREE from 'three';

function skinMaterial() {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  // A little of each colour is kept in the shade, so dark animals never turn into a black hole.
  material.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * .26;'); };
  return material;
}

const shelf = new Map();
export function unpack(buffer) {
  const headLength = new DataView(buffer).getUint32(0, true), infos = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headLength))), start = 4 + headLength;
  for (const info of infos) shelf.set(info.name, { info, buffer, at: start + info.offset });
  return infos;
}
export const known = () => [...shelf.keys()];
// The file is gzipped. Browsers unpack it themselves; the oldest ones get a small helper.
async function inflate(packed) {
  if (new Uint8Array(packed, 0, 1)[0] !== 0x1f) return packed;
  if ('DecompressionStream' in globalThis) return new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const { gunzipSync } = await import('three/examples/jsm/libs/fflate.module.js'), plain = gunzipSync(new Uint8Array(packed)); return plain.buffer.slice(plain.byteOffset, plain.byteOffset + plain.byteLength);
}
export async function loadAnimals(url, progress = () => {}) {
  const answer = await fetch(url); if (!answer.ok) throw new Error(`Animals: HTTP ${answer.status}`); const total = Number(answer.headers.get('content-length')) || 3.8e6, reader = answer.body.getReader(), parts = []; let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; progress(Math.min(1, got / total)); }
  return unpack(await inflate(await new Blob(parts).arrayBuffer()));
}

const open = new Map(), waiting = [];
// Settles once every coat of paint asked for so far has arrived.
export const painted = () => Promise.all(waiting);
export function bodyNamed(name) {
  if (open.has(name)) return open.get(name);
  const { info, buffer, at } = shelf.get(name), n = info.count, pad = v => v + (4 - v % 4) % 4; let cursor = at;
  const take = (Type, length) => { const part = new Type(buffer, cursor, length); cursor += pad(length * Type.BYTES_PER_ELEMENT); return part; };
  const packed = take(Uint16Array, n * 4), normal = take(Int8Array, n * 4), uv = take(Uint16Array, n * 2), skin = take(Uint8Array, n * 8), index = take(Uint16Array, info.total), picture = new Uint8Array(buffer, cursor, info.picture);
  const { min, max } = info.box, size = min.map((v, i) => max[i] - v || 1), position = new Float32Array(n * 3), color = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const flag = packed[i * 4 + 3], light = flag === 255 ? 2.4 : flag / 200; for (let k = 0; k < 3; k++) { position[i * 3 + k] = min[k] + packed[i * 4 + k] / 65535 * size[k]; color[i * 3 + k] = light; } }
  const skinIndex = new Uint8Array(n * 4), skinWeight = new Uint8Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { skinIndex[i * 4 + k] = skin[i * 8 + k]; skinWeight[i * 4 + k] = skin[i * 8 + 4 + k]; }
  const shared = { position: new THREE.BufferAttribute(position, 3), normal: new THREE.BufferAttribute(normal, 4, true), uv: new THREE.BufferAttribute(uv, 2, true), color: new THREE.BufferAttribute(color, 3), skinIndex: new THREE.BufferAttribute(skinIndex, 4), skinWeight: new THREE.BufferAttribute(skinWeight, 4, true) };
  const box = new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max)); let from = 0;
  const levels = info.levels.map(level => { const part = index.subarray(from, from + level.total); from += level.total; return { ...level, index: part }; });
  // `plain` leaves out what only a male carries.
  const make = (level, plain) => { const g = new THREE.BufferGeometry(); for (const [key, value] of Object.entries(shared)) g.setAttribute(key, value); g.setIndex(new THREE.BufferAttribute(plain ? level.index.subarray(0, level.main) : level.index, 1)); g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius *= 1.7; g.name = name; return g; };
  const material = skinMaterial();
  if (typeof createImageBitmap === 'function') {
    const map = new THREE.Texture(); map.colorSpace = THREE.SRGBColorSpace; map.flipY = false; map.anisotropy = 4; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; material.map = map;
    waiting.push(createImageBitmap(new Blob([picture], { type: 'image/png' })).then(image => { map.image = image; map.needsUpdate = true; }));
  }
  const bones = info.bones.map(({ name, parent, at }) => ({ name, parent, at: new THREE.Vector3(...at) }));
  const body = { ...info, box, bones, material, index: new Map(bones.map(({ name }, i) => [name, i])), inverses: bones.map(({ at }) => new THREE.Matrix4().makeTranslation(-at.x, -at.y, -at.z)), geometry: plain => (body.made ??= new Map()).get(plain) ?? body.made.set(plain, levels.map(level => make(level, plain))).get(plain) };
  open.set(name, body);
  return body;
}

// What is under the surface of the sea still shows, as a soft dark shape that fades with depth. It is drawn after the sea
// and before everything else, only where the water covers the animal.
export const surface = { value: -99 };
const sunken = new THREE.ShaderMaterial({ depthFunc: THREE.GreaterDepth, depthWrite: false, blending: THREE.CustomBlending, uniforms: { surface }, vertexShader: 'varying float down; uniform float surface;\n#include <common>\n#include <skinning_pars_vertex>\nvoid main() {\n#include <skinbase_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\nvec4 w = modelMatrix * vec4(transformed, 1.); down = surface - w.y; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: 'varying float down; void main() { if (down < 0.) discard; gl_FragColor = vec4(.035, .20, .33, .50 * exp(-down * .24)); }' });

// One living copy of a body. `detail(far)` swaps between the near and the far mesh.
export function spawn(body, { plain = false, material = body.material, deep = false } = {}) {
  const bones = body.bones.map(({ name }) => { const bone = new THREE.Bone(); bone.name = name; bone.rotation.order = 'YXZ'; return bone; });
  body.bones.forEach(({ parent, at }, i) => {
    if (parent < 0) { bones[i].position.copy(at); return; }
    bones[parent].add(bones[i]); bones[i].position.copy(at).sub(body.bones[parent].at);
  });
  const [near, distant] = body.geometry(plain), mesh = new THREE.SkinnedMesh(near, material);
  mesh.add(...bones.filter((_, i) => body.bones[i].parent < 0));
  mesh.bind(new THREE.Skeleton(bones, body.inverses), new THREE.Matrix4());
  mesh.castShadow = true; mesh.receiveShadow = false; mesh.frustumCulled = false;
  let below = null; if (deep) { below = new THREE.SkinnedMesh(near, sunken); below.bind(mesh.skeleton, new THREE.Matrix4()); below.frustumCulled = false; below.renderOrder = -1; mesh.add(below); }
  const rig = Object.fromEntries(bones.map(bone => [bone.name, bone])), rest = Object.fromEntries(bones.map(bone => [bone.name, bone.position.clone()]));
  return { mesh, bones, rig, rest, detail(far) { const next = far ? distant : near; if (mesh.geometry !== next) { mesh.geometry = next; if (below) below.geometry = next; } } };
}
