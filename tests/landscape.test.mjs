import test from 'node:test';
import assert from 'node:assert/strict';
import { ISLAND_AREAS, ISLAND_BOUNDS, SEA_LEVEL, createIslandSurface, islandField, featurePoint, primaryPool } from '../src/landscape.js';
import { RIVER_END, RIVER_START, SALMON_REACH, WATERFALL, riverAt, waterfallAt } from '../src/river-course.js';

const mainAreas = ISLAND_AREAS.filter(area=>area.style!=='lagoon');

function landCells(surface) {
  const cells = new Set();
  const {minX,maxX,minZ,maxZ}=ISLAND_BOUNDS;
  for (let z=minZ; z<=maxZ; z+=.5) {
    for (let x=minX; x<=maxX; x+=.5) {
      if (surface.height(x,z)>SEA_LEVEL+.025) cells.add((z-minZ)*2000+(x-minX)*2);
    }
  }
  return cells;
}

function allConnected(cells) {
  const start = cells.values().next().value;
  const queue = [start];
  cells.delete(start);
  for (const point of queue) {
    for (const next of [point - 1, point + 1, point - 1000, point + 1000]) {
      if (cells.delete(next)) queue.push(next);
    }
  }
  return cells.size === 0;
}

test('陸岸棲地沿同一個島復育，深水海溝復育後仍是海面', () => {
  const surface = createIslandSurface();
  let previousArea = 0;
  for (let count = 1; count <= mainAreas.length; count++) {
    surface.set(islandField(mainAreas.slice(0, count)), true);
    for (const progress of [.33, .50, .77, 1]) {
      surface.update(progress);
      const cells = landCells(surface);
      assert.ok(cells.size > 0, `habitat ${count} at ${progress}`);
      if (progress === 1) {
        const area=mainAreas[count-1];
        if(area.style==='ocean'){
          assert.equal(cells.size,previousArea);
          assert.ok(surface.height(area.x,area.z)<SEA_LEVEL);
        }else assert.ok(cells.size-previousArea>220, 'a coastal or land habitat enlarges the island');
        previousArea = cells.size;
      }
      assert.ok(allConnected(cells), `habitat ${count} at ${progress}`);
    }
  }
});

test('升級後仍維持共同海岸，並保留台地、低地和高山的高程差', () => {
  const surface = createIslandSurface();
  const allMilestones = mainAreas.map(area => ({ ...area, stage: 3 }));
  surface.set(islandField(allMilestones));
  assert.ok(allConnected(landCells(surface)));
  const [meadow,forest,wetland] = ISLAND_AREAS;
  assert.ok(surface.height(forest.x,forest.z)-surface.height(meadow.x,meadow.z)>2.4);
  assert.ok(surface.height(wetland.x,wetland.z)<surface.height(wetland.x,wetland.z-6.3)-.35);
  const mountain=ISLAND_AREAS.find(area=>area.id==='cloud-forest');
  const civet=ISLAND_AREAS.find(area=>area.id==='fern-ridge');
  const peak=surface.height(mountain.x-3.3,mountain.z-8.3);
  const grove=surface.height(civet.x,civet.z);
  assert.ok(peak>25 && grove>8 && peak-grove>15);
  assert.ok(grove>surface.height(forest.x,forest.z)+3.5);
});

test('Lv.50 的峭壁、山頭或水岸抬升覆蓋成片地形', () => {
  const base=islandField(mainAreas);
  const changed=islandField(mainAreas.map(area=>({...area,stage:2})));
  for(const area of mainAreas.filter(area=>area.polygon.length)){
    const [x,z]=featurePoint(area,2);
    const samples=[[-2,0],[2,0],[0,2],[0,-2],[0,0]];
    const growth=samples.map(([u,v])=>{
      const wx=area.x+x+u,wz=area.z+z+v;
      return changed.profile(wx,wz)-base.profile(wx,wz);
    });
    assert.ok(growth.filter(value=>value>.50).length>=3,area.id);
  }
});

test('復育高山溪谷後由高處發源，沿河床、瀑布和欒樹林流進同一池塘',()=>{
  const surface=createIslandSurface();
  const stream=mainAreas.find(area=>area.style==='stream');
  let earlyDepth;
  for(const [areas,stage] of [[mainAreas.slice(0,mainAreas.indexOf(stream)+1),0],[mainAreas,3]]){
    surface.set(islandField(areas.map(area=>({...area,stage}))));
    let previous=Infinity;
    for(let z=RIVER_START+.45;z<RIVER_END;z+=.30){
      const p=riverAt(z,stage);
      assert.ok(p.y<=previous+1e-8);
      assert.ok(surface.height(p.x,z)+.045<p.y,`water stays above the bed at ${z}`);
      previous=p.y;
    }
    const high=riverAt(WATERFALL[0],stage), low=riverAt(WATERFALL[1],stage);
    assert.ok(high.y-low.y>=8);
    assert.ok(surface.height(stream.x-5,stream.z)>13);
    assert.ok(riverAt(-14.8,stage).y>riverAt(-7.25,stage).y+.9);
    for(const t of [.1,.3,.5,.7,.9]){
      const fall=waterfallAt(high,low,t);
      for(const width of [-.78,0,.78])
        assert.ok(fall.y>surface.height(fall.x+fall.width*width,fall.z)+.5);
    }
    const pool=riverAt(RIVER_END,stage);
    assert.equal(pool.y,primaryPool(ISLAND_AREAS.find(area=>area.style==='pond'))[4]);
    const deep=riverAt(-33.8,stage).depth;
    if(stage) assert.ok(deep>earlyDepth+.2);
    else earlyDepth=deep;
  }
  let length=0, previous=riverAt(SALMON_REACH[0]);
  for(let z=previous.z+.14;z<SALMON_REACH[1];z+=.14){
    const point=riverAt(z);
    length+=Math.hypot(point.x-previous.x,z-previous.z);
    previous=point;
  }
  assert.ok(length>37,'the fish have two broad bends and over 37 river units to swim');
  assert.ok(riverAt(-34).x>riverAt(-26.45).x+14);
});

test('復育潟湖時，它從雨水池所在的海岸相連並保有淺水區',()=>{
  const surface=createIslandSurface(), lagoon=ISLAND_AREAS.at(-1);
  const preceding=mainAreas.slice(0,4), [x,z,,,water]=primaryPool(lagoon);
  surface.set(islandField(preceding));
  const before=landCells(surface).size;
  surface.set(islandField([...preceding,lagoon]));
  const after=landCells(surface);
  assert.ok(after.size>before+180);
  assert.ok(allConnected(after));
  assert.ok(surface.height(lagoon.x+x,lagoon.z+z)<water-.18);
});
