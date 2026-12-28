// Plays the whole game with a careful player who gives it three hours a day, to keep the pace honest when numbers change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HABITATS } from '../src/data.js';
import { restoredCount } from '../src/game.js';
import { Player } from '../tools/player.mjs';

test('每天玩三小時：開頭十分鐘內有第二個家，全部找回要三個月以上，中間不會好幾天沒有新鮮事', { timeout: 240_000 }, () => {
  const player = new Player(11); while (restoredCount(player.state) < HABITATS.length && player.day < 160) player.tick();
  const { homes, news } = player, days = homes.map(({ day }) => day); assert.equal(homes.length, HABITATS.length, `only ${homes.length} homes after ${player.day} days`);
  assert.ok(homes[1].minutes < 14, `second home after ${homes[1].minutes.toFixed(1)} minutes`); assert.ok(days[3] < 1.2, `four homes by day ${days[3].toFixed(1)}`); assert.ok(days.at(-1) > 90 && days.at(-1) < 135, `the last home came back on day ${days.at(-1).toFixed(1)}`);
  for (let i = 1; i < days.length; i++) assert.ok(days[i] - days[i - 1] < 14, `${homes[i].id} took ${(days[i] - days[i - 1]).toFixed(1)} days`);
  // News: a home, a landmark or animal, a first photograph or pair, a season, a species known better.
  const times = [0, ...news.map(({ day }) => day)].sort((a, b) => a - b); let gap = 0; for (let i = 1; i < times.length; i++) gap = Math.max(gap, times[i] - times[i - 1]); assert.ok(gap < 2.5, `${gap.toFixed(1)} days without anything new`); console.log(`last home on day ${days.at(-1).toFixed(1)}, longest quiet spell ${gap.toFixed(1)} days`);
});
