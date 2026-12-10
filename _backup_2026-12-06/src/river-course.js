import { MathUtils } from 'three';

export const SALMON_HABITAT = 'spring-creek';
export const SALMON_REACH = [-38.7,-22.6];
export const WATERFALL = [-20.32,-18.48];
const { clamp, lerp, smoothstep } = MathUtils;

// Stations follow the spring, the plateau, the falls, and the inlet to the frog pool.
// Columns are z, x, water elevation, half-width, and central depth in world units.
const stations = [
  [-44.55,-.25,19.35,.60,.64], [-43.18,3.47,18.38,.72,.68],
  [-42.10,7.74,17.04,.77,.70], [-40.3,13.3,14.91,1.08,.76], [-38.8,18.25,13.73,1.38,1.05],
  [-36.6,29.3,13.57,1.40,1.16], [-34.0,37.1,13.47,1.60,1.23],
  [-31.8,35.2,13.39,1.52,1.10], [-29.1,25.9,13.30,1.43,1.12],
  [-26.45,20.6,13.18,1.65,1.26], [-24.6,21.3,13.12,1.44,1.13],
  [-22.25,24.6,13.04,1.33,.96],
  [WATERFALL[0],25.98,12.95,1.38,.68],
  [WATERFALL[1],27.23,4.80,1.98,1.17], [-16.46,27.56,4.68,2.18,1.06],
  [-14.8,27.44,4.33,1.45,.71], [-11.25,27.31,3.49,1.17,.61],
  [-7.25,28.83,2.52,1.09,.56], [-3.15,28.92,1.61,1.13,.50],
  [.7,26.92,1.12,1.18,.43], [4.36,25.19,.80,1.08,.40],
  [8.05,23.49,.596,1.07,.37], [10.77,22.21,.550,1.09,.33], [13.9,20.05,.550,1.36,.30],
];
export const RIVER_START = stations[0][0];
export const RIVER_END = stations.at(-1)[0];

function slopes(index, attribute) {
  const a=stations[Math.max(0,index-1)], b=stations[Math.min(stations.length-1,index+1)];
  return (b[attribute]-a[attribute])/(b[0]-a[0]);
}
const bends=stations.map((_,i)=>slopes(i,1));

export function riverAt(z, stage = 0) {
  if(z<RIVER_START||z>RIVER_END) return null;
  let i=0;
  while(i<stations.length-2 && z>stations[i+1][0]) i++;
  const a=stations[i], b=stations[i+1], dz=b[0]-a[0], t=(z-a[0])/dz;
  const curve=t*t*(3-2*t), u=t*(1-t);
  const x=lerp(a[1],b[1],curve)+dz*u*((1-t)*bends[i]-t*bends[i+1]);
  const grade=lerp(a[2],b[2],t);
  const bendWidth=.055*Math.sin(z*2.2)+.09*Math.sin(z*.88+.7);
  const deepPool=stage>=3 ? Math.exp(-(((z+33.8)/2.8)**2))*.39 : 0;
  const reach=smoothstep(z,SALMON_REACH[0]-2.3,SALMON_REACH[0]+.6)*(1-smoothstep(z,SALMON_REACH[1],-20.9));
  const slope=6*u*(b[1]-a[1])/dz+(1-4*t+3*t*t)*bends[i]+(3*t*t-2*t)*bends[i+1];
  const headwater=1-smoothstep(z,-40.45,-38.8);
  const crossSection=lerp(1,Math.min(3.4,Math.hypot(1,slope)),Math.max(headwater*.95,reach*.89));
  const width=(lerp(a[3],b[3],curve)+bendWidth+deepPool*.78+.39*reach)*crossSection;
  return {x,z,y:grade,width,depth:lerp(a[4],b[4],curve)+deepPool};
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

export function watershedHeight(x,z,height,stage) {
  const reach=riverAt(clamp(z,RIVER_START,RIVER_END),stage);
  const endCap=z<RIVER_START?Math.abs(z-RIVER_START)/.91:z>RIVER_END?(z-RIVER_END)/1.72:0;
  const d=Math.hypot((x-reach.x)/reach.width,endCap);
  if(d>3.05) return height;
  const edge=1-smoothstep(d,1.09,3.05);
  const supported=lerp(-.84,reach.y+.46,edge);
  const bank=Math.max(height,supported);
  const highBank=reach.y+.21+(bank-reach.y-.21)*smoothstep(d,1.02,1.58);
  const channel=Math.min(bank,highBank);
  return lerp(riverBed(x,reach)+endCap*endCap*.46,channel,smoothstep(d,.94,1.19));
}
