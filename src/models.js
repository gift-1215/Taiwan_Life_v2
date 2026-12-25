import * as THREE from 'three';
import { attachSkin } from './animal-skin.js';
import { attachBodyColliders } from './collision.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createGlbAnimal, poseGlbAnimal } from './glb-animals.js';

const smooth = new THREE.SphereGeometry(1, 16, 12);
const smallPetal = new THREE.SphereGeometry(1, 7, 5);
const pebble = new THREE.IcosahedronGeometry(1, 1);
const cylinder = new THREE.CylinderGeometry(.66, 1, 1, 9);
const fineBranch = new THREE.CylinderGeometry(.46, 1, 1, 7);
const up = new THREE.Vector3(0, 1, 0);
const materials = new Map();

// One lighting rule for every animal, plant and rock built here: a few soft tone steps (cel shading)
// instead of glossy plastic highlights, so the cast reads as one illustrated world.
const toneSteps = (() => {
  // A soft ramp: shadows stay light and colourful, and there is no glossy highlight.
  const steps = new THREE.DataTexture(new Uint8Array([104, 122, 160, 206, 236, 252, 255]), 7, 1, THREE.RedFormat);
  steps.minFilter = steps.magFilter = THREE.LinearFilter;
  steps.needsUpdate = true;
  return steps;
})();
const toonLook = { enabled: true };
function surfaceMaterial(options) {
  const { roughness = .87, metalness, flatShading, ...rest } = options;
  return toonLook.enabled ? new THREE.MeshToonMaterial({ gradientMap: toneSteps, ...rest })
    : new THREE.MeshStandardMaterial({ roughness, flatShading, ...rest });
}
// Land uses a slightly stronger ramp, so cliff faces turned from the sun read as shaded planes.
const landSteps = (() => {
  const steps = new THREE.DataTexture(new Uint8Array([74, 98, 140, 192, 232, 250, 255]), 7, 1, THREE.RedFormat);
  steps.minFilter = steps.magFilter = THREE.LinearFilter;
  steps.needsUpdate = true;
  return steps;
})();
export function illustratedMaterial(options = {}, kind = 'surface') {
  return kind === 'terrain' ? new THREE.MeshToonMaterial({ gradientMap: landSteps, ...options }) : surfaceMaterial(options);
}
export function finish(color, options = {}) {
  const key = JSON.stringify([color, options, toonLook.enabled]);
  if (!materials.has(key)) materials.set(key, surfaceMaterial({ color, ...options }));
  return materials.get(key);
}

export function sculpt(group, geometry, color, point, scale, options = {}) {
  const mesh = new THREE.Mesh(geometry, typeof color === 'string' ? finish(color, options) : color);
  mesh.position.set(...point);
  mesh.scale.set(...scale);
  group.add(mesh);
  return mesh;
}

export const oval = (group, color, point, scale, options) => sculpt(group, smooth, color, point, scale, options);
export const stone = (group, color, point, scale) => sculpt(group, pebble, color, point, scale, { flatShading: true });

export function twig(group, color, start, end, radius, slim = false) {
  const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end);
  const delta = b.clone().sub(a);
  const mesh = sculpt(group, slim ? fineBranch : cylinder, color, a.lerp(b, .5).toArray(), [radius, delta.length(), radius]);
  mesh.quaternion.setFromUnitVectors(up, delta.normalize());
  return mesh;
}

export function randomFrom(seed) {
  let next = seed >>> 0;
  return () => {
    next = (Math.imul(1664525, next) + 1013904223) >>> 0;
    return next / 4294967296;
  };
}

function pivot(parent, x, y, z) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

function bodyRig() {
  const root = new THREE.Group();
  const body = pivot(root, 0, 0, 0);
  root.userData.rig = { body, legs: [], ears: [], limbRest: .64, volumes: [] };
  return root;
}

function shape(rig, joint, center, radii, tilt = 0, blend = .083) {
  rig.volumes.push({ joint, center, radii, tilt, blend });
}

// Eyes sit in the head instead of on it: a dark rim, the iris, a species pupil, one small catch light,
// and an upper lid in the coat colour that covers the top of the iris.
// Overlapping plates laid over one body volume (pangolin scales, turtle scutes). Each plate is a
// faceted mesh oriented to the ellipsoid's surface, so the silhouette gets real edges.
// A low kite-shaped plate: rounded front edge under the plate ahead, pointed free edge toward the tail (+z).
const plateGeometry = (() => {
  const p = [[0,0,-.55],[-.52,0,-.05],[-.30,0,.42],[0,0,.70],[.30,0,.42],[.52,0,-.05],[0,1,.12]];
  const faces = [[0,1,6],[1,2,6],[2,3,6],[3,4,6],[4,5,6],[5,0,6]];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(faces.flatMap(face => face.flatMap(i => p[i])), 3));
  geometry.computeVertexNormals();
  return geometry;
})();
function surfacePlate(joint, center, radii, tilt, u, v, size, color, geometry = plateGeometry, lift = .22, outward = 1.03) {
  const [a, b, c] = radii;
  // u: around the body from the spine (0) to the side (+-1); v: front (+1) to back (-1)
  const ring = Math.sqrt(Math.max(0, 1 - v * v));
  const angle = u * Math.PI / 2;
  const local = new THREE.Vector3(a * ring * Math.sin(angle), b * ring * Math.cos(angle), c * v).multiplyScalar(outward);
  const normal = new THREE.Vector3(local.x / (a * a), local.y / (b * b), local.z / (c * c)).normalize();
  const rotation = new THREE.Matrix4().makeRotationX(tilt);
  local.applyMatrix4(rotation).add(new THREE.Vector3(...center));
  normal.applyMatrix4(rotation);
  const mesh = sculpt(joint, geometry, finish(color, { flatShading: true, roughness: .8 }), local.toArray(), size);
  const back = new THREE.Vector3(0, 0, -1).applyMatrix4(rotation);
  const side = new THREE.Vector3().crossVectors(normal, back).normalize();
  const along = new THREE.Vector3().crossVectors(side, normal).normalize();
  mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, normal, along));
  mesh.rotateX(-lift);
  return mesh;
}
function shingles(rig, joint, center, radii, tilt, { rows, perRow, arc = .78, size, colors, from = .86, to = -.86, scale = 1, lift = .30, outward = 1.0 }) {
  for (let row = 0; row < rows; row++) {
    const v = from + (to - from) * (row / Math.max(1, rows - 1));
    const count = perRow - (row % 2);
    for (let i = 0; i < count; i++) {
      const u = count === 1 ? 0 : (i / (count - 1) * 2 - 1) * arc + (row % 2 ? 0 : 0);
      const shrink = (1 - Math.abs(v) * .35) * scale;
      surfacePlate(joint, center, radii, tilt, u, v, [size[0] * shrink, size[1], size[2] * shrink], colors[(row + i) % colors.length], plateGeometry, lift, outward);
    }
  }
}

// Eyes sit in the head (nothing bulges out of the profile) but always read as living eyes.
// The layers are thin lenses stacked front-to-back, so each one is guaranteed to show inside the
// one behind it: dark rim → species-coloured iris → large pupil → two catch lights. On dark fur an
// optional ring of lighter eyelid skin separates the eye from the coat.
function eyes(head, x, y, z, iris, size, angle = .86, lid = null, pupil = 'round', inset = .2, rim = '#1a1210', pitch = 0) {
  const s = size;
  const hole = pupil === 'slit' ? [.24,.68] : pupil === 'wide' ? [.66,.36] : [.52,.52];
  for (const side of [-1, 1]) {
    const eye = pivot(head, x * side, y, z);
    eye.rotation.set(pitch, side * angle, 0, 'YXZ');
    eye.userData.eye = s;
    const cap = pivot(eye, 0, 0, -s * inset);
    cap.scale.set(1, .9, .72);
    if (lid) oval(cap, lid, [0,0,-s * .10], [s * 1.34,s * 1.26,s * .44]);
    oval(cap, rim, [0,0,0], [s * 1.04,s * .98,s * .50]);
    oval(cap, iris, [0,0,s * .30], [s * .86,s * .84,s * .24]);
    oval(cap, '#070505', [0,0,s * .44], [s * hole[0],s * hole[1],s * .14]);
    oval(cap, '#ffffff', [-s * .30,s * .30,s * .55], [s * .20,s * .18,s * .06]);
    oval(cap, '#ffffff', [s * .30,-s * .27,s * .53], [s * .09,s * .08,s * .04]);
  }
}

function earFor(rig, head, side, origin, [width,length,depth], outer, inner, angle, tip) {
  const ear = pivot(head, ...origin);
  ear.rotation.z = side * angle;
  oval(ear, outer, [0,length * .37,0], [width,length,depth]);
  oval(ear, inner, [0,length * .40,depth * .69], [width * .62,length * .73,depth * .42]);
  if (tip) oval(ear, tip, [0,length * 1.05,-.005], [width * .64,length * .30,depth * .86]);
  rig.ears.push({ ear, angle: ear.rotation.z });
  return ear;
}

function articulatedLeg(rig, side, [x,height,z], width, forward, hind = false, parent = rig.body) {
  const lateral=side*x;
  const leg = pivot(parent, lateral-parent.position.x, height-parent.position.y, z-parent.position.z);
  const upper = pivot(leg,0,0,0), lower = pivot(leg,0,0,0), paw = pivot(leg,0,0,0);
  const lengths=[height*(hind?.62:.55),height*(hind?.64:.57)];
  const flat = Math.min(.037,height*.16);
  leg.userData.foot = { upper,lower,paw,lateral,forward:z+forward,front:!hind,side,lengths,bend:hind?-1:1,
    neutral:new THREE.Vector3(0,flat-height,forward) };
  rig.legs.push(leg);
  adjustFoot(leg,leg.userData.foot.neutral);
  shape(rig,upper,[0,.052,0],[width,.246,width*(hind?1.30:1.05)],0,width*.70);
  shape(rig,lower,[0,0,0],[width*.62,.21,width*.80],0,width*.62);
  shape(rig,paw,[0,.009,.025],[width*.72,Math.min(.061,height*.32),width*(hind?1.32:1.04)],0,width*.64);
  return leg;
}

function orientLeg(part, base, tip) {
  const direction = tip.clone().sub(base), length = direction.length();
  part.position.copy(base).lerp(tip, .5);
  part.quaternion.setFromUnitVectors(up, direction.normalize().negate());
  part.scale.y = length / .26;
}

function adjustFoot(leg, position) {
  const { upper, lower, paw, lengths:[a,b], bend } = leg.userData.foot;
  const distance = Math.max(a*.25, Math.min(a + b - .002, position.length()));
  const direction = position.lengthSq()>.0001 ? position.clone().normalize() : new THREE.Vector3(0,-1,0);
  const projection = (a ** 2 - b ** 2 + distance ** 2) / (2 * distance);
  const perpendicular = new THREE.Vector3(0,-direction.z,direction.y).normalize();
  const knee = direction.clone().multiplyScalar(projection).addScaledVector(perpendicular, bend * Math.sqrt(Math.max(0,a ** 2 - projection ** 2)));
  const tip = direction.multiplyScalar(distance);
  orientLeg(upper, new THREE.Vector3(), knee);
  orientLeg(lower, knee, tip);
  paw.position.copy(tip);
}

export function groundFeet(model, positionForLeg, include = () => true) {
  model.updateMatrixWorld(true);
  for (const leg of model.userData.rig.legs) {
    const foot=leg.userData.foot;
    if(!foot || !include(foot)) continue;
    leg.rotation.set(0,0,0); leg.updateMatrixWorld(true);
    adjustFoot(leg, leg.worldToLocal(positionForLeg(foot)));
    const rotation=leg.getWorldQuaternion(new THREE.Quaternion());
    const yaw = new THREE.Quaternion().setFromAxisAngle(up,model.rotation.y);
    foot.paw.quaternion.copy(rotation.invert().multiply(yaw));
  }
}

function muntjac(index) {
  const root = bodyRig(), rig = root.userData.rig, body = rig.body;
  shape(rig, body, [0,.645,-.13], [.262,.246,.60]);
  shape(rig, body, [0,.74,.25], [.220,.285,.29], .42);
  shape(rig, body, [0,.904,.420], [.174,.267,.211], .39);
  for (const side of [-1,1]) for (const front of [true,false]) {
    const z = front ? .319 : -.385, lateral = side * .181;
    const leg = pivot(body,lateral,.528,z);
    const upper = pivot(leg,0,0,0), ankle = pivot(leg,0,0,0), hoof = pivot(leg,0,0,0);
    leg.userData.foot = { upper, lower:ankle, paw:hoof, lateral, forward:z+.03, front, side,
      lengths:[.285,.288], bend:front?-.80:.73, neutral:new THREE.Vector3(0,-.503,.023) };
    adjustFoot(leg, leg.userData.foot.neutral);
    shape(rig, upper, [0,.058,0], [front ? .074 : .104,.215,front ? .082 : .118]);
    shape(rig, ankle, [0,0,0], [.033,.172,.037], 0, .040);
    shape(rig, hoof, [0,.014,.024], [.036,.040,.052], 0, .030);
    rig.legs.push(leg);
  }
  const head = pivot(body,0,.962,.485); rig.head = head;
  shape(rig, head, [0,.113,.100], [.206,.206,.233]);
  shape(rig, head, [0,.029,.282], [.137,.122,.197], .29);
  shape(rig, head, [0,-.003,.406], [.085,.069,.082]);
  oval(head,'#45322b',[0,.009,.469],[.070,.044,.037],{ roughness:.46 });
  eyes(head,.165,.128,.239,'#4a2c1c',.054,.88,null,'wide',.10);
  for (const side of [-1,1]) {
    earFor(rig,head,side,[side*.166,.204,.017],[.091,.166,.039],'#b2774d','#c7a48f',-.98);
    if (index % 2 === 0) {
      twig(head,'#745234',[side*.080,.226,.123],[side*.105,.327,.036],.034);
      twig(head,'#b08c64',[side*.105,.323,.037],[side*.126,.414,-.005],.022,true);
      twig(head,'#b08c64',[side*.110,.349,.026],[side*.128,.373,.082],.012,true);
    }
  }
  rig.tail = pivot(body,0,.656,-.649);
  shape(rig,rig.tail,[0,-.052,-.050],[.078,.072,.150],-.30);
  rig.limbRest = .89;
  return root;
}

const featherCoats = new Map();
function featherSurface(hue, underside) {
  const key = hue + underside;
  if (featherCoats.has(key)) return featherCoats.get(key);
  const geometry = smooth.clone(), positions = geometry.getAttribute('position'), colors = [];
  const top = new THREE.Color(hue), lower = new THREE.Color(underside);
  for (let i = 0; i < positions.count; i++) {
    const color = lower.clone().lerp(top, THREE.MathUtils.smoothstep(positions.getY(i),-.19,.13));
    colors.push(color.r,color.g,color.b);
  }
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  featherCoats.set(key,geometry);
  return geometry;
}

function plume(anchor, hue, tip, origin, length, width, angle = 0, underside = null) {
  const shaft = pivot(anchor, ...origin);
  shaft.rotation.y = angle;
  const position = [0,0,-length*.44], scale = [width,.018,length*.50];
  if (underside) sculpt(shaft,featherSurface(hue,underside),finish('#ffffff',{ vertexColors:true }),position,scale);
  else oval(shaft,hue,position,scale);
  if (tip) oval(shaft,tip,[0,.003,-length*.90],[width*.78,.017,length*.106]);
}

function flightWing(wing, side) {
  const spread = pivot(wing,0,0,0), folded = pivot(wing,0,0,0);
  oval(folded,'#45699c',[side*.051,.014,-.166],[.085,.090,.29]);
  for (let i=0;i<4;i++) plume(folded,['#304978','#3d6096','#496798'][i%3],i<2 ? '#c6d3d8' : null,[side*(.076+i*.012),-.037,-.085],.435-i*.034,.036,-side*(.06+i*.068));
  const panels = [[0,.044,-.24],[.23,.087,-.33],[.47,.076,-.325],[.67,-.007,-.28],[.83,-.114,-.23],[.92,-.17,-.195]];
  const vertices = [], colors = [], faces = [];
  for (const [i,[x,leading,trailing]] of panels.entries()) {
    vertices.push(x*side,.057*Math.sin(i/5*Math.PI),leading,x*side,-.037,trailing);
    for (const pigment of [i<3 ? '#4e76ab' : '#344e7f','#416198']) {
      const {r,g,b} = new THREE.Color(pigment);
      colors.push(r,g,b);
    }
    if (i) faces.push((i-1)*2,(i-1)*2+1,i*2,(i-1)*2+1,i*2+1,i*2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(faces); geometry.computeVertexNormals();
  sculpt(spread,geometry,finish('#ffffff',{ vertexColors:true,side:THREE.DoubleSide }),[0,0,0],[1,1,1]);
  for (let i=0;i<10;i++) {
    const t = i/9;
    plume(spread,i<4?'#486d9f':'#304979',i>5?'#e1e4d8':i>2?'#9cb1ca':null,
      [side*(.14+t*.61),-.016,-.09-t**2*.06],.37+Math.sin(t*2.52)*.17,.048-t*.009,-side*(.02+t*.88),i<4?'#bdbba9':'#d8d6c5');
  }
  return { wing, side, folded, spread };
}

function magpie() {
  const root = bodyRig(), rig = root.userData.rig, body = rig.body;
  shape(rig,body,[0,.409,-.105],[.212,.215,.395]);
  shape(rig,body,[0,.465,.139],[.178,.201,.221],.27);
  const head = pivot(body,0,.524,.186); rig.head = head;
  shape(rig,head,[0,.104,.072],[.175,.169,.187]);
  const bill = sculpt(head,new THREE.ConeGeometry(1,1,12),'#bc4539',[0,.066,.283],[.070,.262,.056]);
  bill.rotation.x = Math.PI/2+.12;
  oval(head,'#c74d3e',[0,.071,.199],[.072,.054,.104]);
  eyes(head,.133,.131,.171,'#efe09a',.042,.89,null,'round',-.12);
  rig.tail = pivot(body,0,.330,-.341);
  rig.tail.rotation.x = -.13;
  for (let i=-4;i<=4;i++) {
    const offset = Math.abs(i);
    plume(rig.tail,offset>2?'#293b62':'#3d61a1','#eeeade',[i*.025,-.004*offset,0],1.16-offset*.149,.038,-i*.074,'#4b4950');
  }
  rig.wings = [];
  for (const side of [-1,1]) {
    const wing = pivot(body,side*.155,.470,.108);
    rig.wings.push(flightWing(wing,side));
    const leg = pivot(body,side*.092,.277,.069);
    twig(leg,'#b84a3a',[0,.032,0],[0,-.242,.014],.018);
    for (let i=-1;i<=1;i++) twig(leg,'#af4636',[0,-.242,.014],[.048*i,-.256,.107],.013,true);
    twig(leg,'#a84434',[0,-.242,.013],[side*.035,-.259,-.06],.013,true);
    rig.legs.push(leg);
  }
  rig.limbRest = .23;
  return root;
}

function formosanHare() {
  const root = bodyRig(), rig = root.userData.rig, body = rig.body;
  shape(rig,body,[0,.352,-.225],[.172,.205,.385],-.06);
  shape(rig,body,[0,.385,.130],[.132,.178,.290],.24);
  shape(rig,body,[0,.300,-.560],[.072,.070,.090]);
  const head = pivot(body,0,.485,.255); rig.head = head;
  shape(rig,head,[0,.075,.068],[.138,.140,.188]);
  shape(rig,head,[0,-.010,.215],[.088,.084,.132],.31);
  oval(head,'#564139',[0,-.004,.336],[.040,.028,.025]);
  eyes(head,.118,.083,.170,'#7a4a26',.044,1.08,null,'round',.15);
  for (const side of [-1,1]) {
    earFor(rig,head,side,[side*.078,.150,.016],[.052,.250,.028],'#977d63','#c7a58e',-.16,'#3e3631');
    articulatedLeg(rig,side,[.104,.318,.205],.060,.058);
    const hind = articulatedLeg(rig,side,[.128,.305,-.265],.094,.070,true);
    shape(rig,hind.userData.foot.paw,[0,.006,.060],[.040,.030,.110],0,.030);
  }
  return root;
}

// A tube between two points made of overlapping ellipsoids (volumes stay axis-aligned, so a limb
// that runs diagonally is built as a short chain that the skin fuses into one smooth segment).
function limb(rig, joint, from, to, start, end, count = 4, blend = .026) {
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? .5 : i / (count - 1), r = start + (end - start) * t;
    shape(rig, joint, from.map((value, axis) => value + (to[axis] - value) * t), [r, r * .92, r], 0, blend);
  }
}

// Taipei tree frog (Zhangixalus taipeianus), 4-6 cm: green back, yellowish flanks, white-yellow belly,
// golden iris with a horizontal pupil, large toe pads and fully webbed hind feet. At rest it sits
// with the front raised, the hind legs folded in a tight Z along the flanks and the hands under the chin.
function treeFrog() {
  const root = bodyRig(), rig = root.userData.rig, body = rig.body;
  shape(rig,body,[0,.136,-.075],[.156,.098,.170],-.15,.050);
  shape(rig,body,[0,.128,-.200],[.082,.076,.085],-.25,.040);
  const head = pivot(body,0,.160,.070); rig.head = head;
  shape(rig,head,[0,.018,.068],[.166,.068,.135],.04,.050);
  shape(rig,head,[0,.004,.150],[.108,.050,.070],.10,.040);
  rig.throat = oval(head,new THREE.MeshLambertMaterial({color:'#efe7bd'}),[0,-.034,.118],[.098,.030,.084]);
  rig.frogHinds=[];
  for (const side of [-1,1]) {
    shape(rig,head,[side*.098,.050,.075],[.058,.055,.058],0,.030);
    const arm = pivot(body,side*.110,.100,.085), thigh = pivot(body,side*.080,.118,-.235);
    const shin = pivot(thigh,side*.165,-.045,.130), web = pivot(shin,side*-.130,-.022,-.185);
    rig.legs.push(arm,thigh);
    rig.frogHinds.push({thigh,shin,web,arm,side});
    // Fore limb: upper arm down and back, forearm forward to the hand under the chin.
    limb(rig,arm,[0,0,0],[side*.040,-.040,-.012],.030,.025,3);
    limb(rig,arm,[side*.040,-.040,-.012],[side*.054,-.058,.048],.024,.019,3);
    for (let i=-1;i<=2;i++) {
      const tip=[side*(.048+i*.024),-.064,.088+(1-Math.abs(i-.5))*.016];
      twig(arm,'#86b24a',[side*.054,-.058,.048],tip,.0085,true);
      oval(arm,'#b4c766',tip,[.014,.007,.014]);
    }
    // Hind limb: a heavy thigh forward along the flank, the shin folded back beside it, the
    // webbed foot pointing forward again under the knee.
    limb(rig,thigh,[side*.012,-.006,.004],[side*.165,-.045,.130],.050,.032,5,.026);
    limb(rig,shin,[0,0,0],[side*-.130,-.022,-.185],.032,.020,5,.022);
    limb(rig,web,[0,0,0],[side*.120,-.014,.110],.018,.013,4,.018);
    for (let i=-2;i<=2;i++) {
      const tip=[side*(.140+i*.026),-.020,.150+(2-Math.abs(i))*.016];
      twig(web,'#86b24a',[side*.120,-.014,.105],tip,.0075,true);
      oval(web,'#b4c766',tip,[.013,.006,.013]);
    }
    sculpt(web,webGeometry,'#a9c15c',[side*.130,-.018,.105],[side,1,1],{side:THREE.DoubleSide});
  }
  eyes(head,.100,.058,.090,'#d8ae3a',.048,1.05,null,'wide',-.82,'#5e4719',-.32);
  rig.limbRest = .10;
  rig.tongue = oval(head,new THREE.MeshLambertMaterial({color:'#d99692'}),[0,-.02,.33],[.030,.020,.18]);
  rig.tongue.visible = false;
  return root;
}
// Webbing between the toes of the hind foot: a thin fan from the foot to the toe tips.
const webGeometry = (() => {
  const geometry = new THREE.BufferGeometry(), points = [0,0,0];
  for (let i = -2; i <= 2; i++) points.push(.010 + i * .028, -.002, .040 + (2 - Math.abs(i)) * .016);
  const index = [];
  for (let i = 1; i < 5; i++) index.push(0, i, i + 1);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(index); geometry.computeVertexNormals();
  return geometry;
})();

function taperedTail(rig, origin, lengths, radii, drops, parent = rig.body) {
  let joint = pivot(parent, ...origin);
  rig.tail = joint;
  rig.tailBones = [];
  for (const [i, length] of lengths.entries()) {
    rig.tailBones.push(joint);
    const radius = radii[i];
    shape(rig, joint, [0, drops[i] * .46, -length * .51], [radius, radius * .83, length * .72 + radius * .39], Math.atan2(drops[i], length), .070);
    if (i < lengths.length - 1) joint = pivot(joint, 0, drops[i], -length);
  }
}

function pangolin() {
  const root = bodyRig(), rig = root.userData.rig, body = rig.body;
  const shoulders=pivot(body,0,.254,.10), rump=pivot(body,0,.245,-.16);
  rig.shoulders=shoulders; rig.rump=rump;
  shape(rig,body,[0,.261,-.022],[.253,.282,.34]);
  shape(rig,shoulders,[0,-.009,.158],[.199,.206,.272],-.16);
  shape(rig,rump,[0,.021,-.092],[.241,.243,.276],.19);
  const head = pivot(shoulders,0,-.003,.248); rig.head = head;
  shape(rig,head,[0,.010,.107],[.140,.130,.220],.29);
  shape(rig,head,[0,-.047,.256],[.071,.062,.107],.26);
  oval(head,'#534637',[0,-.051,.346],[.051,.037,.033]);
  eyes(head,.111,.036,.166,'#4a3626',.040,.93,'#b89a78','round',-.18);
  taperedTail(rig, [0,-.009,-.236], [.192,.174,.164,.147,.109], [.171,.139,.109,.073,.042], [-.035,-.027,-.014,0,.009],rump);
  // Grey-brown overlapping keratin scales over the head, back, flanks and tail (TaiEOL).
  const scales = ['#7b6853','#6f5e4b','#857159','#685847'];
  const armour = { arc:.98, colors:scales, lift:.16, outward:1.045 };
  shingles(rig,body,[0,.261,-.022],[.253,.282,.34],0,{ ...armour, rows:7, perRow:9, size:[.118,.010,.112], from:.62, to:-.62 });
  shingles(rig,shoulders,[0,-.009,.158],[.199,.206,.272],-.16,{ ...armour, rows:5, perRow:8, size:[.100,.009,.098], from:.70, to:-.10 });
  shingles(rig,rump,[0,.021,-.092],[.241,.243,.276],.19,{ ...armour, rows:6, perRow:9, size:[.112,.010,.106], from:.30, to:-.86 });
  shingles(rig,head,[0,.010,.107],[.140,.130,.220],.29,{ ...armour, arc:.62, rows:3, perRow:5, size:[.064,.007,.060], from:-.04, to:-.64 });
  const lengths=[.192,.174,.164,.147,.109], radii=[.171,.139,.109,.073,.042], drops=[-.035,-.027,-.014,0,.009];
  rig.tailBones.forEach((bone,i)=>{
    const radius=radii[i], length=lengths[i];
    shingles(rig,bone,[0,drops[i]*.46,-length*.51],[radius,radius*.83,length*.72+radius*.39],Math.atan2(drops[i],length),
      { ...armour, arc:1.0, rows:2, perRow:6, size:[radius*.78+.016,.008,length*.62], from:.40, to:-.50 });
  });
  for (const side of [-1,1]) for (const front of [true,false]) {
    const leg = articulatedLeg(rig,side,[.163,.168,front?.234:-.250],front?.077:.092,.068,!front,front?shoulders:rump);
    for (let i=-1;i<=1;i++) twig(leg.userData.foot.paw,'#c1b08b',[i*.031,.001,.043],[i*.031,-.004,.097],.013,true);
  }
  rig.limbRest = .52;
  return root;
}

function forestCat(civet) {
  const root = bodyRig(), rig = root.userData.rig, body = rig.body;
  const y = civet ? .355 : .432;
  shape(rig,body,[0,y,-.064],[civet?.199:.216,.213,.578]);
  shape(rig,body,[0,y+.053,.318],[.162,.192,.244],-.26);
  const head = pivot(body,0,y+.104,.384); rig.head = head;
  // Smaller heads than a plush toy: the civet's is narrow with a long, pointed muzzle (a viverrid),
  // the leopard cat's is round with a short muzzle.
  shape(rig,head,[0,.058,.080],civet?[.146,.138,.182]:[.158,.150,.178]);
  shape(rig,head,[0,civet?-.022:-.018,civet?.228:.190],[civet?.082:.094,civet?.072:.068,civet?.168:.102],.09);
  oval(head,civet?'#2b2220':'#7d4b42',[0,civet?-.004:-.002,civet?.385:.288],[civet?.042:.032,civet?.030:.024,.022],{roughness:.47});
  for (const side of [-1,1]) {
    const ear = earFor(rig,head,side,[side*.112,.150,.018],civet?[.058,.070,.034]:[.064,.080,.036],civet?'#2e2826':'#514337',civet?'#6b5a50':'#c2a08a',-.42);
    if (!civet) oval(ear,'#ebdec5',[0,.041,-.036],[.036,.044,.015]);
    articulatedLeg(rig,side,[.147,y-.051,.276],civet?.080:.064,.052);
    articulatedLeg(rig,side,[.153,y-.054,-.326],civet?.100:.082,.061,true);
  }
  eyes(head,civet?.112:.124,.074,civet?.205:.190,civet?'#7a5434':'#c99a3c',civet?.040:.046,.85,civet?'#77665a':null,civet?'round':'slit',civet?.31:.17);
  const lengths = civet ? [.220,.211,.195,.170,.130] : [.169,.155,.146,.127,.096];
  taperedTail(rig, [0,y+.028,-.501], lengths, [.088,.077,.068,.056,.040], [-.023,-.044,-.027,-.007,.016]);

  return root;
}

function blackBear() {
  const root = bodyRig(), rig = root.userData.rig, body = rig.body;
  shape(rig,body,[0,.632,-.187],[.338,.340,.655]);
  shape(rig,body,[0,.733,.320],[.315,.351,.350],.22);
  shape(rig,body,[0,.659,-.713],[.101,.091,.130]);
  const head = pivot(body,0,.837,.498); rig.head = head;
  shape(rig,head,[0,.120,.087],[.279,.273,.292]);
  shape(rig,head,[0,.018,.345],[.165,.124,.262],.20);
  oval(head,'#1f1c1c',[0,.040,.586],[.090,.054,.046],{roughness:.47});
  for (const side of [-1,1]) {
    earFor(rig,head,side,[side*.212,.292,.010],[.128,.128,.052],'#363337','#5d4d45',-.40);
    articulatedLeg(rig,side,[.237,.554,.397],.124,.074);
    articulatedLeg(rig,side,[.252,.465,-.405],.161,.073,true);
  }
  eyes(head,.205,.150,.300,'#6b4429',.042,.82,'#7a685c','round',.42);
  rig.limbRest = .76;
  return root;
}

// Green sea turtle (Chelonia mydas): a low, smooth, teardrop carapace whose rim overhangs the body,
// a proportionally small head that cannot be pulled in, long paddle fore-flippers and short rounded
// hind flippers. The carapace is its own rigid mesh: the scutes (5 vertebral, 4 costal pairs, a ring
// of marginals) and their radiating streaks are painted, not raised, because the real shell is smooth.
const hash = n => { const v = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return v - Math.floor(v); };
function carapaceGeometry() {
  const front = .49, rear = .57, width = .43, cz = -.07, rim = .17, dome = .19, lip = .026;
  const rings = 44, segments = 180;
  const ease = THREE.MathUtils.smoothstep;
  const outline = theta => {
    const c = Math.cos(theta), sn = Math.sin(theta);
    // Widest a little ahead of mid-length, then tapering to the tail: the green turtle's heart shape.
    const taper = c < 0 ? 1 - .30 * (-c) ** 1.25 : 1 + .05 * c * (1 - c);
    const notch = .035 * Math.exp(-((theta / .24) ** 2));
    return [width * sn * taper, (c >= 0 ? front : rear) * c - notch];
  };
  const rimHeight = theta => rim + .035 * Math.max(0, Math.cos(theta)) ** 2 - .012 * Math.max(0, -Math.cos(theta));
  const vertebral = [.40, .225, .055, -.115, -.29, -.53];
  const costalSeams = [.14, -.03, -.20];
  const base = new THREE.Color('#665630'), dark = new THREE.Color('#3f3320'), light = new THREE.Color('#9c834a');
  const seam = new THREE.Color('#b9a46c'), under = new THREE.Color('#d8c690');
  const tones = ['#6a5a32','#62542f','#715f35','#5f512e','#6c5b31'].map(hex => new THREE.Color(hex));
  const paint = (x, z, rho, theta, reach) => {
    const px = x, pz = z - cz, ax = Math.abs(px);
    let edge, id, fx, fz;
    if (rho > .865) {
      const t = Math.abs(theta), nuchal = .15, step = (Math.PI - nuchal) / 12;
      const k = t < nuchal ? -1 : Math.min(11, Math.floor((t - nuchal) / step));
      const lo = k < 0 ? -nuchal : nuchal + k * step, hi = k < 0 ? nuchal : lo + step;
      edge = Math.min((rho - .865) * reach, Math.min(t - Math.abs(lo), hi - t) * reach * .95, k === 11 ? (Math.PI - t) * reach : 9);
      id = 40 + k * Math.sign(theta || 1); fx = x * .97; fz = z * .97;
    } else {
      let k = 0; while (k < 4 && pz < vertebral[k + 1]) k++;
      const frac = (vertebral[k] - pz) / (vertebral[k] - vertebral[k + 1]);
      const wv = .10 + .05 * (1 - Math.abs(2 * Math.min(1, Math.max(0, frac)) - 1));
      const ring = (.865 - rho) * reach;
      if (ax < wv) {
        edge = Math.min(wv - ax, k > 0 ? pz - vertebral[k + 1] < 0 ? 9 : Math.abs(pz - vertebral[k]) : 9, k < 4 ? Math.abs(pz - vertebral[k + 1]) : 9, ring);
        if (k === 0) edge = Math.min(wv - ax, Math.abs(pz - vertebral[1]), ring);
        id = k; fx = 0; fz = vertebral[k + 1] + (vertebral[k] - vertebral[k + 1]) * .28;
      } else {
        const lines = costalSeams.map(c0 => c0 - .30 * (ax - .15));
        let c = 0; while (c < 3 && pz < lines[c]) c++;
        edge = Math.min(ax - wv, ring, ...lines.map(line => Math.abs(pz - line) * .958));
        id = 10 + c + (px < 0 ? 5 : 0);
        const upper = c === 0 ? .36 : lines[c - 1], lower = c === 3 ? -.50 : lines[c];
        fx = Math.sign(px) * .25; fz = lower + (upper - lower) * .35;
      }
    }
    const color = tones[Math.floor(hash(id) * tones.length)].clone();
    const angle = Math.atan2(px - fx, pz - (fz - cz)), far = Math.hypot(px - fx, pz - (fz - cz));
    const streak = Math.sin(angle * 6 + hash(id + 3) * 6.3 + 1.4 * Math.sin(angle * 2 + hash(id + 7) * 6));
    const fan = ease(far, .02, .10) * (rho > .865 ? .35 : 1);
    color.lerp(dark, ease(streak, .45, .9) * .34 * fan);
    color.lerp(light, ease(-streak, .62, .97) * .26 * fan);
    color.lerp(base, .15);
    color.lerp(seam, (1 - ease(edge, .003, .008)) * .75);
    return color;
  };
  const positions = [], colors = [], indices = [];
  const add = (p, c) => { positions.push(...p); colors.push(c.r, c.g, c.b); return positions.length / 3 - 1; };
  const grid = [];
  for (let i = 0; i <= rings; i++) {
    const rho = i / rings, row = [];
    for (let j = 0; j < segments; j++) {
      const theta = -Math.PI + j / segments * Math.PI * 2;
      const [ox, oz] = outline(theta), reach = Math.hypot(ox, oz);
      const lift = dome * Math.pow(Math.max(0, 1 - rho * rho), .62) * (1 + .05 * Math.cos(theta) * rho);
      // The rim's front-to-back tilt fades toward the crown, so the dome has a single smooth apex.
      const x = ox * rho, z = cz + oz * rho, y = rim + (rimHeight(theta) - rim) * rho * rho + lift;
      row.push(add([x, y, z], paint(x, z, rho, theta, reach)));
    }
    grid.push(row);
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segments; j++) {
    const a = grid[i][j], b = grid[i][(j + 1) % segments], c = grid[i + 1][j], d = grid[i + 1][(j + 1) % segments];
    indices.push(a, c, b, b, c, d);
  }
  // The rim: a thin vertical edge, then a pale underside running back in under the shell.
  const band = [[1, 0, 0], [1, -lip, .15], [.985, -lip * 1.05, .9], [.80, -lip * .35, 1]];
  const rows = band.map(([scale, drop, pale]) => Array.from({ length: segments }, (_, j) => {
    const theta = -Math.PI + j / segments * Math.PI * 2, [ox, oz] = outline(theta);
    const top = paint(ox, cz + oz, 1, theta, Math.hypot(ox, oz)).lerp(under, pale);
    return add([ox * scale, rimHeight(theta) + drop, cz + oz * scale], top);
  }));
  for (let r = 0; r < rows.length - 1; r++) for (let j = 0; j < segments; j++) {
    const a = rows[r][j], b = rows[r][(j + 1) % segments], c = rows[r + 1][j], d = rows[r + 1][(j + 1) % segments];
    indices.push(a, c, b, b, c, d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
let carapace = null;

function greenTurtle() {
  const root = bodyRig(), rig = root.userData.rig, body = rig.body;
  // Soft body under the shell: torso and flat plastron, the neck, and a short tail.
  shape(rig,body,[0,.140,-.07],[.335,.122,.495],0,.07);
  shape(rig,body,[0,.150,.380],[.095,.066,.100],-.10,.05);
  shape(rig,body,[0,.130,-.615],[.042,.032,.080],.10,.035);
  const shell = new THREE.Mesh(carapace ??= carapaceGeometry(), finish('#ffffff', { vertexColors: true }));
  body.add(shell);
  const head = pivot(body,0,.200,.440); rig.head = head;
  shape(rig,head,[0,.024,.066],[.084,.078,.104],-.06,.045);
  shape(rig,head,[0,.012,.140],[.066,.064,.060],.10,.040);
  shape(rig,head,[0,-.030,.092],[.072,.038,.088],0,.040);
  eyes(head,.062,.040,.106,'#3a2617',.033,1.05,null,'round',-.36);
  for (const side of [-1,1]) {
    const front = pivot(body,side*.255,.150,.245), back = pivot(body,side*.190,.135,-.500);
    // Long fore-flipper sweeping back from the shoulder.
    [[.070,-.006,.000,.090,.044,.088],[.150,-.014,-.022,.105,.038,.090],[.235,-.021,-.055,.110,.034,.086],
     [.320,-.027,-.100,.104,.030,.076],[.400,-.032,-.150,.090,.026,.064],[.470,-.036,-.200,.068,.022,.050],
     [.525,-.038,-.240,.044,.018,.034]].forEach(([x,y,z,a,b,c])=>shape(rig,front,[side*x,y,z],[a,b,c],0,.045));
    // Short, rounded hind flippers used as rudders.
    [[.050,-.006,-.040,.075,.034,.070],[.095,-.011,-.095,.082,.028,.076],[.130,-.015,-.150,.066,.022,.060]]
      .forEach(([x,y,z,a,b,c])=>shape(rig,back,[side*x,y,z],[a,b,c],0,.040));
    rig.legs.push(front,back);
  }
  rig.limbRest = .15;
  return root;
}

function spermWhale() {
  const root = bodyRig(), rig = root.userData.rig, body = rig.body;
  shape(rig,body,[0,.191,.098],[.243,.231,.552],0);
  shape(rig,body,[0,.237,.491],[.234,.224,.435],.08);
  shape(rig,body,[0,.231,.719],[.224,.213,.228],.03);
  shape(rig,body,[0,.277,.807],[.212,.177,.130],0);
  shape(rig,body,[0,.300,.600],[.200,.150,.330],0,.050);
  shape(rig,body,[0,.240,.880],[.200,.190,.060],0,.045);
  shape(rig,body,[0,.096,.458],[.159,.104,.294],.08,.071);
  shape(rig,body,[0,.350,-.241],[.076,.117,.122],.37,.053);
  rig.head = pivot(body,0,.179,.379);
  for (const side of [-1,1]) {
    oval(rig.head,'#303a43',[side*.239,.017,.112],[.018,.025,.031]);
    oval(rig.head,'#c1c4c1',[side*.252,.025,.122],[.008,.008,.008]);
    const fin=pivot(body,side*.196,.104,.211);
    shape(rig,fin,[side*.103,-.066,-.047],[.154,.057,.087],0,.052);
    rig.legs.push(fin);
  }
  taperedTail(rig,[0,.160,-.318],[.189,.169,.113],[.147,.108,.078],[-.023,-.033,-.024]);
  rig.tailBones.slice(0,2).forEach((bone,i)=>{
    const radius=[.147,.108][i], length=[.189,.169][i];
    for (const t of [.25,.6]) shape(rig,bone,[0,radius*.80,-length*t],[.026,.030,.034],0,.030);
  });
  const fluke = rig.tailBones.at(-1);
  const geometry = new THREE.BufferGeometry();
  const vertices = [], indices = [];
  for (const side of [-1,1]) {
    const i = vertices.length / 3;
    vertices.push(0,0,-.08, side*.13,.011,-.091, side*.31,.036,-.15,
      side*.205,.015,-.223, side*.068,-.004,-.208, 0,0,-.165);
    indices.push(i,i+1,i+4,i,i+4,i+5,i+1,i+2,i+3,i+1,i+3,i+4);
  }
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  fluke.add(new THREE.Mesh(geometry,finish('#536270',{side:THREE.DoubleSide})));
  oval(body,'#424955',[.065,.442,.835],[.024,.008,.034]);
  return root;
}

function riverSalmon() {
  const root=bodyRig(), rig=root.userData.rig, body=rig.body;
  shape(rig,body,[0,0,.007],[.136,.181,.442],0,.058);
  shape(rig,body,[0,-.009,-.266],[.106,.128,.247],0,.048);
  const head=pivot(body,0,.010,.283); rig.head=head;
  shape(rig,head,[0,.007,.031],[.111,.127,.218],.15,.060);
  shape(rig,head,[0,-.034,.183],[.071,.066,.102],-.22,.040);
  eyes(head,.101,.044,.108,'#d9c47a',.030,1.37,null,'round',.16);
  for(const side of [-1,1]){
    twig(head,'#4e5f55',[side*.062,-.037,.277],[side*.092,-.043,.188],.008,true);
    twig(head,'#5d6958',[side*.109,.056,.002],[side*.113,-.054,-.016],.009,true);
  }
  const fins=[];
  function membrane(parent,point,outline,color){
    const joint=pivot(parent,...point);
    const positions=[0,0,0,...outline.flat()], indices=[];
    for(let i=1;i<outline.length;i++) indices.push(0,i,i+1);
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    const fin=new THREE.Mesh(geometry,finish(color,{side:THREE.DoubleSide}));
    joint.add(fin);
    return joint;
  }
  membrane(body,[0,.134,.047],[[0,.033,.084],[0,.122,.025],[0,.139,-.074],[0,.084,-.131],[0,0,-.213]],'#648577');
  oval(body,'#688579',[0,.086,-.342],[.025,.050,.061]).rotation.x=-.29;
  for(const side of [-1,1]){
    const fin=membrane(body,[side*.076,-.070,.193],[[side*.034,0,.056],[side*.151,-.043,.006],[side*.203,-.065,-.151],[side*.112,-.044,-.117],[side*.019,0,-.054]],'#899b89');
    rig.legs.push(fin);fins.push({fin,side});
    membrane(body,[side*.044,-.114,-.120],[[side*.012,0,.048],[side*.074,-.045,-.042],[side*.101,-.071,-.119],[side*.027,-.013,-.075]],'#81988b');
  }
  taperedTail(rig,[0,-.025,-.345],[.125,.102,.074],[.090,.066,.041],[0,.006,.017]);
  const tail=rig.tailBones.at(-1);
  membrane(tail,[0,.006,-.049],[[0,.159,-.174],[0,.178,-.254],[0,.089,-.209],[0,.0,-.171],
    [0,-.096,-.211],[0,-.164,-.244],[0,-.134,-.159],[0,-.025,-.037]],'#60867c');
  rig.fins=fins;
  return root;
}

const builders = { muntjac, magpie, salmon:riverSalmon, frog:treeFrog, hare:formosanHare, pangolin, civet:()=>forestCat(true), leopardcat:()=>forestCat(false), bear:blackBear, turtle:greenTurtle, whale:spermWhale };
const coatColors = {
  muntjac:['#ad7047','#d8af86','#5c4535','#372a26'],
  magpie:['#466a9f','#6588ad','#282b36','#eae8d9'],
  salmon:['#9db7a2','#e1ded0','#365e50','#647258'],
  frog:['#6fae3c','#efe6b6','#4f8a2c','#d8d36a'],
  hare:['#9c7e63','#d7bc9e','#655749','#855d48'],
  pangolin:['#8a755d','#b59a7c','#523f31','#a48d70'],
  civet:['#958672','#c6b195','#51463f','#f3e1bf'],
  leopardcat:['#bb915f','#ebcfa4','#62472e','#f3dfc0'],
  bear:['#3c393c','#514643','#63544a','#eedbb9'],
  turtle:['#76643d','#e3d5a3','#4e4229','#d9c48a'],
  whale:['#647683','#8c9999','#4a5969','#a2a6aa'],
};

function furPattern(id) {
  const [base,belly,shade,detail] = coatColors[id].map(hex=>new THREE.Color(hex));
  const hoof = new THREE.Color('#231a15'), blaze = new THREE.Color('#f1e9db'), mask = new THREE.Color('#2a2422');
  const ease = THREE.MathUtils.smoothstep;
  return ({x,y,z},normal) => {
    const coat = base.clone().lerp(belly,ease(-normal.y,.14,.89)*(id==='bear'?.42:.77));
    const ax = Math.abs(x);
    if (id==='muntjac') {
      if (y<.43) coat.lerp(shade,(1-ease(y,.06,.40))*.86);
      if (y<.06) coat.lerp(hoof,1-ease(y,.03,.058));
      if (z<-.62) coat.lerp(blaze,ease(-normal.y,.05,.55)*ease(-z,.64,.70));
      if (y>1.06 && z>.61) coat.lerp(shade,(1-ease(Math.abs(ax-(.054+(1.30-y)*.18)),.015,.039))*ease(z,.61,.71));
      if (z>.82) coat.lerp(belly,(1-ease(y,.977,1.077))*.73);
    } else if (id==='magpie') {
      coat.lerp(shade,ease(z+y*.57,.375,.52)*ease(y,.25,.50));
    } else if (id==='salmon') {
      coat.lerp(shade,ease(normal.y,.08,.94)*.90);
      const row=(z+.53)/.093, mark=THREE.MathUtils.euclideanModulo(row,.999)-.5;
      if(row>=0&&row<9){
        const sideMark=Math.hypot(mark/.29,(y-.022-Math.sin(row*.99)*.014)/.072);
        coat.lerp(detail,(1-ease(sideMark,.79,1.19))*ease(ax,.036,.10)*.87);
      }
      const dot=Math.sin(z*159+y*61)*Math.sin(y*143-z*53);
      coat.lerp(shade,ease(dot,.70,.91)*ease(y,.072,.127)*(1-ease(z,.32,.47))*.91);
    } else if (id==='frog') {
      // Bright green back, yellow flanks and the yellow-white belly, with a soft lighter edge on the lip.
      coat.lerp(detail,(1-ease(normal.y,-.15,.45))*(1-ease(-normal.y,.35,.85))*.65);
      coat.lerp(belly,ease(-normal.y,.25,.80)*.9);
      coat.lerp(shade,ease(normal.y,.75,1)*.18);
    } else if (id==='hare') {
      coat.lerp(shade,.16*ease(normal.y,-.55,.74));
    } else if (id==='pangolin') {
      const row = Math.floor(z*8.9), theta = Math.atan2(x,Math.max(.052,y-.14));
      const column = THREE.MathUtils.euclideanModulo(theta*3.55+(row%2)*.49,1)-.5;
      const edge = z*8.9-row-.17-Math.abs(column)**.78*.80;
      const armor = ease(y,.105,.29)*(1-ease(z,.34,.57));
      coat.lerp(shade,.18*armor);
    } else if (id==='civet') {
      if (z>.38) {
        // Black head with one white stripe from the forehead to the nose.
        coat.lerp(mask,ease(z,.38,.50)*.94);
        coat.lerp(detail,(1-ease(ax,.022,.046))*ease(z,.43,.58)*ease(normal.z*.7+normal.y,.10,.45));
      }
      if (y<.25) coat.lerp(shade,(1-ease(y,.06,.29))*.84);
      if (z<-.90) coat.lerp(shade,ease(-z,.89,1.37));
    } else if (id==='leopardcat') {
      const theta = Math.atan2(x,y-.43);
      // Coin-sized dark spots in staggered rows.
      const lane = Math.floor(z*5.4), u = z*5.4-lane-.5;
      const band = THREE.MathUtils.euclideanModulo(theta*1.85+(lane%2 ? .47 : .02),1)-.5;
      if (z<.48 && z>-.66) coat.lerp(shade,(1-ease(Math.hypot(u*1.05,band*1.1),.19,.31))*.95*ease(y,.14,.33));
      if (z<-.68) coat.lerp(shade,ease(Math.cos(z*34),.13,.62)*.76);
      // Face: two pale lines run up from the inner corners of the eyes over the forehead, with dark
      // stripes between and beside them (a key difference from a house cat).
      if (z>.46 && y>.58) {
        const line=Math.abs(ax-(.062+(y-.60)*.30));
        const forehead=ease(z,.47,.60)*ease(y,.59,.63);
        coat.lerp(detail,(1-ease(line,.010,.024))*forehead);
        coat.lerp(shade,(1-ease(ax,.012,.026))*ease(y,.63,.67)*forehead*.9);
        coat.lerp(shade,(1-ease(Math.abs(ax-(.112+(y-.60)*.34)),.008,.020))*ease(y,.62,.66)*forehead*.8);
      }
    } else if (id==='turtle') {
      // Skin only shows outside the shell: dark olive-brown above, cream plastron and undersides,
      // pale yellow margins along the flippers and a pale lower jaw and cheeks.
      const below = 1-ease(normal.y,-.30,.30);
      coat.lerp(belly,Math.max(below,(1-ease(y,.06,.13))*.9));
      const flipper = ease(Math.abs(x),.30,.40)+ease(-z,.52,.60);
      coat.lerp(detail,Math.min(1,flipper)*(1-ease(Math.abs(normal.y),.05,.75))*.55);
      const headSide = ease(z,.47,.52)*(1-ease(y,.200,.235));
      coat.lerp(detail,headSide*.75);
      coat.lerp(shade,ease(z,.47,.52)*ease(y,.24,.28)*.35);
    } else if (id==='whale') {
      coat.lerp(shade,ease(normal.y,-.12,.89)*.22);
      const folds=Math.sin(z*42+x*9+1.7*Math.cos(x*21+z*9)+.9*Math.sin(z*13));
      const wrinkled=(1-ease(z,.21,.48))*ease(Math.abs(x),.061,.18)*ease(normal.y,-.19,.62);
      coat.lerp(detail,ease(folds,.90,1)*wrinkled*.10);
    } else if (id==='bear') {
      const mark = Math.abs(y-(.577+ax*.65));
      coat.lerp(detail,(1-ease(mark,.034,.062))*(1-ease(ax,.28,.32))*ease(z,.43,.59)*ease(normal.z,.20,.50));
      if (z>.766) coat.lerp(shade,ease(z,.77,.98)*(1-ease(y,.92,1.04))*.78);
    }
    return coat;
  };
}

export function animalModel(id, index = 0) {
  const glb = createGlbAnimal(id, index);
  if (glb) return glb;
  const root = builders[id](index);
  root.userData.animal = id;
  root.userData.rig.restHeight = id === 'muntjac' ? .24 : id === 'bear' ? .18 : id === 'hare' ? .14 : .09;
  const size = { muntjac: 1, magpie: .9, salmon:.91, frog: .83, hare: 1.03, pangolin: .97, civet: .93, leopardcat: .92, bear: 1.23, turtle: 1.50, whale: 5.0 }[id];
  const rig = root.userData.rig;
  // Finer sampling than before (about 1.6x): with the relaxed surface this removes the faceted 'grid' look.
  const resolution = ({ salmon:.019, frog: .028, pangolin: .027, bear: .054, turtle: .032, whale:.034 }[id] ?? .043) * .62;
  attachSkin(root, id, rig.volumes, furPattern(id), resolution, finish('#ffffff', { vertexColors: true, roughness: .69 }));
  root.scale.setScalar(size * (index === 0 ? 1 : .92 + (index % 3) * .043));
  // Keep animated joints, but batch all meshes within each joint into one
  // vertex-colored mesh. Markings stay visible and draw calls stay bounded.
  batchSculpture(root, false);
  attachBodyColliders(root,rig.volumes);
  delete rig.volumes;
  return root;
}

const ramp = THREE.MathUtils.smoothstep;

// Second-order follow (t3ssel8r, "Giving Personality to Procedural Animations using Math").
// f: response speed (Hz), z: damping (<1 overshoots), r: initial response (>1 anticipates).
class Follow {
  constructor(f, z, r, x0 = 0) {
    this.k1 = z / (Math.PI * f);
    this.k2 = 1 / ((2 * Math.PI * f) ** 2);
    this.k3 = r * z / (2 * Math.PI * f);
    this.reset(x0);
  }
  reset(x) { this.xp = x; this.y = x; this.yd = 0; return x; }
  update(T, x) {
    const xd = (x - this.xp) / T; this.xp = x;
    const k2 = Math.max(this.k2, T * T / 2 + T * this.k1 / 2, T * this.k1);
    this.y += T * this.yd;
    this.yd += T * (x + this.k3 * xd - this.y - this.k1 * this.yd) / k2;
    return this.y;
  }
}
function follow(rig, key, [f, z, r], target, dt, snap) {
  rig.follow ??= {};
  const channel = rig.follow[key] ??= new Follow(f, z, r, target);
  return snap ? channel.reset(target) : channel.update(dt, target);
}
// Per-species temperament for where the animal looks (f, z, r) and how often it re-targets (seconds).
const temperament = {
  bear: { look:[1.1,.95,0], every:[3.2,6.5], reach:.30 },
  pangolin: { look:[1.0,1.0,0], every:[3.5,7.0], reach:.22 },
  leopardcat: { look:[3.0,.70,1.2], every:[1.4,3.6], reach:.36 },
  civet: { look:[2.3,.75,1.0], every:[1.8,4.2], reach:.34 },
  muntjac: { look:[3.2,.70,1.3], every:[1.2,3.4], reach:.34 },
  hare: { look:[3.4,.70,1.3], every:[1.3,3.8], reach:.30 },
  magpie: { look:[6.0,.75,1.0], every:[.7,2.2], reach:.70 },
  frog: { look:[1.8,.85,0], every:[3.0,7.5], reach:.16 },
};
// How far each head can turn on its own joint (radians). These rigs have no separate neck bone, so a
// larger turn would wring the skin of the neck. Values ease into the limit instead of stopping hard.
// pitch: [lifted (negative), lowered (positive)].
export const HEAD_LIMITS = {
  muntjac: { yaw:.62, pitch:[-.62,1.12], roll:.22 },
  hare: { yaw:.55, pitch:[-.55,.80], roll:.20 },
  bear: { yaw:.55, pitch:[-.70,.95], roll:.20 },
  leopardcat: { yaw:.62, pitch:[-.55,.80], roll:.22 },
  civet: { yaw:.58, pitch:[-.62,.85], roll:.22 },
  pangolin: { yaw:.45, pitch:[-.45,1.45], roll:.18 },
  magpie: { yaw:1.05, pitch:[-.55,.75], roll:.30 },
  frog: { yaw:.30, pitch:[-.30,.25], roll:.12 },
};
// Untouched up to 70% of the limit, then eases smoothly into it and never goes past.
const soften = (value, limit) => {
  const knee = limit * .7, size = Math.abs(value);
  return size <= knee ? value : Math.sign(value) * (knee + (limit - knee) * Math.tanh((size - knee) / (limit - knee)));
};
const softenRange = (value, low, high) => value < 0 ? soften(value, -low) : soften(value, high);
const idleLook = { watch:1, rest:.55, walk:.32, stalk:.18, hunt:.25 };
let rigSerial = 0;
const unwrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const gesture = (time, begin, peak, decay, end) => ramp(time,begin,peak)*(1-ramp(time,decay,end));
export const frogKick = cycle => gesture(cycle%1,.015,.25,.42,.88);

// A bear stands to look and scent the air: it rises about its hips until the spine is nearly
// upright, keeps a slight forward lean so its weight stays over the hind feet, holds the head level,
// and lets the forelegs hang in front of the chest. The hind feet stay where they stood.
const xAxis = new THREE.Vector3(1, 0, 0);
const CURL = { shoulders:1.95, rump:1.85, lift:.07, shift:.03, tail:[.62,.86,.98,.92,.74] };
function rearBear(rig, amount, reach, time) {
  rig.rearAmount = amount;
  if (amount <= 0) return;
  const before = rig.body.position.clone();
  const angle = -(Math.PI / 2 - .17) * amount;
  const turn = new THREE.Quaternion().setFromAxisAngle(xAxis, angle), back = turn.clone().invert();
  const hip = rig.legs.find(leg => !leg.userData.foot.front).position.clone().setX(0);
  rig.body.rotation.x = angle;
  rig.body.position.add(hip.clone().sub(hip.clone().applyQuaternion(turn)));
  rig.head.rotation.x = -angle * .93 - (reach ? .30 : .16 + Math.sin(time * 3.1) * .05) * amount;
  for (const leg of rig.legs) {
    const foot = leg.userData.foot;
    if (foot.front) {
      leg.rotation.x = -angle * (reach ? .30 : .80) - (reach ? .30 + Math.sin(time * 4 + foot.side * .7) * .14 : 0) * amount;
      leg.rotation.z = foot.side * .10 * amount;
      const relaxed = foot.neutral.clone();
      relaxed.y *= 1 - .34 * amount; relaxed.z += .12 * amount;
      adjustFoot(leg, relaxed);
      foot.paw.rotation.x = .7 * amount;
    } else {
      // Where this foot stood before rising, expressed in the rotated body's frame.
      const planted = leg.position.clone().add(foot.neutral).add(before).sub(rig.body.position).applyQuaternion(back).sub(leg.position);
      leg.rotation.set(0, 0, 0);
      adjustFoot(leg, planted);
      foot.paw.rotation.x = -angle;
    }
  }
}

function basePose(model, behavior, elapsed, pace, distance, alert, look, flightWeight, actionTime, gait, snap) {
  const rig = model.userData.rig;
  const animal = model.userData.animal;
  rig.rearAmount = 0;
  if(animal==='salmon'){
    // A fish turns by bending, not by spinning: the head yaws into the turn, the body curves into a C
    // with the concave side toward the turn, and the bend travels down to the tail as it strokes harder.
    const bend=THREE.MathUtils.clamp((rig.turnRate??0)*.46,-.78,.78);
    const effort=1+Math.abs(bend)*1.1;
    const stroke=actionTime>=0?actionTime*12.5*effort:elapsed*12.5*effort;
    const power=(behavior==='feed'?1.43:behavior==='station'?.62:1)*pace;
    rig.body.rotation.set(0,Math.sin(stroke)*.022*power+bend*.14,0);
    for(const [i,tail] of rig.tailBones.entries())
      tail.rotation.y=Math.sin(stroke-i*.66)*(.14+.068*i)*power*(1+Math.abs(bend)*.4)-bend*(.40+.20*i);
    for(const {fin,side} of rig.fins) fin.rotation.z=side*(.12+.09*Math.sin(stroke*.54)+Math.max(0,side*bend)*.35)*power;
    rig.head.rotation.set(behavior==='feed'?.10:0,bend*.42,0);
    return null;
  }
  const resting = behavior === 'rest' ? 1 - alert : 0;
  let rest = resting;
  {
    const delta = elapsed-(rig.previousBodyTime ?? elapsed);
    rig.restBlend = snap ? resting : THREE.MathUtils.lerp(rig.restBlend ?? resting,resting,1-Math.exp(-5*delta));
    rig.previousBodyTime = elapsed;
    rest = rig.restBlend;
  }
  const step = distance * (gait ? 2*Math.PI/gait.stride : 9.4);
  const burrow=behavior==='burrow-walk';
  const stroll = gait || burrow || behavior === 'walk' || behavior === 'stalk';
  rig.body.position.y = -rig.restHeight * rest + (stroll ? Math.abs(Math.sin(step)) * .034 * pace : 0);
  rig.body.position.z = 0;
  rig.body.rotation.set(0, 0, 0);
  if(gait){
    rig.body.rotation.z=Math.sin(step)*(animal==='bear'?.047:.024)*pace;
    rig.body.rotation.x=Math.sin(step*2)*(animal==='hare'?.085:.030)*pace;
  }
  rig.body.scale.set(1, 1, 1);
  if (rig.head) {
    rig.headHeight ??= rig.head.position.y;
    rig.head.position.y = rig.headHeight;
  }
  if (rig.head) rig.head.rotation.set(.23 * rest + (stroll ? Math.sin(step * .5 - .6) * .052 * pace : 0), 0, 0);
  const spring = animal === 'hare' || animal === 'frog';
  const stepPatterns = spring ? [0, Math.PI, 0, Math.PI] : [0, Math.PI, Math.PI, 0];
  rig.legs.forEach((leg, i) => {
    const stepSwing = burrow ? .19 : spring ? .51 : animal === 'pangolin' || behavior === 'stalk' ? .21 : .38;
    const foot=leg.userData.foot;
    leg.rotation.set(stroll ? Math.sin(step + stepPatterns[i % 4]) * stepSwing * pace : foot ? 0 : (i % 2 === 0 ? 1 : -1) * rig.limbRest * rest,0,0);
    if(foot){
      foot.paw.rotation.set(0,0,0);
      const target=foot.neutral.clone();
      if(rest>0){
        // Fold the leg under the lowered body: front feet tuck back under the chest, hind feet forward under the belly.
        const reach=-foot.neutral.y;
        const tucked=new THREE.Vector3(0,foot.neutral.y+rig.restHeight*.93,foot.neutral.z+(foot.front?-.20:.24)*reach);
        target.lerp(tucked,rest);
        foot.paw.rotation.x=(foot.front?.9:-.5)*rest;
      }
      adjustFoot(leg,target);
    }
  });
  for (const { ear, angle } of rig.ears) { ear.rotation.z = angle * (1 - .38 * alert); ear.rotation.y = 0; }
  if(animal==='hare'){
    for(const {ear} of rig.ears) ear.rotation.x=burrow ? -.93 : 0;
    if(burrow) rig.body.scale.y*=.84;
  }
  if (rig.tail && !rig.tailBones) { rig.tail.rotation.y = .44 * rest; rig.tail.rotation.x = 0; }
  for (const { wing, side, folded, spread } of rig.wings || []) {
    const flying = behavior === 'fly';
    const opening = flying ? flightWeight : behavior === 'squabble' ? .32 + Math.max(0, Math.sin(elapsed*11)) * .28
      : behavior==='flick' ? .58*gesture(actionTime,.03,.17,.28,.64)+.48*gesture(actionTime,.71,.84,.98,1.22) : 0;
    folded.visible = opening < .21;
    spread.visible = opening >= .21;
    spread.scale.x = Math.max(.20, opening);
    wing.rotation.z = side * opening * (.26 + Math.sin(elapsed * (flying ? 19 : 27)) * .80 * pace);
    wing.rotation.y = side * (.03 + Math.cos(elapsed * 19) * .17) * opening;
  }
  if (rig.throat) rig.throat.scale.y = behavior === 'call' ? .040 + (.090 + Math.sin(elapsed * 9) * .04) * pace : .030;
  if (behavior === 'graze' && rig.head) rig.head.rotation.x = .58 + Math.sin(elapsed * 2.9) * .11 * pace;
  if (behavior === 'peck' && rig.head) rig.head.rotation.x = Math.max(0, Math.sin(elapsed * 5)) ** 3 * .54;
  if (behavior === 'watch' && rig.head) rig.head.rotation.y = Math.sin(elapsed * 1.6) * .29 * pace;
  if (behavior === 'drink' && rig.head) {
    rig.head.rotation.x = 1.03 + Math.sin(elapsed * 5.2) * .055;
    rig.body.rotation.x = .14;
    rig.body.position.y -= .14;
    rig.head.position.y -= .22;
  }
  if (animal === 'magpie') {
    if(behavior==='squabble'){
      const call=Math.max(0,Math.sin(elapsed*11))**2;
      rig.body.rotation.x=-.16*call;
      rig.body.position.y+=.045*call;
      rig.head.rotation.x=-.28*call;
    }
    if (behavior === 'fly') rig.legs.forEach(leg => { leg.rotation.x = .8 * flightWeight; });
    if (rig.tail) rig.tail.rotation.x = behavior === 'fly' ? THREE.MathUtils.lerp(-.23,.09+Math.cos(elapsed*19)*.13,flightWeight) : -.23;
  }
  if (behavior === 'mark' && rig.head) {
    rig.head.rotation.y = Math.sin(elapsed * 3.6) * .46 * pace;
    rig.head.rotation.z = .17;
  }
  if (behavior === 'groom' && rig.head) {
    rig.head.rotation.x = .24;
    if (rig.legs[0]) rig.legs[0].rotation.x = -.95 + Math.sin(elapsed * 9) * .29 * pace;
  }
  if (['dig','den','scratch'].includes(behavior) && rig.head) {
    rig.head.rotation.x = .35;
    rig.legs.forEach((leg, i) => { if (i % 2 === 0) leg.rotation.x = Math.sin(elapsed * 8 + i) * .59 * pace; });
  }
  if (behavior === 'sniff' && rig.head) rig.head.rotation.x = -.34 + Math.sin(elapsed * 6) * .105 * pace;
  if (behavior === 'stalk') { rig.body.scale.y = .82; rig.body.position.y = -.063; }
  if (behavior === 'stand' || behavior === 'grab') {
    const reach=behavior==='grab';
    const amount=gesture(actionTime,.05,.76,reach?2.35:3.42,reach?3.25:4.75);
    rearBear(rig,amount,reach,actionTime);
  }
  const curl = behavior==='curl';
  if(rig.shoulders){
    const arch=curl?gesture(actionTime,.21,.99,3.49,4.30):0;
    const tuck=curl?gesture(actionTime,.06,.56,3.79,4.50):0;
    // Startled, it first pulls the head and forelegs in, then rolls into a closed ball: shoulders and
    // hips fold under the belly until they meet, the head is hidden inside, and the tail wraps over it.
    // The ball rests on its scales; nothing hangs in the air.
    rig.shoulders.rotation.x=CURL.shoulders*arch;
    rig.rump.rotation.x=-CURL.rump*arch;
    rig.body.position.y+=CURL.lift*arch;
    rig.body.position.z+=CURL.shift*arch;
    rig.body.scale.z=1-.08*arch;
    if(curl){
      rig.head.rotation.set(.55*tuck+.85*arch,0,0);
      for(const leg of rig.legs){
        const {front,neutral} = leg.userData.foot;
        leg.rotation.x=(front?1.25:-1.15)*tuck;
        adjustFoot(leg,neutral.clone().multiplyScalar(1-.78*tuck));
      }
    }
  }
  if (rig.tailBones) {
    const now = Math.max(0, elapsed - (rig.previousTailTime ?? elapsed - .2));
    const blend = 1 - Math.exp(-12 * Math.min(now, .17));
    rig.previousTailTime = elapsed;
    for (const [i, bone] of rig.tailBones.entries()) {
      const along = i / Math.max(1, rig.tailBones.length - 1);
      const slope = behavior === 'climb' ? -.09 : behavior === 'stalk' ? -.055 : 0;
      const sway = animal === 'pangolin' ? .028 : animal === 'civet' ? .071 : .094;
      const frequency = animal === 'pangolin' ? 1.32 : animal === 'civet' ? 2.10 : 1.78;
      let pitch = slope + (rest ? -.045 + along*.08 : .024) + Math.sin(elapsed*frequency - along*1.6)*(.012 + along*.018);
      let yaw = Math.sin(elapsed*frequency - along*.84) * sway * ((stroll ? .92 : .40) + along*.38)
        - THREE.MathUtils.clamp((rig.turnRate ?? 0) * (.05 + along*.09), -.32, .32);
      if (animal === 'pangolin') {
        pitch = (behavior === 'dig' ? .012 : -.018) + Math.sin(elapsed*1.34 - along)*.014 + along*.032;
        const wrap=curl ? gesture(actionTime,.57+along*.30,1.21+along*.32,3.23-along*.30,3.97-along*.35) : 0;
        pitch = THREE.MathUtils.lerp(pitch,-CURL.tail[i],wrap);
        yaw *= 1-wrap;
      } else if (animal === 'whale') {
        pitch = (behavior==='dive' ? -.085+.12*along : Math.sin(elapsed*1.72 - i*.52) * (.076 + along*.045));
        yaw = 0;
      } else if (behavior === 'hunt' || alert) {
        pitch += along * .08;
        yaw += Math.sin(elapsed*3.8 - along*.94) * along*.084 * Math.max(alert,.45);
      }
      bone.rotation.set(THREE.MathUtils.lerp(bone.rotation.x,pitch,blend),THREE.MathUtils.lerp(bone.rotation.y,yaw,blend),0);
    }
  }
  if (behavior === 'climb') {
    rig.legs.forEach((leg,i)=>{ leg.rotation.x = Math.sin(elapsed*11+(i%2)*Math.PI)*.54-.34; });
    rig.head.rotation.x = .17;
  } else if (['fruit','honey','hunt','nibble'].includes(behavior) && rig.head) {
    rig.body.position.y -= behavior === 'hunt' ? .13 : .074;
    rig.head.rotation.x = .54 + Math.sin(elapsed*10)*.10;
    rig.legs[0].rotation.x = -.22 + Math.sin(elapsed*6)*.10;
  }
  if (rig.tongue) {
    const extension = behavior === 'insect' ? Math.max(0,Math.sin(elapsed*9))**2 : 0;
    rig.tongue.visible = extension > .12;
    rig.tongue.position.z = .34 + extension*.17;
    rig.tongue.scale.z = extension*.22;
    if (behavior === 'insect') rig.head.rotation.x = -.11;
  }
  if (behavior === 'pounce') {
    rig.legs.forEach((leg,i)=>{leg.rotation.x = i%2 ? .57 : -.83;});
    rig.body.rotation.x = -.23;
  }
  if (animal === 'frog') {
    const swimming=behavior==='frog-swim';
    const drive=swimming ? frogKick(actionTime) : behavior==='jump' ? gesture(actionTime,.02,.19,.55,.93) : 0;
    for(const {thigh,shin,web,arm,side} of rig.frogHinds){
      // Legs straighten backward in line with the body (a kick, not a raised leg).
      thigh.rotation.x=(swimming?-.06:-.16)*drive;
      thigh.rotation.y=side*1.46*drive;
      shin.rotation.x=-.10*drive;
      shin.rotation.y=-side*1.27*drive;
      web.rotation.y=side*.23*drive;
      web.rotation.x=.08*drive;
      arm.rotation.x=swimming?-.29+.18*drive:-.36*drive;
      arm.rotation.y=-side*.42*drive;
    }
    if(swimming) rig.head.rotation.x=-.18+.12*drive;
  }
  if (animal === 'turtle') {
    const swimming = behavior === 'swim';
    for (const [i, flipper] of rig.legs.entries()) {
      const pulse = Math.sin((swimming?elapsed*3.2:distance*11.3)+(i%2)*.82+(flipper.position.x<0?.0:Math.PI*(swimming?.10:1)));
      const side = flipper.position.x < 0 ? -1 : 1;
      flipper.rotation.z = side * (swimming ? .32 : .083) * pulse;
      flipper.rotation.y = side * (swimming ? .24 : .18) * pulse;
      if(swimming&&actionTime>=0&&actionTime<2.8) flipper.rotation.y+=side*.48*gesture(actionTime,0,.25,.92,2.7);
    }
    rig.head.rotation.x = swimming ? -.15 : .02;
    rig.headZ ??= rig.head.position.z;
    rig.head.position.z = rig.headZ-.035*gesture(actionTime,0,.30,1.08,2.7);
  }
  if(behavior==='flick') {
    rig.head.rotation.x=-.24*alert;
    rig.body.position.y+=.045*alert;
  }
  if(behavior==='sniff-up' || (animal==='civet'&&behavior==='skitter')){
    rig.head.rotation.x=-.39*alert;
    rig.head.rotation.y=look*alert*.40;
    rig.body.rotation.z=.094*alert;
  }
  if(behavior==='hiss' || (animal==='leopardcat'&&behavior==='skitter')){
    rig.body.position.y-=.071*alert;
    rig.head.rotation.x=-.17*alert;
    rig.ears.forEach(({ear,angle})=>{ear.rotation.z=angle*1.50*alert;});
  }
  if(behavior==='muntjac-alert'){
    rig.head.rotation.x=-.40*alert;
    rig.head.rotation.y=look*alert*.60;
  }
  if(animal==='hare' && (behavior==='hare-hop' || behavior==='hop')){
    const bound=behavior==='hare-hop' ? gesture(actionTime,.11,.34,.54,.89) : Math.max(0,Math.sin(step))*.64;
    rig.head.rotation.x=-.23*bound;
    rig.body.rotation.x=-.21*bound;
    if(behavior==='hare-hop') for(const leg of rig.legs){
      const {front,neutral}=leg.userData.foot;
      leg.rotation.x=(front?-.62:.56)*bound;
      adjustFoot(leg,neutral.clone().multiplyScalar(1-.25*bound));
    }
  }
  return { rest, stroll };
}

export function poseAnimal(model, behavior, elapsed, pace = 1, distance = 0, alert = 0, look = 0, flightWeight = 1, actionTime = -1, gait = null) {
  if (model.userData.isGlb) {
    poseGlbAnimal(model, behavior, elapsed, pace, distance, alert, look, flightWeight, actionTime, gait);
    return;
  }
  const rig = model.userData.rig;
  const animal = model.userData.animal;
  rig.serial ??= ++rigSerial;
  const dt = elapsed - (rig.previousPoseTime ?? Number.NaN);
  // A first call, a repeated time stamp or a long gap (portrait, placement, reload) jumps straight to the pose.
  const snap = !(dt > 0 && dt < .5);
  rig.previousPoseTime = elapsed;
  // How fast the body is turning: the head leads a turn and the tail trails it.
  const heading = model.rotation.y;
  const rawTurn = snap ? 0 : unwrap(heading - (rig.previousHeading ?? heading)) / dt;
  rig.previousHeading = heading;
  rig.turnRate = follow(rig, 'turn', [2.2, 1, 0], THREE.MathUtils.clamp(rawTurn, -4, 4), dt, snap);
  const context = basePose(model, behavior, elapsed, pace, distance, alert, look, flightWeight, actionTime, gait, snap);
  if (!context || animal === 'whale' || animal === 'turtle') return;
  const { rest } = context;
  const { body, head } = rig;
  // Inertia between poses: behaviours change targets, the body and head ease into them instead of jumping.
  const quick = animal === 'magpie' ? [8, .85, 0] : [5, .9, 0];
  const exact = snap || rig.rearAmount > 0 || behavior === 'curl';
  body.position.y = follow(rig, 'bodyY', quick, body.position.y, dt, exact);
  body.rotation.x = follow(rig, 'bodyPitch', quick, body.rotation.x, dt, exact);
  body.rotation.z = follow(rig, 'bodyRoll', quick, body.rotation.z, dt, snap);
  if (!head) return;
  let headPitch = follow(rig, 'headPitch', quick, head.rotation.x, dt, snap);
  let headYaw = follow(rig, 'headYaw', quick, head.rotation.y, dt, snap);
  const headRoll = follow(rig, 'headRoll', quick, head.rotation.z, dt, snap);
  // Attention: every few seconds the animal picks something to look at, ears first, then the head.
  const mood = temperament[animal];
  const interest = mood ? (idleLook[behavior] ?? 0) * (1 - alert) : 0;
  const attention = rig.attention ??= { yaw:0, pitch:0, next:elapsed, seed:rig.serial * 7919 };
  if (elapsed >= attention.next || snap) {
    const random = () => (attention.seed = (Math.imul(attention.seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const wide = random() < .3;
    attention.yaw = snap ? 0 : (random() - .5) * 2 * (wide ? 1 : .45);
    attention.pitch = snap ? 0 : (random() - .55) * .5;
    attention.next = elapsed + (mood ? mood.every[0] + random() * (mood.every[1] - mood.every[0]) : 4);
  }
  const reach = mood ? mood.reach : 0;
  const lookYaw = follow(rig, 'lookYaw', mood?.look ?? [2, 1, 0], attention.yaw * reach * interest, dt, snap);
  const lookPitch = follow(rig, 'lookPitch', mood?.look ?? [2, 1, 0], attention.pitch * reach * interest * (1 - .6 * rest), dt, snap);
  const lead = animal === 'pangolin' ? .06 : .10;
  headYaw += lookYaw + THREE.MathUtils.clamp(rig.turnRate * lead, -.22, .22);
  headPitch += lookPitch;
  const limit = HEAD_LIMITS[animal];
  if (limit && rig.rearAmount <= 0) head.rotation.set(softenRange(headPitch, ...limit.pitch), soften(headYaw, limit.yaw), soften(headRoll, limit.roll));
  else head.rotation.set(headPitch, headYaw, headRoll);
  // Ears turn toward the new target before the head arrives, and flick now and then.
  const earLook = follow(rig, 'earLook', [Math.max(4, (mood?.look[0] ?? 2) * 2.2), .8, 1], attention.yaw * reach * interest, dt, snap);
  const t = elapsed + rig.serial * 3.7;
  const period = 3.1 + (rig.serial % 5) * .47;
  const cycle = Math.floor(t / period);
  const flick = gesture(t - cycle * period, 0, .05, .09, .2);
  rig.ears.forEach(({ ear }, index) => {
    const side = index % 2 ? 1 : -1;
    ear.rotation.y = soften(side * Math.max(0, side * (earLook - lookYaw)) * 1.6 + earLook * .35, .45);
    if (cycle % 2 === index % 2) ear.rotation.z += side * .22 * flick * (1 - .5 * rest);
  });
  if (rig.tail && !rig.tailBones) {
    const flickTail = gesture(t - cycle * period - .6, 0, .07, .12, .3);
    rig.tail.rotation.y += (cycle % 3 === 0 ? .32 : 0) * flickTail - THREE.MathUtils.clamp(rig.turnRate * .2, -.35, .35);
    if (animal === 'muntjac') {
      // When a muntjac flees it raises its short tail and flashes the white underside.
      const flash = follow(rig, 'tailFlash', [4, .8, 1], behavior === 'trot' || behavior === 'flee' ? 1 : alert > .6 ? .4 : 0, dt, snap);
      rig.tail.rotation.x -= 1.05 * flash;
    }
  }
}

const leafShape = new THREE.BufferGeometry();
leafShape.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0, -.24,.04,-.37, 0,.085,-.53, 0,0,0, 0,.085,-.53, .24,.04,-.37, -.24,.04,-.37, -.18,.08,-.66, 0,.085,-.53, 0,.085,-.53, -.18,.08,-.66, 0,.04,-1, 0,.085,-.53, 0,.04,-1, .18,.08,-.66, 0,.085,-.53, .18,.08,-.66, .24,.04,-.37], 3));
leafShape.computeVertexNormals();

function leaf(group, color, origin, length, width, angle, droop = 0) {
  const mesh = sculpt(group, leafShape, color, origin, [width, length, length], { side: THREE.DoubleSide });
  mesh.rotation.set(droop, angle, (angle % 1) * .22);
}

// Taiwan cherry (Prunus campanulata): pink-to-magenta bells hanging downward in small clusters.
const bellGeometry = new THREE.CylinderGeometry(.42, 1, 1.35, 7, 1, true);
function hangingBells(group, colors, origin, size, random) {
  const count = 2 + Math.floor(random() * 3);
  for (let i = 0; i < count; i++) {
    const angle = i * 2.4 + random(), spread = size * (.6 + random() * .8);
    const drop = size * (1.4 + random() * 1.6);
    const end = [origin[0] + Math.cos(angle) * spread, origin[1] - drop, origin[2] + Math.sin(angle) * spread];
    twig(group, '#7d4a42', origin, end, size * .07, true);
    const bell = sculpt(group, bellGeometry, finish(colors[i % colors.length], { side: THREE.DoubleSide }), [end[0], end[1] - size * .55, end[2]], [size * .62, size, size * .62]);
    bell.rotation.set((random() - .5) * .4, angle, (random() - .5) * .4);
  }
}

function flower(group, colors, origin, size, bell = false) {
  const petals = pivot(group, ...origin);
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * 2 / 5;
    const bloom = sculpt(petals, smallPetal, colors[i % colors.length], [Math.cos(angle) * size * .64, bell ? -size * .45 : size * .025, Math.sin(angle) * size * .64], [size * .61, size * (bell ? .75 : .2), size * .43]);
    bloom.rotation.y = -angle;
    if (bell) bloom.rotation.z = -.3 * Math.cos(angle);
  }
  sculpt(petals, smallPetal, bell ? '#c7837c' : '#e2b25c', [0, bell ? -size * .61 : size * .18, 0], [size * .31, size * .25, size * .31]);
}

const trees = {
  oak: { colors: ['#3f6652','#537c59','#638b62','#759966','#866e47'], bark: '#756550', height: 1.97, spread: 1.02, leaf: .21, form: 'wide' },
  fig: { height:2.94, spread:1.47, leaf:.22, bark:'#918072', colors:['#5c8951','#739f50','#86aa58','#4c7449'] },
  camphor: { colors: ['#3f6342', '#547b48', '#6b8c4f', '#709853', '#59774e'], bark: '#716048', height: 1.59, spread: 1.05, leaf: .25, form: 'wide' },
  cherry: { colors: ['#6b8559', '#7d9763', '#5f7a51', '#88a26b', '#6b8559'], bark: '#6f4f49', height: 1.39, spread: .86, leaf: .13, form: 'open', flower: ['#c23a63', '#b02f5a', '#d2567a'] },
  koelreuteria: { colors: ['#647944', '#7c8c55', '#819755', '#a3954e', '#988657'], bark: '#76624c', height: 1.72, spread: .92, leaf: .16, form: 'airier', flower: ['#d2a32f', '#e7bd52', '#dba843'] },
  zanthoxylum: { colors: ['#5f8048', '#7e9f61', '#8aa767', '#496a42', '#96a372'], bark: '#76674e', height: 1.5, spread: .63, leaf: .14, form: 'airy' },
  elaeocarpus: { colors: ['#3e674e', '#527450', '#577b51', '#6a8456', '#ba6450'], bark: '#655c49', height: 2.23, spread: .79, leaf: .20, form: 'tall', flower: ['#dddec2', '#e8e5c8', '#d5d7b9'] },
  pittosporum: { colors: ['#52734b', '#658953', '#769263', '#7b975d', '#5d8150'], bark: '#8b7658', height: 1.08, spread: .81, leaf: .25, form: 'wide', flower: ['#e3debb', '#ece4c4', '#d7d8b5'] },
  lagerstroemia: { colors: ['#627b47', '#739050', '#80a05f', '#6b8b52', '#8ba766'], bark: '#ba9575', height: 1.52, spread: .72, leaf: .18, form: 'open', flower: ['#efead4', '#e3dfc6', '#f1ede1'] },
};

function shellGinger(random) {
  const root = new THREE.Group();
  for (let stem = 0; stem < 5; stem++) {
    const angle = stem * 2.4;
    const height = .60 + random() * .46;
    const x = Math.sin(angle) * .18, z = Math.cos(angle) * .18;
    twig(root, '#77935b', [x * .49, 0, z * .49], [x * 1.9, height, z * 1.9], .028, true);
    for (let i = 0; i < 4; i++) {
      const y = height * (.24 + i * .20);
      leaf(root, ['#497b48', '#6c9a52', '#7da05b', '#578a48'][i], [x * (1 + i * .26), y, z * (1 + i * .26)], .57 - i * .028, .62, angle + (i % 2 ? .94 : -.94), -.91 + i * .29);
    }
    if (stem < 2) {
      twig(root, '#7c9152', [x * 1.9, height, z * 1.9], [x * 2.84, height - .11, z * 2.84], .014, true);
      for (let i = 0; i < 5; i++) {
        const p = [x * (2.38 + i * .21) + (i % 2) * .037, height - i * .044, z * (2.38 + i * .21)];
        oval(root, '#e5ddcd', p, [.060, .085, .054]).rotation.z = -.39;
        oval(root, i % 2 ? '#d59193' : '#d5a74e', [p[0] + .013, p[1] - .047, p[2] + .019], [.026, .035, .033]);
      }
    }
  }
  return root;
}

export function plantModel(id, seed = 3, size = 1, merged = true) {
  const random = randomFrom(seed);
  if (id === 'alpinia') {
    const ginger = shellGinger(random);
    ginger.scale.setScalar(size);
    if (merged) batchSculpture(ginger);
    return ginger;
  }
  const spec = trees[id], root = new THREE.Group();
  const h = spec.height * (.89 + random() * .23);
  const t = [random() * .19 - .09, h, random() * .16 - .08];
  twig(root, spec.bark, [0, 0, 0], [t[0] * .46, h * .51, t[2] * .45], id === 'camphor' ? .104 : .069);
  twig(root, spec.bark, [t[0] * .35, h * .38, t[2] * .36], t, id === 'camphor' ? .073 : .061);
  if (id === 'fig') {
    for (let i=0;i<11;i++) {
      const angle=i*2.399+random()*.3, radius=.30+random()*.55;
      const top=[Math.cos(angle)*radius, h*(.58+random()*.16), Math.sin(angle)*radius];
      const grounded=i%3!==2;
      const length=grounded ? top[1] : top[1]*(.35+random()*.3);
      const pull=grounded ? .45 : .85;
      const mid=[top[0]*(.92+pull*.06), top[1]-length*.5, top[2]*(.92+pull*.06)];
      const end=[top[0]*pull, top[1]-length, top[2]*pull];
      const color=i%2?'#968272':'#a39281';
      twig(root,color,top,mid,grounded ? .016 : .009,true);
      twig(root,color,mid,end,grounded ? .026+random()*.018 : .007,true);
    }
  }
  if (id === 'lagerstroemia') {
    for (let i = 0; i < 5; i++) twig(root, i % 2 ? '#9a7460' : '#d2b49b', [(i - 2) * .017, .10 + i * .12, .047], [(i - 2) * .021, .25 + i * .12, .06], .012, true);
  }
  if (id === 'zanthoxylum') {
    for (let i = 1; i < 6; i++) twig(root, '#756b55', [0, h * .106 * i, 0], [(.1 + i * .008) * (i % 2 ? -1 : 1), h * .106 * i + .07, .025], .019, true);
  }
  for (let i = 0; i < (spec.form === 'tall' ? 12 : 10); i++) {
    const angle = i * 2.4 + random() * .4;
    const reach = (spec.form === 'tall' ? 1.0 - i * .048 + random() * .12 : i < 6 ? .56 + random() * .39 : .22 + random() * .27) * spec.spread;
    const height = spec.form === 'tall' ? h * (.53 + i * .049) : i < 6 ? h * (.71 + random() * .17) : h * (.93 + random() * .13);
    const x = Math.sin(angle) * reach, z = Math.cos(angle) * reach;
    // Branches arch: up and out from the trunk, then level off under the crown.
    const base = [t[0] * .6, height * .62, t[2] * .6], elbow = [x * .55 + base[0] * .45, height * .93, z * .55 + base[2] * .45];
    twig(root, spec.bark, base, elbow, .035 - i * .0018, true);
    twig(root, spec.bark, elbow, [x, height, z], .026 - i * .0014, true);
    const startOfCrown = root.children.length;
    if (spec.form === 'wide' || spec.form === 'tall') {
      const palette = spec.colors[i % 4];
      const fullness = .13 + random() * .08;
      stone(root, palette, [x, height + .08, z], [fullness * 1.24, spec.form === 'tall' ? .155 : .14, fullness * .95]);
      stone(root, spec.colors[(i + 1) % 4], [x * .7, height + .127, z * .65], [fullness, .11, fullness * .79]);
    }
    if (spec.form === 'wide' || spec.form === 'tall' || spec.form === 'airier') {
      for (let j = 0; j < 31; j++) {
        const a = j * 2.4 + angle, distance = Math.sqrt(random()) * (spec.form === 'tall' ? .27 : .34);
        const point = [x + Math.sin(a) * distance, height + random() * .39 - .065, z + Math.cos(a) * distance];
        const color = spec.colors[id === 'elaeocarpus' && j === 16 ? 4 : (i + j) % 4];
        leaf(root, color, point, spec.leaf * (.77 + random() * .50), spec.leaf * 1.38, a, -.67 + random() * 1.3);
        if (id === 'pittosporum' && j % 6 === 1) stone(root, j % 2 ? '#bc793a' : '#d78f46', [point[0], point[1] - .053, point[2]], [.042, .050, .042]);
        if (id === 'oak' && j % 9 === 2) {
          oval(root, '#a98a58', [point[0],point[1]-.095,point[2]], [.043,.067,.042]);
          oval(root, '#7e734b', [point[0],point[1]-.057,point[2]], [.049,.027,.048]);
        }
      }
    }
    for (let j = 0; j < (id === 'cherry' ? 18 : 11); j++) {
      const a = j * 2.4 + angle, r = random() * (spec.form === 'airy' ? .23 : .35);
      const pos = [x + Math.sin(a) * r, height + random() * .30, z + Math.cos(a) * r];
      if (id === 'cherry' && j < 12) {
        hangingBells(root, spec.flower, pos, .046, random);
      } else if (spec.flower && id !== 'cherry' && j < 3 && i % 3 !== 1) {
        flower(root, spec.flower, pos, .034);
        if (id === 'koelreuteria' && j < 2) {
          for (let capsule = 0; capsule < 5; capsule++) {
            const theta = capsule * 2.4;
            const fruit = stone(root, ['#cc8f74', '#be7966', '#d39c83'][capsule % 3], [pos[0] + Math.cos(theta) * .084, pos[1] - capsule * .037, pos[2] + Math.sin(theta) * .09], [.039,.068,.043]);
            fruit.rotation.z = theta / 3;
          }
        }
      } else if (['zanthoxylum', 'koelreuteria'].includes(id)) {
        for (let pair = 0; pair < 3; pair++) for (const side of [-1, 1]) leaf(root, spec.colors[(i + pair) % 4], [pos[0], pos[1] - pair * .058, pos[2] + pair * .029], spec.leaf, .26, a + side * (.6 + pair * .32), -.45 + j * .08);
      } else {
        const index = id === 'elaeocarpus' && j === 5 ? 4 : (i + j) % 4;
        leaf(root, spec.colors[index], pos, spec.leaf, spec.leaf * 1.6, a, -.42 + j * .072);
      }
    }
    const crown=new THREE.Group();
    crown.userData.canopy=true;
    for (const part of root.children.slice(startOfCrown)) crown.add(part);
    root.add(crown);
  }
  root.scale.setScalar(size);
  if (merged) batchSculpture(root);
  return root;
}

export function batchSculpture(root, recursive = true, separateCanopy = false) {
  // Tree groups are static. Animal bones call this on each pivot separately.
  root.updateMatrixWorld(true);
  const groups = [];
  if (recursive) groups.push(root);
  else root.traverse(object => { if (object.isGroup) groups.push(object); });
  for (const group of groups) {
    const entries = [];
    const visit = object => { if (object.isMesh && !object.isSkinnedMesh && (object.material.isMeshStandardMaterial || object.material.isMeshToonMaterial)) entries.push(object); };
    if (recursive) group.traverse(visit);
    else group.children.forEach(visit);
    const inverse = group.matrixWorld.clone().invert();
    const batches = new Map([['solid',[]],['canopy',[]]]);
    for (const mesh of entries) {
      let item = mesh;
      if (separateCanopy) while (item && item !== root && !item.userData.canopy) item = item.parent;
      batches.get(separateCanopy && item?.userData.canopy ? 'canopy' : 'solid').push(mesh);
    }
    for (const [kind, meshes] of batches) {
      if (!meshes.length || (kind === 'solid' && meshes.length < 2)) continue;
      const geometries = meshes.map(mesh => {
        const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld));
        const coat = geometry.getAttribute('color');
        for (const name of Object.keys(geometry.attributes)) if (!['position', 'normal'].includes(name)) geometry.deleteAttribute(name);
        const count = geometry.getAttribute('position').count;
        const colors = new Float32Array(count * 3);
        const color = mesh.material.color;
        for (let i = 0; i < count; i++) {
          colors[i * 3] = color.r * (coat?.getX(i) ?? 1);
          colors[i * 3 + 1] = color.g * (coat?.getY(i) ?? 1);
          colors[i * 3 + 2] = color.b * (coat?.getZ(i) ?? 1);
        }
        geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        return geometry;
      });
      const geometry = mergeGeometries(geometries);
      const material = kind === 'canopy' ? canopyMaterial(false) : finish('#ffffff', { vertexColors:true, side:THREE.DoubleSide });
      const mesh = new THREE.Mesh(geometry, material);
      if (kind === 'canopy') {
        const faded = new THREE.Mesh(geometry, canopyMaterial(true));
        faded.visible = false;
        faded.renderOrder = 8;
        group.userData.canopy = { faded };
        group.add(faded);
      }
      group.add(mesh);
      meshes.forEach(item => item.removeFromParent());
      geometries.forEach(geometry => geometry.dispose());
    }
  }
}

// Crowns turn translucent only where an animal stands behind them; every other tree stays whole.
// Each subject is its place on the screen, its distance, and how wide the gap in the leaves should be.
export const CANOPY_SUBJECTS = 8;
export const canopyView = { subjects:{ value:Array.from({ length:CANOPY_SUBJECTS },()=>new THREE.Vector4(0,0,-1,0)) }, aspect:{ value:1.5 } };
function canopyMaterial(blended) {
  const material = surfaceMaterial({ vertexColors:true, transparent:blended, depthWrite:!blended, roughness:.83 });
  material.customProgramCacheKey = () => blended ? 'canopy-blend' : 'canopy-solid';
  material.onBeforeCompile = shader => {
    shader.uniforms.canopySubjects = canopyView.subjects;
    shader.uniforms.canopyAspect = canopyView.aspect;
    shader.vertexShader = 'varying vec3 canopyScreen;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\ncanopyScreen = vec3(gl_Position.xy / gl_Position.w, gl_Position.w);');
    shader.fragmentShader = `uniform vec4 canopySubjects[${CANOPY_SUBJECTS}];\nuniform float canopyAspect;\nvarying vec3 canopyScreen;\n` +
      shader.fragmentShader.replace('#include <alphatest_fragment>', `
        float cover = 1.0;
        for (int i = 0; i < ${CANOPY_SUBJECTS}; i++) {
          vec4 subject = canopySubjects[i];
          if (subject.w <= 0.0 || canopyScreen.z > subject.z) continue;
          float gap = length((canopyScreen.xy - subject.xy) * vec2(canopyAspect, 1.0));
          cover = min(cover, .10 + .90 * smoothstep(subject.w * .62, subject.w * 1.25, gap));
        }
        // Composite the translucent part once per visible leaf surface, without a dither mask.
        ${blended ? 'if (cover >= .999) discard; diffuseColor.a *= cover * cover;' : 'if (cover < .999) discard;'}
        #include <alphatest_fragment>`);
  };
  return material;
}
