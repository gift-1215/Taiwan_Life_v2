import * as THREE from 'three';
import { attachBodyColliders } from './collision.js';
import { createGlbAnimal } from './glb-animals.js';
import { batchSculpture, oval, randomFrom, twig } from './models.js';

const { lerp } = THREE.MathUtils;
const ivory='#fff7e5', shade='#e8e7d8', dark='#282d35';
const sides=[-1,1];

function joint(parent,x,y,z) {
  const group=new THREE.Group();
  group.position.set(x,y,z);
  parent.add(group);
  return group;
}

// The same flat facets as the other animals; eyes stay round.
function facet(model) {
  model.traverse(mesh=>{
    if(!mesh.isMesh || mesh.userData.round) return;
    mesh.geometry=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();
    mesh.geometry.computeVertexNormals();
  });
}

// Cross sections run from the rear of the body to the face.
function sculpt(parent,sections,palette,speckle=0) {
  const detail=12, positions=[], colors=[], indices=[];
  const tones=palette.map(color=>new THREE.Color(color)), random=randomFrom(171);
  for(const [index,[z,y,width,height]] of sections.entries()){
    for(let i=0;i<detail;i++){
      const angle=i/detail*Math.PI*2, h=Math.sin(angle);
      positions.push(width*Math.cos(angle),y+height*h,z);
      const tint=tones[0].clone().lerp(tones[1],(h+1)*.5).lerp(tones.at(-1),random()*speckle);
      colors.push(tint.r,tint.g,tint.b);
      if(index===0) continue;
      const a=(index-1)*detail+i,b=(index-1)*detail+(i+1)%detail;
      indices.push(a,b,a+detail,b,b+detail,a+detail);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.72}));
  parent.add(mesh);
  return mesh;
}

export function mudskipper() {
  const model=new THREE.Group(), body=joint(model,0,.072,0), tail=joint(body,0,-.012,-.255), fins=[];
  const dorsal=joint(body,0,.068,.025);
  sculpt(body,[[-.28,-.010,.024,.028],[-.21,-.004,.052,.048],[-.065,.002,.082,.066],
    [.095,.016,.098,.072],[.205,.024,.090,.065],[.265,.008,.070,.038],[.285,.010,.020,.013]],
    ['#cbb692','#7b6d58','#4d4741'],.36);
  sculpt(tail,[[-.225,-.004,.009,.042],[-.178,0,.019,.068],[-.123,.002,.024,.048],
    [-.062,.006,.040,.034],[.032,.009,.040,.038]],['#b79f7f','#69685d','#85644a'],.30);
  const frontDorsal=oval(dorsal,'#70624e',[0,.055,.018],[.015,.068,.082]);
  frontDorsal.rotation.x=-.26;
  for(let i=0;i<4;i++) twig(dorsal,'#b8a07e',[0,.012,-.030+i*.022],[0,.095,-.052+i*.028],.005,true);
  const backDorsal=oval(body,'#756752',[0,.092,-.105],[.015,.052,.118]);
  backDorsal.rotation.x=-.24;
  for(const side of sides){
    const fin=joint(body,side*.066,-.026,.068);
    oval(fin,'#9d8b6b',[side*.044,-.014,-.026],[.076,.024,.078]).rotation.y=side*-.36;
    oval(fin,'#b59870',[side*.084,-.028,-.060],[.076,.015,.064]).rotation.y=side*-.48;
    fins.push({fin,side});
    oval(body,'#88745b',[side*.052,.088,.172],[.040,.044,.038]);
    oval(body,'#c8b087',[side*.057,.110,.180],[.033,.032,.030]);
    oval(body,'#272523',[side*.064,.114,.202],[.022,.022,.015]).userData.round=true;
    oval(body,'#fff5cf',[side*.060,.124,.211],[.007,.007,.005]).userData.round=true;
    twig(body,'#524333',[side*.064,.008,.260],[side*.038,-.002,.272],.007,true);
    // Periophthalmus modestus is told by the dusky bars leaning across its plain brown side.
    for(const [i,z] of [-.200,-.140,-.080,-.018,.046,.108].entries()){
      const width=[.054,.066,.076,.084,.090,.092][i];
      const bar=oval(body,i%2?'#5e4e3b':'#54452f',[side*width*.80,.020-.006*(i%2),z],[.026,.046-.009*(i%2),.0115]);
      bar.rotation.set(side*.02,side*-.12,side*-.42); bar.rotation.x=.42;
    }
  }
  facet(model);
  model.scale.setScalar(.92);
  batchSculpture(model,false);
  attachBodyColliders(model);
  return {model,body,tail,fins,dorsal};
}

export function fiddlerCrab(major) {
  const model=new THREE.Group(), body=joint(model,0,.085,0), legs=[], arms=[];
  sculpt(body,[[-.110,0,.048,.016],[-.088,.009,.155,.046],[-.025,.015,.186,.058],
    [.062,.012,.174,.052],[.102,.007,.138,.028],[.114,.005,.066,.014]],
    ['#d5a170','#8e513e','#694b41'],.40);
  for (const side of sides){
    const stem=[side*.052,.038,.094], end=[side*.072,.132,.118];
    twig(body,'#8b644d',stem,end,.013);
    oval(body,'#2d2421',end,[.024,.022,.022]).userData.round=true;
    oval(body,'#fff3df',[side*.076,.140,.137],[.007,.007,.005]).userData.round=true;
    for (let i=0;i<4;i++){
      const z=.068-i*.046, leg=joint(body,side*.132,-.008,z);
      const reach=.128-.010*Math.abs(i-1), toe=joint(leg,side*reach,-.010,.048-i*.042);
      twig(leg,'#9e704d',[0,0,0],toe.position.toArray(),.021);
      oval(leg,'#aa7c59',toe.position.toArray(),[.027,.022,.024]);
      twig(toe,'#ba8f64',[0,0,0],[side*.058,-.068,.022-i*.012],.015,true);
      twig(toe,'#846045',[side*.058,-.068,.022-i*.012],[side*.084,-.082,.020-i*.012],.008,true);
      legs.push({leg,toe,side,i});
    }
    const g=side===major?1.14:.36;
    const arm=joint(body,side*.135,.006,.078), claw=joint(arm,side*.082*g,.014,.068*g);
    twig(arm,'#b17b54',[0,0,0],claw.position.toArray(),.032*g);
    claw.scale.setScalar(g);
    const palmColor=side===major?'#e8793f':'#c9764a';
    const fingerColor=side===major?'#fff1dc':'#e6c39c';
    oval(claw,palmColor,[side*.056,.024,.078],[.086,.056,.106]).rotation.y=side*.24;
    const jaw=joint(claw,side*.028,.004,.114);
    twig(jaw,fingerColor,[0,0,0],[side*.016,-.014,.095],.020);
    twig(jaw,fingerColor,[side*.016,-.014,.095],[side*.022,.026,.138],.012,true);
    twig(claw,fingerColor,[side*.078,.050,.090],[side*.106,.032,.184],.025);
    twig(claw,fingerColor,[side*.106,.032,.184],[side*.058,.022,.264],.014,true);
    arms.push({arm,jaw,side,big:side===major});
  }
  facet(model);
  model.scale.setScalar(.90);
  batchSculpture(model,false);
  attachBodyColliders(model);
  return {model,body,arms,legs};
}

export function spoonbillModel(index = 0) {
  const glb = createGlbAnimal('spoonbill', index);
  if (glb) return { model: glb, isGlb: true, neckSurface: () => {} };
  const model=new THREE.Group(), body=joint(model,0,.71,0), head=joint(body,0,.44,.42);
  oval(body,ivory,[0,.031,-.095],[.237,.223,.415]);
  oval(body,shade,[0,-.095,-.176],[.198,.127,.331]);
  for(let i=-2;i<=2;i++) oval(body,ivory,[i*.048,.047,-.508],[.060,.038,.196]).rotation.y=-i*.08;
  oval(head,ivory,[0,.013,-.031],[.12,.106,.158]);
  oval(head,dark,[0,.006,.039],[.113,.076,.107]);
  sculpt(head,[[.075,.001,.088,.036],[.155,-.013,.052,.024],[.332,-.034,.043,.016],
    [.440,-.041,.067,.018],[.508,-.043,.091,.019],[.555,-.042,.072,.017],[.580,-.041,.031,.011],[.589,-.041,.003,.003]],
    ['#575457','#292e38','#666364'],.11);
  const jaw=joint(head,0,-.021,.094);
  sculpt(jaw,[[0,-.009,.066,.015],[.12,-.018,.046,.013],[.31,-.029,.055,.012],
    [.417,-.032,.087,.012],[.470,-.032,.063,.010],[.491,-.030,.004,.004]],['#656063','#383940','#74685e'],.10);
  for(const side of sides){
    oval(head,'#2c2326',[side*.095,.025,.060],[.022,.024,.019]);
    oval(head,'#a86c4f',[side*.113,.027,.064],[.006,.011,.010]);
    oval(head,'#1e2328',[side*.118,.028,.067],[.003,.007,.006]);
  }
  const wings=[], legs=[];
  for(const side of sides){
    const wing=joint(body,side*.155,.103,.064), wrist=joint(wing,side*.399,.011,-.066);
    wing.rotation.order='YXZ';
    oval(wing,ivory,[side*.204,.008,-.055],[.290,.093,.235]).rotation.y=side*.12;
    for(let i=0;i<7;i++){
      const f=i/6;
      oval(wing,i%2?ivory:shade,[side*(.051+.289*f),-.016,-.150-.038*f],[.062,.045,.192-f*.06]).rotation.y=side*(.36+f*.21);
      oval(wrist,i%2?'#f4efdf':ivory,[side*(.074+.325*f),.003,-.133+.123*f],
        [.074,.032,.228-.038*f]).rotation.y=side*(.52+f*.70);
    }
    wings.push({wing,wrist,side});
    const leg=joint(body,side*.083,-.115,-.13), shin=joint(leg,0,-.251,-.087);
    const foot=joint(shin,0,-.329,.087);
    oval(leg,shade,[0,-.046,-.019],[.073,.091,.086]);
    twig(leg,'#51515b',[0,-.094,-.028],shin.position.toArray(),.026);
    oval(shin,'#55515a',[0,0,0],[.030,.037,.030]);
    twig(shin,'#4a4b54',[0,0,0],foot.position.toArray(),.019);
    for(const toe of [-1,0,1]){
      twig(foot,'#524e55',[0,0,0],[toe*.045,-.003,.123-Math.abs(toe)*.029],.011,true);
    }
    twig(foot,'#524e55',[0,0,.008],[side*.021,.006,-.041],.009,true);
    legs.push({leg,shin,foot,side});
  }
  const controls=[joint(body,0,.134,.159),joint(body,0,.29,.27),joint(body,0,.44,.28),head];
  for(const {wing,wrist,side} of wings){
    wing.rotation.set(.71,side*1.38,-side*.04);
    wrist.rotation.set(0,side*.92,-side*.03);
  }
  batchSculpture(model,false);
  attachBodyColliders(model,controls.slice(0,-1).map(node=>({joint:node,center:[0,0,0],radii:[.108,.12,.11],tilt:0,blend:0})));

  // Keep the neck continuous across standing, feeding, and flight poses.
  const segments=16, ring=12, indices=[];
  const curve=new THREE.CatmullRomCurve3(controls.map(control=>control.position));
  const geometry=new THREE.BufferGeometry();
  const position=new THREE.BufferAttribute(new Float32Array((segments+1)*ring*3),3).setUsage(THREE.DynamicDrawUsage);
  const normal=new THREE.BufferAttribute(new Float32Array(position.array.length),3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position',position);geometry.setAttribute('normal',normal);
  for(let n=0;n<segments;n++) for(let i=0;i<ring;i++){
    const a=n*ring+i,b=n*ring+(i+1)%ring;
    indices.push(a,b,a+ring,b,b+ring,a+ring);
  }
  geometry.setIndex(indices);
  const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:ivory,roughness:.87,side:THREE.DoubleSide}));
  body.add(mesh);
  const point=new THREE.Vector3(), tangent=new THREE.Vector3(), right=new THREE.Vector3(), binormal=new THREE.Vector3();
  function neckSurface(){
    for(let n=0;n<=segments;n++){
      const t=n/segments,r=lerp(.118,.068,t);
      curve.getPoint(t,point);curve.getTangent(t,tangent);
      // A fixed lateral frame keeps the feather profile from twisting at the S-bend.
      right.set(1,0,0).addScaledVector(tangent,-tangent.x).normalize();
      binormal.crossVectors(tangent,right).normalize();
      for(let i=0;i<ring;i++){
        const c=Math.cos(i/ring*Math.PI*2),s=Math.sin(i/ring*Math.PI*2);
        const x=right.x*c+binormal.x*s,y=right.y*c+binormal.y*s,z=right.z*c+binormal.z*s;
        const index=n*ring+i;
        normal.setXYZ(index,x,y,z);
        position.setXYZ(index,point.x+x*r,point.y+y*r,point.z+z*r);
      }
    }
    position.needsUpdate=normal.needsUpdate=true;
  }
  neckSurface();
  mesh.frustumCulled=false;
  return {model,body,head,jaw,wings,legs,controls,neckSurface};
}
