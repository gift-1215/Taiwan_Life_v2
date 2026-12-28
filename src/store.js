// Photographs live in the browser's own database: there is far more room there than beside the rest of the save.
const NAME = 'taiwan-life-photos', TABLE = 'photos';
export class PhotoStore {
  constructor() { this.cache = new Map(); this.base = null; }
  async open() {
    try {
      this.base = await new Promise((resolve, reject) => { const ask = indexedDB.open(NAME, 1); ask.onupgradeneeded = () => ask.result.createObjectStore(TABLE); ask.onsuccess = () => resolve(ask.result); ask.onerror = () => reject(ask.error); setTimeout(() => reject(new Error('slow')), 4000); });
      await new Promise((resolve, reject) => { const walk = this.base.transaction(TABLE).objectStore(TABLE).openCursor(); walk.onsuccess = () => { const at = walk.result; if (!at) { resolve(); return; } if (!this.cache.has(at.key)) this.cache.set(at.key, at.value); at.continue(); }; walk.onerror = () => reject(walk.error); });
    } catch (error) { console.warn('Photographs stay in memory only:', error); this.base = null; }
    return this;
  }
  get kept() { return !!this.base; }
  get(key) { return this.cache.get(key) ?? null; }
  set(key, image) { this.cache.set(key, image); this.write(store => store.put(image, key)); }
  drop(key) { this.cache.delete(key); return this.write(store => store.delete(key)); }
  clear() { this.cache.clear(); return this.write(store => store.clear()); }
  write(work) { if (!this.base) return Promise.resolve(); return new Promise(resolve => { try { const job = this.base.transaction(TABLE, 'readwrite'); work(job.objectStore(TABLE)); job.oncomplete = job.onerror = job.onabort = () => resolve(); } catch { resolve(); } }); }
}
