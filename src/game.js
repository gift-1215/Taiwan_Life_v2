import { ANIMALS, HABITATS, LAGOON_ANIMALS, LITTER, SPOONBILL_LAGOON, TRAITS, getAnimal, getAnimalHabitat, getHabitat, getLitter } from './data.js';
import { whole, UNIT } from './amount.js';
import { readMissions } from './missions.js';

export const SAVE_KEY = 'taiwan-life-save-v2';
export const OFFLINE_LIMIT_MS = 8 * 60 * 60 * 1000;
export const MAX_ANIMAL_LEVEL = 25;
export const MAX_HABITAT_LEVEL = 50;
export const ANIMAL_MILESTONES = [6, 12, 18, 24];
export const HABITAT_MILESTONES = [10, 25, 50];
export const ISLAND_DAY_MS = 12 * 60_000;
export const FIELD_HEART_MS = 9_000;
export const FIELD_HEART_INTERVAL_MS = 30_000;
// A heart nobody picks up still counts for something, but being there is worth more.
export const UNATTENDED_HEART_PERCENT = 40n;
export const PHOTO_PRINT_MS = 6_000;
export const MIGRATION_MS = 18_000;
export const SPOONBILL_APPROACH_MS = 14_000;
export const SPOONBILL_STAY_MS = 110_000;
export const SPOONBILL_EXIT_MS = 13_000;
export const SPOONBILL_COOLDOWN_MS = 360_000;
export const SPOONBILL_BONUS = 25;
export const FAMILIARITY_BONUS = 4;
export const MAX_STARS = ANIMALS.reduce((sum, animal) => sum + animal.behaviors.reduce((total, behavior) => total + behavior.stars, 0), 0);
const PHOTO_SLOTS = ANIMALS.reduce((sum, animal) => sum + animal.behaviors.length, 0);

// The main line. Entry n describes the (n+1)-th habitat a player restores, whichever one they pick:
// [life-force each second at Lv.1, price]. Checked by tests/pacing.test.mjs against a casual player:
// a second habitat within two minutes, four on the first day, all eleven in two to three weeks.
const STEPS = [
  [2n, 0n], [6n, 150n], [18n, 4_000n], [50n, 90_000n], [140n, 3_000_000n], [380n, 30_000_000n],
  [1_000n, 180_000_000n], [2_600n, 900_000_000n], [6_600n, 7_500_000_000n], [16_500n, 45_000_000_000n], [40_000n, 220_000_000_000n],
];
// How much of the newest habitat's scale the earlier ones share, so first friends stay worth caring for.
const EARLIER_HABITAT_WEIGHTS = [100n, 65n, 48n, 38n, 31n, 25n, 20n, 16n, 13n, 11n, 9n];
// Experience needed for each investigator rank; rank n+1 is what the (n+1)-th habitat asks for.
export const RANK_XP = [0, 25, 100, 230, 420, 670, 970, 1310, 1680, 2080, 2520, 3100, 3800, 4600, 5500, 6500];
const RESTORE_XP = 10, FIRST_PHOTO_XP = 10, LITTER_XP = 1;
export const QUIZ_XP = 10, QUIZ_PERFECT_XP = 25;
// The same behaviour photographed again soon after only replaces the picture.
export const REPEAT_PHOTO_MS = 5 * 60_000;
// Once every habitat is back, life-force can green the regions nobody has surveyed, tree by tree.
export const WILD_TREES = 60;
const OLD_PRICES = [0n, 800n, 420_000n, 120_000_000n, 32_000_000_000n, 7_500_000_000_000n, 1_800_000_000_000_000n,
  420_000_000_000_000_000n, 95_000_000_000_000_000_000n, 12_000_000_000_000_000_000_000n, 450_000_000_000_000_000_000_000n];
const OBSERVATION_ROUND_MS = FIELD_HEART_INTERVAL_MS + FIELD_HEART_MS;
const LITTER_SLOTS = 3;
const SAFE_IMAGE = /^data:image\/(?:jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

function curve(rate, length) {
  let numerator = 1n, divisor = 1n;
  return Array.from({ length }, (_, index) => {
    if (index) { numerator *= BigInt(rate); divisor *= 100n; }
    return [numerator, divisor];
  });
}
const habitatProduction = curve(107, MAX_HABITAT_LEVEL + 1), habitatPricing = curve(140, MAX_HABITAT_LEVEL + 1);
const wildlifeProduction = curve(103, MAX_ANIMAL_LEVEL + 1), observationProduction = curve(110, MAX_ANIMAL_LEVEL + 1);
const wildlifePricing = curve(145, MAX_ANIMAL_LEVEL + 1);

export function newGame(timestamp = Date.now()) {
  return {
    version: 2, economyRevision: 3, energy: 0n, energyFraction: 0n, hearts: 0n, lastTick: timestamp,
    habitats: {}, photos: {}, unreadPhotos: [], printing: null, litter: [], nextLitterAt: 0, lastLitterStyle: null,
    xp: 0, missions: [], missionSerial: 0, quizzes: {}, tutorial: 0, planted: 0, finished: false, journal: { day: '', stamps: 0 },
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

export const restoredCount = state => HABITATS.reduce((count, area) => count + (state.habitats[area.id] ? 1 : 0), 0);
// Which number this habitat was restored as (0 for the first one).
function restorationOrder(state, habitat) {
  const own = state.habitats[habitat.id];
  if (!own) return restoredCount(state);
  let order = 0;
  for (const area of HABITATS) if (area !== habitat && state.habitats[area.id]?.order < own.order) order++;
  return order;
}

function islandScale(state, habitat) {
  const latest = Math.max(0, restoredCount(state) - 1), order = Math.min(latest, restorationOrder(state, habitat));
  const base = STEPS[order][0] * 100n, supported = STEPS[latest][0] * EARLIER_HABITAT_WEIGHTS[latest - order];
  return base > supported ? base : supported;
}

// `scale` is in hundredths; levels never pass the end of their table.
function grow(base, table, level) {
  const [numerator, divisor] = table[Math.min(table.length, Math.max(1, Number(level))) - 1];
  return base * numerator / divisor;
}

export function rankOf(state) {
  let rank = 1;
  while (rank < RANK_XP.length && state.xp >= RANK_XP[rank]) rank++;
  const floor = RANK_XP[rank - 1], ceiling = RANK_XP[rank] ?? null;
  return { rank, into: state.xp - floor, span: ceiling === null ? 0 : ceiling - floor, percent: ceiling === null ? 100 : (state.xp - floor) / (ceiling - floor) * 100 };
}

// Adds experience and reports each new rank, with a small gift of observation points.
export function gainXp(state, amount) {
  const before = rankOf(state).rank;
  state.xp += amount;
  const { rank } = rankOf(state);
  if (rank === before) return null;
  const gift = rates(state).heartRound * 2n * BigInt(rank - before);
  state.hearts += gift;
  return { rank, gift };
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

// How well a species is known: it came, was photographed, its field notes were answered, and every
// behaviour was caught on camera. Each step after the first raises the whole island's life-force.
export const FAMILIARITY_STEPS = ['來訪', '拍到第一張照片', '答完觀察筆記', '拍齊所有行為'];
export function familiarity(state, animalId) {
  const unlocked = isAnimalUnlocked(state, animalId), { behaviors } = getAnimal(animalId);
  const caught = behaviors.filter(behavior => state.photos[`${animalId}:${behavior.key}`]).length;
  const steps = [unlocked, caught > 0, !!state.quizzes[animalId], caught === behaviors.length];
  return { steps, done: steps.filter(Boolean).length, caught, total: behaviors.length, canAnswer: caught > 0 && !state.quizzes[animalId] };
}

export function familiarityTotal(state) {
  return ANIMALS.reduce((sum, { id }) => sum + Math.max(0, familiarity(state, id).done - 1), 0);
}

export function collectionMultiplier(state) {
  return 100 + familiarityTotal(state) * FAMILIARITY_BONUS;
}

// Whole-island progress for the map: habitats brought back, then how well their animals are known.
export function islandProgress(state) {
  const lands = (restoredCount(state) + (state.lagoon ? 1 : 0)) / (HABITATS.length + 1);
  const known = familiarityTotal(state) / (ANIMALS.length * (FAMILIARITY_STEPS.length - 1));
  return Math.floor((lands * .6 + known * .4) * 100);
}

const terrainBonus = level => level >= 50 ? 260n : level >= 25 ? 185n : level >= 10 ? 135n : 100n;
export function habitatRates(habitat, entry, state) {
  if (!entry) return { energy: 0n, heartYield: 0n, wildlifeEnergy: 0n };
  const scale = state ? islandScale(state, habitat) : STEPS[0][0] * 100n;
  const count = BigInt(residentCount(entry.animalLevel));
  const { energy: rich = 100, hearts: lively = 100 } = TRAITS[habitat.id]?.effect ?? {};
  const heartYield = grow(1500n, observationProduction, entry.animalLevel) * scale * BigInt(lively) / 10_000n;
  const terrain = grow(1000n, habitatProduction, entry.level) * scale * terrainBonus(entry.level) * BigInt(rich) / 1_000_000n;
  // Each further animal adds 40% of the land's own output, plus a little for every level of care.
  const energy = terrain * (100n + (count - 1n) * 40n) * grow(1000n, wildlifeProduction, entry.animalLevel) / 100_000n;
  return { energy, heartYield, wildlifeEnergy: energy - terrain };
}

const visitorMultiplier=(state,timestamp)=>BigInt(spoonbillsFeeding(state,timestamp)?100+SPOONBILL_BONUS:100);

export function rates(state, timestamp = state.lastTick, visitorsCount = true) {
  let energy=0n, heartRound=0n;
  for (const area of HABITATS) {
    const entry=state.habitats[area.id];
    if(!entry) continue;
    const rate=habitatRates(area,entry,state);
    energy+=rate.energy;
    heartRound+=rate.heartYield*BigInt(residentCount(entry.animalLevel));
  }
  const visitors=visitorsCount?visitorMultiplier(state,timestamp):100n;
  return {energy:energy*BigInt(collectionMultiplier(state))*visitors/10_000n,heartRound:heartRound*visitors/100n};
}

export function lagoonOffer(state, timestamp = state.lastTick) {
  if (!state.habitats['rain-pool']) return null;
  const cost = whole(STEPS[Math.min(STEPS.length - 1, restoredCount(state))][1] * 6n / 10n);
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

// The habitats a player can choose from next. They share one price and one rank, so the choice is
// about which animal to meet first.
export function habitatChoices(state) {
  const count = restoredCount(state);
  if (count >= HABITATS.length) return [];
  const open = HABITATS.filter(area => !state.habitats[area.id]).slice(0, count === 0 ? 1 : count < 4 ? 2 : 3);
  const cost = whole(STEPS[count][1]), requiredRank = count + 1, { rank } = rankOf(state);
  return open.map(habitat => ({ habitat, cost, requiredRank, rank, canRestore: rank >= requiredRank && state.energy >= cost }));
}
export const nextHabitat = state => habitatChoices(state)[0] ?? null;

export function restoreHabitat(state, id, timestamp = Date.now()) {
  const choice = habitatChoices(state).find(item => item.habitat.id === id);
  if (!choice?.canRestore) return null;
  state.energy -= choice.cost;
  state.habitats[id] = { level: 1, animalLevel: 1, restoredAt: timestamp, order: restoredCount(state) };
  if (!state.nextLitterAt) state.nextLitterAt = timestamp + 65_000;
  if (id === 'cloud-forest') state.nextBottleAt = timestamp + 65_000;
  gainXp(state, restoredCount(state) > 1 ? RESTORE_XP : 0);
  return choice.habitat;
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
  const from = entry[isHabitat ? 'level' : 'animalLevel'];
  const to = Math.min(isHabitat ? MAX_HABITAT_LEVEL : MAX_ANIMAL_LEVEL, from + Math.max(1, Math.min(10, Math.trunc(steps) || 1)));
  const scale = islandScale(state,habitat), { effect } = TRAITS[id];
  const discount = BigInt((isHabitat ? effect.land : effect.care) ?? 100);
  let cost = 0n;
  for (let level = from; level < to; level++) {
    const unitCost = isHabitat ? grow(whole(12), habitatPricing, level) : grow(whole(7), wildlifePricing, level);
    cost += (unitCost * scale * discount / 10_000n + UNIT - 1n) / UNIT * UNIT;
  }
  const currency = isHabitat ? 'energy' : 'hearts';
  return { from, to, cost, currency, yield: upgradeYield(state,habitat,type,from,to), canUpgrade: from < to && state[currency] >= cost };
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

// `framing` is 'good', what to change, or 'tiny' when the animal is only a speck; a speck is no record of it.
export function schedulePhoto(state, animalId, behaviorKey, image, timestamp = Date.now(), framing = 'good') {
  if (framing === 'tiny') return null;
  const specimen = getAnimal(animalId);
  const behavior = specimen?.behaviors.find(item => item.key === behaviorKey);
  if (!isAnimalUnlocked(state, animalId) || !behavior || state.printing || !validImage(image)) return null;
  state.printing = {
    animal: animalId, behavior: behavior.key, stars: behavior.stars, image, framed: framing === 'good',
    takenAt: timestamp, readyAt: timestamp + PHOTO_PRINT_MS,
  };
  return state.printing;
}

function finishPrint(state, timestamp) {
  const photo = state.printing;
  const key = `${photo.animal}:${photo.behavior}`;
  const previous = state.photos[key], fresh = !previous;
  const area = LAGOON_ANIMALS.has(photo.animal) ? getHabitat('rain-pool') : getAnimalHabitat(photo.animal);
  const perHeart = state.habitats[area.id] ? habitatRates(area, state.habitats[area.id], state).heartYield : rates(state, timestamp).heartRound / 2n;
  // A new behaviour is worth the most, one seen again after a while a little, and rapid repeats nothing.
  // Careful framing adds half again.
  const seenLately = !fresh && photo.takenAt - (previous.seenAt ?? previous.takenAt) < REPEAT_PHOTO_MS;
  let reward = fresh ? perHeart * BigInt(4 + photo.stars * 3) : seenLately ? 0n : perHeart;
  if (photo.framed) reward = reward * 3n / 2n;
  reward = reward * visitorMultiplier(state, timestamp) / 100n;
  // The album keeps the better picture: one with poor framing never replaces a well-framed one.
  const kept = !fresh && previous.framed && !photo.framed;
  if (kept) previous.seenAt = photo.takenAt;
  else {
    state.photos[key] = photo;
    state.unreadPhotos = [...state.unreadPhotos.filter(id => id !== key), key];
  }
  state.printing = null;
  state.hearts += reward;
  const xp = fresh ? photo.stars * FIRST_PHOTO_XP : 0;
  return { photo, fresh, kept, reward, xp, promotion: gainXp(state, xp) };
}

// Field notes: once a species has been photographed, answering its two questions finishes the step.
export function passQuiz(state, animalId, perfect = true) {
  if (!familiarity(state, animalId).canAnswer) return null;
  state.quizzes[animalId] = true;
  const xp = perfect ? QUIZ_PERFECT_XP : QUIZ_XP;
  return { xp, perfect, promotion: gainXp(state, xp) };
}

export function treeOffer(state) {
  if (restoredCount(state) < HABITATS.length || state.planted >= WILD_TREES) return null;
  // Priced on the island's own output, so a visiting flock does not change what a tree costs.
  const cost = rates(state, state.lastTick, false).energy * BigInt(120 + state.planted * 30);
  return { cost, planted: state.planted, total: WILD_TREES, canPlant: state.energy >= cost };
}
export function plantTree(state) {
  const offer = treeOffer(state);
  if (!offer?.canPlant) return false;
  state.energy -= offer.cost;
  state.planted++;
  return true;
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
  const reward=whole(10)+habitatRates(area,state.habitats[area.id],state).energy*15n;
  state.energy += reward;
  gainXp(state,LITTER_XP);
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

// While a new player is learning to collect hearts, the next one is never more than a moment away.
const teachingHearts = state => !!state.missions[0]?.tutorial && state.missions[0].type === 'hearts';
const LESSON_HEART_MS = 3_000;

export function advanceFieldHearts(state,timestamp,random=Math.random) {
  let reward=0n;
  const lesson=teachingHearts(state);
  for(const area of HABITATS){
    const entry=state.habitats[area.id];
    if(!entry) continue;
    for(let index=0;index<residentCount(entry.animalLevel);index++){
      const key=`${area.animal}:${index}`;
      const heart=state.fieldHearts[key]??={opensAt:timestamp+2_000+Math.floor(random()*28_000)};
      if(lesson && heart.opensAt>timestamp+LESSON_HEART_MS) heart.opensAt=timestamp+1_200;
      const expiresAt=heart.opensAt+FIELD_HEART_MS;
      if(timestamp<expiresAt) continue;
      const count=1+Math.floor((timestamp-expiresAt)/OBSERVATION_ROUND_MS);
      const visit=state.lagoon?.visit;
      const firstBonus=visit?Math.max(0,Math.ceil((visit.arrivesAt-expiresAt)/OBSERVATION_ROUND_MS)):0;
      const lastBonus=visit?Math.min(count,Math.ceil((visit.departsAt-expiresAt)/OBSERVATION_ROUND_MS)):0;
      const boosted=Math.max(0,lastBonus-firstBonus);
      const value=habitatRates(area,entry,state).heartYield;
      reward+=(value*BigInt(count)+(value*BigInt(SPOONBILL_BONUS)/100n)*BigInt(boosted))*UNATTENDED_HEART_PERCENT/100n;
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
  heart.opensAt=timestamp+(teachingHearts(state)?LESSON_HEART_MS:FIELD_HEART_INTERVAL_MS);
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
// Older saves could pass Lv.50, and stored very large levels as text.
const readHabitatLevel = value => typeof value === 'string' && /^\d+$/.test(value) ? MAX_HABITAT_LEVEL : clampLevel(value, MAX_HABITAT_LEVEL);

export function restoreSave(raw, timestamp = Date.now()) {
  try {
    const saved = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (saved?.version !== 2) return newGame(timestamp);
    const state = newGame(timestamp);
    state.energy = parseAmount(saved.energy);
    state.hearts = parseAmount(saved.hearts);
    if (validTimestamp(saved.lastTick)) state.lastTick = Math.min(timestamp, saved.lastTick);
    let inOrder = 0;
    for (const area of HABITATS) {
      const entry = saved.habitats?.[area.id];
      if (!entry || typeof entry !== 'object') continue;
      state.habitats[area.id] = {
        level: readHabitatLevel(entry.level), animalLevel: clampLevel(entry.animalLevel, MAX_ANIMAL_LEVEL),
        restoredAt: validTimestamp(entry.restoredAt) ? Math.min(timestamp, entry.restoredAt) : timestamp,
        order: Number.isInteger(entry.order) && entry.order >= 0 ? entry.order : inOrder,
      };
      inOrder++;
    }
    const current = saved.economyRevision === 3;
    if (current) {
      state.energyFraction = parseAmount(saved.energyFraction) % UNIT;
      state.xp = Number.isSafeInteger(saved.xp) && saved.xp >= 0 ? saved.xp : 0;
      state.planted = Number.isInteger(saved.planted) ? Math.max(0, Math.min(WILD_TREES, saved.planted)) : 0;
      state.finished = saved.finished === true;
    } else {
      // Before missions and ranks: keep the same share of the way to the next habitat, and give the
      // rank that the habitats already restored would have asked for.
      const count = restoredCount(state), target = Math.min(STEPS.length - 1, count);
      const old = whole(OLD_PRICES[target]), saving = old > 0n && state.energy < old ? state.energy * 100n / old : old > 0n ? 95n : 0n;
      state.energy = whole(STEPS[target][1]) * saving / 100n;
      state.hearts = state.hearts > 0n ? rates(state).heartRound * 6n : 0n;
      state.xp = RANK_XP[Math.min(RANK_XP.length - 1, count)] ?? 0;
      state.tutorial = count > 1 ? 4 : 0;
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
      const readyAt = Number.isSafeInteger(duration) && duration >= PHOTO_PRINT_MS && duration <= 85_000 ? Math.min(photo.readyAt, photo.takenAt + PHOTO_PRINT_MS) : photo.takenAt + PHOTO_PRINT_MS;
      return { animal: animalId, behavior: behavior.key, image: photo.image, stars: behavior.stars, framed: photo.framed === true, takenAt: photo.takenAt, readyAt, ...(validTimestamp(photo.seenAt) && photo.seenAt > photo.takenAt ? { seenAt: photo.seenAt } : {}) };
    };
    if (saved.photos && typeof saved.photos === 'object') {
      for (const entry of Object.values(saved.photos).slice(0, PHOTO_SLOTS)) {
        const photo = readPhoto(entry);
        if (!photo) continue;
        const key = `${photo.animal}:${photo.behavior}`;
        if (!state.photos[key] || state.photos[key].takenAt <= photo.takenAt) state.photos[key] = photo;
      }
    }
    for (const { id } of ANIMALS) if (saved.quizzes?.[id] === true && isAnimalUnlocked(state, id)) state.quizzes[id] = true;
    if (current) readMissions(state, saved);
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
