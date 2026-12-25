import * as THREE from 'three';
import { getAnimal } from './data.js';
import { SEA_LEVEL } from './landscape.js';
import { cruiseWhale, currentBend, insideWhaleCurrent, swimStep, whaleBreath, whaleCurrent, whaleSurfacePose, whaleWake } from './marine.js';
import { animalModel, batchSculpture, oval, poseAnimal, randomFrom, stone, twig } from './models.js';
import { approachMagpie, bodyRoom, directVisit, roamingPose, squabble } from './roaming.js';
import { attachBodyColliders, readBody, rememberPose, restorePose } from './collision.js';
import { goAround, prepareSalmon, salmonMotion } from './river.js';
import { paintHatchling } from './glb-animals.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const TAU = Math.PI * 2;
const range = (random, low, high) => lerp(low, high, random());
const eased = t => smoothstep(t, 0, 1);
const vector = (x, y, z) => new THREE.Vector3(x, y, z);

const routines = {
  pangolin: [{ type:'ants', wait:[10,19], grow:[43,73], repeat:[36,68] }, { type:'den', wait:[14,26], repeat:[25,46] }],
  hare: [{ type:'den', wait:[13,26], repeat:[27,45] }],
  civet: [{ type:'fruit-tree', wait:[13,22], grow:[10,20], repeat:[28,53] }],
  leopardcat: [{ type:'mouse', wait:[16,31], repeat:[33,60] }],
  bear: [{ type:'hive', wait:[20,34], grow:[11,23], repeat:[36,65] }, { type:'summit', wait:[17,32], repeat:[50,104] }],
};

function termiteMound(random) {
  const mound = new THREE.Group();
  for (const [x,y,z,sx,sy,sz] of [[0,.16,0,.54,.23,.49],[-.22,.24,.04,.29,.30,.27],[.21,.25,-.09,.28,.29,.26],
    [.055,.35,.09,.24,.27,.25],[-.01,.42,-.17,.21,.23,.18]]) {
    const lump = stone(mound, ['#aa8663','#bc9872','#997758'][Math.floor(random()*3)], [x,y,z], [sx,sy,sz]);
    lump.rotation.y = random()*TAU;
  }
  for (let i=0;i<8;i++) {
    const a = i*2.399;
    oval(mound,'#6a5140',[Math.cos(a)*.345,.257+(i%3)*.075,Math.sin(a)*.331],[.039,.027,.029]);
  }
  batchSculpture(mound);
  return mound;
}

function fieldMouse() {
  const mouse = new THREE.Group();
  oval(mouse,'#807361',[0,.14,-.045],[.113,.13,.199]);
  oval(mouse,'#998773',[0,.15,.137],[.083,.084,.11]);
  for(const side of [-1,1]){
    oval(mouse,'#907c70',[side*.058,.224,.100],[.041,.057,.026]);
    oval(mouse,'#463b32',[side*.071,.173,.178],[.016,.02,.018]);
  }
  twig(mouse,'#9c766d',[0,.091,-.202],[-.105,.053,-.304],.022,true);
  twig(mouse,'#a48177',[-.103,.053,-.304],[-.158,.072,-.367],.016,true);
  batchSculpture(mouse);
  return mouse;
}

function mealProp(type) {
  const food = new THREE.Group();
  if(type==='hive'){
    for(let i=0;i<5;i++) {
      const size=[.105,.178,.217,.166,.112][i];
      oval(food,['#b28144','#ddb569','#e9c779'][i%3],[0,-i*.088,0],[size,.068,size*.84]);
    }
    oval(food,'#775333',[.084,-.265,.130],[.053,.034,.021]);
  } else {
    for(const [i,[x,y,z]] of [[0,0,0],[.091,.013,.038],[-.081,.021,.043],[.038,.069,-.05]].entries()){
      oval(food,['#aa7061','#b67c57','#a75854','#94824a'][i],[x,y,z],[.072,.068,.064]);
    }
  }
  batchSculpture(food);
  return food;
}

function insect() {
  const bug = new THREE.Group();
  oval(bug,'#5b4742',[0,0,0],[.08,.047,.10]);
  bug.userData.wings=[];
  for(const side of [-1,1]){
    const wing = oval(bug,'#ead7ae',[side*.093,.035,0],[.108,.020,.051]);
    bug.userData.wings.push(wing);
  }
  return bug;
}

const pointAt = (site, y = 0) => vector(site.x, y, site.z);
const across = (from, to) => vector(to.x-from.x,0,to.z-from.z).normalize();
const pose = (point, heading, behavior, extra = {}) => ({ point, heading, behavior, distance:0, ...extra });
const lineRoute = (from,to) => {
  const curve=new THREE.LineCurve3(vector(from.x,0,from.z),vector(to.x,0,to.z));
  return { curve, length:Math.max(.001,curve.getLength()) };
};

export class IslandWildlife {
  constructor(scene) {
    this.scene = scene;
    this.age = 0;
    this.regions = new Map();
    this.guests = [];
    this.nextQuarrel = 15;
  }

  prepare(resident) {
    const { id, track, index } = resident;
    if(id==='salmon') prepareSalmon(resident);
    if(id==='frog'){
      const sites=track.space.interest.filter(site=>site.kind==='frog-perch');
      if(!sites.length) return;
      const site=sites[index%sites.length];
      const bug=insect();
      bug.visible=false;
      this.scene.world.add(bug);
      const splash = new THREE.Mesh(new THREE.RingGeometry(.90,1,32),
        new THREE.MeshBasicMaterial({color:'#e1f8e9',transparent:true,opacity:.52,side:THREE.DoubleSide,depthWrite:false}));
      splash.rotation.x=-Math.PI/2;
      splash.position.copy(this.worldPoint(resident.area,vector(...site.water).add(vector(0,.120,0))));
      splash.visible=false;
      this.scene.world.add(splash);
      resident.waterside={site,bug,splash,clock:0,next:7+index*3,visit:0,action:null};
      this.reseatFrog(resident,site);
    }
    if(id==='turtle'||id==='whale'){
      const whale=id==='whale';
      const lane=[-16,-8,0,8,16][index];
      const origin = whale ? vector([-5,6,-5,6,-5][index]+currentBend(lane),0,lane)
        : vector([-11,8,0,15,-15][index],0,this.shore(resident.area,0).tide+[10,17,26,9,20][index]);
      const direction=track.random()*TAU;
      resident.ocean={clock:0,next:18+index*7+track.random()*9,point:origin,heading:vector(Math.sin(direction),0,Math.cos(direction)),
        random:track.random,distance:0,course:null,action:null,speed:(whale?1.84:1.23)+track.random()*.39};
      if(whale){
        const breath=whaleBreath(this.scene.motionSeed+index*781);
        resident.model.add(breath.plume);
        resident.ocean.breath=breath;
        const wake=whaleWake();
        this.scene.world.add(wake.group);
        resident.ocean.wake=wake;
      }
      this.marineMotion(resident,0,this.scene.time);
      track.needsPlacement=false;
    }
  }

  reseatFrog(resident,site) {
    const {track,waterside}=resident;
    waterside.site=site;
    waterside.action=null;
    waterside.lastStroke=null;
    waterside.bug.visible=false;
    waterside.next=Math.max(waterside.next,waterside.clock+3.5);
    track.point.copy(pointAt(site,site.y));
    track.heading.set(Math.sin(site.yaw),0,Math.cos(site.yaw));
    track.needsPlacement=false;
  }

  motionCheckpoint({visit,ocean,waterside,river}) {
    if(river) return { phase:river.phase };
    if(ocean) return { position:ocean.point.clone(), heading:ocean.heading.clone(), distance:ocean.distance, turn:ocean.turnRate, speed:ocean.swimSpeed };
    if(waterside) return { clock:waterside.clock, action:waterside.action, stroke:waterside.lastStroke };
    return visit ? {visit,clock:visit.clock} : null;
  }

  rejectMotion(resident,before,delta) {
    resident.blockedTime=(resident.blockedTime??0)+delta;
    const {ocean,waterside,visit,river}=resident;
    if(river){
      river.phase=before.phase;
      goAround(river);
      return;
    }
    if(ocean){
      ocean.point.copy(before.position); ocean.heading.copy(before.heading);
      ocean.distance=before.distance;
      ocean.course=null;
      if(resident.id==='whale'){
        ocean.turnRate=before.turn??0;
        ocean.swimSpeed=(before.speed??ocean.speed)*Math.exp(-delta*3);
        ocean.planTime=0;
        ocean.destination=null;
      }
      if(ocean.action && resident.id==='turtle') ocean.action.at+=delta;
      return;
    }
    if(waterside){
      waterside.clock=before.clock;
      waterside.lastStroke=before.stroke;
      if(waterside.action?.kind==='jump' && resident.blockedTime>.75){
        if(before.action && before.clock-before.action.at>.04) waterside.action.reverse=true;
        else {waterside.action=null;waterside.next=waterside.clock+6;}
      }
      return;
    }
    if(visit?.from && before?.visit===visit){
      visit.clock=before.clock;
      if(resident.blockedTime>.62) visit.reverse=true;
    }
  }

  region(known) {
    const id = known.terrain.animal;
    if (!routines[id]) return null;
    if (!this.regions.has(known.terrain.id)) {
      const random=randomFrom(this.scene.motionSeed+known.terrain.seed*3171);
      const events=routines[id].map(config=>({config,random,due:this.age+range(random,...config.wait),site:null,prop:null,active:null}));
      this.regions.set(known.terrain.id,events);
    }
    return this.regions.get(known.terrain.id);
  }

  react(resident) {
    if(resident.river) resident.river.dartAt=resident.river.clock;
    if(resident.waterside){
      const river=resident.waterside;
      if(!river.action || river.action.kind!=='jump'){
        river.bug.visible=false;
        river.action={kind:'jump',at:river.clock};
      }
    }
    if(resident.ocean){
      const ocean=resident.ocean;
      ocean.startledAt=ocean.clock;
      if(!ocean.action){
        ocean.course=null;
        if(resident.id==='whale') ocean.surpriseBreath=ocean.clock;
      }
    }
  }

  siteFor(known,event) {
    const { type } = event.config;
    if(type==='ants'||type==='mouse'){
      const population=[...this.scene.residents.values()].filter(resident=>resident.area===known);
      const nodes=known.space.nodes.filter(({point}) => population.every(resident=>resident.track.point.distanceToSquared(point)>5.3));
      if (!nodes.length) return null;
      const point=nodes[Math.floor(event.random()*nodes.length)].point;
      return { kind:type,x:point.x,z:point.z,rx:type==='ants'?.48:.16,rz:type==='ants'?.48:.16 };
    }
    if(type==='summit'){
      const {terrain}=known;
      const highGround=known.space.nodes.filter(({point})=>point.z<-terrain.rz*.22 && this.height(known,point.x,point.z)>6.4);
      const chosen=highGround[Math.floor(event.random()*highGround.length)]?.point;
      return chosen && {kind:type,rx:0,rz:0,x:chosen.x,z:chosen.z};
    }
    const candidates=known.space.interest.filter(site=>site.kind===type && site!==event.lastSite);
    if(!candidates.length) return null;
    return candidates[Math.floor(event.random()*candidates.length)];
  }

  advance(delta) {
    this.age += delta;
    const world=this.scene;
    for(const known of world.scenery.values()){
      for(const event of this.region(known)??[]){
        const {type,grow}=event.config;
        if (event.active) continue;
        if (event.site && !known.space.marine && ['ants','mouse'].includes(type) && !known.space.clear(event.site.x,event.site.z)){
          event.site=null;
          if (event.prop) event.prop.visible=false;
        }
        if(this.age<event.due || (event.site&&!grow)) continue;
        if(!event.site){
          event.site=this.siteFor(known,event);
          if(!event.site){event.due=this.age+3;continue;}
          event.createdAt=this.age;
          event.readyAt=this.age+(grow?range(event.random,...grow):0);
          if(!event.prop&&['ants','mouse','fruit-tree','hive'].includes(type)){
            event.prop=type==='ants'?termiteMound(event.random):type==='mouse'?fieldMouse():mealProp(type);
            attachBodyColliders(event.prop);
            event.actor={model:event.prop,event};
            world.world.add(event.prop);
          }
        }
        if(event.prop) {
          const {terrain}=known,{site}=event;
          const atTree=type==='hive'||type==='fruit-tree';
          const x=terrain.x+(atTree?site.fruitX:site.x),z=terrain.z+(atTree?site.fruitZ:site.z);
          event.prop.position.set(x,atTree?site.top:world.landUnder(x,z)+.035,z);
          const progress=grow?smoothstep(this.age,event.createdAt,event.readyAt):1;
          event.prop.scale.setScalar(.17+progress*.83);
          event.prop.visible=true;
          if(type==='mouse') event.prop.rotation.y=Math.cos(this.age*1.1)*1.4;
        }
      }
    }
    if(this.age>=this.nextQuarrel) {
      const all=[...world.residents.values()].filter(bird=>bird.id==='magpie'&&bird.model.visible);
      const birds=all.filter(bird=>!bird.track.phase?.route);
      const first=birds[0],other=birds[1];
      const together=other&&first.track.point.distanceTo(other.track.point)<12.5;
      if(together&&squabble(first.track,other.track,3.25)&&squabble(other.track,first.track,3.9)){
        this.nextQuarrel=this.age+36+first.track.random()*34;
      } else {
        if(other&&!together) approachMagpie(other.track,first.track,point=>all.every(bird=>
          bird===other||bodyRoom(point,1.37,bird.track.phase?.destination??bird.track.point,1.37)));
        this.nextQuarrel=this.age+4.5;
      }
    }
    this.updateHatchlings();
  }

  blocks(resident, point) {
    return (this.regions.get(resident.area.terrain.id)??[]).some(event=>{
      const feeding=event.active===resident && resident.visit?.from;
      if(feeding || event.config.type!=='ants'||!event.site||!event.prop?.visible||event.prop.scale.x<.50) return false;
      return Math.hypot(point.x-event.site.x,point.z-event.site.z)<resident.track.space.profile.clearance+.52;
    });
  }

  visibleProps() {
    return [...this.regions.values()].flatMap(events=>events.filter(event=>event.prop?.visible).map(event=>event.actor));
  }

  startVisit(resident, event, room) {
    const { site, config } = event, {track}=resident;
    const kind=config.type;
    const atFront=kind==='den'||kind==='fruit-tree'||kind==='hive';
    const bearing=atFront?Math.PI/2:Math.atan2(track.point.z-site.z,track.point.x-site.x);
    const offset=track.space.profile.clearance+(kind==='summit'?0:kind==='ants'?.79:kind==='mouse'?1.04:.44);
    for(const turn of (kind==='den'?[0]:atFront?[0,-.49,.49]:[0,-.64,.64,Math.PI])){
      const angle=bearing+turn;
      const target={x:site.x+Math.cos(angle)*(site.rx+offset),z:site.z+Math.sin(angle)*(site.rz+offset)};
      if(kind==='summit'){target.x=site.x;target.z=site.z;}
      const phase=directVisit(track,target,{room,speed:kind==='mouse'?.50:track.space.profile.speed*1.25,
        pose:kind==='mouse'?'stalk':'walk',exact:atFront});
      if(!phase) continue;
      const visit={ phase,event,clock:0,climb:kind==='hive'?track.random()>.64:kind==='fruit-tree'&&track.random()>.36 };
      event.active=resident;
      resident.visit=visit;
      return true;
    }
    event.due=this.age+3.7;
    if(['den','fruit-tree','hive','summit'].includes(kind)){
      event.lastSite=site;
      event.site=null;
      if(event.prop)event.prop.visible=false;
    }
    return false;
  }

  releaseVisit(resident, completed) {
    const { event }=resident.visit;
    event.active=null;
    resident.visit=null;
    resident.track.phase=null;
    if(completed){
      event.site=null;
      if(event.prop) event.prop.visible=false;
      event.due=this.age+range(event.random,...event.config.repeat);
    } else {
      event.due=this.age+3.7;
      if(['den','fruit-tree','hive','summit'].includes(event.config.type)){
        event.lastSite=event.site;
        event.site=null;
        if(event.prop)event.prop.visible=false;
      }
    }
  }

  groundMotion(resident, delta, room) {
    const {track,area}=resident;
    if(!resident.visit){
      for(const event of this.region(area)??[]){
        if(event.active||!event.site||this.age<event.due||this.age<event.readyAt) continue;
        if(this.startVisit(resident,event,room)) break;
      }
      if(!resident.visit) return null;
    }
    const visit=resident.visit,{event,phase}=visit,{site,config,prop}=event;
    const kind=config.type;
    if(!visit.from&&track.phase!==phase){
      this.releaseVisit(resident,false);
      return null;
    }
    if(!visit.from&&phase.remaining>1e-6) return roamingPose(track,delta,this.scene.time,room);
    if(!visit.from){
      visit.from=track.point.clone();
      visit.from.y=this.height(area,visit.from.x,visit.from.z);
      visit.face=across(visit.from,site);
    }
    if(visit.reverse && visit.clock<=delta){this.releaseVisit(resident,false);return null;}
    visit.clock+=visit.reverse?-delta:delta;
    const t=visit.clock,start=visit.from,face=visit.face;
    if(kind==='summit'){
      if(t>6){this.releaseVisit(resident,true);return null;}
      return pose(start,face,'stand',{absolute:true,actionTime:t});
    }
    if(kind==='den') return this.denMotion(resident,visit,t,room);
    if(kind==='hive'||kind==='fruit-tree') return this.treeMotion(resident,visit,t,room);
    if (kind==='ants'){
      if(t>10.4){this.releaseVisit(resident,true);return null;}
      const reach=Math.max(0,Math.hypot(site.x-start.x,site.z-start.z)-.79);
      const close=eased(t/1.8)*eased((10.4-t)/1.15);
      const point=start.clone().addScaledVector(face,reach*close);
      point.y=this.height(area,point.x,point.z);
      const size=clamp(1.23-t*.116,.11,1);
      prop.scale.set(size,.73*size+.27,size);
      if(!room(point)) return pose(start,face,'watch',{absolute:true});
      const destination=start.clone().addScaledVector(face,reach);
      visit.outward??=lineRoute(start,destination);
      visit.inward??=lineRoute(destination,start);
      const retreat=t>9.17, digging=t>=1.8&&!retreat;
      return pose(point,retreat?face.clone().negate():face,digging?'dig':'walk',{
        absolute:true,distance:reach*(retreat?1-close:close),route:retreat?visit.inward:visit.outward,
      });
    }
    return this.mouseMotion(resident,visit,t,room);
  }

  mouseMotion(resident,visit,t,room) {
    const {track,area}=resident;
    const {event,from,face}=visit,{site,prop}=event;
    if(!visit.escape){
      const mouse=pointAt(site);
      for(const turn of [0,-.52,.52,-1.13,1.13,-1.75,1.75]){
        const direction=face.clone().applyAxisAngle(vector(0,1,0),turn);
        for(const length of [4.3,3.3,2.55]){
          const end=mouse.clone().addScaledVector(direction,length);
          const catchAt=end.clone().addScaledVector(direction,-.69);
          if(!track.space.clear(end.x,end.z) || !track.space.clear(catchAt.x,catchAt.z) ||
            !track.space.segmentClear(mouse,end) || !track.space.segmentClear(from,catchAt) || !room(catchAt)) continue;
          visit.escape={mouse,end,catchAt,route:lineRoute(from,catchAt)};
          break;
        }
        if(visit.escape) break;
      }
      if(!visit.escape){ this.releaseVisit(resident,true); return null; }
    }
    const {mouse,end,catchAt,route}=visit.escape;
    if(t>=9.9){
      track.point.set(catchAt.x,0,catchAt.z);
      this.releaseVisit(resident,true);
      return null;
    }
    const run=clamp((t-.43)/4.24,0,1);
    const stride=clamp((t-1.0)/3.65,0,1);
    const leap=clamp((t-3.91)/.76,0,1);
    const progress=stride<1 ? stride*(.48+.52*stride) : 1;
    const cat=from.clone().lerp(catchAt,progress);
    const direction=across(from,catchAt);
    const ground=this.height(area,cat.x,cat.z);
    cat.y=ground;
    if(!room(cat)){
      track.point.copy(visit.lastPoint??from); track.point.y=0;
      this.releaseVisit(resident,true);
      return null;
    }
    visit.lastPoint=cat.clone();
    const leapHeight=Math.sin(leap*Math.PI)*.51;
    cat.y=ground+leapHeight;
    const escaped=mouse.clone().lerp(end,run);
    const mouseDirection=across(mouse,end);
    const ripple=Math.sin(t*9.0)*.12*Math.sin(run*Math.PI);
    escaped.x+=ripple*mouseDirection.z; escaped.z-=ripple*mouseDirection.x;
    escaped.y=this.height(area,escaped.x,escaped.z)+.050+Math.abs(Math.sin(t*23))*.072*Math.sin(run*Math.PI);
    prop.position.copy(this.worldPoint(area,escaped));
    prop.rotation.y=Math.atan2(mouseDirection.x,mouseDirection.z)+ripple*2.8;
    prop.visible=t<4.80;
    const caught=t>=4.67;
    const stance=t<1.0?'stalk':t<3.91?'chase':!caught?'pounce':'hunt';
    return pose(cat,direction,caught?'hunt':stance==='stalk'?'stalk':'watch',{absolute:true,pose:stance,route,distance:progress*route.length});
  }

  denMotion(resident, visit, t, room) {
    const { event,from,face }=visit,{site}=event;
    if(t>12.8){this.releaseVisit(resident,true);return null;}
    const pangolin=resident.id==='pangolin';
    const entrance=vector(site.x,0,site.z+1.12*site.size), inner=vector(site.x,0,site.z-1.10*site.size);
    const scratching=t>=1.65 && t<3.4;
    const inward=eased((t-3.4)/2.55);
    const exit=eased((t-8.0)/2.75), back=eased((t-10.75)/1.9);
    const point=t<1.65?from.clone().lerp(entrance,eased(t/1.65))
      :t<8.0?entrance.clone().lerp(inner,inward)
      :t<10.75?inner.clone().lerp(entrance,exit)
      :entrance.clone().lerp(from,back);
    point.y=this.height(resident.area,point.x,point.z);
    if(!room(point)) return pose(from,face,'watch',{absolute:true});
    const direction=t<1.65?across(from,entrance):t>11.55?across(entrance,from):vector(0,0,-1);
    const distance=t<1.65?from.distanceTo(point):entrance.distanceTo(inner)*(t<8?inward:exit);
    return pose(point,direction,pangolin?'den':'shelter',{
      absolute:true,hidden:t>5.88&&t<8.12,
      pose:scratching?'scratch':'burrow-walk',distance,
    });
  }

  treeMotion(resident, visit, t, room) {
    const {event,from,face,climb}=visit,{site,prop,config}=event;
    const bear=config.type==='hive', stand=bear&&!climb;
    const drop=climb?3.25:stand?3.75:2.68, eat=drop+(climb?3.1:1.32);
    const duration=eat+6.0;
    if(t>duration){this.releaseVisit(resident,true);return null;}
    const rise=climb?(t<drop?eased(t/drop):1-eased((t-drop)/2.65)):0;
    const end=vector(site.x,site.top-(bear?.64:.25),site.fruitZ+(bear?.79:.53));
    const point=from.clone().lerp(end,rise);
    const foodZ=site.fruitZ+.38,ground=this.height(resident.area,site.fruitX,foodZ)+.15;
    const fall=clamp((t-drop)/1.2,0,1);
    const wobble=stand ? Math.sin(t*16)*.10*smoothstep(t,1.8,2.9)*(1-fall) : 0;
    prop.position.copy(this.worldPoint(resident.area,vector(site.fruitX+.24*fall+wobble,lerp(site.top,ground,fall*fall),lerp(site.fruitZ,foodZ,fall))));
    prop.rotation.z=fall*.60+wobble;
    const feeding=t>=eat&&t<eat+4.75;
    const settle=eased((t-eat)/.86)*(1-eased((t-eat-4.70)/.88));
    if(settle){
      const toward=vector(site.fruitX+.24,0,foodZ);
      const step=across(point,toward);
      const distance=Math.max(0,Math.min(.44,Math.hypot(point.x-toward.x,point.z-toward.z)-(bear?.91:.70)));
      const next=point.clone().addScaledVector(step,distance*settle);
      if(room(next)) point.copy(next);
      point.y=this.height(resident.area,point.x,point.z);
      prop.scale.setScalar(lerp(1,.22,eased((t-eat)/4.7)));
    }
    if(!room(point)) return pose(from,face,'watch',{absolute:true});
    const view=feeding?across(point,{x:site.fruitX+.24,z:foodZ}):face;
    return pose(point,view,feeding?(bear?'honey':'fruit'):'watch',{
      absolute:true,pose:rise>.035?'climb':feeding?(bear?'honey':'fruit'):stand&&t<3.75?'grab':'watch',
      pitch:rise>.035?-.94*eased(rise*2.65):0,actionTime:t-.25,
    });
  }

  height(known,x,z) { return this.scene.landUnder(known.terrain.x+x,known.terrain.z+z); }

  worldPoint(known,point) { return point.clone().add(vector(known.terrain.x,0,known.terrain.z)); }

  frogMotion(resident, delta, light, room) {
    const river=resident.waterside,{site,bug,splash}=river;
    river.clock+=delta;
    if(river.action?.reverse){
      river.action.at+=2*delta;
      if(river.clock<=river.action.at){river.action=null;river.next=river.clock+6.0;}
    }
    if(!river.action&&river.clock>=river.next){
      const choice=river.visit++%4;
      river.action={kind:choice===1?'jump':choice===3&&light!=='day'?'call':'insect',at:river.clock};
    }
    const t=river.action?river.clock-river.action.at:0;
    const branch=pointAt(site,site.y),pool=vector(...site.water);
    const heading=vector(Math.sin(site.yaw),0,Math.cos(site.yaw));
    let current=pose(branch,heading,river.clock%15>10?'rest':'walk',{absolute:true,pose:'watch'});
    splash.visible=false;
    if(river.action?.kind==='jump'){
      const outward=t<1, returning=t>=4.87;
      const target=pointAt(site,site.y), waterY=pool.y+.109;
      const cycle=Math.max(0,(t-1)*1.035);
      const stroke=cycle%1;
      if(outward||returning){
        const p=clamp(outward?t:(t-4.87)/1.28,0,1);
        const glide=outward?eased(p):1-eased(p);
        branch.lerp(pool,glide);
        branch.y+=Math.sin(p*Math.PI)*(outward?.53:.94);
        if(returning) heading.negate();
        current=pose(branch,heading,'splash',{absolute:true,pose:'jump',actionTime:p});
      }else{
        if(!river.action.swim){
          const forward=heading.clone().normalize(), side=vector(forward.z,0,-forward.x).multiplyScalar(resident.index%2?-.86:1.0);
          const first=pool.clone().addScaledVector(forward,1.27).addScaledVector(side,.41);
          const last=pool.clone().addScaledVector(forward,.69).addScaledVector(side,.93);
          river.action.swim=new THREE.CatmullRomCurve3([pool.clone(),first,last,pool.clone()]);
        }
        const path=river.action.swim;
        const p=clamp((Math.floor(cycle)+.74*smoothstep(stroke,0,.39)+.26*stroke)/4.05,0,1);
        const position=path.getPointAt(p);
        position.y=pool.y+.027+.027*Math.sin(stroke*Math.PI*2);
        const course=path.getTangentAt(p);
        current=pose(position,course,'splash',{absolute:true,pose:'frog-swim',actionTime:cycle,pitch:.035*Math.sin(stroke*Math.PI*2)});
      }
      if(room(current.point)){
        river.lastStroke=current;
      }else{
        river.action.at+=delta;
        current=river.lastStroke??pose(target,heading,'walk',{absolute:true,pose:'watch'});
      }
      if(t>=.90 && t<4.87){
        const wake=t<1.36?(t-.9)/.46:stroke;
        splash.visible=true;
        splash.position.copy(this.worldPoint(resident.area,vector(current.point.x,waterY,current.point.z)));
        splash.scale.setScalar(.16+wake*(t<1.36?.65:.24));
        splash.material.opacity=(1-wake)*.42;
      }
      if(t>=6.15){river.action=null;river.next=river.clock+9+resident.index;river.lastStroke=null;}
    }else if(river.action?.kind==='insect'){
      const eating=t>2.9&&t<6.25;
      bug.visible=t<5.55;
      if(bug.visible){
        const reach=t<2.9?lerp(1.50,.58,eased(t/2.9)):.52+Math.sin(t*9)*.145;
        const point=branch.clone().addScaledVector(heading,reach);
        point.y+=.16+Math.sin(t*5)*.088;
        bug.position.copy(this.worldPoint(resident.area,point));
        bug.rotation.y=t*2.7;
        bug.userData.wings.forEach((wing,i)=>{wing.rotation.z=Math.sin(t*61+i)*.61;});
      }
      if(eating) current=pose(branch,heading,'insect',{absolute:true});
      if(t>=6.30){river.action=null;river.next=river.clock+8+resident.index;}
    }else if(river.action?.kind==='call'){
      current=pose(branch,heading,'call',{absolute:true});
      if(t>6.0){river.action=null;river.next=river.clock+8.2;}
    }
    resident.track.point.copy(current.point);
    resident.track.heading.copy(current.heading);
    return current;
  }

  shore(known, x) {
    const {terrain}=known;
    known.shoreline ??= new Map();
    const key=terrain.stage+':'+x;
    if(known.shoreline.has(key)) return known.shoreline.get(key);
    const rim=terrain.rz+7;
    let tide=rim,dry=rim;
    for(let z=rim;z>0;z-=.24) {
      const y=this.scene.surface.target(terrain.x+x,terrain.z+z);
      if(tide===rim&&y>SEA_LEVEL+.015) tide=z;
      if(y>.39){dry=z;break;}
    }
    const coast={ tide,dry:Math.min(tide-1.9,dry) };
    known.shoreline.set(key,coast);
    return coast;
  }

  marineMotion(resident, delta, light, room = () => true) {
    const {ocean,track,area,index,id}=resident;
    ocean.clock+=delta;
    const t=ocean.clock, whale=id==='whale';
    const current=whale?whaleCurrent(this.scene.state?.habitats[area.terrain.id]?.level):null;
    const depth=whale?SEA_LEVEL-1.18:SEA_LEVEL-.205;
    const coast=whale?null:this.shore(area,0);
    const radius=whale?3.1:1.0;
    const safe = point => (!whale || insideWhaleCurrent(point.x,point.z,current)) &&
      [[0,0],[radius,0],[-radius,0],[0,radius],[0,-radius]].every(([dx,dz])=>
        this.scene.surface.target(area.terrain.x+point.x+dx,area.terrain.z+point.z+dz)<SEA_LEVEL-(whale?.42:.15));
    const place = () => {
      if(!whale) return vector(range(ocean.random,-20,20),0,coast.tide+range(ocean.random,4,35));
      const theta=ocean.random()*TAU,r=Math.sqrt(ocean.random())*.72;
      const z=Math.sin(theta)*current.length*r;
      return vector(Math.cos(theta)*current.width*r+currentBend(z),0,z);
    };
    const caution=clamp(1-(t-(ocean.startledAt??-30))/2.8,0,1);
    const hasRoom=point=>room(vector(point.x,depth,point.z));
    if(whale) cruiseWhale(ocean,delta,ocean.speed*(1+.12*caution)*(.96+.09*Math.sin(t*1.12+index)),place,safe,hasRoom);
    else if(!ocean.action) swimStep(ocean,delta,ocean.speed*(1+.42*caution),place,safe,hasRoom);
    const point=vector(ocean.point.x,depth,ocean.point.z);
    let motion;
    if(whale){
      if(t>=ocean.next&&!ocean.action) ocean.action={at:t};
      const elapsed=ocean.action?t-ocean.action.at:-12;
      const {y,pitch,showFlukes,hidden}=whaleSurfacePose(elapsed,t+index);
      point.y=y;
      const puffAt=elapsed>=3.93?3.93:elapsed>=2.16?2.16:.38;
      if(ocean.surpriseBreath!=null && t-ocean.surpriseBreath>1.34) ocean.surpriseBreath=null;
      const breath=ocean.surpriseBreath!=null && !hidden&&!showFlukes ? t-ocean.surpriseBreath : elapsed-puffAt;
      const unit=this.scene.height/this.scene.span;
      ocean.breath.update(breath,(Number.isFinite(unit)?unit:23)*resident.size*(this.scene.renderer?.getPixelRatio()??1),this.scene.state?.settings.reducedMotion);
      ocean.wake.update(area.terrain.x+point.x,area.terrain.z+point.z,ocean.heading,t,clamp((y-SEA_LEVEL+1.95)/.74,0,1));
      motion=pose(point,ocean.heading,showFlukes?'dive':ocean.breath.plume.visible?'blow':'swim',{
        absolute:true,pose:showFlukes?'dive':'swim',hidden,pitch,roll:-.46*(ocean.turnRate??0),sea:true,distance:ocean.distance,actionTime:elapsed,
      });
      if(elapsed>32){
        ocean.action=null;
        ocean.next=t+range(ocean.random,19,43);
      }
    }else{
      point.y+=Math.sin(t*2.4+index*.9)*.027-.075*caution;
      motion=pose(point,ocean.heading,'swim',{absolute:true,sea:true,distance:ocean.distance,actionTime:t-(ocean.startledAt??-30),pitch:-.07*Math.sin(t*.64)});
      if(!ocean.action&&index===0&&t>=ocean.next&&light!=='day'&&!this.nest){
        const x=range(ocean.random,-4.8,4.8);
        const {tide,dry}=this.shore(area,x);
        const beach=vector(x,0,dry-.42);
        const wait=vector(x,0,tide+4.1);
        if(safe(wait)) ocean.action={ at:t,from:ocean.point.clone(),wait,beach,laid:false,distance:0,heading:ocean.heading.clone() };
        else ocean.next=t+8;
      }
      const action=ocean.action;
      if(action){
        const n=t-action.at, entering=n<20.8, stay=n>=20.8&&n<31.8;
        const {from,wait,beach}=action;
        if(n<8.8) point.copy(from).lerp(wait,eased(n/8.8));
        else if(entering) point.copy(wait).lerp(beach,eased((n-8.8)/12));
        else if(stay) point.copy(beach);
        else point.copy(beach).lerp(wait,eased((n-31.8)/13.2));
        const ground=this.height(area,point.x,point.z), onSand=ground>SEA_LEVEL+.03;
        point.y=Math.max(depth,ground+.035);
        const direction=n<8.8?across(from,wait):entering||stay?across(wait,beach):across(beach,wait);
        action.heading.lerp(direction,Math.min(1,delta*3.3)).normalize();
        if(!room(point) && !stay){
          action.at+=delta;
          point.copy(track.point);
        }
        action.distance+=Math.hypot(point.x-track.point.x,point.z-track.point.z);
        motion=pose(point,action.heading,stay?'nest':'swim',{absolute:true,pose:onSand?(stay?'nest':'walk'):'swim',
          sea:!onSand,distance:action.distance});
        if(n>=28.6&&!action.laid){
          action.laid=true;
          this.layNest(area,beach);
        }
        if(n>=45){
          ocean.point.copy(wait); ocean.heading.copy(action.heading);
          ocean.course=null; ocean.action=null;
          ocean.next=t+range(track.random,106,184);
        }
      }
    }
    track.point.copy(motion.point); track.heading.copy(motion.heading);
    return motion;
  }

  layNest(known, place) {
    const shells=new THREE.Group();
    const point=this.worldPoint(known,place);
    point.y=this.height(known,place.x,place.z);
    shells.position.copy(point);
    for(let i=0;i<7;i++){
      const theta=i*2.399,r=.24+i*.025;
      oval(shells,'#efe6cd',[Math.cos(theta)*r,.047,Math.sin(theta)*r],[.108,.077,.093]);
    }
    batchSculpture(shells);
    shells.visible=false;
    this.scene.world.add(shells);
    this.nest={ known,place:place.clone(),shells,at:this.age+28,guests:[] };
  }

  updateHatchlings() {
    const nest=this.nest;
    if(!nest||this.age<nest.at) return;
    const {known,place,shells}=nest, t=this.age-nest.at;
    if(!nest.guests.length){
      for(let i=0;i<6;i++){
        const model=paintHatchling(animalModel('turtle',i));
        model.scale.setScalar(.30+i*.018);
        model.visible=false;
        this.scene.subjects.add(model);
        const guest={ key:'hatchling:'+i,id:'turtle',index:i,model,behavior:getAnimal('turtle').behaviors.find(item=>item.key==='hatch'),guest:true,area:known };
        nest.guests.push(guest); this.guests.push(guest);
      }
    }
    if(t>20){
      this.scene.world.remove(shells);
      shells.children[0]?.geometry.dispose();
      for(const guest of nest.guests) {
        this.scene.subjects.remove(guest.model);
        guest.model.traverse(mesh=>{if(mesh.isSkinnedMesh)mesh.skeleton.dispose();});
      }
      this.guests=this.guests.filter(guest=>!nest.guests.includes(guest));
      this.nest=null;
      return;
    }
    shells.visible=t<8.8;
    const occupied=new Map(this.scene.animalOccupancy);
    for(const guest of nest.guests){
      const i=guest.index,lag=i*.57,at=t-lag;
      const x=place.x+(i-2.5)*.67,sea=this.shore(known,x);
      const born=at<4.3, progress=eased((at-4.3)/12.2);
      const z=lerp(place.z+Math.sin(i*2.399)*.19,sea.tide+3.25+i*.29,progress);
      const px=x+Math.sin(at*2.2+i)*.045*(born?.3:1);
      const y=this.height(known,px,z);
      const previous=rememberPose(guest.model);
      guest.model.position.copy(this.worldPoint(known,vector(px,Math.max(SEA_LEVEL-.037,y+(born?lerp(-.16,.030,eased(at/1.7)):.025)),z)));
      guest.model.rotation.y=Math.sin(i*1.69+at)*.18;
      guest.model.visible=at>=.5&&at<16.9;
      guest.behavior=getAnimal('turtle').behaviors.find(item=>item.key===(born?'hatch':'rush'));
      poseAnimal(guest.model,born?'nest':y<SEA_LEVEL?'swim':'walk',this.age+i*.4,1,at);
      if(!guest.model.visible){occupied.delete(guest);continue;}
      const body=readBody(guest.model);
      if(this.scene.canOccupy && !this.scene.canOccupy(guest,body,occupied,null,false)){
        restorePose(guest.model,previous);
        if(!guest.model.visible || !this.scene.canOccupy(guest,readBody(guest.model),occupied,null,false))
          guest.model.visible=false;
      }
      if(guest.model.visible) occupied.set(guest,body);
      else occupied.delete(guest);
    }
  }

  motion(resident, delta, light, room) {
    if(resident.river) return salmonMotion(resident,delta,point=>room(point,false,true));
    if(resident.ocean) return this.marineMotion(resident,delta,light,room);
    if(resident.waterside) return this.frogMotion(resident,delta,light,room);
    if(routines[resident.id]) return this.groundMotion(resident,delta,room);
    return null;
  }
}
