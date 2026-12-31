import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CloudSave, SYNC_MS, insideApp, outsideLink } from '../src/cloud/index.js';
import { cloudPanel, cloudStatus, surePanel } from '../src/cloud/panel.js';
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
  const it = { state, moved: 0, told: [], use() { globalThis.localStorage = storage; Object.defineProperty(globalThis, 'navigator', { value: { onLine: true, userAgent: '' }, configurable: true }); return it; },
    // The page loads again after taking another save, as in the game.
    open(uid) { it.use(); it.cloud = new CloudSave({ state: it.state, changed() {}, tell: words => it.told.push(words), adopt: async (next, done) => { it.state = next ?? newGame(NOW); it.moved++; done(); const again = it.cloud.link?.signedIn; it.open(uid); if (again) { it.cloud.user = await it.cloud.backend.signIn(); await it.cloud.meet(); } } }); it.cloud.backend = cloudServer.backend(uid); return it; } };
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
  const other = device(cloud, grow(newGame(NOW), 4)).open('amy'); await other.cloud.signIn(); await other.cloud.choose('here'); await other.cloud.signOut(); assert.equal(other.cloud.link.signedIn, false); other.open('ben'); await other.cloud.signIn(); assert.equal(other.cloud.choice.kind, 'ask-owner'); assert.ok(!cloud.saves.has('ben'));
  assert.equal(other.cloud.link.signedIn, true, 'whoever opens the game next sees that Ben is signed in'); await other.cloud.choose('fresh'); assert.equal(restoredCount(other.state), 0); assert.ok(!cloud.saves.has('ben')); assert.equal(restoredCount(unpack(cloud.saves.get('amy'))), 4);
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

test('存到一半關掉網頁，下次不會誤以為是別台裝置存的', async () => {
  const cloud = server(), phone = device(cloud, grow(newGame(NOW), 2)).open('amy'); await phone.cloud.signIn(); grow(phone.state, 3); const { backend } = phone.cloud; let gone; phone.cloud.backend = { ...backend, write: async (...sent) => { await backend.write(...sent); gone(); return new Promise(() => {}); } };
  await new Promise(resolve => { gone = resolve; phone.cloud.push(); }); assert.equal(cloud.saves.get('amy').revision, 2); assert.equal(phone.cloud.link.revision, 1, 'the answer never came');
  grow(phone.state, 4); phone.open('amy'); await phone.cloud.signIn(); assert.equal(phone.cloud.choice, null); assert.equal(phone.cloud.stage, 'in'); assert.equal(restoredCount(unpack(cloud.saves.get('amy'))), 4);
});

test('在一台刪除，另一台不會又把資料傳回去', async () => {
  const cloud = server(), phone = device(cloud, grow(newGame(NOW), 2)).open('amy'); await phone.cloud.signIn(); const laptop = device(cloud).open('amy'); await laptop.cloud.signIn(); await laptop.cloud.erase();
  phone.use(); grow(phone.state, 3); await phone.cloud.push(); assert.equal(phone.cloud.stage, 'out'); assert.equal(cloud.saves.size, 0); assert.equal(phone.told.length, 1); assert.equal(restoredCount(phone.state), 3);
});

test('兩個分頁同時開著，舊的分頁不會蓋掉新的', async () => {
  const cloud = server(), first = device(cloud, grow(newGame(NOW), 2)).open('amy'); await first.cloud.signIn(); const second = new CloudSave({ state: unpack(pack(first.state), NOW), changed() {}, tell() {}, adopt() { assert.fail('nothing to take'); } }); second.backend = cloud.backend('amy'); await second.signIn();
  grow(first.state, 5); await first.cloud.push(); grow(second.state, 3); await second.push(); assert.equal(second.stage, 'ask'); assert.equal(restoredCount(unpack(cloud.saves.get('amy'))), 5);
});

test('換人登入而且兩邊都有島，會說清楚哪一座是別人的；可以先不決定', async () => {
  const cloud = server(), school = device(cloud, grow(newGame(NOW), 4)).open('amy'); await school.cloud.signIn(); await school.cloud.signOut(); const home = device(cloud, grow(newGame(NOW), 2)).open('ben'); await home.cloud.signIn();
  school.open('ben'); await school.cloud.signIn(); assert.equal(school.cloud.choice.kind, 'ask'); assert.equal(school.cloud.choice.other, true); const asked = cloudPanel(school.cloud, 4); assert.match(asked, /另一個帳戶/); assert.match(asked, /先不決定，登出/); assert.match(surePanel(school.cloud.choice, 'cloud'), /4 個家/); assert.match(surePanel(school.cloud.choice, 'here'), /2 個家/);
  await school.cloud.signOut(); assert.equal(school.cloud.stage, 'out'); assert.equal(restoredCount(school.state), 4); assert.equal(restoredCount(unpack(cloud.saves.get('amy'))), 4); assert.equal(restoredCount(unpack(cloud.saves.get('ben'))), 2);
});

test('只有玩家手上的分頁會寫入雲端和這台裝置', async () => {
  const cloud = server(), tab = device(cloud, grow(newGame(NOW), 2)).open('amy'); await tab.cloud.signIn(); let mine = false; tab.cloud.holds = () => mine; const before = localStorage.getItem('taiwan-life-cloud'); grow(tab.state, 3);
  await tab.cloud.push(); await tab.cloud.meet(); tab.cloud.restart(); assert.equal(cloud.saves.get('amy').revision, 1); assert.equal(localStorage.getItem('taiwan-life-cloud'), before); mine = true; await tab.cloud.push(); assert.equal(cloud.saves.get('amy').revision, 2);
});

test('一直存不上去，就越來越少嘗試；連上後恢復', async () => {
  const cloud = server(), phone = device(cloud, grow(newGame(NOW), 2)).open('amy'); await phone.cloud.signIn(); grow(phone.state, 3); let tries = 0; const { backend } = phone.cloud, start = Date.now(), real = Date.now; let now = start;
  try {
    Date.now = () => now; phone.cloud.backend = { ...backend, read: async () => { tries++; throw Object.assign(new Error('quota'), { code: 'resource-exhausted' }); }, write: async () => { tries++; throw new Error('quota'); } };
    for (; now < start + 3_600_000; now += 4000) { phone.cloud.tick(); await new Promise(resolve => setImmediate(resolve)); } assert.ok(tries >= 4 && tries <= 9, `${tries} tries in an hour`); assert.match(cloudStatus(phone.cloud), /明天/);
    phone.cloud.backend = backend; phone.cloud.again(); await new Promise(resolve => setImmediate(resolve)); await new Promise(resolve => setImmediate(resolve));
  } finally { Date.now = real; }
  assert.equal(phone.cloud.stage, 'in'); assert.equal(restoredCount(unpack(cloud.saves.get('amy'))), 3);
});

test('遊戲改版後讀出來的島有點不同，不會誤以為兩邊都玩過', async () => {
  const cloud = server(), phone = device(cloud, grow(newGame(NOW), 2)).open('amy'); await phone.cloud.signIn(); phone.cloud.noted(); const laptop = device(cloud).open('amy'); await laptop.cloud.signIn(); grow(laptop.state, 4); await laptop.cloud.push();
  phone.state.missionSerial += 3; phone.open('amy'); await phone.cloud.signIn(); assert.equal(phone.cloud.choice, null); assert.equal(restoredCount(phone.state), 4);
  phone.cloud.noted(); grow(phone.state, 5); phone.cloud.noted(); grow(laptop.state, 6); laptop.use(); await laptop.cloud.push(); phone.use(); phone.open('amy'); await phone.cloud.signIn(); assert.equal(phone.cloud.stage, 'ask', 'something new is still asked about');
});

test('登出後重新開始或匯入，再登入會先問，不會直接換掉雲端的島', async () => {
  for (const change of ['restart', 'replaced']) {
    const cloud = server(), home = device(cloud, grow(newGame(NOW), 5)).open('amy'); await home.cloud.signIn(); home.cloud.noted(); await home.cloud.signOut(); home.cloud[change](); home.state = grow(newGame(NOW), 1); home.open('amy'); home.cloud.noted(); await home.cloud.signIn();
    assert.equal(home.cloud.choice?.kind, 'ask', change); assert.equal(restoredCount(unpack(cloud.saves.get('amy'))), 5);
  }
});

test('登入時匯入的島算新進度：會存上去，別台玩過就先問', async () => {
  const cloud = server(), home = device(cloud, grow(newGame(NOW), 3)).open('amy'); await home.cloud.signIn(); home.cloud.noted(); home.cloud.replaced(); home.state = grow(newGame(NOW), 6); home.open('amy'); home.cloud.noted(); await home.cloud.signIn(); assert.equal(home.cloud.stage, 'in'); assert.equal(restoredCount(unpack(cloud.saves.get('amy'))), 6);
  const phone = device(cloud).open('amy'); await phone.cloud.signIn(); grow(phone.state, 7); await phone.cloud.push(); home.use(); home.cloud.replaced(); home.state = grow(newGame(NOW), 2); home.open('amy'); await home.cloud.signIn(); assert.equal(home.cloud.choice?.kind, 'ask'); assert.equal(restoredCount(unpack(cloud.saves.get('amy'))), 7);
});

test('收下的觀察點數也會存；清除這台裝置前，最後的點數一定先存好', async () => {
  const cloud = server(), home = device(cloud, grow(newGame(NOW), 3)).open('amy'); await home.cloud.signIn(); home.state.hearts += 5n; assert.equal(home.cloud.waiting, false); home.cloud.gained(); assert.equal(home.cloud.waiting, true); await home.cloud.push(); assert.equal(home.cloud.waiting, false);
  home.state.hearts += 9_000_000n; const { hearts } = home.state; assert.equal(await home.cloud.signOutAndClear(), true); assert.equal(restoredCount(home.state), 0); await home.cloud.signIn(); assert.equal(home.state.hearts, hearts);
  const phone = device(cloud).open('amy'); await phone.cloud.signIn(); grow(phone.state, 4); await phone.cloud.push(); home.use(); const moved = home.moved; assert.equal(await home.cloud.signOutAndClear(), true, 'the other device is ahead'); assert.equal(home.moved, moved + 1); assert.equal(home.cloud.link, null); assert.equal(restoredCount(home.state), 0); assert.equal(restoredCount(unpack(cloud.saves.get('amy'))), 4);
});

test('在別人的裝置登入又剛好斷線，按「現在就存」不會把別人的島存進自己的帳戶', async () => {
  const cloud = server(), home = device(cloud, grow(newGame(NOW), 4)).open('amy'); await home.cloud.signIn(); await home.cloud.signOut(); home.open('ben'); cloud.online = false; await home.cloud.signIn(); assert.equal(home.cloud.stage, 'away'); cloud.online = true;
  await home.cloud.now(); assert.equal(home.cloud.choice?.kind, 'ask-owner'); assert.ok(!cloud.saves.has('ben')); assert.equal(await home.cloud.signOutAndClear(), false); assert.equal(restoredCount(home.state), 4);
});

// A save that arrives although its answer is late, or never comes.
const slow = (cloud, phone, answer) => { const { backend } = phone.cloud; phone.cloud.backend = { ...backend, write: async (...sent) => { const kept = await backend.write(...sent); await answer; return kept; } }; return () => { phone.cloud.backend = backend; }; };
test('存檔還在路上時又收下點數，或按了清除，點數都不會少', async () => {
  const cloud = server(), phone = device(cloud, grow(newGame(NOW), 2)).open('amy'); await phone.cloud.signIn(); let arrive; const quick = slow(cloud, phone, new Promise(resolve => { arrive = resolve; })); grow(phone.state, 3); const sending = phone.cloud.push(); await new Promise(resolve => setImmediate(resolve));
  phone.state.hearts += 7n; phone.cloud.gained(); const clearing = phone.cloud.signOutAndClear(); setTimeout(() => { quick(); arrive(); }, 20); await sending; assert.equal(phone.cloud.waiting, true); const { hearts } = phone.state; assert.equal(await clearing, true); assert.equal(unpack(cloud.saves.get('amy')).hearts, hearts);
});

test('兩台都只收了點數，沒存成功的那台不會把別台的存檔當成自己的', async () => {
  const cloud = server(), phone = device(cloud, grow(newGame(NOW), 2)).open('amy'); await phone.cloud.signIn(); const laptop = device(cloud).open('amy'); await laptop.cloud.signIn();
  phone.use(); phone.state.hearts += 150n; phone.cloud.gained(); cloud.online = false; await phone.cloud.push(); cloud.online = true; laptop.use(); laptop.state.hearts += 900n; const { hearts } = laptop.state; laptop.cloud.gained(); await laptop.cloud.push();
  phone.use(); await phone.cloud.meet(); assert.equal(phone.cloud.choice?.kind, 'ask'); assert.equal(unpack(cloud.saves.get('amy')).hearts, hearts);
});

test('存檔的回覆沒收到就重新開始，舊的島不會跑回來', async () => {
  const cloud = server(), phone = device(cloud, grow(newGame(NOW), 2)).open('amy'); await phone.cloud.signIn(); slow(cloud, phone, new Promise(() => {})); grow(phone.state, 5); phone.cloud.push(); await new Promise(resolve => setImmediate(resolve)); assert.equal(cloud.saves.get('amy').revision, 2);
  phone.cloud.restart(); phone.state = newGame(NOW); phone.open('amy'); await phone.cloud.signIn(); assert.equal(restoredCount(phone.state), 0); assert.equal(phone.cloud.choice, null); grow(phone.state, 1); await phone.cloud.push(); assert.equal(restoredCount(unpack(cloud.saves.get('amy'))), 1);
});

test('電腦睡醒以後，會先看看別台有沒有玩過', async () => {
  const cloud = server(), laptop = device(cloud, grow(newGame(NOW), 2)).open('amy'); await laptop.cloud.signIn(); laptop.cloud.tick(NOW); const phone = device(cloud).open('amy'); await phone.cloud.signIn(); grow(phone.state, 5); await phone.cloud.push();
  laptop.use(); laptop.cloud.tick(NOW + 4000); assert.equal(laptop.moved, 0); laptop.cloud.tick(NOW + 3_600_000); await new Promise(resolve => setTimeout(resolve, 5)); assert.equal(restoredCount(laptop.state), 5);
});

test('刪除失敗會說出來，刪到一半也不會把進度再傳回去', async () => {
  const cloud = server(), phone = device(cloud, grow(newGame(NOW), 2)).open('amy'); await phone.cloud.signIn(); const { backend } = phone.cloud, failing = code => ({ ...backend, erase: async uid => { if (code === 'half') await backend.erase(uid); throw Object.assign(new Error(code), { code }); } });
  for (const code of ['auth/popup-blocked', 'auth/popup-closed-by-user', 'auth/user-mismatch', 'other']) { phone.cloud.backend = failing(code); assert.equal(await phone.cloud.erase(), false); assert.ok(phone.cloud.problem, code); assert.match(cloudPanel(phone.cloud, 2), /role="alert"/); } assert.equal(cloud.saves.size, 1);
  phone.cloud.backend = failing('half'); await phone.cloud.erase(); assert.match(phone.cloud.problem, /再按一次/); grow(phone.state, 3); await phone.cloud.push(); await phone.cloud.meet(); phone.cloud.tick(Date.now() + SYNC_MS * 9); assert.equal(cloud.saves.size, 0); phone.cloud.backend = backend; assert.equal(await phone.cloud.erase(), true); assert.equal(phone.cloud.stage, 'out');
});

test('鳥自己飛來不算玩過，收愛心、解任務才算', () => {
  const state = grow(newGame(NOW), 2), before = mark(state); state.trees = {}; state.xp += 12; state.hearts += 5n; state.lodgers = ['x']; assert.equal(mark(state), before); state.missions = [{ type: 'hearts', progress: 1, goal: 2 }]; assert.notEqual(mark(state), before);
});

test('認得出 LINE 和其他 App 的內建瀏覽器', () => {
  assert.equal(insideApp('Mozilla/5.0 (iPhone) AppleWebKit/605 Mobile/15E148 Safari Line/15.20.0'), 'line'); assert.equal(insideApp('Mozilla/5.0 (iPhone) AppleWebKit Instagram 300.0'), 'app'); assert.equal(insideApp('Mozilla/5.0 (Linux; Android 16; Pixel; wv) AppleWebKit Chrome/140 Mobile Safari'), 'app');
  assert.equal(insideApp('Mozilla/5.0 (iPhone) AppleWebKit/605 Version/19.0 Mobile/15E148 Safari/604.1'), ''); assert.equal(insideApp('Mozilla/5.0 (iPhone) AppleWebKit/605 Mobile/15E148 Barcelona 350.0'), 'app'); assert.equal(insideApp('Mozilla/5.0 (iPhone) AppleWebKit/605 Mobile/15E148', false), 'app'); assert.equal(insideApp('Mozilla/5.0 (iPhone) AppleWebKit/605 Mobile/15E148', true), '', 'the game on the home screen'); assert.equal(outsideLink('https://gift-1215.github.io/Taiwan_Life_v2/?a=1'), 'https://gift-1215.github.io/Taiwan_Life_v2/?a=1&openExternalBrowser=1');
});

test('資料庫規則和程式寫的欄位一致', () => {
  const rules = readFileSync('firebase/firestore.rules', 'utf8'), fields = [...rules.match(/hasOnly\(\[(.*?)\]/)[1].matchAll(/'(\w+)'/g)].map(([, name]) => name); assert.deepEqual(fields.sort(), [...Object.keys(pack(newGame(NOW))), 'revision', 'savedAt'].sort());
});

test('更新前就開著的網頁：登入檔案已經換掉，就換成新版再登入，不會一直失敗', async () => {
  const phone = device(server()).use(), asks = [], make = renew => new CloudSave({ state: phone.state, changed() {}, adopt() {}, bring: async () => { throw new TypeError('Importing a module script failed.'); }, renew: async anyway => { asks.push(anyway); return renew(anyway); } });
  const settled = promise => Promise.race([promise.then(() => 'done', () => 'failed'), new Promise(resolve => setTimeout(resolve, 20, 'waiting'))]);
  const old = make(() => true); assert.equal(await settled(old.load(true)), 'waiting', 'the page is about to load again'); assert.equal(old.problem, ''); assert.deepEqual(asks.splice(0), [false]);
  // The same version is online: the player is told, and asking once more loads the page again.
  const same = make(anyway => anyway); assert.equal(await settled(same.load(true)), 'failed'); assert.match(same.problem, /再試一次/); assert.equal(await settled(same.load(true)), 'waiting'); assert.deepEqual(asks.splice(0), [false, true]);
  // Nobody asked, or there is no network: the game goes on.
  const quiet = make(() => true); assert.equal(await settled(quiet.load()), 'failed'); navigator.onLine = false; assert.equal(await settled(quiet.load(true)), 'failed'); assert.match(quiet.problem, /沒有網路/); assert.deepEqual(asks, []);
});
