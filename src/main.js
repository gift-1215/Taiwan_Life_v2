import './style.css';
import animals from './critters/animals.bin?url';
import { ANIMALS, HABITATS, PLANTS, getAnimal, getAnimalHabitat, getHabitat, getLitter, getPlant, isSea } from './data.js';
import { formatAmount, formatRate, percentOf } from './amount.js';
import { ANIMAL_MILESTONES, FAMILIARITY_BONUS, FAMILIARITY_STEPS, GROWTH_LEVELS, HABITAT_MILESTONES, OFFLINE_PERCENT, RING_BONUS, SAVE_KEY, advance, advanceFieldHearts, answerQuestion, clearLitter, collectFieldHeart, collectionMultiplier, familiarity, firstRestored, growRing, inviteMigration, isAnimalUnlocked, isBird, islandTime, migrationReward, newGame, nextHabitat, nextQuestion, plantDiscoveries, rankOf, rates, residentCount, restoreHabitat, restoreSave, restoredCount, ringOffer, schedulePhoto, serialize, termSurvey, terrainStage, upgrade, upgradeQuote } from './game.js';
import { DAILY_MISSIONS, JOURNAL_GOAL, TUTORIAL_LENGTH, claimMission, dailyMissions, missionCopy, missionReward, recordEvent, refillMissions, swapMission } from './missions.js';
import { BIRDS, BIRD_IDS, TREE_BONUS, WAIT_MS, comingTo, featherNow, flockOf, growthAt, plantTree, ripeTrees, takeFeather, treeOffers, treeQuote, treesOf, welcome } from './birds.js';
import { featherSvg } from './feather.js';
import { QUIZZES } from './quiz.js';
import { termName } from './terms.js';
import { icon, sticker } from './icons.js';
import { IslandScene } from './scene.js';
import { NatureAudio } from './audio.js';
import { PhotoStore } from './store.js';
import { PAPER, drawMap, onPaper, pinOf, spread } from './map.js';
import { loadAnimals } from './critters/index.js';
import { CloudSave, cloudPossible } from './cloud/index.js';
import { cloudPanel, cloudRow, cloudStatus, erasePanel, leavePanel, outsideHint, surePanel, sureTitle } from './cloud/panel.js';

const app = document.getElementById('app'), select = id => document.getElementById(id);
// The game can be open in several tabs, all with one save between them. Only the tab opened or returned to last writes to it; another starts
// again from that save when somebody comes back to it, so an old island never lands on a newer one.
const TAB_KEY = 'taiwan-life-tab', TAB = `${Date.now()}-${Math.random()}`, openedBehind = document.hidden; let held = false;
const takeOver = () => { try { localStorage.setItem(TAB_KEY, TAB); held = true; } catch { /* then every tab writes */ } };
const elsewhere = () => { if (!held && !openedBehind) return false; try { const tab = localStorage.getItem(TAB_KEY); return !!tab && tab !== TAB; } catch { return false; } };
if (!openedBehind) takeOver();
let stored; try { stored = localStorage.getItem(SAVE_KEY); } catch { /* Storage can be disabled by the browser. */ }
const state = stored ? restoreSave(stored) : newGame(), pictures = new PhotoStore(); if (!stored) state.settings.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// Older saves carried the pictures inside.
const keepPicture = (key, entry) => { if (!entry?.image) return; pictures.set(key, entry.image); if (pictures.kept) delete entry.image; };
const pictureOf = (key, entry) => pictures.get(key) ?? entry?.image ?? '';
const timeAway = Date.now() - state.lastTick, returned = advance(state), audio = new NatureAudio();
let tab = 'home', guideMode = 'animal', scene = null, sheet = null, quiz = null, framing = null, openMission = null, mapOpen = false;
let replacingStorage = false, steppedBack = false, touchedAt = 0; let focusBeforeModal = null, activeModal = '', pendingImport = null, saving = true, upgradeHold = null, ignoredUpgradeClickUntil = 0;
const timeModes = { day: ['sun', '白天'], dusk: ['sunset', '黃昏'], night: ['moon', '夜裡'], dawn: ['sunset', '清晨'] };
const nav = [['missions', 'flag', '任務'], ['manage', 'mountain', '棲地'], ['photo', 'camera', '相機'], ['album', 'images', '相簿'], ['guide', 'book', '圖鑑']];
const heartPins = new Map(), litterPins = new Map(), choicePins = new Map(), treePins = new Map();
const portraits = import.meta.glob('./portraits/*.webp', { eager: true, import: 'default', query: '?url' });
const dateString = value => new Intl.DateTimeFormat('zh-TW', { month: 'long', day: 'numeric' }).format(value);
const portrait = (kind, id, className = '') => { const asset = portraits[`./portraits/${id}.webp`]; return `<span class="portrait ${className}" aria-hidden="true">${asset ? `<img src="${asset}" alt="" loading="lazy" decoding="async">` : icon(kind === 'plant' ? 'leaf' : 'paw')}</span>`; };

app.innerHTML = `
  <main id="world" aria-label="臺灣島與周圍海面">
    <button id="bottle-pin" class="litter-pin bottle-pin" data-action="read-bottle" aria-label="打開瓶中信" hidden>${sticker('letter')}<span>打開瓶中信</span></button>
    <button id="feather-pin" class="litter-pin feather-pin" data-action="take-feather" aria-label="撿起羽毛" hidden>${sticker('feather')}<span>撿起羽毛</span></button>
    <div id="arrival-pin" class="arrival-pin" aria-hidden="true" hidden>${sticker('sparkle')}<span></span></div>
  </main>
  <header class="topbar">
    <button class="brand" data-tab="home" aria-label="咱的島嶼，回到海島"><span class="brand-mark">${icon('island')}</span><span><strong>咱的島嶼</strong><small>TAIWAN LIFE</small></span></button>
    <div class="wallet" aria-label="島嶼資源">
      <div class="currency" title="照顧棲地、找回新棲地都要用生命力"><span class="currency-icon">${sticker('leaf')}</span><span class="currency-name">生命力</span><strong id="energy">0</strong><span class="currency-rate" id="energy-rate">+0/秒</span></div>
      <div class="currency" title="照顧動物要用觀察點數，從愛心、照片和任務得到"><span class="currency-icon">${sticker('heart')}</span><span class="currency-name">觀察點數</span><strong id="hearts">0</strong><span class="currency-rate">照顧動物用</span></div>
    </div>
    <div class="corner"><div id="island-time" class="time-status"></div><button class="tool" data-action="settings" aria-label="遊戲設定" title="遊戲設定">${sticker('settings')}</button></div>
  </header>
  <section id="tracker" class="tracker glass" aria-label="調查進度" hidden></section>
  <aside class="tools" aria-label="移動視角">
    <button class="tool labelled" data-action="open-map">${sticker('compass')}<span>全島</span></button>
    <button id="locate-bottle" class="tool labelled bottle-tool" data-action="locate-bottle" hidden>${sticker('letter')}<span>瓶中信</span></button>
    <button id="locate-feather" class="tool labelled feather-tool" data-action="find-feather" hidden>${sticker('feather')}<span>羽毛</span></button>
  </aside>
  <div id="swipe-hint" class="swipe-hint" hidden aria-hidden="true">${icon('chevron')}<span>左右滑，沿著島走走</span>${icon('chevron')}</div>
  <div id="migration-status" class="migration-status" role="status" hidden>${icon('butterfly')} 紫斑蝶過境中</div>
  <section class="camera" id="camera" aria-label="島嶼相機" hidden></section>
  <section class="panel glass" id="panel" hidden aria-labelledby="panel-title">
    <div class="panel-handle"></div>
    <header class="panel-heading"><div><p id="panel-subtitle" class="eyebrow"></p><h2 id="panel-title"></h2></div><button class="icon-button" data-tab="home" aria-label="關閉面板">${icon('close')}</button></header>
    <div class="panel-body" id="panel-body"></div>
  </section>
  <section id="sheet" class="sheet glass" aria-label="棲地" hidden></section>
  <div id="coach" class="coach" role="status" hidden>${sticker('leaf')}<p></p></div>
  <nav class="nav" aria-label="遊戲功能" hidden>${nav.map(([id, symbol, label]) => `
    <button data-tab="${id}" class="nav-button${id === 'photo' ? ' nav-camera' : ''}">${sticker(symbol)}<span>${label}</span><i class="badge" hidden></i></button>`).join('')}</nav>
  <section id="opening" class="opening glass" hidden><p class="eyebrow">生態調查員報到</p><h2>整座島都在雲霧裡</h2><p>臺灣的原生動物都離開了原本的家。把棲地一個個找回來，雲霧就會散開，牠們也會跟著回來。</p><button class="button primary full" data-action="restore" data-id="foothill">先找回山羌的家 ${icon('arrow')}</button>${cloudPossible() ? outsideHint() : ''}</section>
  <div id="celebrate" class="celebrate" role="status" aria-live="polite"></div>
  <p id="cloud-said" class="visually-hidden" role="status"></p><div id="toast-root" class="toast-root" role="status" aria-live="polite"></div>
  <section id="island-map" class="island-map" aria-label="全島地圖" hidden></section>
  <div id="modal-root"></div><input type="file" id="backup-file" accept="application/json,.json" hidden />
`;

function save() {
  if (replacingStorage || elsewhere()) return;
  try { localStorage.setItem(SAVE_KEY, serialize(state, pictures.kept ? null : pictureOf0)); saving = true; cloud?.noted(); }
  catch { if (saving) toast('這台裝置暫時無法儲存，請在設定匯出進度備份。', 'info', 6000); saving = false; }
}
const pictureOf0 = key => pictures.get(key);
function toast(message, symbol = 'leaf', duration = 3650) {
  const container = select('toast-root'), note = document.createElement('div'), copy = document.createElement('span'); note.className = 'toast'; copy.textContent = message; note.innerHTML = icon(symbol); note.append(copy);
  if (container.children.length >= 2) container.firstElementChild.remove(); container.append(note); setTimeout(() => note.remove(), duration); return note;
}
function refreshTime(now = Date.now()) {
  const phase = islandTime(now, firstRestored(state)); if (app.dataset.time === phase) return; const [symbol, label] = timeModes[phase]; app.dataset.time = phase;
  const status = select('island-time'); status.innerHTML = `${sticker(symbol)}<span>${label}</span>`; status.title = `島上時段 · ${label}`; status.setAttribute('aria-label', status.title); scene?.setTime(phase);
}
const setHtml = (node, html) => { if (node && node.dataset.markup !== html) { node.innerHTML = html; node.dataset.markup = html; } };
const meter = (percent, label) => `<div class="meter" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.floor(percent)}"><span style="width:${Math.min(100, percent).toFixed(1)}%"></span></div>`;

// ------------------------------------------------------------ what to do next
function ringMarkup() {
  const offer = ringOffer(state); if (!offer) return '';
  return `<div class="goal finale ${offer.canGrow ? 'ready' : ''}"><p class="goal-title">${sticker('sparkle')} 島嶼年輪</p>
    <button data-action="grow-ring" ${offer.canGrow ? '' : 'disabled'}>${sticker('leaf')}<span>讓島再長一圈<small>${offer.rings ? `已經長了 ${offer.rings} 圈 · ` : ''}全島生命力 +${RING_BONUS}%</small></span>${offer.canGrow ? '<em>長出來</em>' : ''}</button>
    <p class="goal-check ${offer.canGrow ? 'met' : ''}">${icon(offer.canGrow ? 'check' : 'leaf')}<span>生命力 ${offer.canGrow ? formatAmount(offer.cost) : `${formatAmount(state.energy)} / ${formatAmount(offer.cost)}`}</span></p>${offer.canGrow ? '' : meter(percentOf(state.energy, offer.cost), '生命力進度')}</div>`;
}
function goalMarkup() {
  const next = nextHabitat(state); if (!next) return ringMarkup();
  const { habitat, cost, requiredRank, rank, canRestore } = next, ranked = rank >= requiredRank, paid = state.energy >= cost, name = getAnimal(habitat.animal).name;
  return `<div class="goal ${canRestore ? 'ready' : ''}">
    <button class="next-home" data-action="choice" data-id="${habitat.id}">${portrait('animal', habitat.animal)}<span><small>${canRestore ? '條件達成了' : '下一個要找回的家'}</small><strong>${name}</strong><small>${habitat.region}</small></span>${canRestore ? '<em>找回</em>' : icon('chevron')}</button>
    <p class="goal-check ${ranked ? 'met' : ''}">${icon(ranked ? 'check' : 'lock')}<span>調查員 ${requiredRank} 級</span>${ranked ? '' : '<small>完成任務、拍照、答筆記升級</small>'}</p>
    <p class="goal-check ${paid ? 'met' : ''}">${icon(paid ? 'check' : 'leaf')}<span>生命力 ${paid ? formatAmount(cost) : `${formatAmount(state.energy)} / ${formatAmount(cost)}`}</span></p>
    ${paid ? '' : meter(percentOf(state.energy, cost), '生命力進度')}
  </div>`;
}
function missionMarkup(mission, expanded) {
  const { title, tip, icon: symbol } = missionCopy(state, mission), done = mission.progress >= mission.goal, count = mission.type === 'upgrade' ? `Lv.${mission.progress}` : mission.goal > 1 ? `${mission.progress} / ${mission.goal}` : '';
  return `<li class="mission ${done ? 'done' : ''}" data-mission="${mission.id}">
    <button class="mission-row" data-action="${done ? 'claim' : 'mission'}" data-id="${mission.id}" ${done ? '' : `aria-expanded="${expanded}"`}>${sticker(symbol)}<span>${title}</span>${done ? '<em>領取</em>' : count ? `<small>${count}</small>` : icon('chevron')}</button>
    ${expanded && !done ? `<div class="mission-more"><p>${tip}</p><div>${mission.tutorial ? '' : `<button class="link" data-action="swap-mission" data-id="${mission.id}">換一個</button>`}<button class="button outline" data-action="mission-go" data-id="${mission.id}">帶我去</button></div></div>` : ''}
  </li>`;
}
const missionsMarkup = () => `<ul class="missions">${state.missions.map(mission => missionMarkup(mission, openMission === mission.id)).join('')}</ul>`;
function rankMarkup() { const { rank, percent, into, span } = rankOf(state); return `<div class="rank"><span class="rank-badge">${rank}</span><div><p><strong>調查員 ${rank} 級</strong><small>${span ? `經驗 ${into} / ${span}` : '最高等級'}</small></p>${meter(percent, '經驗')}</div></div>`; }
function renderTracker() {
  const tracker = select('tracker'); tracker.hidden = !restoredCount(state) || tab !== 'home' || mapOpen; if (tracker.hidden) return;
  // The first missions come alone, so a new player has one thing to look at.
  const learning = state.tutorial < TUTORIAL_LENGTH, waiting = state.missions.filter(({ progress, goal }, i) => i > 0 && progress < goal).length;
  setHtml(tracker, `${rankMarkup()}${missionsMarkup()}${waiting > 0 ? `<button class="more-missions link" data-tab="missions">還有 ${waiting} 個任務 ${icon('chevron')}</button>` : ''}${learning && !nextHabitat(state)?.canRestore ? '' : goalMarkup()}`);
}

// One short line that says what to do next while the loop is being learned.
function coachStep() {
  if (!restoredCount(state) || activeModal || celebrating || mapOpen) return null; const mission = state.missions[0];
  if (state.tutorial >= TUTORIAL_LENGTH || !mission?.tutorial) return restoredCount(state) === 1 && nextHabitat(state)?.canRestore ? { text: '條件都達成了，找回下一種動物的家。', target: '.next-home' } : tab === 'home' && !state.feathers.length && featherNow(state) ? { text: '有一根羽毛落在草地上，去看看是誰的。', target: select('feather-pin').hidden ? '#locate-feather' : '#feather-pin' } : null;
  if (mission.progress >= mission.goal) return tab === 'photo' ? { text: '任務完成了，離開相機去領獎勵。', target: '.camera-exit' } : { text: '任務完成了，按「領取」拿獎勵。', target: '.mission.done .mission-row' };
  if (mission.type === 'behavior') {
    if (tab !== 'photo') return { text: '山羌回來了。打開相機，替牠拍第一張照片。', target: '.nav-button[data-tab="photo"]' };
    if (state.printing) return { text: '照片正在顯影，等幾秒就好。' };
    if (!scene?.following) return { text: '點一下畫面裡的山羌，或按「找動物」。', target: '.camera-album' };
    if (framing === 'good') return { text: '構圖剛好，按下快門。', target: '#shutter' };
    return framing === 'near' ? { text: '太近了，按 − 退後一點。', target: '[data-action="zoom-out"]' } : ['far', 'tiny'].includes(framing) ? { text: '按 + 靠近，等取景框變綠。', target: '[data-action="zoom-in"]' } : { text: '拖曳畫面換個角度，等取景框變綠。' };
  }
  if (mission.type === 'hearts') return tab === 'home' ? { text: '動物頭上冒出愛心，點一下收下來。', target: '.heart-pin:not([hidden]):not(.covered)' } : { text: '回到島上，等動物頭上冒出愛心。', target: '.panel-heading .icon-button, .camera-exit' };
  if (mission.type === 'upgrade') return tab === 'manage' ? { text: '按住「照顧棲地」，升到 Lv.3。', target: '.care[data-type="habitat"]' } : { text: '生命力可以拿來照顧棲地，打開「棲地」。', target: '.nav-button[data-tab="manage"]' };
  return tab === 'guide' ? { text: '點山羌，讀完介紹再回答一題。', target: '.species-card[data-id="muntjac"]' } : { text: '最後一件事：打開圖鑑，答山羌的觀察筆記。', target: '.nav-button[data-tab="guide"]' };
}
function renderCoach() {
  const step = coachStep(), coach = select('coach'); coach.hidden = !step; if (step && coach.lastElementChild.textContent !== step.text) coach.lastElementChild.textContent = step.text;
  const target = step?.target ? app.querySelector(step.target) : null; for (const node of app.querySelectorAll('.coach-target')) if (node !== target) node.classList.remove('coach-target'); target?.classList.add('coach-target');
}
let celebrating = 0;
function celebrate(title, detail, symbol = 'sparkle') {
  const banner = document.createElement('div'), root = select('celebrate'); banner.className = 'banner'; banner.innerHTML = `${sticker(symbol)}<div><strong>${title}</strong><span>${detail}</span></div>`;
  if (root.children.length > 1) root.firstElementChild.remove(); root.append(banner); celebrating++; setTimeout(() => { banner.remove(); celebrating--; }, 3400);
}
function announcePromotion(promotion) { if (!promotion) return; const next = nextHabitat(state); celebrate(`升上調查員 ${promotion.rank} 級`, `${!next ? '' : promotion.rank === next.requiredRank ? '下一個家的等級條件達成了 · ' : '離下一個家更近了 · '}觀察點數 +${formatAmount(promotion.gift)}`, 'flag'); }

// ------------------------------------------------------------ layout
// Landscape phones are wide but low, so cards stand at the sides there as they do on a desktop.
const roomy = () => window.innerWidth >= 760 || window.innerHeight <= 500;
const barHeight = () => !roomy() ? 0 : window.innerHeight > 500 ? 78 : 44;
let insets = {};
// Tell the scene which parts of the screen are covered, so what it looks at stays in the open.
function refreshInsets(immediate = false) {
  const width = window.innerWidth, height = window.innerHeight, wide = roomy(), box = node => { const rect = node && !node.hidden && node.getBoundingClientRect(); return rect?.width ? rect : null; };
  const bar = box(app.querySelector('.nav')), top = box(app.querySelector(restoredCount(state) ? '.topbar' : '.brand')), docked = box(app.querySelector('.scrim[data-type="arrival"] .modal, .scrim[data-type="choice"] .modal, .scrim[data-type="feather"] .modal')), card = box(select('tracker')) ?? box(select('opening')), side = docked ?? box(select('panel')) ?? box(select('sheet'));
  const next = { left: 0, right: 0, top: wide ? (height > 500 ? 62 : 40) : top?.bottom ?? 0, bottom: bar && bar.top > height / 2 ? height - bar.top : 0 };
  if (wide) { if (card) next.left = card.right; if (side) next.right = width - side.left; else if (bar && bar.left > width / 2) next.right = width - bar.left; }
  else { if (card && card.top < height * .3) next.top = card.bottom; else if (card) next.bottom = height - card.top; if (side) next.bottom = height - side.top; }
  insets = next; scene?.setInsets(next, immediate);
}
function setTab(next) {
  if (next !== 'home' && !restoredCount(state)) return; if (next === tab && next !== 'home') next = 'home'; if (mapOpen) closeMap(); if (tab === 'photo') select('toast-root').replaceChildren(); stopUpgradeHold(); tab = next; if (tab !== 'home') closeSheet();
  app.classList.toggle('panel-open', ['missions', 'manage', 'guide', 'album'].includes(tab)); app.classList.toggle('camera-open', tab === 'photo');
  app.querySelectorAll('.nav-button').forEach(button => { const active = button.dataset.tab === tab; button.classList.toggle('active', active); if (active) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current'); });
  scene?.setMode(tab === 'photo' ? 'photo' : 'home');
  if (tab === 'photo') { for (const pins of [litterPins, heartPins, choicePins, treePins]) for (const marker of pins.values()) marker.hidden = true; for (const id of ['bottle-pin', 'arrival-pin', 'feather-pin']) select(id).hidden = true; const key = scene && !scene.following && scene.nearestSubject(); if (key) scene.follow(key); }
  refreshPassageControls(); if (tab !== 'home') select('swipe-hint').hidden = true; renderPanel(false); renderCamera(); refreshStats(); refreshInsets();
}
const segment = (options, current, action) => `<div class="segments" role="group" aria-label="篩選">${options.map(([value, label]) => `<button class="${String(current) === String(value) ? 'selected' : ''}" data-action="${action}" data-id="${value}" aria-pressed="${String(current) === String(value)}">${label}</button>`).join('')}</div>`;
function renderPanel(preserve = true) {
  const panel = select('panel'), body = select('panel-body'), titles = { missions: ['觀察日誌', '調查任務'], manage: ['照顧棲地與動物', '我的棲地'], guide: ['臺灣原生動植物', '生態圖鑑'], album: ['野外攝影', '島嶼相簿'] }; if (!(tab in titles)) { panel.hidden = true; return; }
  const oldTop = preserve ? body.scrollTop : 0, oldFocus = body.contains(document.activeElement) ? { ...document.activeElement.dataset } : null; panel.hidden = false; const [subtitle, title] = titles[tab]; select('panel-subtitle').textContent = subtitle; select('panel-title').textContent = title;
  body.innerHTML = { missions: missionContent, manage: manageContent, guide: guideContent, album: albumContent }[tab](); refreshMissionPanel(); refreshCareButtons(); body.scrollTop = oldTop;
  if (oldFocus) [...body.querySelectorAll('button')].find(button => button.dataset.action === oldFocus.action && button.dataset.id === oldFocus.id && button.dataset.type === oldFocus.type && !button.disabled)?.focus({ preventScroll: true });
}

// ------------------------------------------------------------ 任務
function missionContent() {
  const { stamps } = state.journal;
  return `<div data-live="missions"></div><div data-live="daily"></div><div data-live="goal"></div><div data-live="term"></div>
    <section class="journal"><h3>觀察日誌</h3><div class="stamps" role="img" aria-label="已蓋 ${stamps} 格，共 ${JOURNAL_GOAL} 格">${Array.from({ length: JOURNAL_GOAL }, (_, i) => `<span class="${i < stamps ? 'stamped' : ''}">${i < stamps ? sticker('leaf') : i === JOURNAL_GOAL - 1 ? sticker('heart') : ''}</span>`).join('')}</div>
      <p>有完成任務的日子蓋一格，蓋滿 ${JOURNAL_GOAL} 格有一份大禮。隔幾天再來也不會歸零。</p></section>`;
}
function dailyMarkup() { const done = dailyMissions(state), full = done >= DAILY_MISSIONS; return `<section class="daily"><h3>今天的調查<small>${Math.min(done, DAILY_MISSIONS)} / ${DAILY_MISSIONS}</small></h3>${meter(done / DAILY_MISSIONS * 100, '今天的調查')}<p>${full ? '今天的調查做完了。再做任務還是有觀察點數，經驗會少一些，明天再補滿。' : `每個任務有經驗和 ${formatAmount(missionReward(state))} 觀察點數，做滿 ${DAILY_MISSIONS} 個再多一份經驗。`}</p></section>`; }
function termMarkup() {
  const term = termSurvey(state), animal = getAnimal(term.animal), who = term.known ? animal.name : '任何動物';
  return `<section class="term ${term.done ? 'done' : ''}"><h3>${sticker('sparkle')} 節氣調查 · ${term.name}<small>還有 ${term.daysLeft} 天</small></h3><p>${term.text}</p>${term.done ? '<p class="term-done">這個節氣的調查完成了。</p>' : `<button class="term-go" data-action="term-go">${term.known ? portrait('animal', term.animal) : sticker('camera')}<span>拍 ${term.goal} 張${who}的照片</span><strong>${term.count} / ${term.goal}</strong></button>`}
    ${state.termStamps.length ? `<div class="term-stamps">${state.termStamps.slice(-24).map(i => `<span>${termName(i)}</span>`).join('')}</div>` : ''}</section>`;
}
function refreshMissionPanel() { if (tab !== 'missions') return; const live = name => select('panel-body').querySelector(`[data-live="${name}"]`), learning = state.tutorial < TUTORIAL_LENGTH; setHtml(live('missions'), rankMarkup() + missionsMarkup()); setHtml(live('daily'), learning ? '' : dailyMarkup()); setHtml(live('goal'), goalMarkup()); setHtml(live('term'), learning ? '' : termMarkup()); }

// ------------------------------------------------------------ 棲地
const manageContent = () => `<p class="panel-hint">用生命力照顧棲地，用觀察點數照顧動物。按住按鈕可以連續照顧。</p><div class="area-list">${HABITATS.filter(area => state.habitats[area.id]).sort((a, b) => state.habitats[b.id].order - state.habitats[a.id].order).map(area => areaCard(area)).join('')}</div>`;
function openChoice(id) {
  const choice = nextHabitat(state); if (choice?.habitat.id !== id) return; const { habitat, cost, requiredRank, rank, canRestore } = choice, animal = getAnimal(habitat.animal); if (tab !== 'home') setTab('home'); closeMap(); scene?.focusSite(id);
  const met = (ok, text) => `<li class="${ok ? 'met' : ''}">${icon(ok ? 'check' : 'lock')} ${text}</li>`;
  openModal(habitat.name, `${portrait('animal', animal.id, 'hero-portrait')}<p class="region">${icon('focus')} ${habitat.region}</p><p class="species-fact"><strong>${animal.name}</strong>的家。${animal.fact.split('。')[0]}。</p><p class="trait">${sticker('sparkle')}<span>${habitat.trait[1]}</span></p>
    <ul class="conditions">${met(rank >= requiredRank, `調查員 ${requiredRank} 級`)}${met(state.energy >= cost, `生命力 ${formatAmount(cost)}`)}</ul><button class="button primary full" data-action="restore" data-id="${id}" ${canRestore ? '' : 'disabled'}>${canRestore ? `找回${animal.name}的家` : '條件還沒達成'}</button>`, 'choice');
}
const pips = animalId => { const { steps, done } = familiarity(state, animalId); return `<span class="pips" role="img" aria-label="熟悉度 ${done}，共 ${steps.length} 步">${steps.map(step => `<i class="${step ? 'on' : ''}"></i>`).join('')}</span>`; };
function promiseOf(area, land, level) {
  const marks = land ? isSea(area.id) ? HABITAT_MILESTONES : GROWTH_LEVELS : ANIMAL_MILESTONES, name = getAnimal(area.animal).name, next = marks.find(mark => mark > level); if (!next) return [null, land ? '棲地已經長滿' : `和${name}很熟了`]; const i = (land ? HABITAT_MILESTONES : marks).indexOf(next);
  return [next, land ? `Lv.${next} ${i < 0 ? '長出更多草木' : area.landmarks[i] ?? '生命力再多一大截'}` : `Lv.${next} ${i < 4 ? `第 ${i + 2} 隻${name}` : '收愛心得到更多觀察點數'}`];
}
function careRow(area, type) {
  const entry = state.habitats[area.id], land = type === 'habitat', level = land ? entry.level : entry.animalLevel, marks = land ? isSea(area.id) ? HABITAT_MILESTONES : GROWTH_LEVELS : ANIMAL_MILESTONES, previous = marks.filter(mark => mark <= level).at(-1) ?? 1, [next, promise] = promiseOf(area, land, level);
  return `<div class="care-row"><div class="care-copy"><p><strong>${land ? '棲地' : `${getAnimal(area.animal).name} ${residentCount(level)} 隻`}</strong> <span class="level">Lv.${level}</span></p><small class="promise">${promise}</small>${next ? meter((level - previous) / (next - previous) * 100, '下一個里程碑') : ''}<small class="care-yield"></small></div>
    <button class="button primary care" data-action="care" data-id="${area.id}" data-type="${type}" data-hold-upgrade></button></div>`;
}
// 引鳥的樹: what can be planted here for a bird, how far it has grown, or who comes to it.
const timeLeft = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), m = Math.ceil(s / 60); return s < 60 ? `${s} 秒` : m < 60 ? `${m} 分鐘` : `${Math.floor(m / 60)} 小時${m % 60 ? ` ${m % 60} 分` : ''}`; };
function treeRow({ bird, home, tree }) {
  const key = `${home}:${bird}`, plant = getPlant(BIRDS[bird].plant), name = getAnimal(bird).name, head = text => `<div class="care-row tree-row">${portrait('plant', plant.id)}<div class="care-copy"><p><strong>${text}</strong></p>`;
  if (tree?.arrived) return `${head(plant.name)}<small>${name}常來這裡 · 生命力 +${TREE_BONUS}%</small></div></div>`;
  if (tree) return `${head(`${plant.name}長大中`)}${meter(growthAt(tree, Date.now()) * 100, `${plant.name}長大的進度`)}<small data-tree="${key}"></small></div></div>`;
  const quote = treeQuote(state, home, bird); return `${head(`種一棵${plant.name}`)}<small>${flockOf(state, bird) ? `會多一隻${name}` : `${name}會飛來`} · 生命力 +${TREE_BONUS}%</small><small>大約 ${timeLeft(quote.minutes * 60_000)}長大</small><small class="short" hidden></small></div><button class="button primary plant" data-action="plant-tree" data-id="${key}"><span>種下</span><strong>${icon('leaf')} ${formatAmount(quote.cost)}</strong></button></div>`;
}
function refreshTrees(now = Date.now()) {
  for (const node of app.querySelectorAll('[data-tree]')) { const tree = state.trees[node.dataset.tree]; if (!tree) continue; const text = now >= tree.ripeAt ? '長好了，鳥快到了' : `還要 ${timeLeft(tree.ripeAt - now)}`; if (node.textContent !== text) node.textContent = text; const bar = node.parentElement.querySelector('.meter span'); if (bar) bar.style.width = `${(growthAt(tree, now) * 100).toFixed(1)}%`; }
  for (const button of app.querySelectorAll('[data-action="plant-tree"]')) { const quote = treeQuote(state, ...button.dataset.id.split(':')); button.disabled = !quote?.canPlant; if (!quote) continue; setHtml(button.querySelector('strong'), `${icon('leaf')} ${formatAmount(quote.cost)}`); const note = button.parentElement.querySelector('.short'), modal = note?.classList.contains('quiz-note'); if (!note) continue; note.hidden = quote.canPlant; const text = `生命力還差 ${formatAmount(quote.cost - state.energy)}${modal ? '。羽毛先幫你收著，夠了再到這個家的卡片上種。' : ''}`; if (!quote.canPlant && note.textContent !== text) note.textContent = text; }
  select('locate-feather').hidden = tab !== 'home' || !featherNow(state);
}
function areaCard(area, extra = '') {
  const animal = getAnimal(area.animal);
  return `<article class="area-card" data-area="${area.id}"><div class="area-heading">${portrait('animal', animal.id)}<div><h3>${area.name}</h3><p><span>${area.region}</span><span>${area.trait[0]}</span></p></div><button class="familiar" data-action="species" data-kind="animal" data-id="${animal.id}" aria-label="${animal.name}的熟悉度">${pips(animal.id)}<small>熟悉度</small></button></div>
    ${extra}${careRow(area, 'habitat')}${careRow(area, 'animal')}${treeOffers(state, area.id).map(treeRow).join('')}<button class="link locate" data-action="focus-area" data-id="${area.id}">${icon('focus')} 去看看</button></article>`;
}
function refreshCareButtons() {
  for (const button of app.querySelectorAll('.care')) {
    const { id, type } = button.dataset, quote = upgradeQuote(state, id, type); if (!quote) continue; const land = type === 'habitat', full = quote.from === quote.to;
    setHtml(button, full ? '已滿級' : `<span>照顧${land ? '棲地' : '動物'}</span><strong>${icon(land ? 'leaf' : 'heart')} ${formatAmount(quote.cost)}</strong>`); button.disabled = !quote.canUpgrade;
    const gain = full ? '' : `生命力 +${formatRate(quote.yield.energy)}/秒${land ? '' : ` · 觀察點數 +${quote.yield.heartsPercent.toFixed(0)}%`}`, line = button.parentElement.querySelector('.care-yield'); if (line.textContent !== gain) line.textContent = gain;
    const label = `照顧${land ? getHabitat(id).name : getAnimal(getHabitat(id).animal).name}${full ? '，已滿級' : `，升到 Lv.${quote.to}，需要 ${formatAmount(quote.cost)} ${land ? '生命力' : '觀察點數'}`}`; if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
  }
}
// The card for one place or one bird, opened by tapping it.
function openSheet(id, behavior = null, animal = null, guest = null) { if (tab !== 'home' || !state.habitats[id] && !animal) return; sheet = { id, behavior, animal, guest }; renderSheet(); }
function closeSheet() { sheet = null; select('sheet').hidden = true; app.classList.remove('sheet-open'); refreshInsets(); }
function renderSheet() {
  const node = select('sheet'); if (!sheet) return; const area = getHabitat(sheet.id), animal = getAnimal(sheet.animal ?? area.animal), key = sheet.behavior && `${animal.id}:${sheet.behavior.key}`, main = area?.animal === animal.id;
  const seen = sheet.behavior ? `<div class="seen"><p><strong>${sheet.guest ? `到${sheet.guest}串門子 · ` : ''}${sheet.behavior.title}</strong>${sheet.behavior.note}</p><button class="button outline" data-action="photograph" data-id="${animal.id}">${icon('camera')} ${state.photos[key] ? '再拍一張' : '拍下來'}</button></div>` : '';
  const known = isBird(animal.id) && !familiarity(state, animal.id).caught;
  node.innerHTML = `<button class="icon-button sheet-close" data-action="close-sheet" aria-label="關閉">${icon('close')}</button>${main ? areaCard(area, seen) : `<article class="area-card"><div class="area-heading">${portrait('animal', animal.id)}<div><h3>${animal.name}</h3><p>${isBird(animal.id) ? '在全島飛來飛去' : area.name}</p></div></div>${seen}${known ? '<p class="panel-hint">拍下一張照片，牠就會記進圖鑑。</p>' : `<button class="link locate" data-action="species" data-kind="animal" data-id="${animal.id}">${icon('book')} 看圖鑑</button>`}</article>`}`;
  node.hidden = false; app.classList.add('sheet-open'); refreshCareButtons(); refreshInsets();
}

// ------------------------------------------------------------ 圖鑑 and 相簿
function guideContent() {
  const switcher = segment([['animal', '動物'], ['plant', '植物']], guideMode, 'guide-mode');
  if (guideMode === 'plant') { const found = plantDiscoveries(state); return `${switcher}<p class="panel-hint">棲地照顧得越好，長出的植物越多。</p><div class="species-grid">${PLANTS.filter(({ id }) => found.has(id)).map(item => `<button class="species-card" data-action="species" data-kind="plant" data-id="${item.id}">${portrait('plant', item.id)}<strong class="species-name">${item.name}</strong></button>`).join('')}</div>`; }
  const known = ANIMALS.filter(({ id }) => isAnimalUnlocked(state, id) && (!isBird(id) || familiarity(state, id).caught)), birds = ANIMALS.filter(({ id }) => isBird(id) && isAnimalUnlocked(state, id) && !familiarity(state, id).caught), next = nextHabitat(state);
  const missing = BIRD_IDS.find(id => !flockOf(state, id) && !state.lodgers.includes(id));
  return `${switcher}<p class="panel-hint">越熟悉一種動物，全島生命力越高：每多一步 +${FAMILIARITY_BONUS}%，目前 ${collectionMultiplier(state)}%。</p><div class="species-grid">
    ${known.map(item => `<button class="species-card" data-action="species" data-kind="animal" data-id="${item.id}">${portrait('animal', item.id)}<strong class="species-name">${item.name}</strong>${pips(item.id)}${familiarity(state, item.id).canAnswer ? '<em>可答題</em>' : ''}</button>`).join('')}
    ${birds.map(({ id }) => `<button class="species-card locked mystery" data-action="find-bird" data-id="${id}">${portrait('animal', id)}<strong class="species-name">還沒拍到的鳥</strong><small>${icon('camera')} 去找找看</small></button>`).join('')}
    ${missing && restoredCount(state) ? missingBird(missing) : ''}
    ${next ? `<button class="species-card locked mystery" data-action="choice" data-id="${next.habitat.id}">${portrait('animal', next.habitat.animal)}<strong class="species-name">霧裡的身影</strong><small>${icon('lock')} 下一個要找回的家</small></button>` : ''}</div>`;
}
// The next bird that is not here yet, with the clue there is.
function missingBird(id) {
  const { plant, homes } = BIRDS[id], feather = featherNow(state), growing = treesOf(state).find(tree => tree.bird === id), open = state.feathers.includes(id) && homes.find(home => state.habitats[home]), name = getPlant(plant).name;
  const [action, target, clue] = feather?.bird === id ? ['find-feather', id, `${getHabitat(feather.home).name}有一根羽毛`] : growing ? ['focus-tree', growing.key, `等${name}長大`] : open ? ['plant-here', open, `在${getHabitat(open).name}種${name}`] : [null, id, '再找回幾個家看看'];
  return `<button class="species-card locked mystery" ${action ? `data-action="${action}" data-id="${target}"` : 'disabled'}>${portrait('animal', id)}<strong class="species-name">還沒來的鳥</strong><small>${icon(action ? 'leaf' : 'lock')} ${clue}</small></button>`;
}
const starsMarkup = count => `<span class="stars" aria-label="${count} 顆星">${Array.from({ length: 3 }, (_, i) => `<i class="${i < count ? 'on' : ''}">${icon('star')}</i>`).join('')}</span>`;
const paper = (image, alt = '', imageClass = '', lazy = false) => `<span class="paper-image">${image ? `<img src="${image}" alt="${alt}" class="${imageClass}" ${lazy ? 'loading="lazy"' : ''}>` : icon('images')}</span>`;
function albumContent() {
  const shown = ANIMALS.filter(({ id }) => isAnimalUnlocked(state, id) && (!isBird(id) || familiarity(state, id).caught)), pairs = Object.values(state.pairs).sort((a, b) => b.takenAt - a.takenAt), dot = key => state.unreadPhotos.includes(key) ? '<i class="pending-dot" aria-label="未查看"></i>' : '';
  return `<p class="panel-hint">第一顆星是記錄到了，構圖剛好多一顆，再加上牠活躍的時段就有三顆。</p>${printerMarkup()}
    ${pairs.length ? `<section class="album-species"><h3>同框照</h3><div class="album-grid">${pairs.map(pair => `<button class="photo-card instant-paper" data-action="show-pair" data-id="${pair.id}">${dot(`pair:${pair.id}`)}${paper(pictureOf(`pair:${pair.id}`, pair), '', '', true)}<span class="paper-caption"><strong>${pair.animals.map(id => getAnimal(id).name).join('和')}</strong></span></button>`).join('')}</div></section>` : ''}
    ${shown.map(animal => `<section class="album-species"><h3>${animal.name}</h3><div class="album-grid">${animal.behaviors.map(behavior => { const key = `${animal.id}:${behavior.key}`, photo = state.photos[key];
      return photo ? `<button class="photo-card instant-paper" data-action="show-photo" data-id="${key}">${dot(key)}${paper(pictureOf(key, photo), '', '', true)}<span class="paper-caption"><strong>${behavior.title}</strong>${starsMarkup(photo.stars)}</span></button>` : `<button class="photo-card instant-paper blank" data-action="photograph" data-id="${animal.id}"><span class="paper-image">${icon('camera')}</span><span class="paper-caption"><strong>${behavior.title}</strong><span>還沒拍到</span></span></button>`; }).join('')}</div></section>`).join('')}`;
}
const behaviorOf = photo => getAnimal(photo.animal).behaviors.find(item => item.key === photo.behavior);

// ------------------------------------------------------------ 相機
function printerMarkup() {
  const job = state.printing; if (!job) return ''; const duration = job.readyAt - job.takenAt, elapsed = Math.min(duration, Math.max(0, Date.now() - job.takenAt)), still = state.settings.reducedMotion || elapsed > 520;
  return `<div class="printer${still ? ' still' : ''}" style="--develop-time:${duration}ms;--develop-offset:${-elapsed}ms"><div class="instant-paper">${paper(job.image)}<div class="paper-caption print-caption"><strong>顯影中</strong><time data-countdown>—</time></div><div class="meter"><span data-print-progress></span></div></div></div>`;
}
function renderCamera() {
  const camera = select('camera'); if (tab !== 'photo') { camera.hidden = true; camera.replaceChildren(); return; } const followed = scene?.following; camera.hidden = false;
  camera.innerHTML = `<div class="camera-reticle" aria-hidden="true"><i></i><i></i><i></i><i></i></div>${printerMarkup()}<div class="camera-deck"><div class="camera-info glass"><div class="camera-label"><strong id="camera-specimen"></strong><span id="camera-framing"></span></div><small id="camera-behavior"></small></div>
    <div class="shutter-row"><button class="camera-exit tool labelled" data-tab="home">${icon('close')}<span>離開</span></button><button class="lens tool" data-action="zoom-out" aria-label="退後">${icon('minus')}</button><button class="shutter" id="shutter" data-action="shoot" aria-label="拍照" ${state.printing ? 'disabled' : ''}>${icon(state.printing ? 'hourglass' : 'camera')}</button><button class="lens tool" data-action="zoom-in" aria-label="靠近">${icon('plus')}</button><button class="camera-album tool labelled" data-action="${followed ? 'follow-next' : 'follow-first'}">${icon('paw')}<span>${followed ? '換一隻' : '找動物'}</span></button></div></div>`;
  refreshPrinter(); refreshCameraActivity();
}
const framingText = { tiny: '太遠了，靠近才能拍', good: '構圖剛好', far: '太遠，再靠近一點', near: '太近，退後一點', edge: '讓牠待在中間', steep: '角度太高，往上拖曳', hidden: '被擋住了，拖曳換個角度', back: '看不到臉，拖曳換個角度', under: '潛在水裡，等牠浮上來' };
function refreshCameraActivity(framed, framedAs) {
  if (tab !== 'photo') return; const subject = framed === undefined ? scene?.framedWildlife() : framed; framing = subject ? framedAs ?? scene.framing(subject) : null; const specimen = select('camera-specimen'); if (!specimen) return;
  const write = (node, text) => { if (node.textContent !== text) node.textContent = text; }, caught = subject && state.photos[`${subject.id}:${subject.behavior?.key}`], other = subject && scene.companion(subject);
  write(specimen, subject ? `${getAnimal(subject.id).name}${other ? ` 和 ${getAnimal(other.id).name}` : ''}` : '把動物移進取景框'); write(select('camera-framing'), subject ? framingText[framing] : ''); write(select('camera-behavior'), subject ? `${subject.behavior.title}${caught ? ` · 已有 ${caught.stars} 顆星` : ' · 還沒拍過'}` : scene?.following ? '等牠走進畫面' : '拖曳移動，點動物就會跟著牠'); select('camera').dataset.framing = framing ?? '';
}
function refreshPrinter() {
  if (!state.printing) return; const left = Math.max(0, state.printing.readyAt - Date.now()), seconds = Math.ceil(left / 1000), timer = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`, progress = 100 - left * 100 / (state.printing.readyAt - state.printing.takenAt);
  app.querySelectorAll('[data-countdown]').forEach(node => { node.textContent = timer; }); app.querySelectorAll('[data-print-progress]').forEach(node => { node.style.width = `${Math.max(0, progress)}%`; });
}
const badge = (id, count) => { const node = app.querySelector(`.nav-button[data-tab="${id}"] .badge`), text = count === true ? '' : String(count); node.hidden = !count; if (node.textContent !== text) node.textContent = text; };
function refreshStats() {
  const income = rates(state), started = restoredCount(state) > 0, next = nextHabitat(state); select('energy').textContent = formatAmount(state.energy); select('hearts').textContent = formatAmount(state.hearts); select('energy-rate').textContent = `+${formatRate(income.energy)}/秒`;
  app.querySelector('.nav').hidden = !started || tab === 'photo' || mapOpen; app.querySelector('.tools').hidden = !started || tab === 'photo' || mapOpen; select('opening').hidden = started; app.classList.toggle('not-started', !started);
  scene?.setChoices(next && started && (state.tutorial >= TUTORIAL_LENGTH || next.canRestore) ? [next.habitat.id] : []); if (refillMissions(state)) save();
  badge('missions', state.missions.filter(({ progress, goal }) => progress >= goal).length); badge('album', state.unreadPhotos.length); badge('guide', ANIMALS.filter(({ id }) => isAnimalUnlocked(state, id) && familiarity(state, id).canAnswer).length); badge('manage', HABITATS.some(area => upgradeQuote(state, area.id, 'habitat')?.canUpgrade || upgradeQuote(state, area.id, 'animal')?.canUpgrade));
  renderTracker(); refreshMissionPanel(); refreshCareButtons(); refreshTrees(); refreshPrinter(); refreshQuiz(); if (!scene) refreshCameraActivity(); renderCoach(); refreshInsets(); finish();
}

// ------------------------------------------------------------ windows
function openModal(title, markup, type = 'info') {
  if (!activeModal) focusBeforeModal = document.activeElement; activeModal = type;
  select('modal-root').innerHTML = `<div class="scrim" data-type="${type}"><article class="modal glass" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="modal-title"><header><h2 id="modal-title">${title}</h2><button class="icon-button" data-action="dismiss" aria-label="關閉視窗">${icon('close')}</button></header>${markup}</article></div>`;
  select('modal-root').querySelector('.modal').focus({ preventScroll: true }); refreshInsets();
}
function closeModal() { quiz = null; select('modal-root').replaceChildren(); activeModal = ''; if (focusBeforeModal?.isConnected) focusBeforeModal.focus({ preventScroll: true }); focusBeforeModal = null; refreshInsets(); }
function openSpecies(kind, id) {
  const animal = kind === 'animal', item = animal ? getAnimal(id) : getPlant(id); if (!item) return; if (animal && !isAnimalUnlocked(state, id)) return; const known = animal ? familiarity(state, id) : null;
  openModal(item.name, `${portrait(kind, id, 'hero-portrait')}<p class="scientific">${item.scientific}${animal ? ` · ${item.designation}` : ''}</p><p class="species-fact">${item.fact}</p>${animal && isBird(id) ? `<p class="trait">${sticker('feather')}<span>島上有 ${flockOf(state, id)} 隻。多種一棵${getPlant(BIRDS[id].plant).name}，就會多一隻飛來。</span></p>` : ''}
    ${known ? `<div class="known"><h3>研究手冊</h3><ol>${FAMILIARITY_STEPS.map((step, i) => `<li class="${known.steps[i] ? 'met' : ''}">${icon(known.steps[i] ? 'check' : 'minus')} ${step}${i === 3 && !known.steps[3] ? ` <small>${known.caught} / ${known.total}</small>` : i === 4 && !known.steps[4] ? ` <small>${known.solved} / ${QUIZZES[id].length}</small>` : ''}</li>`).join('')}</ol>
      ${known.canAnswer ? `<button class="button primary full" data-action="quiz" data-id="${id}">${icon('book')} 回答觀察筆記</button>` : known.locked ? `<p class="hint-box">先再拍一張${item.name}的照片，才能繼續答題。</p>` : known.solved < QUIZZES[id].length ? '<p class="hint-box">拍到更多行為，就會多出新的題目。</p>' : ''}</div>
      <div class="behaviors">${item.behaviors.map(behavior => { const photo = state.photos[`${id}:${behavior.key}`]; return photo ? `<button data-action="show-photo" data-id="${id}:${behavior.key}"><span>${behavior.title}</span>${starsMarkup(photo.stars)}${icon('chevron')}</button>` : `<p><span>${behavior.title}</span><small>還沒拍到</small></p>`; }).join('')}</div>
      <button class="button ${known.canAnswer ? 'outline' : 'primary'} full" data-action="photograph" data-id="${id}">${icon('camera')} 去拍牠</button>` : ''}
    <a class="source" href="${item.source}" target="_blank" rel="noopener noreferrer">${animal ? '物種資料來源' : '植物資料來源'} ${icon('arrow')}</a>`);
}

// 觀察筆記: a wrong answer shows the notes with the right sentence marked, and a different question after ten seconds.
// A second wrong answer asks for a new photograph first.
const READ_MS = 10_000;
function startQuiz(id, avoid = null) { const index = nextQuestion(state, id, Math.random, avoid); if (index === null) { closeModal(); openSpecies('animal', id); return; } quiz = { id, index, stage: 'ask', order: [0, 1, 2].map(i => ({ i, sort: Math.random() })).sort((a, b) => a.sort - b.sort).map(({ i }) => i) }; renderQuiz(); }
function notesMarkup(id, mark) { const { fact, behaviors } = getAnimal(id), all = [['介紹', fact], ...behaviors.filter(({ note }) => note !== fact).map(({ title, note }) => [title, note])], [title, text] = all.find(([, note]) => note.includes(mark)) ?? all[0], at = text.indexOf(mark); return `<div class="notes"><strong>${title}</strong><p>${at < 0 ? text : `${text.slice(0, at)}<mark>${mark}</mark>${text.slice(at + mark.length)}`}</p></div>`; }
function renderQuiz() {
  const { id, index, stage, order } = quiz, { question, options, mark } = QUIZZES[id][index], { solved, open } = familiarity(state, id), name = getAnimal(id).name; let body;
  if (stage === 'ask') body = `<p class="eyebrow">觀察筆記 ${solved + 1}</p><p class="question">${question}</p><div class="answers">${order.map(i => `<button data-action="answer" data-id="${i}">${options[i]}</button>`).join('')}</div><p class="quiz-note">答案都在${name}的介紹和行為筆記裡。</p>`;
  else if (stage === 'right') body = `<p class="verdict">${sticker('sparkle')} 答對了</p><p class="question">${question}</p>${notesMarkup(id, mark)}${solved < open && !familiarity(state, id).locked ? `<button class="button primary full" data-action="quiz" data-id="${id}">再答一題</button><button class="button outline full" data-action="dismiss">先到這裡</button>` : '<button class="button primary full" data-action="dismiss">收好筆記</button>'}`;
  else if (stage === 'wrong') body = `<p class="verdict wrong">這題答錯了，再讀一次筆記</p><p class="question">${question}</p>${notesMarkup(id, mark)}<button class="button primary full" id="quiz-next" data-action="quiz-next" disabled>讀 10 秒</button><p class="quiz-note">等一下會換一題。再答錯，就要先拍一張新照片。</p>`;
  else body = `<p class="verdict wrong">兩題都答錯了</p><p class="question">${question}</p>${notesMarkup(id, mark)}<p class="species-fact">再去觀察一次吧。拍到一張${name}的新照片，就能繼續答題。</p><button class="button primary full" data-action="photograph" data-id="${id}">${icon('camera')} 去拍${name}</button>`;
  const kept = quiz; openModal(`${name}的觀察筆記`, body, 'quiz'); quiz = kept; refreshQuiz();
}
function refreshQuiz() { const button = select('quiz-next'); if (!quiz || quiz.stage !== 'wrong' || !button) return; const left = Math.ceil((quiz.until - Date.now()) / 1000); button.disabled = left > 0; const text = left > 0 ? `讀 ${left} 秒` : '換一題'; if (button.textContent !== text) button.textContent = text; }
function answerQuiz(choice) {
  if (quiz?.stage !== 'ask') return; const { id, index } = quiz, before = familiarity(state, id).done, result = answerQuestion(state, id, index, choice === 0); if (!result) return;
  if (result.right) { quiz.stage = 'right'; const after = familiarity(state, id).done; if (after > before) celebrate(`更認識${getAnimal(id).name}了`, `經驗 +${result.xp} · 全島生命力 ${collectionMultiplier(state)}%`, 'book'); else toast(`答對了，經驗 +${result.xp}`, 'book', 2200); announcePromotion(result.promotion); track({ type: 'quiz', animal: id }); }
  else { quiz.stage = result.locked ? 'locked' : 'wrong'; quiz.until = Date.now() + READ_MS; }
  renderQuiz(); renderPanel(); refreshStats(); save();
}

// Tell the missions about something the player did.
function track(event) { for (const mission of recordEvent(state, event)) celebrate('任務完成', missionCopy(state, mission).title, 'flag'); }
// The last home is back: say so once.
function finish() {
  if (state.finished || activeModal || tab !== 'home' || celebrating || nextHabitat(state)) return; state.finished = true; const days = Math.max(1, Math.ceil((Date.now() - firstRestored(state)) / 86_400_000));
  openModal('雲霧都散了', `<div class="finale-faces">${HABITATS.map(({ animal }) => portrait('animal', animal)).join('')}</div><p class="species-fact">${days} 天裡，你把牠們的家一個個找了回來，拍下 ${Object.keys(state.photos).length} 種行為。謝謝你，調查員。</p><p class="species-fact">島還會繼續長大。現在可以用生命力長出年輪，每一圈都讓整座島更有活力。</p><button class="button primary full" data-action="dismiss">繼續在島上散步</button>`, 'finale'); save();
}
const openSettings = () => openModal('遊戲設定', `${cloudRow(cloud)}<div class="settings-row"><div><strong>自然聲景</strong><small>開啟風聲與鳥鳴</small></div><button class="switch" role="switch" aria-checked="${state.settings.sound}" aria-label="自然聲景" data-action="sound"></button></div>
    <div class="settings-row"><div><strong>減少動態</strong><small>省略雲霧散開的動畫，放慢海浪和草木</small></div><button class="switch" role="switch" aria-checked="${state.settings.reducedMotion}" aria-label="減少動態" data-action="reduce"></button></div>
    <p class="panel-hint">島嶼會自動存檔。離開時生命力以 ${OFFLINE_PERCENT}% 的速度累積，最多 8 小時。</p><div class="settings-actions"><button class="button outline" data-action="export">${icon('download')} 匯出進度</button><button class="button outline" data-action="import">${icon('book')} 匯入進度</button></div><button class="reset-link" data-action="confirm-reset">重新開始遊戲</button>`, 'settings');
function markRead(key) { if (!state.unreadPhotos.includes(key)) return; state.unreadPhotos = state.unreadPhotos.filter(id => id !== key); app.querySelector(`.photo-card[data-id="${key.replace('pair:', '')}"] .pending-dot`)?.remove(); refreshStats(); save(); }
const ELSEWHERE = '<p class="hint-box">這張照片的圖片留在拍下它的那台裝置上。</p>';
function showPhoto(key) {
  const photo = state.photos[key]; if (!photo) return; markRead(key); const { title, note } = behaviorOf(photo);
  openModal(`${getAnimal(photo.animal).name} · ${title}`, `<div class="instant-paper photo-print">${paper(pictureOf(key, photo), `${getAnimal(photo.animal).name} ${title}`, 'photo-large')}<div class="paper-caption photo-detail">${starsMarkup(photo.stars)}<span>${dateString(photo.takenAt)}${photo.phase ? ` · ${timeModes[photo.phase][1]}` : ''}</span></div></div><div class="photo-note"><p>${note}</p></div>${photo.stars < 3 ? `<button class="button outline full" data-action="photograph" data-id="${photo.animal}">${icon('camera')} 再拍一張更好的</button>` : ''}${pictureOf(key, photo) ? `<button class="button primary full" data-action="download-photo" data-id="${key}">${icon('download')} 下載照片</button>` : ELSEWHERE}`);
}
function showPair(id) { const pair = state.pairs[id]; if (!pair) return; markRead(`pair:${id}`); const names = pair.animals.map(animal => getAnimal(animal).name).join('和'); openModal(names, `<div class="instant-paper photo-print">${paper(pictureOf(`pair:${id}`, pair), names, 'photo-large')}<div class="paper-caption photo-detail"><strong>同框照</strong><span>${dateString(pair.takenAt)}</span></div></div>${pictureOf(`pair:${id}`, pair) ? `<button class="button primary full" data-action="download-pair" data-id="${id}">${icon('download')} 下載照片</button>` : ELSEWHERE}`); }

// ------------------------------------------------------------ 全島地圖
function openMap() {
  if (!restoredCount(state) || activeModal) return; if (tab !== 'home') setTab('home'); closeSheet(); mapOpen = true; const root = select('island-map'), back = new Set(HABITATS.filter(({ id }) => state.habitats[id]).map(({ id }) => id)), next = nextHabitat(state);
  const shown = [...HABITATS.filter(({ id }) => back.has(id)), ...next ? [next.habitat] : []];
  root.innerHTML = `<header><div><p class="eyebrow">點一個地方就能過去</p><h2>全島</h2></div><button class="icon-button" data-action="close-map" aria-label="關閉地圖">${icon('close')}</button></header><div class="map-frame"><div class="map-paper" style="--paper:${PAPER}"><canvas></canvas><i class="map-here"></i>${shown.map(area => { const waiting = !back.has(area.id); return `<button class="map-pin ${waiting ? 'next' : ''}" data-action="${waiting ? 'choice' : 'map-go'}" data-id="${area.id}">${waiting ? sticker('sparkle') : portrait('animal', area.animal)}<span>${waiting ? '下一個家' : area.name}</span></button>`; }).join('')}</div></div>`;
  root.hidden = false; app.classList.add('map-open'); select('swipe-hint').hidden = true; drawMap(root.querySelector('canvas'), back); const paper = root.querySelector('.map-paper').getBoundingClientRect(), places = spread(shown.map(({ id }) => pinOf(id)), paper.width, paper.height, paper.height > 480 ? [74, 56] : [44, 40]); root.querySelectorAll('.map-pin').forEach((node, i) => { node.style.left = `${places[i].u}%`; node.style.top = `${places[i].v}%`; }); if (scene) { const { u, v } = onPaper(scene.at.x, scene.at.z), here = root.querySelector('.map-here'); here.style.left = `${u}%`; here.style.top = `${v}%`; } refreshStats();
}
function closeMap() { if (!mapOpen) return; mapOpen = false; select('island-map').hidden = true; select('island-map').replaceChildren(); app.classList.remove('map-open'); refreshStats(); }

// ------------------------------------------------------------ 種樹引鳥
let lastFeather = null; const waiting = new Map();
function noteWithLink(text, symbol, action, id, duration) { const note = toast(text, symbol, duration), link = document.createElement('button'); link.className = 'discovery-link'; Object.assign(link.dataset, { action, id }); link.innerHTML = `去看看 ${icon('arrow')}`; note.append(link); }
function checkTrees(now) {
  const feather = featherNow(state), mark = feather ? `${feather.home}:${feather.bird}` : ''; if (mark !== lastFeather) { scene?.syncTrees(); if (mark && lastFeather !== null && state.feathers.length) noteWithLink(`有一根羽毛落在${getHabitat(feather.home).name}。`, 'leaf', 'find-feather', mark, 8000); lastFeather = mark; }
  for (const { key, home, bird } of ripeTrees(state, now)) {
    if (!waiting.has(key)) { waiting.set(key, now); noteWithLink(`${getHabitat(home).name}的${getPlant(BIRDS[bird].plant).name}長好了，遠處有鳥叫聲。`, 'leaf', 'watch-tree', key, 9000); }
    else if (now - waiting.get(key) > WAIT_MS && !activeModal && !mapOpen && ['home', 'photo'].includes(tab)) bringBirds(key);
  }
}
function pickFeather() {
  const feather = featherNow(state); if (!feather) return; takeFeather(state, feather.bird); const { bird, home } = feather, { plant, feather: look, gap, why } = BIRDS[bird], { minutes } = treeQuote(state, home, bird), name = getAnimal(bird).name, tree = getPlant(plant); closeSheet(); refreshStats(); save();
  openModal('撿到一根羽毛', `<div class="feather-find">${featherSvg(bird)}<p>${look}牠從這裡飛過，卻沒有停下來：${gap}。</p></div><div class="tree-find">${portrait('plant', tree.id)}<p><strong>${tree.name}</strong>${why}</p></div><p class="trait">${sticker('leaf')}<span>大約 ${timeLeft(minutes * 60_000)}長大，${name}就會飛來。這個家的生命力也會 +${TREE_BONUS}%。</span></p>
    <button class="button primary full plant" data-action="plant-tree" data-id="${home}:${bird}"><span>在${getHabitat(home).name}種下${tree.name}</span><strong></strong></button><p class="quiz-note short" hidden></p>`, 'feather'); refreshTrees();
}
function plantHere(key) {
  const [home, bird] = key.split(':'), planted = plantTree(state, home, bird); if (!planted) return; const name = getPlant(BIRDS[bird].plant).name; if (activeModal) closeModal(); if (tab !== 'home') setTab('home'); closeSheet(); scene?.focusTree(key, 1.5); setTimeout(() => scene?.syncTrees(), 650);
  toast(`${name}種下了，大約 ${timeLeft(planted.minutes * 60_000)}會長大。`, 'leaf', 4200); track({ type: 'tree', area: home, animal: bird }); refreshStats(); save();
}
function watchTree(key) { select('toast-root').replaceChildren(); if (activeModal) closeModal(); closeMap(); if (tab !== 'home') setTab('home'); closeSheet(); scene?.focusTree(key); if (state.trees[key] && !state.trees[key].arrived && Date.now() >= state.trees[key].ripeAt) setTimeout(() => bringBirds(key), scene ? 1100 : 0); }
function bringBirds(key) {
  // They come in from outside the picture. With the whole island in view there is no outside, so they wait until the view has moved.
  const ripe = state.trees[key]; if (!ripe || ripe.arrived) return; const starts = scene?.entrance(key, comingTo(state, key.split(':')[1])); if (scene && !starts) return;
  const result = welcome(state, key); if (!result) return; waiting.delete(key); const { bird, home, before, count, xp, promotion } = result, name = getAnimal(bird).name;
  const tell = () => celebrate(before ? `又來了一隻${name}` : `${name}飛來了`, `${before ? `島上有 ${count} 隻了` : BIRDS[bird].come} · 經驗 +${xp}`, 'feather'); if (scene) scene.welcome(result, starts, tell); else tell(); announcePromotion(promotion); if (['manage', 'guide'].includes(tab)) renderPanel(); if (sheet?.id === home) renderSheet(); refreshStats(); save();
}
// ------------------------------------------------------------ things that happen
function checkProgress(now = Date.now()) {
  const result = advance(state, now); refreshTime(now); if (!document.hidden) advanceFieldHearts(state, now); if (result.spawned) { scene?.syncLitter(); save(); }
  if (result.bottleArrived) { scene?.syncBottle(); refreshPassageControls(); toast('海上飄來一封瓶中信。', 'letter'); save(); } if (result.passage) { refreshPassageControls(); announcePassage(result.passage); save(); } if (result.printed) printed(result.printed); if (restoredCount(state)) checkTrees(now); return result;
}
function printed({ reward, photo, fresh, kept, gained, pair, xp, term, promotion }) {
  const key = `${photo.animal}:${photo.behavior}`; if (!kept) keepPicture(key, state.photos[key]); if (pair) keepPicture(`pair:${pair.id}`, state.pairs[pair.id]);
  if (fresh) celebrate(`新紀錄：${behaviorOf(photo).title}`, `${'★'.repeat(photo.stars)} · 經驗 +${xp} · 觀察點數 +${formatAmount(reward)}`, 'images'); else if (kept) toast(`相簿裡那張星星比較多，先保留原本的。${reward ? `觀察點數 +${formatAmount(reward)}。` : ''}`, 'images', 3800); else if (gained) celebrate(`進步到 ${photo.stars} 顆星`, `${behaviorOf(photo).title} · 經驗 +${xp}`, 'images'); else toast(reward ? `照片洗好了，觀察點數 +${formatAmount(reward)}。` : '相簿換成這張新照片了。同樣的行為剛拍過，這次沒有點數。', 'images', 3000);
  if (pair) celebrate('拍到同框照', pair.animals.map(id => getAnimal(id).name).join('和'), 'camera'); if (term) celebrate(`${term.name}調查完成`, `經驗 +${term.xp} · 觀察點數 +${formatAmount(term.hearts)}`, 'sparkle'); announcePromotion(promotion);
  track({ type: 'photo', animal: photo.animal, behavior: photo.behavior, framed: photo.framed, stars: photo.stars, phase: photo.phase, pair }); if (tab === 'album') renderPanel(); if (tab === 'photo') renderCamera(); save();
}
function restoreArea(id) {
  const area = restoreHabitat(state, id); if (!area) return; closeModal(); const animal = getAnimal(area.animal), calm = state.settings.reducedMotion || !scene; setTab('home'); scene?.sync({ raised: area.id }); scene?.focusArea(area.id); refillMissions(state); refreshStats(); save();
  setTimeout(() => { if (activeModal || tab !== 'home') return; openModal('新朋友來了', `${portrait('animal', animal.id, 'hero-portrait')}<p class="arrival-name">${animal.name}<small>${animal.designation}</small></p><p class="species-fact">${animal.fact}</p><button class="button primary full" data-action="show-arrival" data-id="${animal.id}:0">去看看牠 ${icon('arrow')}</button>`, 'arrival'); }, calm ? 200 : 4600);
}
function announcePlant(plant) { const note = toast(`新植物 · ${plant.name}。${plant.fact.split('。')[0]}。`, 'leaf', 6500), link = document.createElement('button'); link.className = 'discovery-link'; Object.assign(link.dataset, { action: 'species', id: plant.id, kind: 'plant' }); link.innerHTML = `看圖鑑 ${icon('arrow')}`; note.append(link); }
function careFor(id, type, continuous = false) {
  const before = plantDiscoveries(state), result = upgrade(state, id, type); if (!result) return false; const area = getHabitat(id), land = type === 'habitat', animal = getAnimal(area.animal); scene?.sync();
  for (const mark of result.milestones) {
    if (land) { const stage = HABITAT_MILESTONES.indexOf(mark), plant = getPlant(area.plants[terrainStage(result.to)]); if (stage < 3) { scene?.focusLandmark(id); celebrate(`${area.name}長出${area.landmarks[stage]}`, '這裡的生命力大幅提高', 'mountain'); if (plant && !before.has(plant.id)) announcePlant(plant); } else celebrate(`${area.name} Lv.${mark}`, '這裡的生命力又多了一大截', 'mountain'); }
    else if (ANIMAL_MILESTONES.indexOf(mark) < 4) { const count = residentCount(result.to); scene?.focusResident(`${animal.id}:${count - 1}`); celebrate(`第 ${count} 隻${animal.name}來了`, '這裡的生命力和觀察點數都變多了', 'paw'); } else celebrate(`和${animal.name}更熟了`, '收愛心得到更多觀察點數', 'heart');
  }
  if (result.grown) toast(`${area.name}又長出一些新的草木`, 'leaf', 2600);
  if (land) track({ type: 'upgrade', area: id, level: result.to });
  if (continuous) for (const card of app.querySelectorAll(`[data-area="${id}"]`)) card.querySelector(`.care[data-type="${type}"]`).parentElement.querySelector('.level').textContent = `Lv.${result.to}`; else { renderPanel(); renderSheet(); } refreshStats(); save(); return true;
}
function shoot() {
  if (state.printing) return; const frame = scene?.capture(); if (!frame) { toast('取景框裡還沒有動物，按「找動物」帶你過去。', 'camera'); return; } if (frame.framing === 'tiny') { toast(`離${getAnimal(frame.subject.id).name}太遠了，先靠近一點再拍。`, 'camera'); return; } if (frame.framing === 'under') { toast(`${getAnimal(frame.subject.id).name}在水裡，等牠浮上來再拍。`, 'camera'); return; }
  if (!schedulePhoto(state, frame.subject.id, frame.subject.behavior.key, frame.image, Date.now(), frame.framing, { companion: frame.companion?.id })) return;
  if (!state.settings.reducedMotion) { const flash = document.createElement('div'); flash.className = 'photo-flash'; app.append(flash); setTimeout(() => flash.remove(), 320); } renderCamera(); refreshStats(); save();
}
function refreshPassageControls() { select('locate-bottle').hidden = tab !== 'home' || !state.bottle; select('migration-status').hidden = tab !== 'home' || !state.migration; if (!state.bottle) select('bottle-pin').hidden = true; }
function readBottle() { if (!state.bottle) return; const reward = migrationReward(state); openModal('海上的瓶中信', `<p class="species-fact">春天回暖，紫斑蝶會離開南部的越冬山谷，沿著島嶼往北遷移。邀請牠們飛越你的島。</p><div class="passage-reward"><span>${icon('leaf')} +${formatAmount(reward.energy)}</span><span>${icon('heart')} +${formatAmount(reward.hearts)}</span></div><button class="button primary full" data-action="invite-migration">${icon('butterfly')} 邀請紫斑蝶</button>`, 'bottle'); }
function startPassage() { if (!inviteMigration(state)) return; closeModal(); setTab('home'); scene?.syncBottle(); scene?.focusArea('fern-ridge'); refreshPassageControls(); save(); }
const announcePassage = reward => toast(`紫斑蝶已飛越島嶼。生命力 +${formatAmount(reward.energy)}，觀察點數 +${formatAmount(reward.hearts)}。`, 'butterfly', 6200);
function gainAt(className, left, top, html, life) { const gain = document.createElement('span'); gain.className = className; gain.style.left = left; gain.style.top = top; gain.innerHTML = html; select('world').append(gain); setTimeout(() => gain.remove(), life); }
function removeLitter(id) {
  const item = state.litter.find(litter => litter.id === id), reward = clearLitter(state, id); if (!reward) return; const pin = litterPins.get(id), at = pin && !pin.hidden && !pin.covered ? [`${pin.at.x}px`, `${pin.at.y}px`] : null; pin?.remove(); litterPins.delete(id);
  const screen = scene?.clearLitterEffect(id), [left, top] = at ?? (screen?.visible ? [`${screen.x}px`, `${screen.y}px`] : []); if (left) gainAt('litter-gain', left, top, `清理${getLitter(item.style).name} <strong>+${formatAmount(reward)}</strong>`, 1450); track({ type: 'litter' }); cloud?.gained(); refreshStats(); save();
}
function collectHeart(key) { const reward = collectFieldHeart(state, key); if (!reward) return; track({ type: 'hearts' }); cloud?.gained(); const pin = heartPins.get(key); if (pin) { pin.hidden = true; gainAt('heart-gain', `${pin.at.x}px`, `${pin.at.y}px`, `+${formatAmount(reward)}`, 1000); } refreshStats(); save(); }
const download = (url, filename) => { const link = document.createElement('a'); link.href = url; link.download = filename; link.click(); };
// The new save is written before anything of the old one goes.
async function replaceSave(replacement) {
  const images = new Map(); if (replacement) { for (const [key, photo] of Object.entries(replacement.photos)) if (photo.image) images.set(key, photo.image); for (const pair of Object.values(replacement.pairs)) if (pair.image) images.set(`pair:${pair.id}`, pair.image); }
  const write = () => localStorage.setItem(SAVE_KEY, serialize(replacement, pictures.kept ? null : key => images.get(key)));
  if (replacement) { try { write(); } catch { openModal('沒有匯入', '<p class="species-fact">這台裝置的儲存空間不夠，放不下這份備份。原本的島還在。</p><button class="button primary full" data-action="settings">返回</button>', 'import'); return; } cloud?.replaced(); }
  replacingStorage = true; await pictures.clear(); if (!replacement) localStorage.removeItem(SAVE_KEY);
  else { for (const [key, image] of images) pictures.set(key, image); await pictures.write(() => {}); if (!pictures.kept) try { write(); } catch { /* the island is in, without its pictures */ } } location.reload();
}
// The island from the cloud. Pictures stay where they were taken: those that still belong to a photo in it are kept.
async function adoptSave(next, done) {
  if (!next) { replacingStorage = true; await pictures.clear(); localStorage.removeItem(SAVE_KEY); done(); location.reload(); return; }
  next.settings = { ...state.settings }; localStorage.setItem(SAVE_KEY, serialize(next)); replacingStorage = true; done();
  for (const [key, photo] of Object.entries(state.photos)) if (next.photos[key]?.takenAt !== photo.takenAt) await pictures.drop(key); for (const [id, pair] of Object.entries(state.pairs)) if (next.pairs[id]?.takenAt !== pair.takenAt) await pictures.drop(`pair:${id}`);
  try { sessionStorage.setItem('taiwan-life-moved', '1'); } catch { /* only a message */ } location.reload();
}
// The address is new each time, or the service worker would answer with the page it keeps.
// Loads the page again when another version is online than the one running here, and comes back to the sign-in window. Not twice in a minute, and never when the island could not be saved.
const RENEWED_KEY = 'taiwan-life-renewed';
async function renewPage(anyway) {
  if (Date.now() - Number(sessionStorage.getItem(RENEWED_KEY) ?? 0) < 60_000) return false;
  const page = await fetch(`${location.pathname}?fresh=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) }); if (!page.ok) return false;
  if (!anyway && (await page.text()).includes(new URL(import.meta.url).pathname.split('/').pop())) return false;
  if (replacingStorage) return false; if (!elsewhere()) { save(); if (!saving) return false; }
  sessionStorage.setItem(RENEWED_KEY, Date.now()); sessionStorage.setItem('taiwan-life-signing-in', '1'); location.reload(); return true;
}
const cloud = cloudPossible() ? new CloudSave({ state, adopt: adoptSave, keep: save, holds: () => !elsewhere(), changed: () => { if (activeModal === 'cloud') showCloud(); else if (activeModal === 'settings') refocused(openSettings); select('cloud-said').textContent = ['cloud', 'settings'].includes(activeModal) ? cloudStatus(cloud) : ''; }, tell: words => toast(words, 'cloud', 7000), renew: renewPage }) : null;
let asked = null; // The question comes up by itself once; after that it waits in the settings.
// Draws a window again without taking a keyboard or a screen reader back to its beginning.
function refocused(draw) { const { action, id } = document.activeElement?.dataset ?? {}; draw(); if (action) select('modal-root').querySelector(`[data-action="${action}"]${id ? `[data-id="${id}"]` : ''}:not([disabled])`)?.focus({ preventScroll: true }); }
const showCloud = () => refocused(() => openModal(cloud.choice ? '接著玩哪一座島？' : '雲端存檔', cloudPanel(cloud, restoredCount(state)), 'cloud'));
async function clearAndLeave() { openModal('登出', leavePanel('', true), 'cloud-leave'); if (!await cloud.signOutAndClear() && activeModal === 'cloud-leave') { if (cloud.choice) openCloud(); else openModal('登出', leavePanel('還沒登出，也還沒清除：最後的進度存不到雲端。請連上網路再試一次。'), 'cloud-leave'); } }
function openCloud() { cloud.problem = ''; showCloud(); if (!cloud.ready) cloud.load(true).catch(() => {}); }
// The camera, already following one animal of this kind when there is one to follow.
function photograph(id) { if (activeModal) closeModal(); closeMap(); if (tab !== 'photo') setTab('photo'); const key = scene?.nearestSubject(id); if (key) scene.follow(key); }

const actions = {
  restore: restoreArea, choice: openChoice, care: (id, button) => careFor(id, button.dataset.type),
  claim: id => {
    const result = claimMission(state, id); if (!result) return; openMission = null; celebrate(result.daily ? '今天的調查做完了' : '領到獎勵', `經驗 +${result.xp} · 觀察點數 +${formatAmount(result.hearts)}`, 'heart');
    if (result.stamp) celebrate(result.stamp.gift ? '觀察日誌蓋滿了' : '觀察日誌蓋了一格', result.stamp.gift ? `觀察點數 +${formatAmount(result.stamp.gift)}` : `${result.stamp.stamps} / ${JOURNAL_GOAL}`, 'leaf'); announcePromotion(result.promotion); if (tab === 'missions') renderPanel(); refreshStats(); save();
  },
  mission: id => { openMission = openMission === id ? null : id; refreshStats(); }, 'swap-mission': id => { if (swapMission(state, id)) { openMission = null; refreshStats(); save(); } },
  'mission-go': id => {
    const mission = state.missions.find(item => item.id === id); if (!mission) return; const { go } = missionCopy(state, mission); openMission = null; if (go.tab === 'photo') { if (go.animal) photograph(go.animal); else setTab('photo'); return; } if (tab !== go.tab) setTab(go.tab);
    if (go.tab === 'manage') app.querySelector(`#panel [data-area="${go.area}"]`)?.scrollIntoView({ block: 'center' }); if (go.tab === 'guide') openSpecies('animal', go.animal);
    if (go.tab === 'home' && mission.type === 'litter' && state.litter.length) scene?.focusLitter(state.litter[0].id); else if (go.tab === 'home' && mission.type === 'hearts') { const [key] = Object.entries(state.fieldHearts).sort(([, a], [, b]) => a.opensAt - b.opensAt)[0] ?? []; scene?.accompany(key ?? scene.nearestSubject()); }
  },
  'close-sheet': closeSheet, photograph, 'zoom-in': () => scene?.changeZoom(1.3), 'zoom-out': () => scene?.changeZoom(1 / 1.3), 'follow-first': () => { const key = scene?.nearestSubject(); if (key) scene.follow(key); }, 'follow-next': () => { const key = scene?.nextSubject(); if (key) scene.follow(key); },
  'take-feather': pickFeather, 'find-feather': () => { closeMap(); if (tab !== 'home') setTab('home'); if (scene) scene.focusFeather(); else pickFeather(); }, 'plant-tree': plantHere, 'watch-tree': watchTree, 'focus-tree': watchTree, 'plant-here': id => { setTab('home'); scene?.focusArea(id); openSheet(id); }, tree: key => openSheet(key.split(':')[0]),
  'find-bird': id => photograph(id), 'term-go': () => { const term = termSurvey(state); if (term.known) photograph(term.animal); else setTab('photo'); },
  'grow-ring': () => { if (!growRing(state)) return; celebrate(`島嶼長出第 ${state.rings} 圈年輪`, `全島生命力 ${collectionMultiplier(state)}%`, 'sparkle'); renderPanel(); refreshStats(); save(); },
  quiz: id => startQuiz(id, quiz?.index ?? null), 'quiz-next': () => { if (quiz?.stage === 'wrong' && Date.now() >= quiz.until) startQuiz(quiz.id, quiz.index); }, answer: id => answerQuiz(Number(id)),
  'guide-mode': id => { guideMode = id; renderPanel(false); }, 'focus-area': id => { setTab('home'); scene?.focusArea(id); }, 'open-map': openMap, 'close-map': closeMap, 'map-go': id => { closeMap(); scene?.focusArea(id); openSheet(id); },
  'locate-bottle': () => scene ? scene.focusBottle() : readBottle(), 'read-bottle': readBottle, 'invite-migration': startPassage, species: (id, el) => openSpecies(el.dataset.kind, id), 'show-arrival': key => { closeModal(); if (tab !== 'home') setTab('home'); scene?.accompany(key); },
  'collect-heart': collectHeart, shoot, 'clear-litter': removeLitter, 'show-photo': showPhoto, 'show-pair': showPair, 'download-photo': key => { const photo = state.photos[key]; if (photo) download(pictureOf(key, photo), `咱的島嶼-${getAnimal(photo.animal).name}-${photo.takenAt}.jpg`); }, 'download-pair': id => { const pair = state.pairs[id]; if (pair) download(pictureOf(`pair:${id}`, pair), `咱的島嶼-同框照-${pair.takenAt}.jpg`); },
  settings: openSettings, dismiss: closeModal, reduce: () => { state.settings.reducedMotion = !state.settings.reducedMotion; save(); openSettings(); }, sound: async () => { if (state.settings.sound) { state.settings.sound = false; await audio.stop(); } else state.settings.sound = await audio.start(); save(); openSettings(); },
  export: () => { save(); const url = URL.createObjectURL(new Blob([serialize(state, pictureOf0)], { type: 'application/json' })); download(url, 'taiwan-life-backup-v2.json'); setTimeout(() => URL.revokeObjectURL(url), 3000); }, import: () => select('backup-file').click(), 'confirm-import': () => { if (pendingImport) return replaceSave(pendingImport); },
  cloud: openCloud, 'cloud-sign-in': () => cloud.signIn(), 'cloud-now': () => cloud.now(), 'cloud-pick': id => openModal(sureTitle(id), surePanel(cloud.choice, id), 'cloud-sure'), 'cloud-choose': side => { activeModal = 'cloud'; return cloud.choose(side); }, 'cloud-leave': () => openModal('登出', leavePanel(), 'cloud-leave'), 'cloud-leave-keep': async () => { await cloud.signOut(); openCloud(); }, 'cloud-leave-clear': clearAndLeave,
  'cloud-confirm-erase': () => openModal('刪除雲端資料？', erasePanel, 'cloud-erase'), 'cloud-erase': async () => { activeModal = 'cloud'; if (await cloud.erase()) toast('雲端資料已經刪除。', 'check'); else if (activeModal !== 'cloud') toast(cloud.problem, 'info', 6000); },
  'confirm-reset': () => openModal('重新開始？', `<p class="species-fact">清除這台裝置上的島嶼進度和相簿，從第一個棲地重新開始。${cloud?.linked ? '雲端的存檔也會跟著從頭開始。' : ''}</p><div class="settings-actions"><button class="button outline" data-action="settings">保留進度</button><button class="button primary" data-action="reset">重新開始</button></div>`, 'reset'), reset: () => { cloud?.restart(); replaceSave(null); },
};

// ------------------------------------------------------------ input
function stopUpgradeHold() { if (!upgradeHold) return; const hold = upgradeHold; upgradeHold = null; clearTimeout(hold.timer); if (hold.button.hasPointerCapture(hold.pointer)) hold.button.releasePointerCapture(hold.pointer); if (hold.repeated) { ignoredUpgradeClickUntil = performance.now() + 350; renderPanel(); renderSheet(); refreshStats(); } }
function repeatUpgrade(hold) { if (upgradeHold !== hold) return; if (!hold.button.isConnected || hold.button.disabled) { stopUpgradeHold(); return; } hold.repeated = true; checkProgress(); careFor(hold.id, hold.type, true); hold.timer = setTimeout(() => repeatUpgrade(hold), 145); }
app.addEventListener('pointerdown', event => { const button = event.target.closest('[data-hold-upgrade]'); if (!button || button.disabled || event.button !== 0 || !event.isPrimary) return; stopUpgradeHold(); ignoredUpgradeClickUntil = 0; const hold = { pointer: event.pointerId, button, x: event.clientX, y: event.clientY, id: button.dataset.id, type: button.dataset.type, repeated: false }; upgradeHold = hold; button.setPointerCapture(event.pointerId); hold.timer = setTimeout(() => repeatUpgrade(hold), 370); });
window.addEventListener('pointermove', event => { const hold = upgradeHold; if (hold?.pointer === event.pointerId && Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > 15) stopUpgradeHold(); });
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) window.addEventListener(type, event => { if (upgradeHold?.pointer === event.pointerId) stopUpgradeHold(); });
window.addEventListener('blur', stopUpgradeHold); app.addEventListener('contextmenu', event => { if (event.target.closest('[data-hold-upgrade]')) event.preventDefault(); });
app.addEventListener('click', async event => {
  const button = event.target.closest('button'); if (event.target.classList.contains('scrim')) closeModal(); if (!button || button.disabled) return; if (button.hasAttribute('data-hold-upgrade') && event.detail && performance.now() < ignoredUpgradeClickUntil) return;
  if (button.dataset.tab) { if (activeModal) closeModal(); setTab(button.dataset.tab); return; } const action = actions[button.dataset.action]; if (!action) return;
  try { checkProgress(); await action(button.dataset.id, button); } catch (error) { console.warn(error); toast('這個動作暫時無法完成，請再試一次。', 'info'); }
});
select('backup-file').addEventListener('change', async event => {
  const file = event.target.files[0]; event.target.value = ''; if (!file) return;
  try { if (file.size > 30_000_000) throw new Error('File too large'); const raw = JSON.parse(await file.text()); if (raw.version !== 2 || typeof raw.energy !== 'string' || !raw.habitats) throw new Error('Unsupported save'); pendingImport = restoreSave(raw); openModal('匯入小島進度？', `<p class="species-fact">匯入會取代這台裝置上的遊戲進度。${cloud?.linked ? '你已經登入，雲端的存檔也會跟著換成匯入的進度。' : ''}</p><div class="settings-actions"><button class="button outline" data-action="settings">返回</button><button class="button primary" data-action="confirm-import">確認匯入</button></div>`, 'import'); } catch { toast('請選擇《咱的島嶼》匯出的備份。', 'info'); }
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') { if (activeModal) closeModal(); else if (mapOpen) closeMap(); else if (sheet) closeSheet(); else if (tab !== 'home') setTab('home'); } if (event.key !== 'Tab' || !activeModal) return;
  const modal = select('modal-root').querySelector('.modal'), controls = [...modal.querySelectorAll('button:not([disabled]), a[href]')], first = controls[0], last = controls.at(-1); if (event.shiftKey && [modal, first].includes(document.activeElement)) { event.preventDefault(); last?.focus(); } if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
});

// A finger that comes down on a marker and moves on is after the map, not the marker.
select('world').addEventListener('pointerdown', event => {
  if (!scene || event.target === scene.canvas || !event.target.closest('button') || event.button !== 0) return; const from = { x: event.clientX, y: event.clientY }, id = event.pointerId;
  const move = e => { if (e.pointerId === id && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 8) { stop(e, true); scene.grab(e, from); } }, stop = (e, taken) => { if (e.pointerId !== id && !taken) return; window.removeEventListener('pointermove', move); for (const type of ['pointerup', 'pointercancel']) window.removeEventListener(type, stop); }; window.addEventListener('pointermove', move); for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, stop);
});
// ------------------------------------------------------------ markers on the island
// Markers move with the island in every frame, each on a layer of its own, so they never lag behind it or shimmer. Icons slide out
// over the edge of the screen; labels stop there. Where the cards are, both fade.
function placeMarker(id, point, icon = false) {
  const node = typeof id === 'string' ? select(id) : id, away = !(icon ? point?.near : point?.visible) || tab === 'photo' || mapOpen; if (node.hidden !== away) node.hidden = away; if (away) return node;
  const covered = point.y < Math.max(barHeight(), insets.top) + 34 || point.y > window.innerHeight - insets.bottom + 30; if (node.covered !== covered) { node.covered = covered; node.classList.toggle('covered', covered); }
  let { x } = point; if (!icon) { if (!node.half || node.half.for !== node.textContent) node.half = { for: node.textContent, px: node.offsetWidth / 2 + 6 }; const { px } = node.half; x = Math.min(window.innerWidth - px, Math.max(px, x)); } node.at = { x, y: point.y }; node.style.translate = `${x.toFixed(2)}px ${point.y.toFixed(2)}px`; return node;
}
function placeMarkers(pins, positions, action, className, content) {
  const icon = pins === heartPins || pins === litterPins;
  const current = new Set(); for (const item of positions) { current.add(item.id); let node = pins.get(item.id); if (!node && tab !== 'photo' && (icon ? item.point?.near : item.point?.visible)) { node = document.createElement('button'); node.className = className; node.dataset.action = action; node.dataset.id = item.id; const { html, label } = content(item); node.innerHTML = html; if (label) node.setAttribute('aria-label', label); select('world').append(node); pins.set(item.id, node); } if (node) placeMarker(node, item.point, icon); }
  for (const [id, node] of pins) if (!current.has(id)) { node.remove(); pins.delete(id); }
}
let ticks = 0, hinted = null;
// Until the first swipe, a line at the bottom says how to get around.
function swipeHint(at) { const hint = select('swipe-hint'); if (state.swiped || restoredCount(state) < 2 || tab !== 'home' || activeModal || mapOpen || sheet) { hint.hidden = true; return; } hinted ??= at.x; hint.hidden = !select('coach').hidden; if (Math.abs(at.x - hinted) > 14 && scene.along) { state.swiped = true; hint.hidden = true; } }
const loadingWords = [[.3, '動物正在趕來'], [.5, '整理地圖'], [.68, '種下草木'], [.86, '把水放進溪裡'], [.95, '請雲飄過來'], [1.1, '動物醒來了']];
function loading(share) { const cover = select('loading'); if (!cover) return; cover.classList.add('counting'); cover.querySelector('b').style.width = `${Math.round(share * 100)}%`; cover.querySelector('p').textContent = loadingWords.find(([to]) => share < to)[1]; }
const callbacks = {
  onLitter: removeLitter, onBottle: readBottle, onFollow: renderCamera, onFramedWildlife: refreshCameraActivity, onView: swipeHint,
  onPhotoFrameSize: ({ width, height }) => { const camera = select('camera'); camera.style.setProperty('--photo-frame-width', `${width}px`); camera.style.setProperty('--photo-frame-height', `${height}px`); },
  onChoicePositions: items => { placeMarkers(choicePins, items, 'choice', 'choice-pin', ({ id }) => { const animal = getAnimal(getHabitat(id).animal); return { html: `<span>找回${animal.name}</span>`, label: `找回${animal.name}的家` }; }); const ready = nextHabitat(state)?.canRestore; for (const pin of choicePins.values()) pin.classList.toggle('ready', !!ready); },
  onAnimal: (id, behavior, key) => { const c = scene.crowd.byKey(key), area = getAnimalHabitat(id); openSheet(area?.id ?? null, behavior, id, c?.guest ? getHabitat(c.place.id).name : null); },
  onGround: id => { if (id && state.habitats[id]) { openSheet(id); return; } const next = nextHabitat(state); if (id && next?.habitat.id === id && state.tutorial >= TUTORIAL_LENGTH) { openChoice(id); return; } closeSheet(); },
  onLitterPositions: items => placeMarkers(litterPins, items, 'clear-litter', 'debris-pin', item => ({ html: sticker('bag'), label: `清理${getLitter(item.style).name}` })), onFeatherPosition: point => placeMarker('feather-pin', point),
  onTreePositions: items => { placeMarkers(treePins, items, 'watch-tree', 'tree-pin', ({ id }) => ({ html: `${sticker('leaf')}<span></span>`, label: getPlant(BIRDS[id.split(':')[1]].plant).name })); const now = Date.now(); for (const { id, share } of items) { const node = treePins.get(id); if (!node || node.hidden) continue; const ripe = share >= 1, text = ripe ? '鳥快來了' : timeLeft(state.trees[id].ripeAt - now), span = node.querySelector('span'); if (span.textContent !== text) span.textContent = text; node.classList.toggle('ripe', ripe); node.dataset.action = ripe ? 'watch-tree' : 'tree'; node.style.setProperty('--grown', `${Math.round(share * 100)}%`); } }, onBottlePosition: point => placeMarker('bottle-pin', point),
  onHeartPositions: items => placeMarkers(heartPins, items, 'collect-heart', 'heart-pin', item => ({ html: sticker('heart'), label: `收下${getAnimal(item.id.split(':')[0]).name}的愛心` })),
  onArrivalPosition: (key, point) => { const marker = placeMarker('arrival-pin', point); if (!marker.hidden && marker.dataset.id !== key) { marker.dataset.id = key; marker.querySelector('span').textContent = `${getAnimal(key.split(':')[0]).name}來了`; } },
};
(async () => {
  loading(.01); await pictures.open(); for (const [key, photo] of Object.entries(state.photos)) keepPicture(key, photo); for (const pair of Object.values(state.pairs)) keepPicture(`pair:${pair.id}`, pair);
  try {
    await loadAnimals(animals, share => loading(share * .3));
    scene = await IslandScene.create(select('world'), state, callbacks, share => loading(.3 + share * .7)); scene.start0(); delete app.dataset.time; refreshTime(); refreshStats(); refreshInsets(true);
  } catch (error) { console.warn('Could not draw the island:', error); const failure = document.createElement('p'); failure.className = 'scene-failure'; failure.textContent = '這個瀏覽器目前無法顯示 3D 場景。請開啟 WebGL，仍可用畫面上的按鈕照顧棲地。'; select('world').append(failure); }
  const cover = select('loading'); cover?.classList.add('gone'); setTimeout(() => cover?.remove(), 700); refreshTime(); setTab('home'); save();
  const offline = returned.energy - (returned.passage?.energy ?? 0n);
  if (state.migrated) { state.migrated = false; openModal('島變大了', '<p class="species-fact">這次更新把臺灣轉成橫的，地圖大了很多，動物也重新畫過。你找回的家、照片和圖鑑都還在。</p><p class="species-fact">生命力改用 a、b、c 計數，數字重新算過；接下來照著順序，一次找回一個新的家。</p><button class="button primary full" data-action="dismiss">去看看新的島</button>', 'welcome'); save(); }
  else if (state.birdNews && BIRD_IDS.some(id => !flockOf(state, id))) openModal('鳥要重新引來了', `<div class="feather-find">${featherSvg('magpie')}<p>鳥不再自己冒出來。先在棲地找到一根羽毛，知道是誰飛過；種下牠要的樹，樹長好了，牠就會從島外飛來。</p></div><p class="species-fact">${BIRD_IDS.some(id => flockOf(state, id)) ? `你拍過照的${BIRD_IDS.filter(id => flockOf(state, id)).map(id => getAnimal(id).name).join('、')}都還在島上，照片和筆記也都在。` : '第一根羽毛已經落在棲地裡了。'}</p><button class="button primary full" data-action="dismiss">知道了</button>`, 'welcome');
  else if (timeAway > 5 * 60_000 && offline > 0n) { const hours = Math.floor(timeAway / 3_600_000), minutes = Math.floor(timeAway / 60_000) % 60; openModal('歡迎回來', `<p class="species-fact">你離開了${hours ? ` ${hours} 小時` : ''}${minutes || !hours ? ` ${minutes} 分鐘` : ''}，島上的動植物都好好的。</p><p class="returned">${sticker('leaf')} 生命力 +${formatAmount(offline)}</p><button class="button primary full" data-action="dismiss">回到島上</button>`, 'welcome'); }
  state.birdNews = false; if (returned.printed) printed(returned.printed); if (returned.passage) announcePassage(returned.passage);
  try { if (sessionStorage.getItem('taiwan-life-moved')) { sessionStorage.removeItem('taiwan-life-moved'); toast('接上雲端的進度了。', 'cloud', 5000); } } catch { /* only a message */ } cloud?.resume();
  try { if (sessionStorage.getItem('taiwan-life-signing-in')) { sessionStorage.removeItem('taiwan-life-signing-in'); if (cloud && !activeModal) openCloud(); } } catch { /* the player opens it again */ }
  setInterval(() => { if (document.hidden || replacingStorage) return; if (elsewhere()) { if (!steppedBack) { steppedBack = true; audio.stop(); toast('遊戲正在另一個分頁進行。點一下，回到這裡繼續玩。', 'info', 3_600_000); } return; } checkProgress(); refreshStats(); if (++ticks % 16 === 0) { save(); cloud?.tick(); if (cloud?.choice && cloud.choice !== asked && !activeModal && !mapOpen && !sheet && tab === 'home' && Date.now() - touchedAt > 4000) { asked = cloud.choice; openCloud(); } } }, 250);
})();
window.addEventListener('resize', () => refreshInsets(true)); window.addEventListener('pagehide', () => { if (!replacingStorage && !elsewhere()) { checkProgress(); save(); } });
// Coming back to this tab: go on from what another one has saved meanwhile, or keep the save from now on.
const comeBack = () => { if (replacingStorage || document.hidden) return false; if (elsewhere() && (held || kept() !== stored)) { replacingStorage = true; location.reload(); return true; } if (!held) { takeOver(); if (held) cloud?.meet(); } return false; };
const kept = () => { try { return localStorage.getItem(SAVE_KEY); } catch { return stored; } };
for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => { touchedAt = Date.now(); comeBack(); }, { capture: true });
window.addEventListener('click', event => { if (replacingStorage) { event.preventDefault(); event.stopImmediatePropagation(); } }, { capture: true });
window.addEventListener('focus', comeBack); window.addEventListener('pageshow', comeBack); window.addEventListener('blur', () => save()); window.addEventListener('online', () => cloud?.again());
document.addEventListener('visibilitychange', () => { if (document.hidden) audio.stop(); if (replacingStorage || comeBack() || elsewhere()) return; if (document.hidden) state.fieldHearts = {}; checkProgress(); refreshStats(); save(); if (document.hidden) cloud?.leaving(); else cloud?.back(); if (!document.hidden && state.settings.sound) audio.start().catch(() => {}); });
if (state.settings.sound) window.addEventListener('pointerdown', () => audio.start().catch(() => {}), { once: true });
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
if (import.meta.env.DEV) window.taiwanLife = { state, cloud, get scene() { return scene; }, save, refresh: refreshStats, check: checkProgress };
