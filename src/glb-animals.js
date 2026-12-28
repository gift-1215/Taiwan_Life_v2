/**
 * Blender GLB Wildlife Loader & Model-Space Skeletal Animation Driver for Taiwan Life.
 * Preloads all 11 Blender-sculpted native Taiwanese wildlife `.glb` models,
 * preserves their baked Normal & Roughness maps (non-plastic organic finish),
 * and drives real Blender armature bones in intuitive animal model space
 * (+X = left, +Y = up, +Z = forward) so every species animates with
 * anatomically accurate, lifelike movement regardless of Blender bone roll.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { attachBodyColliders } from './collision.js';

export const ANIMAL_IDS = [
  'muntjac', 'magpie', 'salmon', 'frog', 'hare',
  'pangolin', 'civet', 'leopardcat', 'bear', 'turtle', 'whale', 'spoonbill',
];

const MODEL_SCALES = {
  muntjac: 1.36,
  magpie: 1.14,
  salmon: 1.02,
  frog: 0.74,
  hare: 1.24,
  pangolin: 1.1,
  civet: 1.16,
  leopardcat: 1.22,
  bear: 1.5,
  turtle: 1.6,
  whale: 5.4,
  spoonbill: 1.18,
};

const Y_OFFSETS = {
  salmon: -0.28,
  turtle: -0.10,
  whale: -0.24,
};

const REST_HEIGHTS = {
  muntjac: 0.24,
  bear: 0.16,
  hare: 0.10,
  leopardcat: 0.14,
  civet: 0.11,
  pangolin: 0.05,
  magpie: 0.0, // feet grip the perch; sinking the whole bird pushed the toes through the branch
  frog: 0.03,
  spoonbill: 0.0,
};

// How each animal folds its legs to lie down, in radians for [front upper, front lower, hind upper, hind lower].
// Deer tuck the knees forward and the shins back; cats and civets lay the forearms out in front.
// The ball of a frightened pangolin: how far each part turns inward, in radians.
export const CURL = { back: 0, chest: 1.2, head: 2.1, snout: .7, tail: [1.5, 1.5, 1.4], legs: [.9, .9], lift: .04 };
export const LYING = {
  muntjac: [-1.30, 2.75, -0.46, 0.60],
  leopardcat: [1.05, -2.50, -0.50, 0.55],
  civet: [1.05, -2.50, -0.50, 0.55],
  // Short legs in one piece, spread under a body that lies on the ground.
  pangolin: [-1.15, 0, -1.10, 0],
  hare: [1.05, -2.50, -0.45, 0.80],
};

const cache = new Map(), loading = new Map();

// The website build also carries every model compressed, about a third of the size. ?v= changes with the models.
const modelUrl = (id, packed) => `${import.meta.env.BASE_URL || './'}models/${id}.${packed ? 'glbz' : 'glb'}${import.meta.env.VITE_MODELS ? `?v=${import.meta.env.VITE_MODELS}` : ''}`;
const canUnpack = () => !!import.meta.env.VITE_MODELS && 'DecompressionStream' in globalThis;

async function modelData(id) {
  const inline = globalThis.TAIWAN_LIFE_MODELS?.[id];
  if (!inline && canUnpack()) {
    try {
      const packed = await fetch(modelUrl(id, true));
      if (packed.ok) return await new Response(packed.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    } catch { /* the plain file below */ }
  }
  const plain = await fetch(inline ?? modelUrl(id));
  if (!plain.ok) throw new Error(`HTTP ${plain.status}`);
  return plain.arrayBuffer();
}

function loadModel(id) {
  if (!loading.has(id)) loading.set(id, modelData(id).then(data => new GLTFLoader().parseAsync(data, '')).then(gltf => addAnimalModel(id, gltf)).catch(error => {
    loading.delete(id);
    console.warn(`[glb-animals] Failed to load ${id}, will fall back:`, error);
  }));
  return loading.get(id);
}

export const preloadAnimalModels = (ids = ANIMAL_IDS) => Promise.all(ids.map(loadModel));

// The animals that have not come back yet can wait: one at a time, while the player looks at the first one.
// A download that hangs is left behind after a while, so the next animals still arrive.
export async function loadOtherAnimals() {
  for (const id of ANIMAL_IDS) await Promise.race([loadModel(id), new Promise(resolve => setTimeout(resolve, 20_000))]);
  navigator.serviceWorker?.controller?.postMessage({ keep: ANIMAL_IDS.map(id => modelUrl(id, canUnpack())) });
}

export function addAnimalModel(id, gltf) {
  normalizeMaterials(gltf.scene);
  // The scene's tone mapping deepens near-blacks into whatever tint the light has: brown at noon, navy at night.
  // A black bear stays black without it.
  if (id === 'bear') gltf.scene.traverse(({ material }) => { for (const mat of [material].flat()) if (mat) mat.toneMapped = false; });
  cache.set(id, gltf);
}

// Newly hatched green turtles look nothing like their mother: nearly black above, white below, and edged in white.
const HATCHLING = `
  float pale = smoothstep(.16, .42, dot(diffuseColor.rgb, vec3(.3, .59, .11)));
  float edge = EDGE;
  diffuseColor.rgb = mix(mix(vec3(.026, .030, .036), vec3(.062, .070, .080), pale), vec3(.78, .77, .70), edge);`;
const hatchlingSkins = new Map();

export function paintHatchling(model) {
  model.traverse(mesh => {
    if (!mesh.isSkinnedMesh || !mesh.material.map) return;
    const source = mesh.material;
    if (!hatchlingSkins.has(source)) {
      const edge = /Shell/.test(source.name) ? 'step(vRest.y, .277)' : /Flip/.test(source.name) ? 'step(vUpward, .80)' : 'step(vUpward, -.25)';
      const skin = source.clone();
      skin.toneMapped = false;
      skin.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying float vUpward;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vUpward = normal.y;');
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying float vUpward;')
          .replace('#include <map_fragment>', `#include <map_fragment>${HATCHLING.replace('EDGE', edge)}`);
      };
      skin.customProgramCacheKey = () => `hatchling ${edge}`;
      hatchlingSkins.set(source, skin);
    }
    mesh.material = hatchlingSkins.get(source);
  });
  return model;
}

export function hasGlbAnimal(id) {
  return cache.has(id);
}

// A model has a material for every claw, eyelid and hoof. Parts in one plain colour become a single mesh
// with the colours stored on its corners, so an animal takes a few draw calls instead of twenty.
function mergePlainParts(scene) {
  const groups = new Map();
  scene.traverse(mesh => {
    if (!mesh.isSkinnedMesh || Array.isArray(mesh.material) || mesh.material.map || mesh.material.transparent) return;
    if (!groups.has(mesh.skeleton)) groups.set(mesh.skeleton, []);
    groups.get(mesh.skeleton).push(mesh);
  });
  for (const meshes of groups.values()) {
    if (meshes.length < 2) continue;
    const parts = meshes.map(({ geometry: source, material }) => {
      const geometry = source.clone(), count = geometry.getAttribute('position').count, { r, g, b } = material.color;
      for (const name of Object.keys(geometry.attributes)) if (!['position', 'normal', 'skinIndex', 'skinWeight'].includes(name)) geometry.deleteAttribute(name);
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b]).flat(), 3));
      return geometry;
    });
    const geometry = mergeGeometries(parts);
    if (!geometry) continue;
    const [first] = meshes;
    first.geometry = geometry;
    first.material = new THREE.MeshStandardMaterial({ name: 'plain', vertexColors: true, roughness: .55, side: first.material.side });
    for (const mesh of meshes.slice(1)) mesh.removeFromParent();
  }
}

function normalizeMaterials(scene) {
  mergePlainParts(scene);
  scene.traverse(obj => {
    if (!obj.isMesh) return;
    // The sun's shadow map is drawn once for things that stand still; animals carry their own soft shadow.
    obj.castShadow = false;
    obj.receiveShadow = true;
    obj.frustumCulled = false;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      mat.metalness = 0.0;
      if ('envMapIntensity' in mat) mat.envMapIntensity = 0.35;
      const isEye = /eye|iris|pupil|catch|cl_/i.test(mat.name || '');
      if (!isEye && typeof mat.roughness === 'number' && !mat.roughnessMap) {
        mat.roughness = Math.max(mat.roughness, 0.62);
      }
      if (mat.normalMap && mat.normalScale) {
        mat.normalScale.set(0.85, 0.85);
      }
      mat.needsUpdate = true;
    }
  });
}

export function createGlbAnimal(id, index = 0) {
  const gltf = cache.get(id);
  if (!gltf) return null;

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const cloned = SkeletonUtils.clone(gltf.scene);
  // Blender exports +Y forward -> glTF -Z forward; rotate PI around Y so animal faces +Z in Three.js
  cloned.rotation.y = Math.PI;
  if (Y_OFFSETS[id]) cloned.position.y = Y_OFFSETS[id];
  body.add(cloned);

  // Compute rest world quaternions in animal model space (+X left, +Y up, +Z forward)
  root.updateWorldMatrix(true, true);
  const bones = new Map();
  const tmpQ = new THREE.Quaternion();
  cloned.traverse(obj => {
    if (obj.isMesh) {
      obj.castShadow = false;
      obj.receiveShadow = true;
      obj.frustumCulled = false;
    }
    if (obj.isBone) {
      obj.getWorldQuaternion(tmpQ);
      const restModelQ = tmpQ.clone();
      const restModelQInv = restModelQ.clone().invert();
      bones.set(obj.name.toLowerCase(), {
        bone: obj,
        restQ: obj.quaternion.clone(),
        restP: obj.position.clone(),
        restS: obj.scale.clone(),
        restModelQ,
        restModelQInv,
      });
    }
  });

  // Models with a 'Spread' morph target (magpie: folded wing -> spread wing + fanned tail,
  // modelled from flight photos in blender/build_magpie.py) open their wings by morph.
  const spreadMorphs = [];
  cloned.traverse(obj => {
    const index = obj.isMesh ? obj.morphTargetDictionary?.Spread : undefined;
    if (index !== undefined) spreadMorphs.push({ mesh: obj, index });
  });

  const baseScale = MODEL_SCALES[id] ?? 1.0;
  root.scale.setScalar(baseScale * (index === 0 ? 1 : 0.92 + (index % 3) * 0.043));

  root.userData.animal = id;
  root.userData.isGlb = true;
  root.userData.rig = {
    body,
    head: bones.get('head')?.bone ?? null,
    legs: [],
    ears: [],
    bones,
    spreadMorphs,
    restHeight: (LYING[id] && bellyHeight(cloned, id)) ?? REST_HEIGHTS[id] ?? 0.09,
    trunk: LYING[id] ? bellyHeight(cloned, id) : id === 'bear' ? SIT_HIPS.y * .8 : null,
    rearAmount: 0,
    seedOffset: index * 1.73,
  };

  attachBodyColliders(root);
  if (id === 'frog') {
    // A calling male swells the pale skin under his chin into a round bubble.
    const sac = new THREE.Mesh(new THREE.IcosahedronGeometry(.088, 2), new THREE.MeshStandardMaterial({ color: '#efe9b4', roughness: .42, flatShading: true }));
    sac.position.set(0, .124, .254); sac.visible = false; sac.castShadow = false;
    body.add(sac); root.userData.rig.sac = sac;
  }
  return root;
}

// Reusable scratch math objects (zero GC per frame)
const _euler = new THREE.Euler(0, 0, 0, 'ZXY');
const _qModel = new THREE.Quaternion();
const _qLocalDelta = new THREE.Quaternion();
const ramp = THREE.MathUtils.smoothstep;
const clamp = THREE.MathUtils.clamp;
const gesture = (time, begin, peak, decay, end) => ramp(time, begin, peak) * (1 - ramp(time, decay, end));

/**
 * Rotate a bone in animal model space (+X = animal's left, +Y = up, +Z = forward):
 *  Uses 'ZXY' order (yaw -> pitch -> roll) so wings spread outward via yaw first, then flap cleanly via roll!
 *  - pitch (+X): +pitch tilts forward/down (nose down, leg kicks back); -pitch tilts up/forward (nose up, leg swings forward)
 *  - yaw   (+Y): +yaw turns toward animal's left (+X); -yaw turns toward animal's right (-X)
 *  - roll  (+Z): +roll lifts left side / dips right side (counter-clockwise looking from +Z)
 */
const SIT_LEAN = .88, SIT_HIPS = { y: .62, z: -.52 }, SIT_HEIGHT = .30;
const TRUNK = /^(root|body|hips|pelvis|spine|spine_mid|chest|belly)/i, bellies = new Map();
// How far the trunk hangs above the ground when the animal stands: the distance it sinks to lie down.
function bellyHeight(root, id) {
  if (bellies.has(id)) return bellies.get(id);
  let lowest = Infinity;
  root.traverse(mesh => {
    if (!mesh.isSkinnedMesh) return;
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes, names = mesh.skeleton.bones.map(bone => TRUNK.test(bone.name));
    for (let i = 0; i < position.count; i++) if (skinWeight.getX(i) > .72 && names[skinIndex.getX(i)]) lowest = Math.min(lowest, position.getY(i));
  });
  bellies.set(id, Number.isFinite(lowest) ? Math.max(0, lowest) : null);
  return bellies.get(id);
}

function rotBoneModel(bones, name, pitch = 0, yaw = 0, roll = 0, scaleX = 1, scaleY = 1, scaleZ = 1) {
  const entry = bones.get(name);
  if (!entry) return;
  _euler.set(pitch, yaw, roll, 'ZXY');
  _qModel.setFromEuler(_euler);
  // Conjugation: qLocalDelta = restModelQ^-1 * qModel * restModelQ
  _qLocalDelta.copy(entry.restModelQInv).multiply(_qModel).multiply(entry.restModelQ);
  entry.bone.quaternion.copy(entry.restQ).multiply(_qLocalDelta);
  if (scaleX !== 1 || scaleY !== 1 || scaleZ !== 1) {
    entry.bone.scale.set(entry.restS.x * scaleX, entry.restS.y * scaleY, entry.restS.z * scaleZ);
  }
}

function resetAllBones(bones) {
  for (const { bone, restQ, restS } of bones.values()) {
    bone.quaternion.copy(restQ);
    bone.scale.copy(restS);
  }
}

/**
 * Natural quadruped leg stride curve:
 * Returns { hipPitch, kneePitch } in model space (+pitch swings leg back, -pitch swings leg forward).
 * Stance phase pushes leg smoothly backward; swing phase lifts knee and reaches forward.
 */
function legStride(phase, amp, isFront, isQuadrupedKnee = true) {
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  // Asymmetric push/reach feel
  const hipPitch = -s * amp;
  // Bend knee only during forward swing (when c > 0)
  const swingLift = Math.max(0, c);
  const kneePitch = isQuadrupedKnee
    ? (isFront ? swingLift * amp * 0.85 : -swingLift * amp * 0.65)
    : 0;
  return { hipPitch, kneePitch };
}

export function poseGlbAnimal(
  model,
  behavior,
  elapsed,
  pace = 1,
  distance = 0,
  alert = 0,
  look = 0,
  flightWeight = 1,
  actionTime = -1,
  gait = null,
) {
  const rig = model.userData.rig;
  const id = model.userData.animal;
  const bones = rig.bones;
  if (!bones) return;

  resetAllBones(bones);
  rig.rearAmount = 0;

  const dt = elapsed - (rig.prevTime ?? elapsed);
  const snap = !(dt > 0 && dt < 0.5);
  rig.prevTime = elapsed;

  // Smooth heading turn rate for natural head-lead, body bank & tail-trail
  const heading = model.rotation.y;
  const rawTurn = snap ? 0 : Math.atan2(Math.sin(heading - (rig.prevHead ?? heading)), Math.cos(heading - (rig.prevHead ?? heading))) / dt;
  rig.prevHead = heading;
  rig.turnRate = snap ? 0 : THREE.MathUtils.lerp(rig.turnRate ?? 0, clamp(rawTurn, -3.5, 3.5), 1 - Math.exp(-7 * dt));

  const body = rig.body;
  body.position.set(0, 0, 0);
  body.rotation.set(0, 0, 0);
  body.scale.set(1, 1, 1);

  const resting = behavior === 'rest' ? 1 - alert : 0;
  rig.restBlend = snap ? resting : THREE.MathUtils.lerp(rig.restBlend ?? resting, resting, 1 - Math.exp(-5 * dt));
  const rest = rig.restBlend;

  const step = distance * (gait ? (2 * Math.PI) / gait.stride : 8.5);
  const stroll = Boolean(gait || ['walk', 'trot', 'stalk', 'chase', 'skitter', 'hop', 'burrow-walk'].includes(behavior));
  const breathe = Math.sin(elapsed * 2.3 + (rig.seedOffset ?? 0)) * 0.018;

  if (id === 'spoonbill') {
    poseGlbSpoonbill(model, {
      behavior: behavior === 'watch' ? 'alert' : behavior,
      time: elapsed,
      age: elapsed,
      flight: behavior === 'fly' ? flightWeight : 0,
      glide: 0,
      walkSpeed: behavior === 'wade' ? 0.45 : 0,
      alert,
      gulp: 0,
      env: 1,
      calm: pace < 0.7,
      restLeg: 1,
      sleepSide: 1,
      phase: rig.seedOffset ?? 0,
    });
    return;
  }

  // ===========================================================================
  // 1. SALMON (櫻花鉤吻鮭) — Fluid model-space S-wave tail undulation + darting
  // ===========================================================================
  if (id === 'salmon') {
    const bend = clamp((rig.turnRate ?? 0) * 0.45, -0.65, 0.65);
    const freq = behavior === 'feed' ? 16.5 : behavior === 'station' ? 9.5 : 12.0;
    const stroke = (actionTime >= 0 ? actionTime : elapsed) * freq * (1 + Math.abs(bend) * 0.6);
    const power = (behavior === 'feed' ? 1.45 : behavior === 'station' ? 0.62 : 1.0) * pace;
    body.rotation.y = Math.sin(stroke) * 0.06 * power + bend * 0.12;
    body.rotation.z = -bend * 0.18;
    // Model-space yaw (+Y): both Tail_1 & Tail_2 swing cleanly side-to-side in traveling wave!
    rotBoneModel(bones, 'tail_1', 0, Math.sin(stroke - 0.65) * 0.28 * power - bend * 0.35, 0);
    rotBoneModel(bones, 'tail_2', 0, Math.sin(stroke - 1.45) * 0.44 * power - bend * 0.48, 0);
    return;
  }

  // ===========================================================================
  // 2. SPERM WHALE (抹香鯨) — Slow majestic vertical fluke strokes & dive arch
  // ===========================================================================
  if (id === 'whale') {
    const wave = elapsed * 1.55 * pace;
    const diving = behavior === 'dive';
    const diveArch = diving ? 0.22 : 0;
    body.rotation.x = Math.sin(wave) * 0.045 + diveArch * 0.4;
    body.position.y = Math.sin(wave - 0.6) * 0.05;
    // Model-space pitch (+X): vertical up/down fluke power stroke with traveling phase lag
    rotBoneModel(bones, 'tail_1', Math.sin(wave - 0.7) * 0.20 + diveArch * 0.55, 0, 0);
    rotBoneModel(bones, 'tail_2', Math.sin(wave - 1.5) * 0.32 + diveArch * 0.75, 0, 0);
    return;
  }

  // ===========================================================================
  // 3. GREEN SEA TURTLE (綠蠵龜) — Underwater bird-like figure-8 flipper flight
  // ===========================================================================
  if (id === 'turtle') {
    const swimming = behavior === 'swim';
    const nesting = behavior === 'nest';
    if (swimming) {
      // Realistic sea turtle underwater stroke: forward-up recovery, strong downward-back power stroke
      const phase = elapsed * 2.75 * pace;
      const upDown = Math.sin(phase);
      const foreAft = Math.cos(phase);
      body.position.y = -Math.sin(phase - 0.5) * 0.055;
      body.rotation.x = -0.05 + Math.sin(phase) * 0.05;
      // Left flipper (+X): +roll lifts up, -roll power-strokes down; +yaw sweeps back, -yaw reaches forward
      rotBoneModel(bones, 'flipper_fl', foreAft * 0.18, -foreAft * 0.42, upDown * 0.52);
      // Right flipper (-X): exact mirror (-roll lifts up, +roll power-strokes down; +yaw reaches forward)
      rotBoneModel(bones, 'flipper_fr', foreAft * 0.18, foreAft * 0.42, -upDown * 0.52);
      // Hind flippers act as rudders
      const rudder = clamp(rig.turnRate * 0.25, -0.35, 0.35);
      rotBoneModel(bones, 'flipper_bl', -upDown * 0.12, rudder, upDown * 0.08);
      rotBoneModel(bones, 'flipper_br', -upDown * 0.12, rudder, -upDown * 0.08);
      rotBoneModel(bones, 'head', -0.08 + breathe * 1.4, Math.sin(elapsed * 0.85) * 0.14 + rudder * 0.5, 0);
    } else if (nesting) {
      // Digging sand nest with alternating rear flippers
      const dig = Math.sin(elapsed * 2.8);
      body.rotation.x = -0.06;
      rotBoneModel(bones, 'flipper_fl', 0, -0.15, -0.18);
      rotBoneModel(bones, 'flipper_fr', 0, 0.15, 0.18);
      rotBoneModel(bones, 'flipper_bl', 0.15, Math.max(0, dig) * 0.42, -Math.max(0, dig) * 0.18);
      rotBoneModel(bones, 'flipper_br', 0.15, -Math.max(0, -dig) * 0.42, Math.max(0, -dig) * 0.18);
      rotBoneModel(bones, 'head', 0.10 + breathe * 1.5, Math.sin(elapsed * 0.7) * 0.08, 0);
    } else {
      // Heavy on-sand crawl: alternating front-flipper pull
      const crawl = distance * 7.5;
      const pullL = Math.sin(crawl);
      const pullR = Math.sin(crawl + Math.PI);
      body.rotation.z = Math.sin(crawl) * 0.05;
      rotBoneModel(bones, 'flipper_fl', 0, -pullL * 0.45, -0.14 + Math.max(0, Math.cos(crawl)) * 0.22);
      rotBoneModel(bones, 'flipper_fr', 0, pullR * 0.45, 0.14 - Math.max(0, Math.cos(crawl + Math.PI)) * 0.22);
      rotBoneModel(bones, 'flipper_bl', 0, pullR * 0.22, -0.08);
      rotBoneModel(bones, 'flipper_br', 0, -pullL * 0.22, 0.08);
      rotBoneModel(bones, 'head', 0.06 + breathe, Math.sin(crawl) * 0.08, 0);
    }
    return;
  }

  // ===========================================================================
  // 4. TAIWAN BLUE MAGPIE (臺灣藍鵲) — Dramatic wing spread + flap-and-glide!
  // ===========================================================================
  if (id === 'magpie') {
    const flying = behavior === 'fly';
    const fw = flying ? flightWeight : 0;

    // Real Taiwan Blue Magpie flight cadence: 3-4 brisk wingbeats, then brief outstretched glide!
    const cycle = (elapsed * 1.35 + (rig.seedOffset ?? 0)) % 1;
    const isGliding = flying && cycle > 0.68 && fw > 0.7;
    const glideBlend = isGliding ? Math.sin(((cycle - 0.68) / 0.32) * Math.PI) : 0;
    const flapPhase = elapsed * 21.0 * pace;
    const rawFlap = Math.sin(flapPhase);
    // Downstroke is slightly faster/stronger than upstroke
    const flap = rawFlap * (1 - glideBlend * 0.88);

    const squabbleOpen = behavior === 'squabble' ? 0.58 + Math.max(0, Math.sin(elapsed * 13)) * 0.32 : 0;
    const flickOpen = behavior === 'flick' ? 0.65 * gesture(actionTime, 0.03, 0.16, 0.34, 0.72) : 0;
    const open = flying ? fw : Math.max(squabbleOpen, flickOpen);

    // Body undulation on wingbeats; buoyant bounce on perch
    body.position.y = -rig.restHeight * rest
      + (flying ? (-Math.sin(flapPhase - 0.6) * 0.055 * (1 - glideBlend * 0.8) + glideBlend * 0.04) * fw : 0);
    body.rotation.x = flying
      ? (0.12 - glideBlend * 0.08) * fw
      : behavior === 'squabble' ? -0.18 * Math.max(0, Math.sin(elapsed * 13)) : 0;

    // FULL WING SPREAD in model space!
    // Rest wings point backward (-Z): rotating Left wing by yaw = -1.48 (-85°) swings it out to +X!
    // Rotating Right wing by yaw = +1.48 (+85°) swings it out to -X!
    // Flapping is roll around +Z (+roll lifts Left wing UP, -roll lifts Right wing UP).
    const morphWings = rig.spreadMorphs?.length > 0;
    for (const { mesh, index } of rig.spreadMorphs ?? []) mesh.morphTargetInfluences[index] = open;
    // Fallback for an old model without the morph: swing the folded wing out on the bone.
    const spreadAngle = morphWings ? 0 : 1.48 * open;
    const wingLift = flying
      ? (0.14 + flap * 0.78) * fw // Wide, unmistakable flapping strokes + dihedral in glide
      : (0.28 + Math.sin(elapsed * 13) * 0.35) * open;
    const wingPitch = flying ? (0.18 * Math.cos(flapPhase) * (1 - glideBlend)) * fw : 0;
    const wingStretch = morphWings ? 1.0 : 1.0 + 0.28 * open;

    rotBoneModel(bones, 'wing_l', wingPitch, -spreadAngle, wingLift, 1, wingStretch, 1);
    rotBoneModel(bones, 'wing_r', wingPitch, spreadAngle, -wingLift, 1, wingStretch, 1);

    // Legs tuck tightly backward under belly during flight; hop/balance on perch
    const legTuck = 1.15 * fw;
    rotBoneModel(bones, 'leg_l', legTuck + (stroll ? Math.sin(step) * 0.35 : 0), 0, 0);
    rotBoneModel(bones, 'leg_r', legTuck + (stroll ? -Math.sin(step) * 0.35 : 0), 0, 0);

    // Expressive bird head: crisp quick look-turns, pecking, alert cocking
    let headPitch = breathe * 1.2 + 0.16 * rest - 0.14 * fw;
    let headYaw = 0;
    let headRoll = 0;
    if (!flying) {
      // Crisp avian head-snaps (stepped smooth turns instead of robotic sine)
      const lookWave = Math.sin(elapsed * 1.4 + (rig.seedOffset ?? 0));
      headYaw = Math.tanh(lookWave * 2.6) * 0.36 * (1 - rest);
      headRoll = Math.tanh(Math.sin(elapsed * 0.9) * 2.2) * 0.14 * (1 - rest);
    }
    if (behavior === 'peck') {
      const peckCycle = Math.max(0, Math.sin(elapsed * 7.5)) ** 4;
      headPitch = peckCycle * 0.78;
      body.rotation.x = peckCycle * 0.28;
    } else if (behavior === 'flick') {
      headPitch = -0.24 * alert;
      headYaw = look * alert * 0.55;
    } else if (behavior === 'squabble') {
      headPitch = -0.22 + Math.sin(elapsed * 14) * 0.16;
    }
    rotBoneModel(bones, 'neck', headPitch * 0.45, headYaw * 0.42, headRoll * 0.35);
    rotBoneModel(bones, 'head', headPitch * 0.55, headYaw * 0.58, headRoll * 0.65);

    // Iconic long cobalt-blue tail: streams straight & undulating in flight, flicks on perch
    const tailPitch = flying
      ? (-0.08 + Math.sin(flapPhase - 0.9) * 0.08 * (1 - glideBlend)) * fw
      : (behavior === 'flick' ? -0.32 * alert : Math.sin(elapsed * 2.2) * 0.06 + 0.14 * rest);
    const tailYaw = clamp(-rig.turnRate * 0.16, -0.35, 0.35);
    rotBoneModel(bones, 'tail_1', tailPitch, tailYaw, 0);
    rotBoneModel(bones, 'tail_2', tailPitch * 1.35, tailYaw * 1.3, 0);
    return;
  }

  // ===========================================================================
  // 5. TAIPEI TREE FROG (臺北樹蛙) — Explosive leap, breaststroke kick & call
  // ===========================================================================
  if (id === 'frog') {
    const swimming = behavior === 'frog-swim';
    const jumping = behavior === 'jump';
    const kick = swimming
      ? gesture(actionTime % 1, 0.02, 0.24, 0.44, 0.88)
      : jumping
        ? gesture(actionTime, 0.02, 0.22, 0.55, 0.92)
        : 0;
    const lunge = behavior === 'insect' ? gesture((elapsed % 2.2), 0.1, 0.28, 0.48, 0.85) : 0;

    body.position.y = -rig.restHeight * rest + (lunge * 0.04);
    body.rotation.x = jumping ? -0.34 * kick : swimming ? -0.06 : -0.18 * lunge;

    // Hind legs kick straight BACK (+pitch extends hind legs behind frog!)
    rotBoneModel(bones, 'leg_bl', 1.05 * kick, -0.25 * kick, 0);
    rotBoneModel(bones, 'leg_br', 1.05 * kick, 0.25 * kick, 0);
    // Front arms brace forward on landing/jump, tuck back during swim glide
    rotBoneModel(bones, 'leg_fl', swimming ? 0.65 * kick : -0.45 * kick - 0.25 * lunge, 0.15 * kick, 0);
    rotBoneModel(bones, 'leg_fr', swimming ? 0.65 * kick : -0.45 * kick - 0.25 * lunge, -0.15 * kick, 0);

    // Calling vocal pulse & alert look
    const calling = behavior === 'call' ? 1 : 0;
    const callPulse = calling * Math.abs(Math.sin(elapsed * 7.5));
    rig.swell = snap ? calling : THREE.MathUtils.lerp(rig.swell ?? 0, calling, 1 - Math.exp(-6 * dt));
    rig.sac.visible = rig.swell > .04;
    rig.sac.scale.set(1, .86, .92).multiplyScalar(rig.swell * (.62 + .38 * callPulse));
    const headPitch = -0.14 * kick - 0.16 * callPulse - 0.14 * lunge + breathe * 1.8;
    const headYaw = Math.sin(elapsed * 1.1 + (rig.seedOffset ?? 0)) * 0.16 * (1 - kick);
    rotBoneModel(bones, 'head', headPitch, headYaw, 0);
    return;
  }

  // ===========================================================================
  // 6. QUADRUPED MAMMALS (muntjac, bear, leopardcat, civet, pangolin, hare)
  // ===========================================================================
  const isHare = id === 'hare';
  const isBear = id === 'bear';
  const isMuntjac = id === 'muntjac';
  const isPangolin = id === 'pangolin';
  const isCat = id === 'leopardcat';
  const isCivet = id === 'civet';

  // --- Bear upright rearing (stand / grab) ---
  if (isBear && (behavior === 'stand' || behavior === 'grab')) {
    const reach = behavior === 'grab';
    const amt = gesture(actionTime, 0.06, 0.78, reach ? 2.45 : 3.42, reach ? 3.35 : 4.75);
    rig.rearAmount = amt;
    body.rotation.x = -1.12 * amt;
    body.position.y = 0.34 * amt;
    // Neck & head pitch FORWARD (+pitch) to stay level and look straight ahead!
    rotBoneModel(bones, 'spine_mid', -0.12 * amt, 0, 0);
    rotBoneModel(bones, 'neck', 0.48 * amt, Math.sin(elapsed * 1.8) * 0.12 * amt, 0);
    rotBoneModel(bones, 'head', 0.56 * amt + Math.sin(elapsed * 4.5) * 0.06 * amt, Math.sin(elapsed * 1.8) * 0.18 * amt, 0);
    // Standing to look around, the forepaws hang in front of the chest and the white V stays visible.
    // Reaching for honey, the arms go up. The hind legs straighten under the body.
    const lift = (reach ? -0.70 : -0.06) * amt, bend = (reach ? -0.30 : 0.50) * amt;
    const swipeL = reach ? Math.sin(elapsed * 5.2) * 0.24 * amt : 0;
    const swipeR = reach ? -Math.sin(elapsed * 5.2) * 0.24 * amt : 0;
    rotBoneModel(bones, 'leg_f_upper_l', lift + swipeL, 0.12 * amt, 0);
    rotBoneModel(bones, 'leg_f_upper_r', lift + swipeR, -0.12 * amt, 0);
    rotBoneModel(bones, 'leg_f_lower_l', bend, 0, 0);
    rotBoneModel(bones, 'leg_f_lower_r', bend, 0, 0);
    rotBoneModel(bones, 'leg_b_upper_l', 1.05 * amt, 0, 0);
    rotBoneModel(bones, 'leg_b_upper_r', 1.05 * amt, 0, 0);
    rotBoneModel(bones, 'leg_b_lower_l', -0.10 * amt, 0, 0);
    rotBoneModel(bones, 'leg_b_lower_r', -0.10 * amt, 0, 0);
    return;
  }

  // --- Pangolin defensive ball-curl ---
  if (isPangolin && behavior === 'curl') {
    const arch = gesture(actionTime, 0.15, 0.92, 3.45, 4.30);
    const { back, chest, head, snout, tail, legs, lift } = CURL;
    body.position.y = lift * arch;
    body.rotation.x = back * arch;
    // The chest and head tuck in, the tail comes under and round over them, and the legs disappear inside.
    rotBoneModel(bones, 'chest', chest * arch, 0, 0);
    const short = 1 - (1 - snout) * arch;
    rotBoneModel(bones, 'head', head * arch, 0, 0, short, short, short);
    for (const [i, turn] of tail.entries()) rotBoneModel(bones, `tail_${i + 1}`, -turn * arch, 0, 0);
    const small = 1 - .62 * arch;
    for (const side of ['l', 'r']) {
      rotBoneModel(bones, `leg_f_${side}`, legs[0] * arch, 0, 0, small, small, small);
      rotBoneModel(bones, `leg_b_${side}`, -legs[1] * arch, 0, 0, small, small, small);
    }
    return;
  }

  // --- Leopard cat pounce ---
  if (isCat && behavior === 'pounce') {
    body.rotation.x = -0.24;
    rotBoneModel(bones, 'spine_mid', -0.18, 0, 0);
    rotBoneModel(bones, 'chest', -0.12, 0, 0);
    rotBoneModel(bones, 'neck', 0.20, 0, 0);
    rotBoneModel(bones, 'head', 0.16, 0, 0);
    // Forepaws reach far forward (-pitch), hind legs push back (+pitch)
    rotBoneModel(bones, 'leg_f_upper_l', -0.72, 0, 0);
    rotBoneModel(bones, 'leg_f_upper_r', -0.72, 0, 0);
    rotBoneModel(bones, 'leg_f_lower_l', -0.18, 0, 0);
    rotBoneModel(bones, 'leg_f_lower_r', -0.18, 0, 0);
    rotBoneModel(bones, 'leg_b_upper_l', 0.68, 0, 0);
    rotBoneModel(bones, 'leg_b_upper_r', 0.68, 0, 0);
    rotBoneModel(bones, 'tail_1', -0.20, 0, 0);
    rotBoneModel(bones, 'tail_2', -0.15, 0, 0);
    return;
  }

  // --- Tree climbing (bear & civet) ---
  if (behavior === 'climb') {
    const climbPhase = elapsed * 6.5 * pace;
    const cL = Math.sin(climbPhase);
    const cR = Math.sin(climbPhase + Math.PI);
    rotBoneModel(bones, 'leg_f_upper_l', -0.55 - cL * 0.35, 0, 0);
    rotBoneModel(bones, 'leg_f_upper_r', -0.55 - cR * 0.35, 0, 0);
    rotBoneModel(bones, 'leg_b_upper_l', -0.25 - cR * 0.35, 0, 0);
    rotBoneModel(bones, 'leg_b_upper_r', -0.25 - cL * 0.35, 0, 0);
    rotBoneModel(bones, 'neck', -0.25, 0, 0);
    rotBoneModel(bones, 'head', -0.22, Math.sin(elapsed * 2.1) * 0.15, 0);
    return;
  }

  // --- Body motion: gait bob, lateral roll & crouch ---
  const isStalk = behavior === 'stalk';
  const isHiss = behavior === 'hiss';
  const bob = stroll ? Math.abs(Math.sin(step)) * (isHare ? 0.05 : isBear ? 0.036 : 0.026) * pace : 0;
  body.position.y = -rig.restHeight * rest + bob - (isStalk ? 0.085 : 0) - (isHiss ? 0.04 * alert : 0);

  if (isBear && rest > .001) {
    // Sitting on its haunches: the back tips up around the hips and the hind legs reach forward.
    const lean = SIT_LEAN * rest, { y, z } = SIT_HIPS;
    body.rotation.x = -lean;
    body.position.y = SIT_HEIGHT * rest + y * (1 - rest) - (y * Math.cos(lean) + z * Math.sin(lean));
    body.position.z = z - (z * Math.cos(lean) - y * Math.sin(lean));
  }
  if (stroll) {
    // Subtle shoulder/hip sway during walking
    body.rotation.z = Math.sin(step) * (isBear ? 0.052 : isPangolin ? 0.065 : isCat ? 0.018 : 0.026) * pace;
    body.rotation.x = Math.sin(step * 2) * (isHare ? 0.12 : 0.022) * pace;
  }

  // Spine articulation (supple cat/hare spine flex, arched hiss)
  if (isHare && stroll) {
    const boundFlex = Math.sin(step) * 0.20 * pace;
    rotBoneModel(bones, 'chest', boundFlex, 0, 0);
  } else if (isCat && isHiss) {
    rotBoneModel(bones, 'spine_mid', -0.28 * alert, 0, 0);
    rotBoneModel(bones, 'chest', 0.22 * alert, 0, 0);
  } else if (stroll && bones.has('spine_mid')) {
    rotBoneModel(bones, 'spine_mid', 0, Math.sin(step) * (isCat ? 0.09 : 0.05) * pace, 0);
  }

  // --- Leg stride kinematics (true model-space pitch + anatomical knee bend) ---
  const swingAmp = (
    isPangolin ? 0.26
      : isHare ? 0.56
        : behavior === 'trot' || behavior === 'chase' ? 0.58
          : behavior === 'stalk' ? 0.28
            : isBear ? 0.36
              : 0.42
  ) * pace;

  const phaseFL = step;
  const phaseFR = isHare ? step + 0.18 : step + Math.PI;
  const phaseBL = isHare ? step + Math.PI : step + Math.PI * 1.15;
  const phaseBR = isHare ? step + Math.PI + 0.18 : step + Math.PI * 0.15;

  const fl = stroll ? legStride(phaseFL, swingAmp, true) : { hipPitch: 0, kneePitch: 0 };
  const fr = stroll ? legStride(phaseFR, swingAmp, true) : { hipPitch: 0, kneePitch: 0 };
  const bl = stroll ? legStride(phaseBL, swingAmp, false) : { hipPitch: 0, kneePitch: 0 };
  const br = stroll ? legStride(phaseBR, swingAmp, false) : { hipPitch: 0, kneePitch: 0 };

  // Special forepaw behaviors (digging, grooming face)
  const digging = ['dig', 'den', 'scratch'].includes(behavior);
  const digL = digging ? Math.sin(elapsed * 9.5) * 0.52 * pace : 0;
  const digR = digging ? Math.sin(elapsed * 9.5 + Math.PI) * 0.52 * pace : 0;
  const grooming = isHare && behavior === 'groom';
  // Washing its face: the hare sits up on its haunches and rubs both paws over a lowered head.
  rig.sitUp = snap ? +grooming : THREE.MathUtils.lerp(rig.sitUp ?? 0, +grooming, 1 - Math.exp(-6 * dt));
  const sitUp = rig.sitUp, groomSwing = sitUp * (-1.50 + Math.sin(elapsed * 8.5) * 0.20);
  if (sitUp > .001) { body.rotation.x -= .74 * sitUp; body.position.y += .115 * sitUp; }

  // Resting fold: forelegs tuck forward-under (-pitch upper, +pitch lower); hind legs fold forward (-pitch upper, +pitch lower)
  const lying = LYING[id];
  const restF = 0.65 * rest;
  const restB = -0.62 * rest;
  const [foldF, foldFL, foldB, foldBL] = isBear ? [.62 * rest, -.22 * rest, -.62 * rest, .30 * rest]
    : lying ? lying.map(angle => angle * rest) : [-restF, restF * 1.45, restB, -restB * 1.35];
  const stalkBend = isStalk ? 0.26 : 0;

  // 2-segment legs (muntjac, bear, leopardcat, civet, hare hindlegs)
  rotBoneModel(bones, 'leg_f_upper_l', fl.hipPitch + foldF - stalkBend + digL, 0, 0);
  rotBoneModel(bones, 'leg_f_upper_r', fr.hipPitch + foldF - stalkBend + digR, 0, 0);
  rotBoneModel(bones, 'leg_f_lower_l', fl.kneePitch + foldFL + stalkBend * 1.3, 0, 0);
  rotBoneModel(bones, 'leg_f_lower_r', fr.kneePitch + foldFL + stalkBend * 1.3, 0, 0);

  rotBoneModel(bones, 'leg_b_upper_l', bl.hipPitch + foldB - stalkBend - .41 * sitUp, 0, 0);
  rotBoneModel(bones, 'leg_b_upper_r', br.hipPitch + foldB - stalkBend - .41 * sitUp, 0, 0);
  rotBoneModel(bones, 'leg_b_lower_l', bl.kneePitch + foldBL + stalkBend * 1.1, 0, 0);
  rotBoneModel(bones, 'leg_b_lower_r', br.kneePitch + foldBL + stalkBend * 1.1, 0, 0);

  // Single-segment legs (pangolin, hare forelegs) & hare hind paws
  const plainF = isPangolin ? foldF : -restF, plainB = isPangolin ? foldB : restB;
  rotBoneModel(bones, 'leg_f_l', fl.hipPitch + plainF + digL + groomSwing, 0, 0);
  rotBoneModel(bones, 'leg_f_r', fr.hipPitch + plainF + digR + groomSwing, 0, 0);
  rotBoneModel(bones, 'leg_b_l', bl.hipPitch + plainB, 0, 0);
  rotBoneModel(bones, 'leg_b_r', br.hipPitch + plainB, 0, 0);
  rotBoneModel(bones, 'leg_b_paw_l', bl.kneePitch * 0.7 - (lying ? -.35 * rest : restB * 0.5) + .95 * sitUp, 0, 0);
  rotBoneModel(bones, 'leg_b_paw_r', br.kneePitch * 0.7 - (lying ? -.35 * rest : restB * 0.5) + .95 * sitUp, 0, 0);

  // --- Neck & Head in model space (+pitch = nose DOWN, -pitch = nose UP!) ---
  let headPitch = (isBear ? .62 : isPangolin ? -.40 : lying ? .10 : 0.22) * rest + breathe + (stroll ? Math.sin(step * 0.5) * 0.045 * pace : 0);
  let headYaw = Math.sin(elapsed * 1.15 + (rig.seedOffset ?? 0)) * 0.20 * (1 - alert)
    + clamp(rig.turnRate * 0.18, -0.32, 0.32);
  let headRoll = 0;

  if (behavior === 'graze' || behavior === 'nibble' || behavior === 'fruit' || behavior === 'honey' || behavior === 'hunt') {
    // Genuinely lower head DOWN (+pitch) to graze/eat!
    headPitch = (isMuntjac ? 0.78 : isBear ? 0.55 : 0.58) + Math.sin(elapsed * 3.8) * 0.10 * pace;
    headYaw = Math.sin(elapsed * 1.3) * 0.14;
  } else if (behavior === 'drink') {
    headPitch = 0.96 + Math.sin(elapsed * 5.2) * 0.05;
    body.rotation.x = 0.14;
  } else if (behavior === 'mark') {
    // Muntjac gently rubbing preorbital scent gland / antler base against tree trunk
    headPitch = 0.12 + Math.sin(elapsed * 4.2) * 0.12;
    headYaw = Math.sin(elapsed * 4.2) * 0.28;
    headRoll = Math.cos(elapsed * 4.2) * 0.22;
  } else if (behavior === 'muntjac-alert' || behavior === 'sniff-up') {
    // Head snaps UP (-pitch) and turns toward the viewer!
    headPitch = -0.36 * alert;
    headYaw = look * alert * 0.52;
  } else if (behavior === 'sniff') {
    headPitch = -0.26 + Math.sin(elapsed * 6.5) * 0.08 * pace;
  } else if (isHiss) {
    headPitch = -0.18 * alert;
    headYaw = look * alert * 0.35;
  } else if (isStalk) {
    headPitch = 0.12;
    headYaw = 0;
  } else if (digging) {
    headPitch = 0.42 + Math.sin(elapsed * 9.5) * 0.06;
  } else if (grooming) {
    headPitch = 0.86 + Math.sin(elapsed * 8.5) * 0.09;
  }

  if (bones.has('neck')) {
    rotBoneModel(bones, 'neck', headPitch * 0.52, headYaw * 0.45, headRoll * 0.35);
    rotBoneModel(bones, 'head', headPitch * 0.48, headYaw * 0.55, headRoll * 0.65);
  } else {
    rotBoneModel(bones, 'head', headPitch, headYaw, headRoll);
  }

  // --- Hare ears: alert swiveling & burrow flattening ---
  if (isHare) {
    const earFlat = behavior === 'burrow-walk' ? 0.85 : 0; // +pitch folds ears back flat
    const earTwitch = Math.sin(elapsed * 2.4 + (rig.seedOffset ?? 0)) * 0.10;
    rotBoneModel(bones, 'ear_l', earFlat + earTwitch, 0.08 + earTwitch, 0);
    rotBoneModel(bones, 'ear_r', earFlat - earTwitch, -0.08 - earTwitch, 0);
  }

  // --- Tails in clean model space (zero bone-roll kinks!) ---
  const tFreq = isPangolin ? 1.5 : isCat ? 2.1 : 2.3;
  const tAmp = isPangolin ? 0.07 : isCat ? 0.16 : 0.14;
  const turnTrail = clamp(-rig.turnRate * 0.16, -0.32, 0.32);
  for (let i = 1; i <= 4; i++) {
    const bName = `tail_${i}`;
    if (!bones.has(bName)) continue;
    const wag = Math.sin(elapsed * tFreq - i * 0.7) * tAmp * (stroll ? 1.15 : 0.7);
    const lift = isCat && isHiss ? 0.25 * alert : Math.sin(elapsed * tFreq * 0.7 - i) * 0.05;
    // A sleeping pangolin lays its tail around its side.
    const laid = rest * (isCat ? [0, .30, .12, -.10, -.12][i] : isCivet ? [0, .16, .05, -.10, -.10][i] : 0);
    rotBoneModel(bones, bName, lift * (1 - rest * .8) + laid, wag * (1 - rest * .7) + turnTrail * (0.35 + i * 0.2) + (isPangolin ? .52 * rest : 0), 0);
  }
  if (isMuntjac && bones.has('tail')) {
    // Muntjac flashes its white-underside tail UP (+pitch lifts -Z tail toward +Y) when trotting or startled!
    const flash = behavior === 'trot' || behavior === 'flee' ? 0.95 : alert > 0.4 ? 0.55 * alert : 0;
    rotBoneModel(bones, 'tail', flash, Math.sin(elapsed * 3.8) * 0.12, 0);
  }
}

/**
 * High-detail skeletal animation driver for the Black-faced Spoonbill (黑面琵鷺).
 * Supports authentic field-observed wetland behaviors:
 *  - fly:     outstretched neck (spoonbill diagnostic vs retracted heron neck), steady wingbeats & glide, trailing legs
 *  - sweep:   leaning forward, spatulate bill dipped in shallow water sweeping side-to-side + upward fish gulp
 *  - wade:    high-stepping shallow-water walk scanning for prey
 *  - one-leg: standing calmly on one leg with the other tucked neatly into belly plumage
 *  - sleep:   head curled back and bill tucked into dorsal scapular feathers while resting on one leg
 *  - preen:   turning head to nibble and oil wing/breast feathers
 *  - bathe:   crouching low in shallow water, ducking head and splashing half-spread wings + tail shake
 *  - stretch: raising both snowy wings smoothly overhead while extending neck
 *  - alert:   upright vigilant posture scanning surroundings
 */
export function poseGlbSpoonbill(model, state = {}) {
  const rig = model?.userData?.rig;
  const bones = rig?.bones;
  if (!bones) return;

  resetAllBones(bones);

  const {
    behavior = 'wade',
    time = 0,
    age = 0,
    flight = 0,
    glide = 0,
    walkSpeed = 0,
    alert = 0,
    gulp = 0,
    env = 1,
    calm = false,
    restLeg = 1,
    sleepSide = 1,
    phase = rig.seedOffset ?? 0,
  } = state;

  const body = rig.body;
  body.position.set(0, 0, 0);
  body.rotation.set(0, 0, 0);
  body.scale.set(1, 1, 1);

  const breathe = Math.sin(time * 2.1 + phase) * 0.016;
  const fw = clamp(flight, 0, 1);
  const active = clamp(env, 0, 1) * (1 - fw);
  const pacing = calm ? 0.62 : 1.0;

  let bodyY = 0;
  let bodyPitch = 0;
  let bodyRoll = 0;

  let n1Pitch = 0.04 + breathe; let n1Yaw = 0; let n1Roll = 0;
  let n2Pitch = -0.03; let n2Yaw = 0; let n2Roll = 0;
  let n3Pitch = -0.02; let n3Yaw = 0; let n3Roll = 0;
  let headPitch = 0.04; let headYaw = Math.sin(time * 0.75 + phase) * 0.16; let headRoll = 0;
  let jawPitch = 0;
  let tailPitch = Math.sin(time * 1.6 + phase) * 0.03;
  let tailYaw = 0;

  let spread = 0;
  let wingLPitch = 0; let wingLRoll = 0;
  let wingRPitch = 0; let wingRRoll = 0;

  let legUL = 0; let legLL = 0; let footL = 0;
  let legUR = 0; let legLR = 0; let footR = 0;

  // --- 1. Standing / Wetland behaviors (weighted by active envelope) ---
  if (active > 0.001) {
    if (behavior === 'sweep') {
      const sweepWave = Math.sin(time * 3.15 * pacing + phase);
      const gulpMask = clamp(gulp, 0, 1);
      const dip = active * (1 - gulpMask);
      bodyPitch += 0.22 * dip - 0.06 * gulpMask * active;
      bodyY += -0.028 * dip;

      // Dip neck down and sweep spatulate bill smoothly left-right through shallow water
      n1Pitch += 0.50 * dip - 0.18 * gulpMask * active;
      n2Pitch += 0.36 * dip - 0.14 * gulpMask * active;
      n3Pitch += 0.18 * dip - 0.10 * gulpMask * active;
      headPitch += 0.14 * dip - 0.42 * gulpMask * active;

      n1Yaw += sweepWave * 0.26 * dip;
      n2Yaw += sweepWave * 0.32 * dip;
      n3Yaw += sweepWave * 0.26 * dip;
      headYaw = headYaw * (1 - dip) + sweepWave * 0.24 * dip;
      headRoll += -sweepWave * 0.10 * dip;

      // Slightly parted mandibles to sense prey; open/close rapidly when tossing fish back
      jawPitch += (0.12 + 0.04 * Math.abs(sweepWave)) * dip + (0.24 * Math.abs(Math.sin(time * 16))) * gulpMask * active;
      tailPitch += -0.10 * dip;
    } else if (behavior === 'one-leg') {
      const tuck = active;
      bodyRoll += -restLeg * 0.045 * tuck;
      bodyY += 0.006 * Math.sin(time * 1.5 + phase) * tuck;
      const scan = Math.tanh(Math.sin(time * 0.65 + phase) * 2.0) * 0.28;
      n1Pitch += -0.06 * tuck;
      n2Pitch += 0.10 * tuck;
      n3Pitch += 0.04 * tuck;
      headPitch += 0.06 * tuck;
      headYaw = scan * tuck;

      if (restLeg > 0) {
        legUL += -1.32 * tuck;
        legLL += 2.62 * tuck;
        footL += 0.9 * tuck;
      } else {
        legUR += -1.32 * tuck;
        legLR += 2.62 * tuck;
        footR += 0.9 * tuck;
      }
    } else if (behavior === 'sleep') {
      const tuck = active;
      const s = sleepSide >= 0 ? 1 : -1;
      bodyPitch += 0.04 * tuck;
      bodyRoll += -restLeg * 0.04 * tuck;
      bodyY += -0.015 * tuck + Math.sin(time * 1.2 + phase) * 0.008 * tuck;

      // Curl neck back and nestle the black spoonbill into the white dorsal plumage
      n1Pitch += -0.12 * tuck;
      n1Yaw += s * 0.62 * tuck;
      n1Roll += -s * 0.12 * tuck;
      n2Pitch += 0.24 * tuck;
      n2Yaw += s * 0.82 * tuck;
      n3Pitch += 0.44 * tuck;
      n3Yaw += s * 0.66 * tuck;
      headPitch = 0.36 * tuck;
      headYaw = s * 0.32 * tuck;
      headRoll = s * 0.18 * tuck;

      // Classic roosting posture: also tuck one leg up
      if (restLeg > 0) {
        legUL += -0.80 * tuck;
        legLL += 1.52 * tuck;
        footL += 0.40 * tuck;
      } else {
        legUR += -0.80 * tuck;
        legLR += 1.52 * tuck;
        footR += 0.40 * tuck;
      }
    } else if (behavior === 'preen') {
      const p = active;
      const s = sleepSide >= 0 ? 1 : -1;
      const nibble = Math.sin(time * 7.8 * pacing + phase);
      const shift = Math.sin(time * 1.45 + phase);
      bodyRoll += s * 0.05 * p;

      n1Pitch += (0.28 + shift * 0.08) * p;
      n1Yaw += s * (0.42 + shift * 0.12) * p;
      n2Pitch += (0.44 + nibble * 0.06) * p;
      n2Yaw += s * 0.48 * p;
      n3Pitch += (0.34 + nibble * 0.08) * p;
      n3Yaw += s * 0.34 * p;
      headPitch = (0.26 + nibble * 0.12) * p;
      headYaw = s * (0.24 + nibble * 0.10) * p;
      jawPitch += (0.08 + Math.max(0, nibble) * 0.10) * p;

      // Lightly ruffle the wing being preened
      spread = Math.max(spread, 0.14 * p);
      if (s > 0) wingLRoll += (0.14 + Math.max(0, nibble) * 0.08) * p;
      else wingRRoll += -(0.14 + Math.max(0, nibble) * 0.08) * p;
      tailYaw += -s * 0.12 * p;
    } else if (behavior === 'bathe') {
      const b = active;
      const splash = Math.sin(time * 15.5 * pacing + phase);
      const duck = Math.sin(time * 2.5 * pacing + phase);
      const duckDown = Math.max(0, duck);
      const tossUp = Math.max(0, -duck);

      // Crouch low into the shallow water
      bodyY += -0.15 * b;
      bodyPitch += (0.16 * duckDown - 0.10 * tossUp) * b;
      bodyRoll += splash * 0.055 * b;
      legUL += -0.44 * b; legLL += 0.78 * b; footL += -0.34 * b;
      legUR += -0.44 * b; legLR += 0.78 * b; footR += -0.34 * b;

      // Dip bill & head into water then shake droplets over back
      n1Pitch += (0.42 * duckDown - 0.18 * tossUp) * b;
      n2Pitch += (0.35 * duckDown - 0.14 * tossUp) * b;
      n3Pitch += (0.22 * duckDown - 0.10 * tossUp) * b;
      headPitch = (0.28 * duckDown - 0.24 * tossUp) * b;
      headYaw = Math.sin(time * 11.0 + phase) * 0.22 * tossUp * b;

      // Half-spread splashing wings + rapid tail shake
      spread = Math.max(spread, 0.56 * b);
      wingLRoll += (0.22 + splash * 0.34) * b;
      wingRRoll += -(0.22 - splash * 0.34) * b;
      wingLPitch += 0.14 * b;
      wingRPitch += 0.14 * b;
      tailYaw += Math.sin(time * 18.0 + phase) * 0.28 * b;
      tailPitch += -0.14 * b;
    } else if (behavior === 'stretch') {
      const st = active;
      const reach = Math.sin(clamp(env, 0, 1) * Math.PI * 0.5);
      bodyPitch += -0.06 * st;
      bodyY += 0.02 * st;
      n1Pitch += 0.14 * st;
      n2Pitch += -0.08 * st;
      n3Pitch += -0.10 * st;
      headPitch = -0.12 * st;
      headYaw = Math.sin(time * 0.9 + phase) * 0.10 * st;

      // Graceful double-wing overhead stretch
      spread = Math.max(spread, 0.86 * reach * st);
      wingLRoll += (0.58 + Math.sin(time * 2.2) * 0.06) * reach * st;
      wingRRoll += -(0.58 + Math.sin(time * 2.2) * 0.06) * reach * st;
      wingLPitch += -0.12 * reach * st;
      wingRPitch += -0.12 * reach * st;
      tailPitch += -0.18 * st;
    } else if (behavior === 'wade') {
      // Scanning shallow water while walking
      n1Pitch += 0.16 * active;
      n2Pitch += 0.12 * active;
      n3Pitch += 0.06 * active;
      headPitch += 0.14 * active;
      headYaw = Math.sin(time * 1.15 + phase) * 0.24 * active;
    }

    // Wading leg stride whenever moving horizontally in water (wade or sweep)
    const stepAmp = clamp(walkSpeed * 2.3, 0, 1) * (1 - fw);
    if (stepAmp > 0.01 && behavior !== 'one-leg' && behavior !== 'sleep' && behavior !== 'bathe') {
      const stride = time * 2.85 * pacing + phase;
      const sL = Math.sin(stride);
      const cL = Math.cos(stride);
      const sR = Math.sin(stride + Math.PI);
      const cR = Math.cos(stride + Math.PI);
      const liftL = Math.max(0, cL) * stepAmp;
      const liftR = Math.max(0, cR) * stepAmp;

      bodyY += Math.abs(sL) * 0.016 * stepAmp;
      bodyRoll += sL * 0.026 * stepAmp;

      legUL += -sL * 0.30 * stepAmp;
      legLL += liftL * 0.56;
      footL += sL * 0.16 * stepAmp - liftL * 0.32;

      legUR += -sR * 0.30 * stepAmp;
      legLR += liftR * 0.56;
      footR += sR * 0.16 * stepAmp - liftR * 0.32;
    }
  }

  // --- 2. Alert / Startle override (tall upright neck + vigilant scanning) ---
  const al = clamp(alert, 0, 1) * (1 - fw);
  if (al > 0.01) {
    n1Pitch = THREE.MathUtils.lerp(n1Pitch, -0.16, al);
    n2Pitch = THREE.MathUtils.lerp(n2Pitch, -0.12, al);
    n3Pitch = THREE.MathUtils.lerp(n3Pitch, -0.06, al);
    headPitch = THREE.MathUtils.lerp(headPitch, -0.08, al);
    headYaw = THREE.MathUtils.lerp(headYaw, Math.sin(time * 4.2 + phase) * 0.42, al);
    spread = Math.max(spread, 0.16 * al);
    wingLRoll += 0.14 * al;
    wingRRoll -= 0.14 * al;
  }

  // --- 3. Flight override (outstretched neck, steady broad wingbeats + glide, trailing legs) ---
  if (fw > 0.001) {
    const flapFreq = calm ? 7.2 : 10.6;
    const flapPhase = age * flapFreq - phase;
    const flap = Math.sin(flapPhase) * (1 - clamp(glide, 0, 0.9));

    bodyY = THREE.MathUtils.lerp(bodyY, -Math.sin(flapPhase - 0.55) * 0.06 * (1 - glide * 0.7), fw);
    bodyPitch = THREE.MathUtils.lerp(bodyPitch, 0.08 - glide * 0.04, fw);
    bodyRoll = THREE.MathUtils.lerp(bodyRoll, Math.sin(age * 1.9 + phase) * 0.04, fw);

    // Spoonbills fly with their neck & spatulate bill extended straight forward!
    n1Pitch = THREE.MathUtils.lerp(n1Pitch, 0.54, fw);
    n2Pitch = THREE.MathUtils.lerp(n2Pitch, 0.24, fw);
    n3Pitch = THREE.MathUtils.lerp(n3Pitch, -0.22, fw);
    headPitch = THREE.MathUtils.lerp(headPitch, -0.44, fw);
    n1Yaw *= (1 - fw);
    n2Yaw *= (1 - fw);
    n3Yaw *= (1 - fw);
    headYaw *= (1 - fw);
    jawPitch *= (1 - fw);

    spread = THREE.MathUtils.lerp(spread, 1.0, fw);
    const flightRoll = 0.08 + flap * 0.62;
    const flightPitch = Math.cos(flapPhase) * 0.14 * (1 - glide);
    wingLRoll = THREE.MathUtils.lerp(wingLRoll, flightRoll, fw);
    wingRRoll = THREE.MathUtils.lerp(wingRRoll, -flightRoll, fw);
    wingLPitch = THREE.MathUtils.lerp(wingLPitch, flightPitch, fw);
    wingRPitch = THREE.MathUtils.lerp(wingRPitch, flightPitch, fw);

    // Long black legs trail straight behind the tail in flight
    legUL = THREE.MathUtils.lerp(legUL, 1.32, fw);
    legLL = THREE.MathUtils.lerp(legLL, 0.14, fw);
    footL = THREE.MathUtils.lerp(footL, 0.34, fw);
    legUR = THREE.MathUtils.lerp(legUR, 1.32, fw);
    legLR = THREE.MathUtils.lerp(legLR, 0.14, fw);
    footR = THREE.MathUtils.lerp(footR, 0.34, fw);
    tailPitch = THREE.MathUtils.lerp(tailPitch, -0.06 + flap * 0.05, fw);
  }

  // Apply transforms
  body.position.y = bodyY;
  body.rotation.x = bodyPitch;
  body.rotation.z = bodyRoll;

  for (const { mesh, index } of rig.spreadMorphs ?? []) {
    mesh.morphTargetInfluences[index] = clamp(spread, 0, 1);
  }

  rotBoneModel(bones, 'neck_1', n1Pitch, n1Yaw, n1Roll);
  rotBoneModel(bones, 'neck_2', n2Pitch, n2Yaw, n2Roll);
  rotBoneModel(bones, 'neck_3', n3Pitch, n3Yaw, n3Roll);
  rotBoneModel(bones, 'head', headPitch, headYaw, headRoll);
  rotBoneModel(bones, 'jaw', jawPitch, 0, 0);
  rotBoneModel(bones, 'tail', tailPitch, tailYaw, 0);

  rotBoneModel(bones, 'wing_l', wingLPitch, 0, wingLRoll);
  rotBoneModel(bones, 'wing_r', wingRPitch, 0, wingRRoll);

  rotBoneModel(bones, 'leg_upper_l', legUL, 0, 0);
  rotBoneModel(bones, 'leg_lower_l', legLL, 0, 0);
  rotBoneModel(bones, 'foot_l', footL, 0, 0);
  rotBoneModel(bones, 'leg_upper_r', legUR, 0, 0);
  rotBoneModel(bones, 'leg_lower_r', legLR, 0, 0);
  rotBoneModel(bones, 'foot_r', footR, 0, 0);
}
