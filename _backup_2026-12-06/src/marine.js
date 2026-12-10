import * as THREE from 'three';
import { SEA_LEVEL } from './landscape.js';
import { randomFrom } from './models.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const v = (x,z) => new THREE.Vector3(x,0,z);

export function whaleCurrent(level = 1) {
  const lengthScale = typeof level === 'bigint' && level > 100_000_000n ? 100_000_000 : Number(level);
  const growth=lengthScale/(lengthScale+39);
  return { length:29 + 64 * growth, width:14.8 + 4.8 * growth, strength:.40 + .53 * growth };
}

export const currentBend = z => 3.8 * Math.sin(z * .074) + 1.9 * Math.sin(z * .122 + .45);
export const insideWhaleCurrent = (x,z,{length,width}) => Math.hypot((x-currentBend(z))/width,z/length) <= .76;

export function waterCourse(ocean, destinations, safe, hasRoom) {
  const start = ocean.point.clone(), heading = ocean.heading.clone();
  for(let attempt=0;attempt<16;attempt++){
    const target=destinations();
    const distance=start.distanceTo(target);
    if(distance<4 || distance>39 || !safe(target)) continue;
    const toward=target.clone().sub(start).normalize();
    const lead=heading.clone().lerp(toward,attempt<9 ? .19:.82).normalize();
    const end=toward.clone().applyAxisAngle(new THREE.Vector3(0,1,0),(ocean.random()-.5)*1.55);
    const curve=new THREE.CubicBezierCurve3(start,start.clone().addScaledVector(lead,Math.min(8.5,distance*.40)),
      target.clone().addScaledVector(end,-Math.min(6.7,distance*.31)),target);
    const samples=Math.ceil(distance/.8);
    if(Array.from({length:samples+1},(_,i)=>curve.getPoint(i/samples)).every(safe) &&
      [.10,.24,.52,1].every(at=>hasRoom(curve.getPoint(at)))){
      ocean.course={ curve, length:curve.getLength(), distance:0 };
      return;
    }
  }
  ocean.course=null;
}

export function swimStep(ocean, delta, speed, destinations, safe, hasRoom) {
  if(!ocean.course) waterCourse(ocean,destinations,safe,hasRoom);
  const course=ocean.course;
  if(!course || !delta) return;
  const next=Math.min(course.length,course.distance+delta*speed);
  const u=next/course.length, point=course.curve.getPointAt(u);
  if(!hasRoom(point)){
    ocean.blocked=(ocean.blocked??0)+delta;
    if(ocean.blocked>.46){ ocean.course=null; ocean.blocked=0; }
    return;
  }
  ocean.blocked=0;
  ocean.point.copy(point);
  ocean.heading.copy(course.curve.getTangentAt(u)).normalize();
  ocean.distance+=next-course.distance;
  course.distance=next;
  if(next===course.length) ocean.course=null;
}

// Aim ahead of the body so a new waypoint never replaces the current heading.
export function cruiseWhale(ocean, delta, speed, destinations, safe, hasRoom) {
  if(!delta) return;
  const {point,heading}=ocean;
  const angle=Math.atan2(heading.x,heading.z);
  const limit=.265;
  const swimSpeed=ocean.swimSpeed??speed;
  const turnRate=ocean.turnRate??0;
  ocean.planTime=(ocean.planTime??0)-delta;
  if(ocean.planTime<=0){
    if(!ocean.destination || point.distanceToSquared(ocean.destination)<19){
      for(let attempt=0;attempt<10;attempt++){
        const target=destinations(), toward=target.clone().sub(point);
        if(toward.lengthSq()<49 || (attempt<7&&toward.normalize().dot(heading)<-.16) || !safe(target)) continue;
        ocean.destination=target;
        break;
      }
    }
    const target=ocean.destination;
    const bearing=target?Math.atan2(target.x-point.x,target.z-point.z):angle;
    const error=Math.atan2(Math.sin(bearing-angle),Math.cos(bearing-angle));
    const aim=clamp(error*.42,-limit,limit);
    // Check the arc itself and keep enough margin to finish steering away from the shore.
    const arcClear=(rate,velocity)=>{
      const sample=point.clone();
      for(let t=.55;t<=5.5;t+=.55){
        const turn=lerp(turnRate,rate,Math.min(1,t/.9));
        const next=angle+turn*(t-.275);
        sample.x+=Math.sin(next)*velocity*.55;
        sample.z+=Math.cos(next)*velocity*.55;
        if(!safe(sample) || (t<1.7&&!hasRoom(sample))) return false;
      }
      return true;
    };
    ocean.cruiseSpeed=speed*(1-Math.abs(aim)/limit*.29);
    const choices=[aim,turnRate,limit,-limit,limit*.57,-limit*.57,0];
    const route=choices.find(rate=>arcClear(rate,ocean.cruiseSpeed));
    if(route!==undefined) ocean.steering=route;
    else{
      ocean.cruiseSpeed=speed*.36;
      ocean.steering=choices.find(rate=>arcClear(rate,ocean.cruiseSpeed))??(turnRate<0?-limit:limit);
      ocean.destination=null;
    }
    ocean.planTime=route===undefined?.28:.68;
  }
  ocean.turnRate=turnRate+clamp(ocean.steering-turnRate,-.29*delta,.29*delta);
  ocean.swimSpeed=swimSpeed+clamp(ocean.cruiseSpeed-swimSpeed,-.92*delta,.49*delta);
  const turn=(turnRate+ocean.turnRate)*.5*delta;
  const step=ocean.swimSpeed*delta, halfway=angle+turn*.5;
  const next=v(point.x+Math.sin(halfway)*step,point.z+Math.cos(halfway)*step);
  if(safe(next)&&hasRoom(next)){
    point.copy(next);
    ocean.distance+=step;
  }else{
    ocean.swimSpeed*=Math.exp(-delta*3.8);
    ocean.destination=null;
    ocean.planTime=0;
  }
  heading.set(Math.sin(angle+turn),0,Math.cos(angle+turn));
}

export function whaleBreath(seed) {
  const random=randomFrom(seed), count=86, geometry=new THREE.BufferGeometry();
  const points=new Float32Array(count*3), alpha=new Float32Array(count), sizes=new Float32Array(count);
  const values=Array.from({length:count},()=>({
    x:(random()-.50)*2, y:random(), z:(random()-.50)*2,
    delay:random()*.34, size:.038+random()*.080,
  }));
  geometry.setAttribute('position',new THREE.BufferAttribute(points,3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('density',new THREE.BufferAttribute(alpha,1).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('droplet',new THREE.BufferAttribute(sizes,1).setUsage(THREE.DynamicDrawUsage));
  const scale={value:40};
  const material=new THREE.ShaderMaterial({
    transparent:true, depthWrite:false,
    uniforms:{pixelsPerUnit:scale},
    vertexShader:`
      attribute float density, droplet;
      uniform float pixelsPerUnit;
      varying float mist;
      void main() {
        mist = density;
        gl_PointSize = clamp(droplet * pixelsPerUnit, 1.0, 46.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader:`
      varying float mist;
      void main() {
        float d = dot(gl_PointCoord - .5, gl_PointCoord - .5);
        gl_FragColor = vec4(.89, .95, .96, mist * exp(-13.0*d) * (1.0 - smoothstep(.13, .25, d)));
        #include <colorspace_fragment>
      }`,
  });
  const plume=new THREE.Points(geometry,material);
  plume.frustumCulled=false; plume.visible=false;
  return {
    plume,
    update(elapsed, pixelScale, calm) {
      plume.visible=elapsed>=0&&elapsed<1.34;
      if(!plume.visible) return;
      scale.value=pixelScale;
      for(const [i,item] of values.entries()){
        const t=clamp((elapsed-item.delay)/1.0,0,1), rise=1-(1-t)**2.1;
        const bloom=.014+rise*.17;
        points[i*3]=-.061-.24*rise+item.x*bloom-.14*t*t;
        points[i*3+1]=.443+rise*(.32+.22*item.y)-.13*t*t*(calm?.3:1);
        points[i*3+2]=.767+.34*rise+item.z*bloom+.11*t*t;
        alpha[i]=smoothstep(t,0,.10)*(1-smoothstep(t,.20,1))*.29;
        sizes[i]=item.size*(.29+1.50*t);
      }
      for(const attribute of Object.values(geometry.attributes)) attribute.needsUpdate=true;
    },
  };
}

export function whaleSurfacePose(time, age) {
  const pitching=smoothstep(time,5.7,10.0)*(1-smoothstep(time,12.2,16));
  const down=smoothstep(time,7.6,14.1)*(1-smoothstep(time,21.5,29.6));
  const breach=smoothstep(time,23,26.9)*(1-smoothstep(time,29,31));
  const y=SEA_LEVEL-1.18+.071*Math.sin(age*1.3)-down*6.20;
  const pitch=pitching*1.19-.135*breach;
  const showFlukes=pitch>.53 && y+.43*Math.cos(pitch)+4.68*Math.sin(pitch)>SEA_LEVEL+.35;
  const hidden=y+Math.max(2.24*Math.cos(pitch),4.68*Math.sin(pitch)+.43)<SEA_LEVEL+.04;
  return {y,pitch,showFlukes,hidden};
}

export function whaleWake() {
  const group=new THREE.Group();
  const streaks=Array.from({length:4},(_,index)=>{
    const length=index%2===0?.68:.48;
    const arc=index<2?Math.PI*1.34:Math.PI*.31;
    const material=new THREE.MeshBasicMaterial({color:'#cfe9e4',transparent:true,opacity:.20,depthWrite:false});
    const mesh=new THREE.Mesh(new THREE.RingGeometry(.956,1,26,1,arc,length),material);
    mesh.rotation.x=-Math.PI/2;
    mesh.position.y=.007+index*.001;
    mesh.scale.set(1.65,3.1,1);
    group.add(mesh);
    return mesh;
  });
  return {
    group,
    update(x,z,heading,time,surface) {
      group.visible=surface>.02;
      if(!group.visible) return;
      group.position.set(x,SEA_LEVEL+.012,z);
      group.rotation.y=Math.atan2(heading.x,heading.z);
      for(const [index,mesh] of streaks.entries()){
        const age=(time*.48+(index%2)*.47)%1;
        mesh.position.z=-age*2.76-1.25;
        mesh.scale.set(1.11+age*1.61,2.28+age*2.10,1);
        mesh.material.opacity=Math.sin(age*Math.PI)**.8*surface*.24;
      }
    },
  };
}
