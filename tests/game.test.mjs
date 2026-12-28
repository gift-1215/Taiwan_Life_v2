import { existsSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ANIMALS, HABITATS, PLANTS, getHabitat, getPlant, isSea } from '../src/data.js';
import { BIRDS, featherNow, flockOf, isBird, plantTree, ripeTrees, takeFeather, treeOffers, treeQuote, welcome } from '../src/birds.js';
import { TUTORIAL_LENGTH } from '../src/missions.js';
import { formatAmount, formatRate, percentOf, whole } from '../src/amount.js';
import { ANIMAL_MILESTONES, FAMILIARITY_BONUS, FIELD_HEART_INTERVAL_MS, FIELD_HEART_MS, HABITAT_MILESTONES, HOME_XP, ISLAND_DAY_MS, MAX_HABITAT_LEVEL, MIGRATION_MS, OFFLINE_LIMIT_MS, PHOTO_PRINT_MS, RANK_XP, REPEAT_PHOTO_MS, RING_BONUS, UNATTENDED_HEART_PERCENT, advance, advanceFieldHearts, answerQuestion, clearLitter, collectFieldHeart, collectionMultiplier, familiarity, gainXp, growRing, habitatRates, inviteMigration, isAnimalUnlocked, islandTime, migrationReward, newGame, nextHabitat, nextQuestion, plantDiscoveries, priceOf, rankOf, rates, residentCount, restoreHabitat, restoreSave, restoredCount, ringOffer, schedulePhoto, serialize, termSurvey, upgrade, upgradeQuote } from '../src/game.js';
import { currentTerm } from '../src/terms.js';

const JPEG = 'data:image/jpeg;base64,YQ==';
const readyGame = () => { const state = newGame(0); restoreHabitat(state, 'foothill', 0); return state; };
// Grant whatever the next home asks for, then bring it back.
const restoreNext = (state, timestamp = 0) => { const { habitat, cost, requiredRank } = nextHabitat(state); state.xp = Math.max(state.xp, RANK_XP[requiredRank - 1]); if (state.energy < cost) state.energy = cost; return restoreHabitat(state, habitat.id, timestamp); };
const restoreAll = state => { while (nextHabitat(state)) assert.ok(restoreNext(state)); };
const photograph = (state, animal, behavior, at, framing = 'far', more) => { assert.ok(schedulePhoto(state, animal, behavior, JPEG, at, framing, more)); return advance(state, at + PHOTO_PRINT_MS).printed; };

test('數字一路用 a、b、c……z，再接 aa', () => {
  assert.equal(formatAmount(whole(999)), '999');
  assert.equal(formatAmount(whole(1000)), '1.00a');
  assert.equal(formatAmount(whole(123_456)), '123a');
  assert.equal(formatAmount(whole(10n ** 6n)), '1.00b');
  assert.equal(formatAmount(whole(10n ** 78n)), '1.00z');
  assert.equal(formatAmount(whole(10n ** 81n)), '1.00aa');
  assert.equal(formatAmount(whole(10n ** 84n)), '1.00ab');
  assert.doesNotMatch(formatRate(rates(readyGame()).energy), /[KMBT萬億兆]/);
  assert.equal(percentOf(whole(1), whole(1000)), .1);
});

test('一次只有一個「找回」，照順序走；等級和生命力都要達到', () => {
  const state = newGame(100);
  assert.equal(nextHabitat(state).habitat.id, 'foothill');
  assert.equal(restoreHabitat(state, 'dune', 100), null);
  assert.equal(restoreHabitat(state, 'foothill', 100).animal, 'muntjac');
  const { habitat, cost } = nextHabitat(state);
  assert.equal(habitat.id, HABITATS[1].id);
  state.energy = cost; assert.equal(restoreHabitat(state, habitat.id, 200), null, 'the rank is not reached yet');
  state.xp = RANK_XP[1]; state.energy--; assert.equal(restoreHabitat(state, habitat.id, 200), null, 'one life-force short');
  state.energy++; assert.ok(restoreHabitat(state, habitat.id, 200)); assert.equal(state.energy, 0n);
  restoreAll(state); assert.equal(nextHabitat(state), null); assert.equal(restoredCount(state), HABITATS.length);
});

test('每找回一個家，數字就往前走一個字母', () => {
  const letters = HABITATS.map((_, n) => priceOf(n)).slice(2).map(cost => formatAmount(cost).replace(/[\d.]/g, ''));
  for (let i = 1; i < letters.length; i++) assert.ok(letters[i].charCodeAt(0) - letters[i - 1].charCodeAt(0) >= 1, letters.join(' '));
  const state = readyGame(), alone = rates(state).energy; restoreNext(state); restoreNext(state);
  assert.ok(habitatRates(HABITATS[0], state.habitats.foothill, state).energy > alone * 1000n, 'the first homes grow along');
});

test('離開時以一半速度累積，最多 8 小時，時間倒退不會重複給', () => {
  const state = readyGame(), { energy } = rates(state);
  advance(state, OFFLINE_LIMIT_MS * 3); const got = state.energy;
  assert.ok(got <= energy * 28_800n * 51n / 100n && got >= energy * 28_800n * 49n / 100n, `${got} of ${energy * 28_800n}`);
  assert.equal(state.hearts, 0n); advance(state, 0); advance(state, OFFLINE_LIMIT_MS * 3); assert.equal(state.energy, got);
});

test('照顧棲地和動物各用一種資源，里程碑帶來植物和新同伴，升到頂就停', () => {
  const state = readyGame(), entry = state.habitats.foothill; entry.level = 9; state.energy = state.hearts = whole(10n ** 30n);
  const quote = upgradeQuote(state, 'foothill', 'habitat'), before = rates(state).energy, balance = state.energy;
  assert.equal(plantDiscoveries(state).has('cherry'), false); assert.deepEqual(upgrade(state, 'foothill', 'habitat').milestones, [10]);
  assert.equal(state.energy, balance - quote.cost); assert.equal(plantDiscoveries(state).has('cherry'), true); assert.ok(rates(state).energy * 10n > before * 13n);
  entry.animalLevel = 5; const hearts = state.hearts; assert.deepEqual(upgrade(state, 'foothill', 'animal').milestones, [6]); assert.ok(state.hearts < hearts); assert.equal(residentCount(entry.animalLevel), 2);
  assert.equal(residentCount(ANIMAL_MILESTONES.at(-1)), 5); assert.equal(HABITAT_MILESTONES.at(-1), MAX_HABITAT_LEVEL);
  entry.level = MAX_HABITAT_LEVEL; assert.equal(upgradeQuote(state, 'foothill', 'habitat').canUpgrade, false); assert.equal(upgrade(state, 'foothill', 'habitat'), null);
});

test('親手收愛心拿全額，沒人收的只拿四成', () => {
  const state = readyGame(); state.habitats.foothill.animalLevel = 6; const picks = [0, .8]; assert.equal(advanceFieldHearts(state, 0, () => picks.shift()), 0n);
  const first = state.fieldHearts['muntjac:0'], second = state.fieldHearts['muntjac:1']; assert.equal(collectFieldHeart(state, 'muntjac:0', first.opensAt - 1), 0n);
  const at = first.opensAt + 500, reward = collectFieldHeart(state, 'muntjac:0', at); assert.equal(reward, habitatRates(HABITATS[0], state.habitats.foothill, state).heartYield); assert.equal(first.opensAt, at + FIELD_HEART_INTERVAL_MS);
  const expiration = second.opensAt + FIELD_HEART_MS; assert.equal(collectFieldHeart(state, 'muntjac:1', expiration), 0n); assert.equal(advanceFieldHearts(state, expiration), reward * UNATTENDED_HEART_PERCENT / 100n);
  assert.deepEqual(restoreSave(serialize(state), expiration).fieldHearts, {});
});

test('照片一到三顆星：拍到、構圖剛好、活躍時段；太遠或在水下不算，差的不會蓋掉好的', () => {
  const state = readyGame(), quiet = 1000 + PHOTO_PRINT_MS;
  assert.equal(schedulePhoto(state, 'muntjac', 'walk', JPEG, 1000, 'tiny'), null); assert.equal(schedulePhoto(state, 'muntjac', 'walk', JPEG, 1000, 'under'), null);
  const first = photograph(state, 'muntjac', 'walk', 1000); assert.ok(first.fresh && first.reward > 0n); assert.equal(first.photo.stars, 1); assert.deepEqual(state.unreadPhotos, ['muntjac:walk']);
  assert.equal(photograph(state, 'muntjac', 'walk', quiet).reward, 0n, 'rapid repeats are worth nothing');
  const good = photograph(state, 'muntjac', 'walk', quiet + REPEAT_PHOTO_MS * 2, 'good'); assert.ok(good.photo.stars >= 2 && good.gained > 0); const best = state.photos['muntjac:walk'];
  assert.equal(photograph(state, 'muntjac', 'walk', quiet + REPEAT_PHOTO_MS * 4, 'far').kept, true); assert.equal(state.photos['muntjac:walk'], best);
  const stars = [0, 340_000, 460_000, 680_000].map(at => { const s = readyGame(); return photograph(s, 'muntjac', 'walk', at, 'good').photo.stars; }); assert.ok(stars.includes(3) && stars.includes(2), stars.join());
});

test('兩種動物同框會多收一張同框照，每一對只算第一次', () => {
  const state = readyGame(); restoreNext(state); assert.equal(photograph(state, 'muntjac', 'walk', 0, 'good', { companion: 'bear' }).pair, null, 'the bear is not back yet');
  const first = photograph(state, 'muntjac', 'walk', 20_000, 'good', { companion: 'hare' }); assert.deepEqual([...first.pair.animals].sort(), ['hare', 'muntjac']); assert.equal(photograph(state, 'hare', 'walk', 40_000, 'good', { companion: 'muntjac' }).pair, null);
  assert.ok(familiarity(state, 'hare').steps.at(-1)); assert.deepEqual(Object.keys(restoreSave(serialize(state), 60_000).pairs), Object.keys(state.pairs));
});

test('筆記答錯：第一次換一題，第二次要先拍一張新照片', () => {
  const state = readyGame(), low = () => 0; assert.equal(nextQuestion(state, 'muntjac', low), null, 'observe before answering');
  photograph(state, 'muntjac', 'walk', 0); const first = nextQuestion(state, 'muntjac', low); assert.deepEqual(answerQuestion(state, 'muntjac', first, false), { right: false, locked: false });
  const second = nextQuestion(state, 'muntjac', low, first); assert.notEqual(second, first, 'another question'); assert.equal(answerQuestion(state, 'muntjac', second, false).locked, true); assert.equal(nextQuestion(state, 'muntjac', low), null);
  assert.equal(restoreSave(serialize(state), 0).quizzes.muntjac.locked, true, 'closing the game is no way round'); photograph(state, 'muntjac', 'walk', 20_000); assert.ok(nextQuestion(state, 'muntjac', low) !== null);
  const right = answerQuestion(state, 'muntjac', first, true); assert.ok(right.right && right.xp > 0); assert.equal(answerQuestion(state, 'muntjac', first, true), null, 'only counted once');
});

test('越熟悉一種動物，全島生命力越高；拍到更多行為才有更多題目', () => {
  const state = readyGame(), { behaviors } = ANIMALS.find(({ id }) => id === 'muntjac'); assert.equal(familiarity(state, 'muntjac').done, 1); assert.equal(familiarity(state, 'bear').done, 0);
  photograph(state, 'muntjac', 'walk', 0); const { open } = familiarity(state, 'muntjac'); assert.equal(collectionMultiplier(state), 100 + FAMILIARITY_BONUS); let at = 0;
  for (const { key } of behaviors.slice(1)) photograph(state, 'muntjac', key, at += 30_000, 'good'); assert.ok(familiarity(state, 'muntjac').open > open);
  for (let i = 0; i < 5; i++) answerQuestion(state, 'muntjac', nextQuestion(state, 'muntjac', () => 0), true); assert.equal(familiarity(state, 'muntjac').solved, 5); assert.equal(collectionMultiplier(restoreSave(serialize(state), at + 60_000)), collectionMultiplier(state));
});

test('鳥不會自己冒出來：先撿到羽毛，種下牠要的樹，長好了才飛來', () => {
  const birds = Object.keys(BIRDS), state = newGame(0); assert.deepEqual(birds.sort(), ['barbet', 'eagle', 'magpie', 'pheasant']); assert.ok(HABITATS.every(({ animal }) => !isBird(animal)));
  restoreHabitat(state, 'foothill', 0); assert.equal(featherNow(state), null, 'the first lessons come first'); state.tutorial = TUTORIAL_LENGTH; assert.deepEqual(featherNow(state), { bird: 'magpie', home: 'foothill' });
  assert.equal(plantTree(state, 'foothill', 'magpie', 0), null, 'nobody knows yet what it wants'); assert.ok(takeFeather(state, 'magpie')); assert.equal(takeFeather(state, 'magpie'), false); assert.equal(featherNow(state), null); assert.deepEqual(treeOffers(state, 'foothill').map(({ bird }) => bird), ['magpie']);
  state.energy = 0n; assert.equal(plantTree(state, 'foothill', 'magpie', 0), null); const { cost, minutes } = treeQuote(state, 'foothill', 'magpie'); state.energy = cost; assert.ok(plantTree(state, 'foothill', 'magpie', 0)); assert.equal(state.energy, 0n); assert.equal(plantTree(state, 'foothill', 'magpie', 0), null, 'one of a kind in each home');
  assert.equal(isAnimalUnlocked(state, 'magpie'), false); assert.equal(welcome(state, 'foothill:magpie', minutes * 60_000 - 1), null); assert.equal(ripeTrees(state, minutes * 60_000 - 1).length, 0);
  // Grows on while the game is closed.
  const later = restoreSave(serialize(state), minutes * 60_000), before = rates(later).energy; assert.equal(ripeTrees(later, minutes * 60_000).length, 1); const { count } = welcome(later, 'foothill:magpie', minutes * 60_000); assert.equal(count, 3); assert.ok(isAnimalUnlocked(later, 'magpie')); assert.ok(rates(later).energy > before);
  assert.equal(isAnimalUnlocked(later, 'barbet'), false); assert.equal(featherNow(later), null); restoreAll(later); assert.equal(isAnimalUnlocked(later, 'barbet'), false, 'more homes alone bring no birds'); assert.equal(featherNow(later).bird, 'barbet');
  for (const [bird, { plant, homes }] of Object.entries(BIRDS)) { assert.ok(getPlant(plant), plant); assert.ok(homes.length >= 3 && homes.every(id => getHabitat(id) && !isSea(id))); takeFeather(later, bird); for (const home of homes) { later.energy = 10n ** 99n; if (!later.trees[`${home}:${bird}`]) { assert.ok(plantTree(later, home, bird, 1e7)); assert.ok(welcome(later, `${home}:${bird}`, 1e9)); } } assert.equal(flockOf(later, bird), BIRDS[bird].first + homes.length - 1); }
  assert.ok(ANIMALS.every(({ id }) => isAnimalUnlocked(later, id))); assert.equal(featherNow(later), null);
});

test('舊存檔裡拍過的鳥會留下來，還沒拍到的從羽毛開始', () => {
  const state = newGame(0); restoreAll(state); state.tutorial = TUTORIAL_LENGTH; const { trees, feathers, lodgers, ...old } = JSON.parse(serialize(state)); void trees; void feathers; void lodgers; for (const id of ['cape', 'ridge', 'log-valley']) delete old.habitats[id];
  old.photos = { 'magpie:rest': { animal: 'magpie', behavior: 'rest', stars: 2, takenAt: 5, readyAt: 6 }, 'eagle:soar': { animal: 'eagle', behavior: 'soar', stars: 1, takenAt: 5, readyAt: 6 } }; const kept = restoreSave(old, 100);
  assert.deepEqual(Object.keys(kept.photos).sort(), ['eagle:soar', 'magpie:rest']); assert.equal(flockOf(kept, 'magpie'), 3); assert.equal(flockOf(kept, 'eagle'), 1, 'it stays although no home for its tree is back'); assert.equal(flockOf(kept, 'barbet'), 0); assert.equal(featherNow(kept).bird, 'barbet');
  const again = restoreSave(serialize(kept), 200); assert.deepEqual([again.trees, again.feathers, again.lodgers], [kept.trees, kept.feathers, kept.lodgers]);
  const broken = JSON.parse(serialize(kept)); broken.trees = { 'foothill:magpie': { plantedAt: 'x' }, 'dune:magpie': { plantedAt: 0, ripeAt: 1 }, 'foothill:dodo': { plantedAt: 0, ripeAt: 1 }, 'gorge:magpie': { plantedAt: 5, ripeAt: 9e15 } }; const read = restoreSave(broken, 200); assert.deepEqual(Object.keys(read.trees), ['gorge:magpie']); assert.ok(read.trees['gorge:magpie'].ripeAt <= 5 + 180 * 60_000);
});

test('全部找回以後可以一直長年輪，越長越貴', () => {
  const state = readyGame(); assert.equal(ringOffer(state), null); restoreAll(state); state.energy = 0n; assert.equal(growRing(state), false); const { cost } = ringOffer(state), before = collectionMultiplier(state); state.energy = cost; assert.ok(growRing(state)); assert.equal(state.energy, 0n); assert.equal(collectionMultiplier(state), before + RING_BONUS); assert.ok(ringOffer(state).cost > cost); assert.equal(restoreSave(serialize(state), 0).rings, 1);
});

test('節氣調查跟著日期換，拍滿五張蓋一個章', () => {
  assert.equal(currentTerm(new Date(2026, 11, 25)).name, '冬至'); const day = new Date(2026, 11, 25, 12).getTime(), state = newGame(day); restoreHabitat(state, 'foothill', day); const term = termSurvey(state, day), animal = term.known ? term.animal : 'muntjac', { key } = ANIMALS.find(({ id }) => id === animal).behaviors[0]; let last;
  for (let i = 0; i < 5; i++) last = photograph(state, animal, key, day + i * 60_000); assert.equal(last.term.name, '冬至'); assert.equal(state.termStamps.length, 1); assert.equal(photograph(state, animal, key, day + 600_000).term, null);
});

test('升級給觀察點數當禮物，跨兩級也只回報一次', () => {
  const state = readyGame(); assert.equal(rankOf(state).rank, 1); assert.equal(gainXp(state, RANK_XP[1] - 1), null); assert.equal(gainXp(state, 1).rank, 2); assert.ok(state.hearts > 0n); assert.equal(gainXp(state, RANK_XP[3]).rank, 4); state.xp = RANK_XP.at(-1) + 500; assert.equal(rankOf(state).percent, 100);
});

test('海漂垃圾留在存檔，清理每件只能領一次；時段循環會自動繼續', () => {
  const state = readyGame(); assert.equal(advance(state, 65_000, () => .9).spawned, true); assert.equal(new Set(state.litter.map(item => item.id)).size, 3); const [first, ...others] = state.litter; assert.ok(clearLitter(state, first.id) > 0n); assert.equal(clearLitter(state, first.id), 0n); assert.deepEqual(restoreSave(serialize(state), 66_000).litter, others);
  assert.deepEqual([0, 329_999, 330_000, 450_000, 675_000, ISLAND_DAY_MS].map(time => islandTime(time + 1000, 1000)), ['day', 'day', 'dusk', 'night', 'dawn', 'day']);
});

test('瓶中信開啟一次過境，重開或離線時回饋也只發放一次', () => {
  const state = readyGame(); assert.equal(inviteMigration(state, 20_000), false); while (!state.habitats['fern-ridge']) restoreNext(state, 20_000); const now = state.nextBottleAt; assert.ok(advance(state, now, () => .42).bottleArrived); assert.ok(inviteMigration(state, now, () => .28)); assert.equal(inviteMigration(state, now), false);
  const reward = migrationReward(state), reloaded = restoreSave(serialize(state), now + MIGRATION_MS); assert.equal(advance(reloaded, now + MIGRATION_MS - 1).passage, null); assert.deepEqual(advance(reloaded, now + MIGRATION_MS).passage, reward); assert.equal(advance(reloaded, now + MIGRATION_MS + 1).passage, null);
});

test('存檔不含照片，備份檔才有；損壞或太舊的存檔可安全開局', () => {
  const state = readyGame(); restoreNext(state); photograph(state, 'muntjac', 'walk', 0); state.energy = whole(10n ** 60n); const text = serialize(state); assert.ok(!text.includes(JPEG)); assert.ok(serialize(state, () => JPEG).includes(JPEG));
  const copy = restoreSave(text, 30_000); assert.equal(copy.energy, state.energy); assert.equal(copy.xp, state.xp); assert.deepEqual(copy.habitats, state.habitats); assert.equal(copy.photos['muntjac:walk'].stars, 1); assert.deepEqual(restoreSave('{bad', 0), newGame(0)); assert.deepEqual(restoreSave({ version: 1 }, 0), newGame(0));
});

test('改版前的存檔保住棲地、動物、潟湖和相簿，進度接著算', () => {
  const habitats = Object.fromEntries(['foothill', 'rain-pool', 'dune', 'rain-tree', 'fern-ridge'].map((id, i) => [id, { level: [50, 42, 40, 28, 3][i], animalLevel: 12, restoredAt: 0, order: i }])), photo = { animal: 'muntjac', behavior: 'walk', image: JPEG, stars: 1, framed: true, takenAt: 0, readyAt: 6000 };
  const state = restoreSave({ version: 2, economyRevision: 3, energy: '3750000', hearts: '5000', lastTick: 1000, habitats, lagoon: { restoredAt: 5 }, photos: { 'muntjac:walk': photo }, quizzes: { muntjac: true }, settings: {} }, 2000), next = nextHabitat(state);
  assert.deepEqual(Object.keys(state.habitats).sort(), ['dune', 'fern-ridge', 'foothill', 'rain-pool', 'spoonbill-lagoon']); assert.equal(state.photos['muntjac:walk'].stars, 2); assert.equal(state.photos['muntjac:walk'].image, JPEG); assert.equal(state.xp, HOME_XP[4], 'as far along as the homes that are back'); assert.ok(next.rank < next.requiredRank); assert.ok(state.energy < next.cost && state.energy > 0n && state.migrated); assert.equal(restoreSave(serialize(state), 2000).energy, state.energy);
});

test('圖鑑裡每種動物和植物都有圖像', () => { for (const { id, name } of [...ANIMALS, ...PLANTS]) assert.ok(existsSync(new URL(`../src/portraits/${id}.webp`, import.meta.url)), name); });
