import { ANIMALS, HABITATS, LAGOON_ANIMALS, LITTER, SPOONBILL_LAGOON, getAnimal, getAnimalHabitat, getHabitat, getLitter } from './data.js';
import { whole, UNIT } from './amount.js';

export const SAVE_KEY = 'taiwan-life-save-v2';
export const OFFLINE_LIMIT_MS = 8 * 60 * 60 * 1000;
export const MAX_ANIMAL_LEVEL = 25;
export const ANIMAL_MILESTONES = [6, 12, 18, 24];
export const HABITAT_MILESTONES = [10, 50, 100];
export const ISLAND_DAY_MS = 12 * 60_000;
export const FIELD_HEART_MS = 7_000;
export const FIELD_HEART_INTERVAL_MS = 30_000;
export const PHOTO_PRINT_MS = 24_000;
export const MIGRATION_MS = 18_000;
export const SPOONBILL_APPROACH_MS = 14_000;
export const SPOONBILL_STAY_MS = 110_000;
export const SPOONBILL_EXIT_MS = 13_000;
export const SPOONBILL_COOLDOWN_MS = 360_000;
export const SPOONBILL_BONUS = 25;
export const MAX_STARS = ANIMALS.reduce((sum, animal) => sum + animal.behaviors.reduce((total, behavior) => total + behavior.stars, 0), 0);
const PHOTO_SLOTS = ANIMALS.reduce((sum, animal) => sum + animal.behaviors.length, 0);

// Calibrated dual-exponential idle economy (~90 days @ 2h active + 8h offline cap to deep-water).
// Base production scale, previous habitat required level, and restoration price in whole life-force.
const HABITAT_ECONOMY = {
  foothill: [1n, 0, 0n],
  'rain-tree': [6n, 10, 800n],
  'rain-pool': [42n, 18, 420_000n],
  dune: [320n, 26, 120_000_000n],
  'log-valley': [2_600n, 34, 32_000_000_000n],
  'fern-ridge': [22_000n, 42, 7_500_000_000_000n],
  ridge: [190_000n, 50, 1_800_000_000_000_000n],
  'cloud-forest': [1_700_000n, 58, 420_000_000_000_000_000n],
  'spring-creek': [16_000_000n, 66, 95_000_000_000_000_000_000n],
  'turtle-shore': [150_000_000n, 74, 12_000_000_000_000_000_000_000n],
  'deep-water': [1_500_000_000n, 82, 450_000_000_000_000_000_000_000n],
};
const LEGACY_V1_SCALES = {
  foothill: 1n, 'rain-tree': 7n, 'rain-pool': 19n, dune: 44n, 'log-valley': 98n,
  'fern-ridge': 210n, ridge: 420n, 'cloud-forest': 850n, 'spring-creek': 1500n,
  'turtle-shore': 2700n, 'deep-water': 4700n,
};
const EARLIER_HABITAT_WEIGHTS = [100n, 65n, 48n, 38n, 31n, 25n, 20n, 16n, 13n, 11n, 9n];
const OBSERVATION_ROUND_MS = FIELD_HEART_INTERVAL_MS + FIELD_HEART_MS;
const LITTER_SLOTS = 3;
const legacyOrder = ['foothill','rain-tree','spring-creek','rain-pool','dune','log-valley','fern-ridge','ridge','cloud-forest','turtle-shore','deep-water'];
const SAFE_IMAGE = /^data:image\/(?:jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

function curve(early, middle = early) {
  let numerator = 1n, divisor = 1n;
  const table = Array.from({ length: 100 }, (_, index) => {
    if (index) {
      numerator *= BigInt(index < 10 ? early : middle);
      divisor *= 100n;
    }
    return [numerator, divisor];
  });
  table.tailRate = BigInt(middle);
  return table;
}

function powBig(base, exp) {
  let result = 1n, factor = base, e = exp;
  while (e > 0n) {
    if (e & 1n) result *= factor;
    factor *= factor;
    e >>= 1n;
  }
  return result;
}

// Dual-exponential curves: cost grows faster than income (1.21 vs 1.08),
// so every level produces strictly larger absolute gains while pacing naturally to ~3 months.
const habitatProduction = curve(108);
const habitatPricing = curve(117, 121);
const wildlifeProduction = curve(110);
const observationProduction = curve(112);
const wildlifePricing = curve(155);
const displayLevel = level => level <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(level) : level;

export function newGame(timestamp = Date.now()) {
  return {
    version: 2, economyRevision: 2, energy: 0n, energyFraction: 0n, hearts: 0n, lastTick: timestamp,
    habitats: {}, photos: {}, unreadPhotos: [], printing: null, litter: [], nextLitterAt: 0, lastLitterStyle: null,
    fieldHearts: {}, bottle: null, nextBottleAt: 0, migration: null, lagoon: null,
    settings: { sound: false, reducedMotion: false },
  };
}

export function islandTime(timestamp, restoredAt) {
  if (restoredAt == null) return 'day';
  const elapsed = Math.max(0, timestamp - restoredAt) % ISLAND_DAY_MS;
  if (elapsed < 330_000) return 'day';
  if (elapsed < 450_000) return 'dusk';
  return elapsed < 675_000 ? 'night' : 'dawn';
}

function islandTier(state) {
  const missing=HABITATS.findIndex(area=>!state.habitats[area.id]);
  return Math.max(0,(missing<0?HABITATS.length:missing)-1);
}

function islandScale(state,habitat) {
  const latest=islandTier(state), tier=Math.min(HABITATS.indexOf(habitat),latest);
  const base=HABITAT_ECONOMY[HABITATS[tier].id][0];
  const supported=HABITAT_ECONOMY[HABITATS[latest].id][0]*EARLIER_HABITAT_WEIGHTS[latest-tier]/100n;
  return base>supported?base:supported;
}

function grow(base, table, level) {
  const current = BigInt(level);
  if (current <= 100n) {
    const [numerator, divisor] = table[Number(current - 1n)];
    return base * numerator / divisor;
  }
  // True compounding continues smoothly past Lv.100 without polynomial collapse.
  const [numerator, divisor] = table[99];
  const extra = current - 100n;
  const tailNum = powBig(table.tailRate, extra);
  const tailDen = powBig(100n, extra);
  return base * numerator * tailNum / (divisor * tailDen);
}

export function residentCount(level) {
  return level ? 1 + ANIMAL_MILESTONES.filter(milestone => level >= milestone).length : 0;
}

export function terrainStage(level) {
  return HABITAT_MILESTONES.filter(milestone => level >= milestone).length;
}

export function starTotal(state) {
  return Object.values(state.photos).reduce((total, photo) => total + photo.stars, 0);
}

export function collectionMultiplier(state) {
  return 100 + Math.floor(starTotal(state) / 3) * 10;
}

export function habitatRates(habitat, entry, state) {
  if (!entry) return { energy: 0n, heartYield: 0n, wildlifeEnergy: 0n };
  const scale = state ? islandScale(state, habitat) : HABITAT_ECONOMY[habitat.id][0];
  const count = BigInt(residentCount(entry.animalLevel));
  const heartYield = grow(5000n, observationProduction, entry.animalLevel) * scale;
  const restoration = entry.level >= 100 ? 300n : entry.level >= 50 ? 190n : entry.level >= 10 ? 135n : 100n;
  const terrain = grow(4000n, habitatProduction, entry.level) * scale * restoration / 100n;
  const wildlife = grow(1000n, wildlifeProduction, entry.animalLevel) * (2n ** (count - 1n));
  const energy = terrain * wildlife / 1000n;
  return { energy, heartYield, wildlifeEnergy: energy - terrain };
}

const visitorMultiplier=(state,timestamp)=>BigInt(spoonbillsFeeding(state,timestamp)?100+SPOONBILL_BONUS:100);

export function rates(state, timestamp = state.lastTick) {
  let energy=0n, heartRound=0n;
  for (const area of HABITATS) {
    const entry=state.habitats[area.id];
    if(!entry) continue;
    const rate=habitatRates(area,entry,state);
    energy+=rate.energy;
    heartRound+=rate.heartYield*BigInt(residentCount(entry.animalLevel));
  }
  const visitors=visitorMultiplier(state,timestamp);
  return {energy:energy*BigInt(collectionMultiplier(state))*visitors/10_000n,heartRound:heartRound*visitors/100n};
}

export function lagoonOffer(state, timestamp = state.lastTick) {
  if (!state.habitats['rain-pool']) return null;
  const cost = whole(350_000);
  const lagoon = state.lagoon;
  const visit = lagoon?.visit;
  return {
    cost, canRestore: !lagoon && state.energy >= cost,
    canInvite: !!lagoon && timestamp >= lagoon.nextVisitAt,
    phase: !visit ? 'waiting' : timestamp < visit.arrivesAt ? 'approaching'
      : timestamp < visit.departsAt ? 'feeding' : timestamp < visit.endsAt ? 'leaving' : 'waiting',
    waitMs: Math.max(0, (lagoon?.nextVisitAt ?? timestamp) - timestamp),
  };
}

export function restoreLagoon(state, timestamp = Date.now()) {
  const offer = lagoonOffer(state, timestamp);
  if (!offer?.canRestore) return false;
  state.energy -= offer.cost;
  state.lagoon = { restoredAt: timestamp, nextVisitAt: timestamp, visit: null };
  return true;
}

export function inviteSpoonbills(state, timestamp = Date.now()) {
  if (!lagoonOffer(state, timestamp)?.canInvite) return false;
  const arrivesAt = timestamp + SPOONBILL_APPROACH_MS;
  const departsAt = arrivesAt + SPOONBILL_STAY_MS;
  const endsAt = departsAt + SPOONBILL_EXIT_MS;
  state.lagoon.visit = { startedAt: timestamp, arrivesAt, departsAt, endsAt };
  state.lagoon.nextVisitAt = endsAt + SPOONBILL_COOLDOWN_MS;
  return true;
}

function spoonbillsFeeding(state, timestamp) {
  const visit = state.lagoon?.visit;
  return !!visit && timestamp >= visit.arrivesAt && timestamp < visit.departsAt;
}

export function nextHabitat(state) {
  const index = HABITATS.findIndex(area => !state.habitats[area.id]);
  if (index < 0) return null;
  const habitat = HABITATS[index];
  const previous = HABITATS[index - 1];
  const [,requiredLevel,price]=HABITAT_ECONOMY[habitat.id];
  const level = state.habitats[previous?.id]?.level ?? 0;
  const cost = whole(price);
  return { habitat, previous, requiredLevel, level, cost, canRestore: level >= requiredLevel && state.energy >= cost };
}

export function suggestedUpgrade(state, next = nextHabitat(state)) {
  if (next?.canRestore) return null;
  const income=rates(state).energy;
  const remaining=next?next.cost-state.energy:0n;
  let best=null, animal=null;
  for(const area of HABITATS){
    const entry=state.habitats[area.id];
    if(!entry) continue;
    const wildlife=upgradeQuote(state,area.id,'animal');
    if(wildlife.canUpgrade && (!animal || wildlife.yield.energy * animal.quote.cost > animal.quote.yield.energy * wildlife.cost)){
      animal={area,type:'animal',quote:wildlife};
    }
    const terrain=upgradeQuote(state,area.id,'habitat');
    const paysBack=!next || remaining*terrain.yield.energy>terrain.cost*income;
    if(terrain.canUpgrade && paysBack && (!best || terrain.yield.energy * best.quote.cost > best.quote.yield.energy * terrain.cost)){
      best={area,type:'habitat',quote:terrain};
    }
  }
  const gate=next?.previous && next.level<next.requiredLevel ? {
    area:next.previous,type:'habitat',quote:upgradeQuote(state,next.previous.id,'habitat'),
  } : null;
  return animal ?? (gate?.quote.canUpgrade?gate:null) ?? best ?? gate;
}

export function restoreHabitat(state, id, timestamp = Date.now()) {
  const next = nextHabitat(state);
  if (next?.habitat.id !== id || !next.canRestore) return null;
  state.energy -= next.cost;
  state.habitats[id] = { level: 1, animalLevel: 1, restoredAt: timestamp };
  if (!state.nextLitterAt) state.nextLitterAt = timestamp + 65_000;
  if (id === 'cloud-forest') state.nextBottleAt = timestamp + 65_000;
  return next.habitat;
}

export function upgradeYield(state, habitat, type, from, to) {
  const key = type === 'habitat' ? 'level' : 'animalLevel';
  const entry = state.habitats[habitat.id];
  const before = habitatRates(habitat,{...entry,[key]:from},state);
  const after = habitatRates(habitat,{...entry,[key]:to},state);
  const multiplier = visitorMultiplier(state,state.lastTick);
  const energy = (after.energy - before.energy) * BigInt(collectionMultiplier(state)) * multiplier / 10_000n;
  const beforeRound=before.heartYield*BigInt(residentCount(type==='animal'?from:entry.animalLevel));
  const afterRound=after.heartYield*BigInt(residentCount(type==='animal'?to:entry.animalLevel));
  const hearts = (afterRound-beforeRound)*multiplier/100n;
  const percentage = (value, base) => base > 0n ? Number(value * 10_000n / base) / 100 : 0;
  return { energy, hearts, energyPercent: percentage(after.energy - before.energy,before.energy),
    heartsPercent: percentage(afterRound-beforeRound,beforeRound) };
}

export function upgradeQuote(state, id, type, steps = 1) {
  const habitat = getHabitat(id), entry = state.habitats[id];
  if (!habitat || !entry || !['habitat', 'animal'].includes(type)) return null;
  const isHabitat = type === 'habitat';
  const key = isHabitat ? 'level' : 'animalLevel';
  const from = BigInt(entry[key]);
  const requested = from + BigInt(Math.max(1, Math.min(10, Math.trunc(steps) || 1)));
  const to = isHabitat || requested < BigInt(MAX_ANIMAL_LEVEL) ? requested : BigInt(MAX_ANIMAL_LEVEL);
  const scale = islandScale(state,habitat);
  let cost = 0n;
  for (let level = from; level < to; level++) {
    const milestone = (isHabitat ? [50, 100] : ANIMAL_MILESTONES).some(mark => BigInt(mark) === level + 1n);
    const unitCost = isHabitat ? grow(whole(16), habitatPricing, level) : grow(whole(9), wildlifePricing, level);
    const roundedCost = (unitCost + UNIT - 1n) / UNIT * UNIT;
    cost += roundedCost * scale * (milestone ? 2n : 1n);
  }
  const currency = isHabitat ? 'energy' : 'hearts';
  return { from: displayLevel(from), to: displayLevel(to), cost, currency, yield: upgradeYield(state,habitat,type,from,to), canUpgrade: from < to && state[currency] >= cost };
}

export function upgrade(state, id, type, steps = 1) {
  const quote = upgradeQuote(state, id, type, steps);
  if (!quote?.canUpgrade) return null;
  const entry = state.habitats[id];
  state[quote.currency] -= quote.cost;
  if (type === 'animal') entry.animalLevel = quote.to;
  else entry.level = quote.to;
  const milestones = type === 'animal' ? ANIMAL_MILESTONES : HABITAT_MILESTONES;
  return { ...quote, milestones: milestones.filter(level => level > quote.from && level <= quote.to) };
}

export function plantDiscoveries(state) {
  const discovered = new Set();
  for (const area of HABITATS) {
    const entry = state.habitats[area.id];
    if (entry) area.plants.slice(0, terrainStage(entry.level) + 1).forEach(id => discovered.add(id));
  }
  return discovered;
}

export function isAnimalUnlocked(state, animalId) {
  if (LAGOON_ANIMALS.has(animalId)) return !!state.lagoon;
  const habitat = getAnimalHabitat(animalId);
  return !!(habitat && state.habitats[habitat.id]);
}

export function schedulePhoto(state, animalId, behaviorKey, image, timestamp = Date.now()) {
  const specimen = getAnimal(animalId);
  const behavior = specimen?.behaviors.find(item => item.key === behaviorKey);
  if (!isAnimalUnlocked(state, animalId) || !behavior || state.printing || !validImage(image)) return null;
  state.printing = {
    animal: animalId, behavior: behavior.key, stars: behavior.stars, image,
    takenAt: timestamp, readyAt: timestamp + PHOTO_PRINT_MS,
  };
  return state.printing;
}

function finishPrint(state, timestamp) {
  const photo = state.printing;
  const key = `${photo.animal}:${photo.behavior}`;
  const fresh = !state.photos[key];
  let perHeart;
  if (LAGOON_ANIMALS.has(photo.animal)) {
    const refArea = getHabitat('rain-pool');
    perHeart = state.habitats['rain-pool']
      ? habitatRates(refArea, state.habitats['rain-pool'], state).heartYield
      : rates(state, timestamp).heartRound / 2n;
  } else {
    const area = getAnimalHabitat(photo.animal);
    perHeart = habitatRates(area, state.habitats[area.id], state).heartYield;
  }
  const amount=fresh?perHeart*BigInt(8+photo.stars*4)/10n:perHeart/6n;
  const reward=amount*visitorMultiplier(state,timestamp)/100n;
  state.photos[key] = photo;
  state.printing = null;
  state.unreadPhotos = [...state.unreadPhotos.filter(id => id !== key), key];
  state.hearts += reward;
  return { photo, fresh, reward };
}

function credit(state, elapsedMs, timestamp) {
  const exact=rates(state,timestamp).energy*BigInt(elapsedMs)+state.energyFraction;
  const energy=exact/UNIT;
  state.energyFraction=exact%UNIT;
  state.energy += energy;
  return energy;
}

function spawnLitter(state,timestamp,random) {
  const occupied=new Set(state.litter.map(item=>item.id));
  const perHabitat=new Map();
  for(const item of state.litter) perHabitat.set(item.habitat,(perHabitat.get(item.habitat)??0)+1);
  const candidates=HABITATS.filter(area=>area.style!=='ocean'&&state.habitats[area.id]).flatMap(area=>
    Array.from({length:LITTER_SLOTS},(_,slot)=>({habitat:area.id,slot,id:`${area.id}:${slot}`})))
    .filter(item=>!occupied.has(item.id));
  const count=Math.min(candidates.length,1+Math.floor(random()*3));
  const litter=[];
  for(let i=0;i<count;i++){
    // Spread litter across habitats with the fewest existing pieces first to avoid clustering.
    const minCount=Math.min(...candidates.map(c=>perHabitat.get(c.habitat)??0));
    const preferred=candidates.filter(c=>(perHabitat.get(c.habitat)??0)===minCount);
    const chosen=preferred[Math.floor(random()*preferred.length)];
    candidates.splice(candidates.indexOf(chosen),1);
    perHabitat.set(chosen.habitat,(perHabitat.get(chosen.habitat)??0)+1);
    const options=LITTER.filter(style=>style.id!==state.lastLitterStyle);
    let pick=random()*options.reduce((sum,style)=>sum+style.weight,0);
    const style=options.find(option=>(pick-=option.weight)<0).id;
    litter.push({...chosen,angle:(chosen.slot+random())*Math.PI*2/LITTER_SLOTS,style});
    state.lastLitterStyle=style;
  }
  if(litter.length) state.litter=[...state.litter,...litter];
  state.nextLitterAt=timestamp+125_000+Math.round(random()*115_000);
  return litter.length;
}

export function advance(state, timestamp = Date.now(), random = Math.random) {
  if (timestamp < state.lastTick) return { energy: 0n, hearts: 0n, printed: null, spawned: false, passage: null, bottleArrived: false };
  let start = Math.max(state.lastTick, timestamp - OFFLINE_LIMIT_MS);
  let energy = 0n, hearts = 0n, printed = null, spawned = false;
  const printAt = state.printing?.readyAt;
  const visit = state.lagoon?.visit;
  const stops = [...new Set([printAt, visit?.arrivesAt, visit?.departsAt, timestamp]
    .filter(at => at != null && at <= timestamp).map(at => Math.max(start, at)))].sort((a, b) => a - b);
  for (const stop of stops) {
    if (stop > start) {
      energy+=credit(state,stop-start,start);
    }
    if (!printed && printAt <= stop) {
      printed=finishPrint(state,printAt);
      hearts+=printed.reward;
    }
    start = stop;
  }
  state.lastTick = timestamp;
  if (state.nextLitterAt && timestamp>=state.nextLitterAt) spawned=spawnLitter(state,timestamp,random)>0;
  let passage = null, bottleArrived = false;
  if (state.habitats['cloud-forest'] && state.migration && timestamp >= state.migration.endsAt) {
    passage = migrationReward(state);
    state.energy += passage.energy;
    state.hearts += passage.hearts;
    energy+=passage.energy;
    hearts+=passage.hearts;
    state.migration = null;
  }
  if (state.habitats['cloud-forest'] && !state.bottle && !state.migration && state.nextBottleAt && timestamp >= state.nextBottleAt) {
    state.bottle = { angle: random() * Math.PI * 2 };
    state.nextBottleAt = 0;
    bottleArrived = true;
  }
  return { energy, hearts, printed, spawned, passage, bottleArrived };
}

export function migrationReward(state) {
  const income = rates(state);
  return {energy:income.energy*160n,hearts:income.heartRound*2n};
}

export function inviteMigration(state, timestamp = Date.now(), random = Math.random) {
  if (!state.habitats['cloud-forest'] || !state.bottle || state.migration) return false;
  state.bottle = null;
  state.migration = { startedAt: timestamp, endsAt: timestamp + MIGRATION_MS };
  state.nextBottleAt = timestamp + 380_000 + Math.round(random() * 340_000);
  return true;
}

export function clearLitter(state,id) {
  const item=state.litter.find(litter=>litter.id===id);
  if(!item) return 0n;
  const area=getHabitat(item.habitat);
  const reward=whole(10)+habitatRates(area,state.habitats[area.id],state).energy*12n;
  state.energy += reward;
  state.litter=state.litter.filter(litter=>litter!==item);
  return reward;
}

function heartHabitat(state, key) {
  const match = typeof key === 'string' && key.match(/^([a-z]+):(\d+)$/);
  if (!match) return null;
  const area = getAnimalHabitat(match[1]);
  const entry = state.habitats[area?.id];
  return entry && Number(match[2]) < residentCount(entry.animalLevel) ? area : null;
}

export function advanceFieldHearts(state,timestamp,random=Math.random) {
  let reward=0n;
  for(const area of HABITATS){
    const entry=state.habitats[area.id];
    if(!entry) continue;
    for(let index=0;index<residentCount(entry.animalLevel);index++){
      const key=`${area.animal}:${index}`;
      const heart=state.fieldHearts[key]??={opensAt:timestamp+2_000+Math.floor(random()*28_000)};
      const expiresAt=heart.opensAt+FIELD_HEART_MS;
      if(timestamp<expiresAt) continue;
      const count=1+Math.floor((timestamp-expiresAt)/OBSERVATION_ROUND_MS);
      const visit=state.lagoon?.visit;
      const firstBonus=visit?Math.max(0,Math.ceil((visit.arrivesAt-expiresAt)/OBSERVATION_ROUND_MS)):0;
      const lastBonus=visit?Math.min(count,Math.ceil((visit.departsAt-expiresAt)/OBSERVATION_ROUND_MS)):0;
      const boosted=Math.max(0,lastBonus-firstBonus);
      const value=habitatRates(area,entry,state).heartYield;
      reward+=value*BigInt(count)+(value*BigInt(SPOONBILL_BONUS)/100n)*BigInt(boosted);
      heart.opensAt+=count*OBSERVATION_ROUND_MS;
    }
  }
  state.hearts+=reward;
  return reward;
}

export function collectFieldHeart(state,key,timestamp=Date.now()) {
  const heart=state.fieldHearts[key], area=heartHabitat(state,key);
  if(!area || !heart || timestamp<heart.opensAt || timestamp>=heart.opensAt+FIELD_HEART_MS) return 0n;
  const reward=habitatRates(area,state.habitats[area.id],state).heartYield*visitorMultiplier(state,timestamp)/100n;
  state.hearts += reward;
  heart.opensAt=timestamp+FIELD_HEART_INTERVAL_MS;
  return reward;
}

export function serialize(state) {
  const {fieldHearts,...saved}=state;
  return JSON.stringify(saved,(_,item)=>typeof item==='bigint'?item.toString():item);
}

const clampLevel = (value, max) => Number.isInteger(value) ? Math.max(1, Math.min(max, value)) : 1;
const validImage = value => typeof value === 'string' && value.length <= 125_000 && SAFE_IMAGE.test(value);
const validTimestamp = value => Number.isSafeInteger(value) && value >= 0;
const parseAmount = value => typeof value === 'string' && /^\d+$/.test(value) ? BigInt(value) : 0n;
const readHabitatLevel = value => {
  const parsed = Number.isSafeInteger(value) ? BigInt(value) : parseAmount(value);
  return displayLevel(parsed > 0n ? parsed : 1n);
};

export function restoreSave(raw, timestamp = Date.now()) {
  try {
    const saved = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (saved?.version !== 2) return newGame(timestamp);
    const state = newGame(timestamp);
    state.energy = parseAmount(saved.energy);
    state.hearts = parseAmount(saved.hearts);
    if (validTimestamp(saved.lastTick)) state.lastTick = Math.min(timestamp, saved.lastTick);
    for (const area of HABITATS) {
      const entry = saved.habitats?.[area.id];
      if (!entry || typeof entry !== 'object') continue;
      state.habitats[area.id] = {
        level: readHabitatLevel(entry.level), animalLevel: clampLevel(entry.animalLevel, MAX_ANIMAL_LEVEL),
        restoredAt: validTimestamp(entry.restoredAt) ? Math.min(timestamp, entry.restoredAt) : timestamp,
      };
    }
    if (saved.economyRevision === 2) {
      state.energyFraction = parseAmount(saved.energyFraction) % UNIT;
    } else if (saved.economyRevision === 1) {
      const latestId = HABITATS[islandTier(state)].id;
      const oldScale = LEGACY_V1_SCALES[latestId] ?? 1n;
      const newScale = HABITAT_ECONOMY[latestId][0];
      state.energy = state.energy * newScale / oldScale;
      state.hearts = state.hearts * newScale / oldScale;
    } else {
      const oldTier=Math.max(0,legacyOrder.findLastIndex(id=>state.habitats[id]));
      const oldScale=oldTier===2?240_000n:4000n**BigInt(oldTier>2?oldTier-1:oldTier);
      const newScale=HABITAT_ECONOMY[HABITATS[islandTier(state)].id][0];
      state.energy=state.energy*newScale/oldScale;
      state.hearts=state.hearts*newScale/oldScale;
    }
    if (state.habitats['rain-pool'] && validTimestamp(saved.lagoon?.restoredAt) && saved.lagoon.restoredAt <= timestamp) {
      const { restoredAt, visit } = saved.lagoon;
      const startedAt = visit?.startedAt;
      const visitValid = validTimestamp(startedAt) && startedAt >= restoredAt && startedAt <= timestamp;
      const arrivesAt = startedAt + SPOONBILL_APPROACH_MS;
      const departsAt = arrivesAt + SPOONBILL_STAY_MS;
      const endsAt = departsAt + SPOONBILL_EXIT_MS;
      state.lagoon = { restoredAt, nextVisitAt: visitValid ? endsAt + SPOONBILL_COOLDOWN_MS : restoredAt,
        visit: visitValid ? { startedAt, arrivesAt, departsAt, endsAt } : null };
    }
    const migrateAnimal = id => id === 'deer' ? 'muntjac' : id;
    const readPhoto = photo => {
      if (!photo || !validImage(photo.image) || !validTimestamp(photo.takenAt)) return null;
      const animalId = migrateAnimal(photo.animal);
      if (!isAnimalUnlocked(state, animalId)) return null;
      const behavior = getAnimal(animalId)?.behaviors.find(item => item.key === photo.behavior);
      if (!behavior) return null;
      const duration = photo.readyAt - photo.takenAt;
      const readyAt = Number.isSafeInteger(duration) && duration >= PHOTO_PRINT_MS && duration <= 85_000 ? photo.readyAt : photo.takenAt + PHOTO_PRINT_MS;
      return { animal: animalId, behavior: behavior.key, image: photo.image, stars: behavior.stars, takenAt: photo.takenAt, readyAt };
    };
    if (saved.photos && typeof saved.photos === 'object') {
      for (const entry of Object.values(saved.photos).slice(0, PHOTO_SLOTS)) {
        const photo = readPhoto(entry);
        if (!photo) continue;
        const key = `${photo.animal}:${photo.behavior}`;
        if (!state.photos[key] || state.photos[key].takenAt <= photo.takenAt) state.photos[key] = photo;
      }
    }
    if (Array.isArray(saved.unreadPhotos)) state.unreadPhotos = [...new Set(saved.unreadPhotos.slice(0,PHOTO_SLOTS).map(key => typeof key === 'string' ? key.replace(/^deer:/, 'muntjac:') : key).filter(key => typeof key === 'string' && Object.hasOwn(state.photos,key)))];
    state.printing = readPhoto(saved.printing);
    if (state.habitats['cloud-forest']) {
      if (Number.isFinite(saved.bottle?.angle)) state.bottle = { angle: saved.bottle.angle % (Math.PI * 2) };
      const migration = saved.migration;
      if (validTimestamp(migration?.startedAt) && migration.startedAt <= timestamp && migration.endsAt === migration.startedAt + MIGRATION_MS) {
        state.migration = migration;
        state.bottle = null;
      }
      if (!state.bottle) state.nextBottleAt = validTimestamp(saved.nextBottleAt) && saved.nextBottleAt > 0 ? saved.nextBottleAt : timestamp + 85_000;
    }
    if (Object.keys(state.habitats).length) {
      const pending=Array.isArray(saved.litter)?saved.litter:[saved.litter];
      const ids=new Set();
      for(const item of pending.slice(0,LITTER_SLOTS*HABITATS.length)){
        const habitat=item?.habitat, slot=item?.slot??0;
        if(!state.habitats[habitat]||getHabitat(habitat)?.style==='ocean' || !Number.isInteger(slot)||slot<0||slot>=LITTER_SLOTS || !Number.isFinite(item.angle)) continue;
        const id=`${habitat}:${slot}`;
        if(ids.has(id)) continue;
        ids.add(id);
        const angle=item.angle%(Math.PI*2);
        state.litter.push({id,habitat,slot,angle:angle<0?angle+Math.PI*2:angle,style:getLitter(item.style).id});
      }
      state.nextLitterAt=validTimestamp(saved.nextLitterAt)&&saved.nextLitterAt>0?saved.nextLitterAt:timestamp+65_000;
      state.lastLitterStyle=LITTER.find(item=>item.id===saved.lastLitterStyle)?.id??state.litter.at(-1)?.style??null;
    }
    const settings = saved.settings;
    state.settings.sound = !!settings?.sound;
    state.settings.reducedMotion = !!settings?.reducedMotion;
    return state;
  } catch {
    return newGame(timestamp);
  }
}
