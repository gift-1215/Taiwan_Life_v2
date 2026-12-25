import * as THREE from 'three';
import { primaryPool } from './landscape.js';
import { randomFrom } from './models.js';
import { RIVER_END, RIVER_START, SALMON_REACH, WATERFALL, riverAt, riverStation, waterfallAt } from './river-course.js';

const { lerp, smoothstep } = THREE.MathUtils;
const TAU = Math.PI*2;

const waterUniforms=()=>({elapsed:{value:0},emergence:{value:1},light:{value:new THREE.Color('#d8ebd9')}});
const flowNoise=`
  float flowHash(vec2 p){
    vec3 h=fract(vec3(p.xyx)*.1031);
    h+=dot(h,h.yzx+33.33);
    return fract((h.x+h.y)*h.z);
  }
  float flowNoise(vec2 p){
    vec2 cell=floor(p), w=fract(p);
    w=w*w*(3.-2.*w);
    return mix(mix(flowHash(cell),flowHash(cell+vec2(1.,0.)),w.x),
               mix(flowHash(cell+vec2(0.,1.)),flowHash(cell+1.),w.x),w.y);
  }`;

function waterMaterial(pond,plunge) {
  const uniforms={...waterUniforms(),
    clearWater:{value:new THREE.Color('#65d3dc')}, deepWater:{value:new THREE.Color('#1f8ca5')},
    basin:{value:pond?1:0}, impact:{value:new THREE.Vector3(plunge.x,plunge.z+.82,plunge.width)},
  };
  const material=new THREE.ShaderMaterial({
    uniforms, side:THREE.DoubleSide, transparent:true, depthWrite:false, forceSinglePass:true,
    vertexShader:`
      attribute vec3 channel;
      varying vec3 flow;
      varying vec3 waterPosition;
      void main(){
        waterPosition=(modelMatrix*vec4(position,1.)).xyz;
        flow=channel;
        gl_Position=projectionMatrix*viewMatrix*vec4(waterPosition,1.);
      }`,
    fragmentShader:`
      uniform float elapsed,emergence,basin;
      uniform vec3 light,clearWater,deepWater,impact;
      varying vec3 flow;
      varying vec3 waterPosition;
      ${flowNoise}
      void main(){
        float waterDepth=max(0.,flow.z);
        float belowBank=smoothstep(-.018,.072,flow.z);
        float poolEdge=mix(1.-smoothstep(1.02,1.22,abs(flow.y)),1.-smoothstep(1.02,1.27,flow.y),basin);
        vec3 view=normalize(cameraPosition-waterPosition);
        vec3 normal=normalize(cross(dFdx(waterPosition),dFdy(waterPosition)));
        float reflectivity=pow(1.-abs(dot(normal,view)),2.8);
        float current=mix(1.05,.32,smoothstep(.34,1.1,abs(flow.y)));
        vec2 ripples=vec2(flow.y*4.2,flow.x*2.6-elapsed*current);
        float rippled=flowNoise(ripples+vec2(flowNoise(ripples*.57),0.));
        float ripple=smoothstep(.62,.86,rippled);
        vec2 offset=(waterPosition.xz-impact.xy)/vec2(impact.z*1.18,2.34);
        float distanceToImpact=length(offset);
        float froth=flowNoise(waterPosition.xz*3.8-vec2(.13,.70)*elapsed);
        float bubbles=1.-smoothstep(.17,.81,distanceToImpact+froth*.22);
        float surge=.5+.5*sin(14.*distanceToImpact-5.1*elapsed+froth*3.6);
        float foam=(bubbles*.38+(1.-smoothstep(.45,1.04,distanceToImpact))*surge*smoothstep(.36,.8,froth))*(1.-basin);
        float backwash=.23*(1.-smoothstep(.0,.19,waterDepth))*ripple*(1.-basin*.8);
        float glint=ripple*(.12+.27*reflectivity)+backwash+foam*.9;
        vec3 color=mix(clearWater,deepWater,smoothstep(.12,1.22,waterDepth)*.70);
        color=mix(color,light,clamp(glint,0.,.95));
        float alpha=.22+.26*smoothstep(.06,1.04,waterDepth)+reflectivity*.17+glint*.52;
        float inlet=mix(1.0-smoothstep(${riverStation(11.1).toFixed(2)},${riverStation(13.85).toFixed(2)},waterPosition.z),1.,basin);
        gl_FragColor=vec4(color,clamp(alpha,0.,.91)*belowBank*poolEdge*inlet*emergence);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return {material,uniforms};
}

function sheet(positions,channel,indices,pond,plunge) {
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('channel',new THREE.Float32BufferAttribute(channel,3));
  geometry.setIndex(indices);
  const {material,uniforms}=waterMaterial(pond,plunge);
  const mesh=new THREE.Mesh(geometry,material);
  // Water is composited over submerged fish and gravel, then overlaid by faded tree crowns.
  mesh.renderOrder=pond?2:3;
  return {mesh,uniforms};
}

function streamSheet(start,end,stage,height,plunge) {
  const positions=[], attributes=[], indices=[];
  const rows=Math.ceil((end-start)/.15), columns=14;
  let previous, length=0;
  for(let row=0;row<=rows;row++){
    const z=lerp(start,end,row/rows);
    const reach=riverAt(z,stage);
    if(previous) length+=Math.hypot(reach.x-previous.x,reach.y-previous.y,z-previous.z);
    previous=reach;
    for(let col=0;col<=columns;col++){
      const width=(col/columns*2-1)*1.24;
      const x=reach.x+width*reach.width;
      positions.push(x,reach.y+.009,z);
      attributes.push(length,width,reach.y-height(x,z));
      if(row&&col){
        const a=row*(columns+1)+col, b=a-columns-1;
        indices.push(b-1,a,b,b-1,a-1,a);
      }
    }
  }
  return sheet(positions,attributes,indices,false,plunge);
}

function waterfall(lip,plunge,stage) {
  const geometry=new THREE.PlaneGeometry(1,1,28,52);
  const positions=geometry.attributes.position, uv=geometry.attributes.uv;
  for(let i=0;i<positions.count;i++){
    const down=1-uv.getY(i), s=uv.getX(i)*2-1;
    const t=Math.max(0,(down-.12)/.88);
    const crest=down<.12?riverAt(lip.z-.68*(1-down/.12),stage):waterfallAt(lip,plunge,t);
    const {x,y,z,width}=crest;
    const volume=Math.sin(Math.PI*t)*(.19*Math.cos(s*4.5)+.11*Math.cos(s*9.2));
    positions.setXYZ(i,x+s*width*1.12,y+.014,z+volume);
  }
  const uniforms=waterUniforms();
  const material=new THREE.ShaderMaterial({
    uniforms, side:THREE.DoubleSide, transparent:true, depthWrite:false, forceSinglePass:true,
    vertexShader:`
      varying vec2 sheetUV;
      void main(){
        sheetUV=vec2(uv.x,1.-uv.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float elapsed,emergence;
      uniform vec3 light;
      varying vec2 sheetUV;
      ${flowNoise}
      void main(){
        float across=sheetUV.x, down=sheetUV.y;
        float body=flowNoise(vec2(across*7.3,down*1.7+5.));
        float filaments=flowNoise(vec2(across*27.+1.4*body,down*7.4-elapsed*6.2));
        float aerated=flowNoise(vec2(across*15.,down*9.8-elapsed*5.1));
        float edge=abs(across*2.-1.);
        float sprayEdge=smoothstep(.72,1.,edge)*(.11+.07*aerated);
        float sheet=1.-smoothstep(.81,1.,edge+sprayEdge);
        float turnover=smoothstep(.08,.47,down);
        vec3 jade=vec3(.086,.40,.44), whitewater=light*1.12;
        float crest=smoothstep(.23,.86,.39*body+.43*filaments+.28*aerated);
        vec3 color=mix(jade,whitewater,.08+crest*.72+turnover*.16+smoothstep(.76,1.,down)*.17);
        float opacity=mix(.58,.94,turnover)*(.76+.24*crest)*sheet;
        opacity*=smoothstep(.014,.16,down)*(1.-smoothstep(.89,1.,down)*.59);
        gl_FragColor=vec4(color,opacity*emergence);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.renderOrder=4;
  return {mesh,uniforms};
}

function waterfallSpray(plunge) {
  const geometry=new THREE.BufferGeometry(), positions=[], drift=[];
  const random=randomFrom(31496);
  for(let i=0;i<74;i++){
    const mist=i<24;
    const x=(random()-.5)*plunge.width*1.35;
    positions.push(plunge.x+x,plunge.y+.075,plunge.z+.14+random()*.6);
    drift.push(random(),(random()-.5)*1.75,(mist?.84:.65)+random()*.79,mist?1:0);
  }
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('drift',new THREE.Float32BufferAttribute(drift,4));
  const uniforms={...waterUniforms(),pixelScale:{value:1}};
  const material=new THREE.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false,
    vertexShader:`
      uniform float elapsed,pixelScale;
      attribute vec4 drift;
      varying float alpha,mist;
      void main(){
        mist=drift.w;
        float age=fract(elapsed/mix(.94,2.8,mist)/drift.z+drift.x);
        float lift=mix(4.*age*(1.-age),sqrt(age),mist)*drift.z;
        vec3 point=position+vec3(drift.y*age+.28*age*mist,lift*.82,age*drift.z*1.12);
        float size=mix((.077+drift.x*.098)*(.6+.4*sin(age*3.14)),.66+age*.97,mist);
        alpha=sin(age*3.14159)*mix(.60,.21,mist);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
        gl_PointSize=clamp(pixelScale*size/gl_Position.w,1.,95.);
      }`,
    fragmentShader:`
      uniform float emergence;
      uniform vec3 light;
      varying float alpha,mist;
      void main(){
        float d=length(gl_PointCoord*2.-1.);
        float shape=mix(1.-smoothstep(.28,1.,d),pow(max(0.,1.-d),1.65),mist);
        gl_FragColor=vec4(light,alpha*shape*emergence);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new THREE.Points(geometry,material);
  mesh.frustumCulled=false;
  mesh.renderOrder=5;
  mesh.onBeforeRender=(renderer,scene,camera)=>{
    uniforms.pixelScale.value=renderer.domElement.height*camera.projectionMatrix.elements[5]*.5;
  };
  return {mesh,uniforms};
}

export function makeRiver(stage, height, futurePond) {
  const group=new THREE.Group();
  const [lip,plunge]=WATERFALL.map(z=>riverAt(z,stage));
  const surfaces=[streamSheet(RIVER_START,lip.z,stage,height,plunge),
    streamSheet(plunge.z,RIVER_END,stage,height,plunge),waterfall(lip,plunge,stage),waterfallSpray(plunge)];
  if(futurePond){
    const [lx,lz,rx,rz,y]=primaryPool(futurePond);
    const x=futurePond.x+lx,z=futurePond.z+lz;
    const points=[x,y,z],data=[0,0,y-height(x,z)],faces=[];
    const angles=52;
    for(let ring=0;ring<8;ring++){
      const r=(ring+1)*.164;
      for(let i=0;i<angles;i++){
        const angle=i/angles*TAU, px=x+rx*Math.cos(angle)*r,pz=z+rz*Math.sin(angle)*r;
        points.push(px,y,pz);
        data.push(pz+px*.38,r,y-height(px,pz));
        const first=ring*angles+1, a=first+i,b=first+(i+1)%angles;
        if(!ring) faces.push(0,b,a);
        else faces.push(a-angles,b,a,b-angles,b,a-angles);
      }
    }
    surfaces.push(sheet(points,data,faces,true,plunge));
  }
  group.add(...surfaces.map(({mesh})=>mesh));
  return {
    group, stage,
    update(time, emergence, light) {
      for(const {uniforms} of surfaces){
        uniforms.elapsed.value=time;
        uniforms.emergence.value=emergence;
        uniforms.light.value.copy(light);
      }
    },
    dispose(){
      for(const {mesh} of surfaces){ mesh.geometry.dispose();mesh.material.dispose(); }
    },
  };
}

// Use distance along the curved channel so the fish cover a reach at a consistent speed.
const swimCourse=[];
let swimLength=0;
for(let i=0;i<=160;i++){
  const z=lerp(SALMON_REACH[0]+.35,SALMON_REACH[1]-.24,i/160), reach=riverAt(z);
  const prior=swimCourse.at(-1);
  if(prior) swimLength+=Math.hypot(reach.x-prior.x,z-prior.z);
  swimCourse.push({x:reach.x,z,distance:swimLength});
}

function swimZ(fraction) {
  const target=fraction*swimLength;
  let low=0,high=swimCourse.length-1;
  while(high-low>1){
    const middle=(low+high)>>1;
    if(swimCourse[middle].distance<target) low=middle;
    else high=middle;
  }
  const a=swimCourse[low],b=swimCourse[high];
  return lerp(a.z,b.z,(target-a.distance)/(b.distance-a.distance));
}

const patrolReaches=[[.435,.620],[.029,.202],[.225,.410],[.647,.802],[.827,.977]];

export function prepareSalmon(resident) {
  const {index,track}=resident;
  resident.river={patrol:patrolReaches[index],
    phase:track.random()*TAU, clock:0, beat:track.random()*5.1, dartAt:-20, duration:11.5+track.random()*5};
  track.needsPlacement=false;
  salmonMotion(resident,0,()=>true);
}

// Something stands in the way, a boulder or another fish: draw in toward the far bank and try again.
export function goAround(river) {
  if(!river.detour) river.away=-Math.sign(Math.sin(river.phase))||1;
  river.detour=Math.min(1,(river.detour??0)+.07);
  // No way through even along the far bank: draw this end of the patrol in, little by little.
  const [from,to]=river.patrol;
  if(river.detour===1 && to-from>.06) river.patrol=Math.cos(river.phase)<0?[from+.0016,to]:[from,to-.0016];
}

export function salmonMotion(resident,delta,room) {
  const {river,track,area,index}=resident, {terrain}=area;
  const stage=terrain.stage??0;
  const motionAt=(phase,growth)=>{
    const z=swimZ(lerp(...river.patrol,.5+.5*Math.cos(phase)));
    const reach=riverAt(z,stage);
    const lane=index%2===0?-.068:.068;
    // A wider lateral swing gives the fish room to turn around at each end of its reach.
    const detour=river.detour??0;
    const x=reach.x+reach.width*(lerp(lane,(river.away??0)*.24,detour)+Math.sin(phase)*(.29+.025*growth)*(1-detour*.86));
    const depth=.49+.062*Math.sin(phase*2+index)-growth*.067;
    return new THREE.Vector3(x-terrain.x,reach.y-depth,z-terrain.z);
  };
  const time=river.clock+delta;
  const cycle=(time+river.beat)%river.duration;
  const upstream=Math.sin(river.phase);
  const station=smoothstep(upstream,.38,.78)*(1-smoothstep(cycle,3.3,5.8));
  const feeding=smoothstep(cycle,6.80,7.06)*(1-smoothstep(cycle,7.23,7.79))*smoothstep(upstream,-.22,.31);
  const startled=1-smoothstep(time-river.dartAt,0,1.28);
  const thrust=Math.max(feeding,startled);
  const phase=river.phase+delta*(.237-.178*station+thrust*.47);
  const point=motionAt(phase,thrust);
  if(room(point)){
    river.phase=phase;
    track.point.copy(point);
    track.heading.copy(motionAt(phase+.034,thrust)).sub(point).setY(0).normalize();
  }else if(delta>0) goAround(river);
  river.clock=time;
  river.detour=(river.detour??0)*Math.exp(-delta*.16);
  if(river.detour<.004) river.detour=0;
  return {point:track.point,heading:track.heading,behavior:feeding>.35?'feed':station>.52?'station':'swim',
    absolute:true,sea:true,pitch:-feeding*.13,roll:.11*Math.cos(river.phase),actionTime:time};
}
