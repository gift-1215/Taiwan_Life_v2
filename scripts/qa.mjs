// Plays the opening like a new player, on a phone held upright, on its side and on a desktop, and checks each step.
//   npm start            (in another terminal)
//   node scripts/qa.mjs  play through and save screenshots to test-results/
// PLAYWRIGHT_MODULE, CHROME_PATH and QA_URL can point to an existing Playwright, browser or server.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const chrome = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const base = process.env.QA_URL || 'http://127.0.0.1:5173/', epoch = new Date('2026-12-25T10:00:00+08:00').getTime();
const browser = await chromium.launch({ headless: true, executablePath: existsSync(chrome) ? chrome : undefined, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] }), errors = [];

async function firstVisit(name, viewport) {
  const phone = Math.min(viewport.width, viewport.height) < 500, context = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: phone, isMobile: phone }), page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message)); page.on('console', message => { if (message.type() === 'error' && !/404|ERR_/.test(message.text())) errors.push(message.text()); });
  await page.clock.install({ time: epoch }); await page.goto(base); for (let i = 0; i < 300 && !await page.evaluate(() => !!window.taiwanLife?.scene); i++) { await page.clock.runFor(100); await new Promise(resolve => setTimeout(resolve, 60)); }
  // The island is moved on by hand and drawn only for the pictures, so this also runs without a graphics card.
  await page.evaluate(() => { window.taiwanLife.scene.stop(); });
  const pass = async seconds => { for (let left = seconds; left > 0; left -= .5) { await page.clock.runFor(500); await page.evaluate(() => { const { scene } = window.taiwanLife; for (let i = 0; i < 15; i++) { scene.frame++; scene.clock += 1 / 30; scene.step(1 / 30, Date.now()); } }); } };
  const shot = async step => { await page.evaluate(() => window.taiwanLife.scene.draw()); await page.screenshot({ path: `test-results/${name}-${step}.png`, timeout: 90_000 }); }, click = async selector => { await page.locator(selector).first().click({ timeout: 10_000 }); await pass(.5); }, state = () => page.evaluate(() => { const { state: s } = window.taiwanLife; return { tutorial: s.tutorial, missions: s.missions.length, level: s.habitats.foothill?.level, homes: Object.keys(s.habitats), locked: s.quizzes.muntjac?.locked, solved: s.quizzes.muntjac?.solved.length ?? 0 }; }), claim = async () => { for (let i = 0; i < 12 && !await page.locator('#tracker .mission.done .mission-row').count(); i++) await pass(.5); await click('#tracker .mission.done .mission-row'); };
  await pass(1); assert.ok(await page.locator('#opening').isVisible() && !await page.locator('.nav').isVisible(), 'one thing to do at the start'); await shot('1-opening');
  await click('#opening [data-action="restore"]'); await pass(5.5); await shot('2-arrival'); await click('[data-action="show-arrival"]');

  const photo = async () => { for (let i = 0; i < 14 && await page.locator('#camera').getAttribute('data-framing') !== 'good'; i++) { const framing = await page.locator('#camera').getAttribute('data-framing'); if (framing === 'near') await click('[data-action="zoom-out"]'); else if (['far', 'tiny'].includes(framing)) await click('[data-action="zoom-in"]'); await pass(1.5); } assert.equal(await page.locator('#camera').getAttribute('data-framing'), 'good'); await click('#shutter'); await pass(7); };
  assert.match(await page.locator('#coach').textContent(), /相機/); await click('.nav-button[data-tab="photo"]'); await pass(2); const heights = []; for (let i = 0; i < 16; i++) { await pass(.5); heights.push(await page.evaluate(() => window.taiwanLife.scene.tiltNow)); } assert.ok(Math.max(...heights) - Math.min(...heights) < .12, 'the camera keeps its height while it follows an animal'); await photo(); await shot('3-camera'); await click('.camera-exit'); await pass(3); await claim(); assert.equal((await state()).tutorial, 1);
  let waited = 0; for (; waited < 40 && (await state()).tutorial === 1; waited++) { const heart = page.locator('.heart-pin:visible').first(); if (await heart.count()) await heart.click({ force: true, timeout: 1500 }).catch(() => {}); await pass(1); if (await page.locator('#tracker .mission.done .mission-row').count()) await claim(); }
  assert.equal((await state()).tutorial, 2, 'hearts can be collected'); assert.ok(waited < 34, `two hearts took ${waited} s`);
  await click('.nav-button[data-tab="manage"]'); for (let i = 0; i < 60 && (await state()).level < 3; i++) { const care = page.locator('#panel .care[data-type="habitat"]').first(); if (await care.isEnabled()) await care.click(); await pass(1); } await click('.panel-heading .icon-button'); await pass(3); await claim();

  // 觀察筆記: wrong, read for ten seconds, another question, wrong again, a new photograph, right.
  const wrong = () => click('.answers button:not([data-id="0"])'); await click('.nav-button[data-tab="guide"]'); await click('.species-card[data-id="muntjac"]'); await click('.modal [data-action="quiz"]'); const first = await page.locator('.question').textContent(); await wrong();
  assert.ok(await page.locator('.notes mark').isVisible(), 'the notes show where the answer is'); assert.ok(await page.locator('#quiz-next').isDisabled(), 'time to read first'); await shot('4-notes'); await pass(10.5); await click('#quiz-next'); assert.notEqual(await page.locator('.question').textContent(), first, 'another question'); await wrong(); assert.ok((await state()).locked, 'a photograph comes first'); await shot('5-locked');
  await click('.modal [data-action="photograph"]'); await pass(2); await photo(); assert.equal((await state()).locked, false); await click('.camera-exit'); await pass(1); await click('.nav-button[data-tab="guide"]'); await click('.species-card[data-id="muntjac"]'); await click('.modal [data-action="quiz"]'); await click('.answers button[data-id="0"]'); assert.equal((await state()).solved, 1); await click('.modal [data-action="dismiss"]'); await click('.panel-heading .icon-button'); await pass(3); await claim();
  const learned = await state(); assert.equal(learned.tutorial, 4); assert.equal(learned.missions, 3); await pass(1); await shot('6-missions');

  // No bird without a reason: a feather first, then the tree it wants, and only then they fly in.
  const magpies = () => page.evaluate(() => window.taiwanLife.scene.crowd.all.filter(({ id }) => id === 'magpie').map(({ at }) => [at.x, at.y, at.z])); assert.equal((await magpies()).length, 0, 'no magpie yet'); if (await page.locator('#panel').isVisible()) await click('#panel .icon-button[data-tab="home"]'); await click('#locate-feather'); await pass(2.5); await click('#feather-pin'); await shot('6-feather'); await click('.modal [data-action="plant-tree"]'); await pass(2); await shot('6-planted'); assert.ok(await page.evaluate(() => !!window.taiwanLife.state.trees['foothill:magpie'])); assert.equal((await magpies()).length, 0);
  await page.clock.runFor(181_000); await pass(1.5); assert.equal((await magpies()).length, 0, 'they wait until someone can see them'); await click('.toast [data-action="watch-tree"]'); await pass(2.5); const far = await magpies(); await shot('6-coming'); assert.equal(far.length, 3); await pass(9); const near = await magpies(), tree = await page.evaluate(() => { const { x, z } = window.taiwanLife.scene.grown.places.get('foothill:magpie'); return [x, z]; }); assert.ok(Math.hypot(near[0][0] - tree[0], near[0][2] - tree[1]) < 1, 'the first one sits on the tree'); await shot('6-magpies');

  // One home at a time, in the middle of the screen where a swipe along the island would find it.
  await page.evaluate(() => { const { state: s } = window.taiwanLife; s.xp = 1e4; s.energy = 10n ** 30n; }); await pass(1); assert.equal(await page.locator('.tracker .next-home').count(), 1); assert.ok(await page.locator('.choice-pin').count() <= 1); await click('.tracker .next-home'); await pass(2); await shot('7-next'); await click('.modal [data-action="restore"]'); await pass(5.5); assert.deepEqual((await state()).homes.sort(), ['dune', 'foothill']); await click('[data-action="show-arrival"]'); await pass(3); await shot('8-second');
  const { width, height } = viewport, x = () => page.evaluate(() => window.taiwanLife.scene.at.x), before = await x(); await page.mouse.move(width * .75, height * .55); await page.mouse.down(); for (let i = 1; i <= 8; i++) await page.mouse.move(width * (.75 - i * .055), height * .55 + i); await page.mouse.up(); await pass(1.5); assert.ok(Math.abs(await x() - before) > 6, 'a swipe moves along the island'); await shot('9-swiped');
  await click('[data-action="open-map"]'); await shot('10-map'); assert.equal(await page.locator('.map-pin').count(), 3); await click('.map-pin[data-id="foothill"]'); await pass(2.5); assert.ok(await page.locator('#sheet').isVisible()); await shot('11-sheet');
  const words = await page.evaluate(() => document.body.innerText); assert.doesNotMatch(words, /復育度|undefined|NaN/); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing sticks out sideways'); await context.close(); console.log(`PASS ${name}`);
}

try {
  await mkdir('test-results', { recursive: true });
  for (const [name, width, height] of [['phone', 390, 844], ['small-phone', 360, 640], ['phone-sideways', 844, 390], ['desktop', 1210, 780]]) if (!process.argv[2] || process.argv[2] === name) await firstVisit(name, { width, height });
  assert.deepEqual(errors, []); console.log('PASS no browser or WebGL errors');
} finally { await browser.close(); }
