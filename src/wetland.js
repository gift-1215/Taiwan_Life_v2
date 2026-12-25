import * as THREE from 'three';
import { getAnimal } from './data.js';
import { primaryPool } from './landscape.js';
import { randomFrom } from './models.js';
import { bodiesOverlap, readBody, rememberPose, restorePose } from './collision.js';
import { poseGlbSpoonbill } from './glb-animals.js';
import { fiddlerCrab, mudskipper, spoonbillModel } from './wetland-models.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const TAU = Math.PI * 2;
const v = (x,y,z) => new THREE.Vector3(x,y,z);
const turn = (from,to,t) => from + Math.atan2(Math.sin(to-from),Math.cos(to-from))*t;
const patchSamples=Array.from({length:16},(_,i)=>i/16);

// Authentic staggered behavior playlists so the flock never moves in robotic unison
// The full entry from the field guide, so the camera can name what it sees.
const observed=(id,key)=>getAnimal(id).behaviors.find(item=>item.key===key)??getAnimal(id).behaviors[0];
const SPOONBILL_PLAYLISTS = [
  [{ key: 'sweep', dur: 11.5 }, { key: 'wade', dur: 6.5 }, { key: 'preen', dur: 7.5 }, { key: 'one-leg', dur: 9.0 }, { key: 'stretch', dur: 4.5 }],
  [{ key: 'one-leg', dur: 9.5 }, { key: 'sleep', dur: 11.0 }, { key: 'stretch', dur: 4.8 }, { key: 'wade', dur: 6.0 }, { key: 'sweep', dur: 10.5 }],
  [{ key: 'wade', dur: 7.0 }, { key: 'sweep', dur: 12.0 }, { key: 'bathe', dur: 7.2 }, { key: 'preen', dur: 8.0 }, { key: 'one-leg', dur: 8.5 }],
  [{ key: 'preen', dur: 8.0 }, { key: 'sweep', dur: 10.0 }, { key: 'wade', dur: 6.2 }, { key: 'sleep', dur: 10.5 }, { key: 'stretch', dur: 4.6 }],
  [{ key: 'bathe', dur: 6.8 }, { key: 'preen', dur: 7.8 }, { key: 'wade', dur: 6.4 }, { key: 'sweep', dur: 11.2 }, { key: 'one-leg', dur: 9.2 }],
  [{ key: 'sleep', dur: 10.2 }, { key: 'stretch', dur: 4.5 }, { key: 'sweep', dur: 11.8 }, { key: 'wade', dur: 6.8 }, { key: 'preen', dur: 7.4 }],
];

export class SpoonbillWetland {
  constructor(area, height, seed, collisions) {
    this.group=new THREE.Group();
    this.group.position.set(area.x,0,area.z);
    this.height=(x,z)=>height(area.x+x,area.z+z);
    const [x,z,rx,rz,water]=primaryPool(area);
    this.water=water;
    this.pool={x,z,rx,rz};
    this.marker=v(area.x+x,water+3,area.z+z);
    const random=randomFrom(seed);
    const shallows=[], flats=[];
    // Sample across the entire open shallow lagoon (r = 0.10..0.88), not just the water's rim.
    for(let i=0;i<600;i++){
      const theta=i*2.39996+random()*.18;
      const r=.10+Math.sqrt(random())*.82;
      const px=x+Math.cos(theta)*rx*r, pz=z+Math.sin(theta)*rz*r;
      const y=this.height(px,pz);
      if(y>water-.31 && y<water-.035) shallows.push(v(px,y,pz));
    }
    for(let i=0;i<500;i++){
      const theta=i*2.39996+random()*.15;
      const r=.84+random()*.64;
      const px=x+Math.cos(theta)*rx*r, pz=z+Math.sin(theta)*rz*r;
      const y=this.height(px,pz);
      if(y>water+.015 && y<water+.24) flats.push(v(px,y,pz));
    }
    // Shuffle shallows so birds spread organically across inner & outer shallow water.
    for(let i=shallows.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));
      [shallows[i],shallows[j]]=[shallows[j],shallows[i]];
    }

    this.birds=[];
    for(let i=0;i<6;i++){
      const bird=spoonbillModel(i);
      bird.id='spoonbill';
      bird.key=`spoonbill:${i}`;
      bird.guest=true;
      bird.behavior=observed('spoonbill','wade');
      bird.model.userData.animal='spoonbill';
      bird.model.userData.subjectKey=bird.key;
      bird.phase=random()*TAU;
      bird.feedPeriod=10.5+random()*5.5;
      bird.wadeRadius=.55+random()*.55;
      bird.wadeSpeed=.32+random()*.18;
      bird.wadeDir=random()<.5?1:-1;
      bird.lag=i*.72+random()*1.15;
      bird.playlist=SPOONBILL_PLAYLISTS[i%SPOONBILL_PLAYLISTS.length];
      bird.playlistTotal=bird.playlist.reduce((sum,item)=>sum+item.dur,0);
      bird.playlistOffset=random()*bird.playlistTotal;
      bird.restLeg=i%2===0?1:-1;
      bird.sleepSide=random()<.5?1:-1;
      bird.wadePos={x:0,z:0,t:0,initialized:false};
      this.group.add(bird.model);

      let place=null;
      for(const minSq of [11.5, 6.2, 3.6]){
        place=shallows.find(p=>{
          if(this.birds.some(other=>other.place.distanceToSquared(p)<minSq)) return false;
          bird.model.position.copy(p);
          bird.model.rotation.y=random()*TAU;
          const skeleton=readBody(bird.model);
          return !collisions?.solidHit(skeleton);
        });
        if(place) break;
      }
      if(!place) { this.group.remove(bird.model); break; }

      // Individualized curved arrival and departure paths with distinct bearings, altitudes, and timing.
      const enterBearing=-.65+(random()-.5)*1.25;
      const exitBearing=1.05+(random()-.5)*1.15;
      const alt=18+random()*13;
      const lateral=(random()-.5)*16;
      const ex=Math.cos(enterBearing), ez=Math.sin(enterBearing);
      const lx=Math.cos(exitBearing), lz=Math.sin(exitBearing);
      const enter=new THREE.CatmullRomCurve3([
        v(place.x+ex*185-ez*lateral, alt+10, place.z+ez*185+ex*lateral),
        v(place.x+ex*72-ez*(lateral*.6+4), alt*.68, place.z+ez*72+ex*(lateral*.6+4)),
        v(place.x+ex*22+ez*(3.5*(i%2?1:-1)), 5.8+random()*2.8, place.z+ez*22-ex*(3.5*(i%2?1:-1))),
        v(place.x+ex*4.8, 1.9+random()*.9, place.z+ez*4.8),
        place.clone(),
      ]);
      const exit=new THREE.CatmullRomCurve3([
        place.clone(),
        v(place.x+lx*5.5, 3.0+random()*1.6, place.z+lz*5.5),
        v(place.x+lx*26+lz*lateral*.35, 8.5+random()*3.5, place.z+lz*26-lx*lateral*.35),
        v(place.x+lx*82+lz*lateral*.7, alt*.85, place.z+lz*82-lx*lateral*.7),
        v(place.x+lx*195+lz*lateral, alt+14, place.z+lz*195-lx*lateral),
      ]);
      bird.model.visible=false;
      const inward=v(x-place.x+(random()-.5)*2.5,0,z-place.z+(random()-.5)*2.5).normalize();
      bird.heading=Math.atan2(inward.x,inward.z);
      this.birds.push({...bird,place,enter,exit,inward});
    }

    // Group mudskippers & fiddler crabs into 3 natural mudflat clusters instead of uniform rings.
    const clusters=[];
    for(const candidate of flats){
      if(clusters.length>=3) break;
      if(clusters.every(c=>c.distanceToSquared(candidate)>14)) clusters.push(candidate);
    }
    this.locals=[];
    let mudIdx=0, crabIdx=0;
    for(let i=0;i<12;i++){
      const crab=i%2===0;
      const animal=crab?fiddlerCrab(crabIdx%2?1:-1):mudskipper();
      const species=crab?'fiddlercrab':'mudskipper';
      const num=crab?crabIdx++:mudIdx++;
      animal.id=species;
      animal.key=`${species}:${num}`;
      animal.guest=true;
      animal.behavior=observed(species,crab?'scuttle':'hop');
      animal.model.userData.animal=species;
      animal.model.userData.subjectKey=animal.key;
      this.group.add(animal.model);

      const local={
        ...animal, crab,
        length: crab ? (.36+random()*.28) : (.44+random()*.38),
        phase: 0,
        period: crab ? (6.5+random()*4.5) : (7.5+random()*5.0),
        clock: 0,
        displayBias: random(),
      };
      const anchor=clusters.length ? clusters[i%clusters.length] : null;
      const ordered=anchor
        ? flats.slice().sort((a,b)=>a.distanceToSquared(anchor)-b.distanceToSquared(anchor))
        : flats;
      const offset=Math.floor(random()*Math.min(ordered.length, 36));
      const yaw=random()*TAU;
      const usable=ordered.some((_,index)=>{
        const place=ordered[(offset+index)%ordered.length];
        if(this.birds.some(bird=>place.distanceToSquared(bird.place)<2.4)) return false;
        if(this.locals.some(other=>other.patch.some(point=>point.distanceToSquared(place)<.88))) return false;
        local.place=place;
        for(let j=0;j<9;j++){
          local.yaw=yaw+j*2.39996;
          const dx=Math.sin(local.yaw)*local.length, dz=Math.cos(local.yaw)*local.length;
          const patch=[place,v(place.x+dx*.5,place.y,place.z+dz*.5),v(place.x+dx,place.y,place.z+dz)];
          if(patch.some(point=>this.height(point.x,point.z)<water+.018 ||
              this.height(point.x,point.z)>water+.26 ||
              this.birds.some(bird=>point.distanceToSquared(bird.place)<2.4) ||
              this.locals.some(other=>other.patch.some(near=>near.distanceToSquared(point)<.88)))) continue;
          const open=patchSamples.every(phase=>{
            this.moveLocal(local,phase*local.period);
            if(!collisions) return true;
            const volume=readBody(local.model);
            return collisions.groundLift(volume)<.032&&!collisions.solidHit(volume);
          });
          if(open){ local.patch=patch; return true; }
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
          if(lift>.038 || collisions.solidHit(body)) return false;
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
      const active=visit && now>=visit.startedAt+bird.lag*460 && now<visit.endsAt;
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
    // Clean 4-phase patrol: move out (0.04..0.34), pause/display (0.34..0.52), move back (0.52..0.82), pause (0.82..1.00)
    const outProgress=smoothstep(cycle,.04,.34);
    const backProgress=smoothstep(cycle,.52,.82);
    const along=(outProgress-backProgress)*length;
    const movingOut=cycle>=.04 && cycle<=.34 ? Math.sin(((cycle-.04)/.30)*Math.PI) : 0;
    const movingBack=cycle>=.52 && cycle<=.82 ? Math.sin(((cycle-.52)/.30)*Math.PI) : 0;
    const moving=clamp(movingOut+movingBack,0,1);

    const x=place.x+Math.sin(yaw)*along;
    const z=place.z+Math.cos(yaw)*along;
    const groundY=this.height(x,z);

    if(crab){
      // Fiddler crabs ALWAYS scuttle sideways (facing perpendicular to patrol line, zero spinning).
      const gait=((outProgress+backProgress)*length/.085)*TAU;
      model.position.set(x,groundY+.012,z);
      model.rotation.y=yaw+Math.PI*.5;
      body.rotation.x=Math.sin(gait*2)*.038*moving;
      body.rotation.z=Math.cos(gait)*.030*moving;
      for(const {leg,toe,side,i} of animal.legs){
        const wave=gait+i*1.35+side*.7;
        leg.rotation.y=Math.sin(wave)*.26*moving;
        toe.rotation.z=side*Math.max(0,Math.cos(wave))*.22*moving;
      }
      // Pause & rhythmically wave the bright major claw
      const paused=1-moving;
      const waving=paused*smoothstep(Math.sin(age*.72+phase*TAU),-.15,.35);
      const clawWave=Math.sin(age*3.1+phase*TAU);
      for(const {arm,jaw,side,big} of animal.arms){
        arm.rotation.x=big ? -.18-.62*waving*(.62+.38*clawWave) : -.12-.10*Math.max(clawWave,0);
        arm.rotation.y=side*(.10+.16*waving);
        jaw.rotation.x=.08+.18*Math.max(0,clawWave)*(big?waving:.6);
      }
      animal.behavior=observed('fiddlercrab',moving>.22?'scuttle':waving>.45?'wave':'rest');
    }else{
      // Mudskippers hop forward with pectoral fins, then gently pivot only when paused between legs.
      const turnToBack=smoothstep(cycle,.38,.49);
      const turnToOut=smoothstep(cycle,.86,.97);
      let heading=yaw;
      if(cycle>=.38 && cycle<.86) heading=yaw+Math.PI*turnToBack;
      else if(cycle>=.86) heading=yaw+Math.PI*(1-turnToOut);

      const hopPhase=((outProgress+backProgress)*3.5)*TAU;
      const hop=Math.max(0,Math.sin(hopPhase))**2*.032*moving;
      model.position.set(x,groundY+.012+hop,z);
      model.rotation.y=heading;

      const stride=Math.sin(hopPhase);
      body.rotation.x=-.085*Math.max(0,stride)*moving;
      animal.tail.rotation.y=.06*Math.sin(age*2.2+phase*TAU)*moving;
      for(const {fin,side} of animal.fins){
        fin.rotation.y=side*stride*.36*moving;
        fin.rotation.z=side*-.18*Math.max(0,stride)*moving;
      }
      // Flare front dorsal fin proudly during pauses
      const paused=1-moving;
      const display=paused*smoothstep(Math.sin(age*.58+animal.displayBias*TAU),.1,.55);
      if(animal.dorsal) animal.dorsal.scale.y=lerp(.55,1.25,display);
      animal.behavior=observed('mudskipper',moving>.22?'hop':display>.5?'display':'rest');
    }
  }

  moveBird(bird,now,age,visit,calm) {
    const {model,phase,place,enter,exit,lag,wadeRadius,wadeSpeed,wadeDir,playlist,playlistTotal,playlistOffset}=bird;
    const startAt=visit.startedAt+lag*460;
    const arriveAt=visit.arrivesAt+lag*220;
    const departAt=visit.departsAt+lag*180;
    const endAt=visit.endsAt;
    const entering=now<arriveAt, departing=now>=departAt;
    const p=entering?clamp((now-startAt)/Math.max(1,arriveAt-startAt),0,1)
      : clamp((now-departAt)/Math.max(1,endAt-departAt),0,1);
    const flight=entering?1-smoothstep(p,.82,1):departing?smoothstep(p,0,.22):0;
    const glide=entering?smoothstep(p,.74,.95)*.72:0;
    const entryYaw=enter.getTangent(1), exitYaw=exit.getTangent(0);
    const standing=smoothstep(now,arriveAt,arriveAt+2200)*(1-smoothstep(now,departAt-2200,departAt));
    const alert=.96*(1-smoothstep(now-(bird.reactedAt??-10_000),0,2100));
    const time=(now-arriveAt)*.001+phase;

    // Select current staggered behavior from the bird's playlist with smooth fade-in/out
    const cycleTime=(((now-arriveAt)*.001+playlistOffset)%playlistTotal+playlistTotal)%playlistTotal;
    let acc=0, current=playlist[0], localT=0;
    for(const item of playlist){
      if(cycleTime<acc+item.dur){ current=item; localT=cycleTime-acc; break; }
      acc+=item.dur;
    }
    const fade=Math.min(1.15, current.dur*.22);
    const env=standing*smoothstep(localT,0,fade)*(1-smoothstep(localT,current.dur-fade,current.dur));
    const activeKey=current.key;
    const isMovingBehavior=activeKey==='wade'||activeKey==='sweep';

    // Periodic upward fish-gulp impulse during sweeping
    const gulpPhase=((localT%4.6)/4.6);
    const gulp=activeKey==='sweep' ? smoothstep(gulpPhase,.74,.80)*(1-smoothstep(gulpPhase,.84,.92))*env : 0;

    let walkingSpeed=0;
    if(entering||departing){
      const path=entering?enter:exit, heading=path.getTangent(p);
      model.position.copy(path.getPoint(p));
      model.rotation.y=Math.atan2(heading.x,heading.z);
      bird.wadePos.initialized=false;
    }else{
      if(!bird.wadePos.initialized){
        bird.wadePos.x=place.x;
        bird.wadePos.z=place.z;
        bird.wadePos.t=0;
        bird.wadePos.initialized=true;
      }
      // Only advance wading position during wade/sweep; stay firmly planted during one-leg, sleep, preen, bathe, stretch
      const moveScale=isMovingBehavior ? (activeKey==='sweep' ? .62 : 1.0)*env*(1-alert) : 0;
      const dt=clamp(age-(bird.lastAge??age),0,.12)*(calm?.58:1);
      bird.lastAge=age;
      if(moveScale>.02){
        bird.wadePos.t+=dt*wadeSpeed*wadeDir*moveScale;
        const wt=bird.wadePos.t;
        const ox=Math.sin(wt)*wadeRadius;
        const oz=Math.sin(wt*2)*.48*wadeRadius;
        const nx=place.x+ox, nz=place.z+oz;
        const ny=this.height(nx,nz);
        if(ny<this.water-.025 && ny>this.water-.52){
          const vx=(nx-bird.wadePos.x)/Math.max(dt,.016);
          const vz=(nz-bird.wadePos.z)/Math.max(dt,.016);
          walkingSpeed=clamp(Math.hypot(vx,vz),0,.65);
          bird.wadePos.x=nx; bird.wadePos.z=nz;
          if(walkingSpeed>.035) bird.heading=turn(bird.heading,Math.atan2(vx,vz),.09);
        }
      }
      const ty=this.height(bird.wadePos.x,bird.wadePos.z);
      model.position.set(bird.wadePos.x,ty+.006,bird.wadePos.z);
      const at=now<arriveAt+2200?entryYaw:exitYaw;
      model.rotation.y=turn(Math.atan2(at.x,at.z),bird.heading,standing);
    }

    if(bird.isGlb){
      poseGlbSpoonbill(model,{
        behavior:activeKey,
        time,
        age,
        flight,
        glide,
        walkSpeed:walkingSpeed,
        alert,
        gulp,
        env,
        calm,
        restLeg:bird.restLeg,
        sleepSide:bird.sleepSide,
        phase,
      });
    }else{
      // Legacy procedural fallback
      const {body,head,jaw,wings,legs,controls}=bird;
      const feeding=activeKey==='sweep'?env*(1-alert):0;
      const swing=Math.sin(time*2.65)*(calm?.58:1);
      body.position.y=.706+.010*Math.sin(time*2.4)*standing;
      body.rotation.x=.065*flight+.14*feeding;
      body.rotation.z=.035*Math.sin(age*2.0+phase)*flight;
      const waterY=this.water-model.position.y-body.position.y;
      const lookAround=Math.sin(time*.85)*(1-feeding)*(1-flight)*.32;
      controls[0].position.set(0,.136,.158);
      controls[1].position.set(swing*.075*feeding, lerp(.325,-.06,feeding), lerp(.265,.42,feeding)+flight*.195);
      controls[2].position.set(swing*.145*feeding, lerp(.468,waterY+.135,feeding)-flight*.285, .325+.34*feeding+.39*flight);
      head.position.set(swing*.195*feeding, lerp(.465,waterY+.042,feeding)-.345*flight+.065*gulp, .425+.39*feeding+.56*flight);
      head.rotation.set(.42*feeding+.04*flight-.38*gulp, swing*.44*feeding+lookAround, 0);
      jaw.rotation.x=.085*feeding+.12*gulp;
      const flap=Math.sin(age*(calm?7.5:11.8)-phase);
      for(const {wing,wrist,side} of wings){
        const spread=clamp(flight+alert*.14,0,1);
        wing.rotation.y=side*lerp(1.38,.06,spread);
        wing.rotation.x=lerp(.71,-.01,spread);
        wing.rotation.z=side*lerp(-.04,.072+flap*(1-glide)*.55,spread);
        wrist.rotation.y=side*lerp(.92,.16,spread);
        wrist.rotation.z=side*lerp(-.03,-.22*flap,spread);
      }
      const stepAmp=clamp(walkingSpeed*2.2,0,1)*standing;
      const stride=time*2.5;
      for(const {leg,shin,foot,side} of legs){
        const cycle=stride+(side===1?Math.PI:0), lift=Math.max(0,Math.sin(cycle))*stepAmp;
        leg.rotation.x=lerp(-Math.cos(cycle)*stepAmp*.24,1.05,flight);
        shin.rotation.x=lerp(.38*lift,.44,flight);
        foot.rotation.x=lerp(-leg.rotation.x-shin.rotation.x,.19,flight);
      }
    }
    bird.behavior=observed('spoonbill',flight>.25?'fly':env>.35?activeKey:'wade');
    return flight;
  }
}
