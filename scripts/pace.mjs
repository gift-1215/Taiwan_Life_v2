import { HABITATS, getAnimal } from '../src/data.js';
import { advance, advanceFieldHearts, clearLitter, collectFieldHeart, FIELD_HEART_MS,
  inviteMigration, inviteSpoonbills, lagoonOffer, newGame, nextHabitat, rates,
  restoreHabitat, restoreLagoon, schedulePhoto, suggestedUpgrade, upgrade } from '../src/game.js';
import { formatAmount } from '../src/amount.js';

const HOUR=3_600_000, DAY=24*HOUR, SESSION=2*HOUR, SAMPLE=5_000;
const image='data:image/jpeg;base64,AAAA';
const ids=[...HABITATS.map(area=>area.id),'spoonbill-lagoon'];

function seeded(seed){
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/0x1_0000_0000;
  };
}

function sessionPlan(seed,pressRate){
  const random=seeded(seed), state=newGame(0), times={foothill:0};
  restoreHabitat(state,'foothill',0);
  const tallies={field:0n,prints:0n,migrationHearts:0n,online:0n,offline:0n,litter:0n,migrationEnergy:0n};
  const passedHearts=new Map(), seenLitter=new WeakSet();
  let photoAt=70_000, visitAt=0, playerActionAt=0;
  for(let day=0; day<360 && Object.keys(times).length<ids.length; day++){
    const start=day*DAY;
    const off=advance(state,start,random);
    tallies.offline+=off.energy-(off.passage?.energy??0n);
    tallies.prints+=off.printed?.reward??0n;
    tallies.migrationEnergy+=off.passage?.energy??0n;
    tallies.migrationHearts+=off.passage?.hearts??0n;
    state.fieldHearts={};
    for(let now=start;now<=start+SESSION;now+=SAMPLE){
      const result=advance(state,now,random);
      tallies.online+=result.energy-(result.passage?.energy??0n);
      tallies.prints+=result.printed?.reward??0n;
      tallies.migrationEnergy+=result.passage?.energy??0n;
      tallies.migrationHearts+=result.passage?.hearts??0n;
      tallies.field+=advanceFieldHearts(state,now,random);
      for(const [key,heart] of Object.entries(state.fieldHearts)){
        if(heart.opensAt>now || now>=heart.opensAt+FIELD_HEART_MS || passedHearts.get(key)===heart.opensAt) continue;
        passedHearts.set(key,heart.opensAt);
        if(random()<pressRate) tallies.field+=collectFieldHeart(state,key,now);
      }
      for(const item of state.litter){
        if(seenLitter.has(item)) continue;
        seenLitter.add(item);
        if(random()<.62) tallies.litter+=clearLitter(state,item.id);
      }
      if(state.bottle && now%45_000===0) inviteMigration(state,now,random);
      if(now>=photoAt && !state.printing){
        const areas=HABITATS.filter(area=>state.habitats[area.id]);
        const area=areas[Math.floor(random()*areas.length)];
        const behaviors=getAnimal(area.animal).behaviors;
        let roll=random()*behaviors.reduce((sum,behavior)=>sum+[0,15,5,1][behavior.stars],0);
        const behavior=behaviors.find(item=>(roll-=[0,15,5,1][item.stars])<0);
        schedulePhoto(state,area.animal,behavior.key,image,now);
        photoAt=now+720_000+Math.floor(random()*360_000);
      }
      if(state.lagoon && now>=visitAt){
        inviteSpoonbills(state,now);
        visitAt=now+900_000+Math.floor(random()*420_000);
      }
      if(now<playerActionAt) continue;
      const next=nextHabitat(state);
      if(next?.canRestore){
        restoreHabitat(state,next.habitat.id,now);
        times[next.habitat.id]=now;
      } else if(!state.lagoon&&lagoonOffer(state,now)?.canRestore){
        restoreLagoon(state,now);
        times['spoonbill-lagoon']=now;
      } else {
        const selection=suggestedUpgrade(state,next);
        if(selection?.quote.canUpgrade) upgrade(state,selection.area.id,selection.type);
      }
      playerActionAt=now+(now<180_000?SAMPLE:15_000);
      if(Object.keys(times).length===ids.length) return {times,tallies,rate:rates(state).energy};
    }
  }
  return {times,tallies,rate:rates(state).energy};
}

const count=Math.max(1,Math.min(30,Number(process.argv[2])||9));
const runs=Array.from({length:count},(_,i)=>sessionPlan(19281+i*2417,.22+.47*(i/Math.max(1,count-1))));
const time=value=>value==null?'—':value<DAY
  ? `${(value/60_000).toFixed(1)} 分鐘` : `第 ${1+Math.floor(value/DAY)} 天，當天 ${Math.round(value%DAY/60_000)} 分鐘`;
for(const id of ids){
  const ordered=runs.map(({times})=>times[id]??Infinity).sort((a,b)=>a-b);
  const summary=[ordered[0],ordered[Math.floor(ordered.length/2)],ordered.at(-1)].map(n=>time(Number.isFinite(n)?n:null));
  console.log(`${id.padEnd(17)} ${summary.join(' | ')}`);
}
for(const run of runs){
  console.log(Object.fromEntries(Object.entries(run.tallies).map(([key,value])=>[key,formatAmount(value)])));
}
