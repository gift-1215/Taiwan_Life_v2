import './style.css';
import { ANIMALS, PLANTS, HABITATS, SPOONBILL_LAGOON, getAnimal, getPlant, getHabitat, getAnimalHabitat, getLitter } from './data.js';
import { formatAmount, formatRate } from './amount.js';
import { SAVE_KEY, MAX_STARS, newGame, restoreSave, serialize, advance, rates, habitatRates, nextHabitat, restoreHabitat, suggestedUpgrade, upgradeQuote, upgrade, upgradeYield, residentCount, terrainStage, plantDiscoveries, starTotal, collectionMultiplier, isAnimalUnlocked, schedulePhoto, clearLitter, inviteMigration, migrationReward, advanceFieldHearts, collectFieldHeart, islandTime, ANIMAL_MILESTONES, HABITAT_MILESTONES, lagoonOffer, restoreLagoon, inviteSpoonbills, SPOONBILL_BONUS, SPOONBILL_STAY_MS } from './game.js';
import { icon, sticker } from './icons.js';
import { IslandScene } from './scene.js';
import { NatureAudio } from './audio.js';
import { preloadAnimalModels } from './glb-animals.js';

const app = document.getElementById('app');
const select = id => document.getElementById(id);
let stored;
try { stored = localStorage.getItem(SAVE_KEY); } catch { /* Storage can be disabled by the browser. */ }
const state = stored ? restoreSave(stored) : newGame();
if (!stored) state.settings.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const timeAway = Date.now() - state.lastTick;
const returned = advance(state);
const audio = new NatureAudio();
let tab = 'home', guideMode = 'animal', albumStars = 1, batch = 1, scene;
const upgradeType = () => tab === 'animals' ? 'animal' : 'habitat';
const upgradePanel = () => tab === 'manage' || tab === 'animals';
let focusBeforeModal = null, activeModal = '', pendingImport = null, saving = true;
let upgradeHold = null, ignoredUpgradeClickUntil = 0;
const timeModes = { day: ['sun', '日間'], dusk: ['sunset', '黃昏'], night: ['moon', '夜間'], dawn: ['sunset', '清晨'] };
const nav = [['home', 'island', '海島'], ['manage', 'mountain', '棲地'], ['animals', 'paw', '動物'], ['photo', 'camera', '相機'], ['album', 'images', '相簿'], ['guide', 'book', '圖鑑']];
const heartPins=new Map(), litterPins=new Map();
const portraits = import.meta.glob('./portraits/*.webp', { eager: true, import: 'default', query: '?url' });
const dateString = value => new Intl.DateTimeFormat('zh-TW', { month: 'long', day: 'numeric' }).format(value);

function portrait(kind, id, className = '') {
  const asset = portraits[`./portraits/${id}.webp`];
  return `<span class="portrait ${className}" aria-hidden="true">${asset ? `<img src="${asset}" alt="" loading="lazy" decoding="async">` : icon(kind === 'plant' ? 'leaf' : 'paw')}</span>`;
}

app.innerHTML = `
  <main id="world" aria-label="小島與海洋">
    <button id="goal-action" class="restore-pin" data-action="restore" hidden><span id="restore-name"></span><strong id="restore-cost"></strong><small id="restore-condition"></small></button>
    <button id="bottle-pin" class="litter-pin bottle-pin" data-action="read-bottle" hidden>${sticker('letter')}<span>打開瓶中信</span></button>
    <button id="lagoon-pin" class="litter-pin lagoon-pin" data-action="invite-spoonbills" disabled hidden>${sticker('bird')}<span></span></button>
    <div id="arrival-pin" class="arrival-pin" aria-hidden="true" hidden>${sticker('sparkle')}<span></span></div>
  </main>
  <header class="topbar">
    <button class="brand" data-tab="home" aria-label="咱的島嶼，回到海島"><span class="brand-mark">${icon('island')}</span><span><strong>咱的島嶼</strong><small>TAIWAN LIFE</small></span></button>
    <div class="wallet" aria-label="島嶼資源">
      <div class="currency"><span class="currency-icon">${sticker('leaf')}</span><span class="currency-name">生命力</span><strong id="energy">0</strong><span class="currency-rate" id="energy-rate">+0 / 秒</span></div>
      <div class="currency"><span class="currency-icon">${sticker('heart')}</span><span class="currency-name">觀察點數</span><strong id="hearts">0</strong><span class="currency-rate" id="heart-rate" title="全島動物各收取一次愛心的合計">+0 / 輪</span></div>
    </div>
  </header>
  <section id="suggestion" class="suggestion glass" aria-label="建議升級" hidden></section>
  <aside class="tools" aria-label="視角與設定">
    <button id="locate-restoration" class="tool" data-action="locate-restoration" aria-label="定位下一個復育點" title="定位下一個復育點" hidden>${sticker('focus')}</button>
    <button id="locate-bottle" class="tool bottle-tool" data-action="locate-bottle" title="找海上的瓶中信" aria-label="找海上的瓶中信" hidden>${sticker('letter')}</button>
    <button id="lagoon-tool" class="tool lagoon-tool" data-action="go-lagoon" title="黑面琵鷺潟湖" aria-label="黑面琵鷺潟湖" hidden>${sticker('bird')}</button>
    <div id="island-time" class="tool time-status"></div>
    <button class="tool" data-action="overview" title="全島視角" aria-label="全島視角">${sticker('compass')}</button>
    <button class="tool" data-action="settings" title="遊戲設定" aria-label="遊戲設定">${sticker('settings')}</button>
  </aside>
  <div id="migration-status" class="migration-status" role="status" hidden>${icon('butterfly')} 紫斑蝶過境中</div>
  <aside id="spoonbill-status" class="spoonbill-status" role="status" hidden>${icon('bird')}<span></span></aside>
  <button id="photo-ready" class="photo-ready" data-tab="album" hidden>${icon('images')}<strong>新照片已顯影</strong><span>查看相簿 ${icon('chevron')}</span></button>
  <section class="camera" id="camera" aria-label="島嶼相機" hidden></section>
  <section class="panel glass" id="panel" hidden aria-labelledby="panel-title">
    <div class="panel-handle"></div>
    <header class="panel-heading"><div><p id="panel-subtitle" class="eyebrow"></p><h2 id="panel-title"></h2></div><button class="icon-button" data-tab="home" aria-label="關閉面板">${icon('close')}</button></header>
    <div class="panel-body" id="panel-body"></div>
  </section>
  <nav class="nav" aria-label="遊戲功能">${nav.map(([id, symbol, label]) => `
    <button data-tab="${id}" class="nav-button" aria-label="${label}" title="${label}">${sticker(symbol)}${id === 'album' ? '<i class="pending-dot" id="album-dot" hidden></i>' : ['manage','animals'].includes(id) ? '<i class="upgrade-dot" aria-hidden="true"></i>' : ''}</button>`).join('')}</nav>
  <div id="toast-root" class="toast-root" role="status" aria-live="polite"></div>
  <div id="modal-root"></div><input type="file" id="backup-file" accept="application/json,.json" hidden />
`;

function save() {
  try { localStorage.setItem(SAVE_KEY, serialize(state)); saving = true; }
  catch {
    if (saving) toast('這台裝置暫時無法儲存，請在設定匯出進度備份。', 'info', 6000);
    saving = false;
  }
}

function toast(message, symbol = 'leaf', duration = 3650) {
  const container = select('toast-root');
  const note = document.createElement('div'); note.className = 'toast';
  const copy = document.createElement('span'); copy.textContent = message;
  note.innerHTML = icon(symbol); note.append(copy);
  if (container.children.length >= 2) container.firstElementChild.remove();
  container.append(note);
  setTimeout(() => note.remove(), duration);
  return note;
}

function refreshTime(now = Date.now()) {
  const phase = islandTime(now, state.habitats.foothill?.restoredAt);
  if (app.dataset.time === phase) return;
  const [symbol, label] = timeModes[phase];
  app.dataset.time = phase;
  const status = select('island-time');
  status.innerHTML = sticker(symbol);
  status.title = `島上時段 · ${label}`;
  status.setAttribute('aria-label', status.title);
  scene?.setTime(phase);
}

function renderGoal(next=nextHabitat(state)) {
  const button = select('goal-action');
  const id=next?.habitat.id??'';
  if(button.dataset.id!==id){
    button.dataset.id=id;
    button.hidden=true;
    scene?.setRestorationSite(id);
    if(next){
      select('restore-name').textContent=next.previous?`復育${next.habitat.name}`:'復育山羌棲地';
      select('restore-cost').innerHTML=next.cost?`${icon('leaf')} ${formatAmount(next.cost)}`:'免費';
    }
  }
  if(next){
    const condition=select('restore-condition');
    const level=next.level<next.requiredLevel?`${next.previous.name} Lv.${next.requiredLevel}`:'';
    const title=`${select('restore-name').textContent}，${next.cost?`${formatAmount(next.cost)} 生命力`:'免費'}${level?`，需要${level}`:''}`;
    if(condition.textContent!==level) condition.textContent=level;
    if(button.getAttribute('aria-label')!==title){button.setAttribute('aria-label',title);button.title=title;}
    button.disabled = !next.canRestore;
    select('locate-restoration').classList.toggle('restoration-ready',next.canRestore);
    if(!scene) placeMarker(button, {visible:true,x:innerWidth/2,y:innerHeight/2});
  }
  if(tab==='photo') button.hidden=true;

  const bottom=select('suggestion');
  bottom.hidden=tab!=='home';
  if(bottom.hidden) return;
  const recommendation=upgradeHold?.quick?null:suggestedUpgrade(state,next);
  if(!upgradeHold?.quick){
    const key=recommendation?`${recommendation.area.id}:${recommendation.type}`:'';
    if(bottom.dataset.suggested!==key){
      bottom.dataset.suggested=key;
      const focused=document.activeElement?.id==='goal-quick';
      const {area,type}=recommendation??{};
      bottom.innerHTML=area?`<div class="suggestion-copy"><small>建議升級</small><strong>${type==='animal'?getAnimal(area.animal).name:area.name}</strong><span id="quick-yield"></span></div><button class="goal-action quick-upgrade" id="goal-quick" data-action="quick-upgrade" data-id="${area.id}" data-type="${type}" data-hold-upgrade>升級 <small id="quick-cost"></small></button>`:'';
      if(focused) select('goal-quick')?.focus({preventScroll:true});
    }
  }
  const quick = select('goal-quick');
  bottom.hidden=!quick;
  if (quick) {
    const type=quick.dataset.type, quote=upgradeQuote(state,quick.dataset.id,type);
    const cost=`${icon(type==='animal'?'heart':'leaf')} ${formatAmount(quote.cost)}`;
    if(select('quick-cost').dataset.cost!==cost){select('quick-cost').innerHTML=cost;select('quick-cost').dataset.cost=cost;}
    select('quick-yield').textContent = `生命力 +${formatRate(quote.yield.energy)} / 秒`;
    quick.disabled = !quote.canUpgrade;
    const area=getHabitat(quick.dataset.id);
    quick.setAttribute('aria-label',`升級${type==='animal'?getAnimal(area.animal).name:area.name}至 Lv.${quote.to}，消耗 ${formatAmount(quote.cost)} ${type==='animal'?'觀察點數':'生命力'}`);
  }
}

function setTab(next) {
  if (next === 'photo' && !Object.keys(state.habitats).length) { toast('先復育山羌棲地，就能開始觀察拍照。', 'camera'); return; }
  stopUpgradeHold();
  const cameraExited = tab === 'photo' && next === 'home';
  const newestPhoto = next === 'album' ? state.unreadPhotos.at(-1) : null;
  if (newestPhoto) albumStars = state.photos[newestPhoto].stars;
  tab = next;
  const panelOpen = upgradePanel() || tab === 'guide' || tab === 'album';
  app.classList.toggle('panel-open', panelOpen);
  app.classList.toggle('camera-open', tab === 'photo');
  app.querySelectorAll('.nav-button').forEach(button => {
    const active = button.dataset.tab === tab;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  scene?.setMode(tab === 'photo' ? 'photo' : 'home');
  scene?.setPanel(panelOpen);
  if (tab === 'photo') {
    for(const marker of [...litterPins.values(),...heartPins.values()]) marker.hidden=true;
    select('bottle-pin').hidden = true;
    select('arrival-pin').hidden = true;
    select('lagoon-pin').hidden = true;
  }
  refreshPassageControls();
  renderGoal(); renderPanel(false); renderCamera(); refreshStats();
  if (newestPhoto) showPhoto(newestPhoto);
  if (cameraExited && !state.printing) toast('拍立得已就緒，可以再拍一張。', 'camera');
}

function segment(options, current, action) {
  return `<div class="segments" role="group" aria-label="篩選">${options.map(([value, label]) => `<button class="${String(current) === String(value) ? 'selected' : ''}" data-action="${action}" data-id="${value}" aria-pressed="${String(current) === String(value)}">${label}</button>`).join('')}</div>`;
}

function renderPanel(preserve = true) {
  const panel = select('panel'), body = select('panel-body');
  const titles = { manage: ['生命力', '棲地升級'], animals: ['觀察點數', '動物升級'], guide: ['臺灣原生動植物', '生態圖鑑'], album: ['野外攝影', '島嶼相簿'] };
  if (!(tab in titles)) { panel.hidden = true; return; }
  const oldTop = preserve ? body.scrollTop : 0;
  const oldFocus = body.contains(document.activeElement) ? document.activeElement.dataset : null;
  panel.hidden = false;
  const [subtitle, title] = titles[tab];
  select('panel-subtitle').textContent = subtitle;
  select('panel-title').textContent = title;
  body.innerHTML = { manage: manageContent, animals: manageContent, guide: guideContent, album: albumContent }[tab]();
  refreshLiveButtons();
  body.scrollTop = oldTop;
  if (oldFocus) {
    const same = [...body.querySelectorAll('button')].find(button => button.dataset.action === oldFocus.action && button.dataset.id === oldFocus.id && !button.disabled);
    same?.focus({ preventScroll: true });
  }
}

function manageContent() {
  const first = Object.keys(state.habitats).length === 0;
  if(first && tab==='animals') return '<div class="empty"><h3>等待第一隻山羌來訪</h3><button class="button primary" data-tab="manage">前往棲地</button></div>';
  if (first) return `<div class="empty"><span>${icon('mountain')}</span><h3>還沒有棲地</h3><p>第一個棲地免費復育，山羌會隨著陸地一起出現。</p><button class="button primary" data-action="locate-restoration">前往復育點</button></div>`;
  const habitatMode = tab==='manage';
  return `<div class="manage-heading"><p>${habitatMode?'按住升級按鈕可連續升級。':'每隻動物每 30 秒冒出愛心。點擊領取，或等 7 秒自動收集。'}</p>${habitatMode ? segment([[1, '×1'], [10, '×10']], batch, 'batch') : ''}</div>
    <div class="area-list">${HABITATS.filter(area => state.habitats[area.id]).map(area => manageCard(area, habitatMode)).join('')}</div>`;
}

function openLagoonModal() {
  const offer=lagoonOffer(state);
  if(!offer) return;
  openModal(SPOONBILL_LAGOON.name, `<p class="species-fact">復育河口潟湖，平時可見彈塗魚與招潮蟹在泥灘活動，也可邀請來臺度冬的黑面琵鷺群降臨淺灘覓食。停留的 ${SPOONBILL_STAY_MS/1000} 秒內，全島生命力與觀察獎勵各增加 ${SPOONBILL_BONUS}%。</p>
    <button class="button primary full" id="restore-lagoon" data-action="restore-lagoon" ${offer.canRestore?'':'disabled'}><span>復育潟湖</span><strong>${icon('leaf')} ${formatAmount(offer.cost)}</strong></button>`, 'lagoon');
}

function manageCard(area, habitatMode) {
  const animal = getAnimal(area.animal), entry = state.habitats[area.id];
  const info = habitatRates(area, entry, state), count = residentCount(entry.animalLevel);
  const nextLevel = (habitatMode ? HABITAT_MILESTONES : ANIMAL_MILESTONES).find(level => level > (habitatMode ? entry.level : entry.animalLevel));
  const current = habitatMode ? entry.level : entry.animalLevel;
  const symbol = habitatMode ? 'leaf' : 'heart';
  const milestone = habitatMode ? (nextLevel ? area.landmarks[HABITAT_MILESTONES.indexOf(nextLevel)] : '里程碑已完成，可繼續升級') : (nextLevel ? `迎接第 ${count + 1} 隻${animal.name}` : '動物已全部來訪');
  const major = nextLevel && upgradeYield(state,area,habitatMode ? 'habitat' : 'animal',nextLevel-1,nextLevel);
  return `<article class="area-card" data-area="${area.id}">
    <div class="area-heading">${portrait('animal', animal.id)}<div><h3>${habitatMode ? area.name : animal.name}</h3><p>${habitatMode ? `${animal.name} · ${count} 隻` : `${area.name} · ${count} 隻`}</p></div><strong class="level">Lv.${current}</strong></div>
    <div class="area-stats"><span>${icon('leaf')} +${formatRate(habitatMode ? info.energy : info.wildlifeEnergy)} / 秒</span>${!habitatMode ? `<span>${icon('heart')} +${formatRate(info.heartYield)} / 愛心</span>` : ''}</div>
    <div class="milestone"><span>${icon(nextLevel ? 'sparkle' : 'check')}</span><p>${nextLevel ? `<strong>Lv.${nextLevel}</strong> ${milestone}<small>${bonusText(major)}</small>` : milestone}</p></div>
    <p class="upgrade-yield" data-yield></p>
    <div class="area-actions"><button class="button primary upgrade" data-action="upgrade" data-id="${area.id}" data-hold-upgrade data-live-upgrade></button><button class="icon-button locate" data-action="focus-area" data-id="${area.id}" aria-label="定位${area.name}" title="定位${area.name}">${icon('focus')}</button></div>
    <span class="visually-hidden">升級消耗${symbol === 'leaf' ? '生命力' : '觀察點數'}</span>
  </article>`;
}

function bonusText(gains) {
  const stamp = value => value.toLocaleString('zh-TW',{ maximumFractionDigits: 1 });
  return `生命力 +${stamp(gains.energyPercent)}%${gains.hearts > 0n ? ` · 觀察點數 +${stamp(gains.heartsPercent)}%` : ''}`;
}

function refreshLiveButtons() {
  if (!upgradePanel()) return;
  for (const button of app.querySelectorAll('[data-live-upgrade]')) {
    const quote = upgradeQuote(state, button.dataset.id, upgradeType(), tab === 'manage' ? batch : 1);
    if (!quote) continue;
    const symbol = quote.currency === 'energy' ? 'leaf' : 'heart';
    const count=BigInt(quote.to)-BigInt(quote.from);
    const label = count ? `升 ${count} 級` : '已達最高等級';
    const price = count ? `${icon(symbol)} ${formatAmount(quote.cost)}` : '';
    const quoted=`${quote.cost}|${quote.yield.energy}|${quote.yield.hearts}`;
    if (button.dataset.price !== quoted) {
      button.innerHTML = `<span>${label}</span>${price ? `<strong>${price}</strong>` : ''}`;
      button.dataset.price = quoted;
      button.setAttribute('aria-label', `${getHabitat(button.dataset.id).name}${label}${count ? `，消耗 ${formatAmount(quote.cost)} ${quote.currency === 'energy' ? '生命力' : '觀察點數'}` : ''}`);
      const increase = button.closest('.area-card').querySelector('[data-yield]');
      increase.hidden = !count;
      increase.textContent = `生命力 +${formatRate(quote.yield.energy)} / 秒${quote.yield.hearts > 0n ? ` · 觀察點數 +${formatRate(quote.yield.hearts)} / 輪` : ''}`;
    }
    button.disabled = !quote.canUpgrade;
  }
}

function guideContent() {
  const discovered = plantDiscoveries(state);
  const animalUnlocked = ANIMALS.filter(item => isAnimalUnlocked(state, item.id)).length;
  const switcher = segment([['animal', `動物 ${animalUnlocked} / ${ANIMALS.length}`], ['plant', `植物 ${discovered.size} / ${PLANTS.length}`]], guideMode, 'guide-mode');
  const isPlant = guideMode === 'plant';
  const data = isPlant ? PLANTS : ANIMALS;
  return `${switcher}<p class="panel-hint">${isPlant ? '棲地升級時會長出新的植物。點選物種認識葉形、花和果實。' : '點選物種，認識牠的特徵和已拍下的觀察紀錄。'}</p>
    <div class="species-grid">${data.map(item => {
      const unlocked = isPlant ? discovered.has(item.id) : isAnimalUnlocked(state, item.id);
      return `<button class="species-card ${unlocked ? '' : 'locked'}" data-action="species" data-kind="${guideMode}" data-id="${item.id}">${portrait(guideMode, item.id)}<span class="species-name">${item.name}</span><small>${unlocked ? (isPlant ? '已在島上生長' : '已在島上來訪') : `${icon('lock')} 尚未${isPlant ? '出現' : '來訪'}`}</small></button>`;
    }).join('')}</div>`;
}

function starsMarkup(count) {
  return `<span class="stars" aria-label="${count} 星">${Array.from({ length: count }, () => icon('star')).join('')}</span>`;
}

function albumContent() {
  const total = starTotal(state), bonus = collectionMultiplier(state);
  const photos = Object.entries(state.photos).filter(([, p]) => p.stars === albumStars).sort(([, a], [, b]) => b.takenAt - a.takenAt);
  return `<div class="album-summary"><div>${icon('star')}<span><small>總星數</small><strong>${total} <small>/ ${MAX_STARS}</small></strong></span></div><div>${icon('leaf')}<span><small>生命力永久產量</small><strong>${bonus}%</strong></span></div></div>
    <p class="panel-hint">每滿 3 星，生命力產量永久提高 10%。同物種、同行為的新照片會更新原本的位置。</p>
    ${printerMarkup()}
    ${segment([[1, '1 星'], [2, '2 星'], [3, '3 星']], albumStars, 'album-star')}
    ${photos.length ? `<div class="album-grid">${photos.map(([key, photo]) => `<button class="photo-card instant-paper" data-action="show-photo" data-id="${key}">${state.unreadPhotos.includes(key) ? '<i class="pending-dot" aria-label="未查看"></i>' : ''}${photoImage(photo, '', true)}<span class="paper-caption"><strong>${getAnimal(photo.animal).name}</strong><span>${behaviorTitle(photo)}</span></span></button>`).join('')}</div>` : `<div class="empty"><span>${icon('images')}</span><h3>還沒有 ${albumStars} 星照片</h3><button class="button outline" data-tab="photo">${icon('camera')} 前往相機</button></div>`}`;
}

function photographedBehavior(photo) {
  return getAnimal(photo.animal).behaviors.find(item => item.key === photo.behavior);
}

function behaviorTitle(photo) {
  return photographedBehavior(photo).title;
}

function observationNote(photo) {
  const behavior = photographedBehavior(photo);
  return `<div class="photo-note"><p>${behavior.note}</p></div>`;
}

function photoImage(photo, imageClass = '', lazy = false) {
  const alt=photo===state.printing?'':`${getAnimal(photo.animal).name} ${behaviorTitle(photo)}`;
  return `<span class="paper-image"><img src="${photo.image}" alt="${alt}" class="${imageClass}" ${lazy?'loading="lazy"':''}></span>`;
}

function printerMarkup() {
  const job=state.printing;
  if (!job) return '';
  const duration=job.readyAt-job.takenAt;
  const elapsed=Math.min(duration,Math.max(0,Date.now()-job.takenAt));
  const still=state.settings.reducedMotion||elapsed>520;
  return `<div class="printer${still?' still':''}" style="--develop-time:${duration}ms;--develop-offset:${-elapsed}ms"><div class="instant-paper">${photoImage(job)}<div class="paper-caption print-caption"><strong>顯影中</strong><time data-countdown>—</time></div><div class="meter"><span data-print-progress></span></div></div></div>`;
}

function renderCamera() {
  const camera = select('camera');
  if (tab !== 'photo') { camera.hidden = true; camera.replaceChildren(); return; }
  const followed = scene?.subjectByKey(scene.following);
  camera.hidden = false;
  camera.innerHTML = `<div class="camera-reticle" aria-hidden="true"><i></i><i></i><i></i><i></i><span>+</span></div>
    ${printerMarkup()}
    <div class="camera-deck"><div class="camera-info glass"><div class="camera-label"><strong id="camera-specimen">${followed ? getAnimal(followed.id).name : '自由取景'}</strong><span id="camera-behavior"></span></div><small>${followed ? '拖曳旋轉 · 再點動物解除追蹤' : '拖曳移動 · 點動物追蹤'}</small></div>
    <div class="camera-controls"><div class="shutter-row"><button class="camera-exit tool" data-tab="home" aria-label="離開相機" title="離開相機">${icon('close')}</button><button class="shutter" id="shutter" data-action="shoot" aria-label="拍照" ${state.printing ? 'disabled' : ''}>${icon(state.printing ? 'hourglass' : 'camera')}</button><button class="camera-album tool" data-tab="album" aria-label="打開相簿" title="打開相簿">${icon('images')}<i class="pending-dot" id="camera-album-dot" hidden></i></button></div><button id="camera-ready" class="camera-ready" data-tab="album" hidden>${icon('images')} 新照片已顯影 · 查看相簿</button></div></div>`;
  refreshPrinter(); refreshCameraActivity();
}

function refreshCameraActivity(framed) {
  if (tab !== 'photo') return;
  const subject = framed === undefined ? scene?.framedWildlife() : framed;
  const display = select('camera-behavior');
  if (!display) return;
  const text = subject ? (scene.following ? '已入鏡' : `${getAnimal(subject.id).name}已入鏡`) : '將動物移入取景框';
  if (display.textContent !== text) display.textContent = text;
}

function refreshPrinter() {
  if (!state.printing) return;
  const left = Math.max(0, state.printing.readyAt - Date.now());
  const seconds = Math.ceil(left / 1000);
  const timer = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const progress = 100 - left * 100 / (state.printing.readyAt - state.printing.takenAt);
  app.querySelectorAll('[data-countdown]').forEach(node => { node.textContent = timer; });
  app.querySelectorAll('[data-print-progress]').forEach(node => { node.style.width = `${Math.max(0, progress)}%`; });
}

function refreshStats() {
  const income = rates(state);
  select('energy').textContent = formatAmount(state.energy);
  select('hearts').textContent = formatAmount(state.hearts);
  select('energy-rate').textContent = `+${formatRate(income.energy)} / 秒`;
  select('heart-rate').textContent = `+${formatRate(income.heartRound)} / 輪`;
  select('album-dot').hidden = !state.unreadPhotos.length;
  const unread=state.unreadPhotos.length>0;
  select('photo-ready').hidden=tab!=='home' || !unread;
  app.classList.toggle('print-unread',unread);
  if(select('camera-ready')) select('camera-ready').hidden=!unread;
  if (select('camera-album-dot')) select('camera-album-dot').hidden = !state.unreadPhotos.length;
  for(const [id,type,label] of [['manage','habitat','棲地'],['animals','animal','動物']]){
    const available=HABITATS.some(area=>upgradeQuote(state,area.id,type)?.canUpgrade);
    const button=app.querySelector(`.nav-button[data-tab="${id}"]`);
    button.classList.toggle('upgrade-ready',available);
    button.title=available ? `${label}可升級` : label;
    button.setAttribute('aria-description',available ? '有可升級項目' : '');
  }
  refreshLagoon();
  renderGoal();
  refreshLiveButtons(); refreshPrinter(); refreshCameraActivity();
}

function openModal(title, markup, type = 'info') {
  if (!activeModal) focusBeforeModal = document.activeElement;
  activeModal = type;
  select('modal-root').innerHTML = `<div class="scrim"><article class="modal glass" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="modal-title"><header><h2 id="modal-title">${title}</h2><button class="icon-button" data-action="dismiss" aria-label="關閉視窗">${icon('close')}</button></header>${markup}</article></div>`;
  select('modal-root').querySelector('.modal').focus({ preventScroll: true });
}

function closeModal() {
  select('modal-root').replaceChildren(); activeModal = '';
  if (focusBeforeModal?.isConnected) focusBeforeModal.focus({ preventScroll: true });
  focusBeforeModal = null;
}

function openSpecies(kind, id) {
  const animal = kind === 'animal';
  const item = animal ? getAnimal(id) : getPlant(id);
  if (!item) return;
  const area = animal ? getAnimalHabitat(id) : HABITATS.find(region => region.plants.includes(id));
  const available = animal ? isAnimalUnlocked(state, id) : plantDiscoveries(state).has(id);
  const observations = animal ? item.behaviors.filter(behavior => state.photos[`${id}:${behavior.key}`]) : [];
  openModal(item.name, `${portrait(kind, id, 'hero-portrait')}<p class="scientific">${item.scientific}${animal ? ` · ${item.designation}` : ''}</p><p class="species-fact">${item.fact}</p>
    ${observations.length ? `<div class="behaviors">${observations.map(behavior => `<button data-action="show-photo" data-id="${id}:${behavior.key}">${starsMarkup(behavior.stars)}<span>${behavior.title}</span>${icon('chevron')}</button>`).join('')}</div>` : ''}
    ${available ? (animal ? `<button class="button primary full" data-tab="photo">${icon('camera')} 前往相機</button>` : '') : `<p class="hint-box">${animal ? `等待復育「${area.name}」` : `在「${area.name}」Lv.${area.plants.indexOf(id) === 0 ? 1 : HABITAT_MILESTONES[area.plants.indexOf(id) - 1]} 時出現`}</p>`}
    <a class="source" href="${item.source}" target="_blank" rel="noopener noreferrer">${animal ? '物種資料與實拍' : '植物資料'} ${icon('arrow')}</a>`);
}

function openSettings() {
  openModal('遊戲設定', `<div class="settings-row"><div><strong>自然聲景</strong><small>開啟風聲與鳥鳴</small></div><button class="switch" role="switch" aria-checked="${state.settings.sound}" aria-label="自然聲景" data-action="sound"></button></div>
    <div class="settings-row"><div><strong>減少動態</strong><small>淡化復育特效，放慢海浪與動物動作</small></div><button class="switch" role="switch" aria-checked="${state.settings.reducedMotion}" aria-label="減少動態" data-action="reduce"></button></div>
    <p class="panel-hint">島嶼會自動存檔，離線最多累積 8 小時生命力。</p><div class="settings-actions"><button class="button outline" data-action="export">${icon('download')} 匯出進度</button><button class="button outline" data-action="import">${icon('book')} 匯入進度</button></div>
    <button class="reset-link" data-action="confirm-reset">重新開始遊戲</button>`, 'settings');
}

function showPhoto(key) {
  const photo = state.photos[key]; if (!photo) return;
  if (state.unreadPhotos.includes(key)) {
    state.unreadPhotos = state.unreadPhotos.filter(id => id !== key);
    app.querySelector(`.photo-card[data-id="${key}"] .pending-dot`)?.remove();
    refreshStats(); save();
  }
  openModal(`${getAnimal(photo.animal).name} · ${behaviorTitle(photo)}`, `<div class="instant-paper photo-print">${photoImage(photo,'photo-large')}<div class="paper-caption photo-detail">${starsMarkup(photo.stars)}<span>${dateString(photo.takenAt)}</span></div></div>${observationNote(photo)}<button class="button primary full" data-action="download-photo" data-id="${key}">${icon('download')} 下載照片</button>`);
}

function checkProgress(now = Date.now()) {
  const result = advance(state, now);
  refreshTime(now);
  if(!document.hidden && advanceFieldHearts(state,now)>0n) save();
  if (result.spawned) {
    scene?.syncLitter();
    save();
  }
  if (result.bottleArrived) {
    scene?.syncBottle();
    refreshPassageControls();
    toast('海上飄來一封瓶中信。', 'letter');
    save();
  }
  if (result.passage) {
    refreshPassageControls();
    announcePassage(result.passage);
    save();
  }
  if (result.printed) {
    const { reward } = result.printed;
    const note=toast(`照片顯影完成。觀察點數 +${formatAmount(reward)}。`, 'images', 8000);
    const album=document.createElement('button');
    album.className='discovery-link'; album.dataset.tab='album';
    album.innerHTML=`查看新照片 ${icon('arrow')}`;
    note.append(album);
    if (tab === 'album') renderPanel();
    if (tab === 'photo') renderCamera();
    save();
  }
  return result;
}

function restoreArea(id) {
  const area = restoreHabitat(state, id);
  if (!area) return;
  const animal = getAnimal(area.animal), plant = getPlant(area.plants[0]);
  scene?.sync({ raised: area.id }); scene?.focusArea(area.id);
  setTab('home');
  arrivalNotice(`${area.name}已復育，${animal.name}來訪。`, animal.id + ':0', 'mountain');
  if (area.id==='rain-pool') {
    const note=toast('現在可復育黑面琵鷺潟湖。','bird',9500);
    const button=document.createElement('button');
    button.className='discovery-link'; button.dataset.action='go-lagoon';
    button.innerHTML=`查看潟湖 ${icon('arrow')}`;
    note.append(button);
  }
  if (plant && scene && !state.settings.reducedMotion) setTimeout(() => announcePlant(plant), 4750);
  else if (plant) announcePlant(plant);
  save();
}

function announcePlant(plant) {
  const toastNode = toast(`新植物 · ${plant.name}。${plant.fact.split('。')[0]}。`, 'leaf', 6500);
  const notice = document.createElement('button');
  notice.className = 'discovery-link'; notice.dataset.action = 'species'; notice.dataset.id = plant.id; notice.dataset.kind = 'plant';
  notice.innerHTML = `看圖鑑 ${icon('arrow')}`;
  toastNode.append(notice);
}

function arrivalNotice(message, key, symbol) {
  const note = toast(message, symbol, 10_000);
  const button = document.createElement('button');
  button.className = 'discovery-link';
  button.dataset.action = 'show-arrival'; button.dataset.id = key;
  button.innerHTML = `${icon('focus')} 查看來訪`;
  note.append(button);
}

function upgradeArea(id, type = upgradeType(), steps = type === 'habitat' ? batch : 1, continuous = false) {
  const before = plantDiscoveries(state);
  const result = upgrade(state, id, type, steps);
  if (!result) return false;
  const area = getHabitat(id);
  const arrival = type === 'animal' && result.milestones.length;
  scene?.sync({ changedArea: id, milestones: type === 'habitat' ? result.milestones : [], arrived: arrival ? id : null });
  if (type === 'habitat' && result.milestones.length) {
    const last = result.milestones.at(-1);
    const landmark = area.landmarks[HABITAT_MILESTONES.indexOf(last)];
    const plant = getPlant(area.plants[terrainStage(state.habitats[id].level)]);
    scene?.focusLandmark(id,terrainStage(state.habitats[id].level));
    toast(`${area.name}出現${landmark}。${bonusText(upgradeYield(state,area,type,last-1,last))}。`, 'mountain');
    if (plant && !before.has(plant.id)) announcePlant(plant);
  }
  if (arrival) {
    const animal = getAnimal(area.animal);
    const count = residentCount(result.to), key = `${animal.id}:${count - 1}`;
    scene?.focusResident(key);
    const milestone = result.milestones.at(-1);
    arrivalNotice(`第 ${count} 隻${animal.name}來訪。${bonusText(upgradeYield(state,area,type,milestone-1,milestone))}。`, key, 'paw');
  }
  if (continuous) {
    const card = select('panel-body').querySelector(`[data-area="${id}"]`);
    if (upgradePanel() && card) {
      const info = habitatRates(area,state.habitats[id],state);
      card.querySelector('.level').textContent = `Lv.${result.to}`;
      const ratesOnCard = card.querySelectorAll('.area-stats span');
      ratesOnCard[0].innerHTML = `${icon('leaf')} +${formatRate(type === 'habitat' ? info.energy : info.wildlifeEnergy)} / 秒`;
      if (ratesOnCard[1]) ratesOnCard[1].innerHTML = `${icon('heart')} +${formatRate(info.heartYield)} / 愛心`;
    }
  } else { renderGoal(); renderPanel(); }
  refreshStats(); save();
  return true;
}

function shoot() {
  if (state.printing) return;
  const frame = scene?.capture();
  if (!frame) { toast('取景框內還沒有動物。試著拖曳地圖找一找。', 'camera'); return; }
  const photo = schedulePhoto(state, frame.subject.id, frame.subject.behavior.key, frame.image);
  if (!photo) return;
  if (!state.settings.reducedMotion) {
    const flash = document.createElement('div'); flash.className = 'photo-flash'; app.append(flash); setTimeout(() => flash.remove(), 320);
  }
  renderCamera(); refreshStats(); save();
}

function refreshPassageControls() {
  select('locate-bottle').hidden = tab !== 'home' || !state.bottle;
  select('migration-status').hidden = tab !== 'home' || !state.migration;
  if(!state.bottle) select('bottle-pin').hidden=true;
}

function refreshLagoon() {
  const offer=lagoonOffer(state);
  const tool=select('lagoon-tool'), status=select('spoonbill-status'), invite=select('lagoon-pin');
  tool.hidden=tab==='photo' || !offer;
  tool.classList.toggle('available',!!(offer?.canInvite || offer?.canRestore));
  const restore=select('restore-lagoon');
  if(restore) restore.disabled=!offer?.canRestore;
  const phases={approaching:'黑面琵鷺正飛向潟湖',feeding:`黑面琵鷺覓食中 · 生命力與觀察獎勵 +${SPOONBILL_BONUS}%`,leaving:'黑面琵鷺正離開潟湖'};
  const message=phases[offer?.phase];
  status.hidden=tab==='photo' || !message;
  if(message && status.lastElementChild.textContent!==message) status.lastElementChild.textContent=message;
  if(state.lagoon && offer){
    invite.disabled=!offer.canInvite;
    const seconds=Math.ceil(offer.waitMs/1000);
    const label=offer.canInvite?'邀請黑面琵鷺':message ? '黑面琵鷺來訪中' : `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')} 後可再邀請`;
    if(invite.lastElementChild.textContent!==label) invite.lastElementChild.textContent=label;
  }
}

function unlockWetland() {
  if(!restoreLagoon(state)) return;
  closeModal();
  scene?.sync({raised:SPOONBILL_LAGOON.id});
  setTab('home'); scene?.focusArea(SPOONBILL_LAGOON.id);
  toast('黑面琵鷺潟湖已復育。可邀請鳥群來島度冬。','bird',7000);
  save();
}

function welcomeSpoonbills() {
  if(!inviteSpoonbills(state)) return;
  if(tab!=='home') setTab('home');
  scene?.focusArea(SPOONBILL_LAGOON.id);
  refreshLagoon();
  save();
}

function readBottle() {
  if (!state.bottle) return;
  const reward=migrationReward(state);
  openModal('海上的瓶中信', `<p class="species-fact">春天回暖，紫斑蝶會離開南部的越冬山谷，沿著島嶼往北遷移。邀請牠們飛越你的島。</p>
    <div class="passage-reward"><span>${icon('leaf')} +${formatAmount(reward.energy)}</span><span>${icon('heart')} +${formatAmount(reward.hearts)}</span></div>
    <button class="button primary full" data-action="invite-migration">${icon('butterfly')} 邀請紫斑蝶</button>`, 'bottle');
}

function startPassage() {
  if(!inviteMigration(state)) return;
  closeModal();
  setTab('home');
  scene?.syncBottle();
  scene?.overview();
  refreshPassageControls(); save();
}

function announcePassage(reward) {
  toast(`紫斑蝶已飛越島嶼。生命力 +${formatAmount(reward.energy)}，觀察點數 +${formatAmount(reward.hearts)}。`, 'butterfly', 6200);
}

function removeLitter(id) {
  const item=state.litter.find(litter=>litter.id===id);
  const reward=clearLitter(state,id);
  if (!reward) return;
  const name=getLitter(item?.style).name;
  const pin=litterPins.get(id);
  const pinPos=pin && !pin.hidden ? { x: pin.style.left, y: pin.style.top } : null;
  pin?.remove();
  litterPins.delete(id);
  const screen=scene?.clearLitterEffect(id);
  const left=pinPos?.x ?? (screen?.visible ? `${screen.x}px` : null);
  const top=pinPos?.y ?? (screen?.visible ? `${screen.y}px` : null);
  if (left && top) {
    const gain = document.createElement('span');
    gain.className = 'litter-gain';
    gain.style.left = left; gain.style.top = top;
    gain.innerHTML = `清理${name} <strong>+${formatAmount(reward)}</strong>`;
    select('world').append(gain);
    setTimeout(() => gain.remove(), 1450);
  }
  scene?.syncLitter(); refreshStats(); save();
}

function collectHeart(key) {
  const reward = collectFieldHeart(state, key);
  if (!reward) return;
  const pin=heartPins.get(key);
  if (pin) {
    pin.hidden = true;
    const gain = document.createElement('span');
    gain.className = 'heart-gain';
    gain.style.left = pin.style.left; gain.style.top = pin.style.top;
    gain.textContent = `+${formatAmount(reward)}`;
    select('world').append(gain);
    setTimeout(() => gain.remove(), 1000);
  }
  refreshStats(); save();
}

function download(url, filename) {
  const link = document.createElement('a'); link.href = url; link.download = filename; link.click();
}

let replacingStorage = false;
function replaceSave(replacement) {
  if (replacement) localStorage.setItem(SAVE_KEY, serialize(replacement));
  else localStorage.removeItem(SAVE_KEY);
  replacingStorage = true;
  location.reload();
}

const actions = {
  restore: id => restoreArea(id), upgrade: id => upgradeArea(id),
  'quick-upgrade': (id,button) => upgradeArea(id,button.dataset.type,1),
  'locate-restoration': () => { if(tab!=='home') setTab('home'); scene?.focusRestoration(); },
  'go-lagoon': () => {
    if(state.lagoon){ if(tab!=='home') setTab('home'); scene?.focusArea(SPOONBILL_LAGOON.id); }
    else openLagoonModal();
  },
  'restore-lagoon': unlockWetland, 'invite-spoonbills': welcomeSpoonbills,
  batch: id => { batch = Number(id); renderPanel(); },
  'guide-mode': id => { guideMode = id; renderPanel(false); },
  'album-star': id => { albumStars = Number(id); renderPanel(false); },
  'focus-area': id => { setTab('home'); scene?.focusArea(id); },
  overview: () => scene?.overview(),
  'locate-bottle': () => scene ? scene.focusBottle() : readBottle(),
  'read-bottle': readBottle, 'invite-migration': startPassage,
  species: (id, el) => openSpecies(el.dataset.kind, id),
  'show-arrival': key => { setTab('home'); scene?.focusResident(key, true); },
  'collect-heart': collectHeart,
  shoot, 'clear-litter': removeLitter,
  'show-photo': key => showPhoto(key),
  'download-photo': key => { const photo = state.photos[key]; if (photo) download(photo.image, `咱的島嶼-${getAnimal(photo.animal).name}-${photo.takenAt}.jpg`); },
  settings: openSettings, dismiss: closeModal,
  reduce: () => { state.settings.reducedMotion = !state.settings.reducedMotion; save(); openSettings(); },
  sound: async () => {
    if (state.settings.sound) { state.settings.sound = false; await audio.stop(); }
    else state.settings.sound = await audio.start();
    save(); openSettings();
  },
  export: () => {
    save(); const url = URL.createObjectURL(new Blob([serialize(state)], { type: 'application/json' }));
    download(url, 'taiwan-life-backup-v2.json'); setTimeout(() => URL.revokeObjectURL(url), 3000);
  },
  import: () => select('backup-file').click(),
  'confirm-import': () => { if (pendingImport) replaceSave(pendingImport); },
  'confirm-reset': () => openModal('重新開始？', '<p class="species-fact">清除這台裝置目前的新版島嶼和相簿，回到最初的海面。</p><div class="settings-actions"><button class="button outline" data-action="settings">保留進度</button><button class="button primary" data-action="reset">重新開始</button></div>', 'reset'),
  reset: () => replaceSave(null),
};

function stopUpgradeHold() {
  if (!upgradeHold) return;
  const hold = upgradeHold;
  upgradeHold = null;
  clearTimeout(hold.timer);
  if (hold.button.hasPointerCapture(hold.pointer)) hold.button.releasePointerCapture(hold.pointer);
  if (hold.repeated) {
    ignoredUpgradeClickUntil = performance.now() + 350;
    renderGoal(); renderPanel();
  }
}

function repeatUpgrade(hold) {
  if (upgradeHold !== hold) return;
  const stillSelected=hold.quick?tab==='home'&&!nextHabitat(state)?.canRestore:upgradePanel()&&upgradeType()===hold.type;
  if (!stillSelected) { stopUpgradeHold(); return; }
  hold.repeated = true;
  checkProgress();
  upgradeArea(hold.id,hold.type,hold.steps,true);
  hold.timer = setTimeout(() => repeatUpgrade(hold),145);
}

app.addEventListener('pointerdown', event => {
  const button = event.target.closest('[data-hold-upgrade]');
  if (!button || button.disabled || event.button !== 0 || !event.isPrimary) return;
  stopUpgradeHold();
  ignoredUpgradeClickUntil = 0;
  const quick = button.id === 'goal-quick', type = quick ? button.dataset.type : upgradeType();
  const hold = { pointer: event.pointerId, button, x:event.clientX, y:event.clientY, quick, id:button.dataset.id, type,
    steps: !quick && type === 'habitat' ? batch : 1, repeated: false };
  upgradeHold = hold;
  button.setPointerCapture(event.pointerId);
  hold.timer = setTimeout(() => repeatUpgrade(hold),370);
});

window.addEventListener('pointermove', event => {
  const hold = upgradeHold;
  if (hold?.pointer === event.pointerId && Math.hypot(event.clientX-hold.x,event.clientY-hold.y) > 15) stopUpgradeHold();
});
for (const type of ['pointerup','pointercancel','lostpointercapture']) window.addEventListener(type,event => {
  if (upgradeHold?.pointer === event.pointerId) stopUpgradeHold();
});
window.addEventListener('blur',stopUpgradeHold);
app.addEventListener('contextmenu',event => {
  if (event.target.closest('[data-hold-upgrade]')) event.preventDefault();
});

app.addEventListener('click', async event => {
  const button = event.target.closest('button');
  if (event.target.classList.contains('scrim')) closeModal();
  if (!button || button.disabled) return;
  if (button.hasAttribute('data-hold-upgrade') && event.detail && performance.now() < ignoredUpgradeClickUntil) return;
  if (button.dataset.tab) { if (activeModal) closeModal(); setTab(button.dataset.tab); return; }
  const action = actions[button.dataset.action];
  if (!action) return;
  try {
    checkProgress();
    await action(button.dataset.id, button);
  } catch (error) {
    console.warn(error);
    toast('這個動作暫時無法完成，請再試一次。', 'info');
  }
});

select('backup-file').addEventListener('change', async event => {
  const file = event.target.files[0]; event.target.value = '';
  if (!file) return;
  try {
    if (file.size > 4_500_000) throw new Error('File too large');
    const raw = JSON.parse(await file.text());
    if (raw.version !== 2 || typeof raw.energy !== 'string' || !raw.habitats) throw new Error('Unsupported save');
    pendingImport = restoreSave(raw);
    openModal('匯入小島進度？', '<p class="species-fact">匯入會取代這一版在這台裝置的遊戲進度。</p><div class="settings-actions"><button class="button outline" data-action="settings">返回</button><button class="button primary" data-action="confirm-import">確認匯入</button></div>', 'import');
  } catch { toast('請選擇《咱的島嶼》新版匯出的備份。', 'info'); }
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') { if (activeModal) closeModal(); else if (tab !== 'home') setTab('home'); }
  if (event.key !== 'Tab' || !activeModal) return;
  const modal = select('modal-root').querySelector('.modal');
  const controls = [...modal.querySelectorAll('button:not([disabled]), a[href]')];
  const first = controls[0], last = controls.at(-1);
  if (event.shiftKey && [modal, first].includes(document.activeElement)) { event.preventDefault(); last?.focus(); }
  if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
});

function placeMarker(id, point) {
  const node=typeof id==='string'?select(id):id;
  node.hidden = !point?.visible || tab === 'photo';
  if (!node.hidden) {
    node.style.left = `${point.x}px`; node.style.top = `${point.y}px`;
  }
  return node;
}

function placeMarkers(pins,positions,action,symbol,label) {
  const current=new Set();
  for(const item of positions){
    current.add(item.id);
    let node=pins.get(item.id);
    if(!node && tab!=='photo' && item.point?.visible){
      node=document.createElement('button');
      node.className=action==='collect-heart'?'heart-pin':'debris-pin';
      node.dataset.action=action;
      node.dataset.id=item.id;
      node.setAttribute('aria-label',label(item));
      node.innerHTML=sticker(symbol);
      select('world').append(node);
      pins.set(item.id,node);
    }
    if(node) placeMarker(node,item.point);
  }
  for(const [id,node] of pins){
    if(current.has(id)) continue;
    node.remove();
    pins.delete(id);
  }
}

let ticks = 0;
preloadAnimalModels().finally(() => {
  try {
    scene = new IslandScene(select('world'), state, {
      onLitter: removeLitter, onBottle: readBottle, onFollow: renderCamera, onFramedWildlife: refreshCameraActivity,
      onPhotoFrameSize: ({ width, height }) => {
        const camera = select('camera');
        camera.style.setProperty('--photo-frame-width', `${width}px`);
        camera.style.setProperty('--photo-frame-height', `${height}px`);
      },
      onRestorationPosition: (point,settled) => {
        const restore=placeMarker('goal-action',point);
        select('locate-restoration').hidden=!settled||tab==='photo'||!restore.dataset.id||!restore.hidden;
      },
      onLitterPositions: items => placeMarkers(litterPins,items,'clear-litter','bag',item=>`清理${getLitter(item.style).name}`),
      onBottlePosition: point => placeMarker('bottle-pin', point),
      onLagoonPosition: point => placeMarker('lagoon-pin', state.lagoon?.visit?.endsAt > Date.now() ? null : point),
      onHeartPositions: items => placeMarkers(heartPins,items,'collect-heart','heart',item=>`收集${getAnimal(item.id.split(':')[0]).name}的觀察點數`),
      onArrivalPosition: (key, point) => {
        const marker = placeMarker('arrival-pin', point);
        if (!marker.hidden && marker.dataset.id !== key) {
          marker.dataset.id = key;
          marker.querySelector('span').textContent = `${getAnimal(key.split(':')[0]).name}來訪`;
        }
      },
    });
    if (Object.keys(state.habitats).length) scene.overview();
  } catch (error) {
    console.warn('Could not draw the island:', error);
    const failure = document.createElement('p'); failure.className = 'scene-failure'; failure.textContent = '這個瀏覽器目前無法顯示 3D 場景。請開啟 WebGL，仍可用畫面中央的按鈕復育棲地。';
    select('world').append(failure);
  }
  delete app.dataset.time;
  delete select('goal-action').dataset.id;
  refreshTime(); setTab('home'); save();

  const offlineEnergy=returned.energy-(returned.passage?.energy??0n);
  if (timeAway > 30_000 && offlineEnergy>0n) toast(`離開時小島累積了 ${formatAmount(offlineEnergy)} 生命力。`, 'leaf', 5200);
  if (returned.printed) toast('離開時有照片列印完成，已放入相簿。', 'images');
  if (returned.passage) announcePassage(returned.passage);

  setInterval(() => {
    if (document.hidden || replacingStorage) return;
    checkProgress(); refreshStats();
    if (++ticks % 16 === 0) save();
  }, 250);
});
window.addEventListener('pagehide', () => { if (!replacingStorage) { checkProgress(); save(); } });
document.addEventListener('visibilitychange', () => {
  if (replacingStorage) return;
  if(document.hidden) state.fieldHearts={};
  checkProgress(); refreshStats(); save();
  if (document.hidden) audio.stop();
  else if (state.settings.sound) audio.start().catch(() => {});
});
if (state.settings.sound) window.addEventListener('pointerdown', () => audio.start().catch(() => {}), { once: true });
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(() => {});
