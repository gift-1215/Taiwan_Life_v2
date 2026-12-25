import test from 'node:test';
import { HOME_TILT, HOME_YAW } from '../src/camera.js';
import assert from 'node:assert/strict';
import { Box3, Group, Matrix4, Ray, Vector3 } from 'three';
import { ISLAND_AREAS, SEA_LEVEL, createIslandSurface, islandField } from '../src/landscape.js';
import { createTerrain, terrainAir, terrainFeature, terrainInterest, terrainObstacles } from '../src/terrain.js';
import { bodyRoom, roamingPose, roamingSpace, roamingTrack } from '../src/roaming.js';
import { IslandWildlife } from '../src/ecosystem.js';
import { animalModel, poseAnimal } from '../src/models.js';
import { cruiseWhale, insideWhaleCurrent, whaleCurrent, whaleSurfacePose } from '../src/marine.js';
import { purplePassage } from '../src/coast-events.js';

function fixture(stage) {
  const areas=ISLAND_AREAS.filter(area=>area.animal).map(area=>({...area,stage}));
  const surface=createIslandSurface();
  surface.set(islandField(areas));
  const layouts=areas.map(area=>[
    area, createTerrain(area,surface.target),
    Array.from({length:stage},(_,i)=>terrainFeature(area,i+1,surface.target)),
  ]);
  const obstacles=layouts.flatMap(parts=>terrainObstacles(...parts));
  const air=layouts.flatMap(parts=>terrainAir(...parts));
  const scene={
    world:new Group(), subjects:new Group(), scenery:new Map(), residents:new Map(),
    surface, landUnder:surface.height, motionSeed:5252, time:'night',
  };
  const wildlife=new IslandWildlife(scene);
  for(const parts of layouts){
    const [terrain,group]=parts, {id,animal}=terrain;
    const space=roamingSpace(terrain,animal,obstacles,terrainInterest(...parts),{air,height:surface.target});
    const known={terrain,group,space};
    scene.scenery.set(id,known);
    const occupied=[];
    for(let index=0;index<(animal==='magpie'?2:1);index++){
      const track=roamingTrack(space,index,1539+terrain.seed*31+index,occupied,'night');
      occupied.push(track.point);
      const resident={id:animal,index,area:known,track,model:new Group()};
      scene.residents.set(animal+':'+index,resident);
      wildlife.prepare(resident);
    }
  }
  return { layouts,scene,wildlife };
}

test('原始和大升級棲地都能完成挖洞、成熟蟻窩、狩獵、上樹和水邊行為', () => {
  for(const stage of [0,3]){
    const {scene,wildlife}=fixture(stage);
    const seen=new Map(), positions=new Map(), height=new Map(), hatchlings=new Set(), seenPoses=new Set();
    const needs = new Map([
      ['hare',['shelter']],['pangolin',['dig','den']],['frog',['insect','splash']],
      ['bear',['stand','honey']],['civet',['fruit']],['leopardcat',['hunt']],
      ['magpie',['squabble']],['turtle',['swim','nest']],['whale',['swim','blow','dive']],
    ]);
    for (let tick=0;tick<4900;tick++) {
      wildlife.advance(.12);
      for(const resident of scene.residents.values()){
        const {id,track,area,model}=resident, {terrain}=area;
        const room=point=>!wildlife.blocks(resident,point)&&[...scene.residents.values()].every(other=>
          other===resident||other.id!==id||bodyRoom(point,track.space.profile.clearance,other.track.point,other.track.space.profile.clearance));
        const motion=wildlife.motion(resident,.12,'night',room)??roamingPose(track,.12,'night',room);
        const {x,z}=motion.point;
        const onGround=scene.landUnder(terrain.x+x,terrain.z+z);
        const y=motion.absolute||track.space.airspace?motion.point.y:onGround;
        model.position.set(terrain.x+x,y,terrain.z+z);
        model.visible=!motion.hidden;
        height.set(id,Math.max(height.get(id)??-100,y));
        if(!seen.has(id))seen.set(id,new Set());
        if(model.visible)seen.get(id).add(motion.behavior);
        if(model.visible && motion.pose) seenPoses.add(motion.pose);
        if(motion.behavior==='dig'){
          const nest=resident.visit.event;
          assert.ok(wildlife.age-nest.createdAt>=43);
          assert.ok(Math.hypot(x-nest.site.x,z-nest.site.z)<1.04);
        }
        if(id==='whale') assert.ok(onGround<SEA_LEVEL && insideWhaleCurrent(x,z,whaleCurrent(1)));
        if(id==='turtle'||id==='whale'){
          const record=positions.get(id)??{left:false,right:false};
          if(motion.sea && motion.heading.x<-.46) record.left=true;
          if(motion.sea && motion.heading.x>.46) record.right=true;
          positions.set(id,record);
        }
      }
      for(const guest of wildlife.guests)if(guest.model.visible)hatchlings.add(guest.behavior.key);
    }
    for(const [id,behaviors] of needs){
      for(const key of behaviors)assert.ok(seen.get(id)?.has(key),`stage ${stage}: ${id} should show ${key}`);
    }
    assert.ok(height.get('bear')>7.0,'the bear climbs the ramp to the high forest');
    assert.ok(hatchlings.has('hatch')&&hatchlings.has('rush'));
    for(const detail of ['frog-swim','grab','chase']) assert.ok(seenPoses.has(detail),detail);
    for(const id of ['turtle','whale']) assert.deepEqual(positions.get(id),{left:true,right:true},id);
  }
});

test('海流每級延長，鯨尾出水後有下潛和重新浮出的連續姿態',()=>{
  for(const level of [1,10,25,50,100,120]){
    const before=whaleCurrent(level), after=whaleCurrent(level+1);
    assert.ok(after.length>before.length && after.strength>before.strength);
  }
  assert.ok(whaleSurfacePose(9,0).showFlukes);
  assert.ok(whaleSurfacePose(17,0).hidden);
  assert.ok(!whaleSurfacePose(31,0).hidden);
});

test('抹香鯨換目的地與躲避障礙時仍會沿弧線前進',()=>{
  const ocean={point:new Vector3(0,0,-12),heading:new Vector3(1,0,0),distance:0};
  const current=whaleCurrent(1), interval=.08;
  const safe=point=>insideWhaleCurrent(point.x,point.z,current);
  const room=point=>Math.hypot(point.x-4,point.z+12)>2.0;
  const targets=[[10,-12],[-8,1],[6,12],[-7,-3],[0,-19]];
  let cursor=0, signedTurns=0, lastRate=0;
  for(let frame=0;frame<1530;frame++){
    if(frame%49===0) { ocean.destination=null; ocean.planTime=0; }
    const before=ocean.heading.clone(), previous=ocean.point.clone();
    cruiseWhale(ocean,interval,2,()=>{
      const [x,z]=targets[cursor++%targets.length];
      return new Vector3(x,0,z);
    },safe,room);
    const yaw=Math.atan2(before.z*ocean.heading.x-before.x*ocean.heading.z,before.dot(ocean.heading));
    assert.ok(Math.abs(yaw)<.266*interval);
    assert.ok(Math.abs(ocean.turnRate-lastRate)<=.291*interval);
    assert.ok(previous.distanceTo(ocean.point)<=2.01*interval);
    assert.ok(safe(ocean.point)&&room(ocean.point));
    if(Math.abs(yaw)>.009) signedTurns++;
    lastRate=ocean.turnRate;
  }
  assert.ok(signedTurns>130&&ocean.distance>100);
});

test('圓翅紫斑蝶以小型個體群飛，前後受兩道山肩遮蔽',()=>{
  for(const stage of [0,3]){
    const areas=ISLAND_AREAS.slice(0,ISLAND_AREAS.findIndex(area=>area.id==='turtle-shore')).map(area=>({...area,stage}));
    const {profile}=islandField(areas), mountain=areas.find(area=>area.id==='cloud-forest');
    const yaw=HOME_YAW, tilt=HOME_TILT, forward=new Vector3(Math.sin(yaw),Math.tan(tilt),Math.cos(yaw));
    const pass=purplePassage(), extent={minX:-60,maxX:55,minZ:-95,maxZ:85};
    const body=pass.flock.children.at(-1), matrix=new Matrix4();
    for(const [time,hidden] of [[0,true],[.49,false],[.999,true]]){
      pass.update(time,extent,mountain,profile,yaw,tilt,false);
      let invisible=0;
      for(let i=0;i<body.count;i+=7){
        body.getMatrixAt(i,matrix);
        const point=new Vector3().setFromMatrixPosition(matrix);
        const scale=new Vector3().setFromMatrixScale(matrix);
        assert.ok(scale.x<.28);
        assert.ok(point.y>profile(point.x,point.z));
        for(let distance=.3;distance<14;distance+=.24){
          const inFront=point.clone().addScaledVector(forward,distance);
          if(profile(inFront.x,inFront.z)>inFront.y){invisible++;break;}
        }
      }
      assert.equal(invisible,hidden?Math.ceil(body.count/7):0);
    }
  }
});

test('主視角看白鼻心的覓食樹時不會透過欒樹林', () => {
  const {layouts,scene}=fixture(3);
  const canopy=terrainAir(...layouts[1]).map(box=>new Box3(
    new Vector3(box.minX,box.minY,box.minZ),new Vector3(box.maxX,box.maxY,box.maxZ),
  ));
  const view=new Vector3(Math.sin(HOME_YAW)*Math.cos(HOME_TILT),Math.sin(HOME_TILT),Math.cos(HOME_YAW)*Math.cos(HOME_TILT));
  const known=scene.scenery.get('fern-ridge'),area=known.terrain;
  const feeding=known.space.interest.filter(site=>site.kind==='fruit-tree');
  assert.ok(feeding.length>=4);
  for(const site of feeding){
    const origin=new Vector3(area.x+site.x,site.y+.60,area.z+site.z+1.4);
    assert.ok(canopy.every(box=>!new Ray(origin,view).intersectsBox(box)));
  }
});

test('石虎台地頂面有足夠的活動區，在主視角下看得見',()=>{
  for(const stage of [0,3]){
    const {layouts,scene}=fixture(stage);
    const area=scene.scenery.get('ridge'), {terrain,space}=area;
    const watch=new Vector3(Math.sin(HOME_YAW)*Math.cos(HOME_TILT),Math.sin(HOME_TILT),Math.cos(HOME_YAW)*Math.cos(HOME_TILT));
    const solids=layouts.flatMap(parts=>terrainAir(...parts)).map(box=>new Box3(
      new Vector3(box.minX,box.minY,box.minZ),new Vector3(box.maxX,box.maxY,box.maxZ)));
    const clearing=space.nodes.filter(({point})=>Math.abs(point.x)<6 && point.z>0 && point.z<6);
    const visible=clearing.filter(({point})=>{
      const x=terrain.x+point.x,z=terrain.z+point.z,y=scene.landUnder(x,z);
      assert.ok(y>5.30 && y<6.9);
      const eye=new Vector3(x,y+.56,z), ray=new Ray(eye,watch);
      if(solids.some(box=>ray.intersectsBox(box))) return false;
      for(let t=.5;t<23;t+=.5){
        const ahead=ray.at(t,new Vector3());
        if(scene.landUnder(ahead.x,ahead.z)>ahead.y) return false;
      }
      return true;
    });
    assert.ok(clearing.length>90);
    assert.ok(visible.length>=clearing.length*.93);
  }
});

test('三種新尾巴有順著尾身彎曲的骨架和小幅連續移動', () => {
  for(const id of ['pangolin','civet','leopardcat']){
    const model=animalModel(id),tail=model.userData.rig.tailBones;
    let last, min=Infinity,max=-Infinity;
    for(let frame=0;frame<240;frame++){
      poseAnimal(model,frame<90?'walk':frame<150?'rest':'dig',frame/35,1,frame*.025);
      model.updateMatrixWorld(true);
      const end=tail.at(-1).getWorldPosition(new Vector3());
      if(last) assert.ok(end.distanceTo(last)<.13,id);
      min=Math.min(min,end.x);max=Math.max(max,end.x);
      last=end;
    }
    assert.ok(max-min>.016 && max-min<.46,id);
  }
});
