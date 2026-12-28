import { ACTIVE, ANIMALS, HABITATS, getAnimal, getAnimalHabitat, getHabitat, getPlant } from './data.js';
import { whole } from './amount.js';
import { BIRDS, flockOf, isTreeHere, treeOffers } from './birds.js';
import { MAX_HABITAT_LEVEL, dayKey, familiarity, gainXp, isAnimalUnlocked, isBird, rates, residentCount } from './game.js';

export const MISSION_SLOTS = 3;
export const JOURNAL_GOAL = 7;
// 每日調查: the first missions of a day teach the most. More can be done; they pay in 觀察點數.
export const DAILY_MISSIONS = 6;
const DAILY_XP = 30, EXTRA_PERCENT = .2;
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
  'magpie:squabble': { tip: '兩隻藍鵲靠得很近時，常會張嘴拌嘴。' }, 'magpie:fly': { tip: '藍鵲會一隻接一隻飛走，看到第一隻起飛就跟上去。' },
  'frog:call': { tip: '黃昏到清晨，雄蛙才會在水邊鳴叫。' }, 'frog:insect': { tip: '等飛蟲靠近樹蛙，牠會突然伸舌。' },
  'hare:shelter': { tip: '守在草坡的洞口旁，牠會自己鑽進去。' }, 'pangolin:dig': { tip: '守在紅土蟻窩旁，穿山甲會循著氣味找過去。' }, 'pangolin:den': { tip: '跟著牠走到土丘洞口，牠會用前爪撥土。' },
  'civet:fruit': { tip: '守在漿果叢或榕樹旁，牠會坐下來吃果子。' }, 'leopardcat:hunt': { tip: '附近有小老鼠出現時，跟緊石虎。' }, 'bear:honey': { tip: '守在大櫟樹旁，黑熊會站起來伸手找蜂巢。' },
  'turtle:nest': { tip: '海龜只在黃昏到清晨上岸，守住沙灘。' }, 'turtle:hatch': { tip: '有了龜卵以後，過一陣子小海龜會破殼。' }, 'turtle:rush': { tip: '小海龜破殼後會馬上衝向海面，相機先準備好。' },
  'whale:blow': { tip: '抹香鯨浮上來換氣時，會往左前方噴氣。' }, 'whale:dive': { tip: '換氣幾次之後，牠會翻起尾葉下潛。' }, 'muntjac:mark': { tip: '跟著山羌靠近樟樹，牠會低頭擦樹。' }, 'muntjac:drink': { tip: '守在水池旁，牠會走過來喝水。' },
  'macaque:groom': { residents: 2, tip: '至少要有兩隻獼猴，才會互相理毛。' }, 'macaque:climb': { tip: '守在白色的珊瑚礁岩旁邊。' }, 'sika:rub': { tip: '跟著鹿走到大樹旁，牠會低頭磨角。' }, 'boar:mud': { tip: '守在水池邊，野豬會在泥地打滾。' }, 'sambar:mud': { tip: '守在水池邊，水鹿會躺下來泡泥水。' }, 'sambar:drink': { tip: '守在水池邊，水鹿會低頭喝水。' },
  'serow:climb': { tip: '野山羊喜歡跳上矮一點的大理石岩。' }, 'serow:mark': { tip: '跟著牠靠近大理石岩，牠會低頭磨擦。' }, 'squirrel:climb': { tip: '鼯鼠落地後會走向最粗的紅檜。' }, 'squirrel:glide': { tip: '等牠爬到樹上，轉過身就要滑翔了。' }, 'marten:chase': { residents: 2, tip: '至少要有兩隻黃喉貂，才會互相追逐。' },
  'dolphin:calf': { residents: 3, tip: '等小海豚出生，就能拍到牠跟著媽媽游。' }, 'dolphin:leap': { tip: '白海豚換氣幾次之後，會突然躍出海面。' }, 'bat:fly': { tip: '狐蝠離開樹枝後會在榕林上空繞圈。' }, 'bat:feed': { tip: '黃昏以後，狐蝠會抬頭吃榕果。' }, 'spoonbill:fly': { tip: '整群琵鷺偶爾會起飛，繞潟湖一圈再降落。' },
  'eagle:soar': { tip: '抬高視角找找看，大冠鷲常在棲地上空盤旋。' }, 'pheasant:fly': { tip: '帝雉要換地方時才會起飛，跟著牠耐心等。' },
};
const phases = { dusk: '黃昏', night: '夜裡' };

export function missionCopy(state, mission) {
  const { type, animal, behavior, area, level, goal, phase } = mission;
  const name = animal && getAnimal(animal).name;
  if (type === 'behavior') {
    const observed = getAnimal(animal).behaviors.find(item => item.key === behavior);
    if (!observed) return { icon: 'camera', title: `替${name}拍一張照片`, tip: `打開相機，點一下${name}就會跟著牠。`, go: { tab: 'photo', animal } };
        return { icon: 'camera', title: `拍到${name}「${observed.title}」`,
      tip: CONDITIONS[`${animal}:${behavior}`]?.tip ?? `跟著一隻${name}，等牠開始動作再按快門。`, go: { tab: 'photo', animal } };
  }
  if (type === 'pair') return { icon: 'camera', title: '拍一張新的同框照', tip: '動物會到隔壁棲地串門子，鳥也會停在別人家裡。取景框裡有兩種動物時按快門。', go: { tab: 'photo' } };
  if (type === 'stars') return { icon: 'camera', title: `替${name}拍一張三顆星照片`, tip: `構圖剛好，再加上${name}活躍的時段（${ACTIVE[animal].map(phase => ({ day: '白天', dusk: '黃昏', night: '夜裡', dawn: '清晨' }[phase])).join('、')}），就有三顆星。`, go: { tab: 'photo', animal } };
  if (type === 'phase') return { icon: 'camera', title: `在${phases[phase]}拍一張照片`, tip: '島上約 12 分鐘過一天，右上角會顯示現在的時段。', go: { tab: 'photo' } };
  if (type === 'framing') return { icon: 'camera', title: `拍 ${goal} 張構圖剛好的照片`, tip: '用雙指或加減鈕調整遠近，取景框變綠時按快門。', go: { tab: 'photo' } };
  if (type === 'hearts') return { icon: 'heart', title: `親手收 ${goal} 顆愛心`, tip: '動物頭上冒出愛心時點一下。親手收比自動收多一倍以上。', go: { tab: 'home' } };
  if (type === 'litter') return { icon: 'bag', title: `清理 ${goal} 件垃圾`, tip: '垃圾會不時出現在棲地裡，點一下就能清掉。', go: { tab: 'home' } };
  if (type === 'tree') return { icon: 'leaf', title: `在${getHabitat(area).name}種一棵${getPlant(BIRDS[animal].plant).name}`, tip: flockOf(state, animal) ? `樹長大以後，會多一隻${name}飛來。` : `樹長大以後，${name}就會飛來。`, go: { tab: 'manage', area } };
  if (type === 'upgrade') return { icon: 'mountain', title: `把${getHabitat(area).name}養到 Lv.${level}`, tip: '用生命力照顧棲地，長出更多植物，生命力也會變多。', go: { tab: 'manage', area } };
  return { icon: 'book', title: `答對一題${name}的觀察筆記`, tip: `打開圖鑑裡的${name}，讀完筆記再回答。`, go: { tab: 'guide', animal } };
}

const signature = ({ type, animal, behavior, area, phase }) => [type, animal, behavior, area, phase].filter(Boolean).join(':');

function candidates(state) {
  // Later ranks take more experience, so missions teach a little more as the island grows.
  const bonus = Math.min(10, Object.keys(state.habitats).length);
  const pool = [], offer = (weight, mission) => pool.push({ weight, mission: { ...mission, xp: mission.xp + bonus } });
  for (const { id, behaviors } of ANIMALS) {
    if (!isAnimalUnlocked(state, id)) continue;
    const home = getAnimalHabitat(id), residents = isBird(id) || home.animal !== id ? 6 : residentCount(state.habitats[home.id].animalLevel);
    const unseen = behaviors.filter(({ key }) => !state.photos[`${id}:${key}`] && residents >= (CONDITIONS[`${id}:${key}`]?.residents ?? 1));
    for (const { key, rare } of unseen) offer(6 / unseen.length * (4 - rare) / 2, { type: 'behavior', animal: id, behavior: key, goal: 1, xp: 10 + rare * 3 });
    if (familiarity(state, id).canAnswer) offer(2.5, { type: 'quiz', animal: id, goal: 1, xp: 10 });
    if (behaviors.some(({ key }) => state.photos[`${id}:${key}`]?.stars < 3)) offer(1.2, { type: 'stars', animal: id, goal: 1, xp: 14 });
  }
  if (bonus > 2) offer(2, { type: 'pair', goal: 1, xp: 16 });
  for (const phase of Object.keys(phases)) offer(1, { type: 'phase', phase, goal: 1, xp: 15 });
  offer(2, { type: 'framing', goal: 2, xp: 15 });
  offer(2, { type: 'hearts', goal: 6 + 2 * Math.min(5, Object.keys(state.habitats).length), xp: 12 });
  offer(state.litter.length ? 3 : 1, { type: 'litter', goal: 2, xp: 12 });
  for (const { id } of HABITATS) {
    const entry = state.habitats[id];
    for (const { bird, tree } of treeOffers(state, id)) if (!tree) offer(3, { type: 'tree', area: id, animal: bird, goal: 1, xp: 12 });
    if (entry && entry.level + 2 <= MAX_HABITAT_LEVEL) offer(3 / Object.keys(state.habitats).length, { type: 'upgrade', area: id, level: entry.level + 2, goal: entry.level + 2, xp: 12 });
  }
  return pool;
}

function begin(state, mission) {
  const started = { ...mission, id: `m${++state.missionSerial}`, progress: 0 };
  // Something already done when the mission appears counts straight away.
  if (mission.type === 'upgrade') started.progress = Math.min(mission.goal, state.habitats[mission.area]?.level ?? 0);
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
      if (mission.type === 'stars' && mission.animal === event.animal && event.stars === 3) next = 1;
      if (mission.type === 'pair' && event.pair) next = 1;
      if (mission.type === 'framing' && event.framed) next++;
    } else if (event.type === 'upgrade') {
      if (mission.type === 'upgrade' && mission.area === event.area) next = Math.min(mission.goal, event.level);
    } else if (event.type === 'tree') {
      if (mission.type === 'tree' && mission.area === event.area && mission.animal === event.animal) next = 1;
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

export function claimMission(state, id, timestamp = Date.now(), random = Math.random) {
  const mission = state.missions.find(item => item.id === id);
  if (!mission || mission.progress < mission.goal) return null;
  const hearts = missionReward(state);
  state.hearts += hearts;
  state.missions = state.missions.filter(item => item !== mission);
  state.lastMission = signature(mission);
  if (mission.tutorial) state.tutorial++;
  const today = dayKey(timestamp); if (state.daily.day !== today) state.daily = { day: today, missions: 0 };
  const counted = mission.tutorial || state.daily.missions < DAILY_MISSIONS; if (!mission.tutorial) state.daily.missions++; const daily = !mission.tutorial && state.daily.missions === DAILY_MISSIONS;
  let xp = counted ? mission.xp : Math.max(1, Math.round(mission.xp * EXTRA_PERCENT)); if (daily) xp += DAILY_XP;
  let promotion = gainXp(state, xp), stamp = null;
  // One stamp for each day with a finished mission. Missing a day costs nothing: the card just waits.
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
  return { mission, hearts, xp, daily, counted, promotion, stamp };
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
  const types = new Set(['behavior', 'phase', 'framing', 'hearts', 'litter', 'upgrade', 'quiz', 'pair', 'stars', 'tree']);
  for (const item of Array.isArray(saved.missions) ? saved.missions.slice(0, MISSION_SLOTS) : []) {
    if (!types.has(item?.type) || typeof item.id !== 'string' || !/^m\d+$/.test(item.id)) continue;
    const { type, animal, behavior, phase, area, level, goal, xp, progress } = item;
    if (![goal, xp, progress].every(value => Number.isInteger(value) && value >= 0) || goal < 1 || goal > MAX_HABITAT_LEVEL || xp > 50) continue;
    if (['behavior', 'quiz', 'stars'].includes(type) && (!getAnimal(animal) || !isAnimalUnlocked(state, animal))) continue;
    if (type === 'behavior' && behavior && !getAnimal(animal).behaviors.some(({ key }) => key === behavior)) continue;
    if (type === 'phase' && !phases[phase]) continue;
    if (type === 'upgrade' && !state.habitats[area]) continue;
    if (type === 'tree' && (!BIRDS[animal]?.homes.includes(area) || !state.habitats[area] || progress < goal && isTreeHere(state, area, animal))) continue;
    state.missions.push(JSON.parse(JSON.stringify({ id: item.id, type, animal, behavior, phase, area, level: type === 'upgrade' ? goal : undefined, goal, xp, progress: Math.min(goal, progress), tutorial: item.tutorial === true || undefined })));
  }
}
export const dailyMissions = (state, timestamp = Date.now()) => state.daily.day === dayKey(timestamp) ? state.daily.missions : 0;
export const TUTORIAL_LENGTH = TUTORIAL.length;
