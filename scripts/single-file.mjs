// Builds the whole game into one HTML file that opens with a double click, with no server and no network.
//   node scripts/single-file.mjs [name]   ->  playable/<name>.html
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { build } from 'vite';

const name = process.argv[2] ?? `Taiwan-Life-${new Date().toISOString().slice(0, 10)}`;
const work = 'node_modules/.single-file';
process.env.VITE_CLOUD = 'off'; // a file on somebody's desk has no address Google would sign in to
// Everything the code asks for, the animals and the pictures in the guide too, is written into the script itself.
await build({ logLevel: 'warn', build: { outDir: work, emptyOutDir: true, assetsInlineLimit: () => true, cssCodeSplit: false, chunkSizeWarningLimit: 20_000, rolldownOptions: { output: { codeSplitting: false } } } });

const read = file => readFile(join(work, file));
let html = (await read('index.html')).toString();
const files = await readdir(join(work, 'assets')), scripts = files.filter(file => file.endsWith('.js'));
if (scripts.length !== 1) throw new Error(`Expected one script, found ${scripts.length}`);
const script = (await read(`assets/${scripts[0]}`)).toString();
const style = (await read(`assets/${files.find(file => file.endsWith('.css'))}`)).toString();
const icon = `data:image/svg+xml;base64,${(await read('icon.svg')).toString('base64')}`;
const safe = text => text.replaceAll('</script', '<\\/script');

html = html.replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/, '').replace(/<link[^>]*rel="(?:stylesheet|manifest|modulepreload)"[^>]*>/g, '')
  .replaceAll(/((?:href|src)=")\.\/icon\.svg/g, (_, start) => start + icon)
  .replace('</head>', () => `<style>${style}</style></head>`)
  .replace('</body>', () => `<script type="module">${safe(script)}</script></body>`);
await mkdir('playable', { recursive: true });
await writeFile(join('playable', `${name}.html`), html);
await rm(work, { recursive: true, force: true });
console.log(`playable/${name}.html  ${(html.length / 1e6).toFixed(1)} MB`);
