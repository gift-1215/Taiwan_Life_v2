// 種樹引鳥. No bird simply turns up. First a feather lies in a home: one of them flew by and found nowhere to stop. The player
// plants what that bird looks for, it grows in real time, and when it stands there in flower or fruit the birds fly in
// from off the island. Every further tree brings one more.
import { getHabitat } from './data.js';
import { tidy, whole } from './amount.js';
import { TUTORIAL_LENGTH } from './missions.js';
import { gainXp, rates, restoredCount } from './game.js';

// `gap`: why it did not stay. `from`: how many homes have to be back first. `homes`: where it can be planted, by how high and how wooded the place is. `first`: how many come to the first tree.
export const BIRDS = {
  magpie: { plant: 'cherry', from: 1, first: 3, homes: ['foothill', 'fern-ridge', 'rift', 'gorge', 'rain-pool', 'ridge'],
    feather: '深藍色的長羽毛，末端一段是白的。是臺灣藍鵲的尾羽。', gap: '這裡的樹都還沒結果', why: '藍鵲什麼都吃，昆蟲、漿果和水果都愛。山櫻花開花、結果的時候會引來成群的鳥，是很好的誘鳥樹。', come: '一家子排成一列飛來了' },
  barbet: { plant: 'fig', from: 2, first: 2, homes: ['foothill', 'coral', 'fern-ridge', 'log-valley', 'rain-pool'],
    feather: '小小一根，翠綠色。是五色鳥身上的羽毛。', gap: '這裡的樹都還沒結果', why: '五色鳥幾乎不下到地面，吃的多半是樹上的小果實。雀榕一結果，整棵樹都是牠的餐桌。', come: '找到榕果了' },
  eagle: { plant: 'bischofia', from: 4, first: 1, homes: ['cape', 'log-valley', 'ridge'],
    feather: '又寬又大的褐色飛羽，中間橫著一條白帶。是大冠鷲的羽毛。', gap: '這裡沒有看得夠遠的枝頭', why: '大冠鷲打獵時，會停在樹林邊緣突出的枝頭，居高臨下等蛇出來。墾丁的調查發現，牠也常選高大的茄苳築巢。', come: '停上最高的枝頭了' },
  pheasant: { plant: 'raspberry', from: 8, first: 1, homes: ['mist', 'spring-creek', 'alpine', 'saddle', 'cloud-forest'],
    feather: '黑色的長羽毛，上面一道道白色橫紋。是黑長尾雉的尾羽。', gap: '這裡的地上沒有果子可吃', why: '帝雉在森林底層邊走邊找東西吃，嫩葉、漿果和小蟲都吃。貼著地面長的玉山懸鉤子，果子正好在牠的嘴邊。', come: '走出林子來吃果子了' },
};
export const BIRD_IDS = Object.keys(BIRDS);
export const isBird = id => id in BIRDS;
const MINUTE = 60_000;
// The first one is there within minutes; later ones take their time, also while the game is closed.
export const GROW_MINUTES = [3, 12, 30, 60, 120, 180];
// What a tree costs, in seconds of what the island earns.
const COST_SECONDS = [20, 90, 240, 480, 600];
// A home with a grown tree is livelier: birds carry seeds about.
export const TREE_BONUS = 10n;
export const TREE_XP = 12;
// Someone who is there may go and see them come; after this long they come all the same.
export const WAIT_MS = 45_000;

export const treeKey = (home, bird) => `${home}:${bird}`;
export const treesOf = state => Object.entries(state.trees).map(([key, tree]) => { const [home, bird] = key.split(':'); return { key, home, bird, ...tree }; });
export const isTreeHere = (state, home, bird) => !!state.trees[treeKey(home, bird)];
// How many of them live on the island now.
export function flockOf(state, bird) { const trees = BIRDS[bird].homes.filter(home => state.trees[treeKey(home, bird)]?.arrived).length; return (trees ? BIRDS[bird].first + trees - 1 : 0) + (state.lodgers.includes(bird) ? 1 : 0); }
// How many come to the next tree.
export const comingTo = (state, bird) => BIRDS[bird].homes.some(home => state.trees[treeKey(home, bird)]?.arrived) ? 1 : BIRDS[bird].first;
export const flocks = state => Object.fromEntries(BIRD_IDS.map(bird => [bird, flockOf(state, bird)]));
export const grownTrees = (state, home) => BIRD_IDS.filter(bird => state.trees[treeKey(home, bird)]?.arrived).length;
export const growthAt = (tree, now) => tree.arrived ? 1 : Math.max(0, Math.min(1, (now - tree.plantedAt) / Math.max(1, tree.ripeAt - tree.plantedAt)));

// The feather waiting to be found, in the newest home that suits the bird. The next kind follows once the last one has come.
export function featherNow(state) {
  if (state.tutorial < TUTORIAL_LENGTH) return null; const back = restoredCount(state);
  for (const bird of BIRD_IDS) { if (flockOf(state, bird)) continue; if (state.feathers.includes(bird)) return null; const home = back >= BIRDS[bird].from && [...BIRDS[bird].homes].reverse().find(id => state.habitats[id]); if (home) return { bird, home }; }
  return null;
}
export function takeFeather(state, bird) { if (!isBird(bird) || state.feathers.includes(bird)) return false; state.feathers = [...state.feathers, bird]; return true; }

// What can be planted in this home, and what already grows there.
export function treeOffers(state, home) { return state.habitats[home] ? BIRD_IDS.filter(bird => BIRDS[bird].homes.includes(home) && (state.feathers.includes(bird) || isTreeHere(state, home, bird))).map(bird => ({ bird, home, tree: state.trees[treeKey(home, bird)] ?? null })) : []; }
export function treeQuote(state, home, bird) {
  if (!state.habitats[home] || !BIRDS[bird]?.homes.includes(home) || isTreeHere(state, home, bird) || !state.feathers.includes(bird)) return null;
  const n = Object.keys(state.trees).length, energy = tidy(rates(state).energy * BigInt(COST_SECONDS[Math.min(n, COST_SECONDS.length - 1)])), cost = energy > whole(5) ? energy : whole(5);
  return { cost, minutes: GROW_MINUTES[Math.min(n, GROW_MINUTES.length - 1)], canPlant: state.energy >= cost };
}
export function plantTree(state, home, bird, now = Date.now()) {
  const quote = treeQuote(state, home, bird); if (!quote?.canPlant) return null;
  state.energy -= quote.cost; const tree = { plantedAt: now, ripeAt: now + quote.minutes * MINUTE, arrived: false }; state.trees = { ...state.trees, [treeKey(home, bird)]: tree }; return { ...tree, home, bird, ...quote };
}
// Grown, but its birds are still on their way.
export const ripeTrees = (state, now = Date.now()) => treesOf(state).filter(({ arrived, ripeAt }) => !arrived && now >= ripeAt);
export function welcome(state, key, now = Date.now()) {
  const tree = state.trees[key]; if (!tree || tree.arrived || now < tree.ripeAt) return null; const [home, bird] = key.split(':'), before = flockOf(state, bird), hearts = rates(state).heartRound * 3n;
  state.trees = { ...state.trees, [key]: { ...tree, arrived: true } }; state.hearts += hearts; return { home, bird, key, before, count: flockOf(state, bird), hearts, xp: TREE_XP, promotion: gainXp(state, TREE_XP) };
}

// Reads the trees of a save. In older ones birds came by themselves: those the player already knows stay, with a grown tree of
// their own where a home for it is back, and the others start with a feather.
export function readTrees(state, saved, now) {
  const when = v => Number.isSafeInteger(v) && v >= 0;
  if (saved.trees && typeof saved.trees === 'object') {
    state.feathers = Array.isArray(saved.feathers) ? BIRD_IDS.filter(bird => saved.feathers.includes(bird)) : []; state.lodgers = Array.isArray(saved.lodgers) ? BIRD_IDS.filter(bird => saved.lodgers.includes(bird)) : [];
    for (const [key, tree] of Object.entries(saved.trees)) { const [home, bird] = key.split(':'); if (!state.habitats[home] || !BIRDS[bird]?.homes.includes(home) || !when(tree?.plantedAt) || !when(tree.ripeAt)) continue; const plantedAt = Math.min(now, tree.plantedAt); state.trees[treeKey(home, bird)] = { plantedAt, ripeAt: Math.max(plantedAt, Math.min(tree.ripeAt, plantedAt + GROW_MINUTES.at(-1) * MINUTE)), arrived: tree.arrived === true }; if (!state.feathers.includes(bird)) state.feathers.push(bird); }
    return;
  }
  state.birdNews = Object.keys(state.habitats).length > 0;
  for (const bird of BIRD_IDS) {
    if (!Object.keys(saved.photos ?? {}).some(key => key.startsWith(`${bird}:`)) && !saved.quizzes?.[bird]) continue; state.feathers.push(bird);
    const home = BIRDS[bird].homes.find(id => state.habitats[id]); if (home) { const at = Math.min(now, state.habitats[home].restoredAt); state.trees[treeKey(home, bird)] = { plantedAt: at, ripeAt: at, arrived: true }; } else state.lodgers.push(bird);
  }
}
export const nameOfHome = id => getHabitat(id).name;
