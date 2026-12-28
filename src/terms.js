// 二十四節氣: which one it is today, and the survey that goes with it. The day comes from the usual formula for this
// century; it is right to within a day.
const TERMS = [
  ['小寒', 5.4055, 'spoonbill', '最冷的時候到了，琵鷺在西南沿海的潟湖度冬。'], ['大寒', 20.12, 'frog', '天氣濕冷，臺北樹蛙還在水邊鳴叫。'],
  ['立春', 3.87, 'magpie', '春天開始，山櫻花陸續開放，藍鵲會來吃花蜜。'], ['雨水', 18.73, 'boar', '雨水多了，野豬在鬆軟的泥土裡翻找食物。'],
  ['驚蟄', 5.63, 'pangolin', '蟲子醒來了，正好是穿山甲找蟻窩的時候。'], ['春分', 20.646, 'barbet', '白天和黑夜一樣長，樹林裡都是五色鳥的叫聲。'],
  ['清明', 4.81, 'eagle', '天氣放晴，大冠鷲乘著上升氣流盤旋。'], ['穀雨', 20.1, 'sambar', '公水鹿的新角正在長，外面還包著一層絨毛。'],
  ['立夏', 5.52, 'turtle', '海水變暖，母海龜準備上岸產卵。'], ['小滿', 21.04, 'macaque', '果實漸漸成熟，獼猴的菜單越來越豐富。'],
  ['芒種', 5.678, 'fiddlercrab', '泥灘熱鬧起來，招潮蟹忙著揮大螯。'], ['夏至', 21.37, 'dolphin', '一年裡白天最長，風平浪靜時容易看見白海豚。'],
  ['小暑', 7.108, 'whale', '夏天海面比較平穩，是花東外海賞鯨的季節。'], ['大暑', 22.83, 'salmon', '平地最熱的時候，高山溪水還是冰涼的。'],
  ['立秋', 7.5, 'bat', '榕果一批批成熟，狐蝠在樹林間穿梭。'], ['處暑', 23.13, 'mudskipper', '暑氣慢慢退了，彈塗魚在泥灘上曬太陽。'],
  ['白露', 7.646, 'hare', '早晨草葉上有露水，野兔躲在草坡裡。'], ['秋分', 23.042, 'sika', '草坡轉黃，公鹿開始用角磨擦樹幹。'],
  ['寒露', 8.318, 'marten', '高山轉涼，黃喉貂在塔塔加一帶活動。'], ['霜降', 23.438, 'bear', '青剛櫟結果，黑熊忙著吃橡實準備過冬。'],
  ['立冬', 7.438, 'civet', '夜晚變長，白鼻心出門找果子的時間也長了。'], ['小雪', 22.36, 'pheasant', '高山起霧，霧裡特別容易遇見帝雉。'],
  ['大雪', 7.18, 'serow', '高山可能下雪，野山羊往低一點的岩壁移動。'], ['冬至', 21.94, 'leopardcat', '一年裡夜晚最長，石虎有更多時間找食物。'],
];
export const TERM_GOAL = 5;
// The day of the month a term starts on.
export function termDay(year, index) { const y = year % 100, leap = index < 4 ? Math.floor((y - 1) / 4) : Math.floor(y / 4); return Math.floor(y * .2422 + TERMS[index][1]) - leap; }
export function currentTerm(date = new Date()) {
  const month = date.getMonth(), year = date.getFullYear(), second = month * 2 + 1; let index = date.getDate() >= termDay(year, second) ? second : date.getDate() >= termDay(year, second - 1) ? second - 1 : second - 2, from = year;
  if (index < 0) { index = 23; from = year - 1; }
  const next = (index + 1) % 24, start = new Date(next === 0 ? from + 1 : from, Math.floor(next / 2), termDay(next === 0 ? from + 1 : from, next)), [name, , animal, text] = TERMS[index];
  return { id: `${from}-${index}`, index, name, animal, text, daysLeft: Math.max(1, Math.ceil((start - new Date(year, month, date.getDate())) / 86_400_000)) };
}
export const termName = index => TERMS[index]?.[0];
