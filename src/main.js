import './style.css';
import { ANIMALS, PLANTS, HABITATS, REGIONS, SPOONBILL_LAGOON, TRAITS, UNSURVEYED, getAnimal, getPlant, getHabitat, getAnimalHabitat, getLitter } from './data.js';
import { formatAmount, formatRate, percentOf } from './amount.js';
import { SAVE_KEY, newGame, restoreSave, serialize, advance, rates, habitatRates, habitatChoices, restoreHabitat, restoredCount, upgradeQuote, upgrade, residentCount, terrainStage, plantDiscoveries, collectionMultiplier, isAnimalUnlocked, schedulePhoto, clearLitter, inviteMigration, migrationReward, advanceFieldHearts, collectFieldHeart, islandTime, islandProgress, rankOf, familiarity, passQuiz, ANIMAL_MILESTONES, HABITAT_MILESTONES, MAX_ANIMAL_LEVEL, MAX_HABITAT_LEVEL, FAMILIARITY_STEPS, FAMILIARITY_BONUS, lagoonOffer, restoreLagoon, inviteSpoonbills, SPOONBILL_BONUS, SPOONBILL_STAY_MS, QUIZ_XP, QUIZ_PERFECT_XP, treeOffer, plantTree } from './game.js';
import { JOURNAL_GOAL, TUTORIAL_LENGTH, claimMission, missionCopy, missionReward, recordEvent, refillMissions, swapMission } from './missions.js';
import { QUIZZES } from './quiz.js';
import { icon, sticker } from './icons.js';
import { IslandScene } from './scene.js';
import { NatureAudio } from './audio.js';
import { ANIMAL_IDS, loadOtherAnimals, preloadAnimalModels } from './glb-animals.js';

const app = document.getElementById('app');
const select = id => document.getElementById(id);
let stored;
try { stored = localStorage.getItem(SAVE_KEY); } catch { /* Storage can be disabled by the browser. */ }
const state = stored ? restoreSave(stored) : newGame();
if (!stored) state.settings.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const timeAway = Date.now() - state.lastTick;
const returned = advance(state);
const audio = new NatureAudio();
let tab = 'home', guideMode = 'animal', scene, sheet = null, quiz = null, framing = null, openMission = null;
let focusBeforeModal = null, activeModal = '', pendingImport = null, saving = true;
let upgradeHold = null, ignoredUpgradeClickUntil = 0;
const timeModes = { day: ['sun', '日間'], dusk: ['sunset', '黃昏'], night: ['moon', '夜間'], dawn: ['sunset', '清晨'] };
const nav = [['missions', 'flag', '任務'], ['manage', 'mountain', '棲地'], ['photo', 'camera', '相機'], ['album', 'images', '相簿'], ['guide', 'book', '圖鑑']];
const heartPins=new Map(), litterPins=new Map(), choicePins=new Map(), placePins=new Map();
const portraits = import.meta.glob('./portraits/*.webp', { eager: true, import: 'default', query: '?url' });
const dateString = value => new Intl.DateTimeFormat('zh-TW', { month: 'long', day: 'numeric' }).format(value);

function portrait(kind, id, className = '') {
  const asset = portraits[`./portraits/${id}.webp`];
  return `<span class="portrait ${className}" aria-hidden="true">${asset ? `<img src="${asset}" alt="" loading="lazy" decoding="async">` : icon(kind === 'plant' ? 'leaf' : 'paw')}</span>`;
}

app.innerHTML = `
  <main id="world" aria-label="臺灣島與周圍海面">
    <button id="bottle-pin" class="litter-pin bottle-pin" data-action="read-bottle" aria-label="打開瓶中信" hidden>${sticker('letter')}<span>打開瓶中信</span></button>
    <button id="lagoon-pin" class="litter-pin lagoon-pin" data-action="invite-spoonbills" disabled hidden>${sticker('bird')}<span></span></button>
    <div id="arrival-pin" class="arrival-pin" aria-hidden="true" hidden>${sticker('sparkle')}<span></span></div>
  </main>
  <header class="topbar">
    <button class="brand" data-tab="home" aria-label="咱的島嶼，回到海島"><span class="brand-mark">${icon('island')}</span><span><strong>咱的島嶼</strong><small>TAIWAN LIFE</small></span></button>
    <div class="wallet" aria-label="島嶼資源">
      <div class="currency" title="照顧棲地、復育新棲地都要用生命力"><span class="currency-icon">${sticker('leaf')}</span><span class="currency-name">生命力</span><strong id="energy">0</strong><span class="currency-rate" id="energy-rate">+0 / 秒</span></div>
      <div class="currency" title="照顧動物要用觀察點數，從愛心、照片和任務得到"><span class="currency-icon">${sticker('heart')}</span><span class="currency-name">觀察點數</span><strong id="hearts">0</strong><span class="currency-rate">照顧動物用</span></div>
    </div>
    <div class="corner"><div id="island-time" class="time-status"></div><button class="tool" data-action="settings" aria-label="遊戲設定" title="遊戲設定">${sticker('settings')}</button></div>
  </header>
  <section id="tracker" class="tracker glass" aria-label="調查進度" hidden></section>
  <aside class="tools" aria-label="移動視角">
    <button class="tool labelled" data-action="overview">${sticker('compass')}<span>全島</span></button>
    <button id="lagoon-tool" class="tool labelled lagoon-tool" data-action="go-lagoon" hidden>${sticker('bird')}<span>潟湖</span></button>
    <button id="locate-bottle" class="tool labelled bottle-tool" data-action="locate-bottle" hidden>${sticker('letter')}<span>瓶中信</span></button>
  </aside>
  <div id="migration-status" class="migration-status" role="status" hidden>${icon('butterfly')} 紫斑蝶過境中</div>
  <aside id="spoonbill-status" class="spoonbill-status" role="status" hidden>${icon('bird')}<span></span></aside>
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
  <section id="opening" class="opening glass" hidden><p class="eyebrow">生態調查員報到</p><h2>這座島還沒有顏色</h2><p>臺灣的原生動物都離開了原本的家。把棲地一個個找回來，觀察牠們、拍下牠們，島嶼就會慢慢恢復原本的樣子。</p><button class="button primary full" data-action="restore" data-id="foothill">先找回山羌的家 ${icon('arrow')}</button></section>
  <div id="celebrate" class="celebrate" role="status" aria-live="polite"></div>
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
  const first = firstRestored();
  const phase = islandTime(now, Number.isFinite(first) ? first : null);
  if (app.dataset.time === phase) return;
  const [symbol, label] = timeModes[phase];
  app.dataset.time = phase;
  const status = select('island-time');
  status.innerHTML = `${sticker(symbol)}<span>${label}</span>`;
  status.title = `島上時段 · ${label}`;
  status.setAttribute('aria-label', status.title);
  scene?.setTime(phase);
}

const setHtml = (node, html) => { if (node.dataset.markup !== html) { node.innerHTML = html; node.dataset.markup = html; } };
const meter = (percent, label) => `<div class="meter" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.floor(percent)}"><span style="width:${Math.min(100, percent).toFixed(1)}%"></span></div>`;

// What is left once every habitat is back: the lagoon, getting to know the animals, and greening the blank land.
function finaleMarkup() {
  const progress = islandProgress(state), offer = treeOffer(state), lagoon = !state.lagoon && lagoonOffer(state);
  const strangers = ANIMALS.filter(({ id }) => !isAnimalUnlocked(state, id) || familiarity(state, id).steps.includes(false)).length;
  const left = [
    lagoon ? `<button data-action="go-lagoon">${sticker('bird')}<span>復育黑面琵鷺潟湖<small>生命力 ${formatAmount(lagoon.cost)}</small></span>${icon('chevron')}</button>` : '',
    strangers ? `<button data-action="open-guide">${sticker('book')}<span>還有 ${strangers} 種動物沒完全熟悉<small>拍齊行為、答完筆記</small></span>${icon('chevron')}</button>` : '',
    offer ? `<button data-action="plant-tree" ${offer.canPlant ? '' : 'disabled'}>${sticker('leaf')}<span>替留白的地方種樹<small>${offer.planted} / ${offer.total} · 生命力 ${formatAmount(offer.cost)}</small></span>${offer.canPlant ? '<em>種下</em>' : ''}</button>` : '',
  ].join('');
  return `<div class="goal finale ${offer?.canPlant || lagoon?.canRestore ? 'ready' : ''}"><p class="goal-title">${sticker('sparkle')} ${progress === 100 ? '臺灣恢復原本的樣子了' : '棲地都回來了，還剩這些'}</p>${left}</div>`;
}

function goalMarkup() {
  const choices = habitatChoices(state);
  if (!choices.length) return finaleMarkup();
  const { cost, requiredRank, rank } = choices[0], ready = choices[0].canRestore;
  const ranked = rank >= requiredRank, paid = state.energy >= cost;
  return `<div class="goal ${ready ? 'ready' : ''}">
    <p class="goal-title">${ready ? '可以復育了，選一個棲地' : choices.length > 1 ? '下一個棲地，選一個' : '下一個棲地'}</p>
    <div class="goal-choices">${choices.map(({ habitat }) => `<button data-action="choice" data-id="${habitat.id}">${portrait('animal', habitat.animal)}<span><strong>${getAnimal(habitat.animal).name}</strong><small>${TRAITS[habitat.id].tag}</small></span></button>`).join('')}</div>
    <p class="goal-check ${ranked ? 'met' : ''}">${icon(ranked ? 'check' : 'lock')}<span>調查員 ${requiredRank} 級</span>${ranked ? '' : '<small>完成任務、拍新照片升級</small>'}</p>
    <p class="goal-check ${paid ? 'met' : ''}">${icon(paid ? 'check' : 'leaf')}<span>生命力 ${paid ? formatAmount(cost) : `${formatAmount(state.energy)} / ${formatAmount(cost)}`}</span></p>
    ${paid ? '' : meter(percentOf(state.energy, cost), '生命力進度')}
    ${ready ? `<button class="goal-line" data-action="overview">${sticker('sparkle')}<span>可以復育了，到地圖上選</span>${icon('chevron')}</button>` : ''}
  </div>`;
}

function missionMarkup(mission, expanded) {
  const { title, tip, icon: symbol } = missionCopy(state, mission), done = mission.progress >= mission.goal;
  const count = mission.type === 'upgrade' ? `Lv.${mission.progress}` : mission.goal > 1 ? `${mission.progress} / ${mission.goal}` : '';
  return `<li class="mission ${done ? 'done' : ''}" data-mission="${mission.id}">
    <button class="mission-row" data-action="${done ? 'claim' : 'mission'}" data-id="${mission.id}" ${done ? '' : `aria-expanded="${expanded}"`}>${sticker(symbol)}<span>${title}</span>${done ? '<em>領取</em>' : count ? `<small>${count}</small>` : icon('chevron')}</button>
    ${expanded && !done ? `<div class="mission-more"><p>${tip}</p><div>${mission.tutorial ? '' : `<button class="link" data-action="swap-mission" data-id="${mission.id}">換一個</button>`}<button class="button outline" data-action="mission-go" data-id="${mission.id}">帶我去</button></div></div>` : ''}
  </li>`;
}

const missionsMarkup = () => `<ul class="missions">${state.missions.map(mission => missionMarkup(mission, openMission === mission.id)).join('')}</ul>`;

function rankMarkup() {
  const { rank, percent, into, span } = rankOf(state);
  return `<div class="rank"><span class="rank-badge">${rank}</span><div><p><strong>調查員 ${rank} 級</strong><small>${span ? `經驗 ${into} / ${span}` : '最高等級'}</small></p>${meter(percent, '經驗')}</div></div>`;
}

function renderTracker() {
  const tracker = select('tracker');
  const started = restoredCount(state) > 0;
  tracker.hidden = !started || tab !== 'home';
  if (tracker.hidden) return;
  // The first missions come alone, so a new player has one thing to look at.
  const learning = state.tutorial < TUTORIAL_LENGTH;
  // A small screen shows the first mission and the finished ones.
  const waiting = state.missions.filter(({ progress, goal }, i) => i > 0 && progress < goal).length;
  setHtml(tracker, `${rankMarkup()}${missionsMarkup()}${waiting > 0 ? `<button class="more-missions link" data-tab="missions">還有 ${waiting} 個任務 ${icon('chevron')}</button>` : ''}${learning && !habitatChoices(state)[0]?.canRestore ? '' : goalMarkup()}
    <p class="island-progress"><span>臺灣復育度</span><strong>${islandProgress(state)}%</strong></p>`);
}

// One short line that says what to do next while the loop is being learned.
function coachStep() {
  if (!restoredCount(state) || activeModal || celebrating) return null;
  const mission = state.missions[0];
  if (state.tutorial >= TUTORIAL_LENGTH || !mission?.tutorial) {
    if (restoredCount(state) === 1 && habitatChoices(state)[0]?.canRestore) return { text: '條件都達成了，選下一個要找回來的動物。', target: roomy() ? '.goal-choices button' : '.choice-pin' };
    return null;
  }
  if (mission.progress >= mission.goal) return tab === 'photo' ? { text: '任務完成了，離開相機去領獎勵。', target: '.camera-exit' } : { text: '任務完成了，按「領取」拿獎勵。', target: '.mission.done .mission-row' };
  if (mission.type === 'behavior') {
    if (tab !== 'photo') return { text: '山羌回來了。打開相機，替牠拍第一張照片。', target: '.nav-button[data-tab="photo"]' };
    if (state.printing) return { text: '照片正在顯影，等幾秒就好。' };
    if (!scene?.following) return { text: '點一下畫面裡的山羌，或按「找動物」。', target: '.camera-album' };
    if (framing === 'good') return { text: '構圖剛好，按下快門。', target: '#shutter' };
    return framing === 'near' ? { text: '太近了，按 − 退後一點。', target: '[data-action="zoom-out"]' } : ['far', 'tiny'].includes(framing) ? { text: '按 + 靠近，等取景框變綠。', target: '[data-action="zoom-in"]' } : { text: '拖曳畫面轉動角度，等取景框變綠。' };
  }
  if (mission.type === 'hearts') return tab === 'home' ? { text: '動物頭上冒出愛心，點一下收下來。', target: '.heart-pin:not([hidden])' } : { text: '回到島上，等動物頭上冒出愛心。', target: '.panel-heading .icon-button, .camera-exit' };
  if (mission.type === 'upgrade') return tab === 'manage' ? { text: '按住「照顧棲地」，升到 Lv.3。', target: '.care[data-type="habitat"]' } : { text: '生命力可以拿來照顧棲地，打開「棲地」。', target: '.nav-button[data-tab="manage"]' };
  return tab === 'guide' ? { text: '點山羌，讀完介紹再回答兩題。', target: '.species-card[data-id="muntjac"]' } : { text: '最後一件事：打開圖鑑，答山羌的觀察筆記。', target: '.nav-button[data-tab="guide"]' };
}

function renderCoach() {
  const step = coachStep(), coach = select('coach');
  coach.hidden = !step;
  if (step && coach.lastElementChild.textContent !== step.text) coach.lastElementChild.textContent = step.text;
  const target = step?.target ? app.querySelector(step.target) : null;
  for (const node of app.querySelectorAll('.coach-target')) if (node !== target) node.classList.remove('coach-target');
  target?.classList.add('coach-target');
}

let celebrating = 0;
function celebrate(title, detail, symbol = 'sparkle') {
  const banner = document.createElement('div');
  banner.className = 'banner';
  banner.innerHTML = `${sticker(symbol)}<div><strong>${title}</strong><span>${detail}</span></div>`;
  const root = select('celebrate');
  if (root.children.length > 1) root.firstElementChild.remove();
  root.append(banner);
  celebrating++;
  setTimeout(() => { banner.remove(); celebrating--; }, 3400);
}

function announcePromotion(promotion) {
  if (!promotion) return;
  const next = habitatChoices(state)[0];
  const opens = !next ? '' : promotion.rank === next.requiredRank ? '下一個棲地的等級條件達成了 · ' : '離下一個棲地更近了 · ';
  celebrate(`升上調查員 ${promotion.rank} 級`, `${opens}觀察點數 +${formatAmount(promotion.gift)}`, 'flag');
}

// Landscape phones are wide but low, so cards stand at the sides there as they do on a desktop.
const roomy = () => window.innerWidth >= 760 || window.innerHeight <= 500;
// The bar at the top of a desktop window, which labels stay below.
const barHeight = () => !roomy() ? 0 : window.innerHeight > 500 ? 78 : 44;

// Tell the scene which parts of the screen are covered, so what it looks at stays in the open.
let insets = {};
function refreshInsets(immediate = false) {
  const width = window.innerWidth, height = window.innerHeight, wide = roomy();
  const box = node => { const rect = node && !node.hidden && node.getBoundingClientRect(); return rect?.width ? rect : null; };
  const nav = box(app.querySelector('.nav')), top = box(app.querySelector(restoredCount(state) ? '.topbar' : '.brand')), docked = box(app.querySelector('.scrim[data-type="arrival"] .modal, .scrim[data-type="choice"] .modal'));
  const card = box(select('tracker')) ?? box(select('opening')), side = docked ?? box(select('panel')) ?? box(select('sheet'));
  const next = { left: 0, right: 0, top: wide ? (height > 500 ? 62 : 40) : top?.bottom ?? 0, bottom: nav && nav.top > height / 2 ? height - nav.top : 0 };
  if (wide) {
    if (card) next.left = card.right;
    if (side) next.right = width - side.left;
    else if (nav && nav.left > width / 2) next.right = width - nav.left;
  } else {
    if (card && card.top < height * .3) next.top = card.bottom;
    else if (card) next.bottom = height - card.top;
    if (side) next.bottom = height - side.top;
  }
  // On the whole map the hint would otherwise cover the southern tip.
  const hint = scene?.isOverview() && !side ? box(select('coach')) : null;
  if (hint) next.bottom = Math.max(next.bottom, height - hint.top);
  insets = next;
  scene?.setInsets(next, immediate);
}

function setTab(next) {
  if (next !== 'home' && !restoredCount(state)) return;
  if (next === tab && next !== 'home') next = 'home';
  if (tab === 'photo') select('toast-root').replaceChildren();
  stopUpgradeHold();
  tab = next;
  if (tab !== 'home') closeSheet();
  const panelOpen = ['missions', 'manage', 'guide', 'album'].includes(tab);
  app.classList.toggle('panel-open', panelOpen);
  app.classList.toggle('camera-open', tab === 'photo');
  app.querySelectorAll('.nav-button').forEach(button => {
    const active = button.dataset.tab === tab;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  scene?.setMode(tab === 'photo' ? 'photo' : 'home');
  if (tab === 'photo') {
    for (const pins of [litterPins, heartPins, choicePins, placePins]) for (const marker of pins.values()) marker.hidden = true;
    for (const id of ['bottle-pin', 'arrival-pin', 'lagoon-pin']) select(id).hidden = true;
  }
  // Opening the camera from the map goes straight to the nearest animal, not to a picture of the map.
  if (tab === 'photo' && scene?.zoom < .85) { const key = scene.nearestSubject(); if (key) scene.follow(key); }
  refreshPassageControls();
  renderPanel(false); renderCamera(); refreshStats(); refreshInsets();
}

function segment(options, current, action) {
  return `<div class="segments" role="group" aria-label="篩選">${options.map(([value, label]) => `<button class="${String(current) === String(value) ? 'selected' : ''}" data-action="${action}" data-id="${value}" aria-pressed="${String(current) === String(value)}">${label}</button>`).join('')}</div>`;
}

function renderPanel(preserve = true) {
  const panel = select('panel'), body = select('panel-body');
  const titles = { missions: ['觀察日誌', '調查任務'], manage: ['照顧棲地與動物', '我的棲地'], guide: ['臺灣原生動植物', '生態圖鑑'], album: ['野外攝影', '島嶼相簿'] };
  if (!(tab in titles)) { panel.hidden = true; return; }
  const oldTop = preserve ? body.scrollTop : 0;
  const oldFocus = body.contains(document.activeElement) ? { ...document.activeElement.dataset } : null;
  panel.hidden = false;
  const [subtitle, title] = titles[tab];
  select('panel-subtitle').textContent = subtitle;
  select('panel-title').textContent = title;
  body.innerHTML = { missions: missionContent, manage: manageContent, guide: guideContent, album: albumContent }[tab]();
  refreshCareButtons();
  body.scrollTop = oldTop;
  if (oldFocus) {
    const same = [...body.querySelectorAll('button')].find(button => button.dataset.action === oldFocus.action && button.dataset.id === oldFocus.id && button.dataset.type === oldFocus.type && !button.disabled);
    same?.focus({ preventScroll: true });
  }
}

function missionContent() {
  const { stamps } = state.journal, reward = missionReward(state);
  return `<div data-live="missions"></div>
    <p class="panel-hint">每完成一個任務，得到經驗和 ${formatAmount(reward)} 觀察點數。</p>
    <div data-live="goal"></div>
    <section class="journal"><h3>觀察日誌</h3><div class="stamps" role="img" aria-label="已蓋 ${stamps} 格，共 ${JOURNAL_GOAL} 格">${Array.from({ length: JOURNAL_GOAL }, (_, i) => `<span class="${i < stamps ? 'stamped' : ''}">${i < stamps ? sticker('leaf') : i === JOURNAL_GOAL - 1 ? sticker('heart') : ''}</span>`).join('')}</div>
      <p>有完成任務的日子蓋一格，蓋滿 ${JOURNAL_GOAL} 格有一份大禮。隔幾天再來也不會歸零。</p></section>`;
}

function refreshMissionPanel() {
  if (tab !== 'missions') return;
  const body = select('panel-body');
  setHtml(body.querySelector('[data-live="missions"]'), rankMarkup() + missionsMarkup());
  setHtml(body.querySelector('[data-live="goal"]'), goalMarkup());
}

function manageContent() {
  return `<p class="panel-hint">用生命力照顧棲地，用觀察點數照顧動物。按住按鈕可以連續照顧。</p>
    <div class="area-list">${HABITATS.filter(area => state.habitats[area.id]).sort((a, b) => state.habitats[b.id].order - state.habitats[a.id].order).map(area => areaCard(area)).join('')}</div>`;
}

function openLagoonModal() {
  const offer=lagoonOffer(state);
  if(!offer) return;
  openModal(SPOONBILL_LAGOON.name, `<p class="region">${icon('focus')} ${REGIONS[SPOONBILL_LAGOON.id]}</p><p class="species-fact">潟湖的泥灘住著彈塗魚與招潮蟹，復育以後還能邀請來臺度冬的黑面琵鷺。鳥群停留的 ${SPOONBILL_STAY_MS/1000} 秒內，全島的生命力和觀察點數多 ${SPOONBILL_BONUS}%。</p>
    <button class="button primary full" id="restore-lagoon" data-action="restore-lagoon" ${offer.canRestore?'':'disabled'}><span>復育潟湖</span><strong>${icon('leaf')} ${formatAmount(offer.cost)}</strong></button>`, 'lagoon');
}

function openChoice(id) {
  const choice = habitatChoices(state).find(item => item.habitat.id === id);
  if (!choice) return;
  const { habitat, cost, requiredRank, rank, canRestore } = choice, animal = getAnimal(habitat.animal);
  scene?.focusSite(id);
  preloadAnimalModels([habitat.animal]);
  const met = (ok, text) => `<li class="${ok ? 'met' : ''}">${icon(ok ? 'check' : 'lock')} ${text}</li>`;
  openModal(habitat.name, `${portrait('animal', animal.id, 'hero-portrait')}<p class="region">${icon('focus')} ${REGIONS[id]}</p>
    <p class="species-fact"><strong>${animal.name}</strong>的家。${animal.fact.split('。')[0]}。</p>
    <p class="trait">${sticker('sparkle')}<span>${TRAITS[id].text}</span></p>
    <ul class="conditions">${met(rank >= requiredRank, `調查員 ${requiredRank} 級`)}${met(state.energy >= cost, `生命力 ${formatAmount(cost)}`)}</ul>
    <button class="button primary full" data-action="restore" data-id="${id}" ${canRestore ? '' : 'disabled'}>${canRestore ? `復育${habitat.name}` : '條件還沒達成'}</button>`, 'choice');
}

function pips(animalId) {
  const { steps, done } = familiarity(state, animalId);
  return `<span class="pips" role="img" aria-label="熟悉度 ${done}，共 ${steps.length} 步">${steps.map(step => `<i class="${step ? 'on' : ''}"></i>`).join('')}</span>`;
}

function careRow(area, type) {
  const entry = state.habitats[area.id], land = type === 'habitat', level = land ? entry.level : entry.animalLevel;
  const marks = land ? HABITAT_MILESTONES : ANIMAL_MILESTONES, name = getAnimal(area.animal).name;
  const next = marks.find(mark => mark > level), previous = marks.filter(mark => mark <= level).at(-1) ?? 1;
  const promise = !next ? (land ? '棲地已經長滿' : `五隻${name}都在這裡`) : land ? `Lv.${next} ${area.landmarks[marks.indexOf(next)]}` : `Lv.${next} 第 ${marks.indexOf(next) + 2} 隻${name}`;
  return `<div class="care-row"><div class="care-copy"><p><strong>${land ? '棲地' : `${name} ${residentCount(level)} 隻`}</strong> <span class="level">Lv.${level}</span></p>
      <small class="promise">${promise}</small>${next ? meter((level - previous) / (next - previous) * 100, '下一個里程碑') : ''}<small class="care-yield"></small></div>
    <button class="button primary care" data-action="care" data-id="${area.id}" data-type="${type}" data-hold-upgrade></button></div>`;
}

function areaCard(area, extra = '') {
  const animal = getAnimal(area.animal);
  return `<article class="area-card" data-area="${area.id}">
    <div class="area-heading">${portrait('animal', animal.id)}<div><h3>${area.name}</h3><p>${REGIONS[area.id]} · ${TRAITS[area.id].tag}</p></div>
      <button class="familiar" data-action="species" data-kind="animal" data-id="${animal.id}" aria-label="${animal.name}的熟悉度">${pips(animal.id)}<small>熟悉度</small></button></div>
    ${extra}${careRow(area, 'habitat')}${careRow(area, 'animal')}
    <button class="link locate" data-action="focus-area" data-id="${area.id}">${icon('focus')} 去看看</button>
  </article>`;
}

function refreshCareButtons() {
  for (const button of app.querySelectorAll('.care')) {
    const { id, type } = button.dataset, quote = upgradeQuote(state, id, type);
    if (!quote) continue;
    const land = type === 'habitat', full = quote.from === quote.to;
    const price = full ? '' : `${icon(land ? 'leaf' : 'heart')} ${formatAmount(quote.cost)}`;
    setHtml(button, full ? '已滿級' : `<span>照顧${land ? '棲地' : ''}</span><strong>${price}</strong>`);
    button.disabled = !quote.canUpgrade;
    const gain = full ? '' : land ? `生命力 +${formatRate(quote.yield.energy)} / 秒` : `生命力 +${formatRate(quote.yield.energy)} / 秒 · 愛心 +${quote.yield.heartsPercent.toFixed(0)}%`;
    const line = button.parentElement.querySelector('.care-yield');
    if (line.textContent !== gain) line.textContent = gain;
    const label = `照顧${land ? getHabitat(id).name : getAnimal(getHabitat(id).animal).name}${full ? '，已滿級' : `，升到 Lv.${quote.to}，需要 ${formatAmount(quote.cost)} ${land ? '生命力' : '觀察點數'}`}`;
    if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
  }
}

// The card for one place, opened by tapping it on the map.
function openSheet(id, behavior = null) {
  if (tab !== 'home' || !state.habitats[id]) return;
  sheet = { id, behavior };
  renderSheet();
}
function closeSheet() { sheet = null; select('sheet').hidden = true; app.classList.remove('sheet-open'); refreshInsets(); }
function renderSheet() {
  const node = select('sheet');
  if (!sheet) return;
  const area = getHabitat(sheet.id), animal = getAnimal(area.animal);
  const seen = sheet.behavior ? `<div class="seen"><p><strong>${sheet.behavior.title}</strong>${sheet.behavior.note}</p><button class="button outline" data-action="photograph" data-id="${animal.id}">${icon('camera')} 拍下來</button></div>` : '';
  node.innerHTML = `<button class="icon-button sheet-close" data-action="close-sheet" aria-label="關閉">${icon('close')}</button>${areaCard(area, seen)}`;
  node.hidden = false;
  app.classList.add('sheet-open');
  refreshCareButtons(); refreshInsets();
}

function guideContent() {
  const discovered = plantDiscoveries(state);
  const animalUnlocked = ANIMALS.filter(item => isAnimalUnlocked(state, item.id)).length;
  const switcher = segment([['animal', `動物 ${animalUnlocked} / ${ANIMALS.length}`], ['plant', `植物 ${discovered.size} / ${PLANTS.length}`]], guideMode, 'guide-mode');
  const isPlant = guideMode === 'plant';
  const data = isPlant ? PLANTS : ANIMALS;
  return `${switcher}<p class="panel-hint">${isPlant ? '棲地照顧得越好，長出的植物越多。' : `越熟悉一種動物，全島生命力越高：每多一步 +${FAMILIARITY_BONUS}%，目前 ${collectionMultiplier(state)}%。`}</p>
    <div class="species-grid">${data.map(item => {
      const unlocked = isPlant ? discovered.has(item.id) : isAnimalUnlocked(state, item.id);
      const answer = !isPlant && unlocked && familiarity(state, item.id).canAnswer;
      return `<button class="species-card ${unlocked ? '' : 'locked'}" data-action="species" data-kind="${guideMode}" data-id="${item.id}">${portrait(guideMode, item.id)}<span class="species-name">${item.name}</span>${unlocked ? (isPlant ? '<small>已在島上生長</small>' : pips(item.id)) : `<small>${icon('lock')} 尚未${isPlant ? '出現' : '來訪'}</small>`}${answer ? '<em>可作答</em>' : ''}</button>`;
    }).join('')}</div>`;
}

function starsMarkup(count) {
  return `<span class="stars" aria-label="${count} 星">${Array.from({ length: count }, () => icon('star')).join('')}</span>`;
}

function albumContent() {
  const unlocked = ANIMALS.filter(({ id }) => isAnimalUnlocked(state, id));
  const caught = Object.keys(state.photos).length, total = ANIMALS.reduce((sum, { behaviors }) => sum + behaviors.length, 0);
  return `<div class="album-summary"><div>${sticker('images')}<span><small>拍到的行為</small><strong>${caught} <small>/ ${total}</small></strong></span></div><div>${sticker('leaf')}<span><small>熟悉度加成後的生命力</small><strong>${collectionMultiplier(state)}%</strong></span></div></div>
    ${printerMarkup()}
    ${unlocked.map(animal => {
      const { caught: got, total: all } = familiarity(state, animal.id);
      return `<section class="album-species"><h3>${animal.name}<small>${got} / ${all}</small></h3><div class="album-grid">${animal.behaviors.map(behavior => {
        const key = `${animal.id}:${behavior.key}`, photo = state.photos[key];
        return photo ? `<button class="photo-card instant-paper" data-action="show-photo" data-id="${key}">${state.unreadPhotos.includes(key) ? '<i class="pending-dot" aria-label="未查看"></i>' : ''}${photoImage(photo, '', true)}<span class="paper-caption"><strong>${behavior.title}</strong></span></button>`
          : `<button class="photo-card instant-paper blank" data-action="photograph" data-id="${animal.id}"><span class="paper-image">${icon('camera')}</span><span class="paper-caption"><strong>${behavior.title}</strong><span>還沒拍到</span></span></button>`;
      }).join('')}</div></section>`;
    }).join('')}`;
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
  camera.innerHTML = `<div class="camera-reticle" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    ${printerMarkup()}
    <div class="camera-deck"><div class="camera-info glass"><div class="camera-label"><strong id="camera-specimen"></strong><span id="camera-framing"></span></div><small id="camera-behavior"></small></div>
    <div class="shutter-row"><button class="camera-exit tool labelled" data-tab="home">${icon('close')}<span>離開</span></button><button class="lens tool" data-action="zoom-out" aria-label="退後">${icon('minus')}</button><button class="shutter" id="shutter" data-action="shoot" aria-label="拍照" ${state.printing ? 'disabled' : ''}>${icon(state.printing ? 'hourglass' : 'camera')}</button><button class="lens tool" data-action="zoom-in" aria-label="靠近">${icon('plus')}</button><button class="camera-album tool labelled" data-action="${followed ? 'unfollow' : 'follow-next'}">${icon(followed ? 'move' : 'paw')}<span>${followed ? '自由移動' : '找動物'}</span></button></div></div>`;
  refreshPrinter(); refreshCameraActivity();
}

const framingText = { tiny: '太遠了，靠近才能拍', good: '構圖剛好', far: '太遠，再靠近一點', near: '太近，退後一點', edge: '讓牠待在中間', steep: '角度太高，往上拖曳', hidden: '被地形擋住，拖曳換個角度' };
function refreshCameraActivity(framed, framedAs) {
  if (tab !== 'photo') return;
  const subject = framed === undefined ? scene?.framedWildlife() : framed;
  framing = subject ? framedAs ?? scene.framing(subject) : null;
  const specimen = select('camera-specimen');
  if (!specimen) return;
  const write = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  const caught = subject && state.photos[`${subject.id}:${subject.behavior?.key}`];
  write(specimen, subject ? getAnimal(subject.id).name : '把動物移進取景框');
  write(select('camera-framing'), subject ? framingText[framing] : '');
  write(select('camera-behavior'), subject ? `${subject.behavior.title}${caught ? '' : ' · 還沒拍過'}` : scene?.following ? '等牠走進畫面' : '拖曳移動，點動物就會跟著牠');
  select('camera').dataset.framing = framing ?? '';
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

function badge(id, count) {
  const node = app.querySelector(`.nav-button[data-tab="${id}"] .badge`);
  node.hidden = !count;
  const text = count === true ? '' : String(count);
  if (node.textContent !== text) node.textContent = text;
}

function refreshStats() {
  const income = rates(state), started = restoredCount(state) > 0;
  select('energy').textContent = formatAmount(state.energy);
  select('hearts').textContent = formatAmount(state.hearts);
  select('energy-rate').textContent = `+${formatRate(income.energy)} / 秒`;
  app.querySelector('.nav').hidden = !started || tab === 'photo';
  app.querySelector('.tools').hidden = !started || tab === 'photo';
  select('opening').hidden = started;
  app.classList.toggle('not-started', !started);
  scene?.setChoices(started && state.tutorial >= TUTORIAL_LENGTH || habitatChoices(state)[0]?.canRestore ? habitatChoices(state).map(({ habitat }) => habitat.id) : []);
  if (refillMissions(state)) save();
  badge('missions', state.missions.filter(({ progress, goal }) => progress >= goal).length);
  badge('album', state.unreadPhotos.length);
  badge('guide', ANIMALS.filter(({ id }) => isAnimalUnlocked(state, id) && familiarity(state, id).canAnswer).length);
  badge('manage', HABITATS.some(area => upgradeQuote(state, area.id, 'habitat')?.canUpgrade || upgradeQuote(state, area.id, 'animal')?.canUpgrade));
  refreshLagoon();
  renderTracker(); refreshMissionPanel(); refreshCareButtons(); refreshPrinter(); refreshCameraActivity(); renderCoach(); refreshInsets(); finish();
}

function openModal(title, markup, type = 'info') {
  if (!activeModal) focusBeforeModal = document.activeElement;
  activeModal = type;
  select('modal-root').innerHTML = `<div class="scrim" data-type="${type}"><article class="modal glass" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="modal-title"><header><h2 id="modal-title">${title}</h2><button class="icon-button" data-action="dismiss" aria-label="關閉視窗">${icon('close')}</button></header>${markup}</article></div>`;
  select('modal-root').querySelector('.modal').focus({ preventScroll: true });
  refreshInsets();
}

function closeModal() {
  if (activeModal === 'quiz') quiz = null;
  select('modal-root').replaceChildren(); activeModal = '';
  if (focusBeforeModal?.isConnected) focusBeforeModal.focus({ preventScroll: true });
  focusBeforeModal = null;
  refreshInsets();
}

function openSpecies(kind, id) {
  const animal = kind === 'animal';
  const item = animal ? getAnimal(id) : getPlant(id);
  if (!item) return;
  const area = animal ? getAnimalHabitat(id) : HABITATS.find(region => region.plants.includes(id));
  const available = animal ? isAnimalUnlocked(state, id) : plantDiscoveries(state).has(id);
  const known = animal && available ? familiarity(state, id) : null;
  openModal(item.name, `${portrait(kind, id, 'hero-portrait')}<p class="scientific">${item.scientific}${animal ? ` · ${item.designation}` : ''}</p><p class="species-fact">${item.fact}</p>
    ${known ? `<div class="known"><h3>熟悉度 ${known.done} / ${FAMILIARITY_STEPS.length}</h3><ol>${FAMILIARITY_STEPS.map((step, i) => `<li class="${known.steps[i] ? 'met' : ''}">${icon(known.steps[i] ? 'check' : 'minus')} ${step}${i === 3 && !known.steps[3] ? ` <small>${known.caught} / ${known.total}</small>` : ''}</li>`).join('')}</ol>
      ${known.canAnswer ? `<button class="button primary full" data-action="quiz" data-id="${id}">${icon('book')} 回答觀察筆記</button>` : ''}</div>
      <div class="behaviors">${item.behaviors.map(behavior => state.photos[`${id}:${behavior.key}`] ? `<button data-action="show-photo" data-id="${id}:${behavior.key}">${starsMarkup(behavior.stars)}<span>${behavior.title}</span>${icon('chevron')}</button>` : `<p>${starsMarkup(behavior.stars)}<span>${behavior.title}</span><small>還沒拍到</small></p>`).join('')}</div>
      <button class="button ${known.canAnswer ? 'outline' : 'primary'} full" data-action="photograph" data-id="${id}">${icon('camera')} 去拍牠</button>` : ''}
    ${available ? '' : `<p class="hint-box">${animal ? `復育「${area.name}」以後就會來訪` : `在「${area.name}」Lv.${area.plants.indexOf(id) === 0 ? 1 : HABITAT_MILESTONES[area.plants.indexOf(id) - 1]} 時出現`}</p>`}
    <a class="source" href="${item.source}" target="_blank" rel="noopener noreferrer">${animal ? '物種資料與實拍' : '植物資料'} ${icon('arrow')}</a>`);
}

function startQuiz(id) {
  if (!familiarity(state, id).canAnswer) return;
  quiz = { id, at: 0, wrong: null, perfect: true };
  renderQuiz();
}
function renderQuiz() {
  const { id, at, wrong } = quiz, animal = getAnimal(id), { question, options } = QUIZZES[id][at];
  quiz.order ??= options.map((text, index) => ({ text, index, sort: Math.random() })).sort((a, b) => a.sort - b.sort);
  openModal(`${animal.name}的觀察筆記`, `<p class="eyebrow">第 ${at + 1} 題，共 ${QUIZZES[id].length} 題</p><p class="question">${question}</p>
    <div class="answers">${quiz.order.map(({ text, index }) => `<button class="${wrong === index ? 'wrong' : ''}" data-action="answer" data-id="${index}" ${wrong === index ? 'disabled' : ''}>${text}</button>`).join('')}</div>
    <p class="${wrong !== null ? 'hint-box' : 'quiz-note'}">${wrong !== null ? `不是這個。再讀一次筆記：${animal.fact}` : quiz.perfect ? `兩題都一次答對，經驗 ${QUIZ_PERFECT_XP}；答錯可以再想，經驗 ${QUIZ_XP}。` : '答案都在圖鑑的介紹裡。'}</p>`, 'quiz');
}
function answerQuiz(choice) {
  if (!quiz) return;
  if (choice !== 0) { quiz.wrong = choice; quiz.perfect = false; renderQuiz(); return; }
  const { id, perfect } = quiz;
  if (quiz.at + 1 < QUIZZES[id].length) { quiz = { id, at: quiz.at + 1, wrong: null, perfect }; renderQuiz(); return; }
  quiz = null;
  const result = passQuiz(state, id, perfect);
  closeModal();
  if (!result) return;
  celebrate(perfect ? `全部一次答對，更認識${getAnimal(id).name}了` : `更認識${getAnimal(id).name}了`, `經驗 +${result.xp} · 全島生命力 ${collectionMultiplier(state)}%`, 'book');
  announcePromotion(result.promotion);
  track({ type: 'quiz', animal: id });
  renderPanel(); refreshStats(); save();
}

// Tell the missions about something the player did.
function track(event) {
  for (const mission of recordEvent(state, event)) celebrate('任務完成', missionCopy(state, mission).title, 'flag');
}

const trackPhoto = photo => track({ type: 'photo', animal: photo.animal, behavior: photo.behavior, framed: photo.framed, phase: islandTime(photo.takenAt, firstRestored()) });

// The whole island is back: say so once, with what this player did.
function finish() {
  if (state.finished || activeModal || tab !== 'home' || celebrating || islandProgress(state) < 100) return;
  state.finished = true;
  const days = Math.max(1, Math.ceil((Date.now() - firstRestored()) / 86_400_000));
  openModal('臺灣恢復原本的樣子了', `<div class="finale-faces">${ANIMALS.map(({ id }) => portrait('animal', id)).join('')}</div>
    <p class="species-fact">${days} 天裡，你找回 ${HABITATS.length + 1} 個棲地，認識了 ${ANIMALS.length} 種動物，拍下牠們的 ${Object.keys(state.photos).length} 種行為。謝謝你，調查員。</p>
    <p class="species-fact">地圖上還有留白的地方，等著以後的新朋友。你可以先替牠們種樹。</p>
    <button class="button primary full" data-action="dismiss">繼續在島上散步</button>`, 'finale');
  save();
}

function openSettings() {
  openModal('遊戲設定', `<div class="settings-row"><div><strong>自然聲景</strong><small>開啟風聲與鳥鳴</small></div><button class="switch" role="switch" aria-checked="${state.settings.sound}" aria-label="自然聲景" data-action="sound"></button></div>
    <div class="settings-row"><div><strong>減少動態</strong><small>淡化復育特效，放慢海浪與動物動作</small></div><button class="switch" role="switch" aria-checked="${state.settings.reducedMotion}" aria-label="減少動態" data-action="reduce"></button></div>
    <p class="panel-hint">島嶼會自動存檔。離開時生命力會繼續累積，最多 8 小時。</p><div class="settings-actions"><button class="button outline" data-action="export">${icon('download')} 匯出進度</button><button class="button outline" data-action="import">${icon('book')} 匯入進度</button></div>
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
    const { reward, photo, fresh, xp, promotion } = result.printed;
    const key = `${photo.animal}:${photo.behavior}`;
    if (fresh) celebrate(`新紀錄：${behaviorTitle(photo)}`, `經驗 +${xp} · 觀察點數 +${formatAmount(reward)}`, 'images');
    else if (result.printed.kept) toast(`相簿裡原本那張構圖比較好，先保留原本的。${reward ? `觀察點數 +${formatAmount(reward)}。` : ''}`, 'images', 3800);
    else if (reward) toast(`照片洗好了，觀察點數 +${formatAmount(reward)}。`, 'images', 2600);
    else toast('相簿換成這張新照片了。同樣的行為剛拍過，這次沒有點數。', 'images', 3400);
    announcePromotion(promotion);
    trackPhoto(photo);
    if (tab === 'album') renderPanel();
    if (tab === 'photo') renderCamera();
    if (key) save();
  }
  return result;
}

const firstRestored = () => Math.min(...HABITATS.map(area => state.habitats[area.id]?.restoredAt ?? Infinity));

function restoreArea(id) {
  const area = restoreHabitat(state, id);
  if (!area) return;
  closeModal();
  const animal = getAnimal(area.animal), calm = state.settings.reducedMotion || !scene;
  setTab('home');
  scene?.sync({ raised: area.id }); scene?.focusArea(area.id);
  refillMissions(state);
  refreshStats(); save();
  setTimeout(() => {
    if (activeModal || tab !== 'home') return;
    openModal('新朋友來了', `${portrait('animal', animal.id, 'hero-portrait')}<p class="arrival-name">${animal.name}<small>${animal.designation}</small></p><p class="species-fact">${animal.fact}</p>
      <button class="button primary full" data-action="show-arrival" data-id="${animal.id}:0">去看看牠 ${icon('arrow')}</button>`, 'arrival');
  }, calm ? 200 : 3900);
}

function announcePlant(plant) {
  const toastNode = toast(`新植物 · ${plant.name}。${plant.fact.split('。')[0]}。`, 'leaf', 6500);
  const notice = document.createElement('button');
  notice.className = 'discovery-link'; notice.dataset.action = 'species'; notice.dataset.id = plant.id; notice.dataset.kind = 'plant';
  notice.innerHTML = `看圖鑑 ${icon('arrow')}`;
  toastNode.append(notice);
}

function careFor(id, type, continuous = false) {
  const before = plantDiscoveries(state);
  const result = upgrade(state, id, type);
  if (!result) return false;
  const area = getHabitat(id), land = type === 'habitat';
  const arrival = !land && result.milestones.length;
  scene?.sync({ changedArea: id, milestones: land ? result.milestones : [], arrived: arrival ? id : null });
  if (land && result.milestones.length) {
    const stage = terrainStage(state.habitats[id].level), plant = getPlant(area.plants[stage]);
    scene?.focusLandmark(id, stage);
    celebrate(`${area.name}長出${area.landmarks[stage - 1]}`, '這裡的生命力大幅提高', 'mountain');
    if (plant && !before.has(plant.id)) announcePlant(plant);
  }
  if (arrival) {
    const animal = getAnimal(area.animal), count = residentCount(result.to);
    scene?.focusResident(`${animal.id}:${count - 1}`);
    celebrate(`第 ${count} 隻${animal.name}來了`, '這裡的生命力和愛心都變多了', 'paw');
  }
  if (land) track({ type: 'upgrade', area: id, level: result.to });
  if (continuous) {
    for (const card of app.querySelectorAll(`[data-area="${id}"]`)) card.querySelector(`.care[data-type="${type}"]`).parentElement.querySelector('.level').textContent = `Lv.${result.to}`;
  } else { renderPanel(); renderSheet(); }
  refreshStats(); save();
  return true;
}

function shoot() {
  if (state.printing) return;
  const frame = scene?.capture();
  if (!frame) { toast('取景框裡還沒有動物，按「找動物」帶你過去。', 'camera'); return; }
  if (frame.framing === 'tiny') { toast(`離${getAnimal(frame.subject.id).name}太遠了，先靠近一點再拍。`, 'camera'); return; }
  const photo = schedulePhoto(state, frame.subject.id, frame.subject.behavior.key, frame.image, Date.now(), frame.framing);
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
  celebrate('黑面琵鷺潟湖回來了','彈塗魚和招潮蟹住下了，可以邀請琵鷺來度冬','bird');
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
  scene?.syncLitter(); track({ type: 'litter' }); refreshStats(); save();
}

function collectHeart(key) {
  const reward = collectFieldHeart(state, key);
  if (!reward) return;
  track({ type: 'hearts' });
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

// The camera, already following one animal of this kind when there is one to follow.
function photograph(id) {
  if (activeModal) closeModal();
  if (tab !== 'photo') setTab('photo');
  const key = scene?.nearestSubject(id);
  if (key) scene.follow(key);
  else if (id === 'spoonbill') toast('黑面琵鷺還沒來，先到潟湖邀請牠們。', 'bird');
}

// Go to the animal whose heart opens next.
function followHearts() {
  const [key] = Object.entries(state.fieldHearts).sort(([, a], [, b]) => a.opensAt - b.opensAt)[0] ?? [];
  scene?.accompany(key ?? scene.nearestSubject());
}

const actions = {
  restore: id => restoreArea(id), choice: openChoice, care: (id, button) => careFor(id, button.dataset.type),
  claim: id => {
    const result = claimMission(state, id);
    if (!result) return;
    openMission = null;
    celebrate('領到獎勵', `經驗 +${result.xp} · 觀察點數 +${formatAmount(result.hearts)}`, 'heart');
    if (result.stamp) celebrate(result.stamp.gift ? '觀察日誌蓋滿了' : '觀察日誌蓋了一格', result.stamp.gift ? `觀察點數 +${formatAmount(result.stamp.gift)}` : `${result.stamp.stamps} / ${JOURNAL_GOAL}`, 'leaf');
    announcePromotion(result.promotion);
    if (tab === 'missions') renderPanel();
    refreshStats(); save();
  },
  mission: id => { openMission = openMission === id ? null : id; refreshStats(); },
  'swap-mission': id => { if (swapMission(state, id)) { openMission = null; refreshStats(); save(); } },
  'mission-go': id => {
    const mission = state.missions.find(item => item.id === id);
    if (!mission) return;
    const { go } = missionCopy(state, mission);
    openMission = null;
    if (go.tab === 'photo') { photograph(go.animal ?? HABITATS.find(area => state.habitats[area.id]).animal); return; }
    if (tab !== go.tab) setTab(go.tab);
    if (go.tab === 'manage') app.querySelector(`#panel [data-area="${go.area}"]`)?.scrollIntoView({ block: 'center' });
    if (go.tab === 'guide') openSpecies('animal', go.animal);
    if (go.tab === 'home') { 
      if (mission.type === 'litter' && state.litter.length) scene?.focusLitter(state.litter[0].id);
      else if (mission.type === 'hearts') followHearts();
      else scene?.focusArea(HABITATS.find(area => state.habitats[area.id]).id);
    }
  },
  'close-sheet': closeSheet, photograph,
  unfollow: () => scene?.follow(null), 'zoom-in': () => scene?.changeZoom(1.4), 'zoom-out': () => scene?.changeZoom(1 / 1.4),
  'open-guide': () => { guideMode = 'animal'; setTab('guide'); },
  'plant-tree': () => { if (!plantTree(state)) return; if (tab !== 'home') setTab('home'); scene?.showPlanted(); refreshStats(); save(); },
  'follow-next': () => { const key = scene?.nearestSubject(); if (key) scene.follow(key); },
  quiz: startQuiz, answer: id => answerQuiz(Number(id)),
  'go-lagoon': () => {
    if(state.lagoon){ if(tab!=='home') setTab('home'); scene?.focusArea(SPOONBILL_LAGOON.id); }
    else openLagoonModal();
  },
  'restore-lagoon': unlockWetland, 'invite-spoonbills': welcomeSpoonbills,
  'guide-mode': id => { guideMode = id; renderPanel(false); },
  'focus-area': id => { setTab('home'); scene?.focusArea(id); },
  place: (id, button) => {
    if (!button.classList.contains('blank')) { scene?.focusArea(id); if (state.habitats[id]) openSheet(id); return; }
    const region = UNSURVEYED.find(item => item.id === id);
    openModal(region.name, '<p class="species-fact">這裡還沒有人調查，所以地圖是空白的。之後的更新會有新的動物住進來。</p>', 'blank');
  },
  overview: () => { closeSheet(); scene?.overview(); },
  'locate-bottle': () => scene ? scene.focusBottle() : readBottle(),
  'read-bottle': readBottle, 'invite-migration': startPassage,
  species: (id, el) => openSpecies(el.dataset.kind, id),
  'show-arrival': key => { closeModal(); if (tab !== 'home') setTab('home'); scene?.accompany(key, .8); },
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
  'confirm-reset': () => openModal('重新開始？', '<p class="species-fact">清除這台裝置上的島嶼進度和相簿，從第一個棲地重新開始。</p><div class="settings-actions"><button class="button outline" data-action="settings">保留進度</button><button class="button primary" data-action="reset">重新開始</button></div>', 'reset'),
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
    renderPanel(); renderSheet(); refreshStats();
  }
}

function repeatUpgrade(hold) {
  if (upgradeHold !== hold) return;
  if (!hold.button.isConnected || hold.button.disabled) { stopUpgradeHold(); return; }
  hold.repeated = true;
  checkProgress();
  careFor(hold.id,hold.type,true);
  hold.timer = setTimeout(() => repeatUpgrade(hold),145);
}

app.addEventListener('pointerdown', event => {
  const button = event.target.closest('[data-hold-upgrade]');
  if (!button || button.disabled || event.button !== 0 || !event.isPrimary) return;
  stopUpgradeHold();
  ignoredUpgradeClickUntil = 0;
  const hold = { pointer: event.pointerId, button, x:event.clientX, y:event.clientY, id:button.dataset.id, type:button.dataset.type, repeated: false };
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
  if (event.key === 'Escape') { if (activeModal) closeModal(); else if (sheet) closeSheet(); else if (tab !== 'home') setTab('home'); }
  if (event.key !== 'Tab' || !activeModal) return;
  const modal = select('modal-root').querySelector('.modal');
  const controls = [...modal.querySelectorAll('button:not([disabled]), a[href]')];
  const first = controls[0], last = controls.at(-1);
  if (event.shiftKey && [modal, first].includes(document.activeElement)) { event.preventDefault(); last?.focus(); }
  if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
});

function placeMarker(id, point) {
  const node=typeof id==='string'?select(id):id;
  // Keep markers out from under the cards at the top.
  node.hidden = !point?.visible || tab === 'photo' || point.y < Math.max(barHeight(), insets.top) + 34;
  if (!node.hidden) {
    // Wide markers stay whole at the edge of the screen.
    const half = node.offsetWidth / 2 + 6;
    node.style.left = `${Math.min(window.innerWidth - half, Math.max(half, point.x))}px`; node.style.top = `${point.y}px`;
  }
  return node;
}

function placeMarkers(pins, positions, action, className, content, shown = 'visible') {
  const current = new Set();
  for (const item of positions) {
    current.add(item.id);
    let node = pins.get(item.id);
    if (!node && tab !== 'photo' && item.point?.[shown]) {
      node = document.createElement('button');
      node.className = className + (item.blank ? ' blank' : '');
      node.dataset.action = action;
      node.dataset.id = item.id;
      const { html, label } = content(item);
      node.innerHTML = html;
      if (label) node.setAttribute('aria-label', label);
      select('world').append(node);
      pins.set(item.id, node);
    }
    if (node) placeMarker(node, item.point);
  }
  for (const [id, node] of pins) {
    if (current.has(id)) continue;
    node.remove();
    pins.delete(id);
  }
}

// Place the map's name labels: near their own spot, clear of each other, and inside the open part of the screen.
const labelSizes = new WeakMap();
function arrangeLabels(points) {
  const width = window.innerWidth, height = window.innerHeight, boxes = [];
  const free = { left: (roomy() ? insets.left : 0) + 6, right: width - (roomy() ? insets.right : 0) - 6, top: Math.max(barHeight(), insets.top) + 6, bottom: height - insets.bottom - 6 };
  for (const [pins, strong] of [[choicePins, true], [placePins, false]]) for (const [id, node] of pins) {
    const point = points.get(id);
    node.hidden = !point || tab === 'photo' || point.x < free.left - 30 || point.x > free.right + 30 || point.y < free.top - 10 || point.y > free.bottom + 60;
    if (node.hidden) continue;
    let size = labelSizes.get(node);
    if (!size || size.screen !== width) { size = { screen: width, w: node.offsetWidth, h: node.offsetHeight }; labelSizes.set(node, size); }
    const blank = node.classList.contains('blank');
    boxes.push({ node, strong, x: point.x, y: point.y - size.h / 2 - (strong ? 6 : 0), w: size.w + 6, h: size.h + (strong ? 12 : 5), give: strong ? .15 : blank ? .6 : 1 });
  }
  for (const pin of [select('lagoon-pin'), select('bottle-pin')])
    if (!pin.hidden) boxes.push({ x: parseFloat(pin.style.left), y: parseFloat(pin.style.top) - pin.offsetHeight * .62, w: pin.offsetWidth + 6, h: pin.offsetHeight + 12, give: 1e-6 });
  const tools = app.querySelector('.tools').getBoundingClientRect(), toolsOnRight = tools.left > width / 2;
  for (let pass = 0; pass < 32; pass++) {
    let moved = false;
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j], dx = b.x - a.x, dy = b.y - a.y;
      const overX = (a.w + b.w) / 2 - Math.abs(dx), overY = (a.h + b.h) / 2 - Math.abs(dy);
      if (overX <= 0 || overY <= 0) continue;
      moved = true;
      const share = a.give / (a.give + b.give), [axis, push] = overY <= overX ? ['y', (dy < 0 ? -1 : 1) * overY] : ['x', (dx < 0 ? -1 : 1) * overX];
      a[axis] -= push * share; b[axis] += push * (1 - share);
    }
    for (const box of boxes) if (box.node) {
      box.x = Math.min(free.right - box.w / 2, Math.max(free.left + box.w / 2, box.x));
      box.y = Math.min(free.bottom - box.h / 2, Math.max(free.top + box.h / 2, box.y));
      if (!tools.width || box.y + box.h / 2 < tools.top || box.y - box.h / 2 > tools.bottom) continue;
      const aside = toolsOnRight ? box.x + box.w / 2 - tools.left + 4 : tools.right + 4 - box.x + box.w / 2;
      if (aside <= 0) continue;
      // Better a little too high than on the wrong side of the coast.
      const over = box.y + box.h / 2 - tools.top + 4;
      if (over < aside * 2) box.y -= over; else box.x += toolsOnRight ? -aside : aside;
    }
    if (!moved) break;
  }
  for (const { node, x, y, h, strong } of boxes) if (node) { node.style.left = `${x}px`; node.style.top = `${y + h / 2 - (strong ? 6 : 2.5)}px`; }
}

let ticks = 0, labelPoints = new Map();
// Only the animals already on the island have to be ready, or the first one on a new island. A download that hangs does not hold up the game.
const present = new Set(HABITATS.filter(area => state.habitats[area.id]).map(area => area.animal));
if (state.lagoon?.restoredAt) present.add('spoonbill');
const awaited = present.size ? ANIMAL_IDS.filter(id => present.has(id)) : [HABITATS[0].animal];
Promise.race([preloadAnimalModels(awaited), new Promise(resolve => setTimeout(resolve, 30_000))]).finally(() => {
  try {
    scene = new IslandScene(select('world'), state, {
      onLitter: removeLitter, onBottle: readBottle, onFollow: renderCamera, onFramedWildlife: refreshCameraActivity,
      onPhotoFrameSize: ({ width, height }) => {
        const camera = select('camera');
        camera.style.setProperty('--photo-frame-width', `${width}px`);
        camera.style.setProperty('--photo-frame-height', `${height}px`);
      },
      onChoicePositions: items => {
        placeMarkers(choicePins, items, 'choice', 'choice-pin', ({ id }) => { const area = getHabitat(id), animal = getAnimal(area.animal); return { html: `${portrait('animal', animal.id)}<span>找回${animal.name}</span>`, label: `復育${area.name}，找回${animal.name}` }; }, 'near');
        labelPoints = new Map(items.map(({ id, point }) => [id, point.near ? point : null]));
        const ready = habitatChoices(state)[0]?.canRestore;
        for (const pin of choicePins.values()) pin.classList.toggle('ready', !!ready);
      },
      onPlacePositions: items => {
        placeMarkers(placePins, items, 'place', 'place-pin', ({ id, blank }) => blank ? { html: `<span>${UNSURVEYED.find(item => item.id === id).name}</span><small>尚未調查</small>` }
          : { html: `${portrait('animal', getHabitat(id).animal)}<span>${getHabitat(id).name}</span>`, label: getHabitat(id).name }, 'near');
        for (const { id, point } of items) labelPoints.set(id, point.near ? point : null);
        arrangeLabels(labelPoints);
      },
      onAnimal: (id, behavior) => { const area = getAnimalHabitat(id); if (state.habitats[area.id]) openSheet(area.id, behavior); },
      onGround: (id, land) => {
        if (id && state.habitats[id]) { openSheet(id); return; }
        if (id && habitatChoices(state).some(({ habitat }) => habitat.id === id) && state.tutorial >= TUTORIAL_LENGTH) { openChoice(id); return; }
        closeSheet();
        if (land && !id && restoredCount(state)) return;
      },
      onLitterPositions: items => placeMarkers(litterPins, items, 'clear-litter', 'debris-pin', item => ({ html: sticker('bag'), label: `清理${getLitter(item.style).name}` })),
      onBottlePosition: point => placeMarker('bottle-pin', point),
      onLagoonPosition: point => placeMarker('lagoon-pin', state.lagoon?.visit?.endsAt > Date.now() ? null : point),
      onHeartPositions: items => placeMarkers(heartPins, items, 'collect-heart', 'heart-pin', item => ({ html: sticker('heart'), label: `收下${getAnimal(item.id.split(':')[0]).name}的愛心` })),
      onArrivalPosition: (key, point) => {
        const marker = placeMarker('arrival-pin', point);
        if (!marker.hidden && marker.dataset.id !== key) {
          marker.dataset.id = key;
          marker.querySelector('span').textContent = `${getAnimal(key.split(':')[0]).name}來訪`;
        }
      },
    });
    refreshStats(); refreshInsets(true);
    scene.overview();
    if (restoredCount(state) === 1) scene.focusArea(HABITATS.find(area => state.habitats[area.id]).id);
  } catch (error) {
    console.warn('Could not draw the island:', error);
    const failure = document.createElement('p'); failure.className = 'scene-failure'; failure.textContent = '這個瀏覽器目前無法顯示 3D 場景。請開啟 WebGL，仍可用畫面中央的按鈕復育棲地。';
    select('world').append(failure);
  }
  delete app.dataset.time;
  refreshTime(); setTab('home'); save();
  document.getElementById('loading')?.remove();
  loadOtherAnimals();

  const offlineEnergy = returned.energy - (returned.passage?.energy ?? 0n);
  if (timeAway > 5 * 60_000 && offlineEnergy > 0n) {
    const hours = Math.floor(timeAway / 3_600_000), minutes = Math.floor(timeAway / 60_000) % 60;
    openModal('歡迎回來', `<p class="species-fact">你離開了${hours ? ` ${hours} 小時` : ''}${minutes || !hours ? ` ${minutes} 分鐘` : ''}，島上的動植物都好好的。</p><p class="returned">${sticker('leaf')} 生命力 +${formatAmount(offlineEnergy)}</p>
      <button class="button primary full" data-action="dismiss">回到島上</button>`, 'welcome');
  }
  if (returned.printed) { trackPhoto(returned.printed.photo); toast('離開時照片洗好了，已放進相簿。', 'images'); }
  if (returned.passage) announcePassage(returned.passage);

  setInterval(() => {
    if (document.hidden || replacingStorage) return;
    checkProgress(); refreshStats();
    if (++ticks % 16 === 0) save();
  }, 250);
});
window.addEventListener('resize', () => refreshInsets(true));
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
