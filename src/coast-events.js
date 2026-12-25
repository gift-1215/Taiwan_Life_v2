import * as THREE from 'three';
import { oval, randomFrom, twig } from './models.js';
import { HABITAT_SCALE } from './landscape.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const TAU = Math.PI * 2;

export function messageBottle() {
  const bottle = new THREE.Group();
  const glass = new THREE.MeshStandardMaterial({ color:'#a8d6c4', transparent:true, opacity:.59, roughness:.31 });
  const profile = [[0,-.34],[.14,-.32],[.16,-.27],[.16,.12],[.134,.20],[.057,.29],[.054,.35],[0,.35]];
  bottle.add(new THREE.Mesh(new THREE.LatheGeometry(profile.map(([x,y])=>new THREE.Vector2(x,y)),22),glass));
  oval(bottle,'#f4dfaa',[0,-.055,.025],[.080,.204,.066]);
  twig(bottle,'#b87d57',[0,.30,0],[0,.40,0],.067);
  oval(bottle,'#d7e5ca',[0,-.065,.119],[.143,.100,.037]);
  bottle.scale.setScalar(1.37);
  return bottle;
}

function butterflyGeometry(side) {
  const positions=[], colors=[], indices=[];
  const vertex=(x,y,z,ink)=>{
    positions.push(x*side,y,z);
    colors.push(...new THREE.Color(ink).toArray());
  };
  const lobe=(outline, center, edge, sheen)=>{
    const first=positions.length/3;
    vertex(...center,sheen);
    for(const [x,y,z] of outline) vertex(x,y,z,edge);
    for(let i=0;i<outline.length;i++) indices.push(first,first+1+i,first+1+(i+1)%outline.length);
  };
  lobe([[0,0,-.08],[.19,.012,.32],[.36,.017,.45],[.48,.010,.39],[.52,.004,.23],[.47,.001,.07],[.34,0,-.056],[.17,0,-.14]],
    [.28,.025,.158],'#30272e','#625890');
  lobe([[0,0,.0],[.29,-.009,.017],[.40,-.009,-.10],[.39,-.011,-.26],[.28,-.010,-.36],[.14,-.008,-.38],[.045,-.006,-.25]],
    [.19,.008,-.172],'#36292c','#494052');
  for(const [x,z,rx,rz,white] of [[.304,.14,.039,.020,true],[.427,.28,.016,.020,false],[.444,.198,.015,.021,false],
    [.423,.095,.015,.016,false],[.319,-.146,.015,.012,false],[.282,-.238,.014,.013,false],[.21,-.284,.013,.011,false]]){
    const first=positions.length/3, tone=white?'#e9e7d7':'#c0b9ce', y=z>0?.029:.012;
    vertex(x,y,z,tone);
    for(let i=0;i<7;i++){
      const theta=i*TAU/7;
      vertex(x+Math.cos(theta)*rx,y,z+Math.sin(theta)*rz,tone);
      indices.push(first,first+1+i,first+1+(i+1)%7);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const at = (point,x,y,z) => new THREE.Vector3(point.x+x,point.y+y,point.z+z);
function behindCrest(peak, terrain, facing, tilt) {
  for(let d=8;d>=2;d-=.35){
    const x=peak.x-facing.x*d,z=peak.z-facing.z*d;
    const y=terrain(x,z)+.46;
    if(y+d*Math.tan(tilt)<peak.y-.70) return new THREE.Vector3(x,y,z);
  }
  return at(peak,-facing.x*4,-4.4,-facing.z*4);
}

function mountainFlight(extent, mountain, terrain, yaw, tilt) {
  const ridge = (x,z) => {
    const wx=mountain.x+x*HABITAT_SCALE,wz=mountain.z+z*HABITAT_SCALE;
    return new THREE.Vector3(wx,terrain(wx,wz),wz);
  };
  const first=ridge(-4.6,-9.2), last=ridge(-.8,-9.3);
  // Stay near the mountain, however large the island around it is.
  extent={ minX:Math.max(extent.minX,mountain.x-40),maxX:Math.min(extent.maxX,mountain.x+34),maxZ:Math.min(extent.maxZ,mountain.z+34) };
  const facing=new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw));
  const start=behindCrest(first,terrain,facing,tilt), end=behindCrest(last,terrain,facing,tilt);
  const landscape=(x,z,lift)=>new THREE.Vector3(x,Math.max(.55,terrain(x,z))+lift,z);
  return new THREE.CatmullRomCurve3([start,at(first,-.4,2.1,-.25),
    landscape(lerp(first.x,extent.minX,.42),lerp(mountain.z,extent.maxZ,.40),4.3),
    landscape(lerp(first.x,last.x,.55),lerp(mountain.z,extent.maxZ,.74),4.3),
    landscape(lerp(last.x,extent.maxX,.53),lerp(mountain.z,extent.maxZ,.60),4.7),
    at(last,.5,2.15,.15),end]);
}

export function purplePassage() {
  const count=174, flock=new THREE.Group();
  const material = new THREE.MeshPhysicalMaterial({
    vertexColors:true,side:THREE.DoubleSide,roughness:.65,iridescence:.40,iridescenceIOR:1.26,
    iridescenceThicknessMinimum:115,iridescenceThicknessMaximum:310,
  });
  const wings=[-1,1].map(side=>new THREE.InstancedMesh(butterflyGeometry(side),material,count));
  const bodyGeometry=new THREE.SphereGeometry(1,7,5);
  bodyGeometry.scale(.044,.038,.254);
  const bodies = new THREE.InstancedMesh(bodyGeometry,new THREE.MeshStandardMaterial({color:'#31262a'}),count);
  for(const mesh of [...wings,bodies]) { mesh.frustumCulled=false; flock.add(mesh); }
  const random=randomFrom(88_037);
  const seeds=Array.from({length:count},()=>({
    offset:random()*TAU, delay:random()*.25, scale:.188+random()*.081,
    side:(random()-.5)*5.2, depth:(random()-.5)*4.1, rise:(random()-.32)*1.70,
  }));
  const insect=new THREE.Object3D(), hinge=new THREE.Object3D(), matrix=new THREE.Matrix4();
  let route, previous=1;
  return {
    flock,
    update(fraction, extent, mountain, terrain, yaw, tilt, calm) {
      if(!route || fraction<previous) route=mountainFlight(extent,mountain,terrain,yaw,tilt);
      previous=fraction;
      for (const [i,life] of seeds.entries()) {
        const u=clamp((fraction-life.delay)/(.73+life.delay*.05),0,1);
        const spread=smoothstep(u,.08,.24)*(1-smoothstep(u,.76,.91));
        const drift=Math.sin(fraction*23+life.offset);
        insect.position.copy(route.getPointAt(u));
        insect.position.x+=(life.side+drift*.70)*spread;
        insect.position.z+=(life.depth+Math.sin(fraction*17+life.offset)*.72)*spread;
        insect.position.y+=(life.rise+drift*.47)*spread;
        const floor=terrain(insect.position.x,insect.position.z)+.36;
        const soften=Math.max(0,.48-Math.abs(insect.position.y-floor));
        insect.position.y=Math.max(insect.position.y,floor)+soften**2/1.92;
        const direction=route.getTangentAt(u);
        insect.rotation.set(-.26*direction.y,Math.atan2(direction.x,direction.z),drift*.17*spread);
        insect.scale.setScalar(life.scale);
        insect.updateMatrix();
        bodies.setMatrixAt(i,insect.matrix);
        for (const [side,mesh] of wings.entries()) {
          const flap=.13+Math.sin((calm?115:580)*fraction+life.offset)*1.04;
          hinge.rotation.z=(side?1:-1)*flap;
          hinge.updateMatrix();
          mesh.setMatrixAt(i,matrix.multiplyMatrices(insect.matrix,hinge.matrix));
        }
      }
      for(const mesh of [...wings,bodies]) mesh.instanceMatrix.needsUpdate=true;
    },
  };
}
