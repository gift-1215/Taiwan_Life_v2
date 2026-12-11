/**
 * Blender GLB Wildlife Loader & Skeletal Animation Driver for Taiwan Life.
 * Preloads all 11 Blender-sculpted native Taiwanese wildlife `.glb` models,
 * preserves their baked Normal & Roughness maps (non-plastic organic finish),
 * and drives real Blender armature bones smoothly for every game behavior.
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
  bear: 0.18,
  hare: 0.12,
  leopardcat: 0.14,
  civet: 0.12,
  pangolin: 0.06,
  magpie: 0.06,
  frog: 0.04,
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
      // Preserve eye glossiness while keeping fur/skin/shell organically non-plastic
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
  // Blender exports +Y forward -> glTF -Z forward; rotate PI around Y so animal faces +Z in Three.js!
  cloned.rotation.y = Math.PI;
  if (Y_OFFSETS[id]) cloned.position.y = Y_OFFSETS[id];
  body.add(cloned);

  // Index all armature bones and record their exact rest quaternions
  const bones = new Map();
  cloned.traverse(obj => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false;
    }
    if (obj.isBone) {
      bones.set(obj.name.toLowerCase(), {
        bone: obj,
        restQ: obj.quaternion.clone(),
        restP: obj.position.clone(),
      });
    }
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
    restHeight: REST_HEIGHTS[id] ?? 0.09,
    rearAmount: 0,
  };

  attachBodyColliders(root);
  return root;
}

const _euler = new THREE.Euler(0, 0, 0, 'XYZ');
const _qDelta = new THREE.Quaternion();
const ramp = THREE.MathUtils.smoothstep;
const gesture = (time, begin, peak, decay, end) => ramp(time, begin, peak) * (1 - ramp(time, decay, end));

function rotBone(bones, name, rx = 0, ry = 0, rz = 0) {
  const entry = bones.get(name);
  if (!entry) return;
  _euler.set(rx, ry, rz);
  _qDelta.setFromEuler(_euler);
  entry.bone.quaternion.copy(entry.restQ).multiply(_qDelta);
}

function resetAllBones(bones) {
  for (const { bone, restQ } of bones.values()) {
    bone.quaternion.copy(restQ);
  }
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

  // Smooth heading turn rate for natural head-lead & tail-trail
  const heading = model.rotation.y;
  const rawTurn = snap ? 0 : Math.atan2(Math.sin(heading - (rig.prevHead ?? heading)), Math.cos(heading - (rig.prevHead ?? heading))) / dt;
  rig.prevHead = heading;
  rig.turnRate = snap ? 0 : THREE.MathUtils.lerp(rig.turnRate ?? 0, THREE.MathUtils.clamp(rawTurn, -3.5, 3.5), 1 - Math.exp(-6 * dt));

  const body = rig.body;
  body.position.set(0, 0, 0);
  body.rotation.set(0, 0, 0);
  body.scale.set(1, 1, 1);

  const resting = behavior === 'rest' ? 1 - alert : 0;
  rig.restBlend = snap ? resting : THREE.MathUtils.lerp(rig.restBlend ?? resting, resting, 1 - Math.exp(-5 * dt));
  const rest = rig.restBlend;

  const step = distance * (gait ? (2 * Math.PI) / gait.stride : 8.5);
  const stroll = Boolean(gait || behavior === 'walk' || behavior === 'trot' || behavior === 'stalk' || behavior === 'chase' || behavior === 'skitter' || behavior === 'hop' || behavior === 'burrow-walk');

  // Subtle idle breathing across all animals
  const breathe = Math.sin(elapsed * 2.4 + (rig.seedOffset ?? 0)) * 0.015;

  // ---------------------------------------------------------------------------
  // 1. SALMON (櫻花鉤吻鮭) — S-wave tail swimming + turn banking
  // ---------------------------------------------------------------------------
  if (id === 'salmon') {
    const bend = THREE.MathUtils.clamp((rig.turnRate ?? 0) * 0.42, -0.65, 0.65);
    const stroke = (actionTime >= 0 ? actionTime : elapsed) * 11.5 * (1 + Math.abs(bend) * 0.8);
    const power = (behavior === 'feed' ? 1.35 : behavior === 'station' ? 0.58 : 1.0) * pace;
    body.rotation.y = Math.sin(stroke) * 0.05 * power + bend * 0.14;
    rotBone(bones, 'tail_1', 0, 0, Math.sin(stroke - 0.5) * 0.24 * power - bend * 0.35);
    rotBone(bones, 'tail_2', 0, 0, Math.sin(stroke - 1.2) * 0.36 * power - bend * 0.45);
    return;
  }

  // ---------------------------------------------------------------------------
  // 2. SPERM WHALE (抹香鯨) — Majestic vertical fluke undulation & dive pitch
  // ---------------------------------------------------------------------------
  if (id === 'whale') {
    const wave = elapsed * 1.75;
    const dive = behavior === 'dive' ? 0.14 : 0;
    body.rotation.x = Math.sin(wave) * 0.04 + dive;
    body.position.y = Math.sin(wave - 0.6) * 0.04;
    rotBone(bones, 'tail_1', Math.sin(wave - 0.55) * 0.16 + dive * 0.5, 0, 0);
    rotBone(bones, 'tail_2', Math.sin(wave - 1.15) * 0.24 + dive * 0.6, 0, 0);
    return;
  }

  // ---------------------------------------------------------------------------
  // 3. GREEN SEA TURTLE (綠蠵龜) — Graceful wing-like flipper strokes
  // ---------------------------------------------------------------------------
  if (id === 'turtle') {
    const swimming = behavior === 'swim';
    const phase = swimming ? elapsed * 3.1 : distance * 9.5;
    const amp = swimming ? 0.42 : 0.16;
    const sF = Math.sin(phase) * amp;
    const cF = Math.cos(phase) * amp * 0.55;
    body.position.y = swimming ? Math.sin(phase - 0.4) * 0.04 : 0;
    body.rotation.x = swimming ? -0.06 + Math.sin(phase) * 0.04 : 0;
    rotBone(bones, 'flipper_fl', sF, cF * 0.6, -sF * 0.35);
    rotBone(bones, 'flipper_fr', sF, -cF * 0.6, sF * 0.35);
    rotBone(bones, 'flipper_bl', -sF * 0.35, 0, 0);
    rotBone(bones, 'flipper_br', -sF * 0.35, 0, 0);
    rotBone(bones, 'head', (swimming ? -0.12 : 0.04) + breathe, Math.sin(elapsed * 0.9) * 0.12, 0);
    return;
  }

  // ---------------------------------------------------------------------------
  // 4. TAIWAN BLUE MAGPIE (臺灣藍鵲) — Hopping, perching, wing flaps & long tail
  // ---------------------------------------------------------------------------
  if (id === 'magpie') {
    const flying = behavior === 'fly';
    const fw = flying ? flightWeight : 0;
    const flap = Math.sin(elapsed * (flying ? 18 : 11));
    const open = flying ? fw : behavior === 'squabble' ? 0.35 + Math.max(0, flap) * 0.25
      : behavior === 'flick' ? 0.5 * gesture(actionTime, 0.03, 0.18, 0.32, 0.65) : 0;

    body.position.y = -rig.restHeight * rest + (flying ? Math.sin(elapsed * 18 - 0.5) * 0.04 * fw : 0);
    body.rotation.x = flying ? 0.18 * fw : behavior === 'squabble' ? -0.14 * Math.max(0, flap) : 0;

    // Wing spread & flapping
    rotBone(bones, 'wing_l', 0.25 * open, 0.45 * open, -(0.45 + flap * 0.72 * pace) * open);
    rotBone(bones, 'wing_r', 0.25 * open, -0.45 * open, (0.45 + flap * 0.72 * pace) * open);

    // Legs tuck in flight
    rotBone(bones, 'leg_l', 0.85 * fw + (stroll ? Math.sin(step) * 0.35 : 0), 0, 0);
    rotBone(bones, 'leg_r', 0.85 * fw + (stroll ? -Math.sin(step) * 0.35 : 0), 0, 0);

    // Head curiosity, pecking, and alert tilt
    let headPitch = breathe + 0.18 * rest;
    let headYaw = Math.sin(elapsed * 1.9) * 0.22 * (1 - fw);
    if (behavior === 'peck') headPitch = Math.max(0, Math.sin(elapsed * 5.2)) ** 3 * 0.55;
    if (behavior === 'flick') headPitch = -0.22 * alert;
    rotBone(bones, 'neck', headPitch * 0.45, 0, headYaw * 0.45);
    rotBone(bones, 'head', headPitch * 0.55, 0, headYaw * 0.55);

    // Flowing cobalt tail wave
    const tWag = Math.sin(elapsed * (flying ? 10 : 2.6)) * (flying ? 0.10 : 0.05);
    rotBone(bones, 'tail_1', tWag + 0.12 * rest, 0, -rig.turnRate * 0.12);
    rotBone(bones, 'tail_2', tWag * 1.4, 0, -rig.turnRate * 0.16);
    return;
  }

  // ---------------------------------------------------------------------------
  // 5. TAIPEI TREE FROG (臺北樹蛙) — Hop kick, swim kick & vocal calling
  // ---------------------------------------------------------------------------
  if (id === 'frog') {
    const swimming = behavior === 'frog-swim';
    const kick = swimming
      ? gesture(actionTime % 1, 0.02, 0.25, 0.42, 0.88)
      : behavior === 'jump'
        ? gesture(actionTime, 0.02, 0.20, 0.55, 0.92)
        : stroll ? Math.max(0, Math.sin(step)) * 0.55 : 0;

    body.position.y = -rig.restHeight * rest + (stroll ? Math.max(0, Math.sin(step)) * 0.08 : 0);
    body.rotation.x = -0.22 * kick;

    // Hind legs kick back smoothly, front arms brace
    rotBone(bones, 'leg_bl', -0.75 * kick, 0, -0.35 * kick);
    rotBone(bones, 'leg_br', -0.75 * kick, 0, 0.35 * kick);
    rotBone(bones, 'leg_fl', 0.35 * kick, 0, 0.15 * kick);
    rotBone(bones, 'leg_fr', 0.35 * kick, 0, -0.15 * kick);

    const callPulse = behavior === 'call' ? Math.sin(elapsed * 9.5) * 0.08 : 0;
    rotBone(bones, 'head', -0.10 * kick + callPulse + breathe, 0, Math.sin(elapsed * 1.1) * 0.12);
    return;
  }

  // ---------------------------------------------------------------------------
  // 6. QUADRUPED MAMMALS (muntjac, bear, leopardcat, civet, pangolin, hare)
  // ---------------------------------------------------------------------------
  const isHare = id === 'hare';
  const isBear = id === 'bear';
  const isMuntjac = id === 'muntjac';
  const isPangolin = id === 'pangolin';

  // Body vertical bob, gait sway & resting crouch
  const bob = stroll ? Math.abs(Math.sin(step)) * (isHare ? 0.055 : 0.032) * pace : 0;
  body.position.y = -rig.restHeight * rest + bob;
  if (stroll) {
    body.rotation.z = Math.sin(step) * (isBear ? 0.045 : 0.024) * pace;
    body.rotation.x = Math.sin(step * 2) * (isHare ? 0.08 : 0.025) * pace;
  }

  // Bear rearing (stand / grab)
  if (isBear && (behavior === 'stand' || behavior === 'grab')) {
    const reach = behavior === 'grab';
    const amt = gesture(actionTime, 0.05, 0.76, reach ? 2.35 : 3.42, reach ? 3.25 : 4.75);
    rig.rearAmount = amt;
    body.rotation.x = -1.18 * amt;
    body.position.y += 0.34 * amt;
    rotBone(bones, 'neck', 0.52 * amt, 0, 0);
    rotBone(bones, 'head', 0.48 * amt, 0, Math.sin(elapsed * 2.5) * 0.14 * amt);
    rotBone(bones, 'leg_f_upper_l', 0.85 * amt + (reach ? Math.sin(elapsed * 4) * 0.18 * amt : 0), 0, 0);
    rotBone(bones, 'leg_f_upper_r', 0.85 * amt - (reach ? Math.sin(elapsed * 4) * 0.18 * amt : 0), 0, 0);
    rotBone(bones, 'leg_b_upper_l', 1.12 * amt, 0, 0);
    rotBone(bones, 'leg_b_upper_r', 1.12 * amt, 0, 0);
    return;
  }

  // Pangolin defensive curl
  if (isPangolin && behavior === 'curl') {
    const arch = gesture(actionTime, 0.15, 0.95, 3.45, 4.30);
    body.position.y += 0.06 * arch;
    rotBone(bones, 'chest', 0.85 * arch, 0, 0);
    rotBone(bones, 'head', 0.95 * arch, 0, 0);
    rotBone(bones, 'tail_1', -0.75 * arch, 0, 0);
    rotBone(bones, 'tail_2', -0.85 * arch, 0, 0);
    rotBone(bones, 'tail_3', -0.75 * arch, 0, 0);
    rotBone(bones, 'leg_f_l', 0.85 * arch, 0, 0);
    rotBone(bones, 'leg_f_r', 0.85 * arch, 0, 0);
    rotBone(bones, 'leg_b_l', -0.85 * arch, 0, 0);
    rotBone(bones, 'leg_b_r', -0.85 * arch, 0, 0);
    return;
  }

  // Stalk crouch
  if (behavior === 'stalk') {
    body.position.y -= 0.06;
    body.scale.y = 0.88;
  }

  // Leg swing cycle (bounding for hare, diagonal walk/trot for others)
  const swingAmp = (isPangolin ? 0.24 : isHare ? 0.52 : behavior === 'trot' ? 0.56 : 0.40) * pace;
  const phaseFL = step;
  const phaseFR = isHare ? step + 0.15 : step + Math.PI;
  const phaseBL = isHare ? step + Math.PI : step + Math.PI;
  const phaseBR = isHare ? step + Math.PI + 0.15 : step;

  const legL = stroll ? Math.sin(phaseFL) * swingAmp : 0;
  const legR = stroll ? Math.sin(phaseFR) * swingAmp : 0;
  const bLegL = stroll ? Math.sin(phaseBL) * swingAmp : 0;
  const bLegR = stroll ? Math.sin(phaseBR) * swingAmp : 0;

  // Digging / foraging paw animation
  const digging = ['dig', 'den', 'scratch'].includes(behavior);
  const digSwing = digging ? Math.sin(elapsed * 8.5) * 0.48 * pace : 0;

  // Apply to 2-segment or 1-segment legs cleanly
  const restFoldF = 0.72 * rest;
  const restFoldB = -0.68 * rest;
  rotBone(bones, 'leg_f_upper_l', legL + restFoldF + digSwing, 0, 0);
  rotBone(bones, 'leg_f_upper_r', legR + restFoldF - digSwing, 0, 0);
  rotBone(bones, 'leg_f_lower_l', Math.max(0, -legL) * 0.65 - restFoldF * 1.1, 0, 0);
  rotBone(bones, 'leg_f_lower_r', Math.max(0, -legR) * 0.65 - restFoldF * 1.1, 0, 0);
  rotBone(bones, 'leg_b_upper_l', bLegL + restFoldB, 0, 0);
  rotBone(bones, 'leg_b_upper_r', bLegR + restFoldB, 0, 0);
  rotBone(bones, 'leg_b_lower_l', Math.max(0, bLegL) * 0.55 - restFoldB * 1.0, 0, 0);
  rotBone(bones, 'leg_b_lower_r', Math.max(0, bLegR) * 0.55 - restFoldB * 1.0, 0, 0);

  // Single-segment legs (pangolin, hare forelegs)
  rotBone(bones, 'leg_f_l', legL + restFoldF + digSwing, 0, 0);
  rotBone(bones, 'leg_f_r', legR + restFoldF - digSwing, 0, 0);
  rotBone(bones, 'leg_b_l', bLegL + restFoldB, 0, 0);
  rotBone(bones, 'leg_b_r', bLegR + restFoldB, 0, 0);

  // Spine, Neck & Head (note: antlers are fused into Muntjac skull & weighted 100% to `head`!)
  let headPitch = 0.20 * rest + breathe + (stroll ? Math.sin(step * 0.5 - 0.5) * 0.05 * pace : 0);
  let headYaw = Math.sin(elapsed * 1.35) * 0.18 * (1 - alert) + THREE.MathUtils.clamp(rig.turnRate * 0.14, -0.25, 0.25);

  if (behavior === 'graze' || behavior === 'nibble' || behavior === 'fruit' || behavior === 'honey' || behavior === 'hunt') {
    headPitch = 0.52 + Math.sin(elapsed * 3.1) * 0.10 * pace;
  } else if (behavior === 'drink') {
    headPitch = 0.85 + Math.sin(elapsed * 5.0) * 0.05;
    body.rotation.x = 0.12;
  } else if (behavior === 'muntjac-alert' || behavior === 'sniff-up') {
    headPitch = -0.34 * alert;
    headYaw = look * alert * 0.45;
  } else if (behavior === 'sniff') {
    headPitch = -0.24 + Math.sin(elapsed * 6.0) * 0.08 * pace;
  } else if (behavior === 'hiss') {
    body.position.y -= 0.05 * alert;
    headPitch = -0.15 * alert;
  } else if (digging) {
    headPitch = 0.34;
  }

  // Distribute pitch/yaw naturally across neck + head so neck never kinks
  if (bones.has('neck')) {
    rotBone(bones, 'neck', headPitch * 0.48, 0, headYaw * 0.42);
    rotBone(bones, 'head', headPitch * 0.52, 0, headYaw * 0.58);
  } else {
    rotBone(bones, 'head', headPitch, 0, headYaw);
  }

  // Hare ears twitch / flatten during burrow-walk
  if (isHare) {
    const earFlat = behavior === 'burrow-walk' ? -0.75 : 0;
    const earTwitch = Math.sin(elapsed * 2.2) * 0.06;
    rotBone(bones, 'ear_l', earFlat + earTwitch, 0, 0);
    rotBone(bones, 'ear_r', earFlat - earTwitch, 0, 0);
  }

  // Tail motion (multi-segment wag for leopardcat/civet/pangolin; white flash for muntjac!)
  const tFreq = isPangolin ? 1.4 : 2.0;
  const tAmp = isPangolin ? 0.05 : 0.12;
  const turnTrail = THREE.MathUtils.clamp(-rig.turnRate * 0.14, -0.28, 0.28);
  for (let i = 1; i <= 4; i++) {
    const bName = `tail_${i}`;
    if (!bones.has(bName)) continue;
    const wag = Math.sin(elapsed * tFreq - i * 0.65) * tAmp * (stroll ? 1.15 : 0.65);
    rotBone(bones, bName, Math.sin(elapsed * tFreq * 0.7 - i) * 0.04, 0, wag + turnTrail * (0.4 + i * 0.2));
  }
  if (isMuntjac && bones.has('tail')) {
    // Muntjac flashes its white underside tail when trotting or startled!
    const flash = behavior === 'trot' || behavior === 'flee' ? 0.95 : alert > 0.5 ? 0.45 : 0;
    rotBone(bones, 'tail', -flash, 0, Math.sin(elapsed * 3.5) * 0.10);
  }
}
