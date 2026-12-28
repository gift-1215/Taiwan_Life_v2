// Makes every animal and packs them into src/critters/animals.bin.
//   node tools/animals/bake.mjs [id …]      only the named ones (the rest are kept from the last run)
// Needs Python with the `bpy` package (Blender as a module); set PYTHON to choose another interpreter.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { deflateSync } from 'node:zlib';
import { MeshoptSimplifier } from 'meshoptimizer';
import { builders } from './mammals.js';
import { birds } from './birds.js';
import { others } from './others.js';

const all = { ...builders, ...birds, ...others }, VARIANTS = { boar: ['', 'young'], dolphin: ['', 'young'] };
const jobs = Object.keys(all).flatMap(id => (VARIANTS[id] ?? ['']).map(variant => ({ id, variant, key: variant ? `${id}-${variant}` : id })));
const store = fileURLToPath(new URL('../../node_modules/.animals/', import.meta.url)), target = new URL('../../src/critters/animals.bin', import.meta.url), SIZE = 512, SWATCH = 8;
const make = ({ id, variant }) => all[id](variant === 'young' ? { young: true } : {});
const hex = c => c === 'glint' ? [255, 255, 255] : [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));

function png(rgb, w, h) {
  const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; }), crc = b => { let c = 0xffffffff; for (const v of b) c = table[(c ^ v) & 255] ^ c >>> 8; return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const out = Buffer.alloc(12 + data.length); out.writeUInt32BE(data.length); out.write(type, 4, 'latin1'); data.copy(out, 8); out.writeUInt32BE(crc(out.subarray(4, 8 + data.length)), 8 + data.length); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8);
  const raw = Buffer.alloc(h * (1 + w * 3)); for (let y = 0; y < h; y++) { const o = y * (1 + w * 3); raw[o] = y ? 2 : 0; for (let x = 0; x < w * 3; x++) raw[o + 1 + x] = rgb[y * w * 3 + x] - (y ? rgb[(y - 1) * w * 3 + x] : 0) & 255; }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// Colours one unwrapped piece into its own square of the sheet.
function paint(sheet, filled, piece, model, [ox, oy, size], sculpt) {
  const tint = sculpt.painter(piece), { verts, faces, uv } = model, owner = new Int32Array(size * size).fill(-1), bary = (f, x, y) => { const [[ax, ay], [bx, by], [cx, cy]] = uv[f], d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy) || 1e-12, u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d; return [u, v, 1 - u - v]; };
  const point = (f, x, y) => { const near = bary(f, x, y).map(v => Math.max(0, v)), all = near[0] + near[1] + near[2] || 1, w = near.map(v => v / all), [a, b, c] = faces[f].map(i => verts[i]); return [0, 1, 2].map(k => a[k] * w[0] + b[k] * w[1] + c[k] * w[2]); }, at = (f, i, j) => tint(point(f, i / size, j / size)), names = new Array(size * size);
  faces.forEach((_, f) => { const xs = uv[f].map(p => p[0] * size), ys = uv[f].map(p => p[1] * size), slack = -.75 / size / Math.max(1e-4, Math.sqrt(Math.abs((xs[1] - xs[0]) * (ys[2] - ys[0]) - (xs[2] - xs[0]) * (ys[1] - ys[0]))) / size); for (let j = Math.max(0, Math.floor(Math.min(...ys)) - 1); j <= Math.min(size - 1, Math.ceil(Math.max(...ys)) + 1); j++) for (let i = Math.max(0, Math.floor(Math.min(...xs)) - 1); i <= Math.min(size - 1, Math.ceil(Math.max(...xs)) + 1); i++) { const least = Math.min(...bary(f, (i + .5) / size, (j + .5) / size)), k = j * size + i; if (least >= 0 || least > slack && owner[k] < 0) owner[k] = f; } });
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const f = owner[j * size + i]; if (f >= 0) names[j * size + i] = at(f, i + .5, j + .5); }
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const k = j * size + i, f = owner[k]; if (f < 0) continue; let rgb = hex(names[k]);
    if ([k - 1, k + 1, k - size, k + size].some(n => names[n] && names[n] !== names[k])) { rgb = [0, 0, 0]; for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) hex(at(f, i + (a + .5) / 4, j + (b + .5) / 4)).forEach((v, n) => { rgb[n] += v / 16; }); }
    const o = (oy + j) * SIZE + ox + i; filled[o] = 1; rgb.forEach((v, n) => { sheet[o * 3 + n] = Math.round(v); });
  }
}

// Where two volumes meet, the worked-out direction of the surface can jump. The mesh itself settles it there.
function steady(m, refined) {
  const sum = m.verts.map(() => [0, 0, 0]); for (const [a, b, c] of m.faces) { const [p, q, r] = [a, b, c].map(i => m.verts[i]), u = q.map((v, i) => v - p[i]), w = r.map((v, i) => v - p[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (const i of [a, b, c]) for (let k = 0; k < 3; k++) sum[i][k] += n[k]; }
  refined.forEach((r, i) => { const l = Math.hypot(...sum[i]) || 1, g = sum[i].map(v => v / l), same = g[0] * r.n[0] + g[1] * r.n[1] + g[2] * r.n[2]; if (same > .84) return; const k = Math.max(0, Math.min(1, (same - .55) / .29)), n = g.map((v, j) => v * (1 - k) + r.n[j] * k), h = Math.hypot(...n) || 1; r.n = n.map(v => v / h); if (same < .55) r.shade = Math.max(r.shade, .94); });
}
function assemble(job) {
  const body = make(job), { sculpt } = body; sculpt.recipe(); const models = JSON.parse(readFileSync(`${store}${job.key}.model.json`)), points = [], normals = [], coords = [], flags = [], index = [], weight = [], levels = [[], []];
  // Squares on the sheet, sized by how much skin each piece has.
  const area = m => m.faces.reduce((s, [a, b, c]) => { const [p, q, r] = [a, b, c].map(i => m.verts[i]), u = q.map((v, i) => v - p[i]), w = r.map((v, i) => v - p[i]); return s + Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; }, 0);
  const list = Object.entries(models).map(([name, m]) => ({ name, m, side: Math.sqrt(area(m)) })).sort((a, b) => b.side - a.side), H = SIZE - SWATCH; let scale = SIZE / list[0].side, spots;
  const fit = k => { const free = [[0, 0, SIZE, H]], out = []; for (const { side } of list) { const s = Math.max(20, Math.floor(side * k)); let best = -1; free.forEach(([, , w, h], i) => { if (w >= s && h >= s && (best < 0 || Math.min(w - s, h - s) < Math.min(free[best][2] - s, free[best][3] - s))) best = i; }); if (best < 0) return null; const [x, y, w, h] = free.splice(best, 1)[0]; out.push([x, y, s]); if (w - s > h - s) free.push([x + s, y, w - s, h], [x, y + s, s, h - s]); else free.push([x, y + s, w, h - s], [x + s, y, w - s, s]); } return out; };
  while (!(spots = fit(scale))) scale *= .97;
  const sheet = new Uint8Array(SIZE * SIZE * 3), filled = new Uint8Array(SIZE * SIZE);
  const bones = sculpt.index, bind = skin => { const top = [...skin].sort((a, b) => b[1] - a[1]).slice(0, 4), total = top.reduce((s, [, w]) => s + w, 0); index.push([0, 1, 2, 3].map(k => top[k] ? bones.get(top[k][0]) : 0)); weight.push([0, 1, 2, 3].map(k => top[k] ? top[k][1] / total : 0)); };
  list.forEach(({ name, m }, n) => {
    const [ox, oy, s] = spots[n], refined = m.verts.map(p => sculpt.refine(name, p)); m.verts = refined.map(r => r.p); steady(m, refined); paint(sheet, filled, name, m, spots[n], sculpt);
    const seen = new Map(), optional = sculpt.volumes.filter(v => v.piece === name).every(v => v.optional) ? 1 : 0;
    m.faces.forEach((f, k) => f.forEach((v, c) => { const [u, w] = m.uv[k][c], key = `${v}|${u.toFixed(5)}|${w.toFixed(5)}`; if (!seen.has(key)) { seen.set(key, points.length); const r = refined[v]; points.push(r.p); normals.push(r.n); coords.push([(ox + u * s) / SIZE, (oy + w * s) / SIZE]); flags.push(Math.round(r.shade * 200)); bind(r.skin); } levels[optional].push(seen.get(key)); }));
  });
  // Spread the paint a little past every edge so nothing shows through at a distance.
  for (let round = 0; round < 5; round++) { const add = []; for (let j = 0; j < H; j++) for (let i = 0; i < SIZE; i++) { const k = j * SIZE + i; if (filled[k]) continue; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = (j + b) * SIZE + i + a; if (i + a >= 0 && i + a < SIZE && j + b >= 0 && j + b < H && filled[n]) { add.push([k, n]); break; } } } for (const [k, n] of add) { filled[k] = 1; for (let c = 0; c < 3; c++) sheet[k * 3 + c] = sheet[n * 3 + c]; } }
  const swatches = [], swatch = color => { let i = swatches.indexOf(color); if (i < 0) { i = swatches.push(color) - 1; const rgb = hex(color); for (let y = 0; y < SWATCH; y++) for (let x = 0; x < SWATCH; x++) for (let c = 0; c < 3; c++) sheet[((H + y) * SIZE + i * SWATCH + x) * 3 + c] = rgb[c]; } return [(i + .5) * SWATCH / SIZE, (H + SWATCH / 2) / SIZE]; };
  for (const shell of sculpt.shells) { const seen = new Map(); shell.faces.forEach((face, f) => { const color = shell.whole ? shell.tint(0, f) : shell.tint(face[0], f); for (const i of face) { const key = `${i}|${color}`; if (!seen.has(key)) { seen.set(key, points.length); points.push(shell.verts[i]); normals.push(shell.normals[i]); coords.push(swatch(color)); flags.push(color === 'glint' ? 255 : 200); bind(shell.skins[i]); } levels[shell.optional ? 1 : 0].push(seen.get(key)); } }); }
  const count = points.length, box = { min: [0, 1, 2].map(n => Math.min(...points.map(p => p[n]))), max: [0, 1, 2].map(n => Math.max(...points.map(p => p[n]))) }, span = box.max.map((v, i) => v - box.min[i] || 1);
  const position = new Uint16Array(count * 4), normal = new Int8Array(count * 4), map = new Uint16Array(count * 2), skin = new Uint8Array(count * 8);
  for (let i = 0; i < count; i++) { for (let k = 0; k < 3; k++) { position[i * 4 + k] = Math.round((points[i][k] - box.min[k]) / span[k] * 65535); normal[i * 4 + k] = Math.round(normals[i][k] * 127); } position[i * 4 + 3] = flags[i]; map[i * 2] = Math.round(coords[i][0] * 65535); map[i * 2 + 1] = Math.round(coords[i][1] * 65535); const w = weight[i].map(v => Math.round(v * 255)); w[0] += 255 - w.reduce((a, b) => a + b, 0); for (let k = 0; k < 4; k++) { skin[i * 8 + k] = index[i][k]; skin[i * 8 + 4 + k] = w[k]; } }
  // A light version for far away.
  const flat = new Float32Array(points.flat()), extra = new Float32Array(points.flatMap((_, i) => [...normals[i], ...coords[i]])), size3 = Math.max(...span), light = index3 => Array.from(MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(index3), flat, 3, extra, 5, [size3 * .012, size3 * .012, size3 * .012, size3 * .05, size3 * .05], null, Math.floor(index3.length * .14 / 3) * 3, size3 * .02, ['ErrorAbsolute', 'Prune'])[0]);
  const far = [light(levels[0]), levels[1].length ? light(levels[1]) : []], list2 = new Uint16Array([...levels[0], ...levels[1], ...far[0], ...far[1]]), picture = png(sheet, SIZE, SIZE), parts = [position, normal, map, skin, list2].map(a => Buffer.from(a.buffer, a.byteOffset, a.byteLength)).concat(picture), raw = Buffer.concat(parts.map(b => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4)])));
  const { sculpt: _, ...rest } = body; writeFileSync(`${store}${job.key}.info.json`, JSON.stringify({ ...rest, name: job.key, bones: sculpt.bones, box, count, levels: [levels, far].map(l => ({ main: l[0].length, total: l[0].length + l[1].length })), total: list2.length, picture: picture.length })); writeFileSync(`${store}${job.key}.raw`, raw); writeFileSync(`${store}${job.key}.png`, picture);
  return `${job.key}: ${count} points, ${(levels[0].length + levels[1].length) / 3} / ${(far[0].length + far[1].length) / 3} triangles, ${(picture.length / 1024).toFixed(0)} KB of colour`;
}

if (!isMainThread) { await MeshoptSimplifier.ready; for (const job of workerData) try { parentPort.postMessage(assemble(job)); } catch (error) { parentPort.postMessage(`${job.key}: FAILED ${error.stack.split('\n').slice(0, 4).join(' ')}`); } }
else {
  mkdirSync(store, { recursive: true }); const wanted = process.argv.slice(2), todo = jobs.filter(({ id, key }) => !wanted.length && true || wanted.includes(id) || !existsSync(`${store}${key}.raw`));
  for (const job of todo) { rmSync(`${store}${job.key}.model.json`, { force: true }); writeFileSync(`${store}${job.key}.recipe.json`, JSON.stringify(make(job).sculpt.recipe())); }
  await new Promise((done, fail) => { const p = spawn(process.env.PYTHON ?? 'python3', [fileURLToPath(new URL('model.py', import.meta.url)), store], { stdio: ['ignore', 'pipe', 'inherit'] }); p.stdout.on('data', () => {}); p.on('exit', code => code ? fail(new Error(`Blender stopped with ${code}`)) : done()); });
  const lanes = Math.min(2, todo.length), lists = Array.from({ length: lanes }, (_, i) => todo.filter((_, k) => k % lanes === i));
  await Promise.all(lists.map(list => new Promise((done, fail) => { const worker = new Worker(new URL(import.meta.url), { workerData: list }); worker.on('message', text => console.log(text)); worker.on('error', fail); worker.on('exit', done); })));
  const infos = [], chunks = []; let offset = 0; for (const { key } of jobs) { if (!existsSync(`${store}${key}.info.json`)) continue; const raw = readFileSync(`${store}${key}.raw`); infos.push({ ...JSON.parse(readFileSync(`${store}${key}.info.json`)), offset }); chunks.push(raw); offset += raw.length; }
  let head = Buffer.from(JSON.stringify(infos)); head = Buffer.concat([head, Buffer.alloc((4 - head.length % 4) % 4, ' ')]); const size = Buffer.alloc(4); size.writeUInt32LE(head.length); const file = Buffer.concat([size, head, ...chunks]); writeFileSync(target, gzipSync(file, { level: 9 })); console.log(`animals.bin ${(file.length / 1e6).toFixed(2)} MB, ${infos.length} bodies`);
}
