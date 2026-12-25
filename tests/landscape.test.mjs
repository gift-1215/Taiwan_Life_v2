import test from 'node:test';
import assert from 'node:assert/strict';
import { ISLAND_AREAS, ISLAND_BOUNDS, SEA_LEVEL, boundaryDistance, createIslandSurface, islandField, featurePoint, primaryPool } from '../src/landscape.js';
import { RIVER_END, RIVER_START, SALMON_REACH, WATERFALL, riverAt, riverStation, waterfallAt } from '../src/river-course.js';

const mainAreas = ISLAND_AREAS.filter(area=>area.style!=='lagoon');

const {minX,maxX,minZ,maxZ}=ISLAND_BOUNDS, across=Math.round((maxX-minX)*2)+1;
const cellAt = (x,z) => Math.round((z-minZ)*2)*across+Math.round((x-minX)*2);
// Separate pieces of land above the waterline, largest first.
function landmasses(surface) {
  const cells = new Set();
  for (let z=minZ; z<=maxZ; z+=.5) for (let x=minX; x<=maxX; x+=.5)
    if (surface.height(x,z)>SEA_LEVEL+.025) cells.add(cellAt(x,z));
  const pieces = [];
  while (cells.size) {
    const start = cells.values().next().value, piece = new Set([start]);
    cells.delete(start);
    for (const point of piece) for (const next of [point-1,point+1,point-across,point+across]) if (cells.delete(next)) piece.add(next);
    if (piece.size>12) pieces.push(piece);
  }
  return pieces.sort((a,b)=>b.size-a.size);
}
const onMainland = mainAreas.filter(area=>!['ocean','beach'].includes(area.style));

test('第一天就看得到完整的臺灣，復育只讓土地上色，不改變島的輪廓', () => {
  const surface = createIslandSurface();
  surface.set(islandField(mainAreas.slice(0,1)));
  const first=landmasses(surface);
  const south=[...first[0]].map(cell=>Math.floor(cell/across)/2+minZ);
  const spread=(values)=>values.reduce((range,value)=>[Math.min(range[0],value),Math.max(range[1],value)],[Infinity,-Infinity]);
  const [top,bottom]=spread(south), [west,east]=spread([...first[0]].map(cell=>cell%across/2+minX));
  assert.ok(bottom-top>220, 'from the north cape to the south cape');
  assert.ok((bottom-top)/(east-west)>1.6 && (bottom-top)/(east-west)<2.2, 'long and narrow like Taiwan');
  for(const area of onMainland) assert.ok(first[0].has(cellAt(area.x,area.z))||area.style==='pond', `${area.id} is on the main island`);
  // Guishan, Green Island and Xiaoliuqiu wait offshore; Orchid Island appears with the turtles.
  assert.equal(first.length,4);
  surface.set(islandField(mainAreas));
  const last=landmasses(surface);
  assert.equal(last.length,5);
  assert.ok(Math.abs(last[0].size-first[0].size)<first[0].size*.06);
  const sea=mainAreas.find(area=>area.style==='ocean');
  assert.ok(surface.height(sea.x,sea.z)<SEA_LEVEL);
});

test('復育的棲地從原地長出來，過程中不會裂成碎塊', () => {
  const surface = createIslandSurface();
  surface.set(islandField(mainAreas.slice(0,1)));
  for (let count = 2; count <= mainAreas.length; count++) {
    surface.set(islandField(mainAreas.slice(0, count)), true);
    for (const progress of [.33, .77, 1]) {
      surface.update(progress);
      const pieces=landmasses(surface);
      assert.ok(onMainland.slice(0,count).every(area=>area.style==='pond'||!mainAreas.slice(0,count).includes(area)||pieces[0].has(cellAt(area.x,area.z))), `habitat ${count} at ${progress}`);
    }
  }
});

test('每塊棲地都有平坦的活動地面，高低落差是一階一階的平台', () => {
  const surface = createIslandSurface();
  surface.set(islandField(mainAreas));
  for(const area of mainAreas.filter(area=>!['ocean','beach','lagoon'].includes(area.style))){
    let level=0, total=0;
    for(let x=-area.rx;x<=area.rx;x+=.7) for(let z=-area.rz;z<=area.rz;z+=.7){
      if(boundaryDistance(area,x,z)<1.4) continue;
      total++;
      const wx=area.x+x, wz=area.z+z, y=surface.height(wx,wz);
      if(Math.abs(surface.height(wx+.2,wz)-y)+Math.abs(surface.height(wx,wz+.2)-y)<.01) level++;
    }
    assert.ok(level/total>(area.style==='pond'?.5:.6), `${area.id} is ${Math.round(level/total*100)}% level`);
  }
  const at=id=>ISLAND_AREAS.find(area=>area.id===id), y=(area,x=0,z=0)=>surface.height(area.x+x,area.z+z);
  const mountain=at('cloud-forest'), peak=y(mountain,-3.9,-14.0);
  assert.ok(peak>13, `summit at ${peak}`);
  assert.ok(y(at('ridge'))>5.3 && y(at('fern-ridge'))>y(at('foothill'))+1.5);
  assert.ok(y(at('spring-creek'),-7)>y(at('rain-tree'))+6);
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
    assert.ok(high.y-low.y>=4.5);
    assert.ok(surface.height(stream.x-7,stream.z)>10);
    assert.ok(riverAt(riverStation(-14.8),stage).y>riverAt(riverStation(-7.25),stage).y+.9);
    for(const t of [.1,.3,.5,.7,.9]){
      const fall=waterfallAt(high,low,t);
      for(const width of [-.78,0,.78])
        assert.ok(fall.y>surface.height(fall.x+fall.width*width,fall.z)+.5);
    }
    const pool=riverAt(RIVER_END,stage);
    assert.equal(pool.y,primaryPool(ISLAND_AREAS.find(area=>area.style==='pond'))[4]);
    const deep=riverAt(riverStation(-33.8),stage).depth;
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
  assert.ok(riverAt(riverStation(-34)).x>riverAt(riverStation(-26.45)).x+14);
});

test('潟湖在西南海岸，和本島相連並保有淺水區',()=>{
  const surface=createIslandSurface(), lagoon=ISLAND_AREAS.at(-1);
  const [x,z,,,water]=primaryPool(lagoon);
  surface.set(islandField([...mainAreas.slice(0,4),lagoon]));
  const [mainland]=landmasses(surface);
  assert.ok(mainland.has(cellAt(lagoon.x-9.5,lagoon.z-6))||mainland.has(cellAt(lagoon.x+11,lagoon.z)));
  assert.ok(surface.height(lagoon.x+x,lagoon.z+z)<water-.18);
});
