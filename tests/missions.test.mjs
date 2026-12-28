import test from 'node:test';
import assert from 'node:assert/strict';
import { RANK_XP, newGame, nextHabitat, rankOf, restoreHabitat, restoreSave, serialize } from '../src/game.js';
import { DAILY_MISSIONS, JOURNAL_GOAL, MISSION_SLOTS, TUTORIAL_LENGTH, claimMission, dailyMissions, missionCopy, recordEvent, refillMissions, swapMission } from '../src/missions.js';

const DAY = 86_400_000;
function generator(seed) { return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296; }
function started() {
  const state = newGame(0);
  restoreHabitat(state, 'foothill', 0);
  refillMissions(state, generator(3));
  return state;
}
function trained() {
  const state = started();
  while (state.tutorial < TUTORIAL_LENGTH) {
    for (const mission of state.missions) mission.progress = mission.goal;
    claimMission(state, state.missions[0].id, 0, generator(5));
  }
  return state;
}

test('一開始一次只給一個任務，依序學會拍照、收愛心、照顧棲地和回答筆記', () => {
  const state = started(), learned = [];
  while (state.tutorial < TUTORIAL_LENGTH) {
    assert.equal(state.missions.length, 1);
    const [mission] = state.missions;
    learned.push(mission.type);
    assert.equal(claimMission(state, mission.id, 0), null, 'nothing to claim yet');
    assert.equal(swapMission(state, mission.id), false);
    if (mission.type === 'behavior') recordEvent(state, { type: 'photo', animal: 'muntjac', behavior: 'walk' });
    if (mission.type === 'hearts') { recordEvent(state, { type: 'hearts' }); recordEvent(state, { type: 'hearts' }); }
    if (mission.type === 'upgrade') recordEvent(state, { type: 'upgrade', area: 'foothill', level: 3 });
    if (mission.type === 'quiz') recordEvent(state, { type: 'quiz', animal: 'muntjac' });
    assert.ok(claimMission(state, mission.id, 0, generator(1)));
  }
  assert.deepEqual(learned, ['behavior', 'hearts', 'upgrade', 'quiz']);
  assert.equal(state.missions.length, MISSION_SLOTS);
});

test('三個任務各不相同，只會要求已經來訪的動物，而且說明文字完整', () => {
  for (let seed = 1; seed < 160; seed++) {
    const random = generator(seed), state = trained();
    state.missions = [];
    refillMissions(state, random);
    for (let step = 0; step < 12; step++) {
      const keys = state.missions.map(({ type, animal, behavior, area, phase }) => [type, animal, behavior, area, phase].join());
      assert.equal(new Set(keys).size, MISSION_SLOTS);
      for (const mission of state.missions) {
        if (mission.animal) assert.ok(['muntjac', 'magpie'].includes(mission.animal));
        const { title, tip, go } = missionCopy(state, mission);
        assert.ok(title && tip && go.tab);
        assert.doesNotMatch(title + tip, /undefined|NaN/);
      }
      assert.ok(swapMission(state, state.missions[Math.floor(random() * MISSION_SLOTS)].id, random));
    }
  }
});

test('只有符合條件的行動會推進任務，完成後領取一次', () => {
  const state = trained();
  state.missions = [{ id: 'm90', type: 'phase', phase: 'night', goal: 1, xp: 15, progress: 0 }, { id: 'm91', type: 'framing', goal: 2, xp: 15, progress: 0 }];
  assert.deepEqual(recordEvent(state, { type: 'photo', animal: 'muntjac', behavior: 'walk', phase: 'day', framed: false }), []);
  recordEvent(state, { type: 'photo', animal: 'muntjac', behavior: 'walk', phase: 'day', framed: true });
  assert.deepEqual(state.missions.map(({ progress }) => progress), [0, 1]);
  const done = recordEvent(state, { type: 'photo', animal: 'muntjac', behavior: 'walk', phase: 'night', framed: true });
  assert.equal(done.length, 2);
  const { xp } = state, reward = claimMission(state, 'm90', DAY, generator(2));
  assert.ok(reward.hearts > 0n);
  assert.equal(state.xp, xp + 15);
  assert.equal(claimMission(state, 'm90', DAY), null);
  assert.ok(state.missions.length === MISSION_SLOTS && state.missions.some(({ id }) => id === 'm91'));
});

test('觀察日誌一天蓋一格，中斷不歸零，蓋滿送禮再重新開始', () => {
  const state = trained();
  let gift = 0n;
  for (let day = 0; day < JOURNAL_GOAL; day++) for (let round = 0; round < 2; round++) {
    state.missions[0].progress = state.missions[0].goal;
    // Three days pass between visits.
    const { stamp } = claimMission(state, state.missions[0].id, day * 3 * DAY + round * 1000 + DAY, generator(day + 1));
    assert.equal(!!stamp, round === 0);
    if (stamp) gift = stamp.gift;
  }
  assert.ok(gift > 0n);
  assert.equal(state.journal.stamps, 0);
});

test('任務、日誌和教學進度會存檔，竄改過的任務會被丟掉', () => {
  const state = trained();
  const copy = restoreSave(serialize(state), 1000);
  assert.deepEqual(copy.missions, JSON.parse(JSON.stringify(state.missions)));
  assert.equal(copy.tutorial, TUTORIAL_LENGTH);
  const raw = JSON.parse(serialize(state));
  raw.missions = [{ id: 'm1', type: 'behavior', animal: 'dragon', goal: 1, xp: 10, progress: 0 }, { id: '<b>', type: 'hearts', goal: 3, xp: 10, progress: 0 }, { id: 'm3', type: 'hearts', goal: 3, xp: 99999, progress: 3 }];
  assert.deepEqual(restoreSave(raw, 1000).missions, []);
});

test('一天前六個任務拿滿經驗，之後只剩一點；隔天重新算', () => {
  const state = trained(), before = state.daily.missions, gain = [], at = DAY * 40;
  for (let i = 0; i < DAILY_MISSIONS + 2; i++) { const mission = state.missions[0]; mission.progress = mission.goal; const { xp } = claimMission(state, mission.id, at + i * 1000, generator(i + 9)); gain.push(xp / mission.xp); }
  assert.ok(before >= 0 && gain.slice(0, DAILY_MISSIONS).every(share => share >= 1), gain.join());
  assert.ok(gain.slice(DAILY_MISSIONS).every(share => share <= .5), gain.join());
  assert.equal(dailyMissions(state, at + DAY), 0);
});

test('教學結束時還沒升級，第二個家要再探索一下', () => {
  const state = trained(); assert.ok(state.xp < RANK_XP[1]); assert.equal(rankOf(state).rank, 1); assert.equal(nextHabitat(state).requiredRank, 2);
});
