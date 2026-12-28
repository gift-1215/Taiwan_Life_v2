// The map. Taiwan lies on its side, seen from the west: north is to the left (-x), south to the right (+x),
// the Strait is nearest to the viewer (+z) and the Pacific is at the back (-z). A real longitude and latitude
// can be used anywhere through `mapPoint`.
export const BOUNDS = { x0: -236, x1: 236, z0: -128, z1: 128 };
export const DEGREE = 130, EASTING = 119, SEA = -.16;
export const mapPoint = (lon, lat) => [(23.6 - lat) * DEGREE, (121 - lon) * EASTING];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
export const smooth = (t, a, b) => { const u = clamp((t - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
export function noise(x, z, seed = 0) {
  const hash = (a, b) => { let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(seed, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const a = Math.floor(x), b = Math.floor(z), u = smooth(x - a, 0, 1), v = smooth(z - b, 0, 1);
  return mix(mix(hash(a, b), hash(a + 1, b), u), mix(hash(a, b + 1), hash(a + 1, b + 1), u), v);
}
export const randomFrom = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// Clockwise on a normal map, from Cape Fugui round the east coast to Eluanbi and back up the west.
const shore = [
  [121.54,25.30],[121.63,25.235],[121.70,25.20],[121.76,25.15],[121.84,25.13],[121.93,25.12],[122.01,25.01],[121.94,24.93],[121.86,24.87],[121.825,24.76],
  [121.84,24.66],[121.88,24.59],[121.84,24.50],[121.79,24.40],[121.76,24.31],[121.68,24.19],[121.64,24.08],[121.62,23.96],[121.58,23.82],[121.53,23.65],
  [121.50,23.47],[121.44,23.29],[121.39,23.12],[121.32,22.98],[121.24,22.85],[121.17,22.75],[121.08,22.65],[121.00,22.54],[120.95,22.42],[120.91,22.29],
  [120.90,22.17],[120.89,22.05],[120.89,21.95],[120.86,21.89],[120.81,21.93],[120.77,21.96],[120.70,21.91],[120.67,22.02],[120.68,22.12],[120.65,22.24],
  [120.60,22.34],[120.54,22.41],[120.47,22.45],[120.37,22.50],[120.29,22.57],[120.25,22.69],[120.20,22.82],[120.15,22.94],[120.06,23.03],[120.03,23.13],
  [120.09,23.28],[120.12,23.42],[120.11,23.56],[120.16,23.70],[120.23,23.83],[120.31,23.94],[120.41,24.06],[120.48,24.19],[120.53,24.29],[120.61,24.42],
  [120.69,24.54],[120.78,24.67],[120.88,24.80],[120.97,24.91],[121.07,25.02],[121.18,25.10],[121.31,25.12],[121.40,25.16],[121.45,25.22],
];
// Corners are rounded off: the outline is a smooth curve through the points.
export const rounded = (points, parts = 3) => points.flatMap((p, i) => { const n = points.length, a = points[(i + n - 1) % n], b = points[(i + 1) % n], c = points[(i + 2) % n]; return Array.from({ length: parts }, (_, k) => { const t = k / parts; return [0, 1].map(d => .5 * (2 * p[d] + (b[d] - a[d]) * t + (2 * a[d] - 5 * p[d] + 4 * b[d] - c[d]) * t * t + (3 * p[d] - a[d] - 3 * b[d] + c[d]) * t * t * t)); }); });
export const COAST = rounded(shore.map(point => mapPoint(...point)), 2);
const SANDY = (z, x) => z > -8 && x > -165;

const ring = (x, z, rx, rz, seed, count = 11) => Array.from({ length: count }, (_, i) => { const a = (i + .3) / count * Math.PI * 2, r = .92 + noise(i * 3.1, seed * 5.3, seed) * .22; return [x + Math.cos(a) * rx * r, z + Math.sin(a) * rz * r]; });
const isle = (lon, lat, rx, rz, seed) => { const [x, z] = mapPoint(lon, lat); return rounded(ring(x, z, rx, rz, seed), 2); };
export const ISLES = [
  { id: 'green', name: '綠島', outline: isle(121.49, 22.66, 21, 17, 3) }, { id: 'orchid', name: '蘭嶼', outline: isle(121.56, 22.06, 23, 18, 7) },
  { id: 'guishan', name: '龜山島', outline: isle(122.02, 24.80, 7, 5, 11) }, { id: 'liuqiu', name: '小琉球', outline: isle(120.31, 22.33, 6, 5, 13) },
];

export function polygonDistance(polygon, x, z) {
  let inside = false, best = Infinity;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, az] = polygon[j], [bx, bz] = polygon[i], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), d = (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2;
    if (d < best) best = d;
    if ((az > z) !== (bz > z) && x < ax + dx * (z - az) / dz) inside = !inside;
  }
  return Math.sqrt(best) * (inside ? 1 : -1);
}
const boxed = polygon => ({ polygon, x0: Math.min(...polygon.map(p => p[0])), x1: Math.max(...polygon.map(p => p[0])), z0: Math.min(...polygon.map(p => p[1])), z1: Math.max(...polygon.map(p => p[1])) });
const near = (b, x, z, m) => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m;
const mainland = boxed(COAST), isles = ISLES.map(({ outline }) => boxed(outline));

// Heights of the flat steps the whole island is built from.
export const STEPS = [.9, 3.6, 7.4, 11.8, 16.4];
// The central range: [longitude, latitude, half width of each step from the first hills to the peaks].
const range = [
  [121.52,24.88, 20,6,-6,-20],[121.36,24.60, 33,19,6,-8],[121.20,24.38, 45,30,17,7],[121.13,24.00, 45,31,18,8],[121.00,23.62, 46,31,18,9],[120.96,23.34, 44,29,17,10],
  [120.88,23.00, 36,22,10,-4],[120.76,22.62, 25,12,-2,-12],[120.80,22.32, 13,4,-8,-16],[120.82,22.14, 6,-4,-14,-20],
].map(([lon, lat, ...r]) => ({ at: mapPoint(lon, lat), r }));
// Summits that rise above the highest terrace: [x, z, radius, height].
export const PEAKS = [[9, -12, 12.5, 12], [-104, -57, 13, 11], [124, 20, 11, 9]];
// The ground with the summits on it: what a camera or a bird has to stay clear of. (Same slope as makePeaks in flora.js, `slack` makes them a little wider.)
export function surfaceAt(x, z, slack = 1.14) { let y = groundAt(x, z); for (const [px, pz, r, h] of PEAKS) { const t = Math.hypot(x - px, z - pz) / (r * slack); if (t < 1) y = Math.max(y, STEPS[Math.max(1, stepAt(px, pz))] - .6 + h * (1 - (t * t * .32 + t * .68))); } return y; }
const outliers = [
  { a: mapPoint(121.55, 25.19), b: mapPoint(121.62, 25.14), r: [12, 4, -9, -20] }, { a: mapPoint(121.42, 23.42), b: mapPoint(121.33, 23.10), r: [7, 0, -9, -20] },
];

// Every place an animal calls home. `step` is the terrace it stands on and `lift` how far its floor rises above
// that; outlines are given around the centre. Order is the order they are found in: once round the island, then
// up into the mountains, then out to sea.
const shape = (points, k = 1) => points.map(([x, z]) => [x * k, z * k]);
export const SITES = {
  foothill: { lon: 120.72, lat: 24.00, step: 1, lift: .7, outline: shape([[-18,-1],[-15,-8],[-6,-13],[4,-14],[13,-10],[18,-2],[16,6],[10,11],[1,13],[-9,12],[-16,6]]) },
  dune: { lon: 120.27, lat: 23.68, step: 0, lift: .5, outline: shape([[-18,1],[-16,-6],[-9,-11],[1,-12],[11,-10],[18,-4],[18,3],[11,9],[1,11],[-10,10]]) },
  'spoonbill-lagoon': { lon: 120.14, lat: 23.12, step: 0, lift: .25, outline: shape([[-18,-2],[-14,-9],[-3,-11],[8,-10],[17,-5],[18,2],[12,8],[2,10],[-8,9],[-16,5]]) },
  coral: { lon: 120.40, lat: 22.68, step: 1, lift: 1.0, outline: shape([[-17,0],[-14,-8],[-5,-12],[5,-12],[14,-8],[17,1],[13,8],[5,12],[-5,11],[-14,7]]) },
  'fern-ridge': { lon: 120.63, lat: 22.46, step: 1, lift: .7, outline: shape([[-15,1],[-13,-7],[-5,-12],[5,-13],[13,-9],[16,-2],[14,6],[7,11],[-2,12],[-11,8]]) },
  cape: { lon: 120.785, lat: 22.06, step: 0, lift: 1.1, outline: shape([[-18,0],[-15,-7],[-6,-10],[5,-10],[14,-7],[17,0],[13,6],[5,9],[-6,9],[-15,6]]) },
  'log-valley': { lon: 121.02, lat: 22.88, step: 0, lift: 1.2, outline: shape([[-18,2],[-16,-6],[-8,-11],[2,-12],[12,-10],[17,-3],[16,5],[9,10],[-1,12],[-11,10]]) },
  rift: { lon: 121.418, lat: 23.665, step: 0, lift: .7, outline: shape([[-19,0],[-16,-7],[-6,-10],[6,-10],[16,-7],[19,0],[15,7],[5,10],[-6,10],[-15,7]]) },
  gorge: { lon: 121.515, lat: 24.19, step: 2, lift: .8, outline: shape([[-17,1],[-15,-8],[-6,-12],[4,-13],[14,-9],[17,0],[14,7],[5,11],[-5,11],[-14,8]]) },
  mist: { lon: 121.47, lat: 24.68, step: 2, lift: .6, outline: shape([[-17,0],[-15,-7],[-7,-12],[4,-12],[13,-9],[17,-1],[15,7],[6,12],[-5,12],[-14,8]]) },
  'rain-pool': { lon: 121.38, lat: 25.00, step: 1, lift: .5, outline: shape([[-16,0],[-14,-8],[-6,-12],[5,-12],[14,-9],[17,-1],[14,7],[6,12],[-4,12],[-13,8]]) },
  ridge: { lon: 120.86, lat: 24.45, step: 1, lift: 1.2, outline: shape([[-17,1],[-15,-7],[-8,-12],[3,-13],[13,-10],[18,-3],[16,5],[8,11],[-2,12],[-12,9]]) },
  'spring-creek': { lon: 121.27, lat: 24.36, step: 3, lift: .6, outline: shape([[-19,0],[-16,-8],[-7,-12],[5,-13],[15,-9],[19,-1],[16,7],[7,12],[-5,12],[-15,8]]) },
  alpine: { lon: 121.22, lat: 23.98, step: 3, lift: .8, outline: shape([[-18,1],[-16,-7],[-8,-12],[4,-13],[14,-9],[18,-1],[16,7],[7,12],[-4,12],[-14,9]]) },
  saddle: { lon: 120.84, lat: 23.66, step: 2, lift: .8, outline: shape([[-17,0],[-14,-8],[-5,-12],[6,-12],[14,-8],[17,0],[14,8],[5,12],[-5,12],[-14,8]]) },
  'cloud-forest': { lon: 121.05, lat: 23.30, step: 3, lift: .8, outline: shape([[-19,1],[-17,-7],[-9,-13],[3,-14],[14,-11],[19,-3],[17,6],[9,12],[-2,13],[-13,9]]) },
  estuary: { lon: 120.13, lat: 24.10, sea: true, rx: 24, rz: 15 },
  grove: { lon: 121.49, lat: 22.66, step: 0, lift: .8, outline: shape([[-15,0],[-12,-7],[-4,-10],[5,-10],[13,-6],[15,1],[11,7],[3,10],[-6,9],[-13,6]]) },
  'turtle-shore': { lon: 121.475, lat: 22.06, step: 0, lift: .2, outline: shape([[-17,0],[-13,-8],[-4,-11],[6,-11],[14,-7],[17,1],[12,9],[3,12],[-7,11],[-14,7]]) },
  'deep-water': { lon: 122.02, lat: 23.62, sea: true, rx: 34, rz: 20 },
};
export const SITE_ORDER = Object.keys(SITES);
for (const [i, site] of Object.values(SITES).entries()) {
  [site.x, site.z] = mapPoint(site.lon, site.lat); site.id = SITE_ORDER[i]; site.region = i;
  if (site.sea) { site.floor = SEA; continue; }
  site.floor = STEPS[site.step] + site.lift; site.polygon = rounded(site.outline.map(([x, z]) => [site.x + x, site.z + z]), 3);
  Object.assign(site, boxed(site.polygon)); site.rx = (site.x1 - site.x0) / 2; site.rz = (site.z1 - site.z0) / 2;
}
const lands = Object.values(SITES).filter(site => !site.sea);
export const siteDistance = (site, x, z) => site.sea ? 1 - Math.hypot((x - site.x) / site.rx, (z - site.z) / site.rz) : polygonDistance(site.polygon, x, z);

// For each square of a coarse grid, the few stretches of coast that can be the nearest.
const SQUARE = 10, squares = new Map(), pieces = COAST.map((b, i) => { const a = COAST[(i + COAST.length - 1) % COAST.length]; return [a[0], a[1], b[0] - a[0], b[1] - a[1]]; });
const toPiece = ([ax, az, dx, dz], x, z) => { const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
function coastDistance(x, z) {
  const i = Math.floor(x / SQUARE), j = Math.floor(z / SQUARE), key = i * 1000 + j; let list = squares.get(key);
  if (!list) { const cx = (i + .5) * SQUARE, cz = (j + .5) * SQUARE, far = pieces.map(p => toPiece(p, cx, cz)), least = Math.min(...far) + SQUARE * 1.42; list = pieces.filter((_, n) => far[n] <= least); squares.set(key, list); }
  let best = Infinity, inside = false; for (const piece of list) { const d = toPiece(piece, x, z); if (d < best) best = d; }
  for (const [ax, az, dx, dz] of pieces) if ((az > z) !== (az + dz > z) && x < ax + dx * (z - az) / dz) inside = !inside;
  return inside ? best : -best;
}
// Where 大甲溪 meets the Strait the coast opens like a funnel, and the sea reaches a little way up the river.
const MOUTH = [[-78.4, 53, 1.2], [-76, 57.5, 2.6], [-74.2, 61, 5.0], [-73.4, 65, 9.5]];
function inlet(land, x, z) {
  if (x < -98 || x > -50 || z < 44 || z > 82) return land; let open = 99;
  for (let i = 0; i < MOUTH.length - 1; i++) { const [ax, az, ra] = MOUTH[i], [bx, bz, rb] = MOUTH[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1); open = Math.min(open, Math.hypot(x - ax - dx * t, z - az - dz * t) - mix(ra, rb, t)); }
  const h = Math.max(0, 6 - Math.abs(land - open)) / 6; return Math.min(land, open) - h * h * 1.5;
}
// Distance to the sea, positive on land.
export function landDistance(x, z) {
  let best = near(mainland, x, z, 26) ? inlet(coastDistance(x, z), x, z) : -26;
  for (const isle of isles) if (near(isle, x, z, 26)) best = Math.max(best, polygonDistance(isle.polygon, x, z));
  return best;
}

function ridge(k, x, z) {
  let best = -99;
  const strip = (ax, az, bx, bz, ra, rb) => { const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), cz = az + dz * t, off = z - cz; best = Math.max(best, mix(ra, rb, t) * (off < 0 ? .60 : 1) - Math.hypot(x - ax - dx * t, off)); };
  for (let i = 0; i < range.length - 1; i++) strip(...range[i].at, ...range[i + 1].at, range[i].r[k], range[i + 1].r[k]);
  for (const { a, b, r } of outliers) strip(...a, ...b, r[k], r[k]);
  return best + (noise(x * .062, z * .062, 40 + k) - .5) * 13;
}
const OUTLOOK = .58, blend = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k * .25; }; // The lower of two, with the corner between them rounded off.
// Positive where the ground stands at least as high as step `k` (0 is the shore itself).
export function stepField(k, x, z) {
  const land = landDistance(x, z);
  if (k === 0) return land;
  let value = Math.min(ridge(k - 1, x, z), land - 5 - k * 2.5);
  // The land in front of a home stays low enough to look over: the view always comes down at the same angle.
  let open = 99;
  for (const site of lands) if (k > site.step && z > site.z && near(site, x, z, 22)) open = Math.min(open, Math.max(Math.abs(x - site.x) - site.rx - 2, z - site.z1 - (STEPS[k] - site.floor) / OUTLOOK) + (noise(x * .11, z * .11, 77) - .5) * 3);
  value = blend(value, open, 6);
  for (const site of lands) {
    if (!near(site, x, z, 16)) continue;
    const away = polygonDistance(site.polygon, x, z), around = away + 4.5 + k * .8;
    value = k <= site.step ? Math.max(value, open < 0 ? blend(around, Math.max(away + 1.6, open), 5) : around) : Math.min(value, -around - 3);
  }
  return value;
}
// The terraces on a grid, worked out once: the ground mesh is drawn from it and feet are placed by it.
export const GRID = 2;
let grid = null;
export function terraces() {
  if (grid) return grid;
  const { x0, z0, x1, z1 } = BOUNDS, nx = Math.ceil((x1 - x0) / GRID), nz = Math.ceil((z1 - z0) / GRID), row = nx + 1, land = new Float32Array(row * (nz + 1)), fields = [land];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) land[j * row + i] = landDistance(x0 + i * GRID, z0 + j * GRID);
  for (let k = 1; k < STEPS.length; k++) {
    const f = new Float32Array(land.length), below = fields[k - 1], seen = new Uint8Array(land.length);
    for (let n = 0; n < f.length; n++) f[n] = below[n] <= 0 ? Math.min(-1, below[n]) : Math.min(below[n], stepField(k, x0 + n % row * GRID, z0 + Math.floor(n / row) * GRID));
    // Rounded off, so no terrace ends in a sharp corner.
    for (let pass = 0; pass < 3; pass++) for (const side of [1, row]) { const old = f.slice(); for (let n = side; n < f.length - side; n++) f[n] = old[n] * .5 + (old[n - side] + old[n + side]) * .25; }
    for (let n = 0; n < f.length; n++) f[n] = below[n] <= 0 ? Math.min(-1, below[n]) : Math.min(below[n], f[n]);
    // Slivers too small to stand on are left out.
    for (let n = 0; n < f.length; n++) { if (f[n] <= 0 || seen[n]) continue; const patch = [n]; seen[n] = 1; for (let q = 0; q < patch.length; q++) for (const m of [patch[q] - 1, patch[q] + 1, patch[q] - row, patch[q] + row]) if (m >= 0 && m < f.length && f[m] > 0 && !seen[m]) { seen[m] = 1; patch.push(m); } if (patch.length < 22) for (const m of patch) f[m] = -1; }
    fields.push(f);
  }
  return grid = { x0, z0, nx, nz, step: GRID, land, fields };
}
const sampled = (f, x, z) => { const { x0, z0, nx, nz } = grid, u = clamp((x - x0) / GRID, 0, nx - .001), v = clamp((z - z0) / GRID, 0, nz - .001), i = Math.floor(u), j = Math.floor(v), n = j * (nx + 1) + i; return mix(mix(f[n], f[n + 1], u - i), mix(f[n + nx + 1], f[n + nx + 2], u - i), v - j); };
// The coast exactly as the ground is drawn.
export function drawnCoast(x, z) { const { fields, x0, z0, nx, nz } = terraces(); return x > x0 && z > z0 && x < x0 + nx * GRID && z < z0 + nz * GRID ? sampled(fields[0], x, z) : landDistance(x, z); }
export function stepAt(x, z) {
  const { fields } = terraces();
  if (sampled(fields[0], x, z) <= 0) return -1;
  let k = 0; while (k < 4 && sampled(fields[k + 1], x, z) > 0) k++;
  return k;
}
export const isSandy = (x, z) => SANDY(z, x) || isles.slice(0, 2).some(isle => near(isle, x, z, 6));
export function siteAt(x, z, margin = 0) { return lands.find(site => near(site, x, z, 2 - margin) && polygonDistance(site.polygon, x, z) > margin) ?? null; }

// Which home's colours the open land around a point belongs to.
const homes = Object.values(SITES);
export function regionDistances(x, z) { const u = x + (noise(x * .07, z * .07, 61) - .5) * 15, v = z + (noise(x * .07 + 9, z * .07, 62) - .5) * 15; return homes.map(site => Math.hypot(u - site.x, (v - site.z) * 1.15) + (site.sea ? 26 : 0)); }
export function regionOf(x, z) { const d = regionDistances(x, z); let best = 0; for (let i = 1; i < d.length; i++) if (d[i] < d[best]) best = i; return best; }

export const REACH = { x0: -252, x1: 252, z0: -150, z1: 142 };

// 大甲溪: from the salmon's valley down the terraces to the Strait. [x, z, half width]
const salmon = SITES['spring-creek'];
const COURSE = [[salmon.x - 1, salmon.z + 9, 1.9],[salmon.x + 2, salmon.z + 16, 1.9],[-93, -9, 2.0],[-88, 1, 2.1],[-84, 9, 2.2],[-86, 18, 2.3],[-83, 27, 2.4],[-79, 36, 2.6],[-80, 46, 2.8],[-78, 54, 3.0],[-74, 61, 3.4],[-72.6, 68, 6.4]];
// One soft line through those points.
export const RIVER = COURSE.slice(0, -1).flatMap((b, i) => { const a = COURSE[Math.max(0, i - 1)], c = COURSE[i + 1], d = COURSE[Math.min(COURSE.length - 1, i + 2)]; return Array.from({ length: 5 }, (_, n) => { const t = n / 5; return [0, 1, 2].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)); }); }).concat([COURSE.at(-1)]);
export function riverDistance(x, z) {
  let best = 99; if (x < -120 || x > -50 || z < -40) return best;
  for (let i = 0; i < RIVER.length - 1; i++) { const [ax, az, ra] = RIVER[i], [bx, bz, rb] = RIVER[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1); best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t) - mix(ra, rb, t)); }
  return best;
}

// Water inside a home: [x, z, half width, half depth, how far the surface lies below the floor, depth].
export const POOLS = {
  foothill: [[7.5, 3.2, 3.6, 2.4]], 'rain-pool': [[1.0, 1.6, 6.8, 4.6]], rift: [[8.5, 2.2, 4.2, 2.6]], alpine: [[6.0, 1.8, 5.2, 3.0]], 'cloud-forest': [[9.5, 3.4, 3.4, 2.3]],
  'spring-creek': [[0, 2.4, 14.5, 4.2]], 'spoonbill-lagoon': [[-1.5, .8, 12.5, 6.2]], cape: [[9.5, 1.5, 3.0, 2.0]],
};
// Wallows: patches of wet mud to roll in.
export const MUD = { rift: [1.0, 4.9, 2.7, 1.9], alpine: [-3.6, 4.6, 2.9, 2.0] };
export const poolDistance = ([px, pz, rx, rz], x, z) => (Math.hypot((x - px) / rx, (z - pz) / rz) - 1) * Math.min(rx, rz) + (noise(x * .55 + px, z * .55, 21) - .5) * .9;
export const poolsOf = id => POOLS[id] ?? [];
const depthOf = { 'spoonbill-lagoon': .34, 'spring-creek': 1.15 };
export const poolDepth = id => depthOf[id] ?? .75;
export const waterLevel = site => site.floor - (site.id === 'spoonbill-lagoon' ? .16 : .20);

// The floor inside a home, with its pools sunk into it.
export function siteFloor(site, x, z) {
  const lx = x - site.x, lz = z - site.z; let y = site.floor;
  if (site.id === 'turtle-shore') return beachAt(site, lx, lz);
  for (const pool of poolsOf(site.id)) { const d = poolDistance(pool, lx, lz); if (d < .5) y = Math.min(y, site.floor - poolDepth(site.id) * smooth(-d, -.5, 1.4)); }
  return y;
}
// The turtles' cove is one long slope of sand from the trees down to the water in front.
export const beachAt = (site, lx, lz) => mix(SEA - .55, site.floor + .5, smooth(-lz - (lx / site.rx) ** 2 * 5 + Math.sin(lx * .5) * .25, -11.0, 4.5));
// The river lies in a shallow bed through the beach and comes down to the level of the sea before it gets there.
export const riverLevel = z => mix(STEPS[0] + .02, SEA + .08, smooth(z, 43, 57));
export function shoreHeight(land, x, z) {
  const y = isSandy(x, z) ? Math.min(STEPS[0], SEA + .05 + land * .24) : STEPS[0]; if (x < -96 || x > -52 || z < 40 || z > 80) return y;
  const d = riverDistance(x, z); return d > 2.4 ? y : Math.min(y, mix(y, Math.max(riverLevel(z) - .12, land > 0 ? SEA + .035 : -9), smooth(-d, -1.9, .35)));
}

// The open ground, without homes' own floors or trails.
export function openGround(x, z) {
  const step = stepAt(x, z);
  return step < 0 ? SEA - 1 : step === 0 ? shoreHeight(landDistance(x, z), x, z) : STEPS[step];
}
export function rawGround(x, z) { const site = siteAt(x, z); return site ? siteFloor(site, x, z) : openGround(x, z); }

// Trails join neighbouring homes. They climb from terrace to terrace on banks of earth, so an animal that goes
// visiting always walks and never jumps a cliff. Points are given between the two homes.
const LINKS = [
  ['foothill', 'saddle'], ['foothill', 'dune', [-34, 62]], ['saddle', 'cloud-forest'], ['cloud-forest', 'log-valley', [75, 11]], ['coral', 'fern-ridge'], ['fern-ridge', 'cape', [176, 38]], ['gorge', 'rift', [-51, -57]],
  ['alpine', 'spring-creek'], ['spring-creek', 'gorge', [-96, -55]], ['spring-creek', 'ridge', [-118, -8]], ['mist', 'rain-pool'], ['mist', 'spring-creek', [-122, -50]], ['saddle', 'alpine', [-32, 2]], ['coral', 'spoonbill-lagoon', [92, 90]], ['dune', 'spoonbill-lagoon', [28, 92]],
];
const GRADE = .46;
export const TRAIL_WIDTH = 1.5;
let trails = null;
export function getTrails() {
  return trails ??= LINKS.map(layTrail);
}
export function layTrail([a, b, ...via]) {
  {
    const from = SITES[a], to = SITES[b], knots = [[from.x, from.z], ...via, [to.x, to.z]], points = [];
    for (let i = 0; i < knots.length - 1; i++) { const [ax, az] = knots[i], [bx, bz] = knots[i + 1], long = Math.hypot(bx - ax, bz - az), n = Math.ceil(long / .8), nx = -(bz - az) / long, nz = (bx - ax) / long; for (let k = i ? 1 : 0; k <= n; k++) { const t = k / n, sway = Math.sin(t * Math.PI) * Math.sin(t * Math.PI * 2 + i) * Math.min(5, long * .08); points.push([ax + (bx - ax) * t + nx * sway, az + (bz - az) * t + nz * sway]); } }
    // Only the part outside both homes is trail.
    let first = points.findIndex(([x, z]) => polygonDistance(from.polygon, x, z) < 1.5), last = points.length - 1 - [...points].reverse().findIndex(([x, z]) => polygonDistance(to.polygon, x, z) < 1.5);
    const path = points.slice(Math.max(0, first), last + 1), ground = path.map(([x, z], i) => {
      // Looks about a little as well, so the corner of a terrace between two points is not walked through.
      let y = rawGround(x, z); if (i < 3 || i > path.length - 4) return y; const [ax, az] = path[i - 1], [bx, bz] = path[i + 1], sx = (bz - az) * .35, sz = -(bx - ax) * .35;
      for (const t of [-.5, -.25, .25, .5]) y = Math.max(y, rawGround(x + (bx - ax) * t, z + (bz - az) * t)); return Math.max(y, rawGround(x + sx, z + sz), rawGround(x - sx, z - sz));
    }), height = ground.map(v => v);
    for (let i = 0; i < path.length; i++) for (let j = Math.max(0, i - 26); j < Math.min(path.length, i + 27); j++) { const d = Math.abs(i - j) * .8; height[i] = Math.max(height[i], ground[j] - d * GRADE); }
    // One continuous line: ends meet the homes' floors.
    return { a, b, points: path.map(([x, z], i) => [x, height[i], z]), ground, x0: Math.min(...path.map(p => p[0])) - 3, x1: Math.max(...path.map(p => p[0])) + 3, z0: Math.min(...path.map(p => p[1])) - 3, z1: Math.max(...path.map(p => p[1])) + 3 };
  }
}
export function trailAt(x, z, width = TRAIL_WIDTH) {
  let best = null, distance = width;
  for (const trail of getTrails()) {
    if (x < trail.x0 || x > trail.x1 || z < trail.z0 || z > trail.z1) continue;
    for (let i = 0; i < trail.points.length - 1; i++) {
      const [ax, ay, az] = trail.points[i], [bx, by, bz] = trail.points[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d < distance) { distance = d; best = { trail, y: ay + (by - ay) * t, d }; }
    }
  }
  return best;
}

// Where feet touch the ground, anywhere on the map.
export function groundAt(x, z) { const y = rawGround(x, z), trail = trailAt(x, z, 2.5); return trail && trail.y > y ? mix(trail.y, y, smooth(trail.d, 1.3, 2.5)) : y; }
