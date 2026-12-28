// The kit plants are made with. Everything here is rounded: crowns are one skin over many balls, trunks are bent tubes,
// leaves are curved, and all of it is shaded smoothly. `fine` says how close the plant is seen: 4 right beside the
// camera, 2 near, 1 from where a home is usually looked at, 0 far away, -1 only for the shadow.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2, { sin, cos, max, min, hypot, exp, log, sqrt, abs, floor } = Math, V = (x, y, z) => new THREE.Vector3(x, y, z);
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => min(b, max(a, v)), ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const tint = hex => new THREE.Color(hex), hash = n => { const s = sin(n * 127.1 + 11.7) * 43758.5453; return s - floor(s); };
const BARE = [0, 0, 0, -1], GREEN = [0, 0, 0, 0], VEINED = [0, 0, 0, -2];
const LEVEL = { 4: 0, 2: 1, 1: 2, 0: 3, [-1]: 4 };

// Evenly spread directions on a sphere, a little out of line.
const spreads = new Map();
function spread(n, seed) { const key = `${n}:${seed}`; if (!spreads.has(key)) spreads.set(key, Array.from({ length: n }, (_, i) => { const y = 1 - (i + .5) / n * 2, r = sqrt(1 - y * y), a = i * 2.39996 + hash(i + seed) * .7; return V(cos(a) * r, y + (hash(i * 3 + seed) - .5) * .12, sin(a) * r).normalize(); })); return spreads.get(key); }

const balls = new Map(), ball = detail => { if (!balls.has(detail)) balls.set(detail, mergeVertices(new THREE.IcosahedronGeometry(1, detail).deleteAttribute('uv').deleteAttribute('normal'), 1e-4)); return balls.get(detail); };

export class Sprout {
  constructor(fine = 2) { this.fine = fine; this.level = LEVEL[fine] ?? 1; this.index = []; this.position = []; this.normal = []; this.color = []; this.bend = []; this.leaf = []; }
  pick(...values) { return values[min(values.length - 1, this.level)]; }
  // One corner: where, which way it faces, its colour, how far it sways, and for leaves [r, g, b, share] of what blooms
  // among them (share -1: not a leaf; a whole number on top makes the leaves that much smaller). Returns its number, for `tri`.
  dot(p, n, c, sway = 1, leaf = BARE) { this.position.push(p.x, p.y, p.z); this.normal.push(n.x, n.y, n.z); this.color.push(c.r, c.g, c.b); this.bend.push(max(0, p.y) * sway); this.leaf.push(leaf[0], leaf[1], leaf[2], leaf[3]); return this.bend.length - 1; }
  tri(a, b, c) { this.index.push(a, b, c); }
  add(geometry, color, { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1], shade = 0, sway = 1 } = {}) {
    const g = geometry.index ? geometry : mergeVertices(geometry, 1e-4); g.applyMatrix4(new THREE.Matrix4().compose(V(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), V(...size)));
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), low = tint(color).multiplyScalar(1 - shade), high = tint(color), from = this.bend.length, box = new THREE.Box3().setFromBufferAttribute(p), tone = new THREE.Color(), a = V(0, 0, 0), b = V(0, 0, 0);
    for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(n, i); tone.copy(low).lerp(high, (a.y - box.min.y) / (box.max.y - box.min.y || 1)); this.dot(a, b, tone, sway); }
    for (const i of g.index.array) this.index.push(i + from); return this;
  }

  // One smooth skin over a group of balls [x, y, z, radius, height = .86 r, depth = r]. `clumps` domes of leaves swell
  // out of it; the creases between them and the underside are darker. `tones`: [shade, body, light].
  foliage(balls, tones, { clumps = 34, swell = .11, seed = 1, melt = 7, detail = [10, 8, 6, 4], sway = 1, flat = 0, paint = null, bloom = null, grain = 1 } = {}) {
    const list = balls.map(([x, y, z, a, b = a * .86, c = a]) => ({ x, y, z, a, b, c, m: min(a, b, c) })), big = max(...list.map(({ a, b, c }) => max(a, b, c))), weight = list.reduce((s, { a }) => s + a ** 3, 0), mid = V(...['x', 'y', 'z'].map(k => list.reduce((s, q) => s + q[k] * q.a ** 3, 0) / weight));
    const low = min(...list.map(q => q.y - q.b)), high = max(...list.map(q => q.y + q.b)), wide = max(...list.map(q => hypot(q.x - mid.x, q.z - mid.z) + q.a)), k = melt / big, bumps = spread(clumps, seed), near = 7 + clumps * .22;
    const inside = (x, y, z) => { let sum = 0; for (const q of list) { const u = (x - q.x) / q.a, v = (y - q.y) / q.b, w = (z - q.z) / q.c, l = sqrt(u * u + v * v + w * w); sum += exp(-k * (l - 1) * q.m); } return -log(sum) / k; };
    // Walks in from outside until it meets the skin.
    const far = hypot(wide, high - low) * 1.3, reach = d => { let t = far; for (let i = 0; i < 48; i++) { const v = inside(mid.x + d.x * t, mid.y + d.y * t, mid.z + d.z * t); if (v < .002) break; t -= max(v, .004); } return t; };
    const dome = d => { if (!bumps) return .5; let one = -1, two = -1; for (const s of bumps) { const c = s.dot(d); if (c > one) { two = one; one = c; } else if (c > two) two = c; } return clamp((sqrt(max(0, 2 - 2 * two)) - sqrt(max(0, 2 - 2 * one))) * near * .20); };
    const g = ball(this.level > 3 ? 2 : this.pick(...detail)).clone(), p = g.getAttribute('position'), up = new Float32Array(p.count), d = V(0, 0, 0);
    for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i).normalize(); const v = dome(d), r = reach(d) * (1 + swell * (sqrt(v) - .55)); up[i] = v; let y = mid.y + d.y * r; if (flat && y < low + flat) y = low + flat - (low + flat - y) * .22; p.setXYZ(i, mid.x + d.x * r, y, mid.z + d.z * r); }
    g.computeVertexNormals(); const n = g.getAttribute('normal'), [dark, body, light] = tones.map(tint), tone = new THREE.Color(), first = this.bend.length, spot = new THREE.Color(), a = V(0, 0, 0), b = V(0, 0, 0);
    for (let i = 0; i < p.count; i++) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(n, i); const h = (a.y - low) / (high - low || 1), lit = clamp(.30 + h * .42 + b.y * .30 + (bumps ? (up[i] - .5) * .42 : 0)); tone.copy(dark).lerp(body, ease(0, .52, lit)).lerp(light, ease(.55, 1.02, lit)); if (paint) { const [hex, amount] = paint(a, b, h, up[i]) ?? []; if (hex) tone.lerp(tint(hex), amount); } const [petal, share] = bloom?.(a, b, h, up[i]) ?? []; if (petal) spot.set(petal); this.dot(a, b, tone, sway, [spot.r, spot.g, spot.b, (petal ? clamp(share, 0, .98) : 0) + grain - 1]);
    }
    for (const i of g.index.array) this.index.push(i + first);
    this.skin = { reach, mid, low, high }; return this;
  }
  // Small things set on the crown just made: `make(at, outwards, i)` for `n` places above `from` (0 foot, 1 top).
  scatter(n, make, { from = .35, to = 1.1, seed = 3, sink = 0 } = {}) {
    const { reach, mid, low, high } = this.skin; let made = 0; for (let i = 0; i < n * 5 && made < n; i++) { const y = 1 - (i + .5) / (n * 2.2) * 2 * (.9 + hash(i + seed) * .2); if (y < -1) break; const r = sqrt(max(0, 1 - y * y)), a = i * 2.39996 + seed + hash(i * 7 + seed) * .8, d = V(cos(a) * r, y, sin(a) * r).normalize(), at = mid.clone().addScaledVector(d, reach(d) - sink), h = (at.y - low) / (high - low); if (h < from || h > to) continue; make(at, d, made++); }
    return this;
  }
  // A small smooth ball for fruit and petals.
  bead(at, size, color, { shade = .22, sway = 1, detail = [3, 2, 1, 0] } = {}) {
    const r = Array.isArray(size) ? size : [size, size, size], g = ball(this.pick(...detail)), p = g.getAttribute('position'), first = this.bend.length, low = tint(color).multiplyScalar(1 - shade), high = tint(color), c = new THREE.Color(), a = V(0, 0, 0), n = V(0, 0, 0);
    for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i).normalize(); n.set(a.x / r[0], a.y / r[1], a.z / r[2]).normalize(); c.copy(low).lerp(high, clamp(a.y * .5 + .62)); this.dot(V(at[0] + a.x * r[0], at[1] + a.y * r[1], at[2] + a.z * r[2]), n, c, sway); }
    for (const i of g.index.array) this.index.push(i + first); return this;
  }
  // A lump of earth, stone or honeycomb: a ball with gentle unevenness.
  puff(at, size, color, { detail = 2, lump = .10, seed = 1, shade = .16, sway = 1, flat = 0 } = {}) {
    const g = ball(max(1, [detail * 3, detail * 2, detail + 2, detail][this.level])).clone(), p = g.getAttribute('position'), r = Array.isArray(size) ? size : [size, size, size], v = V(0, 0, 0);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); v.multiplyScalar(1 + lump * (sin(v.x * 4.1 + seed) * cos(v.y * 3.7 - seed * 1.7) + sin(v.z * 4.6 + seed * 2.3) * .6)); if (flat && v.y < -flat) v.y = -flat + (v.y + flat) * .15; p.setXYZ(i, v.x * r[0], v.y * r[1], v.z * r[2]); }
    g.computeVertexNormals(); return this.add(g, color, { at, shade, sway });
  }
  // A trunk, root or branch: a round tube bent through the points of `path`, `radii` along it. `mark` can tint it.
  limb(path, radii, color, { sides = [14, 10, 8, 5], sway = .5, flare = 0, shade = .20, mark = null } = {}) {
    const points = path.map(q => V(...q)), curve = points.length > 2 ? new THREE.CatmullRomCurve3(points) : new THREE.LineCurve3(...points), rings = points.length > 2 ? this.pick(10, 7, 5, 3) : flare ? this.pick(6, 4, 3, 2) : this.pick(3, 2, 1, 1), n = this.pick(...sides), base = tint(color), rows = [];
    let side = V(1, 0, 0); for (let i = 0; i <= rings; i++) {
      const t = i / rings, at = curve.getPoint(t), way = curve.getTangent(t).normalize(); side = side.clone().addScaledVector(way, -side.dot(way)).normalize(); const over = V(0, 0, 0).crossVectors(way, side), u = t * (radii.length - 1), j = min(radii.length - 2, floor(u)), r = mix(radii[j], radii[j + 1], u - j) * (1 + flare * (1 - ease(0, .28, t)) ** 2);
      rows.push(Array.from({ length: n }, (_, k) => { const a = k / n * TAU, w = 1 + (flare ? .16 * flare * sin(a * 5 + 1) * (1 - ease(0, .35, t)) : 0), out = side.clone().multiplyScalar(cos(a)).addScaledVector(over, sin(a)), p = at.clone().addScaledVector(out, r * w), c = base.clone().multiplyScalar(1 - shade * (1 - ease(0, .6, t)) - .06 * (1 - ease(.86, 1, 1 - t))); if (mark) { const [hex, amount] = mark(t, a, p) ?? []; if (hex) c.lerp(tint(hex), amount); } return this.dot(p, out, c, sway); }));
    }
    for (let i = 0; i < rings; i++) for (let k = 0; k < n; k++) { const m = (k + 1) % n, [a, b, c, d] = [rows[i][k], rows[i][m], rows[i + 1][k], rows[i + 1][m]]; this.tri(a, b, c); this.tri(b, d, c); }
    return this;
  }
  stem(from, to, r0, r1, color) { return this.limb([from, to], [r0, r1], color); }
  // A skirt of needles hanging round the stem: `top` its height there, `r` how far out, `drop` how far down, with a soft
  // uneven hem that curls under.
  skirt(top, r, drop, [dark, body, light], { lobes = 7, seed = 0, x = 0, z = 0 } = {}) {
    const n = this.pick(lobes * 5, lobes * 4, lobes * 4, lobes * 2), rows = [[0, 0, .1], [.22, .20, .35], [.48, .46, .55], [.74, .72, .75], [.93, .90, .92], [1, 1, 1], [.90, 1.02, .35], [.45, .72, 0]], use = this.pick(rows, rows, [rows[0], rows[2], rows[4], rows[5], rows[6], rows[7]], [rows[0], rows[2], rows[5], rows[7]]);
    const tones = [dark, body, light].map(tint), at = (row, k) => { const [u, v, l] = use[row], a = k / n * TAU, wave = this.level > 2 ? (k % 2 ? -.55 : .85) : cos(a * lobes + seed), w = u * r * (1 + wave * .085 * u + sin(a * 3 + seed * 2) * .05), y = top - drop * v - wave * .07 * drop * u * u + u * u * .06 * r; return { p: V(x + cos(a) * w, y, z + sin(a) * w), l: clamp(l + wave * .16 * u) }; };
    const grid = use.map((_, i) => Array.from({ length: n }, (_, k) => at(i, k))), normal = (i, k) => { if (!i) return V(0, 1, 0); const a = grid[i - 1][k].p, b = grid[min(use.length - 1, i + 1)][k].p, c = grid[i][(k + n - 1) % n].p, d = grid[i][(k + 1) % n].p, v = V(0, 0, 0).crossVectors(a.clone().sub(b), d.clone().sub(c)); return v.lengthSq() < 1e-12 ? V(0, -1, 0) : v.normalize(); };
    const id = grid.map((row, i) => row.map((q, k) => this.dot(q.p, normal(i, k), tones[0].clone().lerp(tones[1], ease(0, .6, q.l)).lerp(tones[2], ease(.62, 1.1, q.l)), .8, GREEN)));
    for (let i = 0; i < use.length - 1; i++) for (let k = 0; k < n; k++) { const m = (k + 1) % n; if (i) this.tri(id[i][k], id[i][m], id[i + 1][k]); this.tri(id[i][m], id[i + 1][m], id[i + 1][k]); }
    return this;
  }
  // A long leaf that arches over, folded a little along its rib and pointed at both ends.
  blade(yaw, long, wide, rise, droop, color, from = [0, 0, 0], { tip = null, pinch = .18, joints = [9, 7, 5, 3] } = {}) {
    const n = this.pick(...joints), c = cos(yaw), s = sin(yaw), body = tint(color), root = body.clone().multiplyScalar(.74), end = tint(tip ?? color).multiplyScalar(tip ? 1 : 1.08), place = (t, u) => { const y = rise * sin(t * Math.PI * .5) * (1 - droop * t * t), w = wide * sin(Math.PI * min(1, pinch + t * (1 - pinch))) ** .8 * (t > .999 ? .02 : 1) * u, r = long * t; return V(from[0] + s * r + c * w, from[1] + y - abs(u) * wide * .30, from[2] + c * r - s * w); };
    const across = this.level > 2 ? [-1, 1] : [-1, 0, 1], cell = (t, u, side) => { const e = .02, q = min(t, .97), a = place(q + e, u).sub(place(q - e, u)), b = place(q, u + .1).sub(place(q, u - .1)), v = V(0, 0, 0).crossVectors(a, b).normalize(); if (v.y < 0) v.negate(); const p = place(t, u); if (side < 1) p.y -= .02; return this.dot(p, v.lerp(V(0, 1, 0), .4).normalize(), root.clone().lerp(body, ease(0, .45, t)).lerp(end, ease(.55, 1, t)).multiplyScalar((u === 0 ? .93 : 1) * side), 1.3); };
    // Both faces, the lower one a little darker and lit the same way, so no leaf turns black against the sun.
    for (const side of [1, .84]) { const rows = Array.from({ length: n + 1 }, (_, i) => across.map(u => cell(i / n, u, side))); for (let i = 0; i < n; i++) for (let j = 0; j < across.length - 1; j++) { const [a, b, d, e] = [rows[i][j], rows[i][j + 1], rows[i + 1][j], rows[i + 1][j + 1]]; if (side === 1) { this.tri(a, d, b); this.tri(b, d, e); } else { this.tri(a, b, d); this.tri(b, e, d); } } }
    return this;
  }
  // One curved leaf or petal: from `at` along `way`, lying on the side that faces `out`, `curl` bends its tip outwards.
  petal(at, way, out, long, wide, color, { curl = .3, tip = null, sway = 1, rows = [5, 4, 3, 2], blunt = .5 } = {}) {
    const n = this.pick(...rows), w = V(...at), dir = way.clone().normalize(), up = out.clone().addScaledVector(dir, -out.dot(dir)).normalize(), side = V(0, 0, 0).crossVectors(dir, up), body = tint(color), end = tint(tip ?? color), spot = (t, u) => w.clone().addScaledVector(dir, long * t * (1 - curl * .3 * t)).addScaledVector(up, long * curl * t * t - abs(u) * wide * .25 + .004).addScaledVector(side, wide * sin(Math.PI * min(1, .12 + t * .88)) ** blunt * (t > .999 ? 0 : 1) * u);
    for (const face of [1, .84]) { const id = Array.from({ length: n + 1 }, (_, i) => [-1, 0, 1].map(u => { const t = i / n, p = spot(t, u), normal = up.clone().addScaledVector(dir, -curl * 1.4 * t).addScaledVector(side, u * .35).normalize(); if (face < 1) p.addScaledVector(up, -.006); return this.dot(p, normal, body.clone().lerp(end, ease(.4, 1, t)).multiplyScalar(face * (u ? 1 : .93)), sway); })); for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const [a, b, c, d] = [id[i][j], id[i][j + 1], id[i + 1][j], id[i + 1][j + 1]]; if (face === 1) { this.tri(a, b, c); this.tri(b, d, c); } else { this.tri(a, c, b); this.tri(b, c, d); } } }
    return this;
  }
  // A fern frond: leaflets in pairs down an arching rib, longest below the middle.
  frond(yaw, long, wide, rise, droop, color, from = [0, 0, 0], { tip = null, pairs = [15, 12, 9, 6] } = {}) {
    const n = this.pick(...pairs), c = cos(yaw), s = sin(yaw), body = tint(color), root = body.clone().multiplyScalar(.70), end = tint(tip ?? color), rib = t => V(from[0] + s * long * t, from[1] + rise * sin(t * Math.PI * .5) * (1 - droop * t * t), from[2] + c * long * t), up = V(0, 1, 0), blunt = this.level < 3 ? .42 : 0;
    for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
      const t = .10 + (i + .5) / n * .90, half = .47 / n, a = rib(t - half), b = rib(min(1, t + half)), w = wide * sin(Math.PI * min(1, .24 + t * .76)) ** .75, out = V(c * side, -.34, -s * side).multiplyScalar(w), on = b.clone().sub(a), far = a.clone().add(out).addScaledVector(on, .9), near = far.clone().addScaledVector(on, blunt), way = V(c * side * .35 + s * .12, 1, -s * side * .35 + c * .12).normalize(), tone = root.clone().lerp(body, ease(0, .4, t)).lerp(end, ease(.45, 1, t) * .8);
      for (const face of [1, .80]) { const low = face < 1 ? -.02 : 0, id = [[a, .82], [b, .82], [near, 1.08], [far, 1.08]].map(([p, k]) => this.dot(p.clone().addScaledVector(up, low), way, tone.clone().multiplyScalar(k * face), 1.3)); const flip = side > 0 === face < 1; const tri = (x, y, z) => flip ? this.tri(id[x], id[y], id[z]) : this.tri(id[x], id[z], id[y]); tri(0, 2, 1); if (blunt) tri(0, 3, 2); }
    }
    return this;
  }
  // A block of marble: it stays square, with its edges rounded off.
  slab([x, y, z], r, h, color, turn = 0, lean = 0) {
    const n = 6;
    const steps = this.level > 2 ? [[1, 0], [.96, .50], [.90, .86], [.66, .98], [0, 1]] : [[1.02, 0], [1, .24], [.95, .29], [.985, .35], [.95, .56], [.89, .61], [.92, .67], [.89, .86], [.80, .95], [.62, .99], [0, 1.0]], corner = 48 / this.pick(1, 1.5, 2, 3) | 0, shape = a => { const w = TAU / n, m = ((a % w) + w) % w - w / 2, d = cos(Math.PI / n) / cos(m); return mix(d, 1, .10) - .05 * ease(.32, .52, abs(m)); }, base = tint(color), low = base.clone().multiplyScalar(.84), cells = steps.map(([k, t]) => Array.from({ length: corner + 1 }, (_, i) => { const a = i / corner * TAU, w = r * k * shape(a) * (1 + .07 * sin(a * 2 + x * 7 + t * 2.1) + .045 * sin(a * 3 + z * 9 - t * 3)); return V(x + cos(a + turn) * w + lean * h * t, y + h * t * (t > .7 ? 1 + .07 * cos(a + x * 5) * k : 1), z + sin(a + turn) * w); }));
    const first = this.bend.length, g = new THREE.BufferGeometry(), pos = [], colors = []; for (let i = 0; i < steps.length - 1; i++) for (let k = 0; k < corner; k++) for (const tri of [[[i, k], [i + 1, k], [i, k + 1]], [[i, k + 1], [i + 1, k], [i + 1, k + 1]]]) for (const [a, b] of tri) { pos.push(...cells[a][b].toArray()); colors.push(low.clone().lerp(base, clamp(steps[a][1] * 1.1))); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colors.flatMap(q => [q.r, q.g, q.b]), 3)); const m = mergeVertices(g, 1e-4); m.computeVertexNormals(); const p = m.getAttribute('position'), nn = m.getAttribute('normal'), cc = m.getAttribute('color'), a = V(0, 0, 0), b = V(0, 0, 0), q = new THREE.Color(); for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(nn, i); q.fromBufferAttribute(cc, i); this.dot(a, b, q, 0, VEINED); } for (const i of m.index.array) this.index.push(i + first);
    return this;
  }
  done(name) { const g = new THREE.BufferGeometry(); for (const [key, size] of [['position', 3], ['normal', 3], ['color', 3], ['bend', 1], ['leaf', 4]]) g.setAttribute(key, new THREE.Float32BufferAttribute(this[key], size)); if (this.index.length) g.setIndex(this.index); g.computeBoundingSphere(); g.computeBoundingBox(); g.name = name; return g; }
}

// Paints the leaves of a crown: every small cell of it holds one leaf spray, a little lighter or darker than the next,
// and here and there a flower, a fruit or an old red leaf. It fades out before the cells get smaller than a pixel.
const LEAVES = `vec3 cellOf(vec3 p, out vec3 rnd) { vec3 c = floor(p); rnd = fract(sin(vec3(dot(c, vec3(127.1, 311.7, 74.7)), dot(c, vec3(269.5, 183.3, 246.1)), dot(c, vec3(113.5, 271.9, 124.6)))) * 43758.5453); return p - c - .5; }
  float spray(vec3 p, float size, out vec3 rnd) { vec3 q = cellOf(p, rnd) - (rnd - .5) * .42; return 1. - smoothstep(size * .72, size, length(q * (.8 + rnd.zxy * .5))); }
  // A head of a few small flowers side by side, never the same outline twice.
  float blossom(vec3 p, out vec3 rnd) { vec3 q = cellOf(p, rnd) - (rnd - .5) * .30; float d = length(q); for (int i = 0; i < 5; i++) { float k = float(i) * 1.257 + rnd.x * 6.28; vec3 o = vec3(cos(k), sin(k * 1.7 + rnd.y * 6.28) * .8, sin(k)) * (.20 + .08 * fract(rnd.z * 7. + float(i) * .37)); d = min(d, length(q - o) + .02); } return 1. - smoothstep(.135, .185, d); }`;
export function leafy(shader) {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 leaf; varying vec4 vLeaf; varying vec3 vSpot;').replace('#include <color_vertex>', '#include <color_vertex>\n  vLeaf = leaf; vSpot = position;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vLeaf; varying vec3 vSpot; ${LEAVES}`).replace('#include <color_fragment>', `#include <color_fragment>
  if (vLeaf.w > -.5) { float grain = 1. + floor(vLeaf.w + .002), share = fract(vLeaf.w + .002); vec3 rnd, spot = vSpot * grain, turned = vec3(spot.x * .80 + spot.z * .60, spot.y, spot.z * .80 - spot.x * .60); float pixel = length(fwidth(spot)), near = 1. - smoothstep(.35, .9, pixel * 5.5), close = 1. - smoothstep(.35, .9, pixel * 11.);
    float a = spray(spot * 5.5, .50, rnd); diffuseColor.rgb *= 1. + near * (a * (rnd.x * .26 - .06) - .05);
    a = spray(turned * 11. + 3.7, .46, rnd); diffuseColor.rgb *= 1. + close * (a * (rnd.y * .22 - .04) - .03);
    if (share > .01) { float heads = smoothstep(.25, .80, .5 + .5 * sin(spot.x * 3.1 + sin(spot.y * 2.7) * 1.3) * sin(spot.z * 3.3 + spot.y * 1.9)), full = share * (.45 + heads * 1.1), far = 1. - smoothstep(.4, 1.2, pixel * 16.); a = blossom(turned * 5.6 + 9.1, rnd) * step(rnd.y, full); diffuseColor.rgb = mix(diffuseColor.rgb, vLeaf.rgb * (.86 + rnd.z * .18), mix(full * .30, a * .94, far)); } }
  // Veins and beds of grey in marble.
  if (vLeaf.w < -1.5) { float bed = abs(sin(vSpot.y * 2.3 + sin(vSpot.x * 1.7 + vSpot.z * 1.1) * .9 + sin(vSpot.x * 4.3 - vSpot.z * 3.7) * .25)), vein = abs(sin(vSpot.y * 5.1 - vSpot.x * 2.9 + sin(vSpot.z * 3.1 + vSpot.y * 1.3) * 1.2)); diffuseColor.rgb *= mix(vec3(.70, .73, .77), vec3(1.), smoothstep(.02, .22, bed)) * mix(vec3(.86, .88, .91), vec3(1.), smoothstep(.0, .10, vein)); }`);
}
