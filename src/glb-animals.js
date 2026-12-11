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
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { attachBodyColliders } from './collision.js';

export const ANIMAL_IDS = [
  'muntjac', 'magpie', 'salmon', 'frog', 'hare',
  'pangolin', 'civet', 'leopardcat', 'bear', 'turtle', 'whale',
];

const MODEL_SCALES = {
  muntjac: 1.06,
  magpie: 0.94,
  salmon: 0.86,
  frog: 0.62,
  hare: 1.04,
  pangolin: 0.94,
  civet: 0.96,
  leopardcat: 0.98,
  bear: 1.24,
  turtle: 1.45,
  whale: 4.85,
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
};

const cache = new Map();
let preloadPromise = null;

export function preloadAnimalModels() {
  if (preloadPromise) return preloadPromise;
  const loader = new GLTFLoader();
  const base = import.meta.env.BASE_URL || './';
  preloadPromise = Promise.all(
    ANIMAL_IDS.map(id => new Promise(resolve => {
      loader.load(
        `${base}models/${id}.glb`,
        gltf => {
          normalizeMaterials(gltf.scene);
          cache.set(id, gltf);
          resolve(true);
        },
        undefined,
        err => {
          console.warn(`[glb-animals] Failed to load ${id}.glb, will fall back:`, err);
          resolve(false);
        },
      );
    })),
  );
  return preloadPromise;
}

export function hasGlbAnimal(id) {
  return cache.has(id);
}

function normalizeMaterials(scene) {
  scene.traverse(obj => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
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
      obj.castShadow = true;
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
    restHeight: REST_HEIGHTS[id] ?? 0.09,
    rearAmount: 0,
    seedOffset: index * 1.73,
  };

  attachBodyColliders(root);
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
    const callPulse = behavior === 'call' ? Math.abs(Math.sin(elapsed * 7.5)) : 0;
    const headPitch = -0.14 * kick - 0.16 * callPulse - 0.14 * lunge + breathe * 1.8;
    const headYaw = Math.sin(elapsed * 1.1 + (rig.seedOffset ?? 0)) * 0.16 * (1 - kick);
    rotBoneModel(bones, 'head', headPitch, headYaw, 0, 1 + callPulse * 0.12, 1 + callPulse * 0.14, 1);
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
    // Forearms reach forward (-pitch), hind legs straighten down (+pitch) to balance upright
    const swipeL = reach ? Math.sin(elapsed * 5.2) * 0.24 * amt : 0;
    const swipeR = reach ? -Math.sin(elapsed * 5.2) * 0.24 * amt : 0;
    rotBoneModel(bones, 'leg_f_upper_l', -0.78 * amt + swipeL, 0.12 * amt, 0);
    rotBoneModel(bones, 'leg_f_upper_r', -0.78 * amt + swipeR, -0.12 * amt, 0);
    rotBoneModel(bones, 'leg_f_lower_l', -0.35 * amt, 0, 0);
    rotBoneModel(bones, 'leg_f_lower_r', -0.35 * amt, 0, 0);
    rotBoneModel(bones, 'leg_b_upper_l', 1.05 * amt, 0, 0);
    rotBoneModel(bones, 'leg_b_upper_r', 1.05 * amt, 0, 0);
    rotBoneModel(bones, 'leg_b_lower_l', -0.10 * amt, 0, 0);
    rotBoneModel(bones, 'leg_b_lower_r', -0.10 * amt, 0, 0);
    return;
  }

  // --- Pangolin defensive ball-curl ---
  if (isPangolin && behavior === 'curl') {
    const arch = gesture(actionTime, 0.15, 0.92, 3.45, 4.30);
    body.position.y = 0.04 * arch;
    // Inward curl: chest & head tuck DOWN/IN (+pitch), tail curls UNDER/FORWARD (-pitch)
    rotBoneModel(bones, 'chest', 0.72 * arch, 0, 0);
    rotBoneModel(bones, 'head', 0.88 * arch, 0, 0);
    rotBoneModel(bones, 'tail_1', -0.68 * arch, 0, 0);
    rotBoneModel(bones, 'tail_2', -0.78 * arch, 0, 0);
    rotBoneModel(bones, 'tail_3', -0.72 * arch, 0, 0);
    rotBoneModel(bones, 'leg_f_l', 0.75 * arch, 0, 0);
    rotBoneModel(bones, 'leg_f_r', 0.75 * arch, 0, 0);
    rotBoneModel(bones, 'leg_b_l', -0.75 * arch, 0, 0);
    rotBoneModel(bones, 'leg_b_r', -0.75 * arch, 0, 0);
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
  const groomSwing = grooming ? -0.82 + Math.sin(elapsed * 8.5) * 0.18 : 0;

  // Resting fold: forelegs tuck forward-under (-pitch upper, +pitch lower); hind legs fold forward (-pitch upper, +pitch lower)
  const restF = 0.65 * rest;
  const restB = -0.62 * rest;
  const stalkBend = isStalk ? 0.26 : 0;

  // 2-segment legs (muntjac, bear, leopardcat, civet, hare hindlegs)
  rotBoneModel(bones, 'leg_f_upper_l', fl.hipPitch - restF - stalkBend + digL, 0, 0);
  rotBoneModel(bones, 'leg_f_upper_r', fr.hipPitch - restF - stalkBend + digR, 0, 0);
  rotBoneModel(bones, 'leg_f_lower_l', fl.kneePitch + restF * 1.45 + stalkBend * 1.3, 0, 0);
  rotBoneModel(bones, 'leg_f_lower_r', fr.kneePitch + restF * 1.45 + stalkBend * 1.3, 0, 0);

  rotBoneModel(bones, 'leg_b_upper_l', bl.hipPitch + restB - stalkBend, 0, 0);
  rotBoneModel(bones, 'leg_b_upper_r', br.hipPitch + restB - stalkBend, 0, 0);
  rotBoneModel(bones, 'leg_b_lower_l', bl.kneePitch - restB * 1.35 + stalkBend * 1.1, 0, 0);
  rotBoneModel(bones, 'leg_b_lower_r', br.kneePitch - restB * 1.35 + stalkBend * 1.1, 0, 0);

  // Single-segment legs (pangolin, hare forelegs) & hare hind paws
  rotBoneModel(bones, 'leg_f_l', fl.hipPitch - restF + digL + groomSwing, 0, 0);
  rotBoneModel(bones, 'leg_f_r', fr.hipPitch - restF + digR + groomSwing, 0, 0);
  rotBoneModel(bones, 'leg_b_l', bl.hipPitch + restB, 0, 0);
  rotBoneModel(bones, 'leg_b_r', br.hipPitch + restB, 0, 0);
  rotBoneModel(bones, 'leg_b_paw_l', bl.kneePitch * 0.7 - restB * 0.5, 0, 0);
  rotBoneModel(bones, 'leg_b_paw_r', br.kneePitch * 0.7 - restB * 0.5, 0, 0);

  // --- Neck & Head in model space (+pitch = nose DOWN, -pitch = nose UP!) ---
  let headPitch = 0.22 * rest + breathe + (stroll ? Math.sin(step * 0.5) * 0.045 * pace : 0);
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
    headPitch = 0.24 + Math.sin(elapsed * 8.5) * 0.08;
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
    rotBoneModel(bones, bName, lift, wag + turnTrail * (0.35 + i * 0.2), 0);
  }
  if (isMuntjac && bones.has('tail')) {
    // Muntjac flashes its white-underside tail UP (+pitch lifts -Z tail toward +Y) when trotting or startled!
    const flash = behavior === 'trot' || behavior === 'flee' ? 0.95 : alert > 0.4 ? 0.55 * alert : 0;
    rotBoneModel(bones, 'tail', flash, Math.sin(elapsed * 3.8) * 0.12, 0);
  }
}
