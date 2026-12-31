// The ground: flat terraces with clean cliffs, one main colour for each part of the island. Land that has not been
// found yet is blank paper; when a home comes back its colours spread out from the middle.
import * as THREE from 'three';
import { MUD, BOUNDS, POOLS, SEA, SITES, STEPS, TRAIL_WIDTH, getTrails, isSandy, landDistance as measureLand, noise, polygonDistance, poolDistance, poolsOf, regionDistances, regionOf, riverDistance, shoreHeight, siteAt, siteFloor, terraces, waterLevel } from './geo.js';

export const REGION_COUNT = Object.keys(SITES).length;
// [grass, darker grass, cliff, darker cliff, bare ground]
export const PALETTE = {
  foothill: ['#a5d558', '#93c94f', '#d99c63', '#c4824f', '#e2bd7c'], dune: ['#ecd77f', '#dfc76d', '#e3b877', '#cf9f62', '#f8e8ba'], 'spoonbill-lagoon': ['#c9d878', '#b8cb69', '#c9a57c', '#b28c66', '#dcc59b'],
  coral: ['#7ccb61', '#6abd57', '#efe6d0', '#d8ccb2', '#e8dabb'], 'fern-ridge': ['#8ed353', '#7cc54b', '#cf9a69', '#b98254', '#d9b685'], cape: ['#d6dd62', '#c5cf55', '#e09b67', '#c98253', '#eccf8d'],
  'log-valley': ['#c8cc5d', '#b7bd52', '#d98a5c', '#c27249', '#d79a63'], rift: ['#efc956', '#e2b94a', '#c99b6c', '#b48558', '#d9ad68'], gorge: ['#93cfa0', '#81c192', '#eef0ee', '#cfd8dc', '#dfe3df'],
  mist: ['#5fbb83', '#50ab76', '#a08b7c', '#8a7467', '#8fb487'], 'rain-pool': ['#74d072', '#63c267', '#b59a72', '#9f835e', '#c3b684'], ridge: ['#bccf52', '#abc049', '#d2a76a', '#bb8e56', '#dec283'],
  'spring-creek': ['#7bcf9b', '#69c08d', '#a9a9ae', '#91929a', '#c3c7b8'], alpine: ['#dfd873', '#d1c965', '#b7a893', '#9f907d', '#cdbf87'], saddle: ['#9bc862', '#88b957', '#b0a08f', '#98887a', '#c4b385'],
  'cloud-forest': ['#57b26e', '#48a263', '#9c948f', '#857d7a', '#93a97c'], estuary: ['#b4d66d', '#a3c960', '#d3aa75', '#bd925f', '#e8d3a0'], grove: ['#62c57c', '#53b56f', '#8f8a86', '#777372', '#a9b78a'],
  'turtle-shore': ['#83d47f', '#71c672', '#8d8782', '#75706d', '#ffeec6'], 'deep-water': ['#8ccf8d', '#7bc07f', '#b9b2a8', '#a19a91', '#cbd0a4'],
};
const SAND = ['#fbe7b5', '#f5dca3'], SILT = '#b99f7c';
const regionIds = Object.keys(SITES), tint = new Map();
const rgb = hex => { if (!tint.has(hex)) tint.set(hex, new THREE.Color(hex).toArray()); return tint.get(hex); };

// Shared by everything that belongs to a part of the island: how far each part has come back (0…1), and the
// moment's time for things that sway.
export const world = { alive: { value: new Array(REGION_COUNT).fill(0) }, growth: { value: new Array(REGION_COUNT).fill(0) }, time: { value: 0 } };

export function regionMaterial(options = {}) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, ...options });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { alive: world.alive });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 place; uniform float alive[${REGION_COUNT}];`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        float here = alive[int(place.x + .5)], reach = smoothstep(place.y * .82, place.y * .82 + .18, here), pale = dot(color.rgb, vec3(.3, .5, .2));
        vColor.rgb = mix(mix(vec3(.40, .56, .56), vec3(.60, .77, .70), pale), vColor.rgb, reach);`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * .08;');
  };
  return material;
}

const ringAt = (x, z, region) => { const site = SITES[regionIds[region]]; return Math.min(1, Math.hypot(x - site.x, z - site.z) / 62); };
class Quilt {
  // In patches, so that only the land on the screen is drawn.
  constructor(size = 46) { this.size = size; this.patches = new Map(); }
  // `scale` is how early the colours arrive here, counted at every corner, so they spread as one soft ring.
  triangle(a, b, c, color, region, scale, normals) {
    const key = Math.floor((a[0] + b[0] + c[0]) / 3 / this.size) * 100 + Math.floor((a[2] + b[2] + c[2]) / 3 / this.size); let slab = this.patches.get(key); if (!slab) this.patches.set(key, slab = { position: [], color: [], place: [], normal: [] });
    for (const [i, p] of [a, b, c].entries()) { slab.position.push(...p); slab.color.push(...(color.corners ? color.corners[i] : color)); slab.place.push(region, ringAt(p[0], p[2], region) * scale); slab.normal.push(normals?.[i]); }
  }
  // A horizontal face, whichever way it was drawn.
  top(a, b, c, color, region, scale, normals) { if ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) >= 0) this.triangle(a, b, c, color, region, scale, normals); else this.triangle(a, c, b, color, region, scale, normals && [normals[0], normals[2], normals[1]]); }
  mesh(material) {
    const group = new THREE.Group();
    for (const { position, color, place, normal } of this.patches.values()) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); g.setAttribute('place', new THREE.Float32BufferAttribute(place, 2));
      g.computeVertexNormals(); const n = g.getAttribute('normal'); normal.forEach((v, i) => { if (v) n.setXYZ(i, ...v); }); const mesh = new THREE.Mesh(g, material); mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; group.add(mesh);
    }
    return group;
  }
}

// Marching squares over one field: `inside` gets the pieces of each cell where the field is positive, `edge` the
// border between inside and outside, inside on the left.
function trace(x0, z0, nx, nz, step, values, inside, edge) {
  const at = (i, j) => values[j * (nx + 1) + i];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [x0 + a * step, z0 + b * step, at(a, b)]), positive = corners.filter(c => c[2] > 0).length;
    if (!positive) continue;
    const shape = [], border = [];
    for (let k = 0; k < 4; k++) {
      const a = corners[k], b = corners[(k + 1) % 4];
      if (a[2] > 0) shape.push([a[0], a[1]]);
      if (a[2] > 0 !== b[2] > 0) { const t = a[2] / (a[2] - b[2]), p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; shape.push(p); border.push({ p, leaving: a[2] > 0 }); }
    }
    inside(shape, i, j);
    if (edge) for (let k = 0; k < border.length; k++) if (border[k].leaving) { const other = border[(k + 1) % border.length]; edge(border[k].p, other.p); }
  }
}

// Keeps the part of a shape where `field` is positive, cutting its edges where the field crosses zero.
function clip(shape, field) {
  const v = shape.map(([x, z]) => field(x, z)); if (v.every(d => d > 0)) return shape; if (v.every(d => d <= 0)) return null;
  const out = []; shape.forEach((a, i) => { const j = (i + 1) % shape.length, b = shape[j]; if (v[i] > 0) out.push(a); if (v[i] > 0 !== v[j] > 0) { const t = v[i] / (v[i] - v[j]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } });
  return out.length > 2 ? out : null;
}
// Cuts a shape into parts by fields tried in turn: [[field, name], …] and what is left over.
function carve(shape, cuts, rest, emit) { let left = shape; for (const [field, name] of cuts) { if (!left) return; const part = clip(left, field); if (part) emit(part, name); if (part === left) return; left = clip(left, (x, z) => -field(x, z) || 1e-9); } if (left) emit(left, rest); }

// Soft round patches: two turned layers, so no edge runs along the grid.
const patches = (a, b, k, seed) => { const x = a + Math.sin(b * .37 + seed) * 1.2, z = b + Math.sin(a * .33 - seed) * 1.2; return noise((x * .81 + z * .59) * k + 3, (z * .81 - x * .59) * k, seed) * .60 + noise((x * .42 - z * .91) * k * 1.7, (z * .42 + x * .91) * k * 1.7 + 5, seed + 31) * .40; };
// A whole cell that an edge runs through is laid in small pieces, so the edge comes out round.
const pieces = ([[x, z], [x1], [, z1]], n) => { const list = [], s = (x1 - x) / n, t = (z1 - z) / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) list.push([[x + i * s, z + j * t], [x + i * s + s, z + j * t], [x + i * s + s, z + j * t + t], [x + i * s, z + j * t + t]]); return list; };
// A piece of ground cut off by the coast gets the same corners along its straight sides as the small pieces next to it, so no crack opens between them.
const thirds = (shape, step) => shape.flatMap((p, i) => {
  const q = shape[(i + 1) % shape.length], axis = Math.abs(p[0] - q[0]) < 1e-6 ? 1 : Math.abs(p[1] - q[1]) < 1e-6 ? 0 : -1; if (axis < 0) return [p]; const lines = [], base = axis ? BOUNDS.z0 : BOUNDS.x0, s = step / 3, low = Math.min(p[axis], q[axis]), high = Math.max(p[axis], q[axis]);
  for (let m = Math.ceil((low - base) / s - 1e-4); base + m * s < high - 1e-3; m++) if (base + m * s > low + 1e-3) lines.push(axis ? [p[0], base + m * s] : [base + m * s, p[1]]); return [p, ...p[axis] < q[axis] ? lines : lines.reverse()];
});
export function makeLand() {
  const quilt = new Quilt(), material = regionMaterial({ flatShading: false });
  const centre = shape => [shape.reduce((s, p) => s + p[0], 0) / shape.length, shape.reduce((s, p) => s + p[1], 0) / shape.length];
  const fill = (shape, height, color, region, near = 1, slope = null) => { const phase = near, tone = rgb(color); for (let k = 1; k < shape.length - 1; k++) { const tri = [shape[0], shape[k], shape[k + 1]]; if (Math.abs((tri[1][0] - tri[0][0]) * (tri[2][1] - tri[0][1]) - (tri[2][0] - tri[0][0]) * (tri[1][1] - tri[0][1])) < 1e-5) continue; quilt.top(...tri.map(([a, b]) => [a, height(a, b), b]), tone, region, phase, slope && tri.map(([a, b]) => slope(a, b))); } };
  // A cliff between two heights: a lip of turf, then bands of rock.
  const walls = (list, spec) => {
    const lean = new Map(), key = p => `${p[0].toFixed(3)},${p[1].toFixed(3)}`;
    for (const [p, q] of list) { const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1; for (const v of [p, q]) { const n = lean.get(key(v)) ?? lean.set(key(v), [0, 0]).get(key(v)); n[0] -= dz / l; n[1] += dx / l; } }
    for (const n of lean.values()) { const l = Math.hypot(...n) || 1; n[0] /= l; n[1] /= l; }
    for (const [p, q] of list) { const s = spec((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); if (s) wall(p, q, lean.get(key(p)), lean.get(key(q)), ...s); }
  };
  // Rock runs from one part of the island into the next without a seam.
  const rocks = new Map(), rockAt = ([x, z], shade) => {
    const key = `${x.toFixed(2)},${z.toFixed(2)}`; let mix = rocks.get(key); if (!mix) { const d = regionDistances(x, z), least = Math.min(...d), w = d.map(v => Math.max(0, 1 - (v - least) / 13) ** 2), sum = w.reduce((a, b) => a + b); mix = [2, 3].map(k => [0, 1, 2].map(ch => w.reduce((t, v, i) => v ? t + v / sum * rgb(PALETTE[regionIds[i]][k])[ch] : t, 0))); rocks.set(key, mix); } return mix[shade];
  };
  const wall = (p, q, np, nq, low, high, region) => {
    if (high - low < .02) return;
    const [grass, , rock, dark] = PALETTE[regionIds[region]], phase = 1;
    const bands = high - low < .7 ? [[high, grass], [high - .16, rock], [low, rock]] : [[high, grass], [high - .30, rock], [high - .30 - (high - low - .3) * .42, dark], [high - .30 - (high - low - .3) * .60, rock], [low, rock]], lean = y => (high - y) * .10;
    for (let i = 0; i < bands.length - 1; i++) {
      const [y1, color] = bands[i], y0 = bands[i + 1][0], o1 = i === 0 ? .10 : lean(y1), o0 = i === 0 ? .10 : lean(y0), at = ([x, z], [nx, nz], y, o) => [x + nx * o, y, z + nz * o], y2 = i === 1 ? y1 + .14 : y1, [a, b, c, d] = [at(p, np, y2, o1), at(q, nq, y2, o1), at(q, nq, y0, o0), at(p, np, y0, o0)];
      const shade = color === grass ? null : color === dark && dark !== rock ? 1 : 0, [cp, cq] = shade === null ? [rgb(color), rgb(color)] : [rockAt(p, shade), rockAt(q, shade)];
      // Shaded as one bending face, with the turf rolling over the edge.
      const face = ([nx, nz], up) => { const l = Math.hypot(1, up); return [-nx / l, up / l, -nz / l]; }, [np1, nq1, nq0, np0] = i === 0 ? [face(np, 1.6), face(nq, 1.6), face(nq, .35), face(np, .35)] : [face(np, .10), face(nq, .10), face(nq, .10), face(np, .10)];
      quilt.triangle(a, b, c, { corners: [cp, cq, cq] }, region, phase, [np1, nq1, nq0]); quilt.triangle(a, c, d, { corners: [cp, cq, cp] }, region, phase, [np1, nq0, np0]);
      if (i === 0) { const e = at(p, np, y1 - .012, -.30), f = at(q, nq, y1 - .012, -.30); quilt.top(a, b, f, rgb(color), region, phase); quilt.top(a, f, e, rgb(color), region, phase); }
    }
  };

  // The open terraces.
  const { nx, nz, step, land, fields } = terraces();
  const parts = new Map(), partAt = ([x, z]) => { const key = Math.round(x * 6) * 8192 + Math.round(z * 6); let v = parts.get(key); if (v === undefined) parts.set(key, v = regionOf(x, z)); return v; };
  // Each point is measured once: neighbours share their corners.
  const coast = new Map(), landDistance = (x, z) => { const key = Math.round((x + 300) * 512) * 262144 + Math.round((z + 200) * 512); let v = coast.get(key); if (v === undefined) coast.set(key, v = measureLand(x, z)); return v; };
  const covered = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const site = siteAt(BOUNDS.x0 + (i + .5) * step, BOUNDS.z0 + (j + .5) * step, step * .8); if (site) covered[j * nx + i] = 1; }
  for (let k = 0; k < STEPS.length; k++) {
    const above = fields[k + 1], y = STEPS[k], edges = [], kinds = new Map();
    const height = k ? () => y : (x, z) => Math.max(SEA - .5, shoreHeight(landDistance(x, z), x, z));
    const patch = (x, z) => patches(x, z, .070, 7) - .565, sand = (x, z) => 3.4 + noise(x * .2, z * .2, 3) * 2 - landDistance(x, z), damp = (x, z) => noise(x * .16, z * .16, 5) - .62, bank = (x, z) => 1.1 - riverDistance(x, z);
    const lay = (shape, n) => {
      const near = new Set(shape.map(partAt)), cuts = [...near].map(region => [(x, z) => { const d = regionDistances(x, z), own = d[region]; d[region] = Infinity; return Math.min(...d) - own; }, region]), rest = cuts.pop()[1];
      carve(shape, cuts, rest, (part, region) => {
        const [grass, dark, , , bare] = PALETTE[regionIds[region]], [cx, cz] = centre(part), list = [];
        if (k === 0 && isSandy(cx, cz) && land[n] < 12) list.push([(x, z) => Math.min(sand(x, z), damp(x, z)), SAND[1]], [sand, SAND[0]]);
        list.push([bank, bare], [patch, dark]); carve(part, list, grass, (piece, color) => fill(piece, height, color, region));
      });
    };
    trace(BOUNDS.x0, BOUNDS.z0, nx, nz, step, fields[k], (shape, i, j) => {
      const n = j * (nx + 1) + i; if (covered[j * nx + i] || above && above[n] > 0 && above[n + 1] > 0 && above[n + nx + 1] > 0 && above[n + nx + 2] > 0) return;
      const whole = shape.length === 4 && fields[k][n] > 0 && fields[k][n + 1] > 0 && fields[k][n + nx + 1] > 0 && fields[k][n + nx + 2] > 0; if (!whole && !k) { const round = thirds(shape, step), c = centre(round); round.forEach((p, m) => lay([c, p, round[(m + 1) % round.length]], n)); return; } if (!whole) return lay(shape, n); const shore = k === 0 && land[n] < 12;
      const kind = p => { const [x, z] = p, key = Math.round(x * 6) * 8192 + Math.round(z * 6); let v = kinds.get(key); if (v === undefined) kinds.set(key, v = partAt(p) * 8 + (patch(x, z) > 0 ? 1 : 0) + (bank(x, z) > 0 ? 2 : 0) + (shore && sand(x, z) > 0 ? 4 : 0)); return v; }, [x, z] = shape[0], h = step / 2, first = kind(shape[0]), crossed = [shape[1], shape[2], shape[3], [x + h, z + h], [x + h, z], [x, z + h], [x + step, z + h], [x + h, z + step]].some(p => kind(p) !== first);
      // The slope of the beach is laid in small pieces everywhere, so that no hairline opens between large and small ones.
      if (crossed || k === 0 && Math.min(land[n], land[n + 1], land[n + nx + 1], land[n + nx + 2]) < 6.5 || k === 0 && riverDistance(x + h, z + h) < 4.5) for (const piece of pieces(shape, 3)) lay(piece, n); else lay(shape, n);
    }, (p, q) => edges.push([p, q]));
    walls(edges, (x, z) => k === 0 && isSandy(x, z) ? null : [k === 0 ? SEA - 1.1 : k === 1 && isSandy(x, z) ? SEA - .6 : STEPS[k - 1] - .4, y, regionOf(x, z)]);
  }

  // A wallow: a sprawling patch of churned mud, darker where it is wet, with puddles that catch the sky and clods round it.
  const wallow = (site, [mx, mz, rx, rz]) => {
    const y = site.floor, cx = site.x + mx, cz = site.z + mz, tone = c => rgb(c);
    const blob = (x, z, a, b, up, color, seed, rough = .5, turn = 0) => { const n = 44, at = i => { const t = i / n * Math.PI * 2, r = 1 + (noise(Math.cos(t) * 1.5 + seed, Math.sin(t) * 1.5 + seed * .7, 61) - .5) * rough + Math.sin(t * 5 + seed * 3) * rough * .09, u = Math.cos(t) * a * r, v = Math.sin(t) * b * r; return [cx + x + u * Math.cos(turn) - v * Math.sin(turn), y + up, cz + z + u * Math.sin(turn) + v * Math.cos(turn)]; }; for (let i = 0; i < n; i++) quilt.top(at(i), at(i + 1), [cx + x, y + up, cz + z], tone(color), site.region, .6); };
    blob(0, 0, rx * 1.12, rz * 1.12, .012, '#a88760', mx + 1, .55); blob(0, 0, rx * .98, rz * .96, .02, '#86643f', mx + 1, .55);
    for (const [k, [x, z, a, b, turn]] of [[-.42, -.18, .46, .40, .3], [.30, .22, .52, .42, -.4], [.12, -.44, .40, .30, .1], [-.16, .44, .34, .26, .7], [.62, -.12, .26, .24, 0]].entries()) blob(x * rx, z * rz, a * rx, b * rz, .028 + k * .003, k % 2 ? '#6d4e33' : '#745538', k * 2.3 + mx, .7, turn);
    // Puddles: sky colour with a paler glint.
    for (const [k, [x, z, a, b, turn]] of [[-.30, .02, .23, .13, .2], [.36, .16, .28, .14, -.3], [.02, -.40, .17, .09, .4]].entries()) { blob(x * rx, z * rz, a * rx * 1.16, b * rz * 1.25, .046, '#5b4029', k * 3.1 + mz, .6, turn); blob(x * rx, z * rz, a * rx, b * rz, .052, '#8fa3a6', k * 3.1 + mz, .6, turn); blob(x * rx - a * .22 * rx, z * rz - b * .2 * rz, a * rx * .40, b * rz * .30, .058, '#c9d8d8', k + mz, .4, turn); }
    const clod = (x, z, r, color) => { const ring = (k, h) => Array.from({ length: 9 }, (_, i) => { const t = i / 9 * Math.PI * 2; return [cx + x + Math.cos(t) * r * k, y + h * r, cz + z + Math.sin(t) * r * k * .85]; }), low = ring(1, .06), high = ring(.62, .62), top = [cx + x, y + .78 * r, cz + z]; for (let i = 0; i < 9; i++) { const j = (i + 1) % 9; quilt.triangle(low[i], high[i], high[j], tone(color), site.region, .6); quilt.triangle(low[i], high[j], low[j], tone(color), site.region, .6); quilt.top(high[i], high[j], top, tone(color), site.region, .6); } };
    for (let i = 0; i < 15; i++) { const a = i * 2.4 + mx, r = .98 + (i * 7 % 5) * .075; clod(Math.cos(a) * rx * r, Math.sin(a) * rz * r, .10 + (i * 3 % 4) * .035, i % 3 ? '#7d5c3c' : '#94724c'); }
    for (let i = 0; i < 10; i++) { const a = i * 2.4 + mz, r = 1.30 + (i % 4) * .15; blob(Math.cos(a) * rx * r, Math.sin(a) * rz * r, .12, .085, .02, '#8a6744', i, .2, a); }
  };
  // Each home's own floor, on a finer grid so its pools have round banks.
  for (const site of Object.values(SITES)) {
    if (site.sea) continue;
    const fine = .8, x0 = site.x0 - 1.2, z0 = site.z0 - 1.2, mx = Math.ceil((site.x1 + 1.2 - x0) / fine), mz = Math.ceil((site.z1 + 1.2 - z0) / fine), inside = new Float32Array((mx + 1) * (mz + 1)), edges = [];
    for (let j = 0; j <= mz; j++) for (let i = 0; i <= mx; i++) inside[j * (mx + 1) + i] = polygonDistance(site.polygon, x0 + i * fine, z0 + j * fine);
    const [grass, dark, , , bare] = PALETTE[site.id], beach = site.id === 'turtle-shore', lagoon = site.id === 'spoonbill-lagoon', mud = MUD[site.id], wet = POOLS[site.id] ? waterLevel(site) : -99, floor = (x, z) => siteFloor(site, x, z);
    const patch = (x, z) => patches(x, z, .13, 11) + .03, spot = (x, z) => patches(x, z, .24, 23) + .03, below = level => (x, z) => level - floor(x, z), when = (field, over) => (x, z) => field(x, z) - over;
    const cuts = beach ? [[below(SEA + .10), '#eed9a6'], [below(site.floor + .20 + .001), SAND[0]], [when(patch, .60), dark]]
      : lagoon ? [[below(site.floor - .10), '#a9906f'], [(x, z) => 2.4 + noise(x * .3, z * .3, 9) - polygonDistance(site.polygon, x, z), grass], [when(patch, .52), SILT]]
        : [[below(wet), site.id === 'spring-creek' ? '#a4b7b1' : '#93b294'], [below(site.floor - .06), bare], [when(patch, site.id === 'dune' ? .56 : .68), bare], [when(spot, .66), dark]];
    const ground = lagoon ? bare : grass, lay = shape => carve(shape, cuts, ground, (part, color) => fill(part, floor, color, site.region, .6));
    // Round the water the ground is cut finer and shaded as one slope, so that banks bend instead of breaking.
    const pools = poolsOf(site.id), slope = (x, z) => { const e = .2, a = (floor(x - e, z) - floor(x + e, z)) / e / 2, b = (floor(x, z - e) - floor(x, z + e)) / e / 2, l = Math.hypot(a, 1, b); return [a / l, 1 / l, b / l]; }, bank = shape => carve(shape, cuts, ground, (part, color) => fill(part, floor, color, site.region, .6, slope));
    trace(x0, z0, mx, mz, fine, inside, (shape, i, j) => {
      const x = x0 + i * fine, z = z0 + j * fine, wide = shape.length === 4 && [0, 1, 2, 3].every(k => inside[(j + (k >> 1)) * (mx + 1) + i + (k & 1)] > 0); if (!wide || !pools.some(pool => poolDistance(pool, x + fine / 2 - site.x, z + fine / 2 - site.z) < 1.5)) return lay(shape);
      const n = 3, s = fine / n; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) bank([[x + a * s, z + b * s], [x + a * s + s, z + b * s], [x + a * s + s, z + b * s + s], [x + a * s, z + b * s + s]]);
    }, (p, q) => edges.push([p, q]));
    if (mud) wallow(site, mud);
    walls(edges, (x, z) => [beach || site.step <= 1 && isSandy(x, z) && landDistance(x, z) < 6 ? SEA - .6 : STEPS[site.step] - .4, Math.max(SEA - .9, floor(x, z)), site.region]);
  }

  // Trails: a worn strip of earth on a bank that climbs each terrace.
  for (const trail of getTrails()) {
    const { points } = trail, half = TRAIL_WIDTH * .86, side = points.map(([x, , z], i) => { const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, w = half * (.86 + noise(x * .5, z * .5, 31) * .34); return [-dz / l * w, dx / l * w]; });
    // Rounded where it begins and ends.
    for (const [end, next] of [[0, 1], [points.length - 1, points.length - 2]]) { const [x, y, z] = points[end], [sx, sz] = side[end], away = Math.sign(sz * (points[next][0] - x) - sx * (points[next][2] - z)) || 1, colour = rgb(PALETTE[regionIds[regionOf(x, z)]][4]), at = i => { const a = i / 10 * Math.PI, c = Math.cos(a), s = Math.sin(a) * -away; return [x + sx * c + sz * s, y + .045, z + sz * c - sx * s]; }; for (let i = 0; i < 10; i++) quilt.top(at(i), at(i + 1), [x, y + .045, z], colour, regionOf(x, z), 1); }
    for (let i = 0; i < points.length - 1; i++) {
      const [a, b] = [points[i], points[i + 1]], [s, t] = [side[i], side[i + 1]], region = regionOf((a[0] + b[0]) / 2, (a[2] + b[2]) / 2), [grass, , rock, , bare] = PALETTE[regionIds[region]], phase = 1, up = .045;
      const l = [a[0] + s[0], a[1] + up, a[2] + s[1]], r = [a[0] - s[0], a[1] + up, a[2] - s[1]], m = [b[0] + t[0], b[1] + up, b[2] + t[1]], n = [b[0] - t[0], b[1] + up, b[2] - t[1]];
      quilt.top(l, r, m, rgb(bare), region, phase); quilt.top(r, n, m, rgb(bare), region, phase);
      for (const [p, q, k] of [[l, m, 1], [r, n, -1]]) {
        const drop = ([x, y, z], [sx, sz], base) => [x + sx * k * .5 * Math.min(1, (y - base) * .6), Math.min(y, base - .1), z + sz * k * .5 * Math.min(1, (y - base) * .6)], gp = Math.min(p[1], trail.ground[i]), gq = Math.min(q[1], trail.ground[i + 1]);
        if (p[1] - gp < .12 && q[1] - gq < .12) continue;
        const u = drop(p, s, gp), v = drop(q, t, gq), color = rgb(p[1] - gp > .8 ? rock : grass);
        if (k > 0) { quilt.triangle(p, q, v, color, region, phase); quilt.triangle(p, v, u, color, region, phase); } else { quilt.triangle(p, v, q, color, region, phase); quilt.triangle(p, u, v, color, region, phase); }
      }
    }
  }
  const group = quilt.mesh(material); group.name = 'land';
  return { group, material };
}
