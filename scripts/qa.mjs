// Plays the opening like a new player, on a desktop and on a phone, and checks each step of the loop.
//   npm start   (in another terminal)
//   node scripts/qa.mjs                      play through and save screenshots to test-results/
//   node scripts/qa.mjs --map                check only that the last habitats can be chosen on the map
//   node scripts/qa.mjs --portraits [ids]    redraw the field-guide pictures from the in-game models
// PLAYWRIGHT_MODULE, CHROME_PATH and QA_URL can point to an existing Playwright, browser or server.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { whole } from '../src/amount.js';
import { RANK_XP, habitatChoices, newGame, restoreHabitat, restoredCount, serialize } from '../src/game.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const chrome = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const base = process.env.QA_URL || 'http://127.0.0.1:5173/';
const SAVE_KEY = 'taiwan-life-save-v2', epoch = new Date('2026-11-30T10:00:00+08:00').getTime();
const browser = await chromium.launch({ headless: true, executablePath: existsSync(chrome) ? chrome : undefined, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const errors = [];

async function redrawPortraits(only) {
  const page = await (await browser.newContext()).newPage();
  await page.goto(base + 'icon.svg');
  const files = await page.evaluate(async only => {
    const { renderPortraitAtlas } = await import('/src/scene.js');
    const { ANIMALS, PLANTS } = await import('/src/data.js');
    const all = [...ANIMALS.map(({ id }) => ['animal', id]), ...PLANTS.map(({ id }) => ['plant', id])];
    return renderPortraitAtlas(only.length ? all.filter(([, id]) => only.includes(id)) : all);
  }, only);
  for (const [name, value] of Object.entries(files)) await writeFile(`src/portraits/${name}.webp`, Buffer.from(value.split(',')[1], 'base64'));
  console.log(`Redrew ${Object.keys(files).length} portraits.`);
}

async function firstVisit(name, viewport) {
  const phone = Math.min(viewport.width, viewport.height) < 500;
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: phone, isMobile: phone });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' && !message.text().includes('404')) errors.push(message.text()); });
  const saved = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  const shot = step => page.screenshot({ path: `test-results/${name}-${step}.png`, timeout: 90_000 });
  const click = async selector => { await page.click(selector); await page.clock.runFor(250); };
  await page.clock.install({ time: epoch });
  await page.goto(base);
  await page.locator('#world canvas').waitFor();
  await page.clock.runFor(900);
  assert.ok(await page.locator('#opening').isVisible() && !await page.locator('.nav').isVisible(), 'one thing to do at the start');
  await shot('1-opening');
  await click('#opening [data-action="restore"]');
  await page.clock.runFor(4600);
  await shot('2-arrival');
  await click('[data-action="show-arrival"]');

  // Photo
  assert.match(await page.locator('#coach').textContent(), /相機/);
  await click('.nav-button[data-tab="photo"]');
  await click('[data-action="follow-next"]');
  await page.clock.runFor(900);
  assert.equal(await page.locator('#camera').getAttribute('data-framing'), 'far', 'the photographer has to step closer');
  for (let tries = 0; tries < 6 && await page.locator('#camera').getAttribute('data-framing') !== 'good'; tries++) { await click('[data-action="zoom-in"]'); await page.clock.runFor(500); }
  assert.equal(await page.locator('#camera').getAttribute('data-framing'), 'good');
  await shot('3-camera');
  await click('#shutter');
  await page.clock.runFor(6800);
  await click('.camera-exit');
  await page.clock.runFor(3600);
  await click('.mission.done .mission-row');
  assert.equal((await saved()).tutorial, 1);

  // Hearts: the first ones come quickly, over an animal that is already in view.
  let waited = 0;
  for (; waited < 20 && (await saved()).tutorial === 1; waited++) {
    const heart = page.locator('.heart-pin:visible').first();
    if (await heart.isVisible()) await heart.click({ force: true, timeout: 2000 }).catch(() => {});
    await page.clock.runFor(1500);
    const done = page.locator('.mission.done .mission-row');
    if (await done.isVisible()) await done.click();
  }
  assert.equal((await saved()).tutorial, 2, 'hearts can be collected');
  assert.ok(waited * 1.5 <= 24, `two hearts took ${waited * 1.5} s`);

  // Care
  await click('.nav-button[data-tab="manage"]');
  for (let tries = 0; tries < 40 && (await saved()).habitats.foothill.level < 3; tries++) {
    const care = page.locator('#panel .care[data-type="habitat"]');
    if (await care.isEnabled()) await care.click();
    await page.clock.runFor(1500);
  }
  await click('.panel-heading .icon-button');
  await page.clock.runFor(3600);
  await click('.mission.done .mission-row');

  // Quiz
  await click('.nav-button[data-tab="guide"]');
  await click('.species-card[data-id="muntjac"]');
  await click('[data-action="quiz"]');
  await click('.answers button:not([data-id="0"])');
  assert.ok(await page.locator('.modal .hint-box').isVisible(), 'a wrong answer shows the notes again');
  await click('.answers button[data-id="0"]');
  await click('.answers button[data-id="0"]');
  await click('.panel-heading .icon-button');
  await page.clock.runFor(3600);
  await click('.mission.done .mission-row');
  const state = await saved();
  assert.equal(state.tutorial, 4);
  assert.equal(state.missions.length, 3);
  await page.clock.runFor(400);
  await shot('4-missions');

  // A choice between two animals
  for (let tries = 0; tries < 60 && !await page.locator('.goal.ready').count(); tries++) await page.clock.runFor(4000);
  assert.equal(await page.locator('.tracker .goal-choices button').count(), 2);
  if (await page.locator('.tracker .goal-choices').isVisible()) await click('.tracker .goal-choices button:nth-child(2)');
  else {
    // On a phone the card has one line, and the choice is made on the map.
    await click('.tracker .goal-line');
    await page.clock.runFor(1200);
    await page.locator('.choice-pin[data-id="rain-pool"]').click({ force: true });
    await page.clock.runFor(250);
  }
  await shot('5-choice');
  await click('.modal [data-action="restore"]');
  await page.clock.runFor(4600);
  assert.ok((await saved()).habitats['rain-pool'], 'the player decides which habitat comes back');
  await click('[data-action="show-arrival"]');
  await click('[data-action="overview"]');
  await page.clock.runFor(900);
  await shot('6-island');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing sticks out sideways');
  await context.close();
  console.log(`PASS ${name}`);
}

// Near the end of the game: whatever can be chosen next must have a marker on the whole map that a finger can reach.
async function choicesOnMap(name, viewport, last) {
  const state = newGame(epoch - 3_600_000);
  while (habitatChoices(state).length && !(habitatChoices(state).length === 1 && habitatChoices(state)[0].habitat.id === last) && restoredCount(state) < (last ? 11 : 8)) {
    state.xp = RANK_XP.at(-1);
    const options = habitatChoices(state), next = options.find(({ habitat }) => !['spring-creek', 'turtle-shore', 'deep-water'].includes(habitat.id)) ?? options.find(({ habitat }) => habitat.id !== last);
    state.energy = whole(10n ** 12n);
    restoreHabitat(state, next.habitat.id, epoch - 3_000_000);
  }
  Object.assign(state, { tutorial: 4, energy: whole(10n ** 12n), lastTick: epoch - 1000, lagoon: { restoredAt: epoch - 100_000, nextVisitAt: epoch - 1, visit: null } });
  const context = await browser.newContext({ viewport });
  await context.addInitScript(([key, save]) => localStorage.setItem(key, save), [SAVE_KEY, serialize(state)]);
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(`${name}: ${error.message}`));
  await page.clock.install({ time: epoch });
  await page.goto(base);
  await page.locator('#world canvas').waitFor();
  await page.clock.runFor(2500);
  for (const { habitat } of habitatChoices(state)) {
    const pin = page.locator(`.choice-pin[data-id="${habitat.id}"]`);
    assert.ok(await pin.isVisible(), `${name}: ${habitat.name} can be chosen on the map`);
    assert.ok(await pin.evaluate(node => {
      const { left, right, top, height } = node.getBoundingClientRect();
      return left >= 0 && right <= innerWidth && node.contains(document.elementFromPoint((left + right) / 2, top + height / 2));
    }), `${name}: nothing covers the marker of ${habitat.name}`);
  }
  await page.screenshot({ path: `test-results/${name}.png` });
  await context.close();
  console.log(`PASS ${name}`);
}

try {
  const portraits = process.argv.indexOf('--portraits');
  if (portraits > 0) await redrawPortraits(process.argv.slice(portraits + 1));
  else {
    await mkdir('test-results', { recursive: true });
    if (!process.argv.includes('--map')) {
      await firstVisit('desktop', { width: 1210, height: 780 });
      await firstVisit('phone', { width: 390, height: 844 });
      await firstVisit('phone-sideways', { width: 844, height: 390 });
    }
    for (const [width, height] of [[390, 844], [414, 896], [360, 640], [844, 390]]) {
      await choicesOnMap(`three-choices-${width}`, { width, height });
      await choicesOnMap(`last-choice-${width}`, { width, height }, 'deep-water');
    }
    assert.deepEqual(errors, []);
    console.log('PASS no browser or WebGL errors');
  }
} finally { await browser.close(); }
