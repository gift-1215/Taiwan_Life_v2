import * as THREE from 'three';
import { illustratedMaterial } from './models.js';
import { HABITATS, SPOONBILL_LAGOON } from './data.js';
import { RIVER_END, RIVER_START, SALMON_HABITAT, riverAt, watershedHeight } from './river-course.js';

export const LAND_SCALE = Math.sqrt(10);
export const HABITAT_SCALE = Math.SQRT2;
export const SEA_LEVEL = -.165;
const floor = -2.5;
const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;

// Local contours, from the low southeastern shore to the inland mountain spine.
const shapes = [
  [0, 0, 2.8, [[-12,-1],[-10,-6],[-4,-9],[2,-10],[8,-7],[11,-2],[10,3],[7,7],[1,9],[-6,8],[-11,4]]],
  [17, -7, 2.1, [[-12,1],[-10,-5],[-4,-9],[3,-11],[10,-8],[13,-2],[11,4],[7,7],[1,8],[-6,6]]],
  [14, 10, 3.0, [[-10,-1],[-8,-6],[-2,-9],[6,-9],[11,-5],[12,-1],[8,2],[9,5],[3,8],[-4,8],[-9,4]]],
  [-9, 12, 3.3, [[-12,2],[-11,-3],[-7,-7],[-2,-9],[5,-7],[10,-3],[10,2],[6,7],[1,9],[-7,7]]],
  [-17, 0, 2.0, [[-13,2],[-12,-3],[-7,-8],[-2,-9],[4,-7],[10,-4],[11,1],[7,5],[1,9],[-7,8]]],
  [-1.3, -16.9, 3.25, [[-10.5,1],[-9.1,-5],[-4,-9],[3,-10],[9,-7],[11,-3],[10,2],[7,7],[0,9],[-8.4,6]]],
  [-21.4, -11.6, 2.1, [[-11.2,1],[-10.0,-4.4],[-6.9,-7.5],[.3,-8.9],[6.8,-7.6],[10.5,-4.2],[10.4,.7],[8.2,4.9],[4.5,5.1],[1.3,7.1],[-6.4,7.3],[-9.8,5.5]]],
  [-6.0, -28, 3.55, [[-13,2],[-11,-5],[-7,-9],[-1,-12],[5,-10],[11,-6],[13,0],[10,5],[5,9],[-2,10],[-10,7]]],
  [5.2, 18.8, 3.75, [[-11,-2],[-7,-7],[-1,-8],[7,-7],[11,-3],[12,1],[8,5],[4,8],[-2,9],[-7,6],[-10,2]]],
  [48, -3, 0, []],
  [24, 13.7, 1.85, [[-10,-3],[-6,-6],[2,-6],[7,-4],[10,-1],[8,3],[5,6],[0,6],[-5,5],[-10,1]]],
  [17.4, -25.9, 3.6, [[-18.4,-1.8],[-21.4,-5.5],[-17.9,-9.1],[-10.7,-11.1],[-1.8,-12.9],[5.8,-11.3],[12.9,-8.6],[16.4,-4.6],[16.0,.2],[12.0,5.2],[8.2,7.8],[4.9,10.0],[1.0,12.8],[-3.9,12.6],[-8.0,10.2],[-11.0,6.1],[-13.1,2.2]]],
];


// Later restorations fill these low saddles on the coast of land already visible.
const saddles = [
  [],
  [[.91, [[4,-7],[9,-8],[16,-6],[19,-1],[14,2],[9,3],[4,1]]]],
  [[.69, [[4,3],[9,0],[16,-1],[21,4],[20,8],[11,9],[5,8],[2,5]]]],
  [[.80, [[-14,2],[-6,1],[1,3],[4,7],[0,11],[-9,13],[-15,9]]]],
  [[1.04, [[-18,-5],[-13,-8],[-7,-6],[-4,-1],[-6,5],[-13,10],[-18,7]]]],
  [[3.32, [[-6,-15],[-2,-20],[6,-21],[9,-16],[8,-11],[3,-6],[-3,-6],[-6,-10]]]],
  [[1.60, [[-23,-13],[-13,-16],[-7,-13],[-4,-7],[-9,-6],[-14,-3],[-23,-3],[-26,-7]]]],
  [[5.35, [[-16,-23],[-9,-29],[1,-29],[8,-24],[7,-17],[0,-13],[-9,-15],[-15,-17]]]],
  [[.76, [[-6,12],[3,12],[10,11],[16,14],[15,20],[7,24],[-2,22],[-7,17]]]],
  [],
  [],
  [[4.4, [[5.7,-25.9],[15,-26.1],[20.4,-20.1],[24.6,-16.3],[21.4,-13.5],[14.0,-15],[10,-17.1],[6.1,-19.5]]]],
].map(list=>list.map(([height,polygon])=>[height,polygon.map(([x,z])=>[x*HABITAT_SCALE,z*HABITAT_SCALE])]));

const landformOrder=['foothill','rain-tree','rain-pool','dune','log-valley','fern-ridge','ridge','cloud-forest','turtle-shore','deep-water','spoonbill-lagoon',SALMON_HABITAT];

export const ISLAND_AREAS = [...HABITATS, SPOONBILL_LAGOON].map(area => {
  const index=landformOrder.indexOf(area.id);
  const [x, z, shore, outline] = shapes[index];
  const polygon = outline.map(([u,v])=>[u*HABITAT_SCALE,v*HABITAT_SCALE]);
  return { ...area, x:x*HABITAT_SCALE, z:z*HABITAT_SCALE, shore:shore*1.15, polygon,
    rx: polygon.length ? Math.max(...polygon.map(p=>Math.abs(p[0]))) : 22,
    rz: polygon.length ? Math.max(...polygon.map(p=>Math.abs(p[1]))) : 26,
    seed:index+1 };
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

function contourDistance(polygon, x, z) {
  let inside = false, closest = Infinity;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, az] = polygon[j], [bx, bz] = polygon[i];
    const dx = bx - ax, dz = bz - az;
    const t = THREE.MathUtils.clamp(((x-ax)*dx + (z-az)*dz) / (dx*dx + dz*dz),0,1);
    closest = Math.min(closest, (x-ax-dx*t)**2 + (z-az-dz*t)**2);
    if ((az > z) !== (bz > z) && x < ax + dx * (z - az) / dz) inside = !inside;
  }
  return Math.sqrt(closest) * (inside ? 1 : -1);
}

export function boundaryDistance(area, x, z) {
  if (!area.polygon.length) return -Infinity;
  return contourDistance(area.polygon,x,z) + (valueNoise(x*.25,z*.25,area.seed)-.5)*1.15;
}

const rise = (x, z, cx, cz, width, depth) => Math.exp(-(((x-cx)/width)**2 + ((z-cz)/depth)**2));
const slopes = {
  meadow: (x,z) => .83 + rise(x,z,-3,-5,6,3.6)*.75 + rise(x,z,5,-2,4,5)*.24,
  canopy: (x,z) => 2.08 + smooth(z-x*.16,2,7)*-.72 + (1-smooth(z-x*.17,2.0,4.3))*1.76
    + (1-smooth(z,-5,.8))*.92,
  pond: (x,z) => .66 + rise(x,z,4,5,5,3)*.50 + rise(x,z,-5,-4,3,6)*.38,
  grass: (x,z) => .68 + rise(x,z,-4,0,5,7)*1.12 + rise(x,z,2,4,4,3.4)*.53,
  valley: (x,z) => 1.07 + rise(x,z,-5,-2,5,6)*2.04 + rise(x,z,3,-5,3.4,5)*2.26,
  fruit: (x,z) => 4.55 + (1-smooth(z,-4.3,6.9))*3.6
    + rise(x,z,-4,-4,4.9,5.9)*3.7 + rise(x,z,4.5,-2.9,5.2,5.6)*2.45,
  ridge: (x,z) => 5.71 + rise(x,z,-2.7,-3.1,11,5)*.44 - .036*z + .10*Math.sin(x*.43+z*.18),
  mountain: (x,z) => 6.4 + rise(x,z,-1.1,-3,13.3,16)*12.9
    + rise(x,z,-3.8,-6.8,7.3,7.5)*7.7 + rise(x,z,5,-5,6.4,6.5)*2.8,
  beach: (x,z) => .59 + rise(x,z,-4.0,-1.4,8.9,3.7)*.43 + rise(x,z,4.4,-4.9,4.1,3.9)*.51,
  lagoon: (x,z) => .20 + rise(x,z,1.8,-4.2,6.7,1.35)*.65 + rise(x,z,4,4.9,4.7,1.60)*.54,
  stream: (x,z) => 14.02-.043*z + rise(x,z,-16.2,-5.7,6.0,4.6)*5.18
    + rise(x,z,6.9,-5.62,5.72,5.25)*1.95 + rise(x,z,-7.2,4.9,4.5,4.1)*1.32
    - smooth(z+x*.10,10.15,13.15)*8.85,
};

const scaleCoordinates = values => values.map((value,index)=>index<4 ? value*HABITAT_SCALE : value);
const pools = {
  meadow: scaleCoordinates([3.0,-2.1,1.65,1.23,.73,.64]),
  pond: scaleCoordinates([.18,.1,4.75,3.51,.55,.69]),
  lagoon: scaleCoordinates([1.1,.15,6.5,3.5,.125,.37]),
};

const milestones = [
  [[-5.6,2.7],[-6.7,-3.8],[-5.7,5.0,2.58,1.32,.66,.60]],
  [[-6.6,5.45],[8.95,-5.10],[4.7,5.6,2.2,1.2,.92,.82]],
  [[-3.0,5.6],[6.3,-2.2],[4.15,2.5,3.5,2.5,.55,.72]],
  [[-5.65,-2.1],[-6.3,2.6],[.60,5.3]],
  [[-3.8,3.45],[2.2,-2.65],[-6.0,4.45,2.50,1.30,1.32,.89]],
  [[2.3,2.5],[5.4,-4.1],[-.7,5.2,2.52,1.27,4.78,.93]],
  [[-6.6,-3.1],[-4.8,-5.6],[4.5,-3.7,2.20,1.4,5.58,.74]],
  [[4.8,1.95],[6.4,-7.1],[4.8,-4.3,1.78,1.30,22.20,.81]],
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
  return [x+3.5,z+.85,1.28,.87,water+.66,.72];
}

const escarpments = {
  meadow:[4.4,4.5,2.0,.14], canopy:[4.45,2.6,4.0,-.13], pond:[1.05,3.0,4.2,-.16],
  grass:[3.05,4.1,3.3,.22], valley:[4.1,4.8,2.5,.2], fruit:[4.15,4.35,3.1,-.3],
  ridge:[2.4,4.80,1.74,-.14], mountain:[5.05,3.55,4.0,-.12], beach:[1.15,5.4,2.1,.37],
  stream:[2.45,3.55,2.10,-.32],
};
function ledge(x,z,cx,cz,width,depth,angle) {
  const dx=x-cx,dz=z-cz,c=Math.cos(angle),q=Math.sin(angle);
  const a=(dx*c+dz*q)/(width*HABITAT_SCALE), b=(dz*c-dx*q)/(depth*HABITAT_SCALE);
  return Math.exp(-(a**4+b**4)*1.28);
}

export function poolDistance(area, pool, x, z) {
  const [px,pz,rx,rz] = pool;
  return Math.hypot((x-px)/rx,(z-pz)/rz) + (valueNoise(x*.48,z*.48,area.seed+31)-.5)*.19;
}

function carvePool(area, pool, x, z, height) {
  const r = poolDistance(area,pool,x,z);
  return mix(height, Math.min(height,pool[4] - pool[5] * (1-smooth(r, .19, 1.26))), 1-smooth(r,.88,1.36));
}

export function groundHeight(area, x, z, stage = 0, edge = boundaryDistance(area,x,z)) {
  if (area.style === 'ocean') return floor;
  const [u,v]=[x/HABITAT_SCALE,z/HABITAT_SCALE];
  let shelf = slopes[area.style](u,v) + (valueNoise(x*.28,z*.28,area.seed+9)-.5)*.21
    + (valueNoise(x*.94,z*.94,area.seed+15)-.5)*.043;
  if (stage>=1 && ['grass','pond','beach'].includes(area.style)) {
    const [px,pz]=featurePoint(area,1);
    shelf+=ledge(x,z,px,pz,3.9,2.7,-.28)*(area.style==='pond'?.64:.86);
  }
  if (stage>=2) {
    const [px,pz]=featurePoint(area,2);
    const [mass,width,depth,angle]=escarpments[area.style];
    shelf+=mass*ledge(x,z,px,pz,width,depth,angle)*smooth(edge,.18,2.0);
    if(area.style==='grass') shelf+=2.05*ledge(x,z,px+5*HABITAT_SCALE,pz+2.0,2.35,1.92,-.18);
    if(area.style==='beach') edge+=2.9*ledge(x,z,px,pz,6.1,3.4,.36);
  }
  if (stage>=3) {
    const [px,pz]=featurePoint(area,3);
    if(area.style==='grass') shelf+=.91*ledge(x,z,px-2.0,pz,5.2,1.58,.18);
    if(area.style==='valley'||area.style==='fruit'||area.style==='mountain') shelf+=1.54*ledge(x,z,px-3.7,pz-1.8,2.9,2.9,.16);
  }
  if(edge<0) return SEA_LEVEL+Math.max(floor-SEA_LEVEL,edge*.46);
  const fraction=edge/area.shore;
  let shoulder=smooth(fraction,0,1);
  if(area.style==='stream' && fraction<1){
    const shift=(valueNoise(x*.24,z*.19,142)-.5)*.17;
    const layers=.27*smooth(fraction+shift,0,.32)+.27*smooth(fraction-shift,.38,.63)
      +.46*smooth(fraction+shift*.54,.67,1);
    const cliff=smooth(v,5.2,9.9)*smooth(fraction,0,.14)*(1-smooth(fraction,.86,1));
    shoulder=mix(shoulder,layers,cliff*.78);
  }
  return mix(SEA_LEVEL,shelf,shoulder);
}

function joiningGround(area, x,z) {
  let height=floor;
  for(const [shelf,polygon] of saddles[area.seed-1]){
    const edge=contourDistance(polygon,x,z)+(valueNoise(x*.20,z*.20,area.seed+7)-.5)*.67;
    const bank=shelf+(valueNoise(x*.32,z*.32,area.seed+19)-.5)*.20;
    height=Math.max(height,edge<0?Math.max(floor,SEA_LEVEL+edge*.46):mix(SEA_LEVEL,bank,smooth(edge,0,2.9)));
  }
  return height;
}

// Bright, clean grass tops (base, a broad darker patch, a sunlit highlight) per habitat.
const paint = {
  meadow: ['#93cf5c','#74ba4c','#bfe07a'],
  canopy: ['#80c45c','#5fa74e','#acd56f'],
  pond: ['#74c792','#55ad83','#a5dba5'],
  grass: ['#b0d16d','#93c05e','#d4e48f'],
  valley: ['#d4ad74','#c3965f','#e5c995'],
  fruit: ['#7ec673','#58aa66','#ade08a'],
  ridge: ['#a9cc62','#8ab654','#cfe088'],
  mountain: ['#6fc28d','#50a477','#9ed8a5'],
  beach: ['#f7deab','#efcf98','#fcecc9'],
  lagoon: ['#ddc99a','#cdb789','#ecdfb7'],
  stream: ['#7cc69c','#5bad86','#a9d9ab'],
};
const colors = Object.fromEntries(Object.entries(paint).map(([id, palette]) => [id,palette.map(hex => new THREE.Color(hex))]));
const sand = new THREE.Color('#f6e0b2'), damp = new THREE.Color('#62b08c');
// The grass-top colour the ground has at a world position (same soft patches as the terrain itself),
// so plants growing out of it can start from exactly the ground's colour.
export function groundTint(style, x, z, target = new THREE.Color()) {
  const palette = colors[style] ?? colors.meadow;
  const fold = valueNoise(x*.23+z*.062,z*.23-x*.071,301)-.5;
  const patch = valueNoise(x*.124+z*.037+1.7*fold,z*.158-x*.044+1.6*fold,93);
  const moss = valueNoise(x*.39+z*.24,z*.47-x*.22,64);
  const ease = THREE.MathUtils.smoothstep;
  return target.copy(palette[0]).lerp(palette[1],ease(patch,.30,.80)*.55).lerp(palette[2],ease(moss,.55,.88)*.38);
}
// Cliff faces are layered earth, read as clean horizontal strata (light, mid and a thin darker seam),
// like a cut through soil and rock, instead of streaky noise.
const strata = {
  earth: ['#e6c9a0','#d3ab80','#bb8f68'],
  clay: ['#e7bb90','#d6a074','#be825b'],
  stone: ['#e7dcc8','#d3c3a6','#b9a586'],
  wet: ['#dcd2bd','#c9b99d','#ad9c80'],
};
const strataColors = Object.fromEntries(Object.entries(strata).map(([id, palette]) => [id, palette.map(hex => new THREE.Color(hex))]));
const cliffKind = style => style==='valley' ? 'clay' : style==='ridge'||style==='mountain' ? 'stone' : style==='stream' ? 'wet' : 'earth';

export const ISLAND_BOUNDS = { minX:-48, maxX:61, minZ:-64, maxZ:51 };
export const SHORE_REACH = 9;
const spacing = .54;
const columns = Math.ceil((ISLAND_BOUNDS.maxX - ISLAND_BOUNDS.minX)/spacing)+1;
const rows = Math.ceil((ISLAND_BOUNDS.maxZ - ISLAND_BOUNDS.minZ)/spacing)+1;
const count = columns * rows;
const { minX, maxX, minZ, maxZ } = ISLAND_BOUNDS;
const dx = (maxX-minX)/(columns-1), dz = (maxZ-minZ)/(rows-1);
const pointX = idx => minX + idx % columns * dx;
const pointZ = idx => minZ + Math.floor(idx/columns) * dz;

export function islandField(areas) {
  const stream=areas.find(area=>area.id===SALMON_HABITAT);
  const pondArea=ISLAND_AREAS.find(area=>area.style==='pond');
  const pondRestored=areas.some(area=>area.id===pondArea.id);
  function profile(x,z,result) {
    let highest = floor, next = floor, winner = null, second = null;
    for (const area of areas) {
      if (area.style==='ocean') continue;
      const lx = x-area.x, lz = z-area.z;
      if (Math.abs(lx)>area.rx+6 || Math.abs(lz)>area.rz+6) continue;
      const stage=area.stage??0;
      let height=Math.max(groundHeight(area,lx,lz,stage),joiningGround(area,x,z));
      // A saddle can sit beside a basin, including along its inlet.
      const pool=primaryPool(area), expansion=stage>=3 ? featurePoint(area,3) : null;
      if(pool) height=carvePool(area,pool,lx,lz,height);
      if(area.style==='pond') height=carvePool(area,creek,lx,lz,height);
      if(expansion?.length>2) height=carvePool(area,expansion,lx,lz,height);
      const spring=highSpring(area,stage);
      if(spring) height=carvePool(area,spring,lx,lz,height);
      if (height > highest) { next = highest; second = winner; highest = height; winner = area; }
      else if (height > next) { next = height; second = area; }
    }
    if (stream && x>-6 && x<ISLAND_BOUNDS.maxX-2 && z>RIVER_START-1.5 && z<RIVER_END+7){
      if(!pondRestored){
        const pool=primaryPool(pondArea), lx=x-pondArea.x, lz=z-pondArea.z;
        const radius=poolDistance(pondArea,pool,lx,lz);
        if(radius<1.57){
          const basin=carvePool(pondArea,pool,lx,lz,mix(SEA_LEVEL-.25,1.04,1-smooth(radius,1.06,1.57)));
          if(basin>highest){ highest=basin; winner=stream; }
        }
      }
      if(z<RIVER_END+1.45){
        const before=highest;
        highest=watershedHeight(x,z,highest,stream.stage??0);
        if(Math.abs(highest-before)>.045){
          if(result){
            const reach=riverAt(THREE.MathUtils.clamp(z,RIVER_START,RIVER_END),stream.stage);
            result.river=reach && Math.abs(x-reach.x)<reach.width*1.25 ? reach.y-highest : null;
          }
          if(!winner||highest>before+.25 && before<SEA_LEVEL+.12) winner=stream;
        }
      }
    }
    const gap=Math.max(0,highest-next);
    if (result) { result.area = winner; result.second = second; result.gap = gap; }
    // Round the saddle where two sheets of the same land meet, tapering out below the waterline.
    return highest+Math.max(0,.46-gap)**2*.52*smooth(highest,-.18,.30);
  }
  return { profile, areas };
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

function sampleGrid(heights,x,z) {
  const u=(x-minX)/dx, v=(z-minZ)/dz;
  if (u<0 || v<0 || u>=columns-1 || v>=rows-1) return floor;
  const col=Math.floor(u), row=Math.floor(v), index=row*columns+col;
  const s=u-col,t=v-row;
  if ((row+col)%2) {
    return s+t<=1 ? heights[index]*(1-s-t)+heights[index+1]*s+heights[index+columns]*t
      : heights[index+columns+1]*(s+t-1)+heights[index+1]*(1-t)+heights[index+columns]*(1-s);
  }
  return s>=t ? heights[index]*(1-s)+heights[index+1]*(s-t)+heights[index+columns+1]*t
    : heights[index]*(1-t)+heights[index+columns]*(t-s)+heights[index+columns+1]*s;
}

function gridNormals(heights) {
  const normals = new Float32Array(count*3);
  for(let i=0;i<count;i++){
    const col=i%columns, row=Math.floor(i/columns);
    const sx=col>0&&col<columns-1?(heights[i+1]-heights[i-1])/(2*dx):0;
    const sz=row>0&&row<rows-1?(heights[i+columns]-heights[i-columns])/(2*dz):0;
    const length=Math.hypot(sx,sz,1);
    normals.set([-sx/length,1/length,-sz/length],i*3);
  }
  return normals;
}

// Bake a top-down distance over the same terrain grid used for the waterline.
function shorelineDistances(heights) {
  const shore=new Float32Array(count).fill(SHORE_REACH);
  const diagonal=Math.hypot(dx,dz);
  for(let i=0;i<count;i++){
    const h=heights[i]-SEA_LEVEL;
    if(h>=0){shore[i]=0;continue;}
    for(const [next,horizontal] of [[i-1,true],[i+1,true],[i-columns,false],[i+columns,false]]){
      if(next<0||next>=count||(horizontal&&Math.floor(next/columns)!==Math.floor(i/columns))) continue;
      const above=heights[next]-SEA_LEVEL;
      if(above>=0) shore[i]=Math.min(shore[i],-h/(above-h)*(horizontal?dx:dz));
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

function buildSurface(field) {
  const heights = new Float32Array(count), tones = new Float32Array(count*3);
  const memberships = [];
  for (let i=0;i<count;i++) {
    const local={};
    heights[i]=field.profile(pointX(i),pointZ(i),local);
    memberships.push(local);
  }
  const normals=gridNormals(heights), tint=new THREE.Color(), rock=new THREE.Color();
  for(let i=0;i<count;i++){
    const {area,second,gap,river}=memberships[i];
    const x=pointX(i),z=pointZ(i),y=heights[i];
    const palette=colors[area?.style ?? 'meadow'];
    const fold=valueNoise(x*.23+z*.062,z*.23-x*.071,301)-.5;
    const patch=valueNoise(x*.124+z*.037+1.7*fold,z*.158-x*.044+1.6*fold,93);
    const moss=valueNoise(x*.39+z*.24,z*.47-x*.22,64);
    const outside=i%columns<6||i%columns>=columns-6||i<columns*6||i>=count-columns*6;
    const shoreNeighbor=outside?floor:Math.min(heights[i-5],heights[i+5],heights[i-columns*5],heights[i+columns*5]);
    const shore=(1-smooth(y,SEA_LEVEL+.13,.60))*(1-smooth(shoreNeighbor,SEA_LEVEL-.08,SEA_LEVEL+.22));
    // Grass: one base tone with broad soft patches and sunlit highlights, no fine mottling.
    tint.copy(palette[0]).lerp(palette[1],smooth(patch,.30,.80)*.55).lerp(palette[2],smooth(moss,.55,.88)*.38);
    if(second) tint.lerp(colors[second.style][0],(1-smooth(gap,0,.76))*.39);
    // A clear edge where the grass cap ends and the cliff begins.
    const bedrock=smooth(1-normals[i*3+1],.13,.25);
    const [light,mid,seamColor]=strataColors[cliffKind(area?.style)];
    // Broad, soft strata (no thin lines, which zig-zag across the stretched cliff triangles),
    // a little darker toward the foot of each wall.
    const level=y*1.35+fold*.22;
    rock.copy(light).lerp(mid,.5+.5*Math.sin(level*Math.PI*2)).lerp(seamColor,(1-smooth(y,SEA_LEVEL+.2,1.6))*.35);
    tint.lerp(rock,bedrock).lerp(sand,shore*(1-bedrock*.52));
    if(area?.style==='pond' && y>=.34) tint.lerp(damp,(1-smooth(y,.45,.86))*.37);
    if(area?.style==='lagoon') tint.lerp(damp,(1-smooth(y,.15,.48))*.36);
    if(river!=null && river>-.17) tint.lerp(strataColors.wet[0],.30+smooth(river,-.06,.40)*.42);
    tones.set([tint.r,tint.g,tint.b],i*3);
  }
  return { heights, tones, normals, coast:shorelineDistances(heights) };
}

export function createIslandSurface() {
  const geometry=new THREE.BufferGeometry(), vertices=new Float32Array(count*3), faces=[];
  const empty = { heights: new Float32Array(count).fill(floor), tones: new Float32Array(count*3), normals: new Float32Array(count*3), coast:new Float32Array(count).fill(SHORE_REACH) };
  for(let i=0;i<count;i++){
    vertices.set([pointX(i),floor,pointZ(i)],i*3);
    empty.normals[i*3+1]=1;
    if(i%columns===columns-1 || i>=count-columns) continue;
    const b=i+1,c=i+columns,d=c+1;
    if((Math.floor(i/columns)+i%columns)%2) faces.push(i,c,b,b,c,d);
    else faces.push(i,d,b,i,c,d);
  }
  geometry.setIndex(faces);
  geometry.setAttribute('position',new THREE.BufferAttribute(vertices,3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('normal',new THREE.BufferAttribute(empty.normals.slice(),3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color',new THREE.BufferAttribute(empty.tones.slice(),3).setUsage(THREE.DynamicDrawUsage));
  const mesh=new THREE.Mesh(geometry,illustratedMaterial({ vertexColors:true }, 'terrain'));
  mesh.frustumCulled=false; mesh.visible=false;
  const bed=new Uint8Array(count*4), displayed=new Float32Array(count).fill(floor), displayedCoast=new Float32Array(count).fill(SHORE_REACH);
  const depth=new THREE.DataTexture(bed,columns,rows);
  depth.minFilter=depth.magFilter=THREE.LinearFilter;
  const shore={ depth:{value:depth}, size:{value:new THREE.Vector2(columns,rows)} };
  let from=empty,to=empty,progress=1,spread=null;
  function update(t) {
    progress=t;
    const normal=geometry.attributes.normal.array, color=geometry.attributes.color.array;
    for(let i=0;i<vertices.length;i++){
      normal[i]=mix(from.normals[i],to.normals[i],t); color[i]=mix(from.tones[i],to.tones[i],t);
    }
    for(let i=0;i<count;i++){
      let height=mix(from.heights[i],to.heights[i],t);
      if(spread && from.heights[i]<=SEA_LEVEL && to.heights[i]>SEA_LEVEL && t<1){
        const distance=spread.distances[i];
        const emergingAt=.23+.37*(distance<0?1:distance/spread.farthest);
        height=t<emergingAt ? mix(from.heights[i],SEA_LEVEL,smooth(t,0,emergingAt))
          : mix(SEA_LEVEL,to.heights[i],smooth(t,emergingAt,1));
      }
      displayed[i]=vertices[i*3+1]=height;
      displayedCoast[i]=mix(from.coast[i],to.coast[i],t);
      bed[i*4]=Math.round(THREE.MathUtils.clamp((height+2.5)/4,0,1)*255);
      bed[i*4+1]=Math.round(displayedCoast[i]/SHORE_REACH*255);
      bed[i*4+3]=255;
    }
    for(const key of ['position','normal','color']) geometry.attributes[key].needsUpdate=true;
    depth.needsUpdate=true;
  }
  function set(field,animated) {
    from=progress===1 ? to : { heights:displayed.slice(), tones:geometry.attributes.color.array.slice(), normals:geometry.attributes.normal.array.slice(), coast:displayedCoast.slice() };
    to=buildSurface(field);
    spread=animated?emergenceDistances(from.heights,to.heights):null;
    mesh.visible=field.areas.length>0;
    update(animated?0:1);
  }
  update(1);
  return {
    mesh,shore,set,update,
    target:(x,z)=>sampleGrid(to.heights,x,z),
    height:(x,z)=>sampleGrid(displayed,x,z),
  };
}
