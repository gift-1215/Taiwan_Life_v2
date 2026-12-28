import { ANIMALS, ACTIVE, HABITATS, LITTER, getAnimal, getAnimalHabitat, getHabitat, getLitter, isSea } from './data.js';
import { tidy, whole, UNIT } from './amount.js';
import { QUIZZES } from './quiz.js';
import { TERM_GOAL, currentTerm } from './terms.js';
import { readMissions } from './missions.js';
import { BIRDS, TREE_BONUS, flockOf, grownTrees, isBird, readTrees, treesOf } from './birds.js';
export { isBird };

export const SAVE_KEY = 'taiwan-life-save-v2';
export const OFFLINE_LIMIT_MS = 8 * 60 * 60 * 1000;
// While nobody is there the island grows at half speed.
export const OFFLINE_PERCENT = 50n;
const PRESENT_MS = 90_000;
export const MAX_ANIMAL_LEVEL = 60;
export const MAX_HABITAT_LEVEL = 100;
// New residents come first; after that, knowing them better makes every heart worth more.
export const ANIMAL_MILESTONES = [6, 12, 18, 24, 36, 48, 60];
export const HABITAT_MILESTONES = [10, 25, 50, 75, 100];
const RESIDENT_LEVELS = 4, LANDMARK_LEVELS = 3;
export const ISLAND_DAY_MS = 12 * 60_000;
export const FIELD_HEART_MS = 9_000;
export const FIELD_HEART_INTERVAL_MS = 30_000;
// A heart nobody picks up still counts for something, but being there is worth more.
export const UNATTENDED_HEART_PERCENT = 40n;
export const PHOTO_PRINT_MS = 6_000;
export const MIGRATION_MS = 18_000;
export const BUTTERFLY_HOME = 'fern-ridge';
export const FAMILIARITY_BONUS = 3;
const PHOTO_SLOTS = ANIMALS.reduce((sum, animal) => sum + animal.behaviors.length, 0);

// The main line. Each home that comes back works in the next letter: a thousand times the one before.
// SECONDS[n] is the price of the n-th home (0 is the first), counted in seconds of what the newest home earns at Lv.1.
// HOME_XP[n] is the experience it asks for. Both tables come from tools/pacing.mjs, which plays three hours a day:
// four homes on the first day, then a little longer each time, the last one after three months.
const FIRST_RATE = 2n, LETTER = 1000n;
export const SECONDS = [0, 880, 15000, 360000, 6900000, 30000000, 66000000, 110000000, 200000000, 370000000, 440000000, 640000000, 1300000000, 1700000000, 1800000000, 2200000000, 2600000000, 2600000000, 3200000000, 3100000000];
export const HOME_XP = [0, 240, 600, 1315, 2120, 3030, 4540, 6290, 8565, 10940, 13595, 16700, 20545, 25095, 28605, 32940, 37660, 42455, 48125, 53485];
// Between two homes the investigator goes up a few ranks, about one every day or two, and on without end afterwards.
const RANKS_BETWEEN = [1, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 5, 5, 4, 5, 6, 6, 6, 7], LATER_RANKS = 140;
export const RANK_XP = [], HOME_RANK = [];
export function layRanks() {
  RANK_XP.length = HOME_RANK.length = 0;
  HOME_XP.forEach((xp, n) => { const next = HOME_XP[n + 1] ?? xp, parts = RANKS_BETWEEN[n] ?? 0; HOME_RANK.push(RANK_XP.length + 1); RANK_XP.push(xp); for (let k = 1; k < parts; k++) RANK_XP.push(Math.round((xp + (next - xp) * k / parts) / 5) * 5); });
  for (let k = 0; k < LATER_RANKS; k++) RANK_XP.push(RANK_XP.at(-1) + 900);
}
layRanks();
const scaleOf = n => FIRST_RATE * LETTER ** BigInt(Math.max(0, n));
export const priceOf = n => n < 1 ? 0n : tidy(whole(BigInt(SECONDS[n]) * scaleOf(n - 1)));
// How much of the newest home's scale the earlier ones share, so first friends stay worth caring for.
const EARLIER_HABITAT_WEIGHTS = [100n, 65n, 48n, 38n, 31n, 25n, 20n, 16n, 13n, 11n, 9n, 8n, 7n, 6n, 5n, 5n, 4n, 4n, 3n, 3n];
const RESTORE_XP = 10, PHOTO_XP = 10, STAR_XP = 6, PAIR_XP = 15, LITTER_XP = 1, TERM_XP = 60;
export const QUIZ_XP = 8;
// The same behaviour photographed again soon after only replaces the picture.
export const REPEAT_PHOTO_MS = 5 * 60_000;
const OBSERVATION_ROUND_MS = FIELD_HEART_INTERVAL_MS + FIELD_HEART_MS;
const LITTER_SLOTS = 3;
const SAFE_IMAGE = /^data:image\/(?:jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
export const dayKey = timestamp => { const day = new Date(timestamp); return `${day.getFullYear()}-${day.getMonth() + 1}-${day.getDate()}`; };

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
    version: 2, economyRevision: 4, energy: 0n, energyFraction: 0n, hearts: 0n, lastTick: timestamp,
    habitats: {}, photos: {}, pairs: {}, unreadPhotos: [], printing: null, litter: [], nextLitterAt: 0, lastLitterStyle: null,
    xp: 0, missions: [], missionSerial: 0, quizzes: {}, tutorial: 0, rings: 0, finished: false, journal: { day: '', stamps: 0 },
    daily: { day: '', missions: 0 }, term: { id: '', count: 0, done: false }, termStamps: [], migrated: false, swiped: false,
    trees: {}, feathers: [], lodgers: [], birdNews: false,
    fieldHearts: {}, bottle: null, nextBottleAt: 0, migration: null,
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
  return scaleOf(latest) * EARLIER_HABITAT_WEIGHTS[latest - order];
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
  return level ? 1 + ANIMAL_MILESTONES.slice(0, RESIDENT_LEVELS).filter(milestone => level >= milestone).length : 0;
}

export function terrainStage(level) {
  return HABITAT_MILESTONES.slice(0, LANDMARK_LEVELS).filter(milestone => level >= milestone).length;
}

// Between the landmarks a home on land goes on filling in: a few more plants at each of these levels.
export const GROWTH_LEVELS = [10, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100];
export const growthOf = level => 1 + GROWTH_LEVELS.filter(step => level >= step).length;

// 研究手冊: how well a species is known. Each step after the first raises the whole island's life-force.
export const FAMILIARITY_STEPS = ['來到島上', '拍到第一張照片', '答對兩題觀察筆記', '拍齊所有行為', '五題觀察筆記全對', '每種行為都有兩顆星', '和別種動物同框'];
const quizOf = (state, id) => state.quizzes[id] ?? { solved: [], misses: 0, locked: false };
export function familiarity(state, animalId) {
  const { behaviors } = getAnimal(animalId), photos = behaviors.map(({ key }) => state.photos[`${animalId}:${key}`]).filter(Boolean), caught = photos.length, { solved, locked } = quizOf(state, animalId), total = behaviors.length;
  // More photographs open more questions.
  const open = !caught ? 0 : caught === total ? QUIZZES[animalId].length : Math.min(QUIZZES[animalId].length, caught + 1);
  const steps = [isAnimalUnlocked(state, animalId), caught > 0, solved.length >= 2, caught === total, solved.length >= QUIZZES[animalId].length, caught === total && photos.every(({ stars }) => stars >= 2), Object.values(state.pairs).some(({ animals }) => animals.includes(animalId))];
  return { steps, done: steps.filter(Boolean).length, caught, total, solved: solved.length, open, locked, canAnswer: solved.length < open && !locked };
}
// The same steps, counted for every animal in one pass, since the island's income asks for them all the time.
export function familiarityTotal(state) {
  const caught = {}, fine = {}, met = new Set(); let total = 0;
  for (const { animal, stars } of Object.values(state.photos)) { caught[animal] = (caught[animal] ?? 0) + 1; if (stars >= 2) fine[animal] = (fine[animal] ?? 0) + 1; }
  for (const { animals } of Object.values(state.pairs)) { met.add(animals[0]); met.add(animals[1]); }
  for (const { id, behaviors: { length } } of ANIMALS) { if (!isAnimalUnlocked(state, id)) continue; const photos = caught[id] ?? 0, solved = state.quizzes[id]?.solved.length ?? 0; total += (photos > 0) + (solved >= 2) + (photos === length) + (solved >= QUIZZES[id].length) + (photos === length && fine[id] === length) + met.has(id); }
  return total;
}
export const RING_BONUS = 5;
export function collectionMultiplier(state) { return 100 + familiarityTotal(state) * FAMILIARITY_BONUS + state.rings * RING_BONUS; }

const terrainBonus = level => level >= 100 ? 600n : level >= 75 ? 400n : level >= 50 ? 260n : level >= 25 ? 185n : level >= 10 ? 135n : 100n;
const bondBonus = level => level >= 60 ? 300n : level >= 48 ? 220n : level >= 36 ? 150n : 100n;
export function habitatRates(habitat, entry, state) {
  if (!entry) return { energy: 0n, heartYield: 0n, wildlifeEnergy: 0n };
  const scale = state ? islandScale(state, habitat) : FIRST_RATE * 100n;
  const count = BigInt(residentCount(entry.animalLevel));
  const { energy: rich = 100, hearts: lively = 100 } = habitat.trait[2];
  const heartYield = grow(1500n, observationProduction, entry.animalLevel) * scale * BigInt(lively) * bondBonus(entry.animalLevel) / 1_000_000n;
  const terrain = grow(1000n, habitatProduction, entry.level) * scale * terrainBonus(entry.level) * BigInt(rich) * (100n + (state ? BigInt(grownTrees(state, habitat.id)) * TREE_BONUS : 0n)) / 100_000_000n;
  // Each further animal adds 40% of the land's own output, plus a little for every level of care.
  const energy = terrain * (100n + (count - 1n) * 40n) * grow(1000n, wildlifeProduction, entry.animalLevel) / 100_000n;
  return { energy, heartYield, wildlifeEnergy: energy - terrain };
}

export function rates(state) {
  let energy = 0n, heartRound = 0n;
  for (const area of HABITATS) {
    const entry = state.habitats[area.id];
    if (!entry) continue;
    const rate = habitatRates(area, entry, state);
    energy += rate.energy; heartRound += rate.heartYield * BigInt(residentCount(entry.animalLevel));
  }
  return { energy: energy * BigInt(collectionMultiplier(state)) / 100n, heartRound };
}

// One home at a time, in the order of the map.
export function nextHabitat(state) {
  const count = restoredCount(state), habitat = HABITATS.find(area => !state.habitats[area.id]);
  if (!habitat) return null;
  const cost = priceOf(count), requiredRank = HOME_RANK[count], { rank } = rankOf(state);
  return { habitat, cost, requiredRank, rank, canRestore: rank >= requiredRank && state.energy >= cost };
}
export function restoreHabitat(state, id, timestamp = Date.now()) {
  const choice = nextHabitat(state);
  if (choice?.habitat.id !== id || !choice.canRestore) return null;
  state.energy -= choice.cost;
  state.habitats[id] = { level: 1, animalLevel: 1, restoredAt: timestamp, order: Object.keys(state.habitats).length };
  if (!state.nextLitterAt) state.nextLitterAt = timestamp + 65_000;
  if (id === BUTTERFLY_HOME) state.nextBottleAt = timestamp + 65_000;
  gainXp(state, restoredCount(state) > 1 ? RESTORE_XP : 0);
  return choice.habitat;
}

export function upgradeYield(state, habitat, type, from, to) {
  const key = type === 'habitat' ? 'level' : 'animalLevel';
  const entry = state.habitats[habitat.id];
  const before = habitatRates(habitat,{...entry,[key]:from},state);
  const after = habitatRates(habitat,{...entry,[key]:to},state);
  const energy = (after.energy - before.energy) * BigInt(collectionMultiplier(state)) / 100n;
  const beforeRound=before.heartYield*BigInt(residentCount(type==='animal'?from:entry.animalLevel));
  const afterRound=after.heartYield*BigInt(residentCount(type==='animal'?to:entry.animalLevel));
  const hearts = afterRound - beforeRound;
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
  const scale = islandScale(state, habitat), effect = habitat.trait[2];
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
  const passed = level => level > quote.from && level <= quote.to;
  return { ...quote, milestones: milestones.filter(passed), grown: type === 'habitat' && !isSea(id) && GROWTH_LEVELS.some(level => passed(level) && !milestones.includes(level)) };
}

export function plantDiscoveries(state) {
  const discovered = new Set();
  for (const area of HABITATS) {
    const entry = state.habitats[area.id];
    if (entry) area.plants.slice(0, terrainStage(entry.level) + 1).forEach(id => discovered.add(id));
  }
  for (const { bird, arrived } of treesOf(state)) if (arrived) discovered.add(BIRDS[bird].plant);
  return discovered;
}

export function isAnimalUnlocked(state, animalId) {
  if (isBird(animalId)) return flockOf(state, animalId) > 0;
  return !!state.habitats[getAnimalHabitat(animalId)?.id];
}

// One star for the record, a second for good framing, a third when it is also taken at an hour the animal is active.
export const starsFor = (animalId, framing, phase) => framing !== 'good' ? 1 : ACTIVE[animalId].includes(phase) ? 3 : 2;
// `framing` is 'good', what to change, or 'tiny' when the animal is only a speck; a speck is no record of it.
export function schedulePhoto(state, animalId, behaviorKey, image, timestamp = Date.now(), framing = 'good', { companion = null } = {}) {
  if (framing === 'tiny' || framing === 'under') return null;
  const behavior = getAnimal(animalId)?.behaviors.find(item => item.key === behaviorKey);
  if (!behavior || !isAnimalUnlocked(state, animalId) || state.printing || !validImage(image)) return null;
  const phase = islandTime(timestamp, firstRestored(state));
  state.printing = { animal: animalId, behavior: behavior.key, stars: starsFor(animalId, framing, phase), phase, image, framed: framing === 'good', companion: companion && isAnimalUnlocked(state, companion) && companion !== animalId ? companion : null, takenAt: timestamp, readyAt: timestamp + PHOTO_PRINT_MS };
  return state.printing;
}
export const firstRestored = state => { const times = HABITATS.map(area => state.habitats[area.id]?.restoredAt).filter(at => at !== undefined); return times.length ? Math.min(...times) : null; };
export const pairKey = (a, b) => [a, b].sort().join('+');

function finishPrint(state, timestamp) {
  const { companion, ...photo } = state.printing, key = `${photo.animal}:${photo.behavior}`, previous = state.photos[key], fresh = !previous, { rare } = getAnimal(photo.animal).behaviors.find(item => item.key === photo.behavior);
  const area = getAnimalHabitat(photo.animal), entry = area && state.habitats[area.id];
  const perHeart = entry ? habitatRates(area, entry, state).heartYield : rates(state).heartRound / BigInt(Math.max(4, restoredCount(state) * 2));
  // A new behaviour is worth the most, more stars than before a little, and rapid repeats nothing.
  const gained = Math.max(0, photo.stars - (previous?.stars ?? 0)), lately = !fresh && photo.takenAt - (previous.seenAt ?? previous.takenAt) < REPEAT_PHOTO_MS;
  let reward = fresh ? perHeart * BigInt(4 + rare * 3) : gained ? perHeart * 3n : lately ? 0n : perHeart, xp = (fresh ? rare * PHOTO_XP : 0) + (fresh ? photo.stars - 1 : gained) * STAR_XP;
  const kept = !fresh && previous.stars > photo.stars, image = photo.image;
  if (kept) previous.seenAt = photo.takenAt;
  else { state.photos[key] = photo; state.unreadPhotos = [...state.unreadPhotos.filter(id => id !== key), key]; }
  // Two kinds of animal in one picture.
  let pair = null; if (companion) { const id = pairKey(photo.animal, companion); if (!state.pairs[id]) { pair = { id, animals: [photo.animal, companion], image, takenAt: photo.takenAt }; state.pairs[id] = pair; state.unreadPhotos = [...state.unreadPhotos, `pair:${id}`]; reward += perHeart * 6n; xp += PAIR_XP; } }
  if (state.quizzes[photo.animal]?.locked) state.quizzes[photo.animal].locked = false;
  state.printing = null; state.hearts += reward; const term = countForTerm(state, photo.animal, timestamp); if (term) xp += term.xp;
  return { photo, fresh, kept, gained, pair, reward, xp, term, promotion: gainXp(state, xp) };
}

// 節氣調查: a few photographs of the animal the season is about; any animal will do until that one is back.
export function termSurvey(state, timestamp = Date.now()) {
  const term = currentTerm(new Date(timestamp)); if (state.term.id !== term.id) state.term = { id: term.id, count: 0, done: false };
  const known = isAnimalUnlocked(state, term.animal); return { ...term, known, count: state.term.count, goal: TERM_GOAL, done: state.term.done };
}
function countForTerm(state, animal, timestamp) {
  const survey = termSurvey(state, timestamp); if (survey.done || survey.known && animal !== survey.animal) return null;
  state.term.count++; if (state.term.count < TERM_GOAL) return null;
  state.term.done = true; state.termStamps = [...state.termStamps, survey.index].slice(-240); const hearts = rates(state).heartRound * 12n; state.hearts += hearts; return { name: survey.name, hearts, xp: TERM_XP };
}

// 觀察筆記. A wrong answer brings up another question; a second one asks for a new photograph first.
export function nextQuestion(state, animalId, random = Math.random, avoid = null) {
  const { canAnswer, open } = familiarity(state, animalId); if (!canAnswer) return null;
  const { solved } = quizOf(state, animalId), left = QUIZZES[animalId].map((_, i) => i).slice(0, open).filter(i => !solved.includes(i)), other = left.filter(i => i !== avoid), pool = other.length ? other : left;
  return pool[Math.floor(random() * pool.length)];
}
export function answerQuestion(state, animalId, index, right) {
  if (!familiarity(state, animalId).canAnswer) return null; const entry = state.quizzes[animalId] = { ...quizOf(state, animalId) };
  if (!right) { entry.misses++; if (entry.misses < 2) return { right, locked: false }; entry.misses = 0; entry.locked = true; return { right, locked: true }; }
  if (entry.solved.includes(index)) return null; entry.solved = [...entry.solved, index]; entry.misses = 0;
  const { solved, canAnswer, open } = familiarity(state, animalId); return { right, xp: QUIZ_XP, solved, more: canAnswer, all: solved === QUIZZES[animalId].length, open, promotion: gainXp(state, QUIZ_XP) };
}

// 年輪: once every home is back, each ring makes the whole island a little richer, without end.
export function ringOffer(state) {
  if (restoredCount(state) < HABITATS.length) return null;
  const cost = tidy(rates(state).energy * BigInt(3600 + state.rings * 900)); return { cost, rings: state.rings, canGrow: state.energy >= cost };
}
export function growRing(state) { const offer = ringOffer(state); if (!offer?.canGrow) return false; state.energy -= offer.cost; state.rings++; return true; }

function credit(state, elapsedMs, percent = 100n) {
  const exact = rates(state).energy * BigInt(elapsedMs) * percent / 100n + state.energyFraction, energy = exact / UNIT;
  state.energyFraction = exact % UNIT; state.energy += energy; return energy;
}

function spawnLitter(state,timestamp,random) {
  const occupied=new Set(state.litter.map(item=>item.id));
  const perHabitat=new Map();
  for(const item of state.litter) perHabitat.set(item.habitat,(perHabitat.get(item.habitat)??0)+1);
  const candidates=HABITATS.filter(area=>!isSea(area.id)&&state.habitats[area.id]).flatMap(area=>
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
  // After a while without the game, only part of the time counts.
  const gap = timestamp - state.lastTick, away = gap > PRESENT_MS; let start = Math.max(state.lastTick, timestamp - OFFLINE_LIMIT_MS), energy = 0n, hearts = 0n, printed = null, spawned = false; const printAt = state.printing?.readyAt, percent = away ? OFFLINE_PERCENT : 100n;
  for (const stop of [...new Set([printAt, timestamp].filter(at => at != null && at <= timestamp).map(at => Math.max(start, at)))].sort((a, b) => a - b)) {
    if (stop > start) energy += credit(state, stop - start, percent);
    if (!printed && printAt <= stop) { printed = finishPrint(state, printAt); hearts += printed.reward; }
    start = stop;
  }
  state.lastTick = timestamp;
  if (state.nextLitterAt && timestamp >= state.nextLitterAt) spawned = spawnLitter(state, timestamp, random) > 0;
  let passage = null, bottleArrived = false; const open = state.habitats[BUTTERFLY_HOME];
  if (open && state.migration && timestamp >= state.migration.endsAt) { passage = migrationReward(state); state.energy += passage.energy; state.hearts += passage.hearts; energy += passage.energy; hearts += passage.hearts; state.migration = null; }
  if (open && !state.bottle && !state.migration && state.nextBottleAt && timestamp >= state.nextBottleAt) { state.bottle = { angle: random() * Math.PI * 2 }; state.nextBottleAt = 0; bottleArrived = true; }
  return { energy, hearts, printed, spawned, passage, bottleArrived };
}

export function migrationReward(state) {
  const income = rates(state);
  return {energy:income.energy*160n,hearts:income.heartRound*2n};
}

export function inviteMigration(state, timestamp = Date.now(), random = Math.random) {
  if (!state.habitats[BUTTERFLY_HOME] || !state.bottle || state.migration) return false;
  state.bottle = null;
  state.migration = { startedAt: timestamp, endsAt: timestamp + MIGRATION_MS };
  state.nextBottleAt = timestamp + 380_000 + Math.round(random() * 340_000);
  return true;
}

export function clearLitter(state,id) {
  const item=state.litter.find(litter=>litter.id===id);
  if(!item) return 0n;
  const area=getHabitat(item.habitat);
  const reward=whole(10)+habitatRates(area,state.habitats[area.id],state).energy*20n;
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

export function advanceFieldHearts(state, timestamp, random = Math.random) {
  let reward = 0n; const lesson = teachingHearts(state);
  for (const area of HABITATS) {
    const entry = state.habitats[area.id]; if (!entry) continue;
    for (let index = 0; index < residentCount(entry.animalLevel); index++) {
      const key = `${area.animal}:${index}`, heart = state.fieldHearts[key] ??= { opensAt: timestamp + 2_000 + Math.floor(random() * 28_000) };
      if (lesson && heart.opensAt > timestamp + LESSON_HEART_MS) heart.opensAt = timestamp + 1_200;
      const expiresAt = heart.opensAt + FIELD_HEART_MS; if (timestamp < expiresAt) continue;
      const count = 1 + Math.floor((timestamp - expiresAt) / OBSERVATION_ROUND_MS); reward += habitatRates(area, entry, state).heartYield * BigInt(count) * UNATTENDED_HEART_PERCENT / 100n; heart.opensAt += count * OBSERVATION_ROUND_MS;
    }
  }
  state.hearts += reward; return reward;
}

export function collectFieldHeart(state, key, timestamp = Date.now()) {
  const heart = state.fieldHearts[key], area = heartHabitat(state, key); if (!area || !heart || timestamp < heart.opensAt || timestamp >= heart.opensAt + FIELD_HEART_MS) return 0n;
  const reward = habitatRates(area, state.habitats[area.id], state).heartYield; state.hearts += reward; heart.opensAt = timestamp + (teachingHearts(state) ? LESSON_HEART_MS : FIELD_HEART_INTERVAL_MS); return reward;
}

// Pictures are large, so they are kept apart from the rest of the save; a backup file carries both.
export function serialize(state, pictures = null) {
  const { fieldHearts, ...saved } = state, strip = list => Object.fromEntries(Object.entries(list).map(([key, { image, ...rest }]) => { const picture = pictures ? pictures(key) ?? image : null; return [key, picture ? { ...rest, image: picture } : rest]; }));
  void fieldHearts; return JSON.stringify({ ...saved, photos: strip(state.photos), pairs: Object.fromEntries(Object.entries(state.pairs).map(([key, { image, ...rest }]) => { const picture = pictures ? pictures(`pair:${key}`) ?? image : null; return [key, picture ? { ...rest, image: picture } : rest]; })) }, (_, item) => typeof item === 'bigint' ? item.toString() : item);
}

const clampLevel = (value, max) => Number.isInteger(value) ? Math.max(1, Math.min(max, value)) : 1;
const validImage = value => typeof value === 'string' && value.length <= 160_000 && SAFE_IMAGE.test(value);
const validTimestamp = value => Number.isSafeInteger(value) && value >= 0;
const count = (value, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(value) && value >= 0 ? Math.min(max, value) : 0;
const parseAmount = value => typeof value === 'string' && /^\d+$/.test(value) ? BigInt(value) : 0n;
// Older saves could pass Lv.50, and stored very large levels as text.
const readHabitatLevel = value => typeof value === 'string' && /^\d+$/.test(value) ? MAX_HABITAT_LEVEL : clampLevel(value, MAX_HABITAT_LEVEL);

export function restoreSave(raw, timestamp = Date.now()) {
  try {
    const saved = typeof raw === 'string' ? JSON.parse(raw) : raw; if (saved?.version !== 2) return newGame(timestamp);
    const state = newGame(timestamp), current = saved.economyRevision === 4; if (validTimestamp(saved.lastTick)) state.lastTick = Math.min(timestamp, saved.lastTick);
    // The lagoon used to be an extra beside the habitats; now it is one of them.
    const homes = { ...saved.habitats }; if (!current && !homes['spoonbill-lagoon'] && validTimestamp(saved.lagoon?.restoredAt)) homes['spoonbill-lagoon'] = { level: 1, animalLevel: 1, restoredAt: saved.lagoon.restoredAt, order: 90 };
    const kept = HABITATS.map(area => ({ id: area.id, entry: homes[area.id] })).filter(({ entry }) => entry && typeof entry === 'object'), ranked = kept.map(({ id, entry }, i) => ({ id, order: Number.isInteger(entry.order) && entry.order >= 0 ? entry.order : 50 + i })).sort((a, b) => a.order - b.order).map(({ id }) => id);
    for (const { id, entry } of kept) state.habitats[id] = { level: readHabitatLevel(entry.level), animalLevel: clampLevel(entry.animalLevel, MAX_ANIMAL_LEVEL), restoredAt: validTimestamp(entry.restoredAt) ? Math.min(timestamp, entry.restoredAt) : timestamp, order: ranked.indexOf(id) };
    const reached = restoredCount(state); readTrees(state, saved, timestamp);
    if (current) {
      state.energy = parseAmount(saved.energy); state.hearts = parseAmount(saved.hearts); state.energyFraction = parseAmount(saved.energyFraction) % UNIT; state.xp = count(saved.xp); state.rings = count(saved.rings, 9_999); state.finished = saved.finished === true;
      state.daily = { day: typeof saved.daily?.day === 'string' ? saved.daily.day.slice(0, 10) : '', missions: count(saved.daily?.missions, 999) }; if (typeof saved.term?.id === 'string') state.term = { id: saved.term.id.slice(0, 8), count: count(saved.term.count, TERM_GOAL), done: saved.term.done === true };
      state.termStamps = Array.isArray(saved.termStamps) ? saved.termStamps.filter(i => Number.isInteger(i) && i >= 0 && i < 24).slice(-240) : [];
    } else if (reached) {
      // A save from before the larger map: every home, animal and photograph stays. The old numbers mean nothing on the new
      // scale, so the player starts with a fair share of the way to the next home, at the rank the homes so far ask for.
      state.energy = priceOf(Math.min(HABITATS.length - 1, reached)) / 5n; state.hearts = rates(state).heartRound * 6n; state.xp = HOME_XP[Math.min(HOME_XP.length - 1, reached - 1)] ?? 0; state.migrated = true;
    }
    const readPhoto = photo => {
      if (!photo || photo.image !== undefined && !validImage(photo.image) || !validTimestamp(photo.takenAt)) return null; const animal = photo.animal === 'deer' ? 'muntjac' : photo.animal, specimen = getAnimal(animal), behavior = specimen?.behaviors.find(item => item.key === photo.behavior);
      if (!behavior || !isAnimalUnlocked(state, animal)) return null; const duration = photo.readyAt - photo.takenAt, framed = photo.framed === true, stars = current ? Math.max(1, Math.min(3, count(photo.stars) || 1)) : framed ? 2 : 1;
      return { animal, behavior: behavior.key, stars, framed, takenAt: photo.takenAt, readyAt: photo.takenAt + (Number.isSafeInteger(duration) && duration >= 0 ? Math.min(duration, PHOTO_PRINT_MS) : PHOTO_PRINT_MS), ...(photo.image ? { image: photo.image } : {}), ...(validTimestamp(photo.seenAt) && photo.seenAt > photo.takenAt ? { seenAt: photo.seenAt } : {}), ...(['day', 'dusk', 'night', 'dawn'].includes(photo.phase) ? { phase: photo.phase } : {}) };
    };
    for (const entry of Object.values(saved.photos ?? {}).slice(0, PHOTO_SLOTS)) { const photo = readPhoto(entry); if (photo) state.photos[`${photo.animal}:${photo.behavior}`] = photo; }
    for (const entry of Object.values(saved.pairs ?? {}).slice(0, 400)) { const [a, b] = Array.isArray(entry?.animals) ? entry.animals : []; if (!getAnimal(a) || !getAnimal(b) || a === b || !validTimestamp(entry.takenAt) || entry.image !== undefined && !validImage(entry.image)) continue; const id = pairKey(a, b); state.pairs[id] = { id, animals: [a, b], takenAt: entry.takenAt, ...(entry.image ? { image: entry.image } : {}) }; }
    const printing = readPhoto(saved.printing); if (printing?.image) state.printing = { ...printing, companion: getAnimal(saved.printing.companion) ? saved.printing.companion : null };
    if (Array.isArray(saved.unreadPhotos)) state.unreadPhotos = [...new Set(saved.unreadPhotos)].filter(key => state.photos[key] || typeof key === 'string' && key.startsWith('pair:') && state.pairs[key.slice(5)]);
    for (const { id } of ANIMALS) { const old = saved.quizzes?.[id]; if (!old || !isAnimalUnlocked(state, id)) continue; const solved = current ? (Array.isArray(old.solved) ? [...new Set(old.solved)].filter(i => Number.isInteger(i) && i >= 0 && i < QUIZZES[id].length) : []) : [0, 1]; state.quizzes[id] = { solved, misses: current ? count(old.misses, 1) : 0, locked: current && old.locked === true }; }
    readMissions(state, saved); if (!current && reached > 1) state.tutorial = 4;
    if (state.habitats[BUTTERFLY_HOME]) {
      if (saved.bottle && Number.isFinite(saved.bottle.angle)) state.bottle = { angle: saved.bottle.angle }; const { startedAt } = saved.migration ?? {}; if (validTimestamp(startedAt) && startedAt <= timestamp) state.migration = { startedAt, endsAt: startedAt + MIGRATION_MS };
      state.nextBottleAt = state.bottle ? 0 : validTimestamp(saved.nextBottleAt) && saved.nextBottleAt > 0 ? saved.nextBottleAt : timestamp + 65_000;
    }
    if (reached) {
      const ids = new Set(); for (const item of (Array.isArray(saved.litter) ? saved.litter : []).slice(0, LITTER_SLOTS * HABITATS.length)) { const habitat = item?.habitat, slot = item?.slot ?? 0, id = `${habitat}:${slot}`; if (!state.habitats[habitat] || isSea(habitat) || !Number.isInteger(slot) || slot < 0 || slot >= LITTER_SLOTS || !Number.isFinite(item.angle) || ids.has(id)) continue; ids.add(id); const angle = item.angle % (Math.PI * 2); state.litter.push({ id, habitat, slot, angle: angle < 0 ? angle + Math.PI * 2 : angle, style: getLitter(item.style).id }); }
      state.nextLitterAt = validTimestamp(saved.nextLitterAt) && saved.nextLitterAt > 0 ? saved.nextLitterAt : timestamp + 65_000; state.lastLitterStyle = LITTER.find(item => item.id === saved.lastLitterStyle)?.id ?? state.litter.at(-1)?.style ?? null;
    }
    state.swiped = saved.swiped === true; state.settings.sound = !!saved.settings?.sound; state.settings.reducedMotion = !!saved.settings?.reducedMotion; return state;
  } catch { return newGame(timestamp); }
}
