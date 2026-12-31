// Keeps a copy of the island in the cloud for players who sign in. The save on the device stays the one the game plays from.
import { catchUp, decide, mark, pack, summary, unpack } from './save.js';

export const SYNC_MS = 2 * 60_000;
const LINK_KEY = 'taiwan-life-cloud', LEAVE_MS = 15_000, LOOK_MS = 60_000, RETRY_MS = 60_000, SLOW_MS = 12_000, LONGEST_WAIT = 32;
const readLink = () => { try { return JSON.parse(localStorage.getItem(LINK_KEY)) ?? null; } catch { return null; } };
const writeLink = link => { try { if (link) localStorage.setItem(LINK_KEY, JSON.stringify(link)); else localStorage.removeItem(LINK_KEY); } catch { /* the island is not kept either, and says so */ } };

// Google refuses to sign anyone in inside another app's own browser. LINE can hand the page to a real one.
// On an iPhone such a browser does not call itself Safari; neither does the game on the home screen, which is no app of somebody else's.
export function insideApp(agent = navigator.userAgent, onHomeScreen = !!navigator.standalone) {
  if (/\bLine\//i.test(agent)) return 'line';
  if (/FBAN|FBAV|FB_IAB|Instagram|Barcelona|Twitter|MicroMessenger|TikTok|musical_ly|BytedanceWebview|Snapchat|LinkedInApp|KAKAOTALK|; wv\)/i.test(agent)) return 'app';
  return /iPhone|iPad|iPod/.test(agent) && !/Safari\//.test(agent) && !onHomeScreen ? 'app' : '';
}
export function outsideLink(address = location.href) { const link = new URL(address); link.searchParams.set('openExternalBrowser', '1'); return link.href; }
export const cloudPossible = () => import.meta.env.VITE_CLOUD !== 'off' && location.protocol.startsWith('http') && !globalThis.Capacitor?.isNativePlatform?.();

const PROBLEMS = {
  'auth/popup-blocked': '登入視窗被瀏覽器擋住了。請允許這個網站開啟視窗，再按一次。',
  'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '', 'auth/user-cancelled': '',
  'auth/network-request-failed': '現在連不上網路，等一下再試。', 'auth/internal-error': '現在連不上 Google。請檢查網路，或等一下再試。',
  'auth/unauthorized-domain': '這個網址還沒有開放登入。',
  'auth/user-mismatch': '剛才選的不是同一個 Google 帳戶，資料沒有刪除。',
  half: '進度已經刪除，但登入資料還沒刪掉。請再按一次刪除。',
};

export class CloudSave {
  // keep(): put the island on this device now. adopt(state, done): play on from this save instead, or from nothing when it is null; done() once it is on the device.
  // changed(): something to show is different. tell(words): something the player did not ask for has happened. holds(): this tab is the one being played.
  // bring(): fetch the code that talks to Firebase. renew(anyway): put this page in the hands of the version that is online now, when it is another one; true when the page is about to load again.
  constructor({ state, adopt, changed, keep = () => {}, tell = () => {}, holds = () => true, bring = () => import.meta.env.VITE_CLOUD === 'off' ? Promise.reject(new Error('No cloud in this build')) : import('./firebase.js'), renew = async () => false }) {
    Object.assign(this, { state, adopt, changed, keep, tell, holds, bring, renew, missed: false, stage: 'out', user: null, problem: '', choice: null, busy: false, erased: false, full: false, backend: null, ready: false, tried: 0, looked: 0, ticked: 0, failures: 0, link: readLink() });
    // Nothing was new when the page closed. A newer version of the game may read the same island a little differently; that is not news either.
    if (this.link?.clean) this.link = { ...this.link, mark: mark(state) };
  }
  // link is this tab's own: one tab must not take another tab's saves for its own.
  remember(link) { this.link = link; if (this.holds()) writeLink(link); }
  // The island has just been put on this device.
  noted() { const { link } = this; if (!link?.uid) return; const clean = !link.more && link.mark === mark(this.state); if (!!link.clean !== clean) this.remember({ ...link, clean }); }
  // The player picked up points. They are not in the mark, because birds and time bring points too.
  gained() { if (this.link?.uid && !this.link.more) this.remember({ ...this.link, more: true }); }
  // Signed in here before, but Firebase has not been reached yet, for want of a network.
  get expected() { return !this.user && !!this.link?.signedIn; }
  get signedIn() { return !!this.user; }
  get linked() { return this.signedIn || this.expected; }
  get savedAt() { return this.link?.uid === this.user?.uid ? this.link?.at ?? 0 : 0; }
  get pause() { return RETRY_MS * Math.min(LONGEST_WAIT, 2 ** Math.max(0, this.failures - 1)); }
  set(stage, problem = '') { if (stage === 'in') { this.failures = 0; this.full = false; } this.stage = stage; this.problem = problem; this.changed(); }
  // The island goes on; the cloud is tried again later, and less and less often.
  away(error) { if (error) console.warn('Cloud save:', error); this.busy = false; this.failures++; this.full = error?.code === 'resource-exhausted'; this.tried = Date.now(); this.set('away'); }

  // Fetches Firebase ahead of the click: a browser only lets a window open straight from one.
  // asked: the player is waiting for it, so the page may load again if that is what it takes.
  load(asked = false) {
    this.loading ??= this.fetchBackend(asked).then(backend => {
      this.backend = backend; const slow = setTimeout(() => { if (!this.ready) this.set(this.stage, '連 Google 連得很慢。可以先繼續玩，或重新整理網頁再試。'); }, SLOW_MS); slow.unref?.();
      return new Promise(resolve => backend.watchUser(user => { this.met(user); resolve(); }));
    }).catch(error => { this.loading = null; this.failures++; this.tried = Date.now(); this.set(this.stage, navigator.onLine ? '登入功能載不進來。請再試一次；還是不行的話，請關掉擋廣告的功能，再重新整理網頁。' : '現在沒有網路。連上網路後再試一次。'); throw error; });
    return this.loading;
  }
  // Every version of the game has its own file for this, and only the newest is online: a page opened before an update asks for one that is gone.
  // Asking again gets the same answer, in Safari without even asking, so what helps is loading the page again.
  async fetchBackend(asked) {
    try { return await this.bring(); }
    catch (error) { const again = this.missed; this.missed = true; if (asked && navigator.onLine && await this.renew(again).catch(() => false)) return new Promise(() => {}); throw error; }
  }
  // Firebase says who is signed in: at the start, and when that changes, in another tab too.
  met(user) {
    this.user = user; this.ready = true; if (user) { if (!this.busy) this.meet(); return; }
    this.choice = null; if (this.link?.signedIn) this.remember({ ...this.link, signedIn: false }); if (!this.busy) this.set('out');
  }
  // Signed out, or in as somebody else, while an answer was on its way.
  turned(uid) { if (this.user?.uid === uid) return false; if (this.user) this.meet(); else this.set('out'); return true; }
  // Someone who signed in here before is still signed in.
  resume() { if (this.link?.signedIn) this.load().catch(() => {}); }

  async signIn() {
    this.busy = true; this.set('busy');
    // Written down before anything else, so whoever opens the game next sees that somebody is signed in.
    try { this.user = await this.backend.signIn(); this.remember({ ...this.link, signedIn: true }); this.busy = false; await this.meet(); }
    catch (error) { this.busy = false; console.warn('Sign-in:', error); this.set(this.user ? 'in' : 'out', PROBLEMS[error.code] ?? '登入沒有完成，請再試一次。'); }
  }
  async signOut() {
    if (this.waiting && this.stage === 'in' && navigator.onLine) await this.push();
    this.user = null; this.choice = null; this.erased = false; this.remember({ ...this.link, signedIn: false }); await this.backend.leave().catch(() => {}); this.set('out');
  }

  // Compares both copies and does what is safe; asks when both have something of their own.
  async meet() {
    if (this.busy || !this.user || this.choice || this.erased || !this.holds()) return; this.busy = true; if (!this.savedAt) this.set('busy'); const { uid } = this.user, { state } = this; this.looked = Date.now();
    try {
      const cloud = await this.backend.read(uid), mine = this.link?.uid === uid, link = mine ? catchUp(this.link, cloud) : this.link, next = decide({ cloud, state, link, uid }), there = cloud && unpack(cloud); this.busy = false; if (this.turned(uid)) return;
      if (cloud && !there) { this.set('old'); return; }
      if (next === 'gone') { this.remember(null); this.user = null; await this.backend.leave().catch(() => {}); this.set('out'); this.tell('雲端資料已經刪除，所以登出了。這台裝置上的島還在。'); return; }
      const base = { uid, signedIn: true, revision: cloud?.revision ?? 0, at: cloud?.at ?? 0, mark: mine ? link.mark : '', clean: mine && !!link.clean, more: mine && !!link.more };
      if (next === 'ask' || next === 'ask-owner') { this.choice = { kind: next, other: !!link?.uid && !mine, revision: base.revision, there, here: summary(state), cloud: there && { ...summary(there), at: cloud.at } }; this.set('ask'); return; }
      // About to be cleared, and the cloud has something newer: nothing to bring here any more.
      if (next === 'download' && this.clearing) { this.remember({ ...base, mark: mark(state), more: false }); this.set('in'); return; }
      if (next === 'download') { await this.take(there, base); return; }
      if (next === 'wait') { this.remember({ ...base, ...(link?.restart ? { restart: true } : {}) }); this.set('in'); return; }
      this.remember({ ...base, ...(next === 'same' ? { mark: mark(state) } : {}) }); if (next === 'upload') await this.push(); else this.set('in');
    } catch (error) { this.away(error); }
  }
  async take(there, base) {
    this.busy = true; this.set('busy');
    try { await this.adopt(there, () => this.remember({ ...base, mark: there ? mark(there) : '', clean: false, more: false })); }
    catch (error) { this.away(error); this.tell('這台裝置的空間不夠，沒辦法換成雲端的進度。'); }
  }

  async push() {
    if (this.busy || !this.user || this.choice || this.erased || !this.holds()) return; this.busy = true; this.keep();
    const { uid } = this.user, { state } = this, now = mark(state), revision = (this.link?.uid === uid ? this.link.revision ?? 0 : 0) + 1; this.tried = Date.now(); if (this.stage !== 'in') this.set('busy');
    try {
      const last = this.link, id = `${Date.now()}-${Math.random()}`; this.remember({ ...last, uid, signedIn: true, more: false, since: false, sent: { revision, mark: now, id, more: !!(last?.more || last?.sent?.more) } }); const kept = await this.backend.write(uid, pack(state, id), revision); this.busy = false; if (this.turned(uid)) return;
      // Another device has been here since: look before doing anything. Refused twice, it is something else.
      if (!kept) { if (this.refused) { this.away(new Error('Refused')); return; } this.refused = true; await this.meet(); this.refused = false; return; }
      this.remember({ uid, signedIn: true, revision, mark: now, at: Date.now(), more: !!this.link?.more }); this.set('in');
    } catch (error) { this.away(error); }
  }
  get waiting() { const link = this.link; return this.signedIn && !this.choice && !this.erased && Object.keys(this.state.habitats).length > 0 && (link?.uid !== this.user.uid || !!link.more || link.mark !== mark(this.state)); }

  // Called every few seconds while the game is on screen. A long gap is a computer that has been asleep.
  tick(now = Date.now()) {
    const slept = this.ticked && now - Math.max(this.ticked, this.looked) > LOOK_MS; this.ticked = now; if (!navigator.onLine) return;
    if (this.expected) { if (!this.loading && now - this.tried > this.pause) this.load().catch(() => {}); return; }
    if (!this.signedIn || this.busy || this.choice || this.stage === 'old') return;
    if (this.stage === 'away') { if (now - this.tried > this.pause) this.meet(); } else if (slept) this.meet(); else if (now - this.tried > SYNC_MS && this.waiting) this.push();
  }
  // The network is back.
  again() { if (this.stage === 'away' || this.expected) { this.failures = 0; this.tried = 0; this.tick(); } }
  leaving() { if (this.stage === 'in' && Date.now() - this.tried > LEAVE_MS && this.waiting) this.push(); }
  back() { if (this.stage === 'in' && Date.now() - this.looked > LOOK_MS) this.meet(); }
  // Asked for by hand: everything goes, the points and leaves of the last minutes too.
  // An island last played under another account is never sent without looking, and asking, first.
  now() { return this.stage !== 'old' && this.link?.uid === this.user?.uid && Object.keys(this.state.habitats).length ? this.push() : this.meet(); }

  async choose(side) {
    const { choice, user } = this; if (!choice) return; this.choice = null; const base = { uid: user.uid, signedIn: true, revision: choice.revision, at: 0 };
    if (side === 'cloud') { await this.take(choice.there, base); return; } if (side === 'fresh') { await this.take(null, base); return; }
    this.remember({ ...base, mark: '' }); await this.push();
  }
  // Leaves nothing behind on a computer other people use, but only when the cloud has it all.
  async signOutAndClear() {
    for (let i = 0; this.busy && i < 150; i++) await new Promise(resolve => setTimeout(resolve, 100)); // a save on its way
    if (this.erased || this.busy) return false; this.clearing = true; await this.now(); this.clearing = false; if (this.stage !== 'in' || this.waiting) return false;
    this.busy = true; this.user = null; await this.backend.leave().catch(() => {}); await this.adopt(null, () => this.remember(null)); return true;
  }
  // 重新開始: the next save starts the cloud copy again too, instead of the old island coming back.
  restart() { this.replaced({ restart: true }); }
  // Another island on this device. It is news for whoever is signed in. With nobody signed in it is no longer the island of the last account either.
  replaced(how = {}) { this.remember(this.link?.signedIn && this.link.uid ? { ...this.link, mark: '', clean: false, more: false, restart: false, since: true, ...how } : this.link?.signedIn ? { signedIn: true } : null); }
  async erase() {
    this.busy = true; this.set('busy');
    try { await this.backend.erase(this.user.uid); this.remember(null); this.user = null; this.erased = false; this.busy = false; this.set('out'); return true; }
    catch (error) { this.busy = false; console.warn('Erase:', error); this.erased ||= error.code === 'half'; this.set(this.user ? 'in' : 'out', PROBLEMS[error.code] || '資料還沒有刪除，請再試一次。'); return false; }
  }
}
