import { existsSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ANIMALS, HABITATS, PLANTS, REGIONS, TRAITS } from '../src/data.js';
import { whole, formatAmount, percentOf } from '../src/amount.js';
import { newGame, advance, restoreHabitat, rates, habitatChoices, restoredCount, upgradeQuote, upgrade, habitatRates, plantDiscoveries, residentCount, schedulePhoto, starTotal, collectionMultiplier, familiarity, islandProgress, passQuiz, rankOf, gainXp, inviteMigration, migrationReward, MIGRATION_MS, clearLitter, advanceFieldHearts, collectFieldHeart, islandTime, restoreSave, serialize, inviteSpoonbills, lagoonOffer, restoreLagoon, OFFLINE_LIMIT_MS, FIELD_HEART_MS, FIELD_HEART_INTERVAL_MS, ISLAND_DAY_MS, PHOTO_PRINT_MS, MAX_HABITAT_LEVEL, RANK_XP, SPOONBILL_APPROACH_MS, SPOONBILL_COOLDOWN_MS, SPOONBILL_EXIT_MS, SPOONBILL_STAY_MS, UNATTENDED_HEART_PERCENT, FAMILIARITY_BONUS, REPEAT_PHOTO_MS, WILD_TREES, treeOffer, plantTree } from '../src/game.js';
import { QUIZZES } from '../src/quiz.js';

const SAMPLE_JPEG = 'data:image/jpeg;base64,YQ==';
const readyGame = () => {
  const state = newGame(0);
  restoreHabitat(state, 'foothill', 0);
  return state;
};
// Grant whatever the next habitat asks for, then restore it.
const restoreNext = (state, id = habitatChoices(state)[0].habitat.id, timestamp = 0) => {
  const { cost, requiredRank } = habitatChoices(state)[0];
  state.xp = Math.max(state.xp, RANK_XP[requiredRank - 1]);
  if (state.energy < cost) state.energy = cost;
  return restoreHabitat(state, id, timestamp);
};
const photograph = (state, animal, behavior, at, framing = 'far') => {
  assert.ok(schedulePhoto(state, animal, behavior, SAMPLE_JPEG, at, framing));
  return advance(state, at + PHOTO_PRINT_MS).printed;
};

test('大數字用萬、億、兆，讀起來和平常說話一樣', () => {
  assert.equal(formatAmount(whole(999)), '999');
  assert.equal(formatAmount(whole(9_999)), '9,999');
  assert.equal(formatAmount(whole(10_000)), '1萬');
  assert.equal(formatAmount(whole(123_456)), '12.3萬');
  assert.equal(formatAmount(whole(99_999_999)), '9,999萬');
  assert.equal(formatAmount(whole(1_234_567_890)), '12.3億');
  assert.equal(formatAmount(whole(10n ** 12n)), '1兆');
  assert.equal(formatAmount(500n), '0.5');
  assert.equal(percentOf(whole(1), whole(1000)), .1);
});

test('第一個棲地免費，之後每次有兩到三個選擇，等級和生命力都要達到', () => {
  const state = newGame(100);
  assert.deepEqual(habitatChoices(state).map(({ habitat }) => habitat.id), ['foothill']);
  assert.equal(restoreHabitat(state, 'rain-tree', 100), null);
  assert.equal(restoreHabitat(state, 'foothill', 100).animal, 'muntjac');
  const choices = habitatChoices(state);
  assert.deepEqual(choices.map(({ habitat }) => habitat.id), ['rain-tree', 'rain-pool']);
  assert.equal(choices[0].cost, choices[1].cost);
  state.energy = choices[0].cost;
  assert.equal(restoreHabitat(state, 'rain-pool', 200), null, 'the rank is not reached yet');
  state.xp = RANK_XP[1];
  state.energy--;
  assert.equal(restoreHabitat(state, 'rain-pool', 200), null, 'one life-force short');
  state.energy++;
  assert.equal(restoreHabitat(state, 'rain-pool', 200).animal, 'frog');
  assert.equal(state.energy, 0n);
  assert.deepEqual(habitatChoices(state).map(({ habitat }) => habitat.id), ['rain-tree', 'dune']);
  while (restoredCount(state) < HABITATS.length) assert.ok(restoreNext(state));
  assert.deepEqual(habitatChoices(state), []);
});

test('先選哪個棲地都不吃虧，早期的棲地會跟著新棲地一起成長', () => {
  const grow = order => { const state = readyGame(); for (const id of order) assert.ok(restoreNext(state, id)); return rates(state).energy; };
  const one = Number(grow(['rain-tree', 'rain-pool', 'dune'])), other = Number(grow(['rain-pool', 'dune', 'rain-tree']));
  assert.ok(Math.abs(one - other) / one < .1, `${one} against ${other}`);
  const state = readyGame(), alone = habitatRates(HABITATS[0], state.habitats.foothill, state).energy;
  restoreNext(state); restoreNext(state);
  assert.ok(habitatRates(HABITATS[0], state.habitats.foothill, state).energy > alone * 3n);
});

test('離線最多累積 8 小時生命力，時間倒退不會重複給', () => {
  const state = readyGame(), { energy } = rates(state);
  advance(state, OFFLINE_LIMIT_MS * 3);
  assert.equal(state.energy, energy * 28_800n);
  assert.equal(state.hearts, 0n);
  const before = state.energy;
  advance(state, 0);
  advance(state, OFFLINE_LIMIT_MS * 3);
  assert.equal(state.energy, before);
});

test('照顧棲地和動物各用一種資源，里程碑帶來植物和新同伴，升到頂就停', () => {
  const state = readyGame(), entry = state.habitats.foothill;
  entry.level = 9;
  state.energy = state.hearts = whole(10n ** 15n);
  const quote = upgradeQuote(state, 'foothill', 'habitat'), before = rates(state).energy, balance = state.energy;
  assert.equal(plantDiscoveries(state).has('cherry'), false);
  assert.deepEqual(upgrade(state, 'foothill', 'habitat').milestones, [10]);
  assert.equal(state.energy, balance - quote.cost);
  assert.equal(rates(state).energy - before, quote.yield.energy);
  assert.ok(rates(state).energy * 10n > before * 13n);
  assert.equal(plantDiscoveries(state).has('cherry'), true);
  entry.animalLevel = 5;
  const hearts = state.hearts;
  assert.deepEqual(upgrade(state, 'foothill', 'animal').milestones, [6]);
  assert.ok(state.hearts < hearts);
  assert.equal(residentCount(entry.animalLevel), 2);
  entry.level = MAX_HABITAT_LEVEL;
  assert.equal(upgradeQuote(state, 'foothill', 'habitat').canUpgrade, false);
  assert.equal(upgrade(state, 'foothill', 'habitat'), null);
});

test('親手收愛心拿全額，沒人收的只拿四成', () => {
  const state = readyGame();
  state.habitats.foothill.animalLevel = 6;
  const picks = [0, .8];
  assert.equal(advanceFieldHearts(state, 0, () => picks.shift()), 0n);
  const first = state.fieldHearts['muntjac:0'], second = state.fieldHearts['muntjac:1'];
  assert.equal(collectFieldHeart(state, 'muntjac:0', first.opensAt - 1), 0n);
  const reward = collectFieldHeart(state, 'muntjac:0', first.opensAt + 500);
  assert.equal(reward, habitatRates(HABITATS[0], state.habitats.foothill, state).heartYield);
  assert.equal(first.opensAt, 2500 + FIELD_HEART_INTERVAL_MS);
  assert.equal(collectFieldHeart(state, 'muntjac:0', 2501), 0n);
  const expiration = second.opensAt + FIELD_HEART_MS;
  assert.equal(collectFieldHeart(state, 'muntjac:1', expiration), 0n);
  assert.equal(advanceFieldHearts(state, expiration), reward * UNATTENDED_HEART_PERCENT / 100n);
  assert.deepEqual(restoreSave(serialize(state), expiration).fieldHearts, {});
});

test('每個棲地各有特色，價格相同但強項不同', () => {
  const state = readyGame(), at = id => habitatRates(HABITATS.find(area => area.id === id), { level: 1, animalLevel: 1 });
  assert.ok(at('rain-tree').heartYield > at('foothill').heartYield && at('rain-tree').energy === at('foothill').energy);
  assert.ok(at('rain-pool').energy > at('foothill').energy);
  restoreNext(state, 'rain-pool'); restoreNext(state, 'dune');
  // `dune` is newer, so its scale is larger; compare each with the cost its scale alone would give.
  const price = (id, type) => Number(upgradeQuote(state, id, type).cost);
  assert.ok(price('dune', 'habitat') / price('dune', 'animal') < price('rain-pool', 'habitat') / price('rain-pool', 'animal') * .9);
  assert.deepEqual(Object.keys(TRAITS).sort(), HABITATS.map(({ id }) => id).sort());
});

test('教收愛心時，下一顆幾秒內就會出現；學會以後恢復正常間隔', () => {
  const state = readyGame();
  state.missions = [{ id: 'm1', type: 'hearts', goal: 2, xp: 5, progress: 0, tutorial: true }];
  advanceFieldHearts(state, 1000, () => .99);
  const heart = state.fieldHearts['muntjac:0'];
  assert.ok(heart.opensAt <= 4000);
  assert.ok(collectFieldHeart(state, 'muntjac:0', heart.opensAt) > 0n);
  assert.ok(heart.opensAt <= 7000);
  state.missions = [];
  collectFieldHeart(state, 'muntjac:0', heart.opensAt);
  assert.ok(heart.opensAt >= FIELD_HEART_INTERVAL_MS);
});

test('遠到看不清楚的照片不算，構圖不好的也不會蓋掉原本的好照片', () => {
  const state = readyGame();
  assert.equal(schedulePhoto(state, 'muntjac', 'walk', SAMPLE_JPEG, 1000, 'tiny'), null);
  assert.equal(state.printing, null);
  photograph(state, 'muntjac', 'walk', 1000, 'good');
  const best = state.photos['muntjac:walk'];
  const later = photograph(state, 'muntjac', 'walk', 1000 + REPEAT_PHOTO_MS, 'far');
  assert.equal(later.kept, true);
  assert.equal(state.photos['muntjac:walk'], best);
  assert.ok(later.reward > 0n);
  // Keeping the old picture must not reopen the reward for rapid repeats.
  assert.equal(photograph(state, 'muntjac', 'walk', 20_000 + REPEAT_PHOTO_MS, 'far').reward, 0n);
  const saved = restoreSave(serialize(state), 0);
  assert.equal(saved.photos['muntjac:walk'].seenAt, best.seenAt);
  const better = photograph(state, 'muntjac', 'walk', 40_000 + REPEAT_PHOTO_MS * 3, 'good');
  assert.equal(better.kept, false);
  assert.notEqual(state.photos['muntjac:walk'], best);
});

test('全部復育後可以替留白的地方種樹，種完就停', () => {
  const state = readyGame();
  assert.equal(treeOffer(state), null);
  while (restoredCount(state) < HABITATS.length) restoreNext(state);
  state.energy = 0n;
  assert.equal(plantTree(state), false);
  const { cost } = treeOffer(state);
  state.energy = cost;
  assert.ok(plantTree(state));
  assert.equal(state.energy, 0n);
  assert.ok(treeOffer(state).cost > cost);
  // A visiting flock raises income for a while, not the price.
  assert.ok(restoreLagoon(Object.assign(state, { energy: lagoonOffer(state).cost })));
  const price = treeOffer(state).cost, income = rates(state).energy;
  state.lagoon.nextVisitAt = 0;
  assert.ok(inviteSpoonbills(state, state.lastTick));
  state.lastTick = state.lagoon.visit.arrivesAt + 1;
  assert.ok(rates(state).energy > income);
  assert.equal(treeOffer(state).cost, price);
  assert.equal(restoreSave(serialize(state), 0).planted, 1);
  state.planted = WILD_TREES;
  assert.equal(treeOffer(state), null);
});

test('照片顯影後才給獎勵；新行為給經驗，構圖剛好多一半，狂按快門沒有好處', () => {
  const state = readyGame();
  assert.ok(schedulePhoto(state, 'muntjac', 'walk', SAMPLE_JPEG, 100));
  assert.equal(schedulePhoto(state, 'muntjac', 'rest', SAMPLE_JPEG, 100), null, 'one print at a time');
  assert.equal(advance(state, 100 + PHOTO_PRINT_MS - 1).printed, null);
  const first = advance(state, 100 + PHOTO_PRINT_MS).printed;
  assert.ok(first.fresh && first.reward > 0n);
  assert.equal(first.xp, 10);
  assert.deepEqual(state.unreadPhotos, ['muntjac:walk']);
  const again = photograph(state, 'muntjac', 'walk', 20_000, 'good');
  assert.deepEqual([again.fresh, again.reward, again.xp], [false, 0n, 0]);
  const plain = photograph(state, 'muntjac', 'walk', 20_000 + REPEAT_PHOTO_MS), framed = photograph(state, 'muntjac', 'walk', 40_000 + REPEAT_PHOTO_MS * 2, 'good');
  assert.ok(plain.reward > 0n);
  assert.equal(framed.reward, plain.reward * 3n / 2n);
  assert.equal(starTotal(state), 1);
  assert.equal(Object.keys(state.photos).length, 1);
});

test('熟悉度四步：來訪、拍照、筆記、拍齊；每多一步全島生命力都提高', () => {
  const state = readyGame();
  assert.equal(familiarity(state, 'muntjac').done, 1);
  assert.equal(familiarity(state, 'bear').done, 0);
  assert.equal(passQuiz(state, 'muntjac'), null, 'observe before answering');
  let at = 0;
  photograph(state, 'muntjac', 'walk', at);
  assert.equal(collectionMultiplier(state), 100 + FAMILIARITY_BONUS);
  assert.ok(passQuiz(state, 'muntjac'));
  assert.equal(passQuiz(state, 'muntjac'), null, 'only counted once');
  for (const { key } of ANIMALS[0].behaviors.slice(1)) photograph(state, 'muntjac', key, at += 30_000);
  assert.equal(familiarity(state, 'muntjac').done, 4);
  assert.equal(collectionMultiplier(state), 100 + FAMILIARITY_BONUS * 3);
  const copy = restoreSave(serialize(state), at + 60_000);
  assert.equal(collectionMultiplier(copy), collectionMultiplier(state));
  assert.ok(islandProgress(state) > 5 && islandProgress(state) < 15);
});

test('每種動物都有兩題筆記，答對關鍵詞都在同一頁的介紹裡', () => {
  assert.deepEqual(Object.keys(QUIZZES).sort(), ANIMALS.map(({ id }) => id).sort());
  for (const animal of ANIMALS) {
    assert.equal(QUIZZES[animal.id].length, 2);
    for (const { question, options } of QUIZZES[animal.id]) {
      assert.equal(new Set(options).size, 3);
      // Two characters of the right answer in a row must appear in the introduction shown beside the quiz.
      const pairs = [...options[0]].slice(1).map((letter, i) => options[0][i] + letter);
      assert.ok(pairs.some(pair => animal.fact.includes(pair)), `${animal.name}：${question}`);
    }
  }
  for (const area of HABITATS) assert.ok(REGIONS[area.id]);
});

test('升級給觀察點數當禮物，跨兩級也只回報一次', () => {
  const state = readyGame();
  assert.equal(rankOf(state).rank, 1);
  assert.equal(gainXp(state, RANK_XP[1] - 1), null);
  assert.equal(gainXp(state, 1).rank, 2);
  assert.ok(state.hearts > 0n);
  assert.equal(gainXp(state, RANK_XP[3]).rank, 4);
  state.xp = RANK_XP.at(-1) + 500;
  assert.equal(rankOf(state).percent, 100);
});

test('海漂垃圾可同時上岸並留在存檔，清理每件只能領一次', () => {
  const state = readyGame();
  assert.equal(advance(state, 64_999).spawned, false);
  assert.equal(advance(state, 65_000, () => .9).spawned, true);
  assert.equal(state.litter.length, 3);
  assert.equal(new Set(state.litter.map(item => item.id)).size, 3);
  assert.notEqual(state.litter[0].style, state.litter[1].style);
  const [first, ...others] = state.litter, saved = restoreSave(serialize(state), state.nextLitterAt);
  advance(saved, state.nextLitterAt, () => .8);
  assert.deepEqual(saved.litter, state.litter);
  assert.ok(clearLitter(state, first.id) > 0n);
  assert.equal(clearLitter(state, first.id), 0n);
  assert.deepEqual(state.litter, others);
});

test('島上時段循環會隨休息與回訪時間自動繼續', () => {
  assert.equal(islandTime(1000), 'day');
  assert.deepEqual([0, 329_999, 330_000, 450_000, 675_000, ISLAND_DAY_MS].map(time => islandTime(time + 1000, 1000)), ['day', 'day', 'dusk', 'night', 'dawn', 'day']);
});

test('存檔保留進度；損壞或太舊的存檔可安全開局', () => {
  const state = readyGame();
  restoreNext(state, 'rain-pool');
  state.energy = whole(10n ** 14n);
  schedulePhoto(state, 'muntjac', 'rest', SAMPLE_JPEG, 0);
  const copy = restoreSave(serialize(state), 3000);
  assert.equal(copy.energy, state.energy);
  assert.equal(copy.xp, state.xp);
  assert.equal(copy.printing.readyAt, state.printing.readyAt);
  assert.deepEqual(copy.habitats, state.habitats);
  assert.deepEqual(restoreSave('{bad', 0), newGame(0));
  assert.deepEqual(restoreSave({ version: 1 }, 0), newGame(0));
});

test('改版前的存檔保住棲地、相簿和往下一步的進度，等級不會被卡住', () => {
  const habitats = {};
  for (const [index, area] of HABITATS.slice(0, 5).entries()) habitats[area.id] = { level: [130, 72, 40, 28, 3][index], animalLevel: 12, restoredAt: 0 };
  habitats.foothill.level = '9007199254740993';
  const photo = { animal: 'deer', behavior: 'walk', image: SAMPLE_JPEG, stars: 1, takenAt: 0, readyAt: 24_000 };
  // The sixth habitat used to cost 7.5e12; this save had half of it.
  const old = { version: 2, economyRevision: 2, energy: whole(3_750_000_000_000n).toString(), hearts: '5000', lastTick: 1000, habitats, photos: { 'deer:walk': photo }, settings: {} };
  const state = restoreSave(old, 2000), [next] = habitatChoices(state);
  assert.equal(restoredCount(state), 5);
  assert.deepEqual(HABITATS.slice(0, 5).map(({ id }) => state.habitats[id].level), [50, 50, 40, 28, 3]);
  assert.ok(state.photos['muntjac:walk']);
  assert.ok(next.rank >= next.requiredRank, 'the next habitat is not locked behind a rank');
  assert.equal(state.energy, next.cost / 2n);
  assert.ok(state.hearts > 0n);
  assert.deepEqual(restoreSave(serialize(state), 2000).habitats, state.habitats);
});

test('瓶中信開啟一次過境，過境回饋在重開或離線時也只發放一次', () => {
  const state = readyGame();
  state.bottle = { angle: .42 };
  assert.equal(inviteMigration(state, 20_000), false);
  assert.equal(restoreSave(serialize(state), 20_000).bottle, null);
  state.bottle = null;
  while (!state.habitats['cloud-forest']) assert.ok(restoreNext(state, habitatChoices(state).find(({ habitat }) => habitat.id === 'cloud-forest')?.habitat.id, 20_000));
  const now = state.nextBottleAt;
  assert.ok(advance(state, now, () => .42).bottleArrived);
  assert.ok(inviteMigration(state, now, () => .28));
  assert.equal(inviteMigration(state, now), false);
  const reward = migrationReward(state);
  const reloaded = restoreSave(serialize(state), now + MIGRATION_MS);
  assert.equal(advance(reloaded, now + MIGRATION_MS - 1).passage, null);
  assert.deepEqual(advance(reloaded, now + MIGRATION_MS).passage, reward);
  assert.equal(advance(reloaded, now + MIGRATION_MS + 1).passage, null);
});

test('雨水池解鎖潟湖並保留主線，候鳥只在停留期間提高產量', () => {
  const state = readyGame(), initial = 1_000;
  assert.equal(lagoonOffer(state), null);
  assert.equal(inviteSpoonbills(state, initial), false);
  restoreNext(state, 'rain-pool');
  state.energy = 0n;
  assert.equal(restoreLagoon(state, initial), false);
  state.energy = lagoonOffer(state).cost;
  assert.ok(restoreLagoon(state, initial));
  assert.equal(state.energy, 0n);
  assert.equal(habitatChoices(state)[0].habitat.id, 'rain-tree');
  assert.ok(inviteSpoonbills(state, initial));
  assert.equal(inviteSpoonbills(state, initial), false);
  const { arrivesAt, departsAt, endsAt } = state.lagoon.visit, normal = rates(state, initial);
  assert.deepEqual([arrivesAt - initial, departsAt - arrivesAt, endsAt - departsAt], [SPOONBILL_APPROACH_MS, SPOONBILL_STAY_MS, SPOONBILL_EXIT_MS]);
  const boosted = rates(state, arrivesAt);
  assert.equal(boosted.energy, normal.energy * 125n / 100n);
  const reloaded = restoreSave(serialize(state), endsAt);
  assert.equal(advance(reloaded, endsAt).energy, normal.energy * BigInt((arrivesAt + endsAt - departsAt) / 1000) + boosted.energy * 110n);
  assert.equal(lagoonOffer(reloaded).waitMs, SPOONBILL_COOLDOWN_MS);
  assert.ok(inviteSpoonbills(reloaded, endsAt + SPOONBILL_COOLDOWN_MS));
});

test('圖鑑裡每種動物和植物都有圖像', () => {
  for (const { id, name } of [...ANIMALS, ...PLANTS]) assert.ok(existsSync(new URL(`../src/portraits/${id}.webp`, import.meta.url)), name);
});
