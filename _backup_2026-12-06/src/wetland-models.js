import * as THREE from 'three';
import { attachBodyColliders } from './collision.js';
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

// Cross sections run from the rear of the body to the face.
function sculpt(parent,sections,palette,speckle=0) {
  const detail=20, positions=[], colors=[], indices=[];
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
  const model=new THREE.Group(), body=joint(model,0,.105,0), tail=joint(body,0,-.015,-.255), fins=[];
  sculpt(body,[[-.28,-.012,.029,.037],[-.21,-.005,.064,.059],[-.065,.003,.104,.084],
    [.095,.022,.125,.090],[.204,.034,.113,.083],[.265,.012,.087,.047],[.285,.014,.025,.016]],
    ['#d6c09b','#85735e','#524b45'],.38);
  sculpt(tail,[[-.225,-.005,.010,.045],[-.178,0,.023,.077],[-.123,.002,.029,.055],
    [-.062,.008,.049,.041],[.032,.012,.049,.045]],['#bea483','#6c6d61','#8e684b'],.31);
  for(const [z,h,length] of [[-.097,.147,.142],[.040,.164,.106]]){
    const fin=oval(body,'#796954',[0,h,z],[.024,.079,length]);
    fin.rotation.x=-.33;
    for(let i=0;i<4;i++) twig(body,'#b9a07d',[.018,.092,z-.064+i*.025],[.014,h+.056,z-.10+i*.032],.006,true);
  }
  for(const side of sides){
    const fin=joint(body,side*.076,-.043,.067);
    oval(fin,'#a5926f',[side*.046,-.016,-.034],[.083,.032,.090]).rotation.y=side*-.39;
    oval(fin,'#bd9d73',[side*.092,-.033,-.073],[.084,.018,.073]).rotation.y=side*-.50;
    fins.push({fin,side});
    oval(body,'#907960',[side*.066,.120,.169],[.053,.057,.047]);
    oval(body,'#ceb58b',[side*.073,.147,.179],[.043,.040,.037]);
    oval(body,'#2f2c29',[side*.081,.152,.205],[.028,.028,.018]);
    oval(body,'#fff5cf',[side*.075,.165,.217],[.009,.009,.006]);
    twig(body,'#574735',[side*.078,.013,.262],[side*.045,-.001,.274],.008,true);
    for(const [i,z] of [-.215,-.165,-.103,-.052,-.005,.046,.109,.163].entries()){
      const y=.019+.029*(i%2);
      const x=(.055+Math.sin(i*.38)*.06)*side;
      oval(body,i%2?'#a4c4c3':'#adbfac',[x,y,z],[.011,.010,.019]);
    }
  }
  model.scale.setScalar(1.48);
  batchSculpture(model,false);
  attachBodyColliders(model);
  return {model,body,tail,fins};
}

export function fiddlerCrab(major) {
  const model=new THREE.Group(), body=joint(model,0,.123,0), legs=[], arms=[];
  sculpt(body,[[-.124,0,.045,.019],[-.099,.011,.139,.059],[-.030,.019,.166,.079],
    [.070,.015,.157,.068],[.113,.009,.126,.032],[.123,.006,.060,.016]],
    ['#d6aa78','#925843','#6e5145'],.44);
  for (const side of sides){
    const stem=[side*.062,.048,.094], end=[side*.088,.154,.128];
    twig(body,'#906a52',stem,end,.017);
    oval(body,'#3b302c',end,[.027,.022,.023]);
    oval(body,'#edc49c',[side*.091,.161,.148],[.008,.008,.004]);
    for (let i=0;i<4;i++){
      const z=.075-i*.053, leg=joint(body,side*.115,-.012,z);
      const reach=.127-.012*Math.abs(i-1), toe=joint(leg,side*reach,-.013,.057-i*.050);
      twig(leg,'#a37652',[0,0,0],toe.position.toArray(),.025);
      oval(leg,'#af815e',toe.position.toArray(),[.032,.026,.028]);
      twig(toe,'#c19569',[0,0,0],[side*.055,-.086,.027-i*.014],.018,true);
      twig(toe,'#886549',[side*.055,-.086,.027-i*.014],[side*.080,-.105,.025-i*.014],.009,true);
      legs.push({leg,toe,side,i});
    }
    const g=side===major?1:.43;
    const arm=joint(body,side*.121,.006,.079), claw=joint(arm,side*.083*g,.011,.069*g);
    twig(arm,'#b17e58',[0,0,0],claw.position.toArray(),.035*g);
    claw.scale.setScalar(g);
    oval(claw,'#e3b07f',[side*.057,.025,.079],[.081,.054,.101]).rotation.y=side*.25;
    const jaw=joint(claw,side*.030,.003,.114);
    twig(jaw,'#fae1b8',[0,0,0],[side*.018,-.015,.093],.020);
    twig(jaw,'#f7e3bd',[side*.018,-.015,.093],[side*.025,.027,.133],.012,true);
    twig(claw,'#f7deaf',[side*.078,.050,.090],[side*.105,.033,.180],.025);
    twig(claw,'#f5e3c2',[side*.105,.033,.180],[side*.060,.022,.257],.014,true);
    arms.push({arm,jaw,side,big:side===major});
  }
  model.scale.setScalar(1.30);
  batchSculpture(model,false);
  attachBodyColliders(model);
  return {model,body,arms,legs};
}

export function spoonbillModel() {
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
