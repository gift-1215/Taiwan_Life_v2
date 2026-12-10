import * as THREE from 'three';
import { attachSkin } from './animal-skin.js';
import { attachBodyColliders } from './collision.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const smooth = new THREE.SphereGeometry(1, 16, 12);
const smallPetal = new THREE.SphereGeometry(1, 7, 5);
const pebble = new THREE.IcosahedronGeometry(1, 1);
const cylinder = new THREE.CylinderGeometry(.66, 1, 1, 9);
const fineBranch = new THREE.CylinderGeometry(.46, 1, 1, 7);
const up = new THREE.Vector3(0, 1, 0);
const materials = new Map();

export function finish(color, options = {}) {
  const key = JSON.stringify([color, options]);
  if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial({ color, roughness: .87, ...options }));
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

function eyes(head, x, y, z, iris, size, angle = .86) {
  for (const side of [-1, 1]) {
    const eye = pivot(head, x * side, y, z);
    eye.rotation.y = side * angle;
    oval(eye, '#352b29', [0,0,0], [size * 1.15,size * 1.06,size * .62]);
    oval(eye, iris, [0,0,size * .33], [size * .91,size * .88,size * .37]);
    oval(eye, '#201d20', [-size * .06,0,size * .58], [size * .70,size * .74,size * .25]);
    oval(eye, '#fff7e9', [-size * .31,size * .37,size * .78], [size * .23,size * .21,size * .11]);
    oval(eye, '#d8ccba', [size * .37,-size * .29,size * .72], [size * .080,size * .08,size * .05]);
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
  shape(rig, body, [0,.63,-.13], [.276,.268,.60]);
  shape(rig, body, [0,.74,.25], [.220,.285,.29], .42);
  shape(rig, body, [0,.904,.420], [.174,.267,.211], .39);
  for (const side of [-1,1]) for (const front of [true,false]) {
    const z = front ? .319 : -.385, lateral = side * .181;
    const leg = pivot(body,lateral,.528,z);
    const upper = pivot(leg,0,0,0), ankle = pivot(leg,0,0,0), hoof = pivot(leg,0,0,0);
    leg.userData.foot = { upper, lower:ankle, paw:hoof, lateral, forward:z+.03, front, side,
      lengths:[.285,.288], bend:front?-.80:.73, neutral:new THREE.Vector3(0,-.503,.023) };
    adjustFoot(leg, leg.userData.foot.neutral);
    shape(rig, upper, [0,.048,0], [front ? .084 : .111,.230,front ? .089 : .122]);
    shape(rig, ankle, [0,0,0], [.050,.169,.056], 0, .057);
    shape(rig, hoof, [0,.012,.026], [.058,.042,.073], 0, .050);
    rig.legs.push(leg);
  }
  const head = pivot(body,0,.962,.485); rig.head = head;
  shape(rig, head, [0,.113,.100], [.206,.206,.233]);
  shape(rig, head, [0,.029,.282], [.137,.122,.197], .29);
  shape(rig, head, [0,-.003,.406], [.085,.069,.082]);
  oval(head,'#45322b',[0,.009,.469],[.070,.044,.037],{ roughness:.46 });
  eyes(head,.165,.128,.239,'#674632',.054,.88);
  for (const side of [-1,1]) {
    earFor(rig,head,side,[side*.166,.204,.017],[.091,.166,.039],'#b2774d','#c7a48f',-.98);
    if (index % 2 === 0) {
      twig(head,'#745234',[side*.080,.226,.123],[side*.105,.327,.036],.034);
      twig(head,'#b08c64',[side*.105,.323,.037],[side*.126,.414,-.005],.022,true);
      twig(head,'#b08c64',[side*.110,.349,.026],[side*.128,.373,.082],.012,true);
    }
  }
  rig.tail = pivot(body,0,.656,-.649);
  shape(rig,rig.tail,[0,-.049,-.041],[.086,.084,.130],-.28);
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
  eyes(head,.133,.131,.171,'#e7c665',.047,.89);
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
  shape(rig,body,[0,.305,-.203],[.210,.247,.348]);
  shape(rig,body,[0,.334,.116],[.154,.204,.310],.22);
  shape(rig,body,[0,.198,-.478],[.092,.084,.116]);
  const head = pivot(body,0,.418,.215); rig.head = head;
  shape(rig,head,[0,.08,.072],[.156,.156,.197]);
  shape(rig,head,[0,-.016,.211],[.100,.090,.121],.31);
  oval(head,'#564139',[0,-.010,.326],[.046,.030,.027]);
  eyes(head,.128,.083,.178,'#6a4b35',.043,1.0);
  for (const side of [-1,1]) {
    earFor(rig,head,side,[side*.085,.157,.021],[.059,.205,.031],'#977d63','#c7a58e',-.21,'#554a42');
    articulatedLeg(rig,side,[.119,.268,.185],.078,.061);
    articulatedLeg(rig,side,[.147,.258,-.233],.118,.071,true);
  }
  return root;
}

function treeFrog() {
  const root = bodyRig(), rig = root.userData.rig, body = rig.body;
  shape(rig,body,[0,.164,-.112],[.223,.156,.307]);
  const head = pivot(body,0,.158,.084); rig.head = head;
  shape(rig,head,[0,.052,.102],[.220,.125,.242]);
  rig.throat = oval(head,new THREE.MeshLambertMaterial({color:'#e2d393'}),[0,-.043,.162],[.140,.045,.117]);
  rig.frogHinds=[];
  for (const side of [-1,1]) {
    const x = side*.151;
    shape(rig,head,[x,.110,.096],[.084,.080,.075]);
    const eye = pivot(head,x,.160,.167); eye.rotation.y = side*.72;
    oval(eye,'#c99447',[0,0,0],[.070,.061,.047]);
    oval(eye,'#382922',[0,.001,.042],[.054,.023,.015]);
    oval(eye,'#fcf1c8',[-.021,.024,.043],[.016,.013,.009]);
    const arm = pivot(body,side*.155,.126,.130), thigh = pivot(body,side*.160,.117,-.192);
    const shin=pivot(thigh,side*.143,-.015,.061), web=pivot(shin,side*.006,-.063,-.182);
    rig.legs.push(arm,thigh);
    rig.frogHinds.push({thigh,shin,web,arm,side});
    shape(rig,arm,[side*.040,-.038,.035],[.059,.069,.084],-.42,.060);
    shape(rig,arm,[side*.066,-.075,.100],[.046,.043,.063],-.31,.051);
    shape(rig,thigh,[side*.051,.017,-.006],[.107,.114,.178],.20,.075);
    shape(rig,thigh,[side*.118,-.012,.046],[.073,.072,.105],.32,.068);
    shape(rig,shin,[side*.016,-.029,-.075],[.044,.046,.122],-.28,.051);
    shape(rig,web,[side*.012,.002,-.047],[.056,.024,.084],0,.047);
    for(let i=-1;i<=1;i++){
      const toe=[side*(.013+i*.032),-.002,-.133+Math.abs(i)*.019];
      twig(web,'#b2b66b',[side*.012,0,-.029],toe,.010,true);
      oval(web,'#bdbd72',toe,[.014,.008,.014]);
    }
    for (let i=-1;i<=1;i++) {
      const toe=[side*(.072+i*.032),-.088,.175+(1-Math.abs(i))*.026];
      twig(arm,'#a5b159',[side*.062,-.078,.121],toe,.015,true);
      oval(arm,'#c9c477',toe,[.024,.012,.025]);
    }
  }
  rig.limbRest = .19;
  rig.tongue = oval(head,new THREE.MeshLambertMaterial({color:'#d99692'}),[0,-.02,.36],[.034,.022,.20]);
  rig.tongue.visible = false;
  return root;
}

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
  eyes(head,.111,.031,.166,'#6b5943',.034,.93);
  taperedTail(rig, [0,-.009,-.236], [.192,.174,.164,.147,.109], [.171,.139,.109,.073,.042], [-.035,-.027,-.014,0,.009],rump);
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
  shape(rig,head,[0,.061,.087],[.182,.174,.207]);
  shape(rig,head,[0,-.017,.226],[civet?.108:.141,.090,.142],.09);
  oval(head,civet?'#634940':'#5b4038',[0,.009,.350],[.058,.037,.029],{roughness:.47});
  for (const side of [-1,1]) {
    const ear = earFor(rig,head,side,[side*.128,.173,.027],[.070,.088,.039],civet?'#76695f':'#514337',civet?'#aa8e78':'#c2a08a',-.42);
    if (!civet) oval(ear,'#ebdec5',[0,.041,-.036],[.036,.044,.015]);
    articulatedLeg(rig,side,[.147,y-.051,.276],.083,.052);
    articulatedLeg(rig,side,[.153,y-.054,-.326],.103,.061,true);
  }
  eyes(head,.142,.082,.216,civet?'#66533f':'#967b4a',.048,.85);
  const lengths = civet ? [.220,.211,.195,.170,.130] : [.169,.155,.146,.127,.096];
  taperedTail(rig, [0,y+.028,-.501], lengths, [.088,.077,.068,.056,.040], [-.023,-.044,-.027,-.007,.016]);

  return root;
}

function blackBear() {
  const root = bodyRig(), rig = root.userData.rig, body = rig.body;
  shape(rig,body,[0,.625,-.187],[.360,.356,.645]);
  shape(rig,body,[0,.733,.320],[.315,.351,.350],.22);
  shape(rig,body,[0,.659,-.713],[.101,.091,.130]);
  const head = pivot(body,0,.837,.498); rig.head = head;
  shape(rig,head,[0,.120,.087],[.279,.273,.292]);
  shape(rig,head,[0,.030,.311],[.193,.134,.208],.22);
  oval(head,'#2a2727',[0,.057,.490],[.098,.057,.048],{roughness:.47});
  for (const side of [-1,1]) {
    earFor(rig,head,side,[side*.205,.291,.023],[.113,.114,.051],'#363337','#725f54',-.38);
    articulatedLeg(rig,side,[.237,.554,.397],.124,.074);
    articulatedLeg(rig,side,[.252,.465,-.405],.161,.073,true);
  }
  eyes(head,.199,.148,.266,'#724f37',.053,.87);
  rig.limbRest = .76;
  return root;
}

function greenTurtle() {
  const root = bodyRig(), rig = root.userData.rig, body = rig.body;
  shape(rig,body,[0,.221,-.06],[.365,.224,.540],.05);
  shape(rig,body,[0,.133,-.05],[.326,.125,.493],0);
  const head = pivot(body,0,.201,.386); rig.head = head;
  shape(rig,head,[0,.071,.080],[.132,.108,.196],-.11);
  shape(rig,head,[0,.048,.202],[.095,.070,.082]);
  eyes(head,.106,.104,.157,'#534737',.037,.92);
  for (const side of [-1,1]) {
    const front = pivot(body,side*.269,.130,.218), back = pivot(body,side*.202,.110,-.408);
    shape(rig,front,[side*.168,-.030,-.023],[.244,.049,.136],-.10,.057);
    shape(rig,front,[side*.300,-.038,-.062],[.158,.041,.072],0,.061);
    shape(rig,back,[side*.104,-.014,-.079],[.176,.038,.105],0,.052);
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
  oval(body,'#424955',[-.061,.436,.767],[.023,.008,.037]);
  return root;
}

function riverSalmon() {
  const root=bodyRig(), rig=root.userData.rig, body=rig.body;
  shape(rig,body,[0,0,.007],[.136,.181,.442],0,.058);
  shape(rig,body,[0,-.009,-.266],[.106,.128,.247],0,.048);
  const head=pivot(body,0,.010,.283); rig.head=head;
  shape(rig,head,[0,.007,.031],[.111,.127,.218],.15,.060);
  shape(rig,head,[0,-.034,.183],[.071,.066,.102],-.22,.040);
  eyes(head,.101,.044,.108,'#a0905e',.033,1.37);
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

const builders = { deer:muntjac, magpie, salmon:riverSalmon, frog:treeFrog, hare:formosanHare, pangolin, civet:()=>forestCat(true), leopardcat:()=>forestCat(false), bear:blackBear, turtle:greenTurtle, whale:spermWhale };
const coatColors = {
  deer:['#ad7047','#d8af86','#5c4535','#372a26'],
  magpie:['#466a9f','#6588ad','#282b36','#eae8d9'],
  salmon:['#9db7a2','#e1ded0','#365e50','#647258'],
  frog:['#74a64a','#ddce89','#698743','#9abc60'],
  hare:['#9c7e63','#d7bc9e','#655749','#855d48'],
  pangolin:['#987b59','#c2a27c','#523f31','#bca078'],
  civet:['#958672','#c6b195','#51463f','#f3e1bf'],
  leopardcat:['#bb915f','#ebcfa4','#62472e','#f3dfc0'],
  bear:['#3c393c','#514643','#63544a','#eedbb9'],
  turtle:['#77804a','#c5b986','#515838','#aeb173'],
  whale:['#647683','#8c9999','#4a5969','#a2a6aa'],
};

function furPattern(id) {
  const [base,belly,shade,detail] = coatColors[id].map(hex=>new THREE.Color(hex));
  const ease = THREE.MathUtils.smoothstep;
  return ({x,y,z},normal) => {
    const coat = base.clone().lerp(belly,ease(-normal.y,.14,.89)*(id==='bear'?.42:.77));
    const ax = Math.abs(x);
    if (id==='deer') {
      if (y<.43) coat.lerp(shade,(1-ease(y,.06,.40))*.86);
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
      coat.lerp(detail,ease(normal.y,.38,.99)*.54);
      if (z>.27) coat.lerp(shade,(1-ease(Math.abs(y-(.121+ax*ax*.69)),.008,.024))*ease(normal.z,.43,.78)*.65);
    } else if (id==='hare') {
      coat.lerp(shade,(.12+.09*Math.sin(x*56+y*45-z*73))*ease(normal.y,-.55,.74));
    } else if (id==='pangolin') {
      const row = Math.floor(z*8.9), theta = Math.atan2(x,Math.max(.052,y-.14));
      const column = THREE.MathUtils.euclideanModulo(theta*3.55+(row%2)*.49,1)-.5;
      const edge = z*8.9-row-.17-Math.abs(column)**.78*.80;
      const armor = ease(y,.105,.29)*(1-ease(z,.34,.57));
      coat.lerp(shade,(1-ease(Math.abs(edge),.039,.154))*.81*armor);
      coat.lerp(detail,ease(edge,.19,.52)*.47*armor);
    } else if (id==='civet') {
      if (z>.47) {
        coat.lerp(shade,ease(ax,.040,.137)*ease(z,.46,.61)*.92);
        coat.lerp(detail,(1-ease(ax,.027,.063))*ease(z,.47,.66)*ease(normal.z+normal.y*.47,.12,.57));
      }
      if (y<.25) coat.lerp(shade,(1-ease(y,.06,.29))*.84);
      if (z<-.90) coat.lerp(shade,ease(-z,.89,1.37));
    } else if (id==='leopardcat') {
      const theta = Math.atan2(x,y-.43);
      const lane = Math.floor(z*8.2), u = z*8.2-lane-.5;
      const band = THREE.MathUtils.euclideanModulo(theta*2.7+(lane%2 ? .41 : .05),1)-.5;
      if (z<.48 && z>-.66) coat.lerp(shade,(1-ease(Math.hypot(u*1.19,band),.17,.35))*.93*ease(y,.14,.33));
      if (z<-.68) coat.lerp(shade,ease(Math.cos(z*34),.13,.62)*.76);
      if (z>.52) coat.lerp(detail,(1-ease(Math.abs(ax-(.088+(y-.58)*.20)),.012,.044))*ease(z,.53,.66));
    } else if (id==='turtle') {
      const shell = ease(y,.18,.33) * (1-ease(z,.40,.54));
      const angle = Math.atan2(x,z);
      const border = Math.abs(Math.sin(angle * 3.5 + .31)) * ease(Math.hypot(x,z),.13,.36);
      coat.lerp(shade,(1-ease(border,.04,.16))*shell*.68);
      coat.lerp(detail,(1-shell)*ease(y,.13,.36)*.38);
    } else if (id==='whale') {
      coat.lerp(shade,ease(normal.y,-.12,.89)*.22);
      const folds=Math.sin(z*42+x*9+1.7*Math.cos(x*21+z*9)+.9*Math.sin(z*13));
      const wrinkled=(1-ease(z,.21,.48))*ease(Math.abs(x),.061,.18)*ease(normal.y,-.19,.62);
      coat.lerp(detail,ease(folds,.87,1)*wrinkled*.20);
    } else if (id==='bear') {
      const mark = Math.abs(y-(.577+ax*.65));
      coat.lerp(detail,(1-ease(mark,.023,.047))*(1-ease(ax,.25,.286))*ease(z,.43,.59)*ease(normal.z,.24,.55));
      if (z>.766) coat.lerp(shade,ease(z,.77,.98)*(1-ease(y,.92,1.04))*.78);
    }
    return coat;
  };
}

export function animalModel(id, index = 0) {
  const root = builders[id](index);
  root.userData.animal = id;
  root.userData.rig.restHeight = id === 'deer' ? .24 : id === 'bear' ? .18 : .09;
  const size = { deer: 1, magpie: .9, salmon:.91, frog: .83, hare: 1.03, pangolin: .97, civet: .93, leopardcat: .92, bear: 1.23, turtle: 1.50, whale: 5.0 }[id];
  const rig = root.userData.rig;
  const resolution = { salmon:.019, frog: .028, pangolin: .027, bear: .054, turtle: .032, whale:.034 }[id] ?? .043;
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
const gesture = (time, begin, peak, decay, end) => ramp(time,begin,peak)*(1-ramp(time,decay,end));
export const frogKick = cycle => gesture(cycle%1,.015,.25,.42,.88);

function rearBear(rig, amount, reach, time) {
  const angle=-1.26*amount, heel=-.365;
  rig.body.rotation.x=angle;
  rig.body.position.y+=heel*Math.sin(angle);
  rig.body.position.z=heel*(1-Math.cos(angle));
  rig.head.rotation.x=amount*(reach?.38:.64);
  for(const leg of rig.legs) {
    const {front,side,neutral}=leg.userData.foot;
    if(front){
      leg.rotation.x=amount*(reach ? -.35-Math.sin(time*4+side*.7)*.16 : .31);
      leg.rotation.z=side*.19*amount;
      adjustFoot(leg,neutral.clone().multiplyScalar(1-.33*amount));
    }
  }
}

export function poseAnimal(model, behavior, elapsed, pace = 1, distance = 0, alert = 0, look = 0, flightWeight = 1, actionTime = -1, gait = null) {
  const rig = model.userData.rig;
  const animal = model.userData.animal;
  if(animal==='salmon'){
    const stroke=actionTime>=0?actionTime*12.5:elapsed*12.5;
    const power=(behavior==='feed'?1.43:behavior==='station'?.62:1)*pace;
    rig.body.rotation.set(0,Math.sin(stroke)*.022*power,0);
    for(const [i,tail] of rig.tailBones.entries()) tail.rotation.y=Math.sin(stroke-i*.66)*(.14+.068*i)*power;
    for(const {fin,side} of rig.fins) fin.rotation.z=side*(.12+.09*Math.sin(stroke*.54))*power;
    rig.head.rotation.x=behavior==='feed'?.10:0;
    return;
  }
  const resting = behavior === 'rest' ? 1 - alert : 0;
  let rest = resting;
  if (animal === 'civet' || animal === 'pangolin' || animal === 'leopardcat') {
    const delta = Math.max(0, elapsed-(rig.previousBodyTime ?? elapsed));
    rig.restBlend = THREE.MathUtils.lerp(rig.restBlend ?? resting,resting,1-Math.exp(-7*delta));
    rig.previousBodyTime = elapsed;
    rest = rig.restBlend;
  }
  const step = distance * (gait ? 2*Math.PI/gait.stride : 9.4);
  const burrow=behavior==='burrow-walk';
  const stroll = gait || burrow || behavior === 'walk' || behavior === 'stalk';
  const breath = Math.sin(elapsed * 2.4) * .016 * pace;
  rig.body.position.y = -rig.restHeight * rest + (stroll ? Math.abs(Math.sin(step)) * .034 * pace : 0);
  rig.body.position.z = 0;
  rig.body.rotation.set(0, 0, 0);
  if(gait){
    rig.body.rotation.z=Math.sin(step)*(animal==='bear'?.047:.024)*pace;
    rig.body.rotation.x=Math.sin(step*2)*(animal==='hare'?.085:.030)*pace;
  }
  rig.body.scale.set(1, 1 - rest * .15 + breath, 1);
  if (rig.head) {
    rig.headHeight ??= rig.head.position.y;
    rig.head.position.y = rig.headHeight;
  }
  if (rig.head) rig.head.rotation.set(.23 * rest + (stroll ? Math.sin(step * .5) * .069 * pace : 0), animal==='whale'?0:Math.sin(elapsed * 2.4) * .079 * pace, 0);
  const spring = animal === 'hare' || animal === 'frog';
  const stepPatterns = spring ? [0, Math.PI, 0, Math.PI] : [0, Math.PI, Math.PI, 0];
  rig.legs.forEach((leg, i) => {
    const stepSwing = burrow ? .19 : spring ? .51 : animal === 'pangolin' || behavior === 'stalk' ? .21 : .38;
    leg.rotation.set(stroll ? Math.sin(step + stepPatterns[i % 4]) * stepSwing * pace : (i % 2 === 0 ? 1 : -1) * rig.limbRest * rest,0,0);
    const foot=leg.userData.foot;
    if(foot){
      foot.paw.rotation.set(0,0,0);
      adjustFoot(leg,foot.neutral.clone().multiplyScalar(1-rest*.35));
    }
  });
  for (const { ear, angle } of rig.ears) ear.rotation.z = angle * (1 - .38 * alert) + Math.sin(elapsed * 3.5) * .065 * pace;
  if(animal==='hare'){
    for(const {ear} of rig.ears) ear.rotation.x=burrow ? -.93 : 0;
    if(burrow) rig.body.scale.y*=.84;
  }
  if (rig.tail && !rig.tailBones) rig.tail.rotation.y = .44 * rest + Math.sin(elapsed * 2.5) * .15 * pace * (1 - rest);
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
  if (rig.throat) rig.throat.scale.y = behavior === 'call' ? .052 + (.095 + Math.sin(elapsed * 9) * .04) * pace : .048;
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
    rig.shoulders.rotation.x=.76*arch;
    rig.rump.rotation.x=-.64*arch;
    rig.body.position.y+=.162*arch;
    rig.body.scale.z=1-.20*arch;
    if(curl){
      rig.head.rotation.set(.97*tuck,0,0);
      for(const leg of rig.legs){
        const {front,neutral} = leg.userData.foot;
        leg.rotation.x=(front?1.04:-.89)*tuck;
        adjustFoot(leg,neutral.clone().multiplyScalar(1-.54*tuck));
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
      let yaw = Math.sin(elapsed*frequency - along*.84) * sway * ((stroll ? .92 : .40) + along*.38);
      if (animal === 'pangolin') {
        pitch = (behavior === 'dig' ? .012 : -.018) + Math.sin(elapsed*1.34 - along)*.014 + along*.032;
        const wrap=curl ? gesture(actionTime,.57+along*.30,1.21+along*.32,3.23-along*.30,3.97-along*.35) : 0;
        pitch = THREE.MathUtils.lerp(pitch,-[.44,.69,.84,.78,.57][i],wrap);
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
      thigh.rotation.x=.32*drive;
      thigh.rotation.y=side*1.46*drive;
      shin.rotation.x=-.26*drive;
      shin.rotation.y=-side*1.27*drive;
      web.rotation.y=side*.23*drive;
      web.rotation.x=.45*drive;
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
    rig.head.position.z = .386-.14*gesture(actionTime,0,.30,1.08,2.7);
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
  if(behavior==='deer-alert'){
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
}

const leafShape = new THREE.BufferGeometry();
leafShape.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0, -.24,.04,-.37, 0,.085,-.53, 0,0,0, 0,.085,-.53, .24,.04,-.37, -.24,.04,-.37, -.18,.08,-.66, 0,.085,-.53, 0,.085,-.53, -.18,.08,-.66, 0,.04,-1, 0,.085,-.53, 0,.04,-1, .18,.08,-.66, 0,.085,-.53, .18,.08,-.66, .24,.04,-.37], 3));
leafShape.computeVertexNormals();

function leaf(group, color, origin, length, width, angle, droop = 0) {
  const mesh = sculpt(group, leafShape, color, origin, [width, length, length], { side: THREE.DoubleSide });
  mesh.rotation.set(droop, angle, (angle % 1) * .22);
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
  cherry: { colors: ['#658056', '#a54358', '#b84672', '#c86181', '#d47b91'], bark: '#775955', height: 1.39, spread: .86, leaf: .15, form: 'open', flower: ['#b64466', '#c24f72', '#d9718d'] },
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
    for (let i=0;i<7;i++) {
      const angle=i*2.399, radius=.33+random()*.36;
      const x=Math.cos(angle)*radius,z=Math.sin(angle)*radius;
      twig(root,i%2?'#968272':'#a39281',[x,0,z],[x*.76,h*.67,z*.76],.025+random()*.025,true);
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
    twig(root, spec.bark, [t[0] * .6, height * .62, t[2] * .6], [x, height, z], .035 - i * .0018, true);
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
      if (spec.flower && (id === 'cherry' ? j < 8 : j < 3) && i % 3 !== 1) {
        flower(root, spec.flower, pos, id === 'cherry' ? .053 : .034, id === 'cherry');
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
    const visit = object => { if (object.isMesh && !object.isSkinnedMesh && object.material.isMeshStandardMaterial) entries.push(object); };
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
      const opening = { value:0 };
      const material = kind === 'canopy' ? canopyMaterial(opening, false) : finish('#ffffff', { vertexColors:true, side:THREE.DoubleSide });
      const mesh = new THREE.Mesh(geometry, material);
      if (kind === 'canopy') {
        const faded = new THREE.Mesh(geometry, canopyMaterial(opening, true));
        faded.visible = false;
        faded.renderOrder = 8;
        group.userData.canopy = { opening, faded };
        group.add(faded);
      }
      group.add(mesh);
      meshes.forEach(item => item.removeFromParent());
      geometries.forEach(geometry => geometry.dispose());
    }
  }
}

function canopyMaterial(opening, blended) {
  const material = new THREE.MeshStandardMaterial({ vertexColors:true, transparent:blended, depthWrite:!blended, roughness:.83 });
  material.customProgramCacheKey = () => blended ? 'canopy-blend' : 'canopy-solid';
  material.onBeforeCompile = shader => {
    shader.uniforms.canopyOpening = opening;
    shader.vertexShader = 'varying vec2 canopyScreen;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\ncanopyScreen = gl_Position.xy / gl_Position.w;');
    shader.fragmentShader = 'uniform float canopyOpening;\nvarying vec2 canopyScreen;\n' +
      shader.fragmentShader.replace('#include <alphatest_fragment>', `
        vec2 openingPoint = canopyScreen - vec2(0.0, 0.10);
        float edge = length(openingPoint * vec2(0.92, 1.05));
        float window = 1.0 - smoothstep(mix(0.08, 0.66, canopyOpening), mix(0.54, 1.20, canopyOpening), edge);
        float cover = 1.0 - canopyOpening * window;
        // Composite the translucent part once per visible leaf surface, without a dither mask.
        ${blended ? 'if (cover >= .999 || cover <= .002) discard; diffuseColor.a *= cover * cover;' : 'if (cover < .999) discard;'}
        #include <alphatest_fragment>`);
  };
  return material;
}
