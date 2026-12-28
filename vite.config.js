import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const hash = parts => parts.reduce((sum, part) => sum.update(part), createHash('sha256')).digest('hex').slice(0, 12);

export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 1000 },
  plugins: [{
    name: 'forest-offline',
    generateBundle(_, bundle) {
      // Signing in needs the network anyway, so its code is not kept for playing offline.
      const files = Object.keys(bundle).filter(name => !name.endsWith('.map') && name !== 'index.html' && !/(^|\/)firebase-/.test(name)), still = ['icon.svg', 'manifest.webmanifest'];
      const version = hash([...files, readFileSync('index.html'), ...still.map(name => readFileSync(`public/${name}`))]);
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `
const CACHE='taiwan-life-${version}';
// These keep their names from one version to the next: 'reload' passes by the browser's own cache, so an old page is never kept beside new code.
const PAGE=${JSON.stringify(['./', './index.html', ...still.map(name => './' + name)])};
// These carry their content in their names, so a copy the page has just fetched will do.
const FILES=${JSON.stringify(files.map(name => './' + name))};
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>Promise.all([cache.addAll(PAGE.map(file=>new Request(file,{cache:'reload'}))),cache.addAll(FILES)])).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('taiwan-life-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));});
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
});
