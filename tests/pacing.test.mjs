// Plays the whole game with a simulated casual player, to keep the pace honest when numbers change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ANIMALS, HABITATS } from '../src/data.js';
import { FIELD_HEART_MS, advance, advanceFieldHearts, clearLitter, collectFieldHeart, familiarity, habitatChoices, isAnimalUnlocked, islandTime, newGame, passQuiz, rankOf, restoreHabitat, restoredCount, schedulePhoto, upgrade, upgradeQuote } from '../src/game.js';
import { claimMission, recordEvent, refillMissions } from '../src/missions.js';

const IMAGE = 'data:image/jpeg;base64,YQ==', DAY = 86_400_000, MINUTE = 60_000;

function playThrough(seed, sessions, days) {
  const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const pick = list => list[Math.floor(random() * list.length)];
  const state = newGame(0), restored = [];
  let now = 0, active = 0;
  const play = length => {
    const end = now + length;
    let nextPhoto = now + 8000, nextLook = now + 2000;
    while (now < end) {
      now += 1000; active += 1000;
      const { printed } = advance(state, now, random);
      if (printed) recordEvent(state, { type: 'photo', ...printed.photo, phase: islandTime(printed.photo.takenAt, state.habitats.foothill.restoredAt) });
      for (const [key, heart] of Object.entries(state.fieldHearts))
        if (now >= heart.opensAt + 1500 && now < heart.opensAt + FIELD_HEART_MS && random() < .16 && collectFieldHeart(state, key, now)) recordEvent(state, { type: 'hearts' });
      advanceFieldHearts(state, now, random);
      if (state.litter.length && random() < .04) { clearLitter(state, state.litter[0].id); recordEvent(state, { type: 'litter' }); }
      if (now >= nextPhoto && restoredCount(state)) {
        nextPhoto = now + 45_000;
        const seen = ANIMALS.filter(({ id }) => isAnimalUnlocked(state, id)).flatMap(animal => animal.behaviors.map(behavior => ({ animal, behavior })));
        const fresh = seen.filter(({ animal, behavior }) => !state.photos[`${animal.id}:${behavior.key}`]);
        const { animal, behavior } = pick(fresh.length && random() < .75 ? fresh : seen);
        // Rare behaviours are missed more often.
        if (random() < [.95, .7, .4][behavior.stars - 1]) schedulePhoto(state, animal.id, behavior.key, IMAGE, now, random() < .6 ? 'good' : 'far');
      }
      if (now < nextLook) continue;
      nextLook = now + 6000;
      refillMissions(state, random);
      for (const mission of [...state.missions]) if (mission.progress >= mission.goal) claimMission(state, mission.id, now, random);
      for (const { id } of ANIMALS) if (isAnimalUnlocked(state, id) && familiarity(state, id).canAnswer && random() < .12) { passQuiz(state, id); recordEvent(state, { type: 'quiz', animal: id }); }
      const ready = habitatChoices(state).filter(({ canRestore }) => canRestore);
      if (ready.length) { restoreHabitat(state, pick(ready).habitat.id, now); restored.push({ day: now / DAY, minutes: active / MINUTE }); }
      const [next] = habitatChoices(state);
      for (let i = 0; i < 6; i++) {
        const affordable = HABITATS.flatMap(({ id }) => ['habitat', 'animal'].map(type => ({ id, type, quote: upgradeQuote(state, id, type) })))
          .filter(({ type, quote }) => quote?.canUpgrade && (type === 'animal' || !next || rankOf(state).rank < next.requiredRank || quote.cost * 12n < next.cost));
        if (!affordable.length) break;
        const { id, type } = pick(affordable);
        upgrade(state, id, type);
        if (type === 'habitat') recordEvent(state, { type: 'upgrade', area: id, level: state.habitats[id].level });
      }
    }
  };
  for (let day = 0; day < days && restoredCount(state) < HABITATS.length; day++) for (const [hour, minutes] of sessions) {
    now = Math.max(now, day * DAY + hour * 60 * MINUTE);
    play(minutes * MINUTE);
    state.fieldHearts = {};
  }
  return restored;
}

test('節奏：兩三分鐘內有第二個棲地，第一天有好幾個，一兩週走完主線', () => {
  for (const seed of [7, 21, 58]) {
    const restored = playThrough(seed, [[0, 8], [5, 8], [13, 12]], 30);
    assert.ok(restored[1].minutes >= .8 && restored[1].minutes <= 3.5, `second habitat after ${restored[1].minutes.toFixed(1)} min`);
    assert.ok(restored[2].minutes <= 10, `third habitat after ${restored[2].minutes.toFixed(1)} min`);
    assert.ok(restored[3].day < 1, 'four habitats on the first day');
    assert.equal(restored.length, HABITATS.length, 'the main line can be finished');
    assert.ok(restored.at(-1).day > 3 && restored.at(-1).day < 16, `main line took ${restored.at(-1).day.toFixed(1)} days`);
  }
});
