import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Group, Mesh, BoxGeometry, Texture, Vector3 } from 'three';
import { HABITATS } from '../src/data.js';
import { inviteSpoonbills, newGame } from '../src/game.js';
import { HEAD_LIMITS, animalModel, poseAnimal } from '../src/models.js';
import { createIslandSurface } from '../src/landscape.js';
import { oceanSurface } from '../src/terrain.js';
import { IslandWildlife } from '../src/ecosystem.js';
import { IslandScene } from '../src/scene.js';
import { riverAt } from '../src/river-course.js';
import { bodiesOverlap, IslandCollisions, readBody, rememberPose, solidMesh, sweepBody } from '../src/collision.js';

test('地面路徑的兩端都空曠時，移動中的模型仍能偵測到中間的細樹枝',()=>{
  const scene=new IslandCollisions(()=>-5);
  const branch=new Mesh(new BoxGeometry(.10,.62,.13));
  branch.position.y=.25;
  const group=new Group();
  scene.setSolids([{...solidMesh(branch,new Vector3()),x:0,z:0,piece:group,parent:group}]);
  const frog=animalModel('frog');
  poseAnimal(frog,'watch',0);
  frog.position.x=-.71;
  const body=readBody(frog);
  assert.equal(scene.solidHit(body),null);
  rememberPose(frog);
  frog.position.x=.71;
  readBody(frog);
  assert.equal(scene.solidHit(body),null);
  sweepBody(body);
  assert.ok(scene.solidHit(body,null,true));
});

test('鯨魚翻尾與另一隻鯨魚靠近時，依實際姿勢和上下高度偵測重疊',()=>{
  const lead=animalModel('whale'), next=animalModel('whale');
  poseAnimal(lead,'dive',0);
  poseAnimal(next,'swim',0);
  lead.rotation.order='YXZ';
  lead.rotation.x=.75;
  const tail=lead.userData.rig.tailBones.at(-1);
  lead.updateMatrixWorld(true);
  next.position.copy(tail.getWorldPosition(new Vector3())).add(new Vector3(0,0,1.3));
  assert.ok(bodiesOverlap(readBody(lead),readBody(next)));
  next.position.y-=12;
  assert.equal(bodiesOverlap(readBody(lead),readBody(next)),false);
});

function island() {
  const surface=createIslandSurface();
  const scene=Object.assign(Object.create(IslandScene.prototype),{
    state:newGame(),world:new Group(),subjects:new Group(),scenery:new Map(),residents:new Map(),
    surface,collisions:new IslandCollisions(surface.height),time:'day',motionSeed:67119,age:0,
    subjectShadow:new Texture(),water:oceanSurface(surface.shore),height:720,span:30,callbacks:{},
  });
  scene.field=new IslandWildlife(scene);
  scene.state.settings.reducedMotion=true;
  for(const area of HABITATS){
    const level=area.id==='dune'?49:100;
    scene.state.habitats[area.id]={level,animalLevel:25,restoredAt:0};
  }
  scene.state.lagoon={restoredAt:0,nextVisitAt:0,visit:null};
  scene.sync();
  return scene;
}

test('滿員棲地活動、點擊反應和陸地升級期間維持佈景與個體間距',()=>{
  const scene=island(), traveled=new Map(), observed=new Map();
  for(let frame=0;frame<930;frame++){
    scene.age=frame*.115;
    if(frame===275){
      scene.state.habitats.dune.level=50;
      scene.sync({changedArea:'dune',milestones:[50]});
    }
    if(frame%61===12){
      const resident=[...scene.residents.values()][(frame*7)%scene.residents.size];
      if(resident.model.visible){resident.alertFrom=frame*115;scene.field.react(resident);}
    }
    if(frame===415)scene.time='dusk';
    scene.field.advance(.115);
    scene.locateAnimals(frame*115,.115,1);
    if(frame%7) continue;
    const visible=[...scene.residents.values(),...scene.field.guests].filter(resident=>resident.model.visible);
    for(const [index,resident] of visible.entries()){
      const body=readBody(resident.model), key=resident.key;
      assert.equal(scene.collisions.solidHit(body,resident.support),null,key+' penetrates scenery');
      assert.ok(scene.collisions.groundLift(body,!!resident.ocean)<.009,key+' penetrates terrain');
      if(resident.river){
        const surface=riverAt(body.bounds.max.z,resident.area.terrain.stage);
        assert.ok(surface&&body.bounds.max.y<surface.y,key+' stays entirely beneath the river surface');
      }
      for(const other of visible.slice(index+1))
        assert.equal(bodiesOverlap(body,other.model.userData.collider),false,`${key} and ${other.key}`);
      if(!resident.guest && resident.id!=='frog'){
        const previous=traveled.get(key);
        const distance=previous?.position.distanceTo(resident.model.position)??0;
        traveled.set(key,{position:resident.model.position.clone(),distance:(previous?.distance??0)+distance});
      }
      observed.set(key,(observed.get(key)??0)+1);
    }
  }
  for(const resident of scene.residents.values()){
    const mobile=traveled.get(resident.key)?.distance??0;
    assert.ok((observed.get(resident.key)??0)>42,resident.key+' remains visible during play');
    if(!['frog','magpie'].includes(resident.id)) assert.ok(mobile>2.4,resident.key+' keeps moving after yielding');
  }
});

test('滿島模擬中每隻動物的頭頸角度都在解剖範圍內，不會扭轉過頭',()=>{
  const scene=island();
  for(let frame=0;frame<900;frame++){
    scene.age=frame*.06;
    if(frame%47===9){
      const resident=[...scene.residents.values()][(frame*7)%scene.residents.size];
      if(resident.model.visible){resident.alertFrom=frame*60;scene.field.react(resident);}
    }
    scene.field.advance(.06);
    scene.locateAnimals(frame*60,.06,1);
    for(const resident of scene.residents.values()){
      const rig=resident.model.userData.rig, limit=HEAD_LIMITS[resident.id];
      if(!rig.head||!limit||rig.rearAmount>0) continue;
      const {x,y,z}=rig.head.rotation, key=`${resident.key} frame ${frame}`;
      assert.ok(Math.abs(y)<=limit.yaw+1e-6,key+' head yaw '+y.toFixed(3));
      assert.ok(x>=limit.pitch[0]-1e-6&&x<=limit.pitch[1]+1e-6,key+' head pitch '+x.toFixed(3));
      assert.ok(Math.abs(z)<=limit.roll+1e-6,key+' head roll '+z.toFixed(3));
      for(const {ear} of rig.ears) assert.ok(Math.abs(ear.rotation.y)<=.46,key+' ear turn');
    }
  }
});

test('潟湖小動物持續出現，琵鷺落地收翅並在水面掃食',()=>{
  const scene=island(), wetland=scene.wetland;
  assert.ok(inviteSpoonbills(scene.state,0));
  const visit=scene.state.lagoon.visit;
  assert.equal(wetland.locals.length,12);
  const travel=new Map(), submersions=new Set();
  // 每隻琵鷺依自己的行程輪流覓食、理羽、休息；一輪約 45 秒，要看完一輪才知道每隻都會掃食。
  for(let frame=0;frame<860;frame++){
    const age=frame*.077;
    const positions=wetland.locals.map(animal=>animal.model.position.clone());
    wetland.update(age*1000,age,visit,false,scene.collisions,new Map());
    for(const actor of wetland.actors) assert.ok(actor.behavior.title&&actor.behavior.note,`${actor.id} ${actor.behavior.key} has a name`);
    for(const [index,actor] of wetland.locals.entries()){
      assert.ok(actor.model.visible);
      const step=positions[index].distanceTo(actor.model.position);
      assert.ok(step<.12);
      travel.set(actor,(travel.get(actor)??0)+step);
    }
    if(frame%5===0){
      const occupied=wetland.actors.filter(actor=>actor.model.visible).map(actor=>readBody(actor.model));
      for(const [index,body] of occupied.entries()){
        assert.equal(scene.collisions.solidHit(body),null);
        assert.ok(occupied.slice(index+1).every(other=>!bodiesOverlap(body,other)));
      }
    }
    if(age*1000>visit.arrivesAt+3500){
      for(const bird of wetland.birds){
        assert.ok(bird.model.visible);
        const tip=bird.head.localToWorld(new Vector3(0,-.041,.585));
        if(Math.abs(bird.head.rotation.y)>.29 && tip.y<wetland.water && tip.y>wetland.water-.18) submersions.add(bird);
      }
    }
  }
  assert.ok([...travel.values()].every(distance=>distance>2.5));
  assert.equal(submersions.size,wetland.birds.length);
  const bird=wetland.birds[0];
  const wingspan=age=>{
    wetland.moveBird(bird,age*1000,age,visit,false);
    bird.model.rotation.y=0;
    bird.model.updateWorldMatrix(true,true);
    const box=bird.wings.reduce((bounds,{wing})=>bounds.expandByObject(wing),new Box3());
    return box.max.x-box.min.x;
  };
  const flying=Math.max(...Array.from({length:12},(_,i)=>wingspan(4+i*.052))), wading=Math.min(...Array.from({length:24},(_,i)=>wingspan(22+i*2)));
  assert.ok(flying>1.6 && wading<1 && wading/flying<.60, `wingspan in flight ${flying}, wingspan while wading ${wading}`);
});
