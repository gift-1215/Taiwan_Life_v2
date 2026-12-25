import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { batchSculpture, illustratedMaterial, oval, plantModel, randomFrom, stone, twig } from './models.js';
import { solidGroup, solidMesh } from './collision.js';
import { HABITAT_SCALE, ISLAND_AREAS, ISLAND_BOUNDS, SEA_LEVEL, SHORE_REACH, baseHeight, boundaryDistance, creekPool, featurePoint, groundTint, habitatLevel, highSpring, poolDistance, primaryPool, surroundingHabitat, valueNoise } from './landscape.js';
import { SALMON_REACH, WATERFALL, riverAt, riverStation } from './river-course.js';

const tau = Math.PI * 2;
// Tree crowns are small on screen and very many, so they use a lighter ball than animals do.
const crownBall = new THREE.SphereGeometry(1,10,7);
const leafBall = (group,color,point,scale) => { const ball=oval(group,color,point,scale); ball.geometry=crownBall; return ball; };
const smooth = THREE.MathUtils.smoothstep;
const ground = (area, sample) => (x, z) => sample(area.x + x, area.z + z);

const grassColors = {
  meadow: ['#739f49','#9fba54','#ced77c'],
  canopy: ['#6a9a4e','#9aad54','#c7bf68'],
  pond: ['#418c73','#70a771','#adcc8b'],
  grass: ['#89a875','#b4bf80','#dac98c'],
  valley: ['#7c8951','#bf9e61','#c8bf81'],
  fruit: ['#448b5a','#73af6c','#aed088'],
  ridge: ['#899c50','#b4b467','#dbcb8d'],
  mountain: ['#4f876b','#73a982','#a8c38c'],
  beach: ['#839d68','#b3b780','#d3c593'],
  stream: ['#638d70','#91ad7c','#b4c596'],
};

function creekSetback(area,x,z,margin){
  const reach=riverAt(area.z+z,area.stage);
  return !!reach&&Math.abs(area.x+x-reach.x)<reach.width*1.21+margin;
}

// Ground plants, drawn the way the terrain is drawn: every leaf starts from the exact colour of the
// ground under it and only gets lighter toward the tip, so tufts read as soft texture rather than dark
// stubble. They grow in clusters where real plants gather (tree bases, rocks, banks, habitat edges) and
// leave open ground clean. Forest-edge habitats get broad arching leaves (like the palm grass of
// Taiwan's low-hill forest margins) and low fern rosettes under trees; open grassland, ridges, the
// valley and the dunes keep narrow grass blades, with silvergrass plumes on the grassland and ridge.
const BROAD_LEAVES = new Set(['meadow','canopy','fruit','mountain','stream','pond']);
const sunlit = new THREE.Color('#f2f5b4'), fern = new THREE.Color('#9fd36a');
function grasses(group, area, height, random, count, obstacles = []) {
  if (!count) return;
  const vertices=[], colors=[], indices=[], roots=[];
  const pool=primaryPool(area), creek=creekPool(area), second=area.stage>=3?featurePoint(area,3):null;
  const silvergrass=area.style==='grass'||area.style==='ridge';
  const broad=BROAD_LEAVES.has(area.style);
  const width=area.style==='grass'?1.52:area.style==='ridge'?.92:1;
  const seedHead=new THREE.Color('#e9ce9e');
  const ground=new THREE.Color(), leaf=new THREE.Color();
  const plants=obstacles.filter(({kind})=>['tree','shrub','stone','root'].includes(kind));
  const water=(x,z)=>Math.min(pool?poolDistance(area,pool,x,z):9,creek?poolDistance(area,creek,x,z):9,
    second?.length>2?poolDistance(area,second,x,z):9);
  // One leaf: a strip along an arching spine, root colour = ground, tip lighter.
  const blade=(px,pz,base,angle,length,maxWidth,rise,droop,tipLight)=>{
    const s=Math.sin(angle),c=Math.cos(angle), steps=[[0,.55],[.30,1],[.62,.78],[.86,.40]], index=vertices.length/3;
    for(const [t,taper] of steps){
      const out=length*t, up=rise*Math.sin(t*Math.PI*.62)-droop*t*t;
      const w=maxWidth*taper, cx=px+c*out, cz=pz+s*out, cy=base+up;
      vertices.push(cx-s*w,cy,cz+c*w,cx+s*w,cy,cz-c*w);
      // Darker at the root (where it meets the soil), lighter toward the tip, and one half of the
      // leaf a shade darker than the other, like the fold along a pleated leaf.
      leaf.copy(ground).multiplyScalar(.80+.20*Math.min(1,t/.45)).lerp(sunlit,tipLight*t*t);
      colors.push(leaf.r*.86,leaf.g*.88,leaf.b*.86,leaf.r,leaf.g,leaf.b);
      roots.push(px,base,pz,px,base,pz);
    }
    const tip=length*1.08;
    vertices.push(px+c*tip,base+rise*Math.sin(Math.PI*.62)*.9-droop*1.15,pz+s*tip);
    leaf.copy(ground).lerp(sunlit,tipLight);
    colors.push(leaf.r,leaf.g,leaf.b); roots.push(px,base,pz);
    for(let k=0;k<steps.length-1;k++){ const a=index+k*2; indices.push(a,a+1,a+2,a+1,a+3,a+2); }
    const last=index+(steps.length-1)*2; indices.push(last,last+1,last+2);
  };
  for(let i=0;i<count;i++){
    const x=(random()*2-1)*area.rx,z=(random()*2-1)*area.rz;
    const edge=boundaryDistance(area,x,z), wet=water(x,z);
    if(edge<1.95 || (area.style==='stream'&&creekSetback(area,x,z,.18)) ||
      (pool && poolDistance(area,pool,x,z)<1.22) || (creek && poolDistance(area,creek,x,z)<1.19)
      || (second?.length>2 && poolDistance(area,second,x,z)<1.22)) continue;
    // Where plants gather: around trees, shrubs and rocks, along water and along the habitat's rim,
    // plus a few broad natural patches; everywhere else stays open.
    let shelter=0, shade=0;
    for(const o of plants){
      const d=Math.hypot((x-o.x)/(o.rx+.25),(z-o.z)/(o.rz+.25));
      if(d<1) { shelter=-1; break; }
      const near=1-THREE.MathUtils.smoothstep(d,1.2,2.9);
      shelter=Math.max(shelter,near);
      if(o.kind==='tree') shade=Math.max(shade,1-THREE.MathUtils.smoothstep(d,1,2.2));
    }
    if(shelter<0) continue;
    const bank=wet<9?1-THREE.MathUtils.smoothstep(wet,1.3,2.8):0;
    const rim=1-THREE.MathUtils.smoothstep(edge,2.05,3.4);
    const patch=valueNoise(x*.21+z*.07,z*.26-x*.08,area.seed*57);
    const gather=Math.max(shelter,bank*.95,rim*.75,THREE.MathUtils.smoothstep(patch,.66,.86)*.85);
    if(random()>gather*.92+.02) continue;
    const y=height(x,z);
    const incline=Math.abs(height(x+.3,z)-height(x-.3,z))+Math.abs(height(x,z+.3)-height(x,z-.3));
    if(y<(area.style==='beach'?.69:SEA_LEVEL+.28) || incline>.43) continue;
    groundTint(area.style,y-habitatLevel(area),ground);
    const vigor=.55+.45*gather;
    if(broad){
      const fernlike=shade>.35 && random()<.75;
      const leaves=fernlike?6+Math.floor(random()*3):3+Math.floor(random()*3);
      const turn=random()*tau;
      for(let j=0;j<leaves;j++){
        const angle=turn+j*tau/leaves+(random()-.5)*.5;
        const length=(fernlike?.30:.24+random()*.16)*vigor*(1.15+random()*.25);
        const base=height(x,z)-.012;
        if(fernlike) blade(x,z,base,angle,length,length*.17,length*.42,length*.30,.30);
        else blade(x,z,base,angle,length,length*.19,length*.95,length*.50,.42);
      }
      if(fernlike) for(let k=vertices.length/3-leaves*9;k<vertices.length/3;k++){
        const r=colors.length?k*3:0; colors[r]=colors[r]*.82+fern.r*.18; colors[r+1]=colors[r+1]*.82+fern.g*.18; colors[r+2]=colors[r+2]*.82+fern.b*.18;
      }
    } else {
      const bendNoise=valueNoise(x*.15,z*.13,area.seed*33)-.5;
      const blades=3+Math.floor(random()*3);
      for(let j=0;j<blades;j++){
        const angle=silvergrass?.44+(random()-.5)*3.1+bendNoise:random()*tau;
        const h=(.17+.26*gather)*(.55+random()*.6)*width;
        const px=x+(random()-.5)*.20,pz=z+(random()-.5)*.18, base=height(px,pz)-.015;
        blade(px,pz,base,angle,h*(.30+random()*.25),(.020+random()*.016)*width,h,h*.12,.50);
        if(silvergrass && h>.22 && j===0 && random()<.55){
          const s=Math.sin(angle),c=Math.cos(angle), tipX=px+c*h*.45,tipZ=pz+s*h*.45,top=base+h*.95;
          for(const [a,b] of [[.78,.63],[-.63,.78]]){
            const k=vertices.length/3, lean=h*.17;
            vertices.push(tipX,top-.015,tipZ,tipX+c*lean*.46-a*.027,top+h*.16,tipZ+s*lean*.46-b*.027,
              tipX+c*lean,top+h*.33,tipZ+s*lean,tipX+c*lean*.46+a*.027,top+h*.13,tipZ+s*lean*.46+b*.027);
            for(let n=0;n<4;n++){ colors.push(seedHead.r,seedHead.g,seedHead.b); roots.push(px,base,pz); }
            indices.push(k,k+1,k+2,k,k+2,k+3);
          }
        }
      }
    }
  }
  if(!indices.length) return;
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setAttribute('bladeRoot',new THREE.Float32BufferAttribute(roots,3));
  geometry.setIndex(indices);
  // Lit exactly like the ground they grow from (its slope normal), so a leaf never turns darker than
  // the soil under it just because it faces away from the sun.
  const normals=new Float32Array(vertices.length), slope=new THREE.Vector3();
  for(let i=0;i<roots.length;i+=3){
    const rx=roots[i], rz=roots[i+2];
    slope.set(height(rx-.25,rz)-height(rx+.25,rz),.5,height(rx,rz-.25)-height(rx,rz+.25)).normalize();
    normals[i]=slope.x; normals[i+1]=slope.y; normals[i+2]=slope.z;
  }
  geometry.setAttribute('normal',new THREE.BufferAttribute(normals,3));
  // One pass for both sides: a transparent double-sided material is otherwise drawn back faces first
  // with flipped normals, which is what made the old blades look dark.
  const material=illustratedMaterial({ vertexColors:true,side:THREE.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true },'terrain');
  const footprints={value:Array.from({length:10},()=>new THREE.Vector3(0,0,0))};
  material.userData.footprints=footprints;
  material.onBeforeCompile=shader=>{
    shader.uniforms.wildlifeFootprints=footprints;
    shader.vertexShader='attribute vec3 bladeRoot;\nuniform vec3 wildlifeFootprints[10];\n'+
      shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec2 rootWorld = (modelMatrix * vec4(bladeRoot,1.0)).xz;
        float underBody = 0.0;
        for(int i=0; i<10; i++){
          vec3 foot = wildlifeFootprints[i];
          if(foot.z > 0.0) underBody = max(underBody,1.0-smoothstep(foot.z*.36,foot.z,distance(rootWorld,foot.xy)));
        }
        transformed.y = mix(transformed.y,bladeRoot.y + .015,underBody*.98);`);
    // Both sides of a leaf keep the upward ground normal (no dark backs on double-sided leaves).
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n  normal = normalize( vNormal );');
  };
  const mesh=new THREE.Mesh(geometry,material);
  group.userData.grass=mesh;
  group.add(mesh);
}

export function setGrassDetail(group, pixelsPerUnit, nearby = []) {
  const mesh=group.userData.grass;
  if(!mesh) return;
  mesh.material.opacity=smooth(pixelsPerUnit, 6.8, 17);
  mesh.visible=mesh.material.opacity>.01;
  const footprints=mesh.material.userData.footprints.value;
  for(const [index,stamp] of footprints.entries()){
    const resident=nearby[index];
    if(resident){
      stamp.set(resident.model.position.x,resident.model.position.z,resident.track.space.profile.clearance*.77);
    }else stamp.z=0;
  }
}

export function setCanopyDetail(group, opened) {
  const canopy = group.userData.props?.userData.canopy;
  if (canopy) canopy.faded.visible = opened;
}

function block(group, x, z, rx, rz, kind) {
  group.userData.obstacles.push({ x,z,rx,rz,kind });
}

function solidBlock(group, object, support) {
  const origin=group.getWorldPosition(new THREE.Vector3());
  group.userData.solids.push(object.isMesh?solidMesh(object,origin,support):solidGroup(object,origin));
}

function airBlock(group, object, solid = true) {
  object.updateWorldMatrix(true,true);
  const bounds=new THREE.Box3().setFromObject(object);
  // Metadata uses the same local origin as the rendered placement group.
  const origin=group.getWorldPosition(new THREE.Vector3());
  group.userData.air.push({ minX:bounds.min.x-origin.x,maxX:bounds.max.x-origin.x,
    minZ:bounds.min.z-origin.z,maxZ:bounds.max.z-origin.z,minY:bounds.min.y-origin.y,maxY:bounds.max.y-origin.y });
  if(solid) solidBlock(group,object);
  return group.userData.air.at(-1);
}

function rockBlock(group, rock, kind) {
  const {minX,maxX,minZ,maxZ} = airBlock(group,rock);
  block(group,(minX+maxX)/2,(minZ+maxZ)/2,(maxX-minX)*.57,(maxZ-minZ)*.57,kind);
}

function interest(group, kind, x, y, z, rx=0, rz=rx, extra={}) {
  group.userData.interest.push({ kind,x,y,z,rx,rz,...extra });
}

function contactShadows(group, props, height) {
  const positions=[], colors=[], indices=[], tint=new THREE.Color('#395a54');
  const sides=12;
  for(const {x,z,rx,rz,kind} of props.userData.obstacles){
    if(!['tree','root','shrub','stone','cliff','burrow'].includes(kind)) continue;
    const tree=kind==='tree';
    const sx=tree?rx*1.95+.69:rx*1.08, sz=tree?rz*1.40+.59:rz*.90;
    const spread=tree?.40:Math.min(.22,rx*.18);
    const start=positions.length/3;
    for(const [ring,radius] of [.03,.49,1].entries()){
      for(let i=0;i<sides;i++){
        const a=i*tau/sides, u=Math.cos(a)*radius*sx, v=Math.sin(a)*radius*sz;
        const px=x+u+spread, pz=z+v-spread*.6, y=height(px,pz);
        positions.push(px,y+.019,pz);
        colors.push(tint.r,tint.g,tint.b,y<SEA_LEVEL+.04?0:[.20,.11,0][ring]);
        if(ring>0){
          const a=start+(ring-1)*sides+i,b=start+(ring-1)*sides+(i+1)%sides;
          indices.push(a,b,a+sides,b,b+sides,a+sides);
        }
      }
    }
  }
  if(!indices.length) return;
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));
  geometry.setIndex(indices);
  const material=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,side:THREE.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  group.add(new THREE.Mesh(geometry,material));
}

function rocks(group, height, x, z, size, random, count, warm=false) {
  const colors=warm?['#d8ae80','#c09070','#e3c59b','#c99a78']:['#ddd5c4','#c8c3b2','#d6cdb7','#e6dccb'];
  for(let i=0;i<count;i++){
    const dx=(random()-.5)*size*3.9,dz=(random()-.5)*size*1.95;
    const s=size*(.19+random()*.55);
    const y=height(x+dx,z+dz);
    const rock=stone(group,colors[i%colors.length],[x+dx,y+s*.12,z+dz],[s*1.56,s*1.06,s]);
    rock.rotation.set((random()-.5)*.56,random()*tau,(random()-.5)*.48);
    if(s>.16) rockBlock(group,rock,'stone');
  }
}

function placePlant(group,height,id,seed,x,z,size) {
  const plant=plantModel(id,seed,size,false);
  plant.position.set(x,height(x,z)-.023,z);
  plant.rotation.y=seed%tau;
  group.add(plant);
  const radius=size*(id==='alpinia'?.83:id==='fig'?.76:.26);
  block(group,x,z,radius,radius,id==='alpinia'?'shrub':'tree');
  airBlock(group,plant,false);
  if(id==='alpinia') solidBlock(group,plant);
  else for(const part of plant.children) solidBlock(group,part);
}

function smallTree(group,height,x,z,size,seed,kind) {
  const y=height(x,z), random=randomFrom(seed);
  const golden=kind==='koelreuteria', dense=kind==='oak';
  const crownHeight=dense?1.66:golden?1.58:1.96;
  const hues=dense?['#46795f','#609a77','#78ae76']
    :golden?['#799350','#a9ab51','#bac365','#cdbd63']
      :['#568d57','#77ae69','#a2bd68'];
  const trunk=twig(group,'#8b7256',[x,y-.065,z],[x+.06,y+size*(crownHeight+.16),z-.04],size*.12);
  airBlock(group,trunk);
  for(let i=0;i<8;i++){
    const angle=i*2.40+seed*.17, reach=size*(.19+random()*.63);
    const px=x+Math.cos(angle)*reach,pz=z+Math.sin(angle)*reach,py=y+size*(crownHeight+random()*(dense?.66:.50));
    const branch=twig(group,'#877258',[x,y+size*.95,z],[px,py-.05,pz],size*.055,true);
    airBlock(group,branch);
    const crown=leafBall(group,hues[i%hues.length],[px,py,pz],[
      size*(.30+random()*.24)*(golden?1.12:1),size*(.21+random()*.17)*(dense?1.29:1),
      size*(.33+random()*.21)*(golden?1.08:1),
    ]);
    crown.rotation.y=angle*.71;
    crown.userData.canopy=true;
    airBlock(group,crown);
    if(golden && i%3===1){
      const bloom=i===4?'#d99b6d':'#f2cb69';
      for(let j=0;j<3;j++){
        const flower=leafBall(group,bloom,[px+(j-1)*.19,py+size*(.30+j*.03),pz+.11+.05*j],[.121,.097,.112]);
        flower.userData.canopy=true;
        airBlock(group,flower);
      }
    }
    if(kind==='oak' && i%2===1) leafBall(group,'#a38b57',[px,py-size*.18,pz+.24],[.065,.082,.064]).userData.canopy=true;
  }
  block(group,x,z,.24*size,.24*size,'tree');
  return y;
}

// Each tree has an outward bough ending in open air. The visible branch ends just past the feet.
const landingTrees=[
  [-6.6,-1.1,-7.2,3.0],[-3.6,-1.45,-4.0,2.49],[.55,-1.72,.34,2.38],
  [4.42,-1.68,4.65,2.52],[7.7,-1.2,8.2,3.1],
  [-5.25,-3.98,-6.68,-7.83],[7.0,3.0,7.4,7.3],
  [1.0,4.0,.7,8.3],[6.77,-3.93,7.75,-7.93],
  [-9.05,1.88,-12.25,4.98],[11.0,2.3,14.9,3.9],
];

function magpieForest(group,height,area) {
  for(const [i,[hx,hz,tipX,tipZ]] of landingTrees.entries()){
    const x=hx*HABITAT_SCALE,z=hz*HABITAT_SCALE;
    const px=x+tipX-hx,pz=z+tipZ-hz;
    const size=[1.39,1.16,1.53,1.33,1.45,1.14,1.51,1.27,1.41,1.12,1.26][i];
    const base=smallTree(group,height,x,z,size,area.seed*901+i*741,'koelreuteria');
    const y=base+size*1.38;
    const dx=px-x,dz=pz-z;
    const fork=[x+dx*.39,y-size*.12,z+dz*.39];
    const joint=[x+dx*.56,y-.08,z+dz*.56];
    const stem=twig(group,'#8e7457',[x,base+size*.94,z],fork,size*.103);
    const arm=twig(group,'#8e7457',fork,joint,size*.079);
    airBlock(group,stem); airBlock(group,arm);
    const branch=twig(group,'#95795c',joint,[px+dx*.055,y+.016,pz+dz*.055],.061);
    const split=twig(group,'#92785b',fork,[fork[0]-dz*.17,fork[1]+size*.27,fork[2]+dx*.17],.044);
    airBlock(group,split);
    const support=branch.uuid;
    solidBlock(group,branch,support);
    // Perch sits on the branch top (twig radius ~.043 here, centre ~y+.005) minus the +.017 lift in residentPosition.
    interest(group,'perch',px,y+.030,pz,0,0,{ yaw:Math.atan2(dx,dz) + Math.PI*.42,support });
  }
  for(const [i,[x,z,s]] of [[-8.7,-2.6,1.04],[-2.7,-2.9,1.27],[1.0,-3.17,1.10],[5.28,-2.98,1.17],[9.37,-2.43,1.11], [9.8,.8,.92]].entries()){
    smallTree(group,height,x*HABITAT_SCALE,z*HABITAT_SCALE,s,area.seed*4341+i*91,'koelreuteria');
  }
}

function pond(group,height,area,pool,random) {
  const [x,z,rx,rz,level]=pool;
  const y=level+(pool===primaryPool(area)?0:.006);
  const deep=new THREE.Color(area.style==='lagoon'?'#55aaa4':area.style==='pond'?'#4aaa9a':'#60a99b');
  const lip=new THREE.Color(area.style==='lagoon'?'#b6d9bc':'#bae0b8');
  const coordinates=[x,y,z], tones=[deep.r,deep.g,deep.b], triangles=[];
  const steps=60;
  for(const [ring,r] of [.24,.47,.69,.86,1.03,1.17,1.34].entries()){
    for(let i=0;i<steps;i++){
      const a=i/steps*tau, px=x+Math.cos(a)*rx*r,pz=z+Math.sin(a)*rz*r;
      const depth=y-height(px,pz), tint=deep.clone().lerp(lip,1-smooth(depth,0,pool[5]*.80));
      coordinates.push(px,y,pz); tones.push(tint.r,tint.g,tint.b);
      const start=1+ring*steps,k=start+i,l=start+(i+1)%steps;
      if(!ring) triangles.push(0,l,k);
      else triangles.push(k-steps,l,k,l-steps,l,k-steps);
    }
  }
  const bed=new THREE.BufferGeometry();
  bed.setAttribute('position',new THREE.Float32BufferAttribute(coordinates,3));
  bed.setAttribute('color',new THREE.Float32BufferAttribute(tones,3));
  bed.setIndex(triangles); bed.computeVertexNormals();
  // The sculpted banks mask the outer edge of the water.
  const water=new THREE.Mesh(bed,new THREE.MeshStandardMaterial({vertexColors:true,
    side:THREE.DoubleSide,roughness:.47,metalness:.01}));
  group.add(water);
  block(group,x,z,rx*1.18,rz*1.18,'pond');
  interest(group,'water',x,y,z,rx*1.18,rz*1.18);
  for(let i=0;i<4;i++){
    const glint=new THREE.Mesh(new THREE.RingGeometry(.94,1,34,1,i*1.46,1.16+i*.17),
      new THREE.MeshBasicMaterial({ color:'#cceadc',side:THREE.DoubleSide,transparent:true,opacity:.33,depthWrite:false }));
    glint.rotation.x=-Math.PI/2;
    glint.position.set(x-rx*.06,y+.010+i*.004,z+rz*.09);
    glint.scale.set(rx*(.23+i*.12),rz*(.23+i*.12),1);
    group.add(glint);
    group.userData.ripples.push({ mesh:glint,x:rx*(.23+i*.12),z:rz*(.23+i*.12),phase:i*1.15 });
  }
  const wave=new THREE.Mesh(new THREE.RingGeometry(.90,1,40),
    new THREE.MeshBasicMaterial({ color:'#e5fbec',side:THREE.DoubleSide,transparent:true,depthWrite:false }));
  wave.rotation.x=-Math.PI/2; wave.position.y=y+.018; wave.visible=false;
  group.add(wave);
  group.userData.drinkRipples.push({ mesh:wave,x,z,rx,rz,started:-Infinity });
  const tuftCount=area.style==='pond'?53:13, reeds=new THREE.Group();
  for(let i=0;i<tuftCount;i++){
    const a=random()*tau, radius=1.06+random()*.24;
    const px=x+Math.cos(a)*rx*radius,pz=z+Math.sin(a)*rz*radius;
    if(valueNoise(px*.57,pz*.49,area.seed*3)<.32) continue;
    const root=Math.max(y-.23,height(px,pz)-.06), stem=.25+random()*.49;
    for(let j=0;j<3;j++){
      const dx=(random()-.5)*.27,dz=(random()-.5)*.28;
      twig(reeds,j===1?'#a4b66e':'#78945c',[px,root,pz],[px+dx,root+stem*(.73+j*.15),pz+dz],.025+j*.004,true);
    }
    if(i%8===1) solidBlock(group,stone(reeds,'#bac0a4',[px,root+.065,pz],[.20,.095,.15]));
  }
  batchSculpture(reeds,true);
  group.add(reeds);
}

// A burrow: a small raised bank in the same style as the land around it, turf on top and bare earth
// in front, with a tunnel wide enough for its animal.
const bankSection = (() => {
  const outer=[[-1.62,-.25],[-1.5,.62],[-1.02,1.28],[-.18,1.56],[.74,1.42],[1.36,.86],[1.58,-.25]];
  const mouth=[[.62,-.25],[.60,.42],[.34,.80],[-.30,.82],[-.60,.44],[-.63,-.25]];
  const section=(points,depth,z)=>{
    const shape=new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x,y)));
    const geometry=new THREE.ExtrudeGeometry(shape,{ depth,bevelEnabled:false });
    geometry.translate(0,0,z);
    // Sink and narrow toward the back, so the bank reads as a small hill grown out of the ground.
    const place=geometry.getAttribute('position');
    for(let i=0;i<place.count;i++){
      const back=THREE.MathUtils.clamp((.45-place.getZ(i))/3.0,0,1);
      place.setXYZ(i,place.getX(i)*(1-.42*back),(place.getY(i)+.25)*(1-.66*back*back)-.25,place.getZ(i));
    }
    geometry.computeVertexNormals();
    return geometry;
  };
  return { arch:section([...outer,...mouth],2.05,-1.60), back:section(outer,1.3,-2.85) };
})();
function burrowBank(group, style, warm, x, y, z, size, turn) {
  const turf=groundTint(style,1.2), earth=new THREE.Color(warm?'#c08258':'#bf9a68'), tunnel=new THREE.Color('#5a4433');
  for(const source of [bankSection.arch,bankSection.back]){
    const geometry=source.clone(), normals=geometry.getAttribute('normal'), tones=new Float32Array(normals.count*3);
    // Turf on the outside, bare earth in front, and a dark tunnel.
    const at=geometry.getAttribute('position');
    for(let i=0;i<normals.count;i++){
      const face=i-i%3, cx=(at.getX(face)+at.getX(face+1)+at.getX(face+2))/3, cy=(at.getY(face)+at.getY(face+1)+at.getY(face+2))/3;
      const inside=source===bankSection.arch&&Math.abs(normals.getZ(i))<.6&&Math.abs(cx)<.64&&cy<.84;
      (inside?tunnel:normals.getY(i)>.30?turf:earth).toArray(tones,i*3);
    }
    geometry.setAttribute('color',new THREE.BufferAttribute(tones,3));
    const mesh=new THREE.Mesh(geometry,illustratedMaterial({ vertexColors:true }));
    mesh.position.set(x,y,z); mesh.scale.setScalar(size); mesh.rotation.y=turn;
    group.add(mesh);
  }
}

function shelter(group, height, x, z, pangolin, size = 1, style = pangolin ? 'valley' : 'grass') {
  const y = height(x,z);
  burrowBank(group,style,pangolin,x,y,z,size,0);
  // The drawn bank is one hollow shape; what animals bump into is this set of simple solids.
  const solid=new THREE.Group();
  const bank=stone(solid,'#ffffff',[x,y+.43*size,z-2.0*size],[1.35*size,.91*size,.58*size]);
  bank.rotation.y=.22; airBlock(group,bank);
  for (const [dx,dy,dz,sx,sy,sz] of [[-.90,.30,-.49,.39,.54,1.28],[.89,.30,-.55,.38,.54,1.22],
    [-.64,.91,-.95,.47,.28,.88],[.65,.91,-.89,.49,.27,.81],[.00,1.12,-.87,.81,.27,1.08]]) {
    const rock=stone(solid,'#ffffff',[x+dx*size,y+dy*size,z+dz*size],[sx*size,sy*size,sz*size]);
    rock.rotation.z=dx*.06;
    airBlock(group,rock);
  }
  oval(group,'#41382a',[x,y+.38*size,z-1.40*size],[.60*size,.52*size,.045*size]);
  oval(group,'#5a4433',[x,y+.012,z-.62*size],[.50*size,.02,.86*size]);
  block(group,x,z-.65*size,1.28*size,1.47*size,'burrow');
  interest(group,'den',x,y,z,1.22*size,1.05*size,{ size,pangolin });
}

const groveColors = {
  cherry:['#d77a93','#ea98a9','#f0b4bc'], fig:['#4c8651','#619c62','#8bb36a'],
  camphor:['#50845d','#6da674','#96b978'], koelreuteria:['#829d52','#b7b960','#e0c879'],
  lagerstroemia:['#78a166','#a5be80','#ded1be'], oak:['#437f63','#609a75','#83aa7b'],
  elaeocarpus:['#54895d','#78ad77','#a3bf83'], pittosporum:['#6c955d','#96af72','#bac184'],
  alpinia:['#5a945e','#7cb36e','#abd18b'], zanthoxylum:['#72925b','#a6b56d','#c1c98a'],
};

function groveTree(group,height,id,x,z,size,random) {
  const y=height(x,z), broad=id==='fig', scrub=id==='alpinia'||id==='pittosporum';
  const tint=groveColors[id];
  const heightScale=size*(broad?2.0:scrub?.74:1.62), reach=size*(broad?1.18:scrub?.64:.69);
  const lean=(random()-.5)*.27;
  const trunk=twig(group,broad?'#948172':'#907654',[x,y-.05,z],[x+lean,y+heightScale,z],size*(broad?.17:.10));
  airBlock(group,trunk);
  for(let i=0;i<5;i++){
    const angle=i*2.399+lean, span=reach*(i===4?.30:.66+random()*.39);
    const px=x+Math.cos(angle)*span,pz=z+Math.sin(angle)*span;
    const h=y+heightScale*(.83+random()*.30+(i===4?.13:0));
    const limb=twig(group,'#90785c',[x+lean*.45,y+heightScale*.58,z],[px,h-.055,pz],size*.043,true);
    const crown = leafBall(group,tint[i%tint.length],[px,h,pz],[reach*(.43+random()*.32),size*(broad?.31:scrub?.33:.44),reach*(.47+random()*.19)]);
    crown.rotation.set(Math.sin(angle)*.18,angle,Math.cos(angle)*.21);
    crown.userData.canopy=!scrub;
    airBlock(group,limb); airBlock(group,crown);
    if (broad && i%2===0) {
      const root=twig(group,'#a18b75',[px,y-.03,pz],[px+.07,h-.16,pz],.030+random()*.023,true);
      airBlock(group,root);
      block(group,px,pz,.13,.13,'root');
    }
  }
  const clearance=size*(broad?.43:scrub?.91:.27);
  block(group,x,z,clearance,clearance,scrub?'shrub':'tree');
  return y;
}

function grove(group, area, height, plant, x, z, rx, rz, count, random, scale = 1) {
  if (!plant) return;
  const pool=primaryPool(area);
  const expansion=area.stage>=3?featurePoint(area,3):null;
  for (let attempt=0,limit=count*3; attempt<limit && count>0; attempt++) {
    const a=random()*tau,r=Math.sqrt(random()),px=x+Math.cos(a)*r*rx,pz=z+Math.sin(a)*r*rz;
    if (boundaryDistance(area,px,pz)<.99 || height(px,pz)<SEA_LEVEL+.32 ||
      (area.style==='stream'&&creekSetback(area,px,pz,.88*scale)) ||
      group.userData.obstacles.some(site=>Math.hypot(px-site.x,pz-site.z)<1.05*scale)) continue;
    if ((pool&&poolDistance(area,pool,px,pz)<1.26)||(expansion?.length>2&&poolDistance(area,expansion,px,pz)<1.28)) continue;
    groveTree(group,height,plant,px,pz,scale*(.66+random()*.68),random);
    count--;
  }
}

function bigStone(group, height, x, z, size, warm = false) {
  const y=Math.min(height(x,z),height(x+size*.38,z+size*.29)+size*.27);
  const rock=stone(group,warm?'#d2a072':'#d0c6b4',[x,y+size*.14,z],[size,size*.82,size*.67]);
  const geometry=rock.geometry.clone(), vertices=geometry.getAttribute('position');
  for(let i=0;i<vertices.count;i++){
    const u=vertices.getX(i),v=vertices.getY(i),w=vertices.getZ(i);
    const grain=valueNoise(x+u*2.0+w*.7,z+w*2.4+v*.8,77);
    const shoulder=Math.min(v,.44+(grain-.5)*.25);
    vertices.setXYZ(i,u*(.91+grain*.18)+.13*v,shoulder,w*(.94+grain*.14));
  }
  vertices.needsUpdate=true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  rock.geometry=geometry;
  rock.rotation.set(-.23,.58,.34);
  rockBlock(group,rock,'cliff');
}

function creekStone(group,area,height,station,side,size) {
  for(const shift of [0,-.82,.82,-1.65,1.65]){
    const reach=riverAt(station+shift,area.stage);
    if(!reach) continue;
    const x=reach.x-area.x+side*(reach.width*1.18+size*.78), z=reach.z-area.z;
    const y=height(x,z);
    const footing=[[1,0],[-1,0],[0,1],[0,-1]].map(([dx,dz])=>height(x+dx*size*.7,z+dz*size*.54));
    if(y<reach.y-.38||footing.some(ground=>Math.abs(ground-y)>size*.55)) continue;
    bigStone(group,height,x,z,size);
    return;
  }
}

function frogBranches(group, height, area) {
  const [x,z,rx,rz,y] = primaryPool(area);
  const angles=[.62,1.72,2.47,3.46,4.56,5.35,6.08];
  for(const [i,angle] of angles.entries()){
    const dx=Math.cos(angle),dz=Math.sin(angle);
    const bx=x+dx*rx*1.26,bz=z+dz*rz*1.25;
    const base=height(bx,bz), tall=2.16+(i%3)*.21;
    const px=x+dx*rx*.92,pz=z+dz*rz*.90;
    const by=Math.max(base,y)+1.30+(i%3)*.15;
    const trunk=twig(group,'#92785a',[bx,base-.06,bz],[bx+.09,base+tall,bz-.13],.108);
    airBlock(group,trunk); block(group,bx,bz,.24,.24,'tree');
    for(let n=0;n<5;n++){
      const theta=n*2.399+i;
      const cx=bx+Math.cos(theta)*.48,cz=bz+Math.sin(theta)*.62,cy=base+tall+n*.085;
      solidBlock(group,twig(group,'#92785a',[bx,base+tall*.71,bz],[cx,cy,cz],.044,true));
      const crown=leafBall(group,['#789963','#92ab70','#79a66e'][n%3],[cx,cy,cz],[.61,.35,.68]);
      crown.userData.canopy=true;
      airBlock(group,crown);
    }
    const bough=twig(group,'#897658',[bx,base+tall*.55,bz],[px,by,pz],.062,true);
    const support=bough.uuid;
    solidBlock(group,bough,support);
    const leaf=oval(group,'#77a865',[px+dx*.10,by-.004,pz+dz*.13],[.26,.047,.17]);
    solidBlock(group,leaf,support);
    interest(group,'frog-perch',px,by+.071,pz,0,0,{
      water:[x+dx*rx*.69,y-.108,z+dz*rz*.69],
      yaw:Math.atan2(-dx,-dz),support,
    });
  }
}

function feedingTree(group,height,kind,x,z,size,random) {
  const tree=kind==='hive'?'oak':'fig';
  const y=groveTree(group,height,tree,x,z,size,random);
  const top=y+size*(kind==='hive'?1.54:1.72);
  solidBlock(group,twig(group,'#8b735b',[x,y+size*.97,z],[x+.22,top+.14,z+size*.92],size*.067));
  interest(group,kind,x,y,z,.36*size,.36*size,{ top, fruitZ:z+size*.78, fruitX:x+.22 });
}

function groups() {
  const container=new THREE.Group(), props=new THREE.Group();
  for(const key of ['obstacles','interest','air','solids','ripples','drinkRipples']) container.userData[key]=props.userData[key]=[];
  container.userData.props=props;
  container.add(props);
  return { container,props };
}

const palettes = {
  meadow: { plants:[[-3.2,-4.0,1.42],[-5.7,-3.5,.96]], stones:[[-5.4,-4.4,.54,7],[1.3,6.3,.19,7]], grass:2650 },
  canopy: { plants:[], stones:[[3.4,3.7,1.1,5],[-3.6,4.4,.61,8]], grass:410 },
  pond: { plants:[[-4.4,3.4,.9],[-5.8,-2.4,.81],[4.1,-3.8,.95],[4.7,3.8,1.03],[-2.0,.9,.73]], stones:[[-3.9,-3.8,.23,8]], grass:720 },
  grass: { plants:[[-6.2,-3.0,1.04],[-3.1,4.2,.85]], stones:[[-4.6,5.1,.30,6],[2.6,-3.5,.36,6]], grass:2090 },
  valley: { plants:[[-6.4,-2.1,.91],[2.6,-4.4,.87],[5.1,-1.7,1.16]], stones:[[-4.6,-3.7,.66,7],[-5.7,3.5,.46,6]], grass:580 },
  fruit: { plants:[[-4.6,-.4,1.05],[1.6,2.9,1.11],[5.1,-3.2,.98]], stones:[[-5.0,1.8,.59,8],[4.2,3.5,.52,6]], grass:830 },
  ridge: { plants:[[-8.4,-1.7,1.15],[1.4,-5.5,.91]], stones:[[-7.5,2.2,.68,6],[6.3,-2.3,.76,7]], grass:1830 },
  mountain: { plants:[[-4.3,2.2,1.25],[4.8,-3.9,1.04]], stones:[[-6.7,-2.4,1.21,8],[6.0,-4.7,1.06,6],[-4.1,4.3,.51,7]], grass:590 },
  beach: { plants:[[-7,-2,1.2],[4,-5.4,1.2],[-3.4,-5.6,.91]], stones:[[-6.5,4.1,.37,6],[8.4,.3,.40,5]], grass:700 },
  stream: { plants:[[-6.1,1.6,1.15],[8.4,-4.6,1.62],[-4.3,-5.8,.91]], stones:[], grass:1010 },
};

export function createTerrain(area, sample) {
  const {container,props}=groups(), height=ground(area,sample), random=randomFrom(area.seed*733);
  if(area.style==='ocean') return container;
  if(area.style==='lagoon') {
    pond(container,height,area,primaryPool(area),random);
    for(let i=0;i<78;i++){
      const x=(random()-.5)*area.rx*1.85,z=(random()-.5)*area.rz*1.8,y=height(x,z);
      if(y<.29 || y>.76 || boundaryDistance(area,x,z)<.28 || valueNoise(x*.48,z*.31,118)<.46) continue;
      for(let blade=0;blade<5;blade++){
        const h=.24+random()*.45, dx=(random()-.5)*.28,dz=(random()-.5)*.3;
        twig(props,['#6b9a78','#a9b877','#8da571'][blade%3],[x,y,z],[x+dx,y+h,z+dz],.019,true);
      }
    }
    batchSculpture(props);
    return container;
  }
  const layout=palettes[area.style], span=HABITAT_SCALE;
  for(const [i,[x,z,size]] of layout.plants.entries()) placePlant(props,height,area.plants[0],area.seed*13+15+i*8,x*span,z*span,size);
  for(const [x,z,size,count] of layout.stones) rocks(props,height,x*span,z*span,size,random,count,area.style==='valley'||area.style==='canopy');
  const pool=primaryPool(area);
  if(pool) pond(container,height,area,pool,random);
  const creek=creekPool(area);
  if(creek) { pond(container,height,area,creek,random); frogBranches(props,height,area); }
  if(area.style==='canopy') magpieForest(props,height,area);
  if(area.style==='mountain'){
    grove(props,area,height,'oak',-6.8*span,.8*span,3.0*span,2.5*span,11,random);
    grove(props,area,height,'oak',6.2*span,1.2*span,3.1*span,2.5*span,10,random);
    grove(props,area,height,'oak',-.2*span,-7.5*span,3.0*span,1.6*span,9,random);
    for(const [x,z,size] of [[-2.8,-5.6,1.30],[2.75,-4.65,1.24],[4.6,2.6,1.12]]) feedingTree(props,height,'hive',x*span,z*span,size,random);
    const peakX=-1.35*span, peakZ=-7.15*span;
    interest(props,'summit',peakX,height(peakX,peakZ),peakZ);
    interest(props,'food',-4.3*span,height(-4.3*span,2.2*span),2.2*span,.33);
  }
  if(area.style==='fruit'){
    grove(props,area,height,'elaeocarpus',-4.2*span,-4.4*span,3.2*span,2.5*span,11,random);
    grove(props,area,height,'alpinia',.22*span,-5.7*span,4.0,1.9,8,random,.92);
    for(const [x,z,size] of [[-3.5,-.95,1.42],[3.45,-1.1,1.26],[.4,3.9,1.36]]) feedingTree(props,height,'fruit-tree',x*span,z*span,size,random);
  }
  if(area.style==='ridge'){
    grove(props,area,height,'pittosporum',-7.6*span,1.0*span,1.7,4.2,8,random,.79);
    grove(props,area,height,'elaeocarpus',1.0*span,-5.15*span,4.5,1.15,5,random,1.02);
    interest(props,'overlook',-1.2*span,height(-1.2*span,2.1*span),2.1*span);
  }
  if(area.style==='valley'){
    for(const [x,z,size] of [[-2.1,1.7,1.11],[-5.8,.2,1.22],[1.8,4.0,1.05]]) shelter(props,height,x*span,z*span,true,size);
  }
  if(area.style==='grass'){
    for(const [x,z,size] of [[.46,1.31,.84],[-3.7,2.8,1.06],[3.0,4.9,.88]]){
      shelter(props,height,x*span,z*span,false,size);
      interest(props,'form',x*span+1.55,height(x*span+1.55,z*span+.50),z*span+.50);
    }
  }
  if(area.style==='beach') grove(props,area,height,'pittosporum',-3.4*span,-4.1*span,4.9,1.1,8,random,.83);
  if(area.style==='stream'){
    grove(props,area,height,'oak',7.3*span,-7.7*span,7.2,5.0,17,random,1.08);
    grove(props,area,height,'oak',9.7*span,1.6*span,6.5,4.2,16,random,1.06);
    grove(props,area,height,'elaeocarpus',-5.5*span,4.1*span,5.1,4.9,14,random,.94);
    const cobble=['#a3aaa1','#879b95','#c0b49a','#648981','#d1c4ab'];
    for(let i=0;i<248;i++){
      const z=THREE.MathUtils.lerp(SALMON_REACH[0]-3.5,SALMON_REACH[1]+.6,random());
      const reach=riverAt(z,area.stage), x=reach.x+(random()-.5)*reach.width*2.8-area.x, lz=z-area.z;
      const bank=Math.abs(x+area.x-reach.x)/reach.width;
      const s=(.055+random()*.19)*(bank>.78?1.36:1);
      const pebble=stone(props,cobble[i%cobble.length],[x,height(x,lz)+s*.09,lz],[s*1.21,s*.54,s*.86]);
      pebble.rotation.y=random()*tau;
    }
    const plunge=WATERFALL[1];
    const rockBanks=[...[[-44.36,-1,1.05],[-42.95,1,.92],[-36.8,-1,1.24],[-34.6,1,1.45],[-30.5,1,1.22],[-26.7,-1,1.03]]
      .map(([station,side,size])=>[riverStation(station),side,size]),[plunge+.5,-1,1.12],[plunge+1.85,1,.68]];
    for(const [station,side,size] of rockBanks) creekStone(props,area,height,station,side,size);
  }
  contactShadows(container,props,height);
  grasses(container,area,height,random,Math.round(layout.grass*1.42),props.userData.obstacles);
  batchSculpture(props,true,true);
  return container;
}

export function terrainFeature(area, stage, sample) {
  const {container:group,props}=groups();
  const height=ground(area,sample), [x,z]=featurePoint(area,stage);
  const random=randomFrom(area.seed*381+stage*19), kind=area.style, plant=area.plants[stage];
  if (kind==='ocean') return { group,x,z };
  if(kind==='stream'){
    const bank=stage===1?[[-28,1,1.6],[-26.1,1,1.1],[-30.4,-1,1.23]]
      :stage===2?[[-35.8,1,2.91],[-34.0,1,2.05],[-31.6,1,1.40],[-33.0,-1,1.73]]
        :[[-32.2,-1,1.4],[-29.6,-1,2.1],[-27.2,-1,1.08]];
    for(const [station,side,size] of bank) creekStone(props,area,height,riverStation(station),side,size);
    grove(props,area,height,plant,x,z,stage===2?5.0:4.6,3.3,stage===3?20:15,random,stage===3?1.17:1.03);
  } else if (stage===1) {
    if(kind==='ridge') bigStone(props,height,x,z,2.57);
    if(kind==='fruit') {
      feedingTree(props,height,'fruit-tree',x-2.85,z-.82,1.63,random);
      feedingTree(props,height,'fruit-tree',x+2.73,z+.25,1.50,random);
    }
    const count=kind==='canopy'?9:kind==='fruit'?11:kind==='meadow'?18:14;
    grove(props,area,height,plant,x,z,kind==='canopy'?3.7:5.7,kind==='canopy'?1.5:3.3,count,random,kind==='fruit'?1.52:kind==='canopy'?.84:1.19);
  } else if (stage===2) {
    if (kind==='grass') {
      bigStone(props,height,x-1.4,z-.55,1.48,true);
      shelter(props,height,x+3.89,z+1.63,false,1.18);
    } else if (kind==='valley') {
      for(const [dx,dz,s] of [[-2.1,1.22,1.2],[1.4,1.32,1.05],[4,1.68,1]]) shelter(props,height,x+dx,z+dz,true,s);
      for(const dx of [-3.8,0,3.8]) bigStone(props,height,x+dx,z-1.9,1.59,true);
    } else if(kind==='ridge'){
      for(const [dx,dz,s] of [[-3.1,.1,1.72],[.31,-.72,2.18],[3.7,-.31,1.43]]) bigStone(props,height,x+dx,z+dz,s);
      grove(props,area,height,plant,x+1.35,z-.98,4.0,1.6,7,random,.96);
    } else if (kind==='pond'||kind==='beach') {
      grove(props,area,height,plant,x,z,4.6,2.8,kind==='pond'?18:12,random,1.16);
      rocks(props,height,x-3.8,z-1.8,.89,random,7);
    } else {
      for(const [dx,dz,s] of [[-2.8,-.7,1.65],[.38,1.22,2.1],[3.1,-.4,1.32]]) bigStone(props,height,x+dx,z+dz,s,kind==='meadow');
      grove(props,area,height,plant,x-1.7,z-1.8,4.2,2.9,kind==='canopy'?6:10,random,kind==='canopy'?.80:1.05);
    }
  } else {
    const pool=featurePoint(area,3);
    if(pool.length>2) pond(group,height,area,pool,random);
    if(kind==='grass'){
      grasses(group,area,height,random,1650,props.userData.obstacles);
      shelter(props,height,x-2.8,z-.8,false,1.10);
      shelter(props,height,x+2.8,z-.4,false,.95);
    } else if(kind==='ridge') {
      bigStone(props,height,x-2.8,z-2.01,1.82);
      bigStone(props,height,x+2.95,z-1.28,1.31);
    } else if(kind==='mountain'){
      pond(group,height,area,highSpring(area,stage),random);
    }
    if(kind==='ridge') grove(props,area,height,plant,x-.8,z-2.72,4.2,1.5,9,random,.91);
    else grove(props,area,height,plant,x-1.4,z+(pool[3]??0)+2.3,5.7,2.35,kind==='meadow'?19:13,random,1.24);
  }
  contactShadows(group,props,height);
  batchSculpture(props,true,true);
  return { group,x,z };
}

export function terrainObstacles(terrain,group,features) {
  return [group,...features.map(feature=>feature.group)].flatMap(source=>source.userData.obstacles.map(obstacle=>({
    ...obstacle,area:terrain.id,x:terrain.x+obstacle.x,z:terrain.z+obstacle.z,
  })));
}

export function terrainInterest(terrain,group,features) {
  return [group,...features.map(feature=>feature.group)].flatMap(source=>source.userData.interest.map(point=>({
    ...point,area:terrain.id,x:terrain.x+point.x,z:terrain.z+point.z,
  })));
}

export function terrainAir(terrain,group,features) {
  return [group,...features.map(feature=>feature.group)].flatMap(source=>source.userData.air.map(box=>({
    ...box,minX:box.minX+terrain.x,maxX:box.maxX+terrain.x,minZ:box.minZ+terrain.z,maxZ:box.maxZ+terrain.z,
  })));
}

export function terrainSolids(terrain,group,features) {
  return [group,...features.map(feature=>feature.group)].flatMap(piece=>piece.userData.solids.map(solid=>({
    ...solid,x:terrain.x,z:terrain.z,piece,parent:group,area:terrain.id,
  })));
}

function attachLitterStink(group) {
  // Subtle rising odor wisps + soft ground highlight ring so litter is clearly visible
  const wisps = [];
  const wispGeo = new THREE.SphereGeometry(0.068, 8, 8);
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: i === 1 ? '#b7c95c' : '#8da84e',
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const puff = new THREE.Mesh(wispGeo, mat);
    puff.position.set((i - 1) * 0.09, 0.24 + i * 0.14, (i % 2 ? 0.05 : -0.05));
    group.add(puff);
    wisps.push({ mesh: puff, phase: i * 2.1, offsetX: (i - 1) * 0.09, offsetZ: (i % 2 ? 0.05 : -0.05) });
  }
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.36, 24),
    new THREE.MeshBasicMaterial({ color: '#d8e36b', transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.015;
  group.add(ring);
  group.userData.stink = wisps;
  group.userData.ring = ring;
  return group;
}

function packagedLitter(style) {
  const group = new THREE.Group(), item = new THREE.Group();
  group.add(item);
  const mesh = (geometry, color, x, y, z, properties = {}) => {
    const piece = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, ...properties }));
    piece.position.set(x, y, z); item.add(piece);
    return piece;
  };
  const tube = (top, base, length, color, y, properties) => mesh(new THREE.CylinderGeometry(top, base, length, 16), color, 0, y, 0, properties);
  if (style === 'cigarette') {
    // Cluster of 3 oversized recognizable cigarette butts (cork filter + white paper + charred ash tip)
    for (const [cx, cz, ry, tilt] of [[0, 0, 0.4, 0], [-0.14, 0.11, 1.55, 0.06], [0.15, -0.08, -0.85, -0.05]]) {
      const butt = new THREE.Group();
      butt.position.set(cx, 0.048, cz);
      butt.rotation.set(0, ry, Math.PI * 0.5 + tilt);
      const filter = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.14, 12), new THREE.MeshStandardMaterial({ color: '#d98a3b', roughness: 0.85 }));
      filter.position.y = -0.08;
      const paper = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.042, 0.13, 12), new THREE.MeshStandardMaterial({ color: '#f3efe4', roughness: 0.9 }));
      paper.position.y = 0.05;
      const ash = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.041, 0.048, 10), new THREE.MeshStandardMaterial({ color: '#474340', roughness: 0.95 }));
      ash.position.y = 0.135;
      const ember = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), new THREE.MeshBasicMaterial({ color: '#e26a32' }));
      ember.position.y = 0.155;
      butt.add(filter, paper, ash, ember);
      item.add(butt);
    }
  } else if (style === 'mask') {
    // Pleated sky-blue disposable face mask with white ear loops
    mesh(new THREE.BoxGeometry(0.42, 0.036, 0.28), '#6ab3d8', 0, 0.02, 0, { roughness: 0.85 });
    for (const z of [-0.07, 0, 0.07]) mesh(new THREE.BoxGeometry(0.41, 0.015, 0.024), '#8cc9e8', 0, 0.042, z, { roughness: 0.8 });
    for (const side of [-1, 1]) {
      const loop = mesh(new THREE.TorusGeometry(0.075, 0.011, 7, 14), '#f4f4ee', side * 0.24, 0.03, 0, { roughness: 0.9 });
      loop.rotation.x = Math.PI / 2;
    }
  } else if (style === 'net') {
    // Tangled green-teal fishing net bundle with bright orange floats
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05;
      const knot = mesh(new THREE.TorusGeometry(0.14 + (i % 2) * 0.05, 0.026, 7, 14), i % 2 ? '#2f6f62' : '#418776', Math.cos(a) * 0.09, 0.05 + (i % 3) * 0.03, Math.sin(a) * 0.09, { roughness: 0.92 });
      knot.rotation.set(0.6 + i * 0.5, a, 0.4 * i);
    }
    for (const [fx, fy, fz] of [[-0.18, 0.08, 0.1], [0.16, 0.10, -0.08]]) {
      mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.095, 12), '#e36b34', fx, fy, fz, { roughness: 0.65 }).rotation.z = 0.8;
    }
  } else if (style === 'slipper') {
    // Classic Taiwanese blue-and-white slipper
    const sole = mesh(new THREE.BoxGeometry(0.24, 0.045, 0.48), '#f4f4ed', 0, 0.024, 0, { roughness: 0.85 });
    sole.rotation.y = 0.2;
    const footpad = mesh(new THREE.BoxGeometry(0.21, 0.018, 0.44), '#2d6ea8', 0, 0.052, 0, { roughness: 0.82 });
    footpad.rotation.y = 0.2;
    const strap = mesh(new THREE.TorusGeometry(0.095, 0.022, 8, 16, Math.PI), '#245d92', 0, 0.055, 0.05, { roughness: 0.78 });
    strap.rotation.y = 0.2;
  } else if (style === 'bottle') {
    const profile = [[0,-.3],[.128,-.3],[.147,-.27],[.15,-.12],[.129,-.078],[.15,-.03],[.144,.046],[.124,.075],[.143,.12],[.122,.185],[.062,.24],[.057,.31],[0,.31]];
    mesh(new THREE.LatheGeometry(profile.map(([x,y]) => new THREE.Vector2(x,y)), 20), '#8ad4dc', 0, 0, 0, { transparent: true, opacity: .82, roughness: .28 });
    tube(.147,.15,.135,'#2e88a3',-.145);
    tube(.072,.072,.072,'#e05548',.285);
  } else if (style === 'cup') {
    tube(.185,.12,.38,'#e6c38d',0);
    tube(.192,.192,.045,'#f7ebd6',.20);
    mesh(new THREE.CylinderGeometry(.024,.024,.34,10), '#d95459', .045, .32, .014).rotation.z = -.15;
  } else if (style === 'can') {
    tube(.14,.138,.36,'#d15843',0,{ roughness: .42, metalness: .32 });
    tube(.138,.138,.024,'#dce0d2',.185,{ metalness: .44 });
    tube(.132,.132,.028,'#c2ccc0',-.178,{ metalness: .44 });
    tube(.144,.144,.082,'#f2d699',.035);
    const tab = mesh(new THREE.TorusGeometry(.036,.009,6,14),'#707d75',0,.198,0);
    tab.rotation.x = Math.PI / 2;
  } else if (style === 'wrapper') {
    mesh(new THREE.BoxGeometry(.42,.072,.46),'#e0a63b',0,0,0).rotation.z = .1;
    mesh(new THREE.BoxGeometry(.38,.015,.21),'#c24347',0,.048,-.03).rotation.y = .27;
    for (const z of [-.22,.22]) mesh(new THREE.BoxGeometry(.44,.024,.078),'#ebd07c',0,.01,z).rotation.z = -.11;
  } else {
    for (let i = 0; i < 5; i++) {
      const chunk = mesh(new THREE.IcosahedronGeometry(.155 + i * .014, 0), i % 2 ? '#edf0e4' : '#f7f5eb', (i - 2) * .095, 0, Math.sin(i * 2.4) * .12, { roughness: .93 });
      chunk.scale.set(1, .48 + i * .08, .72); chunk.rotation.set(.2 * i, .8 * i, .1 * i);
    }
  }
  if (['bottle', 'cup', 'can'].includes(style)) { item.rotation.x = Math.PI * .49; item.position.y = .14; }
  else item.position.y = .04;
  group.rotation.y = .65;
  return attachLitterStink(group);
}

export function makeLitter(style) {
  if (style !== 'striped' && style !== 'clear') return packagedLitter(style);
  const group = new THREE.Group();
  const bag = new THREE.BufferGeometry();
  // Thin, creased supermarket bag with two open handles.
  const points = [[-.22,.015,-.16], [.20,.014,-.17], [.24,.12,.08], [.17,.062,.24], [-.19,.054,.19], [-.26,.11,.04], [.02,.14,.028], [-.09,.08,-.05]];
  const faces = [0,1,7,1,6,7,1,2,6,2,3,6,3,4,6,4,5,6,5,7,6,0,7,5];
  bag.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3)); bag.setIndex(faces); bag.computeVertexNormals();
  const pale = new THREE.MeshStandardMaterial({ color: '#faf5de', side: THREE.DoubleSide, transparent: true, opacity: .90, roughness: .68 });
  const ink = new THREE.MeshStandardMaterial({ color: '#d94843', side: THREE.DoubleSide, transparent: true, opacity: .82, roughness: .80 });
  group.add(new THREE.Mesh(bag, pale));
  for (const side of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(.078, .013, 7, 15), pale);
    loop.position.set(side * .115, .08, .235); loop.rotation.set(-1.21, 0, side * .32); group.add(loop);
  }
  if (style === 'striped') {
    for (let i = -1; i <= 1; i++) {
      const stripe = new THREE.BufferGeometry(), x = i * .096;
      stripe.setAttribute('position', new THREE.Float32BufferAttribute([x-.028,.072,-.12, x+.010,.066,-.14, x+.032,.14,.04, x-.028,.072,-.12, x+.032,.14,.04, x-.014,.142,.048, x-.014,.142,.048, x+.032,.14,.04, x+.026,.080,.18, x-.014,.142,.048, x+.026,.080,.18, x-.010,.082,.18], 3));
      stripe.computeVertexNormals(); group.add(new THREE.Mesh(stripe, ink));
    }
  }
  group.rotation.y = .6;
  return attachLitterStink(group);
}

// The sea: two flat blues with a crisp edge between shallow and open water, a white line where it
// meets the land, and a few drawn wave strokes. It reaches past the horizon and fades into the sky.
export function oceanSurface(shore) {
  const { minX,maxX,minZ,maxZ }=ISLAND_BOUNDS;
  const oceanMaterial = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 }, waterTime: { value: 0 },
      tide: { value: new THREE.Color('#5fd0cf') }, lightWater: { value: new THREE.Color('#8fe3d6') },
      openWater: { value: new THREE.Color('#3bb7c8') }, highlight: { value: new THREE.Color('#ffffff') },
      horizon: { value: new THREE.Color('#cfeef2') }, haze: { value: new THREE.Vector2(200,900) },
      islandDepth: shore.depth, depthSize: shore.size, shoreReach:{value:SHORE_REACH},
      bounds: { value: new THREE.Vector4(minX,minZ,maxX-minX,maxZ-minZ) },
      shock: { value: new THREE.Vector3(0, 0, -1) },
      trench: { value: new THREE.Vector4(0,0,0,0) },
      trenchMotion: { value: new THREE.Vector2(0,-10) },
    },
    vertexShader: `varying vec2 location;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        location = world.xz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      varying vec2 location;
      uniform float time;
      uniform float waterTime, shoreReach;
      uniform vec3 tide, lightWater, openWater, highlight, shock, horizon;
      uniform sampler2D islandDepth;
      uniform vec2 depthSize, haze;
      uniform vec4 bounds, trench;
      uniform vec2 trenchMotion;
      float hash(vec2 p) { return fract(sin(dot(p,vec2(123.34,456.21))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.0),f.x),f.y);
      }
      // One short drawn stroke per cell of a wide grid, bobbing in place.
      float strokes(vec2 p, float size) {
        vec2 cell=floor(p/size), local=fract(p/size)-.5;
        float chance=hash(cell+7.3);
        local+=vec2(hash(cell)-.5,hash(cell+3.1)-.5)*.44;
        float life=sin(waterTime*.55+chance*40.0);
        float bend=.018*sin(local.x*34.0+chance*6.0);
        float span=.07+.10*hash(cell+1.7);
        float line=smoothstep(.0125,.0065,abs(local.y+bend))*smoothstep(span,span*.72,abs(local.x));
        return line*step(.58,chance)*smoothstep(-.1,.7,life);
      }
      void main() {
        float away=distance(cameraPosition,vec3(location.x,0.0,location.y));
        vec2 uv=(location-bounds.xy)/bounds.zw;
        float local=step(0.0,uv.x)*step(uv.x,1.0)*step(0.0,uv.y)*step(uv.y,1.0);
        vec2 shoreData=texture2D(islandDepth,(clamp(uv,0.0,1.0)*(depthSize-1.0)+0.5)/depthSize).rg;
        float toShore=mix(shoreReach,shoreData.g*shoreReach,local);
        float swell=noise(location*.16+vec2(waterTime*.10,-waterTime*.05));
        float wobble=(noise(location*.62+vec2(-waterTime*.16,waterTime*.11))-.5);
        float soft=clamp(away*.0011,.02,.22);
        float shelfEdge=3.1+wobble*1.5+swell*.9;
        float depth=smoothstep(shelfEdge-soft,shelfEdge+soft,toShore);
        float farther=smoothstep(6.6,8.9,toShore+wobble*1.4);
        vec3 water=mix(lightWater,mix(tide,openWater,farther),depth);
        water*=1.0+.022*(swell-.5);
        // Steady white line on the shore, and a thinner one that rolls in and fades.
        float line=.30+.12*sin(waterTime*.9+location.x*.33+location.y*.27)+wobble*.22;
        float foam=1.0-smoothstep(line-soft*.6,line+soft*.8,toShore);
        float roll=fract(waterTime*.105+swell*.22);
        float front=mix(2.5,.35,roll)+wobble*.55;
        float rolling=(1.0-smoothstep(.055,.055+soft*.8,abs(toShore-front)))*smoothstep(0.0,.25,roll)*(1.0-smoothstep(.78,1.0,roll));
        float near=1.0-smoothstep(70.0,190.0,away);
        float drawn=max(strokes(location,7.4),strokes(location+vec2(31.7,12.9),11.8))*near*smoothstep(3.2,4.6,toShore);
        water=mix(water,highlight,clamp(foam*.96+rolling*.62+drawn*.42,0.0,1.0));
        if (trench.z > 0.0) {
          vec2 off=location-trench.xy;
          float frontX=3.8*sin(off.y*.074)+1.9*sin(off.y*.122+.45)-trenchMotion.x*.80-1.9;
          float frontDistance=off.x-frontX+.38*sin(off.y*.33-waterTime*.52)+.16*sin(off.y*.98-waterTime*.71);
          float ends=1.0-smoothstep(.54,1.11,abs(off.y)/trench.z);
          float spread=(1.0-smoothstep(31.0,79.0,frontDistance))*ends*depth;
          float intoTrench=smoothstep(-.7,.9,frontDistance);
          vec3 blue=mix(openWater,tide,.2)*vec3(.36,.68,.94);
          water=mix(water,blue,intoTrench*spread*(.50+trench.w*.42));
          float edge=exp(-pow(frontDistance/(.30+.50*trench.w),2.0));
          float streak=noise(vec2(off.y*.33-waterTime*.82,frontDistance*.96));
          float glints=.41+.59*smoothstep(.19,.76,streak);
          float discovery=exp(-1.65*max(0.0,time-trenchMotion.y));
          water=mix(water,highlight,edge*glints*ends*depth*(trench.w*.55+discovery*.29));
        }
        if (shock.z >= 0.0) {
          float age = time-shock.z;
          float distanceToRise=length(location-shock.xy);
          float wavefront=exp(-3.5*abs(distanceToRise-age*6.0))*max(0.0,1.0-distanceToRise/26.0);
          water=mix(water,highlight,wavefront*0.52);
        }
        water=mix(water,horizon,smoothstep(haze.x,haze.y,away));
        gl_FragColor=vec4(water,1.0);
        #include <colorspace_fragment>
      }`,
    depthWrite: true,
  });
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(4200, 4200), oceanMaterial);
  ocean.rotation.x = -Math.PI / 2; ocean.position.y = SEA_LEVEL;
  return ocean;
}

// The sky above the horizon, always centred on the camera.
export function skyDome() {
  const material=new THREE.ShaderMaterial({
    side:THREE.BackSide, depthWrite:false, depthTest:false,
    uniforms:{ zenith:{value:new THREE.Color('#7fcdf0')}, horizon:{value:new THREE.Color('#cfeef2')} },
    vertexShader:`varying vec3 toward; void main(){ toward=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.0); }`,
    fragmentShader:`varying vec3 toward; uniform vec3 zenith,horizon;
      void main(){ float up=normalize(toward).y; gl_FragColor=vec4(mix(horizon,zenith,smoothstep(0.0,.34,up)),1.0);
        #include <colorspace_fragment>
      }`,
  });
  const dome=new THREE.Mesh(new THREE.SphereGeometry(20,24,12),material);
  dome.frustumCulled=false; dome.renderOrder=-10;
  return dome;
}

// Trees on the land between habitats: blank paper cut-outs until the habitat beside them is restored.
const wildCrown=(()=>{
  const lobes=[[0,1.30,0,.62,.60,.60],[.30,1.02,.16,.44,.38,.42],[-.31,1.08,-.10,.42,.40,.44]].map(([x,y,z,a,b,c])=>{
    const lobe=new THREE.SphereGeometry(1,9,7); lobe.scale(a,b,c); lobe.translate(x,y,z); return lobe;
  });
  return mergeGeometries(lobes);
})();
const wildTrunk=new THREE.CylinderGeometry(.07,.12,1.0,6).translate(0,.45,0);
const wildGreens=['#6fae52','#84bf5b','#5b9d58','#9bc765'].map(hex=>new THREE.Color(hex));
const paperLeaf=new THREE.Color('#e6dfcd'), paperBark=new THREE.Color('#d2c8b2'), bark=new THREE.Color('#8f7354');
export function wilderness() {
  const random=randomFrom(90_417), sites=[];
  for(let tries=0;tries<9000&&sites.length<430;tries++){
    const x=THREE.MathUtils.lerp(-58,66,random()), z=THREE.MathUtils.lerp(-115,113,random());
    const y=baseHeight(x,z), dense=valueNoise(x*.13,z*.11,511);
    if(y<.94 || random()>(y>1.5?.95:smooth(dense,.42,.72))) continue;
    if(ISLAND_AREAS.some(area=>area.polygon.length&&(boundaryDistance(area,x-area.x,z-area.z)>-1.5||boundaryDistance(area,x-area.x,z-4.5-area.z)>-.5))) continue;
    // Leave the south edge of every habitat open, so the trees in front never hide its animals, and
    // stand clear of cliffs and of the river corridor between the valley and the frog pool.
    if([[.8,0],[-.8,0],[0,.8],[0,-.8]].some(([dx,dz])=>Math.abs(baseHeight(x+dx,z+dz)-y)>.2)) continue;
    const reach=riverAt(z);
    if(reach&&Math.abs(x-reach.x)<reach.width+2.4) continue;
    if(sites.some(site=>Math.hypot(site.x-x,site.z-z)<1.5)) continue;
    sites.push({x,y,z,size:.85+random()*.75,turn:random()*tau,tone:Math.floor(random()*4),habitat:surroundingHabitat(x,z)?.id});
  }
  const crowns=new THREE.InstancedMesh(wildCrown,illustratedMaterial(),sites.length);
  const trunks=new THREE.InstancedMesh(wildTrunk,illustratedMaterial(),sites.length);
  const place=new THREE.Object3D();
  for(const [i,{x,y,z,size,turn}] of sites.entries()){
    place.position.set(x,y-.04,z); place.rotation.y=turn; place.scale.setScalar(size); place.updateMatrix();
    crowns.setMatrixAt(i,place.matrix); trunks.setMatrixAt(i,place.matrix);
  }
  const group=new THREE.Group(); group.add(crowns,trunks);
  for(const mesh of group.children){ mesh.castShadow=mesh.receiveShadow=true; mesh.frustumCulled=false; }
  return {
    group, sites,
    // `planted` of `total` trees have been put back by hand on the land nobody has surveyed.
    paint(restored,planted=0,total=1){
      const open=sites.filter(({habitat})=>!habitat), green=new Set(open.slice(0,Math.round(open.length*planted/total)));
      this.newest=[...green].at(-1)??null;
      for(const [i,site] of sites.entries()){
        const {habitat,tone}=site, alive=habitat?restored.has(habitat):green.has(site);
        crowns.setColorAt(i,alive?wildGreens[tone]:paperLeaf); trunks.setColorAt(i,alive?bark:paperBark);
      }
      crowns.instanceColor.needsUpdate=trunks.instanceColor.needsUpdate=true;
    },
  };
}
