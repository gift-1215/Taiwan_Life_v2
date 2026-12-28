// Keeps a copy of the island in the cloud for players who sign in. The save on the device stays the one the game plays from.
import { decide, mark, pack, summary, unpack } from './save.js';

export const SYNC_MS = 2 * 60_000;
const LINK_KEY = 'taiwan-life-cloud', LEAVE_MS = 15_000, LOOK_MS = 60_000, RETRY_MS = 60_000;
const readLink = () => { try { return JSON.parse(localStorage.getItem(LINK_KEY)) ?? null; } catch { return null; } };
const writeLink = link => { try { if (link) localStorage.setItem(LINK_KEY, JSON.stringify(link)); else localStorage.removeItem(LINK_KEY); } catch { /* the island is not kept either, and says so */ } };

// Google refuses to sign anyone in inside another app's own browser. LINE can hand the page to a real one.
export function insideApp(agent = navigator.userAgent) { return /\bLine\//i.test(agent) ? 'line' : /FBAN|FBAV|FB_IAB|Instagram|MicroMessenger|; wv\)/i.test(agent) ? 'app' : ''; }
export function outsideLink(address = location.href) { const link = new URL(address); link.searchParams.set('openExternalBrowser', '1'); return link.href; }
export const cloudPossible = () => import.meta.env.VITE_CLOUD !== 'off' && location.protocol.startsWith('http') && !globalThis.Capacitor?.isNativePlatform?.();

const PROBLEMS = {
  'auth/popup-blocked': '登入視窗被瀏覽器擋住了。請允許這個網站開啟視窗，再按一次。',
  'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '', 'auth/user-cancelled': '',
  'auth/network-request-failed': '現在連不上網路，等一下再試。',
  'auth/unauthorized-domain': '這個網址還沒有開放登入。',
  'auth/user-mismatch': '剛才選的不是同一個 Google 帳戶，資料沒有刪除。',
};

export class CloudSave {
  // adopt(state, done): play on from this save instead, or from nothing when it is null; done() once it is on the device.
  // changed(): something to show is different.
  constructor({ state, adopt, changed }) { Object.assign(this, { state, adopt, changed, stage: 'out', user: null, problem: '', choice: null, busy: false, backend: null, tried: 0, looked: 0 }); }
  get link() { return readLink(); }
  get signedIn() { return !!this.user; }
  get savedAt() { return this.link?.uid === this.user?.uid ? this.link?.at ?? 0 : 0; }
  set(stage, problem = '') { this.stage = stage; this.problem = problem; this.changed(); }

  // Fetches Firebase ahead of the click: a browser only lets a window open straight from one.
  load() {
    if (import.meta.env.VITE_CLOUD === 'off') return Promise.reject(new Error('No cloud in this build'));
    this.loading ??= import('./firebase.js').then(backend => {
      this.backend = backend; return new Promise(resolve => backend.watchUser(user => { this.user = user; if (!user) { this.choice = null; this.set('out'); } else if (!this.busy) this.meet(); resolve(); }));
    }).catch(error => { this.loading = null; this.set(this.stage, '現在連不上網路，等一下再試。'); throw error; });
    return this.loading;
  }
  // Someone who signed in here before is still signed in.
  resume() { if (this.link?.signedIn) this.load().catch(() => {}); }

  async signIn() {
    this.busy = true; this.set('busy');
    try { this.user = await this.backend.signIn(); this.busy = false; await this.meet(); }
    catch (error) { this.busy = false; console.warn('Sign-in:', error); this.set(this.user ? 'in' : 'out', PROBLEMS[error.code] ?? '登入沒有完成，請再試一次。'); }
  }
  async signOut() { const { uid, revision, mark: last, at } = this.link ?? {}; if (uid) writeLink({ uid, revision, mark: last, at }); this.user = null; this.choice = null; await this.backend.leave().catch(() => {}); this.set('out'); }

  // Compares both copies and does what is safe; asks when both have something of their own.
  async meet() {
    if (this.busy || !this.user || this.choice) return; this.busy = true; if (!this.savedAt) this.set('busy'); const { uid } = this.user, { state } = this; this.looked = Date.now();
    try {
      const cloud = await this.backend.read(uid), link = this.link, next = decide({ cloud, state, link, uid }), there = cloud && unpack(cloud); this.busy = false;
      if (cloud && !there) { this.set('old'); return; }
      const base = { uid, signedIn: true, revision: cloud?.revision ?? 0, at: cloud?.at ?? 0, mark: link?.uid === uid ? link.mark : '' };
      if (next === 'ask' || next === 'ask-owner') { this.choice = { kind: next, revision: base.revision, there, here: summary(state), cloud: there && { ...summary(there), at: cloud.at } }; this.set('ask'); return; }
      if (next === 'download') { await this.take(there, base); return; }
      if (next === 'wait') { writeLink({ ...base, ...(link?.restart ? { restart: true } : {}) }); this.set('in'); return; }
      writeLink({ ...base, ...(next === 'same' ? { mark: mark(state) } : {}) }); if (next === 'upload') await this.push(); else this.set('in');
    } catch (error) { this.busy = false; console.warn('Cloud save:', error); this.set('away'); }
  }
  take(there, base) { this.busy = true; this.set('busy'); return this.adopt(there, () => writeLink({ ...base, mark: there ? mark(there) : '' })); }

  async push() {
    if (this.busy || !this.user || this.choice) return; this.busy = true; const { uid } = this.user, { state } = this, now = mark(state), revision = (this.link?.revision ?? 0) + 1; this.tried = Date.now(); if (this.stage !== 'in') this.set('busy');
    try {
      const kept = await this.backend.write(uid, pack(state), revision); this.busy = false;
      // Another device has been here since: look before doing anything.
      if (!kept) { if (this.refused) { this.set('away'); return; } this.refused = true; await this.meet(); this.refused = false; return; }
      writeLink({ uid, signedIn: true, revision, mark: now, at: Date.now() }); this.set('in');
    } catch (error) { this.busy = false; console.warn('Cloud save:', error); this.set('away'); }
  }
  get waiting() { const link = this.link; return this.signedIn && !this.choice && Object.keys(this.state.habitats).length > 0 && (link?.uid !== this.user.uid || link.mark !== mark(this.state)); }

  // Called every few seconds while the game is on screen.
  tick(now = Date.now()) { if (!this.signedIn || this.busy || this.choice || !navigator.onLine || this.stage === 'old') return; if (this.stage === 'away') { if (now - Math.max(this.tried, this.looked) > RETRY_MS) this.meet(); } else if (now - this.tried > SYNC_MS && this.waiting) this.push(); }
  leaving() { if (this.stage === 'in' && Date.now() - this.tried > LEAVE_MS && this.waiting) this.push(); }
  back() { if (this.stage === 'in' && Date.now() - this.looked > LOOK_MS) this.meet(); }
  now() { return this.waiting ? this.push() : this.meet(); }

  async choose(side) {
    const { choice, user } = this; if (!choice) return; this.choice = null; const base = { uid: user.uid, signedIn: true, revision: choice.revision, at: 0 };
    if (side === 'cloud') { await this.take(choice.there, base); return; } if (side === 'fresh') { await this.take(null, base); return; }
    writeLink({ ...base, mark: '' }); await this.push();
  }
  // Leaves nothing behind on a computer other people use, but only when the cloud has it all.
  async signOutAndClear() {
    if (this.waiting) await this.push(); if (this.stage !== 'in' || this.waiting) return false;
    this.user = null; await this.backend.leave().catch(() => {}); await this.adopt(null, () => writeLink(null)); return true;
  }
  // 重新開始: the next save starts the cloud copy again too, instead of the old island coming back.
  restart() { const link = this.link; if (this.signedIn && link?.uid === this.user.uid) writeLink({ ...link, restart: true }); }
  async erase() {
    this.busy = true; this.set('busy');
    try { await this.backend.erase(this.user.uid); writeLink(null); this.user = null; this.busy = false; this.set('out'); return true; }
    catch (error) { this.busy = false; console.warn('Erase:', error); this.set('in', PROBLEMS[error.code] ?? '資料還沒有刪除，請再試一次。'); return false; }
  }
}
