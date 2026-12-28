import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CloudSave, SYNC_MS, insideApp, outsideLink } from '../src/cloud/index.js';
import { decide, mark, pack, unpack } from '../src/cloud/save.js';
import { newGame, nextHabitat, restoreHabitat, restoredCount, schedulePhoto } from '../src/game.js';

const JPEG = `data:image/jpeg;base64,${'A'.repeat(4000)}`, NOW = 1_800_000_000_000;
const grow = (state, homes) => { while (restoredCount(state) < homes) { state.xp += 1e7; state.energy = 10n ** 90n; assert.ok(restoreHabitat(state, nextHabitat(state).habitat.id, NOW)); } return state; };

// Stands in for Firestore, with the two promises of firebase/firestore.rules that matter here: your own save only, one revision at a time.
function server() {
  const saves = new Map(); let online = true; const reach = () => { if (!online) throw new Error('offline'); };
  return { saves, set online(value) { online = value; }, backend: uid => ({
    signIn: async () => ({ uid, email: `${uid}@example.com` }), leave: async () => {}, erase: async id => { reach(); saves.delete(id); },
    read: async id => { reach(); assert.equal(id, uid); return saves.has(id) ? { ...saves.get(id) } : null; },
    write: async (id, { save }, revision) => { reach(); assert.equal(id, uid); if (revision !== (saves.get(id)?.revision ?? 0) + 1) return false; saves.set(id, { save, revision, at: NOW }); return true; },
  }) };
}
// A browser: its own storage and its own island. use() makes it the one in front of the player.
function device(cloudServer, state = newGame(NOW)) {
  const kept = new Map(), storage = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, String(value)), removeItem: key => kept.delete(key) };
  const it = { state, moved: 0, use() { globalThis.localStorage = storage; Object.defineProperty(globalThis, 'navigator', { value: { onLine: true, userAgent: '' }, configurable: true }); return it; },
    // The page loads again after taking another save, as in the game.
    open(uid) { it.use(); it.cloud = new CloudSave({ state: it.state, changed() {}, adopt: async (next, done) => { it.state = next ?? newGame(NOW); it.moved++; done(); const again = it.cloud.link?.signedIn; it.open(uid); if (again) { it.cloud.user = await it.cloud.backend.signIn(); await it.cloud.meet(); } } }); it.cloud.backend = cloudServer.backend(uid); return it; } };
  return it;
}

test('存到雲端的進度沒有照片圖片，讀回來和原本一樣', () => {
  const state = grow(newGame(NOW), 4); schedulePhoto(state, { subject: { id: 'muntjac', behavior: { key: 'walk' } }, framing: 'good', image: JPEG }, NOW); state.photos['muntjac:walk'] = { animal: 'muntjac', behavior: 'walk', stars: 3, framed: true, takenAt: NOW, readyAt: NOW + 1, image: JPEG };
  const packed = pack(state); assert.ok(!packed.save.includes('base64')); assert.ok(packed.save.length < 100_000, 'fits the limit in the rules'); assert.equal(packed.homes, 4); for (const name of ['homes', 'photos', 'rank']) assert.ok(Number.isInteger(packed[name]), `${name} is a whole number, as the rules ask`);
  const back = unpack(packed, NOW); assert.equal(restoredCount(back), 4); assert.equal(back.photos['muntjac:walk'].stars, 3); assert.equal(back.printing, null); assert.equal(mark(back), mark(state));
});

test('比較新的遊戲版本存的進度，舊版本不會去動它', async () => {
  const cloud = server(), raw = JSON.parse(pack(grow(newGame(NOW), 3)).save); raw.economyRevision++; assert.equal(unpack({ save: JSON.stringify(raw) }), null);
  cloud.saves.set('amy', { save: JSON.stringify(raw), revision: 7, at: NOW }); const phone = device(cloud, grow(newGame(NOW), 1)).open('amy'); await phone.cloud.signIn(); assert.equal(phone.cloud.stage, 'old'); phone.cloud.tick(NOW * 2); assert.equal(cloud.saves.get('amy').revision, 7);
});

test('在手機登入會存上去，新電腦登入就接著玩', async () => {
  const cloud = server(), phone = device(cloud, grow(newGame(NOW), 3)).open('amy'); await phone.cloud.signIn(); assert.equal(phone.cloud.stage, 'in'); assert.equal(cloud.saves.get('amy').revision, 1);
  const laptop = device(cloud).open('amy'); await laptop.cloud.signIn(); assert.equal(restoredCount(laptop.state), 3); assert.equal(laptop.moved, 1); assert.equal(laptop.cloud.stage, 'in');
  // Played on the laptop; the phone did nothing meanwhile, so it simply follows.
  grow(laptop.state, 5); await laptop.cloud.now(); assert.equal(cloud.saves.get('amy').revision, 2); phone.use(); phone.state.energy += 5n; await phone.cloud.meet(); assert.equal(restoredCount(phone.state), 5); assert.equal(phone.cloud.choice, null);
});

test('兩台都玩過就讓玩家選，選之前不會蓋掉任何一邊', async () => {
  const cloud = server(), phone = device(cloud, grow(newGame(NOW), 2)).open('amy'); await phone.cloud.signIn(); const laptop = device(cloud).open('amy'); await laptop.cloud.signIn();
  grow(laptop.state, 6); await laptop.cloud.now(); phone.use(); grow(phone.state, 3); await phone.cloud.push(); assert.equal(phone.cloud.stage, 'ask'); assert.equal(phone.cloud.choice.here.homes, 3); assert.equal(phone.cloud.choice.cloud.homes, 6);
  phone.cloud.tick(Date.now() + SYNC_MS * 9); phone.cloud.leaving(); assert.equal(cloud.saves.get('amy').revision, 2, 'nothing is written while the question is open'); assert.equal(restoredCount(phone.state), 3);
  await phone.cloud.choose('here'); assert.equal(cloud.saves.get('amy').revision, 3); assert.equal(JSON.parse(cloud.saves.get('amy').save).habitats && restoredCount(unpack(cloud.saves.get('amy'))), 3);
  laptop.use(); await laptop.cloud.meet(); assert.equal(restoredCount(laptop.state), 3, 'the laptop had nothing new, so it follows');
});

test('沒有網路時照樣玩，連上後再存', async () => {
  const cloud = server(), phone = device(cloud, grow(newGame(NOW), 1)).open('amy'); await phone.cloud.signIn(); cloud.online = false; grow(phone.state, 2); await phone.cloud.push(); assert.equal(phone.cloud.stage, 'away'); assert.equal(restoredCount(phone.state), 2);
  cloud.online = true; await phone.cloud.meet(); assert.equal(phone.cloud.stage, 'in'); assert.equal(restoredCount(unpack(cloud.saves.get('amy'))), 2);
});

test('島自己長大不算新進度，不會一直寫入', async () => {
  const cloud = server(), phone = device(cloud, grow(newGame(NOW), 2)).open('amy'); await phone.cloud.signIn(); phone.state.energy += 10n ** 9n; phone.state.lastTick += 60_000; assert.equal(phone.cloud.waiting, false);
  phone.cloud.tick(Date.now() + SYNC_MS * 5); assert.equal(cloud.saves.get('amy').revision, 1); grow(phone.state, 3); phone.cloud.tick(Date.now() + 1000); assert.equal(cloud.saves.get('amy').revision, 1, 'not more often than every two minutes'); phone.cloud.tick(Date.now() + SYNC_MS + 1000); await new Promise(resolve => setTimeout(resolve)); assert.equal(cloud.saves.get('amy').revision, 2);
});

test('共用的電腦：清除後不留東西，換人登入不會拿到別人的島', async () => {
  const cloud = server(), school = device(cloud, grow(newGame(NOW), 4)).open('amy'); await school.cloud.signIn(); assert.equal(await school.cloud.signOutAndClear(), true); assert.equal(restoredCount(school.state), 0); assert.equal(school.cloud.link, null); assert.equal(restoredCount(unpack(cloud.saves.get('amy'))), 4);
  const other = device(cloud, grow(newGame(NOW), 4)).open('amy'); await other.cloud.signIn(); await other.cloud.choose('here'); await other.cloud.signOut(); other.open('ben'); await other.cloud.signIn(); assert.equal(other.cloud.choice.kind, 'ask-owner'); assert.ok(!cloud.saves.has('ben'));
  await other.cloud.choose('fresh'); assert.equal(restoredCount(other.state), 0); assert.ok(!cloud.saves.has('ben')); assert.equal(restoredCount(unpack(cloud.saves.get('amy'))), 4);
});

test('還沒存上去就不會清除這台裝置', async () => {
  const cloud = server(), school = device(cloud, grow(newGame(NOW), 1)).open('amy'); await school.cloud.signIn(); grow(school.state, 2); cloud.online = false; assert.equal(await school.cloud.signOutAndClear(), false); assert.equal(restoredCount(school.state), 2); assert.ok(school.cloud.signedIn);
});

test('重新開始以後，舊的島不會從雲端跑回來', () => {
  const link = { uid: 'amy', revision: 3, mark: 'x', restart: true }, cloud = { revision: 3 }; assert.equal(decide({ cloud, state: newGame(NOW), link, uid: 'amy' }), 'wait'); assert.equal(decide({ cloud, state: grow(newGame(NOW), 1), link, uid: 'amy' }), 'upload'); assert.equal(decide({ cloud, state: newGame(NOW), link: { ...link, restart: false }, uid: 'amy' }), 'download');
});

test('刪除雲端資料後，這台裝置的島還在，也不會自己再上傳', async () => {
  const cloud = server(), phone = device(cloud, grow(newGame(NOW), 2)).open('amy'); await phone.cloud.signIn(); assert.equal(await phone.cloud.erase(), true); assert.equal(cloud.saves.size, 0); assert.equal(phone.cloud.stage, 'out'); assert.equal(restoredCount(phone.state), 2); phone.cloud.tick(Date.now() + SYNC_MS * 9); assert.equal(cloud.saves.size, 0);
});

test('認得出 LINE 和其他 App 的內建瀏覽器', () => {
  assert.equal(insideApp('Mozilla/5.0 (iPhone) AppleWebKit/605 Mobile/15E148 Safari Line/15.20.0'), 'line'); assert.equal(insideApp('Mozilla/5.0 (iPhone) AppleWebKit Instagram 300.0'), 'app'); assert.equal(insideApp('Mozilla/5.0 (Linux; Android 16; Pixel; wv) AppleWebKit Chrome/140 Mobile Safari'), 'app');
  assert.equal(insideApp('Mozilla/5.0 (iPhone) AppleWebKit/605 Version/19.0 Mobile/15E148 Safari/604.1'), ''); assert.equal(outsideLink('https://gift-1215.github.io/Taiwan_Life_v2/?a=1'), 'https://gift-1215.github.io/Taiwan_Life_v2/?a=1&openExternalBrowser=1');
});

test('資料庫規則和程式寫的欄位一致', () => {
  const rules = readFileSync('firebase/firestore.rules', 'utf8'), fields = [...rules.match(/hasOnly\(\[(.*?)\]/)[1].matchAll(/'(\w+)'/g)].map(([, name]) => name); assert.deepEqual(fields.sort(), [...Object.keys(pack(newGame(NOW))), 'revision', 'savedAt'].sort());
});
