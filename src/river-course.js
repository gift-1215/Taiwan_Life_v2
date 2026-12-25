import { MathUtils } from 'three';

export const SALMON_HABITAT = 'spring-creek';
const { clamp, lerp, smoothstep } = MathUtils;

// The channel is drawn in its own coordinates and laid over the island with this offset, so the
// mountain valley, the magpie forest and the frog pool keep their places along one river.
export const RIVER_OFFSET = { x:1.39, z:-31.37 };
export const riverStation = z => z+RIVER_OFFSET.z;
export const SALMON_REACH = [-38.7,-22.6].map(riverStation);
export const WATERFALL = [-20.32,-18.48].map(riverStation);

// Stations follow the spring, the plateau, the falls, two short cascades and the inlet to the frog pool.
// Columns are z, x, water elevation, half-width, and central depth in channel units. The water runs
// level across each terrace and drops at its edge, so the banks stay flat beside it.
const stations = [
  [-44.55,-.25,12.18,.70,.64], [-43.18,3.47,12.10,.80,.68],
  [-41.85,8.6,12.02,.85,.70], [-40.3,13.3,10.10,1.08,.76], [-38.8,18.25,9.92,1.38,1.05],
  [-36.6,29.3,9.88,1.40,1.16], [-34.0,37.1,9.84,1.60,1.23],
  [-31.8,35.2,9.80,1.52,1.10], [-29.1,25.9,9.76,1.43,1.12],
  [-26.45,20.6,9.72,1.65,1.26], [-24.6,21.3,9.69,1.44,1.13],
  [-22.25,24.6,9.65,1.33,.96],
  [-20.32,25.98,9.60,1.38,.68],
  [-18.48,27.23,4.84,1.98,1.17], [-16.46,27.56,4.80,2.18,1.06],
  [-14.6,27.44,4.76,1.55,.71], [-13.1,27.36,2.42,1.45,.70], [-11.25,27.31,2.38,1.27,.61],
  [-7.25,28.83,2.34,1.19,.56], [-3.15,28.92,2.30,1.23,.50],
  [1.0,26.85,2.26,1.28,.45], [2.9,25.9,.80,1.18,.42],
  [8.05,23.49,.596,1.07,.37], [10.77,22.21,.550,1.09,.33], [13.9,20.05,.550,1.36,.30],
];
const FIRST = stations[0][0], LAST = stations.at(-1)[0];
export const RIVER_START = riverStation(FIRST);
export const RIVER_END = riverStation(LAST);

function slopes(index, attribute) {
  const a=stations[Math.max(0,index-1)], b=stations[Math.min(stations.length-1,index+1)];
  return (b[attribute]-a[attribute])/(b[0]-a[0]);
}
const bends=stations.map((_,i)=>slopes(i,1));

export function riverAt(worldZ, stage = 0) {
  const z=worldZ-RIVER_OFFSET.z;
  if(z<FIRST-1e-6||z>LAST+1e-6) return null;
  let i=0;
  while(i<stations.length-2 && z>stations[i+1][0]) i++;
  const a=stations[i], b=stations[i+1], dz=b[0]-a[0], t=(z-a[0])/dz;
  const curve=t*t*(3-2*t), u=t*(1-t);
  const x=lerp(a[1],b[1],curve)+dz*u*((1-t)*bends[i]-t*bends[i+1]);
  const grade=lerp(a[2],b[2],t);
  const bendWidth=.055*Math.sin(z*2.2)+.09*Math.sin(z*.88+.7);
  const deepPool=stage>=3 ? Math.exp(-(((z+33.8)/2.8)**2))*.39 : 0;
  const reach=smoothstep(z,-41.0,-38.1)*(1-smoothstep(z,-22.6,-20.9));
  const slope=6*u*(b[1]-a[1])/dz+(1-4*t+3*t*t)*bends[i]+(3*t*t-2*t)*bends[i+1];
  const headwater=1-smoothstep(z,-40.45,-38.8);
  const crossSection=lerp(1,Math.min(3.4,Math.hypot(1,slope)),Math.max(headwater*.95,reach*.89));
  const width=(lerp(a[3],b[3],curve)+bendWidth+deepPool*.78+.39*reach)*crossSection;
  return {x:x+RIVER_OFFSET.x,z:worldZ,y:grade,width,depth:lerp(a[4],b[4],curve)+deepPool};
}

export function waterfallAt(lip, plunge, time) {
  // The cliff drops away underneath the arc. Water accelerates until it reaches the basin.
  const travel=Math.pow(time,.72);
  return {
    x:lerp(lip.x,plunge.x,travel), z:lerp(lip.z,plunge.z,travel),
    y:lerp(lip.y,plunge.y,time*time),
    width:lerp(lip.width,plunge.width*.78,smoothstep(time,.66,1))-.14*Math.sin(time*Math.PI),
  };
}

export function riverBed(x, reach) {
  const cross=Math.abs(x-reach.x)/reach.width;
  const cut=smoothstep(cross,.34,1.24);
  const gravel=(.036*Math.sin(x*2.8+reach.z*1.27)+.022*Math.cos(x*4.7-reach.z*2.4))*(1-smoothstep(cross,.2,1.10));
  return reach.y + reach.depth*(cut*1.51-1)+gravel;
}

// Cut the channel into the terraces with a short steep bank, and raise a low bank only where the
// ground beside it would otherwise sit below the water.
export function watershedHeight(x,z,height,stage) {
  const reach=riverAt(clamp(z,RIVER_START,RIVER_END),stage);
  const endCap=z<RIVER_START?Math.abs(z-RIVER_START)/.91:z>RIVER_END?(z-RIVER_END)/1.72:0;
  const d=Math.hypot((x-reach.x)/reach.width,endCap);
  if(d>2.3) return height;
  // Where the river runs out into the pool it needs no banks of its own.
  const support=lerp(reach.y+.26,Math.min(height,reach.y+.26),Math.max(smoothstep(d,1.45,2.3),smoothstep(z,riverStation(5.2),riverStation(7.2))));
  const bank=Math.max(height,support);
  return lerp(riverBed(x,reach)+endCap*endCap*.46,bank,smoothstep(d,1.0,1.20));
}
