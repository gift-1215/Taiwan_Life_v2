import * as THREE from 'three';
import { HABITATS, SPOONBILL_LAGOON } from './data.js';
import { RIVER_END, RIVER_OFFSET, RIVER_START, SALMON_HABITAT, riverAt, watershedHeight } from './river-course.js';

export const LAND_SCALE = Math.sqrt(10);
export const HABITAT_SCALE = Math.SQRT2;
export const SEA_LEVEL = -.165;
const floor = -2.5;
const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;

// The island is Taiwan from the first minute. North is -z, east is +x, and one degree of latitude is
// 67 units, so a place on a real map can be put here directly. Land nobody has surveyed yet is there
// too, as pale uncoloured ground; restoring a habitat paints it.
export const mapPoint = (longitude, latitude) => [(longitude-121)*65,(23.6-latitude)*67];
// Clockwise from the north cape: the steep east coast first, then the sandy west coast.
const coastline = [
  [121.54,25.30],[121.74,25.17],[122.00,25.01],[121.83,24.88],[121.82,24.72],[121.88,24.58],
  [121.77,24.31],[121.63,24.00],[121.51,23.49],[121.38,23.10],[121.17,22.75],[120.90,22.34],
  [120.89,22.18],[120.86,21.90],[120.73,21.93],[120.70,22.08],[120.65,22.26],[120.58,22.37],
  [120.44,22.46],[120.27,22.60],[120.17,22.90],[120.04,23.12],[120.13,23.46],[120.17,23.78],
  [120.40,24.06],[120.51,24.26],[120.67,24.49],[120.76,24.64],[120.91,24.85],[121.08,25.04],
  [121.30,25.13],[121.41,25.18],
].map(point=>mapPoint(...point));
const SANDY_FROM = 16, SAND_WIDTH = 3.4;
// Small islands off the main coast: Green Island, Xiaoliuqiu and Guishan. They are drawn from the
// start and stay free for later species.
const islets = [
  [[-4.6,.6],[-2.8,-3.6],[1.4,-4.5],[4.6,-1.6],[3.6,2.7],[-.6,4.4]].map(([x,z])=>[x+32.5,z+61]),
  [[-3.0,2.6],[-1.6,-2.6],[1.7,-3.4],[2.9,-.4],[.4,3.4]].map(([x,z])=>[x-43,z+86]),
  [[-3.2,.8],[-1.2,-1.8],[2.4,-1.5],[3.7,.6],[.4,2.1]].map(([x,z])=>[x+70,z-83]),
];
// Every corner of the outline, for fitting the whole of Taiwan on a screen.
export const OUTLINE = [...coastline, ...islets.flat()];
const PLAIN = .95;
// The central range and the other high ground outside the habitats, as flat steps.
const ranges = [
  [2.1,[[-2.2,-62],[3.4,-61.4],[7.6,-53],[5.4,-45],[7.2,-36],[4.6,-27],[6.8,-17.5],[3.6,-7.4],[-.8,-9],[.7,-18],[-1.0,-26],[1.4,-37],[-1.4,-49]]],
  [2.4,[[-.4,-58.6],[3.2,-58],[5.4,-52],[2.6,-47],[.6,-51]]],
  [2.4,[[2.3,-41],[5.4,-38],[4.4,-31.5],[1.8,-32.6]]],
  [1.9,[[2.6,-22],[5.0,-18],[3.4,-11.5],[1.2,-13]]],
  [1.9,[[1.0,-56.8],[3.2,-55.6],[3.4,-52],[1.6,-52.4]]],
  [2.1,[[15.4,6.5],[25.5,3],[27.6,8],[23,27],[15.6,38],[13.4,33],[14.6,18]]],
  [2.3,[[17,12],[23.6,10],[21.6,24],[16.6,31],[16.2,20]]],
  [2.2,[[18.3,16],[21.6,15.6],[19.8,24],[17.8,26]]],
  [1.7,[[-15,77],[-5,73],[-7.6,86],[-11.4,99],[-17.6,96],[-20,86]]],
  [1.6,[[-13.8,80.5],[-8.4,78.5],[-11,90],[-15.6,91]]],
  [1.5,[[12,-92.5],[26,-90],[43,-90.5],[50,-95],[44,-100],[24,-98],[13,-97]]],
  [1.5,[[29,-109],[36.6,-108.6],[40.6,-103.4],[33,-101.5],[27.6,-104]]],
  [1.4,[[31,-107.4],[35.6,-107],[36.6,-104],[31.4,-103.8]]],
];

// Local contours of each habitat, with the width of its beach where it meets the sea gently.
const shapes = {
  foothill: [-19,-19.5, 0, [[-12,-1],[-10,-6],[-4,-9],[2,-10],[8,-7],[11,-2],[10,3],[7,7],[1,9],[-6,8],[-11,4]]],
  'rain-tree': [25.43,-41.27, 0, [[-12,1],[-10,-5],[-4,-9],[3,-11],[10,-8],[13,-2],[11,4],[7,7],[1,8],[-6,6]]],
  'rain-pool': [21.19,-17.23, 0, [[-10,-1],[-8,-6],[-2,-9],[6,-9],[11,-5],[12,-1],[8,2],[9,5],[3,8],[-4,8],[-9,4]]],
  dune: [-44.5,5, 4.4, [[-12,2],[-11,-3],[-7,-7],[-2,-9],[5,-7],[10,-3],[10,2],[6,7],[1,9],[-7,7]]],
  'log-valley': [1,54, 0, [[-13,2],[-12,-3],[-7,-8],[-2,-9],[4,-7],[10,-4],[11,1],[7,5],[1,9],[-7,8]]],
  'fern-ridge': [-31,60, 0, [[-10.5,1],[-9.1,-5],[-4,-9],[3,-10],[9,-7],[11,-3],[10,2],[7,7],[0,9],[-8.4,6]]],
  ridge: [-17,-46.5, 0, [[-11.2,1],[-10.0,-4.4],[-6.9,-7.5],[.3,-8.9],[6.8,-7.6],[10.5,-4.2],[10.4,.7],[8.2,4.9],[4.5,5.1],[1.3,7.1],[-6.4,7.3],[-9.8,5.5]]],
  'cloud-forest': [-6,20.5, 0, [[-13,2],[-11,-5],[-7,-9],[-1,-12],[5,-10],[11,-6],[13,0],[10,5],[5,9],[-2,10],[-10,7]]],
  'turtle-shore': [43,90, 5.6, [[-11,-2],[-7,-7],[-1,-8],[7,-7],[11,-3],[12,1],[8,5],[4,8],[-2,9],[-7,6],[-10,2]]],
  'deep-water': [82,-6, 0, []],
  'spoonbill-lagoon': [-51,34.5, 2.2, [[-10,-3],[-6,-6],[2,-6],[7,-4],[10,-1],[8,3],[5,6],[0,6],[-5,5],[-10,1]]],
  'spring-creek': [26,-68, 0, [[-18.4,-1.8],[-21.4,-5.5],[-17.9,-9.1],[-10.7,-11.1],[-1.8,-12.9],[5.8,-11.3],[12.9,-8.6],[16.4,-4.6],[16.0,.2],[12.0,5.2],[8.2,7.8],[4.9,10.0],[1.0,12.8],[-3.9,12.6],[-8.0,10.2],[-11.0,6.1],[-13.1,2.2]]],
};
// The order also numbers each habitat, which seeds its noise and its milestone list below.
const landformOrder=['foothill','rain-tree','rain-pool','dune','log-valley','fern-ridge','ridge','cloud-forest','turtle-shore','deep-water','spoonbill-lagoon',SALMON_HABITAT];

export const ISLAND_AREAS = [...HABITATS, SPOONBILL_LAGOON].map(area => {
  const [x, z, soft, outline] = shapes[area.id];
  const polygon = outline.map(([u,v])=>[u*HABITAT_SCALE,v*HABITAT_SCALE]);
  return { ...area, x, z, soft, polygon,
    rx: polygon.length ? Math.max(...polygon.map(p=>Math.abs(p[0]))) : 22,
    rz: polygon.length ? Math.max(...polygon.map(p=>Math.abs(p[1]))) : 26,
    seed:landformOrder.indexOf(area.id)+1 };
});

export function valueNoise(x, z, seed = 0) {
  const hash = (a, b) => {
    let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(seed, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const a = Math.floor(x), b = Math.floor(z);
  const dx = x - a, dz = z - b;
  const u = dx * dx * (3 - 2 * dx), v = dz * dz * (3 - 2 * dz);
  return mix(mix(hash(a,b),hash(a+1,b),u),mix(hash(a,b+1),hash(a+1,b+1),u),v);
}

// Signed distance to a contour, positive inside. `nearest.edge` receives the closest side.
function contourDistance(polygon, x, z, nearest) {
  let inside = false, closest = Infinity;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, az] = polygon[j], [bx, bz] = polygon[i];
    const dx = bx - ax, dz = bz - az;
    const t = clamp(((x-ax)*dx + (z-az)*dz) / (dx*dx + dz*dz),0,1);
    const distance = (x-ax-dx*t)**2 + (z-az-dz*t)**2;
    if (distance < closest) { closest = distance; if (nearest) nearest.edge = j; }
    if ((az > z) !== (bz > z) && x < ax + dx * (z - az) / dz) inside = !inside;
  }
  return Math.sqrt(closest) * (inside ? 1 : -1);
}

const bounded = polygon => ({ polygon, minX:Math.min(...polygon.map(p=>p[0])), maxX:Math.max(...polygon.map(p=>p[0])),
  minZ:Math.min(...polygon.map(p=>p[1])), maxZ:Math.max(...polygon.map(p=>p[1])) });
const within = (box,x,z,margin=0) => x>=box.minX-margin&&x<=box.maxX+margin&&z>=box.minZ-margin&&z<=box.maxZ+margin;

export function boundaryDistance(area, x, z) {
  return area.polygon.length ? contourDistance(area.polygon,x,z) : -Infinity;
}

const mainland = bounded(coastline);
const outlying = islets.map(bounded);
const highland = ranges.map(([rise,polygon])=>({ rise,...bounded(polygon) }));
const deeper = (distance, soft) => Math.max(floor, soft ? SEA_LEVEL+distance*.24 : SEA_LEVEL-.55+distance*.34);
// Unsurveyed Taiwan: a flat coastal plain, sandy in the west and cut off sharply in the east.
export function baseHeight(x, z, result) {
  let height = floor;
  const nearest = {};
  if (within(mainland,x,z,8)) {
    const distance = contourDistance(coastline,x,z,nearest), sandy = nearest.edge>=SANDY_FROM;
    if (distance<=0) height = deeper(distance,sandy);
    else {
      height = sandy ? mix(SEA_LEVEL,PLAIN,smooth(distance,0,SAND_WIDTH)) : PLAIN;
      if (result) result.beach = sandy && distance<SAND_WIDTH*.72;
      for (const step of highland) if (within(step,x,z) && contourDistance(step.polygon,x,z)>0) height += step.rise;
    }
  }
  for (const islet of outlying) {
    if (!within(islet,x,z,8)) continue;
    const distance = contourDistance(islet.polygon,x,z);
    height = Math.max(height, distance>0 ? PLAIN+(distance>1.5?1.1:0) : deeper(distance,false));
  }
  return height;
}

// Every habitat is a flat floor where its animals live, with flat steps rising at its back (north) so
// nothing in front hides them. A `ramp` is the one side of a step that can be walked up.
const landforms = {
  meadow: { level:1.4, steps:[[1.35,-5.2,-8.4,5.4,2.5],[1.2,-6.0,-9.0,3.2,1.6],[1.15,6.6,-7.4,3.7,2.1]] },
  canopy: { level:2.78, steps:[],
    shelf:[2.44,[[-14,-14],[14,-14],[14,-3.1],[8.8,-3.2],[4.4,-3.6],[1.2,-3.1],[-3.0,-3.5],[-7.2,-2.9],[-14,-3.3]]] },
  pond: { level:.88, steps:[[1.2,-5.4,-8.6,3.8,2.7],[1.0,-6.2,-9.2,2.2,1.7],[1.15,10.4,-5.4,2.4,2.5]] },
  grass: { level:1.18, steps:[[1.05,-1.6,-8.2,5.8,2.5],[.95,-.4,-8.8,3.2,1.5]] },
  valley: { level:1.5, steps:[[1.7,-5.0,-8.0,5.0,2.8],[1.5,-5.4,-8.7,3.0,1.6],[1.55,6.0,-6.4,4.0,2.3]] },
  fruit: { level:3.3, steps:[[1.7,-3.8,-8.4,5.0,2.5],[1.5,-3.4,-9.2,3.2,1.5],[1.5,6.6,-7.4,3.4,1.9]] },
  ridge: { level:5.62, steps:[[1.35,-2.0,-8.2,6.4,1.9],[1.1,-1.0,-8.6,3.6,1.1]] },
  mountain: { level:5.1, steps:[[2.2,-.6,-7.4,10.6,5.0,{ toward:1.18,width:3.7 }],[2.7,-2.2,-9.3,6.0,2.7],[2.4,-2.6,-9.8,4.1,1.9],[1.9,-2.8,-10.2,2.2,1.1]] },
  beach: { level:.92, steps:[[1.3,-.6,-7.2,6.8,2.1],[1.1,-.2,-7.7,4.0,1.2]] },
  stream: { level:10.24, steps:[[2.3,-17.2,-6.3,6.2,4.4],[1.9,6.4,-10.2,6.8,2.7],[1.6,7.0,-10.8,4.2,1.6]] },
};
// A straight-sided outline inside an ellipse, so each side of a step is one flat wall.
function facets(cx, cz, rx, rz, seed) {
  const count = 8, polygon = [];
  for (let i=0;i<count;i++) {
    const wobble = valueNoise(i*3.7+seed*1.3,seed*5.1,seed)-.5, reach = 1.0+wobble*.26;
    const angle = (i+.5+wobble*.55)/count*Math.PI*2;
    polygon.push([(cx+Math.cos(angle)*rx*reach*1.06)*HABITAT_SCALE,(cz+Math.sin(angle)*rz*reach*1.06)*HABITAT_SCALE]);
  }
  return polygon;
}
function landStep([rise, cx, cz, rx, rz, ramp], seed) {
  const step = { rise, ...bounded(facets(cx,cz,rx,rz,seed)) };
  if (ramp) step.ramp = { x:cx*HABITAT_SCALE, z:cz*HABITAT_SCALE, dx:Math.cos(ramp.toward), dz:Math.sin(ramp.toward), width:ramp.width, run:rise/.40 };
  return step;
}
function stepRise(step, x, z) {
  if (!within(step,x,z)) return 0;
  const distance = contourDistance(step.polygon,x,z);
  if (distance<=0) return 0;
  const {ramp} = step;
  if (ramp) {
    const dx = x-ramp.x, dz = z-ramp.z;
    if (dx*ramp.dx+dz*ramp.dz>0 && Math.abs(dx*ramp.dz-dz*ramp.dx)<ramp.width) return step.rise*Math.min(1,distance/ramp.run);
  }
  return step.rise;
}
const rise = (x, z, cx, cz, width, depth) => Math.exp(-(((x-cx)/width)**2 + ((z-cz)/depth)**2));
// The lagoon alone keeps soft mud banks: the tide and the wading birds need its shallow slopes.
const mudflat = (x,z) => .20 + rise(x,z,1.8,-4.4,6.7,2.1)*.40 + rise(x,z,4,4.9,4.7,2.1)*.36;

const scaleCoordinates = values => values.map((value,index)=>index<4 ? value*HABITAT_SCALE : value);
const pools = {
  meadow: scaleCoordinates([3.0,-2.1,1.65,1.23,1.18,.64]),
  pond: scaleCoordinates([.18,.1,4.75,3.51,.55,.69]),
  lagoon: scaleCoordinates([1.1,.15,6.5,3.5,.125,.37]),
};

const milestones = [
  [[-5.6,2.7],[-6.7,-3.8],[-5.7,5.0,2.58,1.32,1.16,.60]],
  [[-6.6,5.45],[9.35,-4.30],[-3.4,3.2,2.2,1.2,2.54,.82]],
  [[-3.0,5.6],[6.3,-2.2],[4.15,2.5,3.5,2.5,.55,.72]],
  [[-5.65,-2.1],[-6.3,2.6],[.60,5.3]],
  [[-3.8,3.45],[2.2,-2.65],[-6.0,4.45,2.50,1.30,1.28,.89]],
  [[3.4,2.7],[6.4,-5.6],[-2.9,5.4,2.52,1.27,3.06,.93]],
  [[-6.6,-3.1],[-4.8,-5.6],[4.5,-3.7,2.20,1.4,5.38,.74]],
  [[4.8,1.95],[7.4,-7.4],[-7.0,-4.9,1.78,1.30,7.06,.81]],
  [[-5.4,3.5],[4.8,6.4],[-3.1,-3.3]],
  [[-5,5],[1,0],[2,-6]],
  [],
  [[-5.80,-3.6],[6.5,-5.9],[.6,4.9]],
].map(group=>group.map(scaleCoordinates));

export const featurePoint = (area, stage) => milestones[area.seed - 1]?.[stage - 1];
export const primaryPool = area => pools[area.style];
const creek = scaleCoordinates([-3.65,-2.55,3.20,.88,.55,.48]);
export const creekPool = area => area.style === 'pond' ? creek : null;
export function highSpring(area, stage = area.stage) {
  if(area.style!=='mountain' || stage<3) return null;
  const [x,z,,,water]=featurePoint(area,3);
  return [x+3.9,z+.95,1.28,.87,water,.72];
}

// What each milestone raises: height, half-width and half-depth of the new high ground.
const mounds = { grass:[.85,3.9,2.7], pond:[.62,3.9,2.7], beach:[.85,3.9,2.7] };
const escarpments = {
  meadow:[2.6,4.5,2.0], canopy:[2.5,2.8,3.4], pond:[1.15,3.0,3.8], grass:[1.9,4.1,2.9], valley:[2.5,4.8,2.3],
  fruit:[2.5,4.35,2.8], ridge:[1.9,4.80,1.74], mountain:[2.6,3.3,3.0], beach:[1.15,5.4,2.1], stream:[2.0,3.55,2.10],
};
const landSteps = new Map();
function stepsOf(area, stage) {
  const key = `${area.style}:${stage}`;
  if (landSteps.has(key)) return landSteps.get(key);
  const { steps, shelf } = landforms[area.style];
  const list = steps.map((step,i)=>landStep(step,area.seed*17+i*7));
  if (shelf) list.push({ rise:shelf[0], ...bounded(shelf[1].map(([u,v])=>[u*HABITAT_SCALE,v*HABITAT_SCALE])) });
  const add = (stageIndex,[height,rx,rz],[du,dv]=[0,0]) => {
    const [px,pz] = featurePoint(area,stageIndex);
    list.push(landStep([height,px/HABITAT_SCALE+du,pz/HABITAT_SCALE+dv,rx,rz],area.seed*29+stageIndex*11+list.length));
  };
  if (stage>=1 && mounds[area.style]) add(1,mounds[area.style]);
  if (stage>=2) {
    const [height,rx,rz] = escarpments[area.style];
    add(2,[height*.58,rx,rz]); add(2,[height*.42,rx*.64,rz*.62],[-.2,-.35]);
    if (area.style==='grass') add(2,[1.5,2.2,1.7],[5,1.4]);
  }
  if (stage>=3) {
    if (area.style==='grass') add(3,[.8,4.6,1.4],[-1.4,0]);
    if (area.style==='valley'||area.style==='fruit') add(3,[1.2,2.1,1.7],[-3.6,-2.9]);
  }
  landSteps.set(key,list);
  return list;
}

export function poolDistance(area, pool, x, z) {
  const [px,pz,rx,rz] = pool;
  return Math.hypot((x-px)/rx,(z-pz)/rz) + (valueNoise(x*.48,z*.48,area.seed+31)-.5)*.13;
}

function carvePool(area, pool, x, z, height) {
  const r = poolDistance(area,pool,x,z);
  return mix(height, Math.min(height,pool[4] - pool[5] * (1-smooth(r, .19, 1.26))), 1-smooth(r,1.02,1.24));
}

export const habitatLevel = area => landforms[area.style]?.level ?? .3;
export function groundHeight(area, x, z, stage = 0, edge = boundaryDistance(area,x,z)) {
  if (area.style === 'ocean') return floor;
  if (area.style==='beach' && stage>=2) {
    const [px,pz]=featurePoint(area,2);
    edge+=2.9*rise(x,z,px,pz,8.6,4.8);
  }
  if (edge<=0) return Math.max(baseHeight(area.x+x,area.z+z),deeper(edge,!!area.soft));
  let height;
  if (area.style==='lagoon') height = mudflat(x/HABITAT_SCALE,z/HABITAT_SCALE);
  else {
    height = landforms[area.style].level;
    // Steps stop where a beach begins, so sand always runs smoothly down to the water.
    if (edge>(area.soft||0)) for (const step of stepsOf(area,stage)) height += stepRise(step,x,z);
    // The waterfall wall on the south side of the salmon valley.
    if (area.style==='stream' && (z+x*.10)/HABITAT_SCALE>11.42) height = 5.22;
  }
  if (!area.soft || edge>=area.soft) return height;
  return mix(Math.max(SEA_LEVEL,baseHeight(area.x+x,area.z+z)),height,smooth(edge,0,area.soft));
}

// One clean colour per habitat (the ground, then the lighter tint of its higher steps).
const paint = {
  meadow: ['#8fcf55','#b4df72'],
  canopy: ['#76c257','#9fd770'],
  pond: ['#6cc78c','#97dba4'],
  grass: ['#b9d468','#d5e58e'],
  valley: ['#dcae72','#ebca97'],
  fruit: ['#77c56b','#a2da86'],
  ridge: ['#a8cd5b','#c8e082'],
  mountain: ['#63bd86','#a4dcb0'],
  beach: ['#a5cf6c','#c5df90'],
  lagoon: ['#dcc797','#ead9ae'],
  stream: ['#74c795','#a2dcaf'],
  plain: ['#a9d672','#c2e18d'],
  paper: ['#ebe5d3','#f5f1e4'],
};
const colors = Object.fromEntries(Object.entries(paint).map(([id, palette]) => [id,palette.map(hex => new THREE.Color(hex))]));
const sand = new THREE.Color('#f8e3b0'), paleSand = new THREE.Color('#f3ecd9'), gravel = new THREE.Color('#d8ccb0');
// The colour the ground has on this habitat, `lift` units above its floor, so that plants growing out
// of it can start from exactly the ground's colour.
export function groundTint(style, lift = 0, target = new THREE.Color()) {
  const palette = colors[style] ?? colors.meadow;
  return target.copy(palette[0]).lerp(palette[1],lift>.4 ? Math.min(1,.40+lift*.14) : 0);
}
const cliffs = {
  earth: '#d39c68', clay: '#c9835a', stone: '#c9bda9', wet: '#b9ac98', paper: '#d6cdb9', plain:'#cfa877', mud:'#c2ad86',
};
const cliffColors = Object.fromEntries(Object.entries(cliffs).map(([id, hex]) => [id, new THREE.Color(hex)]));
const cliffKind = style => ({ valley:'clay', ridge:'stone', mountain:'stone', stream:'wet', lagoon:'mud', canopy:'earth' })[style] ?? 'earth';
// Which habitat the plain at a point belongs to. Restoring that habitat colours its whole surroundings;
// ground too far from every habitat stays blank paper, waiting for species that are not here yet.
const SURROUNDINGS = 17;
export function surroundingHabitat(x, z) {
  if (outlying.some(islet=>within(islet,x,z,3))) return null;
  let owner=null, nearest=-SURROUNDINGS;
  for (const area of ISLAND_AREAS) {
    if (!area.polygon.length || Math.abs(x-area.x)>area.rx+SURROUNDINGS || Math.abs(z-area.z)>area.rz+SURROUNDINGS) continue;
    const edge=boundaryDistance(area,x-area.x,z-area.z);
    if (edge>nearest) { nearest=edge; owner=area; }
  }
  return owner;
}

export const ISLAND_BOUNDS = { minX:-75, maxX:86, minZ:-121, maxZ:121 };
export const SHORE_REACH = 9;
const spacing = .58;
const columns = Math.ceil((ISLAND_BOUNDS.maxX - ISLAND_BOUNDS.minX)/spacing)+1;
const rows = Math.ceil((ISLAND_BOUNDS.maxZ - ISLAND_BOUNDS.minZ)/spacing)+1;
const count = columns * rows;
const { minX, maxX, minZ, maxZ } = ISLAND_BOUNDS;
const dx = (maxX-minX)/(columns-1), dz = (maxZ-minZ)/(rows-1);
const pointX = idx => minX + idx % columns * dx;
const pointZ = idx => minZ + Math.floor(idx/columns) * dz;

let baseGrid;
function baseGround() {
  if (baseGrid) return baseGrid;
  const heights = new Float32Array(count), beach = new Uint8Array(count), owners = new Array(count);
  for (let i=0;i<count;i++) {
    const result = {};
    heights[i] = baseHeight(pointX(i),pointZ(i),result);
    beach[i] = result.beach ? 1 : 0;
    owners[i] = heights[i]>floor ? surroundingHabitat(pointX(i),pointZ(i))?.id : null;
  }
  return baseGrid = { heights, beach, owners };
}

export function islandField(areas) {
  const land=areas.filter(area=>area.style!=='ocean');
  const stream=areas.find(area=>area.id===SALMON_HABITAT);
  const pondArea=ISLAND_AREAS.find(area=>area.style==='pond');
  const pondRestored=areas.some(area=>area.id===pondArea.id);
  // `known` is the unsurveyed height here when the caller already has it.
  function profile(x,z,result,known) {
    if(result){ result.river=null; result.beach=false; }
    let winner=null, inner=0, near=-Infinity;
    for (const area of land) {
      const lx=x-area.x, lz=z-area.z;
      if (Math.abs(lx)>area.rx+8 || Math.abs(lz)>area.rz+8) continue;
      const edge=boundaryDistance(area,lx,lz);
      near=Math.max(near,edge);
      if (edge>inner || area.style==='beach'&&area.stage>=2&&edge>-3) { winner=area; inner=edge; }
    }
    let height;
    if (winner) {
      const lx=x-winner.x, lz=z-winner.z, stage=winner.stage??0;
      height=groundHeight(winner,lx,lz,stage,inner);
      const pool=primaryPool(winner), expansion=stage>=3 ? featurePoint(winner,3) : null;
      if(pool) height=carvePool(winner,pool,lx,lz,height);
      if(winner.style==='pond') height=carvePool(winner,creek,lx,lz,height);
      if(expansion?.length>2) height=carvePool(winner,expansion,lx,lz,height);
      const spring=highSpring(winner,stage);
      if(spring) height=carvePool(winner,spring,lx,lz,height);
    } else {
      height=known??baseHeight(x,z,result);
      if (near>-8) for (const area of land) if (!area.polygon.length || Math.abs(x-area.x)<=area.rx+8 && Math.abs(z-area.z)<=area.rz+8)
        height=Math.max(height,deeper(boundaryDistance(area,x-area.x,z-area.z),!!area.soft));
    }
    if (stream && x>-6 && x<56 && z>RIVER_START-3 && z<RIVER_END+4){
      if(!pondRestored){
        const pool=primaryPool(pondArea), lx=x-pondArea.x, lz=z-pondArea.z;
        if(poolDistance(pondArea,pool,lx,lz)<1.3) height=carvePool(pondArea,pool,lx,lz,height);
      }
      const before=height;
      height=watershedHeight(x,z,height,stream.stage??0);
      if(result && Math.abs(height-before)>.03){
        const reach=riverAt(clamp(z,RIVER_START,RIVER_END),stream.stage);
        if(reach && Math.abs(x-reach.x)<reach.width*1.25) result.river=reach.y-height;
      }
    }
    if (result) { result.area=winner; result.edge=inner; }
    return height;
  }
  return { profile, areas, painted:id=>!!id&&land.some(area=>area.id===id) };
}

function emergenceDistances(before, after) {
  const distances=new Int32Array(count).fill(-1), queue=new Int32Array(count);
  let front=0, end=0, farthest=0, seed=-1, nearest=Infinity, gainsLand=false;
  for(let i=0;i<count;i++){
    if(after[i]<=SEA_LEVEL) continue;
    if(before[i]>SEA_LEVEL){
      distances[i]=0; queue[end++]=i;
    } else gainsLand=true;
    const toCenter=pointX(i)**2+pointZ(i)**2;
    if(toCenter<nearest){ nearest=toCenter; seed=i; }
  }
  if(!gainsLand||seed<0) return null;
  if(end===0){ distances[seed]=0; queue[end++]=seed; }
  const visit=(i,distance)=>{
    if(distances[i]>=0||after[i]<=SEA_LEVEL) return;
    distances[i]=distance; queue[end++]=i;
    farthest=Math.max(farthest,distance);
  };
  while(front<end){
    const i=queue[front++], d=distances[i]+1;
    if(i%columns) visit(i-1,d);
    if(i%columns!==columns-1) visit(i+1,d);
    if(i>=columns) visit(i-columns,d);
    if(i<count-columns) visit(i+columns,d);
  }
  return { distances, farthest:Math.max(1,farthest) };
}

// Heights between grid points: along the flat ground a plain interpolation, but across a cliff the
// exact field, so nothing standing near an edge floats over it or sinks into it.
function sampleGrid(heights,x,z,exact) {
  const u=(x-minX)/dx, v=(z-minZ)/dz;
  if (u<0 || v<0 || u>=columns-1 || v>=rows-1) return floor;
  const col=Math.floor(u), row=Math.floor(v), index=row*columns+col;
  const a=heights[index], b=heights[index+1], c=heights[index+columns], d=heights[index+columns+1];
  if (exact && Math.max(a,b,c,d)-Math.min(a,b,c,d)>CLIFF) return exact(x,z);
  const s=u-col,t=v-row;
  if (Math.abs(a-d)>Math.abs(b-c)) return s+t<=1 ? a*(1-s-t)+b*s+c*t : d*(s+t-1)+b*(1-t)+c*(1-s);
  return s>=t ? a*(1-s)+b*(s-t)+d*t : a*(1-t)+c*(t-s)+d*s;
}

// Distance from the water to the nearest shore, over the same grid, for the foam line.
function shorelineDistances(heights, moved) {
  const shore=new Float32Array(count).fill(SHORE_REACH);
  const diagonal=Math.hypot(dx,dz);
  for(let i=0;i<count;i++){
    if(heights[i]>=SEA_LEVEL){shore[i]=0;continue;}
    for(const [next,horizontal] of [[i-1,true],[i+1,true],[i-columns,false],[i+columns,false]]){
      if(next<0||next>=count||(horizontal&&Math.floor(next/columns)!==Math.floor(i/columns))) continue;
      if(heights[next]<SEA_LEVEL) continue;
      const slide=moved[i*2]||moved[i*2+1] ? Math.hypot(moved[i*2],moved[i*2+1])
        : (heights[i]-SEA_LEVEL)/(heights[i]-heights[next])*(horizontal?dx:dz);
      shore[i]=Math.min(shore[i],slide);
    }
  }
  for(const direction of [1,-1]){
    for(let j=0;j<count;j++){
      const i=direction===1?j:count-1-j;
      const col=i%columns, row=Math.floor(i/columns);
      const side=col-direction, back=row-direction;
      if(side>=0&&side<columns) shore[i]=Math.min(shore[i],shore[i-direction]+dx);
      if(back<0||back>=rows) continue;
      const prev=i-direction*columns;
      shore[i]=Math.min(shore[i],shore[prev]+dz);
      if(col>0) shore[i]=Math.min(shore[i],shore[prev-1]+diagonal);
      if(col<columns-1) shore[i]=Math.min(shore[i],shore[prev+1]+diagonal);
    }
  }
  return shore;
}

const CLIFF = .30;
// What the ground is painted with at a point: habitat, beach, wet gravel, plain or unsurveyed paper.
// Points with different kinds get a clean border between them, even where the ground is level.
const GRASS=0, SAND=1, GRAVEL=2, PLAINS=60, PAPER=61;
function groundKind(local, y) {
  const {area,river}=local;
  if(river!=null && river>-.10) return 4*(area?area.seed:14)+GRAVEL;
  if(area){
    if(area.soft && area.style!=='lagoon' && local.edge<area.soft*.78) return 4*area.seed+SAND;
    if((area.style==='pond'||area.style==='meadow') && y<habitatLevel(area)-.10) return 4*area.seed+GRAVEL;
    return 4*area.seed+GRASS;
  }
  return (local.painted?PLAINS:PAPER)+(local.beach?2:0);
}
// A grid alone would draw every cliff as a staircase of slanted triangles. Instead each point beside a
// cliff slides along the grid until it lies on the edge itself: the upper point onto the lip, the
// lower one onto the foot. Edges then follow the drawn outline and the walls stand upright.
function slideToCliffs(field, heights, kinds, moved, lips, feet) {
  const pulls=new Float32Array(count*2), touched=new Uint8Array(count), local={};
  const crossing=(i,j,ax,az,bx,bz)=>{
    const high=heights[i], low=heights[j], cliff=Math.abs(high-low)>CLIFF;
    if(!cliff && kinds[i]===kinds[j] || Math.max(high,low)<SEA_LEVEL) return;
    let from=0,to=1;
    for(let step=0;step<6;step++){
      const mid=(from+to)/2, height=field.profile(mix(ax,bx,mid),mix(az,bz,mid),cliff?undefined:local);
      if(!cliff && !local.area) local.painted=field.painted(surroundingHabitat(mix(ax,bx,mid),mix(az,bz,mid))?.id);
      if(cliff ? Math.abs(height-high)<=Math.abs(height-low) : groundKind(local,height)===kinds[i]) from=mid; else to=mid;
    }
    const at=(from+to)/2, horizontal=az===bz?0:1, size=horizontal?dz:dx;
    pulls[i*2+horizontal]+=at*size*.985; pulls[j*2+horizontal]-=(1-at)*size*.985;
    touched[i]++; touched[j]++;
    if(!cliff) return;
    const lip=Math.max(high,low), lower=high>low?j:i;
    lips[i]=Math.max(lips[i],lip); lips[j]=Math.max(lips[j],lip);
    feet[lower]=1;
  };
  for(let i=0;i<count;i++){
    const x=pointX(i), z=pointZ(i);
    if(i%columns<columns-1) crossing(i,i+1,x,z,x+dx,z);
    if(i<count-columns) crossing(i,i+columns,x,z,x,z+dz);
  }
  for(let i=0;i<count;i++) if(touched[i]){
    moved[i*2]=pulls[i*2]/touched[i]; moved[i*2+1]=pulls[i*2+1]/touched[i];
  }
}

function buildSurface(field) {
  const base=baseGround();
  const heights=new Float32Array(count), tones=new Float32Array(count*3), walls=new Float32Array(count*3);
  const moved=new Float32Array(count*2), lips=new Float32Array(count), feet=new Float32Array(count);
  const kinds=new Uint8Array(count), tint=new THREE.Color(), rock=new THREE.Color(), local={};
  for(let i=0;i<count;i++){
    const y=heights[i]=lips[i]=field.profile(pointX(i),pointZ(i),local,base.heights[i]);
    local.beach=!local.area&&!!base.beach[i];
    local.painted=!local.area&&field.painted(base.owners[i]);
    const {area}=local, kind=kinds[i]=groundKind(local,y);
    if(area){
      groundTint(area.style,area.style==='lagoon'?0:y-habitatLevel(area),tint);
      rock.copy(cliffColors[cliffKind(area.style)]);
      if(kind%4===SAND) tint.copy(sand);
      if(kind%4===GRAVEL){ tint.copy(gravel); if(local.river!=null) rock.copy(cliffColors.wet); }
    }else if(kind<PLAINS) { tint.copy(gravel); rock.copy(cliffColors.wet); }
    else{
      const painted=kind%2===0;
      groundTint(painted?'plain':'paper',y-PLAIN,tint);
      if(local.beach) tint.copy(painted?sand:paleSand);
      rock.copy(painted?cliffColors.plain:cliffColors.paper);
    }
    if(y<SEA_LEVEL) tint.copy(sand);
    tones[i*3]=tint.r; tones[i*3+1]=tint.g; tones[i*3+2]=tint.b;
    walls[i*3]=rock.r; walls[i*3+1]=rock.g; walls[i*3+2]=rock.b;
  }
  slideToCliffs(field,heights,kinds,moved,lips,feet);
  // A wall takes the rock of the ground above it, not of the ground it stands on.
  for(let i=0;i<count;i++) if(feet[i]){
    let best=i;
    for(const j of [i-1,i+1,i-columns,i+columns]) if(j>=0&&j<count&&heights[j]>heights[best]) best=j;
    for(let k=0;k<3;k++) walls[i*3+k]=walls[best*3+k];
  }
  return { heights, kinds, tones, walls, moved, lips, feet, coast:shorelineDistances(heights,moved) };
}

// Two triangles per cell, split so that no triangle spans a cliff corner.
// The sea is opaque, so ground lying below it both before and after a change is left out.
function cellFaces({ heights, kinds }, before, faces) {
  const sunk=i=>heights[i]<SEA_LEVEL-.4&&before[i]<SEA_LEVEL-.4;
  let next=0;
  for(let i=0;i<count-columns;i++){
    if(i%columns===columns-1) continue;
    const b=i+1,c=i+columns,d=c+1;
    if(sunk(i)&&sunk(b)&&sunk(c)&&sunk(d)) continue;
    const main=Math.abs(heights[i]-heights[d])+(kinds[i]===kinds[d]?0:4), other=Math.abs(heights[b]-heights[c])+(kinds[b]===kinds[c]?0:4);
    if(main>other){
      faces[next++]=i;faces[next++]=c;faces[next++]=b;faces[next++]=b;faces[next++]=c;faces[next++]=d;
    }else{
      faces[next++]=i;faces[next++]=d;faces[next++]=b;faces[next++]=i;faces[next++]=c;faces[next++]=d;
    }
  }  return next;
}

function landMaterial() {
  const material=new THREE.MeshLambertMaterial({ vertexColors:true, flatShading:true });
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec3 wall;\nattribute vec2 edge;\nvarying vec3 vWall;\nvarying vec2 vEdge;\nvarying vec3 vLand;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n  vWall=wall; vEdge=edge; vLand=position;');
    shader.fragmentShader='varying vec3 vWall;\nvarying vec2 vEdge;\nvarying vec3 vLand;\n'+
      shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        vec3 side=normalize(cross(dFdx(vLand),dFdy(vLand)));
        float upright=1.0-smoothstep(.62,.74,abs(side.y));
        // A band of turf hangs over each lip; below it, one flat rock colour with a darker foot.
        float turf=1.0-smoothstep(.24,.27,vEdge.x-vLand.y);
        float layer=step(.5,fract((vLand.y+side.x*.35)*.62));
        vec3 rock=vWall*(1.0-.07*layer);
        vec3 facing=mix(rock,diffuseColor.rgb*.84,turf);
        diffuseColor.rgb=mix(diffuseColor.rgb*(1.0-.20*vEdge.y*vEdge.y),facing,upright);`);
  };
  return material;
}

export function createIslandSurface() {
  const geometry=new THREE.BufferGeometry(), vertices=new Float32Array(count*3);
  const faces=new Uint32Array((columns-1)*(rows-1)*6);
  const empty = { heights:new Float32Array(count).fill(floor), kinds:new Uint8Array(count), tones:new Float32Array(count*3), walls:new Float32Array(count*3),
    moved:new Float32Array(count*2), lips:new Float32Array(count).fill(floor), feet:new Float32Array(count), coast:new Float32Array(count).fill(SHORE_REACH) };
  const normals=new Float32Array(count*3);
  for(let i=0;i<count;i++){ vertices[i*3]=pointX(i); vertices[i*3+1]=floor; vertices[i*3+2]=pointZ(i); normals[i*3+1]=1; }
  cellFaces(empty,empty.heights,faces);
  geometry.setIndex(new THREE.BufferAttribute(faces,1).setUsage(THREE.DynamicDrawUsage));
  const attribute=(array,size)=>new THREE.BufferAttribute(array,size).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position',attribute(vertices,3));
  geometry.setAttribute('normal',new THREE.BufferAttribute(normals,3));
  geometry.setAttribute('color',attribute(new Float32Array(count*3),3));
  geometry.setAttribute('wall',attribute(new Float32Array(count*3),3));
  geometry.setAttribute('edge',attribute(new Float32Array(count*2),2));
  const mesh=new THREE.Mesh(geometry,landMaterial());
  mesh.receiveShadow=mesh.castShadow=true;
  mesh.frustumCulled=false; mesh.visible=false;
  const bed=new Uint8Array(count*4), displayed=new Float32Array(count).fill(floor), displayedCoast=new Float32Array(count).fill(SHORE_REACH);
  const shown={ tones:geometry.attributes.color.array, walls:geometry.attributes.wall.array, edge:geometry.attributes.edge.array, moved:new Float32Array(count*2) };
  const depth=new THREE.DataTexture(bed,columns,rows);
  depth.minFilter=depth.magFilter=THREE.LinearFilter;
  const shore={ depth:{value:depth}, size:{value:new THREE.Vector2(columns,rows)} };
  let from=empty,to=empty,progress=1,spread=null,changed=null,field=null;
  function update(t) {
    progress=t;
    // Only the part of the island that differs is touched, so raising one habitat stays smooth.
    let first=Infinity, last=-1;
    for(const i of changed){
      first=Math.min(first,i); last=Math.max(last,i);
      let height=mix(from.heights[i],to.heights[i],t);
      if(spread && from.heights[i]<=SEA_LEVEL && to.heights[i]>SEA_LEVEL && t<1){
        const distance=spread.distances[i];
        const emergingAt=.23+.37*(distance<0?1:distance/spread.farthest);
        height=t<emergingAt ? mix(from.heights[i],SEA_LEVEL,smooth(t,0,emergingAt))
          : mix(SEA_LEVEL,to.heights[i],smooth(t,emergingAt,1));
      }
      displayed[i]=height;
      const mx=shown.moved[i*2]=mix(from.moved[i*2],to.moved[i*2],t), mz=shown.moved[i*2+1]=mix(from.moved[i*2+1],to.moved[i*2+1],t);
      vertices[i*3]=pointX(i)+mx; vertices[i*3+1]=height; vertices[i*3+2]=pointZ(i)+mz;
      for(let k=i*3;k<i*3+3;k++){ shown.tones[k]=mix(from.tones[k],to.tones[k],t); shown.walls[k]=mix(from.walls[k],to.walls[k],t); }
      shown.edge[i*2]=mix(from.lips[i],to.lips[i],t); shown.edge[i*2+1]=mix(from.feet[i],to.feet[i],t);
      displayedCoast[i]=mix(from.coast[i],to.coast[i],t);
      bed[i*4]=Math.round(clamp((height+2.5)/4,0,1)*255);
      bed[i*4+1]=Math.round(displayedCoast[i]/SHORE_REACH*255);
      bed[i*4+3]=255;
    }
    if(last<0) return;
    for(const key of ['position','color','wall','edge']){
      const data=geometry.attributes[key];
      data.clearUpdateRanges(); data.addUpdateRange(first*data.itemSize,(last-first+1)*data.itemSize);
      data.needsUpdate=true;
    }
    depth.needsUpdate=true;
  }
  const differs=(a,b,i)=>a.heights[i]!==b.heights[i]||a.moved[i*2]!==b.moved[i*2]||a.moved[i*2+1]!==b.moved[i*2+1]||
    a.coast[i]!==b.coast[i]||a.lips[i]!==b.lips[i]||a.feet[i]!==b.feet[i]||a.tones[i*3]!==b.tones[i*3]||
    a.tones[i*3+1]!==b.tones[i*3+1]||a.walls[i*3]!==b.walls[i*3]||a.walls[i*3+1]!==b.walls[i*3+1];
  function set(next,animated) {
    field=next;
    const lips=new Float32Array(count), feet=new Float32Array(count);
    if(progress!==1) for(let i=0;i<count;i++){ lips[i]=shown.edge[i*2]; feet[i]=shown.edge[i*2+1]; }
    from=progress===1 ? to : { heights:displayed.slice(), tones:shown.tones.slice(), walls:shown.walls.slice(),
      moved:shown.moved.slice(), lips, feet, coast:displayedCoast.slice() };
    to=buildSurface(field);
    changed=[];
    for(let i=0;i<count;i++) if(from===empty||differs(from,to,i)) changed.push(i);
    spread=animated?emergenceDistances(from.heights,to.heights):null;
    geometry.setDrawRange(0,cellFaces(to,from.heights,faces)); geometry.index.needsUpdate=true;
    mesh.visible=true;
    update(animated?0:1);
  }
  changed=[]; update(1);
  const exact=(x,z)=>field.profile(x,z);
  return {
    mesh,shore,set,update,
    target:(x,z)=>sampleGrid(to.heights,x,z,field&&exact),
    height:(x,z)=>progress===1 ? sampleGrid(to.heights,x,z,field&&exact) : sampleGrid(displayed,x,z),
  };
}
