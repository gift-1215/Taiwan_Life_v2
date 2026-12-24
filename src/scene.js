import * as THREE from 'three';
import { getAnimal } from './data.js';
import { FIELD_HEART_MS, HABITAT_MILESTONES, islandTime, residentCount, terrainStage } from './game.js';
import { IslandWildlife } from './ecosystem.js';
import { whaleCurrent } from './marine.js';
import { attachBodyColliders, bodiesOverlap, IslandCollisions, readBody, rememberPose, restorePose, sweepBody } from './collision.js';
import { SpoonbillWetland } from './wetland.js';
import { messageBottle, purplePassage } from './coast-events.js';
import { discoveryEffect, glimmerTexture } from './effects.js';
import { animalModel, groundFeet, plantModel, poseAnimal } from './models.js';
import { bodyRoom, directVisit, gaitFor, hoofContact, roamingPose, roamingSpace, roamingTrack, updateRoamingSpace } from './roaming.js';
import { ISLAND_AREAS, LAND_SCALE, SEA_LEVEL, createIslandSurface, islandField } from './landscape.js';
import { createTerrain, makeLitter, oceanSurface, setCanopyDetail, setGrassDetail, terrainAir, terrainFeature, terrainInterest, terrainObstacles, terrainSolids } from './terrain.js';
import { makeRiver } from './river.js';
import { RIVER_START, SALMON_HABITAT, WATERFALL, riverAt } from './river-course.js';

const HOME_YAW = .48;
const HOME_TILT = Math.PI / 6;
const TAU = Math.PI * 2;
const PHOTO_WIDTH = 580, PHOTO_HEIGHT = 440;
const clamp = THREE.MathUtils.clamp;
const times = {
  // Warm ground bounce instead of grey-blue, so shaded sides stay colourful.
  day: { sky: '#f4fbff', earth: '#e2d6b6', sun: '#fff3d8', power: 2.55, ambient: 1.38, water: ['#74ced0', '#b0e8ce', '#38abc5', '#f9fff0'] },
  dusk: { sky: '#f3e8f4', earth: '#dcc2ae', sun: '#ffd3a0', power: 2.25, ambient: 1.42, water: ['#9ccbd8', '#d1e3c3', '#719cc5', '#ffefce'] },
  night: { sky: '#cfdcff', earth: '#9fa9c8', sun: '#cfe2ff', power: 1.45, ambient: 1.55, water: ['#81bbc7', '#b0d6ca', '#608bad', '#d7eeed'] },
  dawn: { sky: '#f6f6ff', earth: '#e4d2bc', sun: '#ffe2bd', power: 2.25, ambient: 1.45, water: ['#94d6cd', '#c0eacb', '#60b6cc', '#fff0d6'] },
};
const waterColors = ['tide', 'lightWater', 'openWater', 'highlight'];
const markerHeight = { muntjac: 1.36, magpie: .73, salmon:.44, frog: .48, hare: .94, pangolin: .59, civet: .84, leopardcat: .85, bear: 1.7, turtle: .77, whale: 2.85, spoonbill: 1.48, mudskipper: .44, fiddlercrab: .38 };
const touchReactions = {
  muntjac:{ seconds:1.72, windup:.22, idle:'muntjac-alert', move:'trot', speed:2.12, range:2.38 },
  hare:{ seconds:1.54, windup:.14, idle:'hare-hop', move:'hop', speed:1.72, range:1.56 },
  pangolin:{ seconds:4.53, idle:'curl' },
  civet:{ seconds:1.96, windup:.44, idle:'sniff-up', move:'skitter', speed:1.51, range:1.31 },
  leopardcat:{ seconds:1.66, windup:.25, idle:'hiss', move:'skitter', speed:1.90, range:1.65 },
  bear:{ seconds:4.79, idle:'stand' },
  magpie:{ seconds:1.36, idle:'flick' },
};

function shadowTexture() {
  const paper = document.createElement('canvas'); paper.width = paper.height = 64;
  const ctx = paper.getContext('2d'), gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  gradient.addColorStop(0, '#344b30aa'); gradient.addColorStop(.52, '#40543965'); gradient.addColorStop(1, '#40543900');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(paper); texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function disposeCustom(object) {
  object.traverse(item => {
    if (!item.isMesh) return;
    item.geometry.dispose(); item.material.dispose();
  });
}

export class IslandScene {
  constructor(container, state, callbacks) {
    this.container = container;
    this.state = state;
    this.callbacks = callbacks;
    this.world = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-6, 6, 6, -6, .1, 320);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor('#8ec8ca');
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.65));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Neutral tone mapping keeps hues and saturation (ACES greyed and darkened the island).
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.canvas = this.renderer.domElement;
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute('aria-label', '拖曳或用方向鍵平移島嶼，雙指、滾輪或加減鍵縮放');
    container.append(this.canvas);
    this.surface = createIslandSurface(); this.world.add(this.surface.mesh);
    this.collisions = new IslandCollisions(this.surface.height);
    this.water = oceanSurface(this.surface.shore); this.world.add(this.water);
    this.ambient = new THREE.HemisphereLight(); this.world.add(this.ambient);
    this.sun = new THREE.DirectionalLight(); this.sun.position.set(-8, 11, 6); this.world.add(this.sun);
    const fill = new THREE.DirectionalLight('#cce7ed', .53); fill.position.set(6, 5, -7); this.world.add(fill);
    this.scenery = new Map(); this.residents = new Map(); this.tweens = []; this.effects = [];
    this.motionSeed = Math.floor(Math.random() * 0x1_0000_0000);
    this.subjects = new THREE.Group(); this.world.add(this.subjects);
    this.field = new IslandWildlife(this);
    this.passage = purplePassage();
    this.passage.flock.visible = false;
    this.world.add(this.passage.flock);
    this.cursor = new THREE.Vector2(); this.ray = new THREE.Raycaster();
    this.subjectShadow = shadowTexture();
    this.glimmer = glimmerTexture();
    this.center = new THREE.Vector3(0, 0, 0); this.target = this.center.clone(); this.lastFrame = performance.now();
    this.zoom = 1; this.viewZoom=1; this.direction = HOME_YAW; this.tilt = HOME_TILT;
    this.mode = 'home'; this.following = null;
    this.age = 0; this.active = true;
    this.setTime(islandTime(Date.now(), state.habitats.foothill?.restoredAt));
    this.sync(); this.bindControls();
    this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(container); this.resize();
    this.start = performance.now();
    this.draw(this.start, true);
    this.tick = current => {
      if (document.hidden) { this.active = false; return; }
      requestAnimationFrame(this.tick);
      if (current - this.lastFrame >= 29) this.draw(current);
    };
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && !this.active) { this.active = true; this.lastFrame = performance.now(); requestAnimationFrame(this.tick); }
    });
    requestAnimationFrame(this.tick);
  }

  setTime(time) {
    if (this.time === time) return;
    const first = !this.palette;
    this.time = time;
    const { sky, earth, sun, water, power, ambient } = times[time];
    this.palette = { colors: [sky, earth, sun, ...water].map(value => new THREE.Color(value)), power, ambient };
    this.lightChangedAt = performance.now();
    if (first || this.state.settings.reducedMotion) this.updateLight(1);
  }

  updateLight(blend) {
    const lights = [this.ambient.color, this.ambient.groundColor, this.sun.color, ...waterColors.map(key => this.water.material.uniforms[key].value)];
    lights.forEach((color, i) => color.lerp(this.palette.colors[i], blend));
    this.sun.intensity = THREE.MathUtils.lerp(this.sun.intensity, this.palette.power, blend);
    this.ambient.intensity = THREE.MathUtils.lerp(this.ambient.intensity, this.palette.ambient, blend);
  }

  sync({ raised = null, milestones = [], arrived = null, changedArea = null } = {}) {
    const activeAreas=ISLAND_AREAS.filter(area=>this.state.habitats[area.id]).map(area=>({
      ...area, stage:terrainStage(this.state.habitats[area.id].level),
    }));
    if(this.state.lagoon) activeAreas.push({...ISLAND_AREAS.find(area=>area.style==='lagoon'),stage:0});
    const layoutKey=activeAreas.map(area=>`${area.id}:${area.stage}`).join('|');
    const layoutChanged=layoutKey!==this.layoutKey;
    const animated=!this.state.settings.reducedMotion && (raised || milestones.length>0);
    if(layoutChanged){
      this.layoutKey=layoutKey;
      this.surface.set(islandField(activeAreas),animated);
      this.terrainRise=animated ? { start:performance.now(),duration:raised?2650:2290 } : null;
      const stream=activeAreas.find(area=>area.id===SALMON_HABITAT);
      const frogRestored=!!this.state.habitats['rain-pool'];
      if(stream && (!this.river || this.river.stage!==stream.stage || this.riverHasPond!==frogRestored)){
        if(this.river){this.world.remove(this.river.group);this.river.dispose();}
        const basin=frogRestored?null:ISLAND_AREAS.find(area=>area.style==='pond');
        this.river=makeRiver(stream.stage,this.surface.target,basin);
        this.riverHasPond=frogRestored;
        this.riverOpening=!!animated && raised===stream.id;
        this.world.add(this.river.group);
      }
      for(const area of activeAreas){
        let known=this.scenery.get(area.id);
        if(!known){
          const group=createTerrain(area,this.surface.target);
          group.position.set(area.x,0,area.z); this.world.add(group);
          known={ terrain:area,group,features:[] };
          this.scenery.set(area.id,known);
          if(raised===area.id) this.rise(group,area.x,area.z,area.style==='ocean'?8:7.9,Math.max(0,this.surface.target(area.x,area.z))+1.15);
        }
        known.terrain=area;
        while(known.features.length<area.stage){
          const stage=known.features.length+1;
          const feature=terrainFeature(area,stage,this.surface.target);
          known.features.push(feature);
          known.group.add(feature.group);
          if(area.id===changedArea && milestones.includes(HABITAT_MILESTONES[stage-1])){
            const x=area.x+feature.x,z=area.z+feature.z;
            this.rise(feature.group,x,z,stage===1?4.5:6.7,stage===1?1.8:3.45);
          }
        }
      }
      this.islandExtents=null;
      const layouts=[...this.scenery.values()];
      this.obstacles=layouts.flatMap(({terrain,group,features})=>terrainObstacles(terrain,group,features));
      const air=layouts.flatMap(({terrain,group,features})=>terrainAir(terrain,group,features));
      this.collisions.setSolids(layouts.flatMap(({terrain,group,features})=>terrainSolids(terrain,group,features)));
      const lagoon=activeAreas.find(area=>area.style==='lagoon');
      if(lagoon && !this.wetland){
        this.wetland=new SpoonbillWetland(lagoon,this.surface.target,this.motionSeed+808,this.collisions);
        this.world.add(this.wetland.group);
      }
      for (const known of layouts) {
        const { terrain, group, features }=known;
        if(!terrain.animal) continue;
        known.space=roamingSpace(terrain,terrain.animal,this.obstacles,terrainInterest(terrain,group,features),{ air,height:this.surface.target });
      }
      const slots=new Map();
      for(const resident of this.residents.values()){
        const {track,area}=resident;
        const reserved=slots.get(area)??[];
        slots.set(area,reserved);
        const before=track.point.clone();
        if(resident.waterside || resident.river || resident.visit?.from){
          track.space=area.space;
        }else{
          updateRoamingSpace(track,area.space,point=>reserved.every(other=>
            bodyRoom(point,track.space.profile.clearance,other,track.space.profile.clearance)));
        }
        if(track.point.distanceToSquared(before)>.002) resident.repositioned=true;
        if(!track.needsPlacement) reserved.push(track.point.clone());
      }
    }

    const trench=this.scenery.get('deep-water')?.terrain;
    if(trench){
      const level=this.state.habitats[trench.id].level;
      if(this.currentLevel!==level){
        this.targetCurrent=whaleCurrent(level);
        this.currentLevel=level;
        const { trench:flow, trenchMotion }=this.water.material.uniforms;
        flow.value.x=trench.x; flow.value.y=trench.z;
        if(!flow.value.z && !animated){
          flow.value.z=this.targetCurrent.length;
          flow.value.w=this.targetCurrent.strength;
          trenchMotion.value.x=this.targetCurrent.width;
        }
        if(raised===trench.id || changedArea===trench.id) trenchMotion.value.y=this.age;
      }
    }
    for (const known of this.scenery.values()) {
      const area = known.terrain;
      const entry = this.state.habitats[area.id];
      if(!entry) continue;
      const count = residentCount(entry.animalLevel);
      const occupied = [...this.residents.values()].filter(resident => resident.area === known && !resident.track.needsPlacement).map(resident => resident.track.point);
      for (let i = 0; i < count; i++) {
        const key = `${area.animal}:${i}`;
        if (this.residents.has(key)) continue;
        const model = animalModel(area.animal, i);
        model.rotation.order='YXZ';
        this.subjects.add(model);
        const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 1.65), new THREE.MeshBasicMaterial({ map: this.subjectShadow, transparent: true, opacity: area.animal==='salmon'?.52:.64, depthWrite: false }));
        shadow.rotation.x = -Math.PI / 2; this.world.add(shadow);
        const seed = this.motionSeed + area.seed * 24271 + i * 8851;
        const track = roamingTrack(known.space, i, seed, occupied, this.time);
        if(!track.needsPlacement) occupied.push(track.point);
        const resident = { key, id: area.animal, index: i, area: known, model, shadow, track, size: model.scale.x, behavior: getAnimal(area.animal).behaviors[0] };
        this.residents.set(key, resident);
        this.field.prepare(resident);
        if (raised === area.id || arrived === area.id) this.revealResident(resident, raised === area.id);
      }
    }
    this.syncLitter(layoutChanged);
    this.syncBottle(layoutChanged);
  }

  syncLitter(force = false) {
    if (!force && this.state.litter === this.renderedLitter) return;
    this.renderedLitter = this.state.litter;
    this.debris??=new Map();
    this.clearingLitter??=[];
    const ids=new Set(this.state.litter.map(item=>item.id));
    for(const [id,{model}] of this.debris){
      if(ids.has(id)) continue;
      this.world.remove(model);
      disposeCustom(model);
      this.debris.delete(id);
    }
    // If terrain or landmarks changed, relocate any existing litter that became hidden behind mountains.
    if(force){
      for(const litter of this.state.litter){
        const entry=this.debris.get(litter.id);
        if(!entry) continue;
        const {x,z}=entry.model.position;
        const y=this.surface.target(x,z);
        if(this.isLitterVisible(x,y,z,true)) continue;
        const area=this.scenery.get(litter.habitat)?.terrain;
        const next=area && this.litterSite(area,litter.angle,litter.id);
        if(next) entry.model.position.copy(next);
      }
    }
    for(const litter of this.state.litter){
      if(this.debris.has(litter.id)) continue;
      const area=this.scenery.get(litter.habitat)?.terrain;
      if(!area) continue;
      const point=this.litterSite(area,litter.angle);
      if(!point) continue;
      const model=makeLitter(litter.style);
      model.position.copy(point);
      model.scale.setScalar(1.65);
      model.userData.phase=Math.random()*TAU;
      attachBodyColliders(model);
      this.world.add(model);
      this.debris.set(litter.id,{id:litter.id,style:litter.style,model});
    }
  }

  clearLitterEffect(id) {
    const item=this.debris?.get(id);
    if(!item) return null;
    this.debris.delete(id);
    const screen=this.project(item.model.position.clone().add(new THREE.Vector3(0,.65,0)));
    if(this.state.settings.reducedMotion){
      this.world.remove(item.model);
      disposeCustom(item.model);
      return screen;
    }
    const {model}=item;
    if(model.userData.ring) model.userData.ring.visible=false;
    for(const wisp of model.userData.stink??[]) wisp.mesh.visible=false;
    const materials=[];
    model.traverse(node=>{
      if(!node.isMesh || !node.material) return;
      const mat=node.material.clone();
      mat.transparent=true;
      node.material=mat;
      materials.push({mat,baseOpacity:mat.opacity??1});
    });
    this.clearingLitter??=[];
    this.clearingLitter.push({
      model, materials, start:performance.now(), duration:950,
      startY:model.position.y, startScale:model.scale.x,
    });
    return screen;
  }

  isLitterVisible(x,y,z,checkObstacles = true) {
    // Raymarch along the fixed orthographic home-camera view vector toward the camera.
    const vx=Math.sin(HOME_YAW)*Math.cos(HOME_TILT);
    const vy=Math.sin(HOME_TILT);
    const vz=Math.cos(HOME_YAW)*Math.cos(HOME_TILT);
    const margin=checkObstacles?.48:.18;
    for(let d=.55;d<=34;d+=.65){
      const rx=x+vx*d, ry=y+.20+vy*d, rz=z+vz*d;
      if(this.surface.target(rx,rz)>ry-margin) return false;
      if(checkObstacles && d<=4.2 && this.obstacles.some(blocker=>
        ((rx-blocker.x)/(blocker.rx+.32))**2+((rz-blocker.z)/(blocker.rz+.32))**2<1)) return false;
    }
    return true;
  }

  litterSite(area,angle,ignoreId = null) {
    const existing=[...this.debris.values()].filter(item=>item.id!==ignoreId);
    const step=angle/TAU*area.polygon.length;
    const camX=Math.sin(HOME_YAW), camZ=Math.cos(HOME_YAW);
    for(const checkObstacles of [true, false]){
      for(const minGap of [4.6, 2.8, 1.8]){
        let best=null, score=-Infinity;
        for(let i=0;i<180;i++){
          const t=(step+i*.618034)%area.polygon.length, index=Math.floor(t);
          const a=area.polygon[index],b=area.polygon[(index+1)%area.polygon.length];
          const reach=.26+(i%6)*.135;
          const x=area.x+THREE.MathUtils.lerp(a[0],b[0],t-index)*reach;
          const z=area.z+THREE.MathUtils.lerp(a[1],b[1],t-index)*reach;
          const y=this.surface.target(x,z);
          if(y<SEA_LEVEL+.15||this.obstacles.some(blocker=>
            ((x-blocker.x)/(blocker.rx+.45))**2+((z-blocker.z)/(blocker.rz+.45))**2<1)) continue;
          if(existing.some(({model})=>Math.hypot(x-model.position.x,z-model.position.z)<minGap)) continue;
          if(!this.isLitterVisible(x,y,z,checkObstacles)) continue;
          const frontDrop=y-this.surface.target(x+camX*.9,z+camZ*.9);
          const minDist=existing.length?Math.min(...existing.map(({model})=>Math.hypot(x-model.position.x,z-model.position.z))):8;
          const quality=Math.min(minDist,8)*.55+clamp(frontDrop,-.5,1.2)*.9-i*.002;
          if(quality>score){ best=new THREE.Vector3(x,y+.085,z); score=quality; }
        }
        if(best) return best;
      }
    }
    return null;
  }

  landUnder(x,z) { return this.surface.height(x,z); }

  addEffect(kind, position, radius, start, duration) {
    if (this.state.settings.reducedMotion) return;
    const effect = discoveryEffect(this.glimmer, radius, kind);
    effect.group.position.copy(position);
    effect.group.visible = false;
    this.world.add(effect.group);
    this.effects.push({ ...effect, start, duration });
  }

  rise(group, worldX, worldZ, radius, depth) {
    if (this.state.settings.reducedMotion) return;
    group.position.y=-depth; group.visible=false;
    const start=performance.now();
    const duration=this.terrainRise?.duration??1750;
    this.tweens.push({ group,start,depth,duration });
    const ground=this.surface.target(worldX,worldZ);
    this.addEffect('land',new THREE.Vector3(worldX,Math.max(SEA_LEVEL,ground)-.15,worldZ),radius,start+duration*.34,duration*1.03);
    this.water.material.uniforms.shock.value.set(worldX,worldZ,this.age);
  }

  revealResident(resident, afterLand) {
    const time = performance.now();
    const reduced = this.state.settings.reducedMotion;
    const delay = reduced ? 0 : afterLand ? 2330 : 180;
    resident.revealAt = time + delay;
    resident.model.visible = false;
    this.arrival = { key: resident.key, start: resident.revealAt + (reduced ? 0 : 450), end: resident.revealAt + 6400 };
    const { terrain } = resident.area;
    const { x, z } = resident.track.point;
    const origin = new THREE.Vector3(terrain.x+x, Math.max(SEA_LEVEL,resident.ocean||resident.waterside||resident.id==='magpie' ? resident.track.point.y : this.surface.target(terrain.x+x,terrain.z+z)), terrain.z+z);
    this.addEffect('animal', origin, resident.id === 'whale' ? 5 : resident.id === 'bear' ? 2.25 : 1.6, resident.revealAt - 130, 1900);
  }

  resize() {
    const { width, height } = this.container.getBoundingClientRect();
    if (!width || !height) return;
    this.width = width; this.height = height;
    this.renderer.setSize(width, height, false);
    const frameWidth=Math.min(width*.87,Math.max(width-80,width*.70),height*.56*PHOTO_WIDTH/PHOTO_HEIGHT);
    this.photoFrame = { width: frameWidth, height: frameWidth * PHOTO_HEIGHT / PHOTO_WIDTH };
    this.callbacks.onPhotoFrameSize?.(this.photoFrame);
    this.projectCamera();
  }

  projectCamera() {
    if (!this.width) return;
    const ratio = this.width / this.height;
    const panelZoom = this.mode === 'photo' ? .9 : 1;
    this.span = (ratio < 1 ? 10.25 / ratio : 10.8) * LAND_SCALE * panelZoom / this.viewZoom;
    const shiftX = this.panelOpen && this.width >= 760 ? this.span * ratio * .115 : 0;
    const shiftY = this.panelOpen && this.width < 760 ? -this.span * .175 : 0;
    this.camera.left = -this.span * ratio / 2 + shiftX; this.camera.right = this.span * ratio / 2 + shiftX;
    this.camera.top = this.span / 2 + shiftY; this.camera.bottom = -this.span / 2 + shiftY;
    this.camera.updateProjectionMatrix();
  }

  setPanel(open) { this.panelOpen = open; this.projectCamera(); }

  changeZoom(multiplier) { this.zoom = clamp(this.zoom * multiplier, .25, this.following ? 11.0 : 5.5); this.projectCamera(); }

  focusArea(id) {
    const place = this.scenery.get(id)?.terrain;
    if (!place) return;
    const sea=place.style==='ocean', beach=place.style==='beach';
    const stream=place.style==='stream';
    const z=place.z+(stream?6.85:beach?13.5:.24), x=place.x+(stream?1.1:sea?-10.6:0);
    const y=stream?(riverAt(RIVER_START).y+riverAt(WATERFALL[1]).y)*.5:this.surface.target(x,z)+.32;
    this.target.set(x,sea?SEA_LEVEL+.28:y,z);
    this.zoom = stream?1.00:place.style==='lagoon'?1.26:place.style==='ridge'?1.34:sea?.76:1.02;
    this.projectCamera();
  }

  focusLandmark(id, stage) {
    const known=this.scenery.get(id), feature=known?.features[stage-1];
    if(!feature){this.focusArea(id);return;}
    const {terrain}=known;
    const x=terrain.x+feature.x,z=terrain.z+feature.z;
    this.target.set(x,Math.max(SEA_LEVEL,this.surface.target(x,z))+.46,z);
    this.zoom=1.18;
    this.projectCamera();
  }

  wetlandActors() {
    return this.wetland?.group.visible ? this.wetland.actors.filter(actor=>actor.model.visible) : [];
  }

  subjectWorldPos(subject) {
    return subject.model.getWorldPosition(new THREE.Vector3());
  }

  subjectByKey(key) {
    return this.residents.get(key) ?? this.field.guests.find(guest=>guest.key===key) ?? this.wetland?.actors.find(actor=>actor.key===key);
  }

  focusResident(key, highlight = false) {
    const resident = this.subjectByKey(key);
    if (!resident) return;
    if (resident.guest || resident.initialized) {
      this.target.copy(this.subjectWorldPos(resident));
    } else {
      this.target.copy(this.residentPosition(resident,resident.track.point));
    }
    this.target.y=Math.max(SEA_LEVEL,this.target.y)+(markerHeight[resident.id]??.8)*.42;
    this.zoom = resident.id==='whale' ? 1.55 : ['mudskipper','fiddlercrab'].includes(resident.id) ? 3.2 : resident.river?2.54:1.95;
    this.projectCamera();
    if (highlight) {
      const start = Math.max(performance.now(), resident.revealAt ?? 0);
      this.arrival = { key, start, end: start + 6400 };
    }
  }

  islandExtent() {
    if(this.islandExtents) return this.islandExtents;
    const regions=[...this.scenery.values()].filter(({terrain})=>terrain.polygon.length);
    if(!regions.length) return { minX:-9,maxX:9,minZ:-9,maxZ:9 };
    this.islandExtents={
      minX:Math.min(...regions.map(({terrain:a})=>a.x-a.rx)),
      maxX:Math.max(...regions.map(({terrain:a})=>a.x+a.rx)),
      minZ:Math.min(...regions.map(({terrain:a})=>a.z-a.rz)),
      maxZ:Math.max(...regions.map(({terrain:a})=>a.z+a.rz)),
    };
    return this.islandExtents;
  }

  overview() {
    if (this.following) this.follow(null);
    const regions=[...this.scenery.values()];
    if (!regions.length) { this.target.set(0,.1,0); return; }
    if (regions.length===1) { this.focusArea(regions[0].terrain.id); return; }
    const {minX,maxX,minZ,maxZ}=this.islandExtent();
    const mountain=this.scenery.get('cloud-forest')?.terrain;
    const highland=mountain?this.surface.target(mountain.x-3.3,mountain.z-8.3):this.river?riverAt(RIVER_START).y:0;
    const rise=Math.max(0,highland-9);
    this.target.set((minX+maxX)/2,1.35+rise*.42,(minZ+maxZ)/2);
    const width = (maxX-minX)*Math.cos(HOME_YAW)+(maxZ-minZ)*Math.sin(HOME_YAW)*.74;
    const ratio = this.width/this.height || 1.5;
    this.zoom=clamp(10.1*LAND_SCALE*Math.max(1,Math.min(ratio,1.30))/(width+rise*.26),.25,.87);
    this.projectCamera();
  }

  syncBottle(force = false) {
    const next=this.state.bottle;
    if(!force && next===this.renderedBottle) return;
    this.renderedBottle=next;
    if(!next){
      if(this.bottle) this.bottle.visible=false;
      this.bottleAnchor=null;
      this.callbacks.onBottlePosition?.(null);
      return;
    }
    if(!this.bottle) {
      this.bottle=messageBottle();
      this.world.add(this.bottle);
    }
    const extent=this.islandExtent(),cx=(extent.minX+extent.maxX)/2,cz=(extent.minZ+extent.maxZ)/2;
    const facing=.63+(next.angle/TAU)*1.66;
    const dx=Math.cos(facing),dz=Math.sin(facing);
    let shore=0;
    for(let i=5;i<95;i+=.60) {
      if(this.surface.target(cx+dx*i,cz+dz*i)>SEA_LEVEL+.09) shore=i;
    }
    this.bottleAnchor=new THREE.Vector3(cx+dx*(shore+2.05),SEA_LEVEL+.048,cz+dz*(shore+2.05));
    this.bottleApproach=new THREE.Vector3(dx*8.4,0,dz*8.4);
    if(next!==this.lastBottle) this.bottleAppearedAt=this.age;
    this.lastBottle=next;
    this.bottle.visible=true;
    this.bottle.position.copy(this.bottleAnchor);
  }

  focusBottle() {
    if(!this.bottleAnchor) return;
    this.target.copy(this.bottleAnchor);
    this.zoom=1.30; this.projectCamera();
  }

  oceanEvents(reduced) {
    if(this.bottleAnchor) {
      const time=this.age*(reduced?.19:1);
      this.bottle.position.copy(this.bottleAnchor);
      this.bottle.position.addScaledVector(this.bottleApproach,1-THREE.MathUtils.smoothstep(this.age-(this.bottleAppearedAt??0),0,reduced?2.5:6.8));
      this.bottle.position.x+=Math.sin(time*.62)*1.25;
      this.bottle.position.z+=Math.cos(time*.43)*.81;
      this.bottle.position.y+=Math.sin(time*1.47)*.08;
      this.bottle.rotation.set(1.19+.14*Math.sin(time),.82+.14*Math.cos(time),.19);
    }
    const migration=this.state.migration;
    const fraction=migration?(Date.now()-migration.startedAt)/(migration.endsAt-migration.startedAt):1;
    const mountain=this.scenery.get('cloud-forest')?.terrain;
    this.passage.flock.visible=!!mountain&&!!migration&&fraction>=0&&fraction<1;
    if(this.passage.flock.visible) this.passage.update(fraction,this.islandExtent(),mountain,this.surface.target,HOME_YAW,HOME_TILT,reduced);
    if(this.wetland){
      const {marker}=this.wetland;
      const emerged=this.surface.height(marker.x,marker.z)>this.surface.target(marker.x,marker.z)-.12;
      this.wetland.update(Date.now(),this.age,this.state.lagoon?.visit,reduced,this.collisions,this.animalOccupancy,emerged);
    }
  }

  setRestorationSite(id) {
    this.restorationSite=ISLAND_AREAS.find(area=>area.id===id);
  }

  restorationPoint() {
    const site=this.restorationSite;
    if(!site) return null;
    return new THREE.Vector3(site.x,Math.max(SEA_LEVEL,this.landUnder(site.x,site.z))+.14,site.z);
  }

  focusRestoration() {
    const point=this.restorationPoint();
    if(!point) return;
    this.target.copy(point);
    let shore=null, distance=Infinity;
    for(const {terrain} of this.scenery.values()){
      const gap=Math.hypot(point.x-terrain.x,point.z-terrain.z);
      if(terrain.polygon.length&&gap<distance){shore=terrain;distance=gap;}
    }
    if(shore) this.target.lerp(new THREE.Vector3(shore.x,point.y,shore.z),Math.min(.24,7/distance));
    this.zoom=Math.min(this.zoom,this.width<760?.72:.88);
    this.projectCamera();
  }

  setMode(mode) {
    if (mode === this.mode) return;
    if (mode === 'photo') this.homeView = { target: this.target.clone(), zoom: this.zoom };
    else if (this.homeView) { this.target.copy(this.homeView.target); this.zoom = this.homeView.zoom; this.homeView = null; }
    this.following = null;
    this.freeView = null;
    this.container.classList.remove('dragging');
    this.mode = mode; this.direction = HOME_YAW; this.tilt = HOME_TILT; this.projectCamera();
  }

  follow(key) {
    if (this.mode !== 'photo' || (key && !this.subjectByKey(key))) return;
    if (key && !this.following) this.freeView = { target: this.target.clone(), zoom: this.zoom };
    this.following = key;
    if (key) {
      const subject = this.subjectByKey(key), model = subject.model;
      const id = subject.id ?? model.userData.animal;
      this.zoom = id==='whale'?2.25:['mudskipper','fiddlercrab'].includes(id)?3.9*LAND_SCALE:2.48*LAND_SCALE;
      this.center.copy(this.subjectWorldPos(subject));
      this.center.y += (markerHeight[id]??.8)*.40;
    }
    else {
      this.direction = HOME_YAW; this.tilt = HOME_TILT;
      if (this.freeView) { this.target.copy(this.freeView.target); this.zoom = this.freeView.zoom; this.freeView = null; }
    }
    this.projectCamera();
    this.callbacks.onFollow?.(key);
  }

  pan(dx, dy) {
    if (this.mode === 'photo' && this.following) {
      this.direction -= dx * .009;
      this.tilt = clamp(this.tilt + dy * .006, .18, 1.12);
      return;
    }
    const unitsPerPixel = this.span / this.height;
    const cos = Math.cos(this.direction), sin = Math.sin(this.direction);
    const limit = 37 * LAND_SCALE;
    const across = clamp(this.center.x * cos - this.center.z * sin - dx * unitsPerPixel, -limit, limit);
    // Camera tilt foreshortens ground distance along the screen's vertical axis.
    const depth = clamp(this.center.x * sin + this.center.z * cos - dy * unitsPerPixel / Math.sin(this.tilt), -limit, limit);
    this.center.set(across * cos + depth * sin, this.center.y, depth * cos - across * sin);
    this.target.copy(this.center);
  }

  bindControls() {
    const pointers = new Map(); let tap = null, previousDistance = 0;
    this.canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      this.canvas.setPointerCapture(event.pointerId);
      const point = { x: event.clientX, y: event.clientY };
      pointers.set(event.pointerId, point);
      if (pointers.size === 1) tap = { ...point, moved: false };
      else if (pointers.size === 2) {
        const [a, b] = pointers.values(); previousDistance = Math.hypot(a.x - b.x, a.y - b.y);
        if (tap) tap.moved = true;
      }
      this.container.classList.add('dragging');
    });
    this.canvas.addEventListener('pointermove', event => {
      const old = pointers.get(event.pointerId);
      if (!old) return;
      const point = { x: event.clientX, y: event.clientY };
      pointers.set(event.pointerId, point);
      if (pointers.size === 2) {
        const [a, b] = pointers.values(), distance = Math.hypot(a.x - b.x, a.y - b.y);
        if (previousDistance > 8 && distance > 8) this.changeZoom(distance / previousDistance);
        previousDistance = distance;
      } else if (pointers.size === 1 && tap) {
        if (!tap.moved && Math.hypot(point.x - tap.x, point.y - tap.y) <= 7) return;
        if (!tap.moved) { this.pan(point.x - tap.x, point.y - tap.y); tap.moved = true; }
        else this.pan(point.x - old.x, point.y - old.y);
      }
    });
    const end = event => {
      pointers.delete(event.pointerId);
      if (!pointers.size) {
        if (tap && !tap.moved && event.type === 'pointerup') this.pick(event);
        this.container.classList.remove('dragging'); tap = null;
      }
    };
    this.canvas.addEventListener('pointerup', end); this.canvas.addEventListener('pointercancel', end);
    this.canvas.addEventListener('wheel', event => { event.preventDefault(); this.changeZoom(Math.exp(-event.deltaY * .0011)); }, { passive: false });
    this.canvas.addEventListener('keydown', event => {
      const arrows = { ArrowLeft: [55, 0], ArrowRight: [-55, 0], ArrowUp: [0, 55], ArrowDown: [0, -55] };
      if (arrows[event.key]) { event.preventDefault(); this.pan(...arrows[event.key]); }
      if (['+','=','-'].includes(event.key)) { event.preventDefault(); this.changeZoom(event.key==='-'?.86:1.16); }
    });
  }

  pick(event) {
    const rect = this.canvas.getBoundingClientRect();
    this.cursor.set((event.clientX - rect.left) / this.width * 2 - 1, 1 - (event.clientY - rect.top) / this.height * 2);
    this.ray.setFromCamera(this.cursor, this.camera);
    if(this.mode==='home'){
      for(const {id,model} of this.debris.values()){
        if(!model.visible||!this.ray.intersectObject(model,true).length) continue;
        this.callbacks.onLitter?.(id);
        return;
      }
    }
    if(this.mode==='home' && this.bottle?.visible && this.ray.intersectObject(this.bottle,true).length) {
      this.callbacks.onBottle?.(); return;
    }
    if(this.mode==='home' && this.wetland?.react(this.ray,Date.now())) return;
    let resident;
    for (const hit of this.ray.intersectObject(this.subjects, true)) {
      let object = hit.object;
      while (object && object.parent !== this.subjects) object = object.parent;
      if (object?.visible) {
        resident = [...this.residents.values(),...this.field.guests].find(({ model }) => model === object);
        break;
      }
    }
    if (!resident && this.mode==='photo' && this.wetland?.group.visible) {
      for (const hit of this.ray.intersectObject(this.wetland.group, true)) {
        let object = hit.object;
        while (object && object.parent !== this.wetland.group) object = object.parent;
        if (object?.visible) {
          resident = this.wetland.actors.find(({ model }) => model === object);
          if (resident) break;
        }
      }
    }
    if (!resident) {
      let closest = 22;
      const pool = this.mode==='photo' ? [...this.residents.values(), ...this.wetlandActors()] : [...this.residents.values()];
      for (const subject of pool) {
        if (!subject.model.visible) continue;
        const point = this.project(this.subjectWorldPos(subject).add(new THREE.Vector3(0, .38, 0)));
        const distance = Math.hypot(event.clientX - rect.left - point.x, event.clientY - rect.top - point.y);
        if (point.visible && distance < closest) { resident = subject; closest = distance; }
      }
    }
    if (!resident) return;
    if (this.mode === 'photo') this.follow(this.following === resident.key ? null : resident.key);
    else if(!resident.guest) {
      resident.alertFrom = performance.now();
      this.field.react(resident);
      const { x, z } = resident.model.position;
      const angle = Math.atan2(this.camera.position.x - x, this.camera.position.z - z) - resident.model.rotation.y;
      resident.alertLook = clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -.95, .95);
    }
  }

  project(point) {
    const location = point.clone().project(this.camera);
    return { x: (location.x + 1) * this.width / 2, y: (1 - location.y) * this.height / 2, visible: Math.abs(location.x) < .91 && Math.abs(location.y) < .86 && Math.abs(location.z) < 1 };
  }

  animalMarker(resident) {
    if (!resident?.model.visible) return null;
    return this.project(resident.model.position.clone().add(new THREE.Vector3(0, markerHeight[resident.id], 0)));
  }

  residentPosition(resident, point, absolute = false) {
    const { terrain, group } = resident.area;
    const perched=!!resident.track.space.airspace||!!resident.waterside;
    const y=perched ? group.position.y+point.y : absolute||resident.ocean||resident.river ? point.y : this.landUnder(terrain.x+point.x,terrain.z+point.z);
    return new THREE.Vector3(terrain.x+point.x,y+.017,terrain.z+point.z);
  }

  touchMotion(resident, config, time, delta, room) {
    const {track}=resident;
    if(resident.touchAt!==resident.alertFrom){
      resident.touchAt=resident.alertFrom;
      resident.touchRoute=null;
      if(resident.visit) this.field.releaseVisit(resident,false);
      track.phase=null;
      if(config.move){
        const angle=Math.atan2(track.heading.x,track.heading.z)+(resident.id==='leopardcat'?1.04:0);
        for(const turn of [0,-.58,.76,-1.35,1.48,Math.PI]){
          const direction=angle+turn;
          const destination={x:track.point.x+Math.sin(direction)*config.range,z:track.point.z+Math.cos(direction)*config.range};
          const route=directVisit(track,destination,{speed:config.speed,pose:config.move,room,maxDistance:config.range+.7});
          if(route?.route){resident.touchRoute=route;break;}
          track.phase=null;
        }
      }
    }
    const phase=resident.touchRoute;
    if(time>=config.windup && phase && track.phase===phase && phase.remaining>0){
      const motion=roamingPose(track,delta,this.time,room);
      if(track.phase===phase) return {...motion,actionTime:time};
    }
    const pose=config.idle==='hare-hop'&&phase?.distance>0 ? 'watch' : config.idle;
    return {point:track.point,heading:track.heading,behavior:pose,distance:0,actionTime:time};
  }

  supportAt(resident,point) {
    if(resident.waterside){
      const {site}=resident.waterside;
      if(Math.abs(point.y-site.y)<.29 && Math.hypot(point.x-site.x,point.z-site.z)<.37) return site.support;
    }
    return resident.track.space.perches.find(perch=>perch.distanceToSquared(point)<.14)?.support;
  }

  canOccupy(resident,body,occupied,support,swept) {
    if(this.collisions.groundLift(body,!!resident.ocean)>.003 || this.collisions.solidHit(body,support,swept)) return false;
    for(const [other,volume] of occupied){
      if(other!==resident && other.event?.active!==resident && bodiesOverlap(body,volume,null,.012,swept)) return false;
    }
    return true;
  }

  paintMotion(resident,motion,view) {
    const { model,track,id,index,area:{terrain,group} }=resident;
    const { pace,alert,reacting,reveal,arrivalReady,reaction }=view;
    const info=getAnimal(id);
    const observed=motion.behavior==='special'?info.behaviors[2]:info.behaviors.find(item=>item.key===motion.behavior);
    const behavior=motion.pose??(motion.behavior==='flight'?'fly':motion.behavior==='special'?observed?.key:motion.behavior);
    const gait=gaitFor(id,behavior);
    const angle=Math.atan2(motion.heading.x,motion.heading.z);
    let elevation=0;
    if(id==='hare' && gait && motion.route){
      const cycle=(motion.distance/gait.stride)%1;
      elevation=Math.sin(clamp((cycle-.15)/.52,0,1)*Math.PI)**2*(behavior==='hop'?.37:.19)*pace;
    }
    if(behavior==='hare-hop' && !resident.touchRoute) elevation=Math.sin(clamp((reaction-.15)/.76,0,1)*Math.PI)*.31*pace;
    model.position.copy(this.residentPosition(resident,motion.point,motion.absolute));
    model.position.y+=elevation;
    model.rotation.x=motion.pitch??0;
    model.rotation.z=motion.roll??0;
    model.rotation.y=id!=='whale'&&resident.initialized&&!resident.repositioned
      ? model.rotation.y+Math.atan2(Math.sin(angle-model.rotation.y),Math.cos(angle-model.rotation.y))*.24 : angle;
    model.visible=!motion.hidden && (motion.sea || model.position.y>-.07) && (reveal>0 || this.state.settings.reducedMotion);
    if(resident.revealAt!==undefined)
      model.scale.setScalar(resident.size*(arrivalReady?1:THREE.MathUtils.smoothstep(reveal,0,.94)*.77+.23));
    const animationTime=this.age+index*1.32+terrain.seed*.87;
    const airborne=behavior==='fly' && track.space.perches.length>0;
    const fromBranch=airborne?Math.sqrt(Math.min(...track.space.perches.map(point=>point.distanceToSquared(motion.point)))):0;
    const flightWeight=airborne?THREE.MathUtils.smoothstep(fromBranch,.08,.42):1;
    const onLand=!track.space.airspace && !resident.waterside && !motion.sea &&
      Math.abs(model.position.y-this.landUnder(model.position.x,model.position.z))<.53;
    if(airborne && flightWeight>.02){
      const climbAngle = -Math.asin(clamp(motion.heading.y, -.75, .75));
      model.rotation.x = clamp(climbAngle * .72, -.42, .42) * flightWeight;
      const bank = clamp(-(model.userData.rig?.turnRate ?? 0) * .18, -.42, .42);
      model.rotation.z = bank * flightWeight;
    } else if(onLand && !motion.pitch){
      const {x,z}=model.position;
      const forward=.55, s=Math.sin(model.rotation.y), c=Math.cos(model.rotation.y);
      const pitch=this.landUnder(x+s*forward,z+c*forward)-this.landUnder(x-s*forward,z-c*forward);
      // Gravity keeps animals upright (zero sideways roll); only gentle uphill/downhill pitch.
      const targetPitch = clamp(-Math.atan(pitch/(forward*2)) * .42, -.20, .20);
      resident.slopePitch = resident.initialized ? THREE.MathUtils.lerp(resident.slopePitch ?? targetPitch, targetPitch, .18) : targetPitch;
      model.rotation.x = resident.slopePitch;
      model.rotation.z = 0;
    }
    poseAnimal(model,behavior,animationTime,pace,motion.distance,alert,resident.alertLook??0,flightWeight,motion.actionTime,gait);
    // A standing bear balances against gravity, not the slope: its body comes upright while each
    // hind foot is planted on the uneven ground below it.
    const rear=model.userData.rig.rearAmount??0;
    if(rear>0){ model.rotation.x*=1-rear; model.rotation.z*=1-rear; }
    const stepping=gait && motion.route && arrivalReady;
    const sole=({lateral,forward,front,side})=>{
      if(stepping){
        const phase=(side<0?gait.left:gait.right)[front?0:1];
        const {point,lift}=hoofContact(motion.route,motion.distance,lateral*model.scale.x,forward*model.scale.x,phase,
          gait.stride*model.scale.x,gait.stance,gait.lift*model.scale.x);
        point.x+=group.position.x; point.z+=group.position.z;
        point.y=this.landUnder(point.x,point.z)+.029+lift;
        return point;
      }
      const point=new THREE.Vector3(lateral,0,forward).multiplyScalar(model.scale.x).applyAxisAngle(new THREE.Vector3(0,1,0),model.rotation.y).add(model.position);
      point.y=this.landUnder(point.x,point.z)+.036;
      return point;
    };
    const rearing=id==='bear' && (behavior==='stand'||behavior==='grab');
    const planting=onLand && (stepping || rearing || ['watch','graze','drink','sniff','muntjac-alert','sniff-up','hiss'].includes(behavior));
    if (planting) groundFeet(model,sole,foot=>!rearing||!foot.front);
    if(onLand){
      // Recheck after planting the feet again: a bent uphill leg can need more room.
      let allowance=.55*model.scale.x;
      for(let pass=0;pass<3;pass++){
        const lift=this.collisions.groundLift(readBody(model));
        if(lift<=.003 || lift+.010>allowance) break;
        model.position.y+=lift+.010;
        allowance-=lift+.010;
        if(!planting || pass===2) break;
        groundFeet(model,sole,foot=>!rearing||!foot.front);
      }
    }
    return reacting?info.behaviors[0]:observed??info.behaviors[0];
  }

  findPlacement(resident,occupied,view) {
    const {track,model,waterside}=resident;
    if(resident.ocean||resident.river) return false;
    const sites=waterside?track.space.interest.filter(site=>site.kind==='frog-perch'):[];
    const points=waterside ? sites.map(site=>Object.assign(new THREE.Vector3(site.x,site.y,site.z),{site,yaw:site.yaw}))
      : track.space.airspace?track.space.perches:track.space.nodes.map(node=>node.point);
    const nearest=points.slice().sort((a,b)=>a.distanceToSquared(track.point)-b.distanceToSquared(track.point));
    const heading=new THREE.Vector3();
    for(const point of nearest.slice(0,64)){
      const angle=point.yaw??Math.atan2(track.heading.x,track.heading.z);
      heading.set(Math.sin(angle),0,Math.cos(angle));
      const ground=this.residentPosition(resident,point);
      if(ground.y<-.07) continue;
      this.paintMotion(resident,{point,heading,behavior:'watch',distance:0},{...view,reacting:false,airborne:false,alert:0});
      const body=readBody(model);
      if(!this.canOccupy(resident,body,occupied,point.site?.support??point.support,false)) continue;
      track.point.copy(point);track.heading.copy(heading);
      track.phase={behavior:'watch',remaining:.8+track.random()*.85,route:null,distance:0};
      track.needsPlacement=false;
      if(point.site) this.field.reseatFrog(resident,point.site);
      occupied.set(resident,body);
      return true;
    }
    return false;
  }

  locateAnimals(current, delta, pace) {
    const population=[...this.residents.values()];
    const occupied=new Map([...population,...this.field.guests].filter(item=>item.initialized||item.guest&&item.model.visible)
      .filter(item=>item.model.visible||item.ocean).map(item=>[item,readBody(item.model)]));
    for(const item of this.field.visibleProps()) occupied.set(item,readBody(item.model));
    if(this.wetland?.group.visible) for(const animal of this.wetland.actors){
      if(animal.model.visible) occupied.set(animal,readBody(animal.model));
    }
    for(const item of this.debris?.values()??[]){
      if(item.model.visible) occupied.set(item,readBody(item.model));
    }
    this.animalOccupancy=occupied;
    const shift=new THREE.Vector3();
    for(const resident of population){
      const {model,shadow,id,track,area:{terrain}}=resident;
      const reveal=resident.revealAt===undefined?1:clamp((current-resident.revealAt)/950,0,1);
      const arrivalReady=reveal>=1||this.state.settings.reducedMotion;
      const reaction=(current-(resident.alertFrom??-Infinity))/1000;
      const airborne=id==='magpie'&&!!track.phase?.route&&track.space.perches.length>0;
      const response=touchReactions[id], reacting=response&&reaction<response.seconds&&!airborne&&!resident.visit?.from;
      const alert=reacting?clamp(Math.min(reaction/.19,(response.seconds-reaction)/.36),0,1):0;
      const view={pace,alert,reacting,airborne,reveal,arrivalReady,reaction};
      const stepTime=arrivalReady?delta:0;
      const previous=resident.initialized?rememberPose(model):null;
      const previousSupport=resident.support;
      const pointBefore=track.point.clone(), headingBefore=track.heading.clone();
      const progress=this.field.motionCheckpoint(resident);
      const room=(point,reserving=false,absolute=false)=>{
        if(this.field.blocks(resident,point)) return false;
        const location=this.residentPosition(resident,point,absolute), body=occupied.get(resident);
        for(const [other,volume] of occupied){
          if(other===resident || other.event?.active===resident || !volume) continue;
          if(body && bodiesOverlap(body,volume,shift.copy(location).sub(model.position),-.045)) return false;
          if(!body && !bodyRoom(location,track.space.profile.clearance,other.model.position,other.track?.space.profile.clearance??.31)) return false;
          const planned=other.track?.phase?.destination;
          if(reserving && planned && !bodyRoom(location,track.space.profile.clearance,this.residentPosition(other,planned),other.track.space.profile.clearance)) return false;
        }
        return true;
      };
      const motion=reacting?this.touchMotion(resident,response,reaction,stepTime,room)
        : this.field.motion(resident,stepTime,this.time,(point,reserving)=>room(point,reserving,!!resident.visit?.from))
          ??roamingPose(track,stepTime,this.time,room);
      const prop=resident.visit?.event.actor;
      if(prop){
        if(prop.model.visible) occupied.set(prop,readBody(prop.model));
        else occupied.delete(prop);
      }
      const behavior=this.paintMotion(resident,motion,view);
      const body=readBody(model);
      const support=this.supportAt(resident,motion.point);
      const swept=!!previous && !resident.repositioned && model.visible;
      if(swept) sweepBody(body);
      const inBurrow=motion.hidden && resident.visit?.event.config.type==='den';
      const canShow=(inBurrow||!model.visible&&!resident.ocean&&reveal===0)
        ? true : !track.needsPlacement && this.canOccupy(resident,body,occupied,support??previousSupport,swept);
      if(canShow){
        resident.support=support;
        resident.behavior=behavior;
        resident.initialized=true;
        resident.blockedTime=0;
        resident.repositioned=false;
        if(arrivalReady)resident.revealAt=undefined;
        if(model.visible||resident.ocean) occupied.set(resident,body);
        else occupied.delete(resident);
      }else{
        this.field.rejectMotion(resident,progress,stepTime);
        track.point.copy(pointBefore);track.heading.copy(headingBefore);
        if(!resident.ocean&&!resident.river&&!resident.waterside&&!resident.visit?.from&&!track.phase?.collisionWait){
          track.phase={behavior:'watch',route:null,distance:0,remaining:.30+track.random()*.64,collisionWait:true};
        }
        if(previous)restorePose(model,previous);
        const restored=previous&&model.visible&&this.canOccupy(resident,readBody(model),occupied,previousSupport,false);
        if(restored){
          if(!resident.ocean&&!resident.waterside&&!resident.visit?.from)
            track.heading.set(Math.sin(model.rotation.y),0,Math.cos(model.rotation.y));
          occupied.set(resident,model.userData.collider);
        }else if(!resident.initialized||model.visible&&!resident.ocean||track.needsPlacement){
          occupied.delete(resident);
          resident.repositioned=true;
          if(this.findPlacement(resident,occupied,view)){
            resident.initialized=true;
            resident.behavior=getAnimal(id).behaviors[0];
          }else{
            model.visible=false;
            track.needsPlacement=!resident.ocean&&!resident.river;
          }
        }else if(!restored){
          model.visible=false;
          occupied.delete(resident);
          resident.initialized=false;
        }
      }
      const ground=this.landUnder(model.position.x,model.position.z);
      shadow.visible=model.visible&&(!motion.sea||!!resident.river)&&model.position.y-ground<(resident.river?.70:.63);
      shadow.position.set(model.position.x,ground+.033,model.position.z);
      shadow.rotation.z=-model.rotation.y;
      shadow.scale.set(resident.river?.24:id==='bear'?.78:.38,id==='muntjac'?.68:.51,1);
    }
  }

  draw(current, immediate = false) {
    const frameSeconds = clamp((current - this.lastFrame) / 1000, 0, .14);
    this.lastFrame = current;
    this.age = Math.max(0, (current - (this.start || current)) / 1000);
    const reduced = this.state.settings.reducedMotion;
    if(Math.abs(this.viewZoom-this.zoom)>.0002){
      this.viewZoom=THREE.MathUtils.lerp(this.viewZoom,this.zoom,immediate||reduced?1:1-Math.exp(-frameSeconds/.125));
      if(Math.abs(this.viewZoom-this.zoom)<.001) this.viewZoom=this.zoom;
      this.projectCamera();
    }
    const lightAge = current - this.lightChangedAt;
    if (lightAge <= 5400 || this.lightingSettled !== this.time) {
      const complete = reduced || lightAge >= 5200;
      this.updateLight(complete ? 1 : 1 - Math.exp(-frameSeconds / 1.30));
      if (complete) this.lightingSettled = this.time;
    }
    const water = this.water.material.uniforms;
    water.time.value = this.age; water.waterTime.value = this.age * (reduced ? .18 : 1);
    if(this.targetCurrent){
      const blend=reduced||immediate?1:1-Math.exp(-frameSeconds/.58);
      water.trench.value.z=THREE.MathUtils.lerp(water.trench.value.z,this.targetCurrent.length,blend);
      water.trench.value.w=THREE.MathUtils.lerp(water.trench.value.w,this.targetCurrent.strength,blend);
      water.trenchMotion.value.x=THREE.MathUtils.lerp(water.trenchMotion.value.x,this.targetCurrent.width,blend);
    }
    let shaking=0;
    if(this.terrainRise){
      const {start,duration}=this.terrainRise;
      const t=reduced?1:clamp((current-start)/duration,0,1);
      this.surface.update(.5-.5*Math.cos(Math.PI*t));
      shaking=Math.sin(t*Math.PI)**2;
      if(this.riverOpening) this.riverOpacity=THREE.MathUtils.smoothstep(t,.48,.98);
      if(t>=1){this.terrainRise=null;this.riverOpening=false;}
    }
    if(this.river) this.river.update(water.waterTime.value,this.riverOpening?this.riverOpacity??0:1,water.highlight.value);
    if(this.tweens.length){
      this.tweens=this.tweens.filter(({group,start,depth,duration})=>{
        const t=reduced?1:clamp((current-start)/duration,0,1);
        group.visible=t>.44;
        group.position.y=-depth*(1-THREE.MathUtils.smoothstep(t,.22,1));
        return t<1;
      });
    }
    for(const {model} of this.debris.values()){
      const base=Math.max(SEA_LEVEL,this.landUnder(model.position.x,model.position.z))+.085;
      const phase=model.userData.phase??0;
      model.position.y=base+(reduced?0:Math.sin(this.age*2.2+phase)*.018);
      if(model.userData.ring){
        const pulse=reduced?1:1+Math.sin(this.age*2.6+phase)*.14;
        model.userData.ring.scale.setScalar(pulse);
        model.userData.ring.material.opacity=reduced?.30:.24+Math.sin(this.age*2.6+phase)*.14;
      }
      for(const wisp of model.userData.stink??[]){
        const cycle=((this.age*(reduced?.18:.58)+wisp.phase)%1+1)%1;
        wisp.mesh.position.set(
          wisp.ox+Math.sin(cycle*TAU+phase)*.045,
          .14+cycle*.42,
          wisp.oz+Math.cos(cycle*TAU+phase)*.04,
        );
        const s=.55+cycle*.75;
        wisp.mesh.scale.set(s,s*1.2,s);
        wisp.mesh.material.opacity=Math.sin(cycle*Math.PI)*.52;
      }
    }
    if(this.clearingLitter?.length){
      this.clearingLitter=this.clearingLitter.filter(item=>{
        const t=clamp((current-item.start)/item.duration,0,1);
        if(t>=1){
          this.world.remove(item.model);
          disposeCustom(item.model);
          return false;
        }
        const easeOut=1-(1-t)**3;
        item.model.position.y=item.startY+easeOut*1.65;
        item.model.rotation.y+=frameSeconds*4.8;
        const pop=t<.28?THREE.MathUtils.lerp(1,1.22,t/.28):THREE.MathUtils.lerp(1.22,.52,(t-.28)/.72);
        item.model.scale.setScalar(item.startScale*pop);
        const fade=t<.42?1:1-THREE.MathUtils.smoothstep(t,.42,1);
        for(const {mat,baseOpacity} of item.materials) mat.opacity=baseOpacity*fade;
        return true;
      });
    }
    this.field.advance(frameSeconds);
    this.locateAnimals(current, frameSeconds * (reduced ? .65 : 1), reduced ? .36 : 1);
    this.oceanEvents(reduced);
    const pixelScale=this.height/this.span;
    const canopyOpening=THREE.MathUtils.smoothstep(this.viewZoom,1.72,4.45);
    for(const {group,features,terrain} of this.scenery.values()) for(const piece of [group,...features.map(feature=>feature.group)]){
      const nearby=piece.userData.grass?[...this.residents.values()].filter(({model,shadow})=>shadow.visible &&
        Math.abs(terrain.x-model.position.x)<terrain.rx+1.5 && Math.abs(terrain.z-model.position.z)<terrain.rz+1.5):[];
      setGrassDetail(piece,pixelScale,nearby);
      setCanopyDetail(piece,canopyOpening);
      for(const {mesh,x,z,phase} of piece.userData.ripples){
        const wave=Math.sin(this.age*(reduced?.14:.8)+phase);
        mesh.scale.set(x*(1+wave*.075),z*(1+wave*.075),1);
        mesh.material.opacity=.26+wave*.13;
      }
      for(const pool of piece.userData.drinkRipples){
        const {mesh,x,z,rx,rz}=pool;
        const origin=piece.getWorldPosition(new THREE.Vector3());
        const drinking=[...this.residents.values()].find(({behavior,model})=>model.visible&&behavior.key==='drink'&&
          Math.hypot((model.position.x-origin.x-x)/(rx+1.7),(model.position.z-origin.z-z)/(rz+1.7))<1.09);
        if(drinking && current>pool.started+1650){
          const px=drinking.model.position.x-origin.x-x,pz=drinking.model.position.z-origin.z-z;
          const r=Math.hypot(px/rx,pz/rz)||1;
          mesh.position.x=x+px/r*.86; mesh.position.z=z+pz/r*.86;
          pool.started=current;
        }
        const t=(current-pool.started)/1500;
        mesh.visible=t<1 && !reduced;
        if(mesh.visible){ mesh.scale.setScalar(.12+t*.42); mesh.material.opacity=.45*Math.sin(Math.PI*t)**.9; }
      }
    }
    this.effects = this.effects.filter(effect => {
      const t = (current - effect.start) / effect.duration;
      if (t >= 1 || reduced) { this.world.remove(effect.group); effect.dispose(); return false; }
      if (t >= 0) { effect.group.visible = true; effect.update(t); }
      return true;
    });
    const followed = this.subjectByKey(this.following);
    if(this.following&&!followed) this.follow(null);
    const model = followed?.model;
    const followedId = followed?.id ?? model?.userData.animal;
    const focus = model ? this.subjectWorldPos(followed).add(new THREE.Vector3(0,(markerHeight[followedId]??.8)*(followed.guest?.34:.40),0)) : this.target;
    this.center.lerp(focus, immediate || reduced ? 1 : .25);
    const distance = 90, wobble = shaking * Math.sin(this.age * 22) * .075;
    this.camera.position.set(this.center.x + Math.sin(this.direction) * Math.cos(this.tilt) * distance + wobble, this.center.y + Math.sin(this.tilt) * distance + wobble * .5, this.center.z + Math.cos(this.direction) * Math.cos(this.tilt) * distance);
    this.camera.lookAt(this.center); this.camera.updateMatrixWorld();
    this.renderer.render(this.world, this.camera);
    if (this.mode === 'photo') this.callbacks.onFramedWildlife?.(this.framedWildlife());
    const map=this.mode==='home';
    const site=map&&this.restorationPoint();
    const restoration=site?this.project(site):null;
    if(restoration){
      const {x,y}=restoration;
      restoration.visible&&=x>=77&&x<=this.width-77&&y>=120&&y<=this.height-62;
    }
    this.callbacks.onRestorationPosition?.(restoration,this.center.distanceToSquared(this.target)<.20);
    if(this.callbacks.onLitterPositions){
      this.callbacks.onLitterPositions(map?[...this.debris.values()].map(({id,style,model})=>({id,style,
        point:this.project(model.position.clone().add(new THREE.Vector3(0,.92,0)))})):[]);
    }
    if(this.bottle?.visible&&this.mode==='home') this.callbacks.onBottlePosition?.(this.project(this.bottle.position.clone().add(new THREE.Vector3(0,.26,0))));
    if(this.wetland?.group.visible && this.mode==='home'){
      this.callbacks.onLagoonPosition?.(this.project(this.wetland.marker));
    }else this.callbacks.onLagoonPosition?.(null);
    if(this.callbacks.onHeartPositions){
      const now=Date.now(), active=[];
      if(map) for(const [id,heart] of Object.entries(this.state.fieldHearts)){
        if(now<heart.opensAt||now>=heart.opensAt+FIELD_HEART_MS) continue;
        active.push({id,point:this.animalMarker(this.residents.get(id))});
      }
      this.callbacks.onHeartPositions(active);
    }
    const event = this.arrival;
    const arrival = event && current < event.end && current >= event.start ? this.animalMarker(this.residents.get(event.key)) : null;
    this.callbacks.onArrivalPosition?.(event?.key, arrival);
  }

  framedWildlife() {
    if (this.following) {
      const resident = this.subjectByKey(this.following);
      return resident?.model.visible ? resident : null;
    }
    if (!this.photoFrame) return null;
    const frameX = this.photoFrame.width / this.width;
    const frameY = this.photoFrame.height / this.height;
    let closest = null, distance = Infinity;
    for (const resident of [...this.residents.values(),...this.field.guests,...this.wetlandActors()]) {
      if (!resident.model.visible) continue;
      const position = this.subjectWorldPos(resident);
      position.y += (markerHeight[resident.id]??.8) * (resident.guest?.28:.39);
      const coords = position.project(this.camera);
      const x = coords.x / frameX, y = coords.y / frameY;
      if (Math.abs(x) > 1 || Math.abs(y) > 1 || Math.abs(coords.z) >= 1) continue;
      const offset = Math.hypot(x, y);
      if (offset < distance) { distance = offset; closest = resident; }
    }
    return closest;
  }

  capture() {
    const subject = this.framedWildlife();
    if (!subject) return null;
    // Redraw the visible pose and camera so a shutter press captures the same frame.
    this.renderer.render(this.world, this.camera);
    const image = document.createElement('canvas');
    image.width = PHOTO_WIDTH; image.height = PHOTO_HEIGHT;
    const ctx = image.getContext('2d');
    const source = this.canvas;
    const width = this.photoFrame.width / this.width * source.width;
    const height = this.photoFrame.height / this.height * source.height;
    ctx.drawImage(source, (source.width - width) / 2, (source.height - height) / 2, width, height, 0, 0, image.width, image.height);
    return { subject, image: image.toDataURL('image/jpeg', .73) };
  }
}

// Use the same sculptures in the atlas and in the field, under a neutral light.
function renderPortrait(renderer, kind, id) {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#fff5dc', '#9fa59b', 2.36));
  const key = new THREE.DirectionalLight('#fff4dd', 2.4); key.position.set(-3, 6, 4); scene.add(key);
  const fill = new THREE.DirectionalLight('#cfebe7', .81); fill.position.set(4, 2, -3); scene.add(fill);
  const model = kind === 'animal' ? animalModel(id) : plantModel(id, 71);
  scene.add(model);
  if (kind === 'animal') poseAnimal(model,'watch',0);
  model.rotation.y = ['whale','salmon'].includes(id) ? -.95 : kind==='plant' ? .3 : ['civet','leopardcat','bear'].includes(id) ? .32 : -.37;
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  const aspect = renderer.domElement.width / renderer.domElement.height;
  const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, .2, 25);
  camera.position.set(center.x + 2.7, center.y + 1.42, center.z + 4.0); camera.lookAt(center);
  camera.updateMatrixWorld();
  const viewBounds = new THREE.Box2();
  const vertex = new THREE.Vector3();
  model.traverseVisible(mesh => {
    if (!mesh.isMesh) return;
    const coordinates = mesh.geometry.getAttribute('position');
    const toView = new THREE.Matrix4().multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld);
    for (let i = 0; i < coordinates.count; i++) {
      mesh.getVertexPosition(i,vertex).applyMatrix4(toView);
      viewBounds.expandByPoint(vertex);
    }
  });
  const viewCenter = viewBounds.getCenter(new THREE.Vector2()), size = viewBounds.getSize(new THREE.Vector2());
  const halfHeight = Math.max(size.y, size.x / aspect) * .58;
  camera.left = viewCenter.x - halfHeight * aspect; camera.right = viewCenter.x + halfHeight * aspect;
  camera.bottom = viewCenter.y - halfHeight; camera.top = viewCenter.y + halfHeight;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL('image/webp', .88);
}

export function renderPortraitAtlas(entries) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(340, 252);
  renderer.setClearColor('#ffffff', 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const result = {};
  for (const [kind, id] of entries) result[id] = renderPortrait(renderer, kind, id);
  renderer.dispose();
  return result;
}
