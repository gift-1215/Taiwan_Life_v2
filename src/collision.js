import { Box3, Matrix3, Matrix4, Quaternion, Vector3 } from 'three';
import { OBB } from 'three/addons/math/OBB.js';
import { SEA_LEVEL } from './landscape.js';

const offset = new Vector3();
const size = new Vector3();
const probe = new Vector3();
const candidate = new Box3();
const transform=new Matrix4(), sampleMatrix=new Matrix4(), quaternion=new Quaternion();
const axisX=new Vector3(),axisY=new Vector3(),axisZ=new Vector3();
const movingShape=new OBB(), otherShape=new OBB();
const cell = 4;

const restBounds = new WeakMap();
function meshBounds(mesh) {
  // Rest shape only. geometry.computeBoundingBox() also grows the box to cover every morph target,
  // and the magpie's spread-wing morph is about 1.8 units wide: the folded bird then "hit" its own
  // perch tree everywhere and was never placed.
  const geometry = mesh.geometry;
  let box = restBounds.get(geometry);
  if (!box) {
    box = new Box3().setFromBufferAttribute(geometry.attributes.position);
    restBounds.set(geometry, box);
  }
  return box;
}

function jointBounds(joints, joint, role) {
  if (!joints.has(joint)) joints.set(joint,{ joint, role, local:new Box3(), box:new Box3(), previous:new Box3(),
    matrix:new Matrix4(),previousMatrix:new Matrix4(),sweep:new Box3() });
  return joints.get(joint).local;
}

// Assemble small bounds in the same joint coordinates that deform the model.
export function attachBodyColliders(model, volumes = []) {
  const joints = new Map(), rig=model.userData.rig;
  const legJoints=new Set();
  for(const leg of rig?.legs??[]) leg.traverse(part=>{if(part.isGroup)legJoints.add(part);});
  const moving=new Set([model,rig?.body,rig?.head,rig?.tail,...(rig?.ears.map(item=>item.ear)??[]),
    ...(rig?.wings?.flatMap(wing=>[wing.folded,wing.spread])??[]),...legJoints]);
  if(!rig) model.traverse(part=>{if(part.isGroup)moving.add(part);});
  for(const {joint,center,radii,tilt,blend} of volumes){
    moving.add(joint);
    const [x,y,z]=radii, c=Math.cos(tilt),s=Math.sin(tilt);
    const radiiInJoint=new Vector3(x,Math.hypot(y*c,z*s),Math.hypot(y*s,z*c)).addScalar(blend*.12);
    const middle=new Vector3(...center);
    jointBounds(joints,joint,legJoints.has(joint)?'foot':'body').union(new Box3(
      middle.clone().sub(radiiInJoint),middle.clone().add(radiiInJoint),
    ));
  }
  model.updateWorldMatrix(true,true);
  let skinnedCount = 0;
  // Foot band of the whole skinned model. A part that lies entirely inside it (toes, claws, hooves
  // exported as their own primitive) is foot only: splitting it again would put a "body" box at
  // foot height, and body boxes may not touch the support a foot stands on (the magpie's perch).
  const skinnedBox = new Box3();
  model.traverse(mesh=>{
    if(!mesh.isSkinnedMesh) return;
    const targetJoint = rig?.body ?? model;
    const relative = new Matrix4().copy(targetJoint.matrixWorld).invert().multiply(mesh.matrixWorld);
    skinnedBox.union(candidate.copy(meshBounds(mesh)).applyMatrix4(relative));
  });
  const footTop = skinnedBox.isEmpty() ? -Infinity
    : skinnedBox.min.y + Math.min((skinnedBox.max.y - skinnedBox.min.y) * 0.28, 0.22);
  model.traverse(mesh=>{
    if(!mesh.isMesh) return;
    if(mesh.isSkinnedMesh){
      skinnedCount++;
      const targetJoint = rig?.body ?? model;
      const relative = new Matrix4().copy(targetJoint.matrixWorld).invert().multiply(mesh.matrixWorld);
      const box = candidate.copy(meshBounds(mesh)).applyMatrix4(relative);
      if(!box.isEmpty() && box.max.y <= footTop){
        const footKey = { __footProxy: true, parent: targetJoint, get visible() { return targetJoint.visible; }, get matrixWorld() { return targetJoint.matrixWorld; } };
        jointBounds(joints, footKey, 'foot').union(new Box3(
          new Vector3(box.min.x * 0.72, box.min.y, box.min.z * 0.78),
          new Vector3(box.max.x * 0.72, box.max.y, box.max.z * 0.78),
        ));
        return;
      }
      if(!box.isEmpty()){
        const h = box.max.y - box.min.y;
        const splitY = box.min.y + Math.min(h * 0.28, 0.22);
        // Lower band acts as the foot/ground-contact volume; upper band as the solid body volume
        const footBox = new Box3(
          new Vector3(box.min.x * 0.72, box.min.y, box.min.z * 0.78),
          new Vector3(box.max.x * 0.72, splitY, box.max.z * 0.78),
        );
        const torsoBox = new Box3(
          new Vector3(box.min.x * 0.84, splitY, box.min.z * 0.86),
          new Vector3(box.max.x * 0.84, box.max.y * 0.94, box.max.z * 0.86),
        );
        const footKey = { __footProxy: true, parent: targetJoint, get visible() { return targetJoint.visible; }, get matrixWorld() { return targetJoint.matrixWorld; } };
        jointBounds(joints, footKey, 'foot').union(footBox);
        jointBounds(joints, targetJoint, 'body').union(torsoBox);
      }
      return;
    }
    let joint=mesh.parent;
    while(joint && !moving.has(joint)) joint=joint.parent;
    if(!joint) return;
    const relative=new Matrix4().copy(joint.matrixWorld).invert().multiply(mesh.matrixWorld);
    jointBounds(joints,joint,legJoints.has(joint)?'foot':'body').union(candidate.copy(meshBounds(mesh)).applyMatrix4(relative));
  });
  const parts=[...joints.values()];
  model.userData.collider={ model, parts, active:[], bounds:new Box3(), sweptBounds:new Box3(), isSkinned: skinnedCount > 0 };
  const animated=[];
  model.traverse(object=>{if(object.isGroup || object.isBone || object===rig?.tongue || object===rig?.throat) animated.push(object);});
  model.userData.poseSnapshot={ objects:animated, values:new Float64Array(animated.length*10) };
}

export function readBody(model) {
  const body=model.userData.collider;
  if(!body) return null;
  body.bounds.makeEmpty(); body.active.length=0;
  model.updateWorldMatrix(true,true);
  for(const part of body.parts){
    let visible=true;
    for(let object=part.joint;object!==model;object=object.parent){
      if(!object.visible){visible=false;break;}
    }
    if(!visible) continue;
    part.matrix.copy(part.joint.matrixWorld);
    part.box.copy(part.local).applyMatrix4(part.matrix);
    body.active.push(part);
    body.bounds.union(part.box);
  }
  return body;
}

export function rememberPose(model) {
  const {objects,values}=model.userData.poseSnapshot;
  const body=model.userData.collider;
  for(const part of body.parts) part.previous.makeEmpty();
  for(const part of body.active) {
    part.previous.copy(part.box); part.previousMatrix.copy(part.matrix);
  }
  for(const [index,part] of objects.entries()){
    const i=index*10;
    part.position.toArray(values,i);
    part.quaternion.toArray(values,i+3);
    part.scale.toArray(values,i+7);
  }
  return objects.map(part=>part.visible);
}

export function restorePose(model, visibility) {
  const {objects,values}=model.userData.poseSnapshot;
  for(const [index,part] of objects.entries()){
    const i=index*10;
    part.position.fromArray(values,i);
    part.quaternion.fromArray(values,i+3);
    part.scale.fromArray(values,i+7);
    part.visible=visibility[index];
  }
}

export function solidMesh(mesh, origin, support) {
  mesh.updateWorldMatrix(true,false);
  const local=meshBounds(mesh), matrix=mesh.matrixWorld;
  const box=local.clone().applyMatrix4(matrix).translate(probe.copy(origin).negate());
  const axes=new Matrix3().setFromMatrix4(new Matrix4().extractRotation(matrix));
  const position=local.getCenter(new Vector3()).applyMatrix4(matrix).sub(origin);
  size.setFromMatrixScale(matrix);
  const half=local.getSize(new Vector3()).multiply(size).multiplyScalar(.5);
  return {box, shape:new OBB(position,half,axes), support};
}

export function solidGroup(group, origin) {
  const box=new Box3().setFromObject(group,true).translate(probe.copy(origin).negate());
  return {box,shape:new OBB().fromBox3(box)};
}

function overlaps(a,b, slack=.010) {
  return a.min.x<b.max.x-slack && a.max.x>b.min.x+slack &&
    a.min.y<b.max.y-slack && a.max.y>b.min.y+slack &&
    a.min.z<b.max.z-slack && a.max.z>b.min.z+slack;
}

function movingBox(part, box, fraction, shift, inset) {
  const matrix=part.matrix;
  if(fraction<1 && !part.previous.isEmpty()){
    for(let i=0;i<16;i++) sampleMatrix.elements[i]=part.previousMatrix.elements[i]*(1-fraction)+matrix.elements[i]*fraction;
  }else sampleMatrix.copy(matrix);
  const e=sampleMatrix.elements;
  axisX.fromArray(e,0); axisY.fromArray(e,4); axisZ.fromArray(e,8);
  sampleMatrix.decompose(probe,quaternion,size);
  transform.makeRotationFromQuaternion(quaternion.normalize());
  box.rotation.setFromMatrix4(transform);
  part.local.getCenter(box.center).applyMatrix4(sampleMatrix);
  if(shift)box.center.add(shift);
  part.local.getSize(size).multiplyScalar(.5);
  const r=box.rotation.elements;
  for(let i=0;i<3;i++){
    probe.fromArray(r,i*3);
    const extent=Math.abs(probe.dot(axisX))*size.x+Math.abs(probe.dot(axisY))*size.y+Math.abs(probe.dot(axisZ))*size.z;
    box.halfSize.setComponent(i,Math.max(.001,extent-inset));
  }
  return box;
}

const collisionFractions=[1], sweptFractions=[1,.65,.32];
const groundProbes=[[0,0],[.68,.68],[-.68,.68],[-.68,-.68],[.68,-.68],[0,.91],[0,-.91]];

export function bodiesOverlap(a,b, translation = null, padding=.012, sweep=false) {
  if(!a || !b) return false;
  candidate.copy(sweep?a.sweptBounds:a.bounds);
  if(translation) candidate.translate(translation);
  if(!overlaps(candidate,b.bounds,padding)) return false;
  for(const part of a.active){
    candidate.copy(sweep?part.sweep:part.box);
    if(translation) candidate.translate(translation);
    for(const other of b.active){
      if(!overlaps(candidate,other.box,padding)) continue;
      movingBox(other,otherShape,1,null,padding/2);
      for(const time of (sweep?sweptFractions:collisionFractions)){
        if(movingBox(part,movingShape,time,translation,padding/2).intersectsOBB(otherShape)) return true;
      }
    }
  }
  return false;
}

export function sweepBody(body) {
  body.sweptBounds.makeEmpty();
  for(const part of body.active) {
    part.sweep.copy(part.box).union(part.previous);
    body.sweptBounds.union(part.sweep);
  }
}

export class IslandCollisions {
  constructor(height) {
    this.height=height;
    this.grid=new Map();
  }

  setSolids(solids) {
    this.grid.clear();
    for(const solid of solids){
      const {box,x,z}=solid;
      for(let j=Math.floor((z+box.min.z)/cell);j<=Math.floor((z+box.max.z)/cell);j++){
        for(let i=Math.floor((x+box.min.x)/cell);i<=Math.floor((x+box.max.x)/cell);i++){
          const key=i+':'+j;
          if(!this.grid.has(key)) this.grid.set(key,[]);
          this.grid.get(key).push(solid);
        }
      }
    }
  }

  solidHit(body, support, sweep=false) {
    const whole=sweep?body.sweptBounds:body.bounds;
    const {min,max}=whole, visited=new Set();
    for(let z=Math.floor(min.z/cell);z<=Math.floor(max.z/cell);z++){
      for(let x=Math.floor(min.x/cell);x<=Math.floor(max.x/cell);x++){
        for(const solid of this.grid.get(x+':'+z)??[]){
          if(visited.has(solid)) continue;
          visited.add(solid);
          const {box,shape,piece,parent}=solid;
          if(!piece.visible || !parent.visible) continue;
          offset.set(-solid.x,-(piece.position.y+(piece===parent?0:parent.position.y)),-solid.z);
          candidate.copy(whole).translate(offset);
          if(!overlaps(candidate,box)) continue;
          for(const part of body.active){
            if(part.role==='foot' && support && solid.support===support) continue;
            candidate.copy(sweep?part.sweep:part.box).translate(offset).expandByScalar(-.014);
            if(candidate.isEmpty() || !overlaps(candidate,box,0)) continue;
            for(const time of (sweep?sweptFractions:collisionFractions)){
              if(movingBox(part,movingShape,time,offset,.014).intersectsOBB(shape)) return solid;
            }
          }
        }
      }
    }
    return null;
  }

  // `trunk` is the height of the belly in the model, given while an animal lies on its legs or sits. The legs
  // are folded away then, so only what is above the belly has to clear the ground.
  groundLift(body, water = false, trunk = null) {
    let lift=0;
    const skinned = !!body.isSkinned;
    for(const {local,matrix,role} of body.active){
      if(trunk!==null && role==='foot') continue;
      const {min,max}=local;
      const y=trunk!==null ? Math.max(min.y,trunk) : skinned
        ? (role==='foot' ? min.y + 0.012 : min.y + (max.y-min.y)*0.12)
        : min.y+(max.y-min.y)*(role==='foot'?.35:.27);
      const tolerance=skinned ? (role==='foot' ? .012 : .025) : (role==='foot'?.092:.075);
      const x=(min.x+max.x)/2,z=(min.z+max.z)/2;
      const dx=(max.x-min.x)*.50,dz=(max.z-min.z)*.50;
      for(const [u,v] of groundProbes){
        probe.set(x+u*dx,y,z+v*dz).applyMatrix4(matrix);
        const ground=this.height(probe.x,probe.z);
        if(!water || ground>=SEA_LEVEL-.014) lift=Math.max(lift,ground-probe.y-tolerance);
      }
    }
    return lift;
  }
}
