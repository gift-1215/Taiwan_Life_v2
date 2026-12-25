import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { ANIMALS, HABITATS, LAGOON_ANIMALS } from '../src/data.js';
import { animalModel, poseAnimal } from '../src/models.js';
import { ISLAND_AREAS, LAND_SCALE, createIslandSurface, islandField } from '../src/landscape.js';
import { createTerrain, terrainAir, terrainFeature, terrainInterest, terrainObstacles } from '../src/terrain.js';
import { bodyRoom, hoofContact, roamingPose, roamingSpace, roamingTrack, routeSample, updateRoamingSpace } from '../src/roaming.js';

const layouts = new Map();
function landscape(areas, stage = 0) {
  const key=`${areas.length}:${stage}`;
  if(layouts.has(key)) return layouts.get(key);
  const terrains=ISLAND_AREAS.slice(0,areas.length).map(area=>({...area,stage}));
  const surface=createIslandSurface();
  surface.set(islandField(terrains));
  const layout=terrains.map(area=>[area,createTerrain(area,surface.target),Array.from({length:stage},(_,index)=>terrainFeature(area,index+1,surface.target))]);
  const data={
    terrains,obstacles:layout.flatMap(args=>terrainObstacles(...args)),interest:layout.flatMap(args=>terrainInterest(...args)),
    options:{height:surface.target,air:layout.flatMap(args=>terrainAir(...args))},
  };
  layouts.set(key,data);
  return data;
}

const { terrains:[foothill], obstacles, options:meadow }=landscape(HABITATS.slice(0,1));
const clearing=roamingSpace(foothill,'muntjac',obstacles,[],meadow);

test('山羌沿空地走動，會停下並靠近樟樹擦出氣味', () => {
  assert.ok(Math.abs(LAND_SCALE ** 2 - 10) < 1e-8);
  const track = roamingTrack(clearing, 0, 12380);
  const initial = track.point.clone();
  for (let frame = 0; frame < 30; frame++) roamingPose(track, .10);
  assert.ok(track.point.distanceTo(initial) > 2.4, 'A muntjac travels several strides in three seconds');
  for (let frame = 0; frame < 2300; frame++) {
    const pose = roamingPose(track, .10);
    assert.ok(clearing.clear(pose.point.x, pose.point.z));
    if (pose.behavior === 'special') {
      const position = pose.point.clone();
      const tree = clearing.anchors[0];
      assert.ok(Math.hypot(tree.x - position.x, tree.z - position.z) < 1.5);
      assert.deepEqual(roamingPose(track, .10).point.toArray(), position.toArray());
      return;
    }
  }
  assert.fail('The muntjac should sometimes leave a scent mark by the tree');
});

test('腳蹄碰地時位置不滑動，抬起後才移到下一步', () => {
  const { route } = roamingPose(roamingTrack(clearing, 0, 12380), 0);
  const first = hoofContact(route, 4 * .73 + .05, .177, .322, 0);
  const second = hoofContact(route, 4 * .73 + .35, .177, .322, 0);
  assert.equal(first.lift, 0);
  assert.deepEqual(first.point.toArray(), second.point.toArray());
  const stepping = hoofContact(route, 4 * .73 + .58, .177, .322, 0);
  assert.ok(stepping.lift > .05 && stepping.point.distanceTo(first.point) > .15);
});

test('八種動物的路線會繞過水池、岩壁、樹木和新增地形上的障礙', () => {
  const { terrains, obstacles, interest, options } = landscape(HABITATS, 3);
  for (const terrain of terrains) {
    const space = roamingSpace(terrain, terrain.animal, obstacles, interest, options);
    if(space.marine) continue;
    assert.ok(space.nodes.length > 25, terrain.id);
    for (const index of [0, 3]) {
      const track = roamingTrack(space, index, 46_500 + terrain.seed * 79 + index * 38, [], 'dusk');
      const kinds = new Set();
      for (let frame = 0; frame < 1800; frame++) {
        const pose = roamingPose(track, .10, 'dusk');
        if (space.perches.length) assert.ok(space.airspace.clear(pose.point), `${terrain.id} step ${frame} enters a tree or the land`);
        else assert.ok(space.clear(pose.point.x, pose.point.z), `${terrain.id} step ${frame} touches an obstacle`);
        kinds.add(pose.behavior);
      }
      assert.ok(kinds.size >= 3, `${terrain.id} should have a varied routine`);
    }
  }
});

test('新增物件後會重新尋路，個體與時段也會改變活動節奏', () => {
  const deer = roamingTrack(clearing, 0, 3370);
  const { route } = roamingPose(deer, 0);
  const { point } = routeSample(route, route.length * .65);
  const barrier = { x: point.x, z: point.z, rx: .80, rz: .80, kind: 'cliff' };
  const revised = roamingSpace(foothill,'muntjac',[...obstacles,barrier],[],meadow);
  updateRoamingSpace(deer, revised);
  for (let frame = 0; frame < 500; frame++) {
    const pose = roamingPose(deer, .10, 'day');
    assert.ok(revised.clear(pose.point.x, pose.point.z));
  }

  const { terrains: [, canopy], obstacles: wild, interest, options } = landscape(HABITATS.slice(0, 2));
  const space = roamingSpace(canopy, 'magpie', wild, interest, options);
  const a = roamingTrack(space, 0, 5514, [], 'day');
  const b = roamingTrack(space, 0, 5514, [], 'night');
  const c = roamingTrack(space, 1, 139541, [a.point], 'day');
  assert.ok(a.point.distanceTo(c.point) > 1.6);
  const walked = { day: 0, night: 0 };
  for (let frame = 0; frame < 1400; frame++) {
    if (roamingPose(a, .10, 'day').route) walked.day++;
    if (roamingPose(b, .10, 'night').route) walked.night++;
  }
  assert.ok(walked.day > walked.night * 1.8);
});

test('四隻同棲地的動物錯身時會停下讓路，且能繼續移動', () => {
  const herd = [];
  const clearance = clearing.profile.clearance;
  for (let i=0;i<4;i++) herd.push(roamingTrack(clearing,i,4500+i,herd.map(animal=>animal.point)));
  const origins = herd.map(animal=>animal.point.clone());
  const motion = [0,0,0,0];
  for (let frame=0;frame<2600;frame++) {
    for (const [index,animal] of herd.entries()) {
      const neighbors = herd.filter(other=>other!==animal);
      const pose = roamingPose(animal,.09,'day',point=>neighbors.every(other=>bodyRoom(point,clearance,other.point,clearance)));
      assert.ok(neighbors.every(other=>bodyRoom(pose.point,clearance,other.point,clearance)));
      motion[index] += pose.point.distanceTo(origins[index]);
      origins[index].copy(pose.point);
    }
  }
  assert.ok(motion.every(distance=>distance>22));
});

test('池畔、草窩和穿山甲洞口會成為棲地活動目的地', () => {
  const { terrains, obstacles, interest, options } = landscape(HABITATS);
  for (const [index,kind,behavior] of [[0,'water','drink'],[3,'form','rest'],[4,'den','rest']]) {
    const area=terrains.filter(place=>place.animal!=='salmon')[index], space=roamingSpace(area,area.animal,obstacles,interest,options);
    const feature = space.interest.find(site=>site.kind===kind);
    assert.ok(feature,area.name);
    const resident = roamingTrack(space,0,67319,[],'dusk');
    let visited = false;
    for (let i=0;i<2900;i++) {
      const pose = roamingPose(resident,.12,'dusk');
      if (pose.behavior===behavior && Math.hypot(pose.point.x-feature.x,pose.point.z-feature.z)<(feature.rx+space.profile.clearance+.55)) {
        visited = true; break;
      }
    }
    assert.ok(visited,kind);
  }
});

test('動物的頭、軀幹與四肢都在同一片連續網格上', () => {
  // 潟湖的琵鷺、彈塗魚和招潮蟹由 wetland-models.js 另外建立，不走這條連續蒙皮的流程。
  for (const { id } of ANIMALS.filter(animal => !LAGOON_ANIMALS.has(animal.id))) {
    const model = animalModel(id), skin = model.children.find(object=>object.isSkinnedMesh);
    const count = skin.geometry.getAttribute('position').count, faces = skin.geometry.index.array;
    const group = Array.from({ length:count },(_,index)=>index);
    const root = index => {
      while (group[index] !== index) { group[index] = group[group[index]]; index = group[index]; }
      return index;
    };
    for (let i=0;i<faces.length;i+=3) {
      group[root(faces[i+1])] = root(faces[i]);
      group[root(faces[i+2])] = root(faces[i]);
    }
    assert.equal(new Set(group.map((_,index)=>root(index))).size,1,id);
    poseAnimal(model,'walk',1,1,.4,.89,.38);
    model.updateMatrixWorld(true);
    for (let index=0;index<count;index+=23) assert.ok(skin.getVertexPosition(index,new Vector3()).toArray().every(Number.isFinite),id);
  }
});

test('山羌受驚時會從伏地抬起身子並朝聲音轉頭', () => {
  const model = animalModel('muntjac');
  const { body, head } = model.userData.rig;
  poseAnimal(model, 'rest', 0);
  const resting = body.position.y;
  poseAnimal(model, 'muntjac-alert', 0, 1, 0, 1, -.7);
  assert.ok(body.position.y - resting > .20);
  assert.ok(head.rotation.x < 0);
  assert.equal(head.rotation.y, -.42);
});


test('五隻藍鵲能同時找空枝停棲，飛行、起降都避開實際植被', () => {
  for(const stage of [0,1,2,3]){
    const {terrains:[,area],obstacles,interest,options}=landscape(HABITATS,stage);
    const space=roamingSpace(area,area.animal,obstacles,interest,options);
    assert.ok(space.perches.length>=7, `Lv stage ${stage} should have spare perches`);
    const flock=[], checked=new Set();
    for(let index=0;index<5;index++) flock.push(roamingTrack(space,index,41909+index*711,flock.map(bird=>bird.point)));
    const radius=space.profile.clearance;
    const flown=Array(5).fill(0);
    for(let frame=0;frame<1750;frame++){
      for(const [index,bird] of flock.entries()){
        const others=flock.filter(other=>other!==bird);
        const room=(point,reserving)=>others.every(other=>bodyRoom(point,radius,other.point,radius)&&
          (!reserving||!other.phase?.destination||bodyRoom(point,radius,other.phase.destination,radius)));
        const pose=roamingPose(bird,.10,'day',room);
        assert.ok(space.airspace.clear(pose.point));
        assert.ok(room(pose.point,false));
        if(!pose.route) continue;
        flown[index]++;
        if(checked.has(pose.route)) continue;
        checked.add(pose.route);
        for(let distance=0;distance<=pose.route.length;distance+=.12) assert.ok(space.airspace.clear(routeSample(pose.route,distance).point));
      }
    }
    assert.ok(flown.every(frames=>frames>200), `Lv stage ${stage}: ${flown}`);
  }
});
