// Builds the whole game into one HTML file that opens with a double click, with no server and no network.
//   node scripts/single-file.mjs [name]   ->  playable/<name>.html
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { build } from 'vite';

const name = process.argv[2] ?? `Taiwan-Life-${new Date().toISOString().slice(0, 10)}`;
const work = 'node_modules/.single-file';
await build({ logLevel: 'warn', build: { outDir: work, emptyOutDir: true, assetsInlineLimit: () => true, cssCodeSplit: false, chunkSizeWarningLimit: 10_000 } });

const read = file => readFile(join(work, file));
let html = (await read('index.html')).toString();
const files = await readdir(join(work, 'assets'));
const script = (await read(`assets/${files.find(file => file.endsWith('.js'))}`)).toString();
const style = (await read(`assets/${files.find(file => file.endsWith('.css'))}`)).toString();
const models = {};
for (const file of await readdir(join(work, 'models'))) if (file.endsWith('.glb'))
  models[file.slice(0, -4)] = `data:model/gltf-binary;base64,${(await read(`models/${file}`)).toString('base64')}`;
const icon = `data:image/svg+xml;base64,${(await read('icon.svg')).toString('base64')}`;
const safe = text => text.replaceAll('</script', '<\\/script');

html = html.replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/, '').replace(/<link[^>]*rel="(?:stylesheet|manifest|modulepreload)"[^>]*>/g, '')
  .replace(/(<link[^>]*rel="icon"[^>]*href=")[^"]*/, (_, start) => start + icon)
  .replace('</head>', () => `<style>${style}</style></head>`)
  .replace('</body>', () => `<script>globalThis.TAIWAN_LIFE_MODELS=${JSON.stringify(models)}</script><script type="module">${safe(script)}</script></body>`);
await mkdir('playable', { recursive: true });
await writeFile(join('playable', `${name}.html`), html);
await rm(work, { recursive: true, force: true });
console.log(`playable/${name}.html  ${(html.length / 1e6).toFixed(1)} MB`);
