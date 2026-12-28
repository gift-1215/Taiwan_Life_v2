// Works out the price of every home, so that a player who gives the island three hours a day opens them on the days
// below. Prints the two tables for src/game.js.   node tools/pacing.mjs [homes already right in src/game.js]
import { HABITATS } from '../src/data.js';
import { HOME_XP, SECONDS, layRanks, rates, restoredCount } from '../src/game.js';
import { formatAmount } from '../src/amount.js';
import { Player } from './player.mjs';
// Minutes of play at which the second, third … home should come back.
const TARGET = [8, 35, 110, 300, 630, 1080, 1620, 2340, 3240, 4140, 5220, 6300, 7560, 8820, 10260, 11880, 13500, 15300, 17100];
const known = Number(process.argv[2] ?? 1); let player = new Player(11); HOME_XP.fill(0, known); layRanks(); while (restoredCount(player.state) < known) player.tick();
for (let n = known; n < HABITATS.length; n++) {
  const goal = TARGET[n - 1], run = seconds => { SECONDS[n] = Math.round(seconds); const p = player.copy(); while (restoredCount(p.state) <= n && p.active / 60_000 < goal * 1.35 + 5) p.tick(); return p; };
  let low = n > 4 ? SECONDS[n - 1] * .55 : 10, high = n > 4 ? SECONDS[n - 1] * 3.4 : 5e9; for (let i = 0; i < 16; i++) { const middle = Math.sqrt(low * high), p = run(middle); if (p.active / 60_000 < goal) low = middle; else high = middle; if (high / low < (n > 4 ? 1.07 : 1.04)) break; }
  const digits = Math.max(0, Math.floor(Math.log10(low)) - 1), seconds = Math.round(Math.sqrt(low * high) / 10 ** digits) * 10 ** digits; player = run(seconds); HOME_XP[n] = Math.round((player.homes.at(-1)?.xp ?? 0) * .93 / 5) * 5; layRanks();
  console.log(n, HABITATS[n].id.padEnd(17), 'day', (player.active / 60_000 / 180).toFixed(1), 'seconds', seconds, 'xp', player.homes.at(-1)?.xp, 'income', formatAmount(rates(player.state).energy), 'levels', Object.values(player.state.habitats).map(h => h.level).join(','), '|', Object.values(player.state.habitats).map(h => h.animalLevel).join(','));
}
console.log('export const SECONDS =', JSON.stringify(SECONDS)); console.log('export const HOME_XP =', JSON.stringify(HOME_XP));
