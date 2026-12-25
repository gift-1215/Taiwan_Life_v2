import { ANIMALS, HABITATS, LAGOON_ANIMALS, getAnimal, getAnimalHabitat, getHabitat } from './data.js';
import { whole } from './amount.js';
import { MAX_HABITAT_LEVEL, familiarity, gainXp, isAnimalUnlocked, rates, residentCount } from './game.js';

export const MISSION_SLOTS = 3;
export const JOURNAL_GOAL = 7;
const MISSION_ROUNDS = 2n, JOURNAL_ROUNDS = 10n, JOURNAL_XP = 40;

// The first four missions come one at a time and teach the loop: look, collect, care, learn.
const TUTORIAL = [
  { type: 'behavior', animal: 'muntjac', goal: 1, xp: 5 },
  { type: 'hearts', goal: 2, xp: 5 },
  { type: 'upgrade', area: 'foothill', level: 3, goal: 3, xp: 5 },
  { type: 'quiz', animal: 'muntjac', goal: 1, xp: 5 },
];

// What has to happen before some behaviours can be seen. Everything else only takes patience.
const CONDITIONS = {
  'magpie:squabble': { residents: 2, tip: '至少要有兩隻藍鵲在一起，才會拌嘴。' },
  'frog:call': { tip: '黃昏到清晨，雄蛙才會在水邊鳴叫。' },
  'frog:insect': { tip: '等飛蟲靠近樹蛙，牠會突然伸舌。' },
  'hare:shelter': { tip: '守在草坡的洞口旁，牠會自己鑽進去。' },
  'pangolin:dig': { tip: '蟻窩長大以後，穿山甲會循著氣味找過去。' },
  'pangolin:den': { tip: '跟著牠走到土丘洞口，牠會用前爪撥土。' },
  'civet:fruit': { tip: '守在結了榕果的樹旁，牠會爬上去吃。' },
  'leopardcat:hunt': { tip: '附近有鼠類出現時，跟緊石虎。' },
  'bear:honey': { tip: '守在有蜂巢的樹旁等黑熊過來。' },
  'turtle:nest': { tip: '海龜只在黃昏到清晨上岸，守住沙灘。' },
  'turtle:hatch': { tip: '有了龜卵以後，過一陣子小海龜會破殼。' },
  'turtle:rush': { tip: '小海龜破殼後會馬上衝向海面，相機先準備好。' },
  'whale:blow': { tip: '抹香鯨浮上來換氣時，會往左前方噴氣。' },
  'whale:dive': { tip: '換氣幾次之後，牠會翻起尾葉下潛。' },
  'muntjac:mark': { tip: '跟著山羌靠近樹幹，牠會低頭擦樹。' },
  'muntjac:drink': { tip: '守在水池旁，牠會走過來喝水。' },
};
const phases = { dusk: '黃昏', night: '夜裡' };

export function missionCopy(state, mission) {
  const { type, animal, behavior, area, level, goal, phase } = mission;
  const name = animal && getAnimal(animal).name;
  if (type === 'behavior') {
    const observed = getAnimal(animal).behaviors.find(item => item.key === behavior);
    if (!observed) return { icon: 'camera', title: `替${name}拍一張照片`, tip: `打開相機，點一下${name}就會跟著牠。`, go: { tab: 'photo', animal } };
    const visiting = animal === 'spoonbill' ? '先到潟湖邀請黑面琵鷺來訪。' : null;
    return { icon: 'camera', title: `拍到${name}「${observed.title}」`,
      tip: visiting ?? CONDITIONS[`${animal}:${behavior}`]?.tip ?? `跟著一隻${name}，等牠開始動作再按快門。`, go: { tab: 'photo', animal } };
  }
  if (type === 'phase') return { icon: 'camera', title: `在${phases[phase]}拍一張照片`, tip: '島上約 12 分鐘過一天，右上角會顯示現在的時段。', go: { tab: 'photo' } };
  if (type === 'framing') return { icon: 'camera', title: `拍 ${goal} 張構圖剛好的照片`, tip: '用滾輪、雙指或加減鈕調整遠近，取景框變綠時按快門。', go: { tab: 'photo' } };
  if (type === 'hearts') return { icon: 'heart', title: `親手收 ${goal} 顆愛心`, tip: '動物頭上冒出愛心時點一下。親手收比自動收多一倍以上。', go: { tab: 'home' } };
  if (type === 'litter') return { icon: 'bag', title: `清理 ${goal} 件垃圾`, tip: '垃圾會不時出現在棲地裡，點一下就能清掉。', go: { tab: 'home' } };
  if (type === 'upgrade') return { icon: 'mountain', title: `把${getHabitat(area).name}養到 Lv.${level}`, tip: '用生命力照顧棲地，長出更多植物，生命力也會變多。', go: { tab: 'manage', area } };
  return { icon: 'book', title: `答完${name}的觀察筆記`, tip: `打開圖鑑裡的${name}，讀完再回答兩題。`, go: { tab: 'guide', animal } };
}

const signature = ({ type, animal, behavior, area, phase }) => [type, animal, behavior, area, phase].filter(Boolean).join(':');

function candidates(state) {
  // Later ranks take more experience, so missions teach a little more as the island grows.
  const bonus = Object.keys(state.habitats).length;
  const pool = [], offer = (weight, mission) => pool.push({ weight, mission: { ...mission, xp: mission.xp + bonus } });
  for (const { id, behaviors } of ANIMALS) {
    if (!isAnimalUnlocked(state, id)) continue;
    const residents = LAGOON_ANIMALS.has(id) ? 6 : residentCount(state.habitats[getAnimalHabitat(id).id].animalLevel);
    const unseen = behaviors.filter(({ key }) => !state.photos[`${id}:${key}`] && residents >= (CONDITIONS[`${id}:${key}`]?.residents ?? 1));
    for (const { key, stars } of unseen) offer(6 / unseen.length * (4 - stars) / 2, { type: 'behavior', animal: id, behavior: key, goal: 1, xp: 10 + stars * 5 });
    if (familiarity(state, id).canAnswer) offer(5, { type: 'quiz', animal: id, goal: 1, xp: 5 });
  }
  for (const phase of Object.keys(phases)) offer(1, { type: 'phase', phase, goal: 1, xp: 15 });
  offer(2, { type: 'framing', goal: 2, xp: 15 });
  offer(2, { type: 'hearts', goal: 6 + 2 * Math.min(5, Object.keys(state.habitats).length), xp: 12 });
  offer(state.litter.length ? 3 : 1, { type: 'litter', goal: 2, xp: 12 });
  for (const { id } of HABITATS) {
    const entry = state.habitats[id];
    if (entry && entry.level + 2 <= MAX_HABITAT_LEVEL) offer(3 / Object.keys(state.habitats).length, { type: 'upgrade', area: id, level: entry.level + 2, goal: entry.level + 2, xp: 12 });
  }
  return pool;
}

function begin(state, mission) {
  const started = { ...mission, id: `m${++state.missionSerial}`, progress: 0 };
  // Something already done when the mission appears counts straight away.
  if (mission.type === 'upgrade') started.progress = Math.min(mission.goal, state.habitats[mission.area]?.level ?? 0);
  if (mission.type === 'quiz' && state.quizzes[mission.animal]) started.progress = 1;
  if (mission.type === 'behavior' && !mission.behavior && familiarity(state, mission.animal).caught) started.progress = 1;
  return started;
}

export function refillMissions(state, random = Math.random) {
  if (!Object.keys(state.habitats).length) return false;
  let added = false;
  if (state.tutorial < TUTORIAL.length) {
    if (!state.missions.length) { state.missions = [begin(state, { ...TUTORIAL[state.tutorial], tutorial: true })]; added = true; }
    return added;
  }
  while (state.missions.length < MISSION_SLOTS) {
    const taken = new Set(state.missions.map(signature)), kinds = new Map();
    for (const { type } of state.missions) kinds.set(type, (kinds.get(type) ?? 0) + 1);
    const pool = candidates(state).filter(({ mission }) => !taken.has(signature(mission)) && signature(mission) !== state.lastMission &&
      (kinds.get(mission.type) ?? 0) < (mission.type === 'behavior' ? 2 : 1));
    if (!pool.length) break;
    let pick = random() * pool.reduce((sum, { weight }) => sum + weight, 0);
    const { mission } = pool.find(({ weight }) => (pick -= weight) < 0) ?? pool.at(-1);
    state.missions = [...state.missions, begin(state, mission)];
    added = true;
  }
  return added;
}

// Tell the missions what just happened. Returns the ones this finished.
export function recordEvent(state, event) {
  const finished = [];
  for (const mission of state.missions) {
    if (mission.progress >= mission.goal) continue;
    let next = mission.progress;
    if (event.type === 'photo') {
      if (mission.type === 'behavior' && mission.animal === event.animal && (!mission.behavior || mission.behavior === event.behavior)) next = 1;
      if (mission.type === 'phase' && mission.phase === event.phase) next = 1;
      if (mission.type === 'framing' && event.framed) next++;
    } else if (event.type === 'upgrade') {
      if (mission.type === 'upgrade' && mission.area === event.area) next = Math.min(mission.goal, event.level);
    } else if (event.type === 'quiz') {
      if (mission.type === 'quiz' && mission.animal === event.animal) next = 1;
    } else if (event.type === mission.type) next += event.count ?? 1;
    if (next === mission.progress) continue;
    mission.progress = Math.min(mission.goal, next);
    if (mission.progress >= mission.goal) finished.push(mission);
  }
  return finished;
}

export function missionReward(state) {
  const reward = rates(state).heartRound * MISSION_ROUNDS;
  return reward > whole(10) ? reward : whole(10);
}

const dayKey = timestamp => { const day = new Date(timestamp); return `${day.getFullYear()}-${day.getMonth() + 1}-${day.getDate()}`; };

export function claimMission(state, id, timestamp = Date.now(), random = Math.random) {
  const mission = state.missions.find(item => item.id === id);
  if (!mission || mission.progress < mission.goal) return null;
  const hearts = missionReward(state);
  state.hearts += hearts;
  state.missions = state.missions.filter(item => item !== mission);
  state.lastMission = signature(mission);
  if (mission.tutorial) state.tutorial++;
  let promotion = gainXp(state, mission.xp), stamp = null;
  // One stamp for each day with a finished mission. Missing a day costs nothing: the card just waits.
  const today = dayKey(timestamp);
  if (!mission.tutorial && state.journal.day !== today) {
    state.journal = { day: today, stamps: state.journal.stamps + 1 };
    stamp = { stamps: state.journal.stamps, gift: 0n };
    if (state.journal.stamps >= JOURNAL_GOAL) {
      stamp.gift = rates(state).heartRound * JOURNAL_ROUNDS;
      state.hearts += stamp.gift;
      state.journal.stamps = 0;
      promotion = gainXp(state, JOURNAL_XP) ?? promotion;
    }
  }
  refillMissions(state, random);
  return { mission, hearts, xp: mission.xp, promotion, stamp };
}

export function swapMission(state, id, random = Math.random) {
  const mission = state.missions.find(item => item.id === id);
  if (!mission || mission.tutorial || mission.progress >= mission.goal) return false;
  state.missions = state.missions.filter(item => item !== mission);
  state.lastMission = signature(mission);
  refillMissions(state, random);
  return true;
}

export function readMissions(state, saved) {
  state.tutorial = Number.isInteger(saved.tutorial) ? Math.max(0, Math.min(TUTORIAL.length, saved.tutorial)) : 0;
  state.missionSerial = Number.isSafeInteger(saved.missionSerial) && saved.missionSerial >= 0 ? saved.missionSerial : 0;
  const { day, stamps } = saved.journal ?? {};
  if (typeof day === 'string' && Number.isInteger(stamps) && stamps >= 0 && stamps < JOURNAL_GOAL) state.journal = { day: day.slice(0, 10), stamps };
  const types = new Set(['behavior', 'phase', 'framing', 'hearts', 'litter', 'upgrade', 'quiz']);
  for (const item of Array.isArray(saved.missions) ? saved.missions.slice(0, MISSION_SLOTS) : []) {
    if (!types.has(item?.type) || typeof item.id !== 'string' || !/^m\d+$/.test(item.id)) continue;
    const { type, animal, behavior, phase, area, level, goal, xp, progress } = item;
    if (![goal, xp, progress].every(value => Number.isInteger(value) && value >= 0) || goal < 1 || goal > MAX_HABITAT_LEVEL || xp > 50) continue;
    if (['behavior', 'quiz'].includes(type) && (!getAnimal(animal) || !isAnimalUnlocked(state, animal))) continue;
    if (type === 'behavior' && behavior && !getAnimal(animal).behaviors.some(({ key }) => key === behavior)) continue;
    if (type === 'phase' && !phases[phase]) continue;
    if (type === 'upgrade' && !state.habitats[area]) continue;
    state.missions.push(JSON.parse(JSON.stringify({ id: item.id, type, animal, behavior, phase, area, level: type === 'upgrade' ? goal : undefined, goal, xp, progress: Math.min(goal, progress), tutorial: item.tutorial === true || undefined })));
  }
}
export const TUTORIAL_LENGTH = TUTORIAL.length;
