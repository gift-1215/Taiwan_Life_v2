import * as THREE from 'three';
import { primaryPool } from './landscape.js';
import { randomFrom } from './models.js';
import { bodiesOverlap, readBody, rememberPose, restorePose } from './collision.js';
import { fiddlerCrab, mudskipper, spoonbillModel } from './wetland-models.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const TAU = Math.PI * 2;
const v = (x,y,z) => new THREE.Vector3(x,y,z);
const turn = (from,to,t) => from + Math.atan2(Math.sin(to-from),Math.cos(to-from))*t;
const patchSamples=Array.from({length:24},(_,i)=>i/24);

export class SpoonbillWetland {
  constructor(area, height, seed, collisions) {
    this.group=new THREE.Group();
    this.group.position.set(area.x,0,area.z);
    this.height=(x,z)=>height(area.x+x,area.z+z);
    const [x,z,rx,rz,water]=primaryPool(area);
    this.water=water;
    this.marker=v(area.x+x,water+3,area.z+z);
    const random=randomFrom(seed);
    const shallows=[], flats=[];
    for(let i=0;i<420;i++){
      const theta=i*2.39996,r=.69+random()*.69;
      const px=x+Math.cos(theta)*rx*r,pz=z+Math.sin(theta)*rz*r;
      const y=this.height(px,pz);
      if(y>-.08 && y<water-.035 && r>.76) shallows.push(v(px,y,pz));
      if(y>water+.019 && y<water+.225 && r>1) flats.push(v(px,y,pz));
    }
    this.birds=[];
    for(let i=0;i<6;i++){
      const bird=spoonbillModel(), lag=i*.83, row=Math.floor(i/2);
      bird.phase=random()*TAU;
      this.group.add(bird.model);
      const place=shallows.find(p=>{
        if(this.birds.some(other=>other.place.distanceToSquared(p)<6.7)) return false;
        const inward=v(x-p.x,0,z-p.z).normalize();
        bird.model.position.copy(p).addScaledVector(inward,.36);
        bird.model.rotation.y=Math.atan2(inward.x,inward.z);
        const skeleton=readBody(bird.model);
        return !collisions?.solidHit(skeleton);
      });
      if(!place) { this.group.remove(bird.model); break; }
      const side=(i%2?1:-1)*(1.3+row*2.2), altitude=row*.76;
      const enter=new THREE.CatmullRomCurve3([v(218+side,25+altitude,-139-lag*3),v(70+side,14+altitude,-40-lag*2),
        v(22+side,7+altitude,-10-lag),v(place.x+3.8,2.72+altitude*.36,place.z-3.8),place]);
      const exit=new THREE.CatmullRomCurve3([place,v(place.x-3.4,4.1+altitude*.5,place.z+7.4),v(11+side,9+altitude,29+lag*2),
        v(70+side,21+altitude,61+lag*3),v(235+side,30+altitude,132+lag*3)]);
      bird.model.visible=false;
      const inward=v(x-place.x,0,z-place.z).normalize();
      this.birds.push({...bird,place,enter,exit,lag,inward});
    }
    this.locals=[];
    for(let i=0;i<12;i++){
      const crab=i%3===0;
      const animal=crab?fiddlerCrab(i%2?1:-1):mudskipper();
      this.group.add(animal.model);
      const local={...animal,crab,length:.37+random()*.22,phase:0,period:5+random()*5,clock:0};
      const offset=Math.floor(random()*flats.length), yaw=random()*TAU;
      const usable=flats.some((_,index)=>{
        const place=flats[(offset+index)%flats.length];
        if(this.birds.some(bird=>place.distanceToSquared(bird.place)<2.2)) return false;
        if(this.locals.some(other=>other.patch.some(point=>point.distanceToSquared(place)<1.35))) return false;
        local.place=place;
        for(let j=0;j<9;j++){
          local.yaw=yaw+j*2.39996;
          const dx=Math.sin(local.yaw)*local.length,dz=Math.cos(local.yaw)*local.length;
          const patch=[place,v(place.x+dx*.5,place.y,place.z+dz*.5),v(place.x+dx,place.y,place.z+dz)];
          if(patch.some(point=>this.height(point.x,point.z)<water+.024 ||
              this.birds.some(bird=>point.distanceToSquared(bird.place)<2.2) ||
              this.locals.some(other=>other.patch.some(near=>near.distanceToSquared(point)<1.35)))) continue;
          const open=patchSamples.every(phase=>{
            this.moveLocal(local,phase*local.period);
            if(!collisions) return true;
            const volume=readBody(local.model);
            return collisions.groundLift(volume)<.028&&!collisions.solidHit(volume);
          });
          if(open){local.patch=patch;return true;}
        }
        return false;
      });
      if(!usable){ this.group.remove(animal.model); break; }
      local.phase=random();
      this.moveLocal(local,0);
      this.locals.push(local);
    }
    this.actors=[...this.birds,...this.locals];
  }

  react(ray, now) {
    const bird=this.birds.find(item=>item.model.visible && ray.intersectObject(item.model,true).length);
    if(bird) bird.reactedAt=now;
    return !!bird;
  }

  update(now, age, visit, calm, collisions, residents, emerged = true) {
    this.group.visible=emerged;
    const delta=clamp(age-(this.lastAge??age),0,.14)*(calm?.51:1);
    this.lastAge=age;
    if(!emerged) return;
    const occupied=new Map(residents);
    for(const animal of this.actors) if(animal.model.visible)
      occupied.set(animal,readBody(animal.model));
    const fit=(animal,previous,rise)=>{
      const {model}=animal;
      const isClear=()=>{
        let body=readBody(model);
        if(collisions){
          let lift=collisions.groundLift(body);
          if(animal.patch && lift>.026 && lift<.07){
            model.position.y+=lift;
            body=readBody(model);
            lift=collisions.groundLift(body);
          }
          if(lift>.035 || collisions.solidHit(body)) return false;
        }
        for(const [other,volume] of occupied) if(other!==animal&&bodiesOverlap(body,volume)) return false;
        occupied.set(animal,body);
        return true;
      };
      if(!model.visible){occupied.delete(animal);return false;}
      if(isClear()) return true;
      if(rise){
        const y=model.position.y;
        for(const lift of [.32,.68,1.2,1.85]){
          model.position.y=y+lift;
          if(isClear()) return true;
        }
      }
      restorePose(model,previous);
      // A blocked local pauses in its last pose. It stays part of the mudflat scene.
      if(model.visible) occupied.set(animal,readBody(model));
      else occupied.delete(animal);
      return false;
    };
    for(const local of this.locals){
      const previous=rememberPose(local.model);
      const next=local.clock+delta*(local.direction??1);
      this.moveLocal(local,next);
      if(fit(local,previous,false)) local.clock=next;
      else local.direction=-(local.direction??1);
    }
    for(const bird of this.birds){
      const previous=rememberPose(bird.model);
      const active=visit && now>=visit.startedAt+bird.lag*440 && now<visit.endsAt;
      bird.model.visible=!!active;
      if(!active){occupied.delete(bird);continue;}
      const air=this.moveBird(bird,now,age,visit,calm);
      fit(bird,previous,air>.28);
      if(bird.model.visible) bird.neckSurface();
    }
  }

  moveLocal(animal,age) {
    const {model,body,crab,phase,period,place,yaw,length}=animal;
    const cycle=((age/period+phase)%1+1)%1;
    const outward=smoothstep(cycle,.07,.37), home=smoothstep(cycle,.56,.86);
    const along=(outward-home)*length;
    const strides=.10, gait=((outward+home)*length/strides)*TAU;
    const moving=(Math.sin(outward*Math.PI)+Math.sin(home*Math.PI))*.95*clamp(length/.33,0,1);
    let x=place.x+Math.sin(yaw)*along,z=place.z+Math.cos(yaw)*along;
    // Mudskippers turn on the move: they crutch round a short arc on their pectoral fins
    // instead of spinning in place, curling the tail toward the inside of the turn.
    const away=smoothstep(cycle,.37,.55), back=smoothstep(cycle,.86,1);
    const turning=crab?0:Math.sin(away*Math.PI)+Math.sin(back*Math.PI);
    if(!crab){
      const side=phase<.5?1:-1, radius=.075*model.scale.x;
      const across=back>0 ? radius*(1+Math.cos(Math.PI*back)) : radius*(1-Math.cos(Math.PI*away));
      const lateral=side*across, bulge=radius*(Math.sin(Math.PI*away)-Math.sin(Math.PI*back));
      x+=Math.cos(yaw)*lateral+Math.sin(yaw)*bulge; z+=-Math.sin(yaw)*lateral+Math.cos(yaw)*bulge;
      animal.turnSide=side;
    }
    const stepping=crab?moving:Math.max(moving,turning*.8);
    const hop=crab?0:Math.max(0,Math.sin(gait+cycle*40*turning))**2*.038*stepping;
    model.position.set(x,this.height(x,z)+.014+hop,z);
    model.rotation.y=yaw+(crab?Math.PI*.5:
      (animal.turnSide??1)*Math.PI*(away+back));
    if(crab){
      body.rotation.x=Math.sin(gait*2)*.049*moving;
      for(const {leg,toe,side,i} of animal.legs){
        const wave=gait+i*Math.PI+side*.67;
        leg.rotation.y=Math.sin(wave)*.30*moving;
        toe.rotation.z=side*Math.max(0,Math.cos(wave))*.26*moving;
      }
      const wave=Math.sin(age*2.5+phase*TAU), display=smoothstep(Math.sin(age*.64+phase*7),.77,.95);
      for(const {arm,jaw,side,big} of animal.arms){
        arm.rotation.x=big?-.74*display*(.72+.28*wave):-.14-.17*Math.max(wave,0);
        arm.rotation.y=side*(.12+.12*display);
        jaw.rotation.x=.09+.21*Math.max(0,wave)*(big?display:1);
      }
    }else{
      // Crutching: both pectoral fins push together and vault the front half forward while the
      // rear of the body and the tail stay fairly straight; while turning the tail curls inward.
      const crutch=gait+cycle*40*turning;
      body.rotation.x=-.092*Math.max(0,Math.sin(crutch))*stepping;
      animal.tail.rotation.y=.05*Math.sin(age*2)-(animal.turnSide??1)*.62*turning;
      for(const {fin,side} of animal.fins){
        const stroke=Math.sin(crutch);
        fin.rotation.y=side*stroke*.39*stepping;
        fin.rotation.z=side*-.20*Math.max(0,stroke)*stepping;
      }
    }
  }

  moveBird(bird,now,age,visit,calm) {
    const {model,body,head,jaw,wings,legs,controls,phase,place,inward,enter,exit,lag}=bird;
    const entering=now<visit.arrivesAt, departing=now>=visit.departsAt;
    const p=entering?clamp((now-visit.startedAt-lag*440)/(visit.arrivesAt-visit.startedAt-lag*440),0,1)
      : clamp((now-visit.departsAt)/(visit.endsAt-visit.departsAt),0,1);
    const flight=entering?1-smoothstep(p,.80,1):departing?smoothstep(p,0,.24):0;
    const entryYaw=enter.getTangent(1), exitYaw=exit.getTangent(0);
    const standing=smoothstep(now,visit.arrivesAt,visit.arrivesAt+2300)*(1-smoothstep(now,visit.departsAt-2400,visit.departsAt));
    const alert=.96*(1-smoothstep(now-(bird.reactedAt??-10_000),0,1950));
    const time=(now-visit.arrivesAt)*.001+phase;
    const feedEnvelope=smoothstep((time+100)%9,.32,1.85)*(1-smoothstep((time+100)%9,6.15,7.51));
    const feeding=standing*(1-alert)*feedEnvelope;
    const swing=Math.sin(time*3.18)*(calm?.61:1);
    const gulp=smoothstep((time+100)%9,6.10,6.57)*(1-smoothstep((time+100)%9,6.74,7.36))*standing;
    const direction=Math.atan2(inward.x,inward.z);
    const walking=standing*(.5-.5*Math.cos(time*.91));
    if(entering||departing){
      const path=entering?enter:exit, heading=path.getTangent(p);
      model.position.copy(path.getPoint(p));
      model.rotation.y=Math.atan2(heading.x,heading.z);
    }else{
      const x=place.x+inward.x*.51*walking,z=place.z+inward.z*.51*walking;
      model.position.set(x,this.height(x,z)+.006,z);
      const at=now<visit.arrivesAt+2300?entryYaw:exitYaw;
      model.rotation.y=turn(Math.atan2(at.x,at.z),direction,standing);
    }
    body.position.y=.706+.013*Math.sin(time*3)*standing;
    body.rotation.x=.076*flight+.066*feeding;
    body.rotation.z=.043*Math.sin(age*2.2+phase)*flight;
    const low=this.water-model.position.y-body.position.y+.080;
    controls[0].position.set(0,.138,.155);
    controls[1].position.set(swing*.095*feeding,lerp(.318,-.121,feeding),lerp(.277,.433,feeding)+flight*.195);
    controls[2].position.set(swing*.161*feeding,lerp(.474,low+.150,feeding)-flight*.293,.338+.32*feeding+.39*flight);
    head.position.set(swing*.203*feeding,lerp(.467,low+.056,feeding)-.354*flight+.055*gulp,.438+.357*feeding+.56*flight);
    head.rotation.set(.23*feeding+.043*flight-.36*gulp,swing*.51*feeding,0);
    jaw.rotation.x=.101*feeding+.112*gulp;

    const flap=Math.sin(age*(calm?8:12.6)-phase), glide=entering?smoothstep(p,.79,.96)*.62:0;
    for(const {wing,wrist,side} of wings){
      const spread=clamp(flight+alert*.14,0,1);
      wing.rotation.y=side*lerp(1.38,.06,spread);
      wing.rotation.x=lerp(.71,-.01,spread);
      wing.rotation.z=side*lerp(-.04,.072+flap*(1-glide)*.57,spread);
      wrist.rotation.y=side*lerp(.92,.16,spread);
      wrist.rotation.z=side*lerp(-.03,-.24*flap,spread);
    }
    const step=Math.sin(time*.91)*standing, stride=time*2.9;
    for(const {leg,shin,foot,side} of legs){
      const cycle=stride+(side===1?Math.PI:0), lift=Math.max(0,Math.sin(cycle))*Math.abs(step);
      leg.rotation.x=lerp(-Math.cos(cycle)*step*.22,1.05,flight);
      shin.rotation.x=lerp(.36*lift,.44,flight);
      foot.rotation.x=lerp(-leg.rotation.x-shin.rotation.x,.19,flight);
    }
    return flight;
  }
}
