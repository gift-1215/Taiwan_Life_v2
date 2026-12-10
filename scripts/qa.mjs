import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { advance, MAX_STARS, MIGRATION_MS, newGame, restoreHabitat, schedulePhoto, serialize } from '../src/game.js';
import { whole } from '../src/amount.js';
import { HABITATS } from '../src/data.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const base = process.env.QA_URL || 'http://127.0.0.1:5173/';
const browser = await chromium.launch({ headless: true, executablePath: existsSync(chrome) ? chrome : undefined, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
await mkdir('test-results', { recursive: true });
const epoch = new Date('2026-11-30T10:00:00+08:00').getTime();
const blankSaveKey = 'taiwan-life-save-v2';
const errors = [];
const screenshot = (page, name) => page.screenshot({ path: `test-results/${name}.png`, animations: 'disabled', timeout:60_000 });
const currentSave = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), blankSaveKey);

async function load(context, path = '') {
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.clock.install({ time: epoch });
  await page.goto(base + path);
  return page;
}

async function preparePortraits(only) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(base + 'icon.svg');
  const files = await page.evaluate(async only => {
    const { renderPortraitAtlas } = await import('/src/scene.js');
    const { ANIMALS, PLANTS } = await import('/src/data.js');
    const all=[...ANIMALS.map(a=>['animal',a.id]),...PLANTS.map(p=>['plant',p.id])];
    return renderPortraitAtlas(only?all.filter(([,id])=>only.includes(id)):all);
  }, only);
  await mkdir('src/portraits', { recursive: true });
  for (const [name, value] of Object.entries(files)) {
    assert.ok(value.startsWith('data:image/webp;base64,'));
    const image = Buffer.from(value.split(',')[1], 'base64');
    assert.ok(image.byteLength > 900, `${name} portrait should contain a rendered subject`);
    await writeFile(`src/portraits/${name}.webp`, image);
  }
  await context.close();
  console.log(`Rendered ${Object.keys(files).length} original portraits from the in-game models.`);
}

async function checkMapDrag(page, touch = false) {
  assert.equal(await page.locator('#map-status').count(), 0, 'the map controls hint is removed');
  const { width, height } = page.viewportSize();
  const id=await page.locator('.debris-pin:visible').evaluateAll(nodes=>nodes.map(node=>({id:node.dataset.id,
    distance:Math.hypot(parseFloat(node.style.left)-innerWidth/2,parseFloat(node.style.top)-innerHeight/2)}))
    .sort((a,b)=>a.distance-b.distance)[0]?.id);
  assert.ok(id,'there is a projected object to measure');
  const node=page.locator(`.debris-pin[data-id="${id}"]`);
  const marker=()=>node.evaluate(pin=>[parseFloat(pin.style.left),parseFloat(pin.style.top)]);
  const x = Math.round(width * .22), y = Math.round(height * .30);
  assert.equal(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.tagName,[x,y]),'CANVAS');
  const session = touch ? await page.context().newCDPSession(page) : null;
  const sendTouch = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
  for (const [dx, dy] of [[0, 32], [32, 0], [0, -32], [-32, 0]]) {
    const before = await marker();
    if (session) {
      await sendTouch('touchStart', [{ x, y }]);
      await sendTouch('touchMove', [{ x: x + dx, y: y + dy }]);
    } else {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy);
    }
    await page.clock.fastForward(80);
    const during = await marker();
    if (session) await sendTouch('touchEnd', []);
    else await page.mouse.up();
    await page.clock.fastForward(200);
    const after = await marker();
    const sameOffset = ([a,b],[c,d],x,y)=>Math.hypot(c-a-x,d-b-y)<2;
    assert.ok(sameOffset(before,during,dx,dy),`Map follows the ${touch?'touch':'mouse'} drag (${before} → ${during}, wanted +${dx},+${dy})`);
    assert.ok(sameOffset(during,after,0,0),'Map stops moving when the drag ends');
  }
  if (session) await session.detach();
}

async function revealRestoration(page) {
  const pin=page.locator('#goal-action'), locate=page.locator('#locate-restoration');
  await pin.or(locate).filter({visible:true}).waitFor();
  if(await locate.isVisible()) await locate.click();
  await pin.waitFor();
  return pin;
}

async function holdUpgrade(page, locator) {
  const { x, y, width, height } = await locator.boundingBox();
  const session = await page.context().newCDPSession(page);
  const touchPoints = [{ x: Math.round(x + width / 2), y: Math.round(y + height / 2) }];
  await session.send('Input.dispatchTouchEvent', { type:'touchStart',touchPoints });
  await page.clock.runFor(965);
  await session.send('Input.dispatchTouchEvent', { type:'touchEnd',touchPoints:[] });
  await session.detach();
}

async function checkFirstVisit() {
  const phone = await browser.newContext({ viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true });
  const page = await load(phone);
  await page.locator('#world canvas').waitFor();
  assert.equal(await page.locator('.scene-failure').count(),0);
  await screenshot(page,'v5-mobile-sea');
  assert.equal(await page.title(),'咱的島嶼 Taiwan Life');
  assert.equal(await page.locator('#energy').textContent(),'0');
  const wallet = () => page.locator('.currency').evaluateAll(cards=>cards.map(card=>[card.offsetWidth,card.offsetHeight]));
  const openingWallet = await wallet();
  await (await revealRestoration(page)).tap();
  await page.clock.fastForward(3000);
  await page.locator('#arrival-pin').waitFor();
  assert.match(await page.locator('#arrival-pin').textContent(),/山羌來訪/);
  assert.match(await page.locator('#goal-action').textContent(),/欒樹林.*260/s);
  assert.deepEqual(await wallet(),openingWallet);
  assert.ok(await page.locator('#energy-rate').isVisible() && await page.locator('#heart-rate').isVisible());
  await screenshot(page,'v5-mobile-meadow');
  await page.getByRole('button',{ name:'查看來訪' }).tap();

  await page.locator('.nav [data-tab="photo"]').tap();
  await page.waitForFunction(()=>document.querySelector('#camera-behavior')?.textContent==='山羌已入鏡');
  assert.equal(await page.locator('#camera-specimen').textContent(),'自由取景');
  assert.equal(await page.locator('.subject-picker').count(),0);
  assert.equal(await page.locator('#goal-action').isVisible(),false);
  assert.equal(await page.locator('.goal-meter').count(),0);
  await page.getByRole('button',{ name:'拍照',exact:true }).tap();
  await page.waitForFunction(key => !!JSON.parse(localStorage.getItem(key))?.printing, blankSaveKey, { timeout: 6000 });
  const job = (await currentSave(page)).printing;
  assert.ok(job && job.stars>=1 && job.stars<=3);
  assert.equal(await page.locator('#shutter').isDisabled(),true);
  assert.equal(await page.locator('#camera .photo-note, #camera .stars').count(),0);
  assert.equal(await page.locator('#album-dot').isVisible(),false);
  const paper=page.locator('#camera .printer .instant-paper');
  assert.equal(await paper.count(),1);
  assert.ok(Number(await paper.locator('img').evaluate(img=>getComputedStyle(img).opacity))<.2,'the first frame is white');
  await page.screenshot({path:'test-results/v9-mobile-printing.png'});
  await page.reload(); await page.locator('#world canvas').waitFor();
  assert.ok((await currentSave(page)).printing,'printing persists through reload');
  const remaining = await page.evaluate(readyAt=>Math.max(0,readyAt-Date.now()),job.readyAt);
  await page.clock.fastForward(remaining+1000);
  await page.locator('#album-dot').waitFor();
  await page.locator('#photo-ready').waitFor();
  await page.locator('#photo-ready').tap();
  const info = page.getByRole('dialog');
  await info.waitFor();
  await page.waitForFunction(()=>document.querySelector('.photo-large')?.naturalWidth===580);
  assert.equal(await info.locator('.stars').getAttribute('aria-label'),`${job.stars} 星`);
  assert.ok((await info.locator('.photo-note p').textContent()).length>15);
  assert.match(await page.locator('.album-summary').innerText(),new RegExp(`${job.stars}\\s*\\/ ${MAX_STARS}`));
  assert.equal(await page.locator('#album-dot').isVisible(),false);
  assert.equal(await page.locator('#photo-ready').isVisible(),false);
  assert.equal(await page.locator('.album-grid .instant-paper').count(),1);
  assert.ok(await info.locator('.instant-paper .photo-large').isVisible());
  await screenshot(page,'v5-mobile-photo-reveal');
  await page.locator('[data-action="dismiss"]').tap();
  await page.locator('.nav [data-tab="photo"]').tap();
  await page.getByRole('button',{ name:'離開相機' }).tap();
  assert.match(await page.locator('#toast-root').textContent(),/拍立得已就緒/);

  const heart=page.locator('.heart-pin[data-id="deer:0"]');
  for(let i=0;i<16 && !await heart.isVisible();i++) await page.clock.fastForward(2300);
  await heart.waitFor();
  assert.match(await heart.getAttribute('aria-label'),/山羌/);
  const beforeHeart = await currentSave(page);
  await heart.tap({ force:true });
  await heart.waitFor({ state:'hidden' });
  const afterHeart = await currentSave(page);
  assert.ok(BigInt(afterHeart.hearts)>BigInt(beforeHeart.hearts));

  assert.match(await page.locator('#quick-yield').textContent(),/生命力 \+.*秒/);
  await page.locator('.nav [data-tab="manage"]').tap();
  const habitatButton=page.locator('[data-live-upgrade][data-id="foothill"]');
  await habitatButton.tap();
  assert.equal((await currentSave(page)).habitats.foothill.level,2);
  assert.equal(await page.locator('.level').first().textContent(),'Lv.2');
  assert.match(await page.locator('.milestone').first().textContent(),/生命力 \+.*%/);
  await page.clock.fastForward(60_000);
  await holdUpgrade(page,habitatButton);
  const heldLevel=(await currentSave(page)).habitats.foothill.level;
  assert.ok(heldLevel>=4,'pressing the habitat upgrade repeatedly advances levels');
  await page.clock.runFor(420);
  assert.equal((await currentSave(page)).habitats.foothill.level,heldLevel,'release stops upgrading');
  await page.locator('.nav [data-tab="home"]').tap();

  const litter=page.locator('.debris-pin:visible').first();
  await checkMapDrag(page,true);
  const beforeLitter=(await currentSave(page)).litter.length;
  await litter.tap();
  assert.equal((await currentSave(page)).litter.length,beforeLitter-1);
  await page.locator('.nav [data-tab="manage"]').tap();
  for (let level=heldLevel;level<10;level++) {
    await page.clock.fastForward(10_000);
    await habitatButton.tap();
  }
  await page.getByRole('button',{name:'關閉面板'}).tap();
  await page.clock.fastForward(43_000);
  await (await revealRestoration(page)).tap();
  await page.clock.fastForward(3400);
  await page.locator('#arrival-pin[data-id="magpie:0"]').waitFor();
  assert.equal((await currentSave(page)).habitats['rain-tree'].level,1);
  await screenshot(page,'v5-mobile-canopy');

  const started=(await currentSave(page)).habitats.foothill.restoredAt;
  const toDusk=await page.evaluate(restoredAt=>(331_000-(Date.now()-restoredAt)%720_000+720_000)%720_000,started);
  await page.clock.fastForward(toDusk);
  await page.waitForFunction(()=>document.querySelector('#app').dataset.time==='dusk');
  await page.clock.fastForward(120_000);
  await page.waitForFunction(()=>document.querySelector('#app').dataset.time==='night');
  await page.clock.fastForward(5400);
  await screenshot(page,'v5-mobile-night');
  await page.clock.fastForward(420_000);
  await page.locator('.nav [data-tab="animals"]').tap();
  const animalButton=page.locator('[data-live-upgrade][data-id="foothill"]');
  assert.match(await page.locator('.upgrade-yield').first().textContent(),/觀察點數 \+/);
  assert.match(await page.locator('.milestone').first().textContent(),/觀察點數 \+.*%/);
  await holdUpgrade(page,animalButton);
  const animalLevel=(await currentSave(page)).habitats.foothill.animalLevel;
  assert.ok(animalLevel>=3,'pressing the animal upgrade repeatedly advances levels');
  for (let level=animalLevel;level<6;level++) await animalButton.tap();
  // Exercise the arrival action before its temporary toast expires under the fake clock.
  await page.locator('[data-action="show-arrival"][data-id="deer:1"]').dispatchEvent('click');
  assert.equal(await page.locator('.nav [data-tab="home"]').getAttribute('aria-current'), 'page');
  await page.clock.fastForward(700);
  await page.clock.runFor(260);
  await page.locator('#arrival-pin[data-id="deer:1"]').waitFor();
  await screenshot(page,'v5-mobile-second-deer');
  await phone.close();
  console.log('PASS: mobile restoration, free camera, concealed printing and unread photo reward, held habitat and animal upgrades, day cycle, pan, cleanup, and field hearts.');
}

async function checkExpansionAndScroll() {
  const desktop = await browser.newContext({ viewport: { width: 1180, height: 760 }, deviceScaleFactor: 1 });
  const preview = newGame(epoch);
  preview.energy = whole(1000n ** 24n);
  preview.hearts = whole(1000n ** 19n);
  for (const area of HABITATS.slice(0, HABITATS.findIndex(area=>area.id==='ridge'))) {
    restoreHabitat(preview, area.id, epoch);
    preview.habitats[area.id].level = 65;
    preview.habitats[area.id].animalLevel = 5;
  }
  preview.habitats['fern-ridge'].level = 54;
  schedulePhoto(preview, 'deer', 'mark', 'data:image/jpeg;base64,YQ==', epoch - 85_000);
  advance(preview, epoch);
  preview.unreadPhotos = [];
  preview.litter=[{id:'foothill:0',habitat:'foothill',slot:0,angle:0,style:'cup'}];
  const serialized = serialize(preview);
  await desktop.addInitScript(({ key, save }) => {
    if (localStorage.getItem(key)) return;
    const data = JSON.parse(save);
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 32;
    data.photos['deer:mark'].image = canvas.toDataURL('image/jpeg');
    localStorage.setItem(key, JSON.stringify(data));
  }, { key: blankSaveKey, save: serialized });
  const page = await load(desktop);
  await page.locator('#world canvas').waitFor();
  assert.match(await page.locator('#goal-action').textContent(), /石虎台地/);
  await screenshot(page, 'v5-desktop-expanded');
  assert.match(await page.locator('.debris-pin:visible').first().getAttribute('aria-label'), /手搖飲杯/);
  await checkMapDrag(page);
  await page.locator('.nav [data-tab="album"]').click();
  await page.locator('[data-action="album-star"][data-id="3"]').click();
  await page.waitForFunction(() => document.querySelector('.photo-card') !== null);
  await page.locator('.photo-card').click();
  assert.match(await page.locator('.modal .photo-note p').textContent(), /腺體.*氣味/s);
  await page.locator('[data-action="dismiss"]').click();
  await page.locator('.nav [data-tab="manage"]').click();
  const upgrade = page.locator('[data-live-upgrade][data-id="fern-ridge"]');
  await upgrade.scrollIntoViewIfNeeded();
  const before = await page.locator('#panel-body').evaluate(body => body.scrollTop);
  assert.ok(before > 100);
  await upgrade.click();
  const after = await page.locator('#panel-body').evaluate(body => body.scrollTop);
  assert.ok(Math.abs(before - after) < 3, `Upgrade unexpectedly moved scroll from ${before} to ${after}`);
  await page.getByRole('button',{name:'關閉面板'}).click();
  await (await revealRestoration(page)).click();
  await page.clock.fastForward(2700);
  assert.match(await page.locator('#goal-action').textContent(), /霧嶺山林/);
  await page.getByRole('button', { name: '全島視角' }).click();
  await page.clock.fastForward(1000);
  await screenshot(page, 'v5-desktop-raised');
  await desktop.close();
  console.log('PASS: mouse drags pan the map, and upgrades preserve the scroll position.');
}

async function checkIslandViews() {
  for (const fixture of [
    { regions: 4, viewport: { width: 390, height: 844 }, name: 'v5-mobile-wetland' },
    { regions: 9, viewport: { width: 1180, height: 760 }, name: 'v5-desktop-island' },
  ]) {
    const mobile = fixture.viewport.width<500;
    const context = await browser.newContext({ viewport: fixture.viewport, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
    const preview = newGame(epoch);
    preview.energy = whole(1000n ** 24n);
    for (const area of HABITATS.slice(0, fixture.regions)) {
      assert.ok(restoreHabitat(preview, area.id, epoch));
      preview.habitats[area.id].level = mobile ? 20 : 100;
      if (area.id === 'rain-tree') preview.habitats[area.id].animalLevel = mobile ? 6 : 24;
    }
    await context.addInitScript(({ key, save }) => localStorage.setItem(key, save), { key: blankSaveKey, save: serialize(preview) });
    const page = await load(context);
    await page.locator('#world canvas').waitFor();
    await page.getByRole('button', { name: '全島視角' }).click();
    await page.clock.runFor(400);
    await screenshot(page, fixture.name);
    assert.equal(Object.keys((await currentSave(page)).habitats).length, fixture.regions);
    await context.close();
  }
  console.log('PASS: mobile wetland and connected desktop overview with all eight habitats.');
}

async function checkMarineAndMigration() {
  const desktop=await browser.newContext({viewport:{width:1180,height:760},deviceScaleFactor:1});
  const preview=newGame(epoch);
  preview.energy=whole(1000n**30n);
  preview.hearts=whole(1000n**26n);
  for(const area of HABITATS){
    assert.ok(restoreHabitat(preview,area.id,epoch));
    preview.habitats[area.id].level=100;
  }
  preview.habitats.foothill.level=49;
  preview.habitats['deep-water'].level=120;
  preview.bottle={angle:.24};
  await desktop.addInitScript(({key,save})=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,save);
  },{key:blankSaveKey,save:serialize(preview)});
  const page=await load(desktop);
  await page.locator('#world canvas').waitFor();
  assert.equal(await page.locator('.scene-failure').count(),0);
  assert.equal(await page.locator('#goal-action').isVisible(),false);
  await page.getByRole('button',{name:'全島視角'}).click();
  await page.clock.runFor(280);
  await screenshot(page,'v6-whole-island');

  await page.locator('.nav [data-tab="manage"]').click();
  await page.getByRole('button',{name:'定位石虎台地'}).click();
  await page.clock.runFor(310);
  await screenshot(page,'v9-leopardcat-plateau');

  await page.locator('.nav [data-tab="manage"]').click();
  const land=page.locator('[data-area="foothill"]');
  assert.match(await land.locator('.milestone').innerText(),/砂岩大峭壁/);
  await land.locator('[data-live-upgrade]').click();
  assert.equal((await currentSave(page)).habitats.foothill.level,50);
  await page.getByRole('button',{name:'關閉面板'}).click();
  await page.clock.fastForward(2600);
  await screenshot(page,'v6-escarpment');

  await page.locator('.nav [data-tab="manage"]').click();
  const sea=page.locator('[data-area="deep-water"]');
  await sea.scrollIntoViewIfNeeded();
  assert.ok(await sea.locator('img').count()>0);
  assert.match(await sea.locator('.milestone').innerText(),/可繼續升級/);
  await sea.locator('[data-live-upgrade]').click();
  assert.equal((await currentSave(page)).habitats['deep-water'].level,121);
  await sea.getByRole('button',{name:'定位東部深水海溝'}).click();
  await page.clock.runFor(310);
  await screenshot(page,'v6-deep-water');

  await page.locator('.nav [data-tab="manage"]').click();
  await page.locator('[data-area="turtle-shore"]').getByRole('button',{name:'定位潮間沙灣'}).click();
  await page.clock.runFor(300);
  await screenshot(page,'v6-turtle-shore');


  await desktop.close();
  console.log('PASS: tenth habitat, cliff milestone, unlimited upgrades and both marine views.');
}

async function checkBottleMigration() {
  const desktop=await browser.newContext({viewport:{width:1040,height:680},deviceScaleFactor:1});
  const preview=newGame(epoch);
  preview.energy=whole(1000n**10n);
  for(const area of HABITATS.slice(0,HABITATS.findIndex(area=>area.id==='turtle-shore'))){
    assert.ok(restoreHabitat(preview,area.id,epoch));
    preview.habitats[area.id].level=100;
  }
  preview.bottle={angle:.24};
  await desktop.addInitScript(({key,save})=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,save);
  },{key:blankSaveKey,save:serialize(preview)});
  const page=await load(desktop);
  await page.locator('#world canvas').waitFor();
  await page.getByRole('button',{name:'找海上的瓶中信'}).click();
  await page.clock.fastForward(7300);
  await page.clock.runFor(270);
  const bottle=page.locator('#bottle-pin');
  await bottle.waitFor();
  await bottle.click({force:true});
  const dialog=page.getByRole('dialog');
  await dialog.getByText('海上的瓶中信').waitFor();
  const before=await currentSave(page);
  await dialog.getByRole('button',{name:'邀請紫斑蝶'}).click();
  await page.locator('#migration-status').waitFor();
  await page.clock.fastForward(6300);
  await page.clock.runFor(180);
  await screenshot(page,'v7-purple-migration');
  await page.clock.fastForward(MIGRATION_MS+500);
  await page.locator('#migration-status').waitFor({state:'hidden'});
  const after=await currentSave(page);
  assert.equal(after.bottle,null);
  assert.equal(after.migration,null);
  assert.ok(BigInt(after.energy)>BigInt(before.energy)&&BigInt(after.hearts)>BigInt(before.hearts));
  assert.match(await page.locator('#toast-root').innerText(),/紫斑蝶已飛越島嶼/);
  await desktop.close();
  console.log('PASS: floating bottle, crossing butterfly flock and both rewards.');
}

async function checkSpoonbillLagoon() {
  const phone=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});
  const preview=newGame(epoch);
  preview.energy=whole(1000n**6n);
  preview.hearts=whole(1000n**6n);
  for(const area of HABITATS.slice(0,4)){
    assert.ok(restoreHabitat(preview,area.id,epoch));
    preview.habitats[area.id].level=28;
  }
  preview.bottle={angle:.24};
  preview.settings.reducedMotion=true;
  await phone.addInitScript(({key,save})=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,save);
  },{key:blankSaveKey,save:serialize(preview)});
  const page=await load(phone);
  await page.locator('#world canvas').waitFor();
  assert.equal(await page.locator('#locate-bottle').isVisible(),false);
  const habitats=page.locator('.nav [data-tab="manage"]'), animals=page.locator('.nav [data-tab="animals"]');
  assert.match(await habitats.getAttribute('class'),/upgrade-ready/);
  assert.match(await animals.getAttribute('class'),/upgrade-ready/);
  await animals.tap();
  assert.equal(await page.locator('#panel-title').innerText(),'動物升級');
  assert.equal(await page.locator('#lagoon-card').count(),0);
  await screenshot(page,'v7-mobile-animal-upgrades');
  await habitats.tap();
  await page.locator('#restore-lagoon').tap();
  assert.ok((await currentSave(page)).lagoon);
  assert.equal(await page.locator('#panel').isVisible(),false);
  await page.clock.fastForward(3000);
  await screenshot(page,'v7-lagoon-before-visit');
  const normal=await page.locator('#energy-rate').innerText();
  const normalHearts=await page.locator('#heart-rate').innerText();
  assert.equal(await page.locator('#lagoon-card [data-action="invite-spoonbills"]').count(),0);
  const invitation=page.locator('#world #lagoon-pin');
  await invitation.tap();
  const visit=(await currentSave(page)).lagoon.visit;
  const advanceTo=async target=>{
    const remaining=await page.evaluate(at=>at-Date.now(),target);
    if(remaining>0)await page.clock.fastForward(remaining);
  };
  const status=page.locator('#spoonbill-status');
  await status.getByText('黑面琵鷺正飛向潟湖').waitFor();
  await advanceTo(visit.arrivesAt-2500);
  await screenshot(page,'v7-spoonbills-arriving');
  await advanceTo(visit.arrivesAt+10_000);
  await status.getByText(/覓食中.*25%/).waitFor();
  assert.notEqual(await page.locator('#energy-rate').innerText(),normal);
  assert.notEqual(await page.locator('#heart-rate').innerText(),normalHearts);
  await screenshot(page,'v7-spoonbills-feeding');
  await advanceTo(visit.departsAt+700);
  await status.getByText('黑面琵鷺正離開潟湖').waitFor();
  assert.equal(await page.locator('#energy-rate').innerText(),normal);
  await advanceTo(visit.endsAt+700);
  await status.waitFor({state:'hidden'});
  await page.locator('#lagoon-tool').tap();
  assert.equal(await page.locator('#panel').isVisible(),false);
  await invitation.waitFor({state:'visible'});
  assert.equal(await invitation.isDisabled(),true);
  await phone.close();
  console.log('PASS: separate lit upgrade tabs, frog-gated lagoon purchase, offscreen bird approach, temporary rates and cooldown.');
}

async function checkCanopyZoom() {
  const context=await browser.newContext({viewport:{width:940,height:620},deviceScaleFactor:1});
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error') errors.push(message.text());});
  await page.route(base,route=>route.fulfill({
    contentType:'text/html',
    body:'<!doctype html><meta charset="utf-8"><div id="canopy-test" style="position:absolute;inset:0;overflow:hidden"></div>',
  }));
  await page.goto(base);
  const start=await page.evaluate(async()=>{
    const {IslandScene}=await import('/src/scene.js');
    const {newGame,restoreHabitat}=await import('/src/game.js');
    const state=newGame();
    restoreHabitat(state,'foothill');
    state.habitats.foothill.level=50;
    window.requestAnimationFrame=()=>0;
    const scene=new IslandScene(document.querySelector('#canopy-test'),state,{});
    const {area,track}=scene.residents.get('deer:0');
    const props=[area.group,...area.features.map(feature=>feature.group)].map(group=>group.userData.props);
    const forest=props.flatMap(group=>group.children.filter(mesh=>mesh.isMesh&&mesh.material.customProgramCacheKey()==='canopy-solid'));
    const canopy=props.find(group=>group.userData.canopy).userData.canopy;
    const direction=scene.camera.position.clone().sub(scene.center).normalize();
    const ray=scene.ray;
    ray.near=.26;
    ray.far=9;
    ray.ray.direction.copy(direction);
    const bob=scene.center.clone().set(0,.57,0);
    scene.world.updateMatrixWorld(true);
    const node=track.space.nodes.find(({point})=>{
      const world=scene.residentPosition(scene.residents.get('deer:0'),point);
      ray.ray.origin.copy(world).add(bob);
      return ray.intersectObjects(forest,false).length>0;
    });
    if(!node) return null;
    track.point.copy(node.point);
    track.phase={behavior:'watch',remaining:100,route:null,distance:0};
    scene.zoom=scene.viewZoom=1.7;
    scene.target.copy(scene.residentPosition(scene.residents.get('deer:0'),node.point)).add(bob);
    scene.projectCamera();
    scene.draw(scene.lastFrame+35,true);
    window.canopyCheck=()=>({zoom:scene.viewZoom,opacity:canopy.opening.value,grain:canopy.faded.material.alphaHash,blend:canopy.faded.material.transparent});
    window.canopyDraw=(frames)=>{
      for(let i=0;i<frames;i++)scene.draw(scene.lastFrame+32);
      return window.canopyCheck();
    };
    return window.canopyCheck();
  });
  assert.equal(start?.opacity,0,'a tree covers the same deer before zooming');
  assert.equal(start.grain,false);
  assert.equal(start.blend,true);
  await screenshot(page,'v7-canopy-wide');
  await page.mouse.move(463,310);
  await page.mouse.wheel(0,-1540);
  const middle=await page.evaluate(()=>window.canopyDraw(2));
  assert.ok(middle.zoom>start.zoom && middle.opacity>0 && middle.opacity<.95);
  await screenshot(page,'v7-canopy-transition');
  const end=await page.evaluate(()=>window.canopyDraw(21));
  assert.equal(end.opacity,1);
  await screenshot(page,'v7-canopy-close');
  await context.close();
  console.log('PASS: wheel zoom progressively opens the canopy in front of the same forest animal.');
}

async function checkRiver() {
  for(const full of [false,true]){
    const phone=!full;
    const context=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1210,height:780},
      deviceScaleFactor:1,isMobile:phone,hasTouch:phone});
    const preview=newGame(epoch);
    preview.energy=whole(1000n**30n);
    for(const area of full?HABITATS:HABITATS.slice(0,HABITATS.findIndex(item=>item.id==='spring-creek'))){
      assert.ok(restoreHabitat(preview,area.id,epoch));
      preview.habitats[area.id].level=full?100:40;
    }
    if(full){
      preview.settings.reducedMotion=true;
      for(const area of HABITATS) if(area.id!=='spring-creek'&&area.id!=='deep-water') preview.habitats[area.id].level=10;
    }
    await context.addInitScript(({key,save})=>{
      if(!localStorage.getItem(key))localStorage.setItem(key,save);
    },{key:blankSaveKey,save:serialize(preview)});
    const page=await load(context);
    await page.locator('#world canvas').waitFor();
    assert.equal(await page.locator('.scene-failure').count(),0);
    if(!full){
      assert.ok((await currentSave(page)).habitats['cloud-forest']);
      assert.match(await page.locator('#goal-action').textContent(),/復育高山溪谷/);
      await (await revealRestoration(page)).tap();
      await page.clock.fastForward(9000);
      const save=await currentSave(page);
      assert.equal(save.habitats['spring-creek'].level,1);
      assert.ok(save.habitats['rain-pool']);
      assert.match(await page.locator('#goal-action').textContent(),/復育潮間沙灣/);
    }
    await page.locator('.nav [data-tab="manage"]').click();
    await page.getByRole('button',{name:'定位高山溪谷'}).click();
    if(full) await page.clock.pauseAt(await page.evaluate(()=>Date.now()+4000));
    else await page.clock.runFor(530);
    await screenshot(page,full?'v13-salmon-valley':'v13-mobile-salmon-valley');
    if(full){
      await page.getByRole('button',{name:'全島視角'}).click({force:true});
      await page.clock.fastForward(500);
      await screenshot(page,'v13-watershed');
    }
    await context.close();
  }
  console.log('PASS: the bear is already present before salmon restoration, and the larger watershed renders at phone and desktop sizes.');
}

async function checkSmallPhone() {
  const phone = await browser.newContext({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
  const page = await load(phone);
  await page.locator('.nav [data-tab="manage"]').tap();
  const bounds = await page.locator('#panel').boundingBox();
  assert.ok(bounds.x >= 0 && bounds.width <= 321);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.ok(await page.locator('#energy-rate').isVisible() && await page.locator('#heart-rate').isVisible());
  await screenshot(page, 'v5-small-phone');
  await phone.close();
}

async function checkInterface() {
  for(const viewport of [{width:320,height:568},{width:390,height:844},{width:1210,height:780}]){
    const phone=viewport.width<760;
    const context=await browser.newContext({viewport,deviceScaleFactor:1,isMobile:phone,hasTouch:phone});
    const preview=newGame(epoch);
    preview.settings.reducedMotion=true;
    if(viewport.width>320){
      restoreHabitat(preview,'foothill',epoch);
      preview.habitats.foothill.level=10;
      preview.habitats.foothill.animalLevel=6;
      preview.energy=whole(5);
      preview.litter=[0,1,2].map(slot=>({id:`foothill:${slot}`,habitat:'foothill',slot,angle:slot*2.1,style:'cup'}));
    }
    await context.addInitScript(({key,save})=>{
      if(!localStorage.getItem(key)) localStorage.setItem(key,save);
    },{key:blankSaveKey,save:serialize(preview)});
    const page=await load(context);
    await page.locator('#world canvas').waitFor();
    const layout=await page.evaluate(()=>{
      const box=selector=>{
        const {x,y,width,height}=document.querySelector(selector).getBoundingClientRect();
        return {x,y,width,height};
      };
      return {
        nav:box('.nav'),tools:box('.tools'),wallet:box('.wallet'),width:innerWidth,height:innerHeight,
        buttons:[...document.querySelectorAll('.nav-button')].map(node=>({tab:node.dataset.tab,
          label:node.textContent.trim(),fill:getComputedStyle(node).backgroundColor})),
        offsets:[...document.querySelectorAll('.nav-button')].map(node=>node.offsetTop),
      };
    });
    assert.deepEqual(layout.buttons.map(button=>button.tab),['home','manage','animals','photo','album','guide']);
    assert.ok(layout.buttons.every(button=>!button.label&&button.fill==='rgba(0, 0, 0, 0)'));
    assert.ok(layout.offsets.every((y,i)=>i===0||y>layout.offsets[i-1]));
    assert.ok(layout.width-layout.nav.x-layout.nav.width<36 && layout.tools.x<36);
    assert.ok(Math.abs(layout.wallet.x+layout.wallet.width/2-layout.width/2)<1);
    assert.ok(layout.wallet.y<25);
    assert.equal(await page.locator('.goal-meter').count(),0);
    assert.match(await page.locator('#heart-rate').textContent(),/輪/);
    if(viewport.width===320){
      const first=await revealRestoration(page);
      assert.equal(await first.isEnabled(),true);
      assert.match(await first.textContent(),/復育山羌棲地免費/);
      await screenshot(page,'v13-small-phone');
      await first.tap();
      await page.clock.fastForward(1300);
      const suggestion=await page.locator('#suggestion').boundingBox();
      assert.ok(suggestion&&Math.abs(suggestion.x+suggestion.width/2-layout.width/2)<1);
      assert.ok(suggestion.y+suggestion.height>layout.height-22);
    } else {
      const litter=page.locator('.debris-pin:visible');
      await litter.first().waitFor();
      assert.equal(await litter.count(),3);
      assert.ok((await litter.allTextContents()).every(text=>!text.trim()));
      assert.equal(await page.locator('#locate-litter').count(),0);
      assert.doesNotMatch(await page.locator('#toast-root').textContent(),/沖上岸/);
      await checkMapDrag(page,phone);
      const id=await litter.first().getAttribute('data-id');
      await litter.first().click();
      assert.equal((await currentSave(page)).litter.length,2);
      assert.equal((await currentSave(page)).litter.some(item=>item.id===id),false);
      let heart=page.locator('.heart-pin:visible').first();
      for(let i=0;i<16 && !await heart.isVisible();i++) await page.clock.fastForward(2000);
      await heart.waitFor();
      assert.deepEqual(await heart.evaluate(button=>({fill:getComputedStyle(button).backgroundColor,
        iconWidth:button.querySelector('svg').getBoundingClientRect().width})),{fill:'rgba(0, 0, 0, 0)',iconWidth:13});
      const points=BigInt((await currentSave(page)).hearts);
      await heart.click({force:true});
      assert.ok(BigInt((await currentSave(page)).hearts)>points);
      const received=BigInt((await currentSave(page)).hearts);
      await page.clock.fastForward(43_000);
      assert.ok(BigInt((await currentSave(page)).hearts)>received,'other hearts are collected without pressing a button');
      const next=await revealRestoration(page);
      assert.match(await next.textContent(),/復育欒樹林.*260/);
      assert.equal(await next.isEnabled(),true);
      await screenshot(page,phone?'v13-hud-phone':'v13-hud-desktop');
    }
    await context.close();
  }
  console.log('PASS: icon-only mirrored toolbars, centered wallets and bottom upgrade, on-map restoration, persistent debris and small collectible hearts.');
}

try {
  const portraitsOnly = process.argv.includes('--portraits');
  const missingOnly = process.argv.includes('--new-portraits');
  if (portraitsOnly || process.argv.includes('--refresh-portraits') || !existsSync('src/portraits/deer.webp')) {
    const choices=process.argv.slice(2).filter(arg=>!arg.startsWith('--'));
    await preparePortraits(choices.length?choices:null);
  }
  if (missingOnly) await preparePortraits(['turtle','whale','fig','civet','pangolin','leopardcat']);
  if (!portraitsOnly && !missingOnly) {
    const marineOnly=process.argv.includes('--marine'), passageOnly=process.argv.includes('--migration');
    const lagoonOnly=process.argv.includes('--lagoon'), riverOnly=process.argv.includes('--river'), interfaceOnly=process.argv.includes('--interface');
    if(interfaceOnly) await checkInterface();
    if(lagoonOnly) {await checkCanopyZoom();await checkSpoonbillLagoon();}
    if(riverOnly) await checkRiver();
    if (marineOnly) await checkMarineAndMigration();
    if (marineOnly || passageOnly) await checkBottleMigration();
    else if(!lagoonOnly&&!riverOnly&&!interfaceOnly) await checkIslandViews();
    if (!marineOnly && !passageOnly && !lagoonOnly && !riverOnly && !interfaceOnly && !process.argv.includes('--island-views')) {
      if (!process.argv.includes('--layouts')) await checkFirstVisit();
      await checkExpansionAndScroll();
      await checkSmallPhone();
    }
    assert.deepEqual(errors, [], 'No browser JS or WebGL errors');
    console.log('PASS: no browser JavaScript or WebGL errors in the selected scenarios.');
  }
} finally { await browser.close(); }
