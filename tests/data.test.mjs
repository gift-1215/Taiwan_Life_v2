import test from 'node:test';
import assert from 'node:assert/strict';
import { BIRDS } from '../src/birds.js';
import { ANIMALS, HABITATS, PLANTS, getAnimal } from '../src/data.js';
import { HOME_RANK, HOME_XP, RANK_XP, SECONDS } from '../src/game.js';
import { QUIZZES } from '../src/quiz.js';
import { RESIDENTS } from '../src/life/crowd.js';
import { SITE_ORDER } from '../src/world/geo.js';

test('每種動物五題筆記，標示的句子就在牠的介紹或行為裡', () => {
  assert.deepEqual(Object.keys(QUIZZES).sort(), ANIMALS.map(({ id }) => id).sort());
  for (const { id, name, fact, behaviors } of ANIMALS) { assert.equal(QUIZZES[id].length, 5, name); assert.equal(new Set(QUIZZES[id].map(({ question }) => question)).size, 5); const notes = [fact, ...behaviors.map(({ note }) => note)];
    for (const { question, mark, options } of QUIZZES[id]) { assert.equal(new Set(options).size, 3, question); assert.ok(notes.some(note => note.includes(mark)), `${name}：${question}`); } }
});

test('棲地、住在裡面的動物、植物和地圖上的位置都對得起來', () => {
  assert.deepEqual(HABITATS.map(({ id }) => id), SITE_ORDER); const used = new Set([...HABITATS.flatMap(({ plants }) => plants), ...Object.values(BIRDS).map(({ plant }) => plant)]); assert.deepEqual([...used].sort(), PLANTS.map(({ id }) => id).sort());
  for (const { id, animal, region, trait, landmarks } of HABITATS) { assert.equal(RESIDENTS[id] ?? animal, animal); assert.ok(getAnimal(animal) && region && trait.length === 3 && landmarks.length === 3, id); }
  for (const id of ['boar', 'sika', 'macaque', 'serow', 'sambar', 'marten', 'squirrel', 'dolphin', 'bat']) assert.ok(HABITATS.some(({ animal }) => animal === id), id);
});

test('資料來源都是 https，介紹裡沒有未完成的字', () => { for (const { name, source, fact, scientific } of [...ANIMALS, ...PLANTS]) { assert.match(source, /^https:\/\//, name); assert.ok(fact.length > 12 && scientific, name); assert.doesNotMatch(fact, /undefined|TODO/); } });

test('價格和等級表每個家各有一格，而且一路往上', () => { assert.equal(SECONDS.length, HABITATS.length); assert.equal(HOME_XP.length, HABITATS.length); HOME_RANK.forEach((rank, n) => assert.equal(RANK_XP[rank - 1], HOME_XP[n])); for (let i = 1; i < RANK_XP.length; i++) assert.ok(RANK_XP[i] > RANK_XP[i - 1]); });
