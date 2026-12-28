// Redraws the pictures in the field guide from the models in the game.
//   npm start                        (in another terminal)
//   node tools/portraits.mjs [ids]   writes src/portraits/*.webp
// PLAYWRIGHT_MODULE, CHROME_PATH and QA_URL can point to an existing Playwright, browser or server.
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright'), chrome = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', base = process.env.QA_URL || 'http://127.0.0.1:5173/';
const browser = await chromium.launch({ headless: true, executablePath: existsSync(chrome) ? chrome : undefined, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const page = await browser.newPage(); page.on('pageerror', error => console.log(error.message)); await page.goto(base + 'icon.svg');
const files = await page.evaluate(async only => (await import('/tools/portrait-page.js')).portraits(only), process.argv.slice(2));
for (const [name, value] of Object.entries(files)) await writeFile(new URL(`../src/portraits/${name}.webp`, import.meta.url), Buffer.from(value.split(',')[1], 'base64'));
console.log(`Redrew ${Object.keys(files).length} portraits.`); await browser.close();
