// 全島: Taiwan the right way up, for finding the way. Homes that are back have their colours; the rest is under cloud.
import { BOUNDS, COAST, ISLES, SITES, SITE_ORDER, landDistance, noise, regionOf } from './world/geo.js';
import { PALETTE } from './world/land.js';

const TALL = BOUNDS.x1 - BOUNDS.x0 + 20, WIDE = 292, EAST = -160;
// On the paper, east is right and south is down.
export const onPaper = (x, z) => ({ u: (-z - EAST) / WIDE * 100, v: (x - BOUNDS.x0 + 10) / TALL * 100 });
export const PAPER = WIDE / TALL;
let cells = null;
function field() { if (cells) return cells; cells = []; for (let x = BOUNDS.x0; x < BOUNDS.x1; x += 4) for (let z = BOUNDS.z0; z < BOUNDS.z1; z += 4) { const land = landDistance(x + 2, z + 2); if (land > -5) cells.push([x, z, regionOf(x + 2, z + 2)]); } return cells; }
export function drawMap(canvas, restored) {
  const height = 1180, width = Math.round(height * PAPER); canvas.width = width; canvas.height = height; const c = canvas.getContext('2d'), put = (x, z) => { const { u, v } = onPaper(x, z); return [u / 100 * width, v / 100 * height]; }, k = height / TALL;
  c.clearRect(0, 0, width, height);
  const shapes = [COAST, ...ISLES.map(({ outline }) => outline)], trace = () => { c.beginPath(); for (const shape of shapes) { shape.forEach(([x, z], i) => { const p = put(x, z); if (i) c.lineTo(...p); else c.moveTo(...p); }); c.closePath(); } };
  c.lineJoin = 'round'; trace(); c.strokeStyle = '#c9f2ea'; c.lineWidth = 17; c.stroke(); c.strokeStyle = '#fdf3d3'; c.lineWidth = 7; c.stroke(); c.save(); trace(); c.clip(); c.fillStyle = '#f1ead2'; c.fillRect(0, 0, width, height);
  // The land in soft patches: painted small, then drawn large.
  const small = document.createElement('canvas'), pen = small.getContext('2d'); small.width = Math.round(WIDE / 4); small.height = Math.round(TALL / 4); pen.fillStyle = '#e8e4d8'; pen.fillRect(0, 0, small.width, small.height);
  for (const [x, z, region] of field()) { const id = SITE_ORDER[region], open = restored.has(id); if (!open) continue; pen.fillStyle = PALETTE[id][noise(x * .06, z * .06, 8) > .55 ? 1 : 0]; pen.fillRect(Math.round((-z - 4 - EAST) / 4), Math.round((x - BOUNDS.x0 + 10) / 4), 1, 1); }
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(small, 0, 0, width, height);
  // Laid over itself a little out of place, again and again, until no square is left.
  for (let i = 1; i <= 24; i++) { const a = i * 2.4, r = Math.sqrt(i / 24) * 15; c.globalAlpha = 1 / (i + 1); c.drawImage(small, Math.cos(a) * r, Math.sin(a) * r, width, height); } c.globalAlpha = 1;
  c.restore();
  // Heaps of cloud over what is still to be found.
  for (const [x, z, region] of field()) { if (restored.has(SITE_ORDER[region]) || (x / 4 + z / 4) % 3 || landDistance(x, z) < 5) continue; const [px, pz] = put(x + noise(x, z, 3) * 6, z + noise(z, x, 4) * 6), r = (5 + noise(x, z, 9) * 5) * k; c.fillStyle = '#ffffffd9'; c.beginPath(); c.ellipse(px, pz, r, r * .72, 0, 0, 6.3); c.fill(); }
  trace(); c.strokeStyle = '#ffffffb0'; c.lineWidth = 2.5; c.stroke();
}
export const pinOf = id => onPaper(SITES[id].x, SITES[id].z);
// Moves pins that would lie on top of each other apart a little. `size` is what one pin needs, in pixels.
export function spread(pins, width, height, [w, h] = [74, 56]) {
  const list = pins.map(({ u, v }) => ({ x: u / 100 * width, y: v / 100 * height }));
  for (let round = 0; round < 60; round++) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const a = list[i], b = list[j], dx = b.x - a.x, dy = b.y - a.y, ox = w - Math.abs(dx), oy = h - Math.abs(dy); if (ox <= 0 || oy <= 0) continue; if (oy <= ox) { const push = oy / 2 * (dy < 0 ? -1 : 1) * .5; a.y -= push; b.y += push; } else { const push = ox / 2 * (dx < 0 ? -1 : 1) * .5; a.x -= push; b.x += push; } }
  return list.map(({ x, y }) => ({ u: Math.min(100 - w / 2 / width * 100, Math.max(w / 2 / width * 100, x / width * 100)), v: y / height * 100 }));
}
