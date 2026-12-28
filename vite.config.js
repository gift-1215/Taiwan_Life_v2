import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const hash = parts => parts.reduce((sum, part) => sum.update(part), createHash('sha256')).digest('hex').slice(0, 12);
const models = readdirSync('public/models').filter(name => name.endsWith('.glb')).sort().map(name => [name, readFileSync(`public/models/${name}`)]);

export default defineConfig(({ command }) => ({
  base: './',
  build: { chunkSizeWarningLimit: 800 },
  define: command === 'build' ? { 'import.meta.env.VITE_MODELS': JSON.stringify(hash(models.flat())) } : {},
  plugins: [{
    name: 'forest-offline',
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter(name => !name.endsWith('.map') && name !== 'index.html');
      const version = hash([...files, readFileSync('index.html'), readFileSync('public/icon.svg'), readFileSync('public/manifest.webmanifest')]);
      for (const [name, data] of models) this.emitFile({ type: 'asset', fileName: `models/${name}z`, source: gzipSync(data, { level: 9 }) });
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `
const CACHE='taiwan-life-${version}';
const FILES=${JSON.stringify(['./', './index.html', './icon.svg', './manifest.webmanifest', ...files.map(f => './' + f)])};
// 'reload' and 'no-cache' pass by the browser's own cache, so an old page is never kept beside new code.
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES.map(file=>new Request(file,{cache:'reload'})))).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('taiwan-life-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));});
// The page names the animal models once they are all there, so they are kept for playing offline.
self.addEventListener('message',event=>{
  if(!event.data?.keep)return;
  event.waitUntil(caches.open(CACHE).then(cache=>Promise.all(event.data.keep.map(async url=>await cache.match(url)||cache.add(url)))));
});
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;
  if(event.request.mode==='navigate'){
    event.respondWith(fetch(event.request,{cache:'no-cache'}).catch(()=>caches.match('./index.html')));
    return;
  }
  event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request)));
});
` });
    },
  }],
}));
