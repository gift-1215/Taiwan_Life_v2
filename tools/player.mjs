// A careful player who gives the island three hours a day: collects, photographs, answers, upgrades what pays off.
import { ANIMALS, HABITATS } from '../src/data.js';
import { ANIMAL_MILESTONES, FIELD_HEART_MS, HABITAT_MILESTONES, advance, advanceFieldHearts, answerQuestion, clearLitter, collectFieldHeart, familiarity, familiarityTotal, isAnimalUnlocked, newGame, nextHabitat, nextQuestion, rankOf, rates, restoreHabitat, restoredCount, schedulePhoto, upgrade, upgradeQuote } from '../src/game.js';
import { claimMission, recordEvent, refillMissions } from '../src/missions.js';
import { featherNow, plantTree, ripeTrees, takeFeather, treeOffers, welcome } from '../src/birds.js';

const IMAGE = 'data:image/jpeg;base64,YQ==', DAY = 86_400_000, HOUR = 3_600_000;
export const SESSIONS = [[8, 60], [13, 60], [20, 60]];
export class Player {
  constructor(seed = 7, { step = 4000, start = Date.UTC(2027, 0, 1), sessions = SESSIONS } = {}) { Object.assign(this, { seed, step, start, sessions, state: newGame(start), day: 0, session: 0, active: 0, news: [], homes: [] }); this.now = this.at(0, 0); this.state.lastTick = this.now; this.left = sessions[0][1] * 60_000; this.photoAt = this.lookAt = this.quizAt = 0; this.quotes = new Map(); }
  at(day, session) { return this.start + day * DAY + this.sessions[session][0] * HOUR; }
  random = () => (this.seed = (this.seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  pick(list) { return list[Math.floor(this.random() * list.length)]; }
  say(what) { this.news.push({ what, day: (this.now - this.start) / DAY, minutes: this.active / 60_000 }); }
  copy() { const p = Object.assign(Object.create(Player.prototype), this); p.state = structuredClone(this.state); p.news = [...this.news]; p.homes = [...this.homes]; p.quotes = new Map(); p.random = () => (p.seed = (p.seed * 1664525 + 1013904223) >>> 0) / 4294967296; return p; }
  tick() {
    const { state, random } = this;
    if (this.left <= 0) { state.fieldHearts = {}; if (++this.session >= this.sessions.length) { this.session = 0; this.day++; } this.now = Math.max(this.now, this.at(this.day, this.session)); this.left = this.sessions[this.session][1] * 60_000; }
    this.now += this.step; this.left -= this.step; this.active += this.step; const { now } = this, seconds = this.step / 1000, chance = p => random() < 1 - (1 - p) ** seconds;
    const { printed } = advance(state, now, random); if (printed) { recordEvent(state, { type: 'photo', ...printed.photo, pair: printed.pair }); if (printed.fresh) this.say(`photo ${printed.photo.animal}:${printed.photo.behavior}`); if (printed.pair) this.say(`pair ${printed.pair.id}`); if (printed.term) this.say(`term ${printed.term.name}`); }
    // Only the animals on the screen can be reached.
    let reached = 0; for (const [key, heart] of Object.entries(state.fieldHearts)) if (reached < 9 && now >= heart.opensAt && now < heart.opensAt + FIELD_HEART_MS) { reached++; if (chance(.12) && collectFieldHeart(state, key, now)) recordEvent(state, { type: 'hearts' }); }
    advanceFieldHearts(state, now, random); if (state.litter.length && chance(.04)) { clearLitter(state, state.litter[0].id); recordEvent(state, { type: 'litter' }); }
    if (now >= this.photoAt && restoredCount(state) && !state.printing) this.photograph();
    if (now >= this.quizAt) { this.quizAt = now + 50_000; const open = ANIMALS.filter(({ id }) => isAnimalUnlocked(state, id) && familiarity(state, id).canAnswer); if (open.length && random() < .5) { const { id } = this.pick(open), q = nextQuestion(state, id, random), right = random() < .8, result = answerQuestion(state, id, q, right); if (result?.right) recordEvent(state, { type: 'quiz', animal: id }); } }
    if (now < this.lookAt) return; this.lookAt = now + 8000; refillMissions(state, random); const known = familiarityTotal(state); if (known > (this.known ?? 0)) this.say('a species known better'); this.known = known; const { rank } = rankOf(state); if (rank > (this.rank ?? 1)) this.say(`rank ${rank}`); this.rank = rank;
    for (const mission of [...state.missions]) if (mission.progress >= mission.goal) claimMission(state, mission.id, now, random);
    this.tendTrees(); const next = nextHabitat(state); if (next?.canRestore) { restoreHabitat(state, next.habitat.id, now); this.homes.push({ id: next.habitat.id, day: (now - this.start) / DAY, minutes: this.active / 60_000, xp: state.xp }); this.say(`home ${next.habitat.id}`); }
    this.spend(nextHabitat(state));
  }
  // Picks up a feather, plants what the birds want, and goes to see them come.
  tendTrees() {
    const { state, now } = this, feather = featherNow(state); if (feather) { takeFeather(state, feather.bird); this.say(`feather ${feather.bird}`); }
    for (const { id } of HABITATS) for (const { bird, home, tree } of treeOffers(state, id)) if (!tree && plantTree(state, home, bird, now)) { recordEvent(state, { type: 'tree', area: home, animal: bird }); this.say(`tree ${home}:${bird}`); }
    for (const { key } of ripeTrees(state, now)) { welcome(state, key, now); this.say(`birds ${key}`); }
  }
  photograph() {
    const { state, random } = this; this.photoAt = this.now + 50_000; const seen = ANIMALS.filter(({ id }) => isAnimalUnlocked(state, id)).flatMap(animal => animal.behaviors.map(behavior => ({ animal, behavior }))), fresh = seen.filter(({ animal, behavior }) => !state.photos[`${animal.id}:${behavior.key}`]), better = seen.filter(({ animal, behavior }) => state.photos[`${animal.id}:${behavior.key}`]?.stars < 3);
    const { animal, behavior } = this.pick(fresh.length && random() < .6 ? fresh : better.length && random() < .6 ? better : seen); if (random() >= [.8, .45, .2][behavior.rare - 1]) return; const wanted = state.missions.some(({ type, progress, goal }) => type === 'pair' && progress < goal), other = random() < (wanted ? .2 : .05) ? this.pick(ANIMALS.filter(({ id }) => id !== animal.id && isAnimalUnlocked(state, id)))?.id : null; schedulePhoto(state, animal.id, behavior.key, IMAGE, this.now, random() < .6 ? 'good' : 'far', { companion: other });
  }
  // Prices only change with the level and the number of homes, so each is worked out once.
  quote(id, type) { const entry = this.state.habitats[id]; if (!entry) return null; const mark = `${type === 'habitat' ? entry.level : entry.animalLevel}/${restoredCount(this.state)}/${Math.floor(this.active / 600_000)}`, key = `${id}:${type}`; let kept = this.quotes.get(key); if (kept?.mark !== mark) this.quotes.set(key, kept = { mark, quote: upgradeQuote(this.state, id, type) }); return kept.quote; }
  // Buys what pays for itself well before the next home does; otherwise saves.
  spend(next) {
    const { state } = this, income = rates(state).energy, ranked = !next || rankOf(state).rank >= next.requiredRank, wait = next && ranked ? Number(next.cost - state.energy) / Number(income || 1n) : 1e9;
    for (let i = 0; i < 12; i++) {
      let best = null, value = 0; for (const { id } of HABITATS) for (const type of ['habitat', 'animal']) { const quote = this.quote(id, type); if (!quote || quote.from === quote.to || state[quote.currency] < quote.cost) continue; const pays = type === 'animal' ? 1 : Number(quote.yield.energy) / Number(quote.cost), marks = type === 'animal' ? ANIMAL_MILESTONES : HABITAT_MILESTONES, near = marks.includes(quote.to) ? 3 : 1; if (type === 'habitat' && pays * Math.max(600, wait) * .5 * near < 1) continue; const v = pays * near; if (v > value) { value = v; best = { id, type, quote }; } }
      if (!best) return; const { id, type } = best, done = upgrade(state, id, type); if (type === 'habitat') recordEvent(state, { type: 'upgrade', area: id, level: state.habitats[id].level }); for (const mark of done.milestones) this.say(`${type} ${id} ${mark}`); if (done.grown) this.say(`plants ${id}`);
    }
  }
}
