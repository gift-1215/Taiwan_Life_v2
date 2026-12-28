// Describes one animal as a set of rounded volumes, bones and paint. Blender (tools/animals/model.py) melts the
// volumes into one smooth skin and unwraps it; the colours are then painted here into a texture, so every border is
// a clean curve. An animal faces +z, its left side is +x, and it stands on y = 0.

export const TAU = Math.PI * 2;
const { min, max, abs, hypot, floor, ceil, sin, cos, sqrt } = Math;
export const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => min(b, max(a, v));
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k / 4; };
const curve = (p0, p1, p2, p3, t) => .5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
// Rotation about y, then x, then z, as in three's 'YXZ' order.
const rotator = ([x = 0, y = 0, z = 0]) => {
  const [cx, sx, cy, sy, cz, sz] = [cos(x), sin(x), cos(y), sin(y), cos(z), sin(z)];
  return [[cy * cz + sy * sx * sz, cz * sy * sx - cy * sz, cx * sy], [cx * sz, cx * cz, -sx], [cy * sx * sz - cz * sy, sy * sz + cy * cz * sx, cy * cx]];
};
const turnBy = (m, v) => [dot(m[0], v), dot(m[1], v), dot(m[2], v)], unturn = (m, v) => [m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2], m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2], m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2]];

export class Sculpt {
  constructor({ grain = .028, ground = false, points = 2100 } = {}) {
    Object.assign(this, { grain, ground, points }); this.fine = {}; this.fields = {};
    this.bones = []; this.index = new Map(); this.volumes = []; this.shells = []; this.marks = []; this.later = [];
    this.optional = false;
  }

  bone(name, parent, at) { this.index.set(name, this.bones.length); this.bones.push({ name, parent: parent == null ? -1 : this.index.get(parent), at: [...at] }); return name; }
  at(name) { const [x, y, z] = this.bones[this.index.get(name)].at; return { x, y, z }; }
  skin(value) {
    const out = new Map(), list = typeof value === 'string' ? [[value, 1]] : value instanceof Map ? [...value] : value;
    let total = 0; for (const [, w] of list) total += max(0, w);
    for (const [name, w] of list) if (w > 0) { if (!this.index.has(name)) throw new Error(`no bone ${name}`); out.set(name, (out.get(name) ?? 0) + w / total); }
    return out;
  }
  static blend(list) { const out = new Map(); for (const [skin, w] of list) for (const [name, v] of skin) out.set(name, (out.get(name) ?? 0) + v * w); return out; }

  // A tube through rings { c, w: half width, up, down: half heights, skin }. `axis` says which way "up" points for
  // a ring: upwards for tubes along z, forwards for upright tubes ('y'). `k` is how softly it melts into the rest.
  loft({ rings, axis = 'z', paint, k = .10, caps = .85, piece = 'skin' }) {
    const keys = rings.map(({ c, w, up, down = up, sq = .2 }) => [...c, w, up, down, min(sq, .5)]), skins = rings.map(({ skin }) => this.skin(skin)), fine = [], per = this.grain > .03 ? 10 : 4, last = keys.length - 1;
    const sample = u => { const i = min(last - 1, floor(u)), t = u - i, p = [keys[max(0, i - 1)], keys[i], keys[i + 1], keys[min(last, i + 2)]]; return keys[0].map((_, n) => { const v = curve(p[0][n], p[1][n], p[2][n], p[3][n], t); return n >= 3 && n < 6 ? max(.008, v, min(p[1][n], p[2][n]) * .9) : v; }); };
    for (let i = 0; i <= last * per; i++) fine.push(sample(i / per));
    const segments = [];
    for (let i = 0; i < fine.length - 1; i++) {
      const a = fine[i], b = fine[i + 1], t = sub(b, a), long = hypot(...t), T = unit(t), hint = Array.isArray(axis) ? axis : axis === 'y' ? [0, 0, 1] : [0, 1, 0], U = unit(add(hint, T, -dot(hint, T))), X = cross(U, T), side = (abs(X[0]) > .25 ? X[0] : X[2]) < 0 ? X.map(v => -v) : X;
      segments.push({ a, b, T, U, X: side, long, mid: mix(a, b, .5), reach: long / 2 + max(a[3], a[4], a[5], b[3], b[4], b[5]) });
    }
    const n = segments.length, info = { u: 0, c: [0, 0, 0], across: 0, rise: 0 };
    const measure = p => {
      let best = Infinity;
      for (let i = 0; i < n; i++) {
        const s = segments[i], far = hypot(p[0] - s.mid[0], p[1] - s.mid[1], p[2] - s.mid[2]) - s.reach;
        if (far > best) continue;
        const q = sub(p, s.a); let t = dot(q, s.T) / s.long; const past = t < 0 && i === 0 ? t * s.long : t > 1 && i === n - 1 ? (t - 1) * s.long : 0; t = clamp(t, 0, 1);
        const c = mix(s.a, s.b, t), r = sub(p, c), w = lerp(s.a[3], s.b[3], t), x = dot(r, s.X), y = dot(r, s.U), h = y > 0 ? lerp(s.a[4], s.b[4], t) : lerp(s.a[5], s.b[5], t), power = 2 / (1 - lerp(s.a[6], s.b[6], t) * .55);
        let e = (abs(x / w) ** power + abs(y / h) ** power) ** (1 / power);
        const plump = min(w, (lerp(s.a[4], s.b[4], t) + lerp(s.a[5], s.b[5], t)) / 2);
        if (past) { const cap = max(.012, plump * caps); e = sqrt(e * e + (past / cap) ** 2); }
        else { const off = dot(r, s.T); if (off) e = sqrt(e * e + (off / plump) ** 2); }
        const l = hypot(x, y, past || dot(r, s.T)), d = e < 1e-6 ? -min(w, h) : l * (1 - 1 / e);
        if (d < best) { best = d; info.u = (i + t) / per; info.c = c; info.across = x / w; info.rise = y / h; }
      }
      return best;
    };
    const solid = () => {
      const sides = 28, verts = [], faces = [], ring = (f, s, shift, k) => { const base = verts.length, power = 1 - f[6] * .55; for (let j = 0; j < sides; j++) { const a = j / sides * TAU, x = Math.sign(cos(a)) * abs(cos(a)) ** power * f[3] * k, y = Math.sign(sin(a)) * abs(sin(a)) ** power * (sin(a) > 0 ? f[4] : f[5]) * k; verts.push([0, 1, 2].map(n => f[n] + s.X[n] * x + s.U[n] * y + s.T[n] * shift)); } return base; };
      const first = fine[0], end = fine.at(-1), s0 = segments[0], s1 = segments.at(-1), cap = f => max(.012, min(f[3], (f[4] + f[5]) / 2) * caps), list = [];
      for (const a of [80, 60, 40, 20]) list.push(ring(first, s0, -sin(a * Math.PI / 180) * cap(first), cos(a * Math.PI / 180)));
      fine.forEach((f, i) => { const a = segments[max(0, i - 1)], b = segments[min(segments.length - 1, i)], T = unit(add(a.T, b.T)), U = unit(add(add(a.U, b.U), T, -dot(add(a.U, b.U), T))), X = unit(add(a.X, b.X)); list.push(ring(f, { T, U, X }, 0, 1)); });
      for (const a of [20, 40, 60, 80]) list.push(ring(end, s1, sin(a * Math.PI / 180) * cap(end), cos(a * Math.PI / 180)));
      for (let i = 0; i < list.length - 1; i++) for (let j = 0; j < sides; j++) { const k = (j + 1) % sides; faces.push([list[i] + j, list[i] + k, list[i + 1] + k], [list[i] + j, list[i + 1] + k, list[i + 1] + j]); }
      for (const [base, f, s, sign] of [[list[0], first, s0, -1], [list.at(-1), end, s1, 1]]) { const tip = verts.length; verts.push([0, 1, 2].map(n => f[n] + s.T[n] * cap(f) * sign)); for (let j = 0; j < sides; j++) faces.push(sign > 0 ? [base + j, base + (j + 1) % sides, tip] : [base + (j + 1) % sides, base + j, tip]); }
      return { verts, faces };
    };
    const lo = [0, 1, 2].map(n => min(...fine.map(f => f[n] - max(f[3], f[4], f[5])))), hi = [0, 1, 2].map(n => max(...fine.map(f => f[n] + max(f[3], f[4], f[5]))));
    const volume = { measure, solid, lo, hi, k, piece, optional: this.optional, skinAt: p => { measure(p); const i = min(last - 1, floor(info.u)); return Sculpt.blend([[skins[i], 1 - (info.u - i)], [skins[i + 1], info.u - i]]); },
      paint: typeof paint === 'function' ? p => { measure(p); const out = unit(sub(p, info.c)); return paint({ x: p[0], y: p[1], z: p[2], out: { x: out[0], y: out[1], z: out[2] }, ring: min(last - 1, floor(info.u)), t: info.u / last, u: info.u, across: info.across, rise: info.rise }); } : () => paint };
    this.volumes.push(volume);
    // `place(along, around)`: a point outside the tube, to be dropped on to the finished skin.
    const place = (along, around) => {
      const u = clamp(along, 0, 1) * last, f = sample(u), s = segments[min(n - 1, floor(u * per))], a = around * TAU, x = cos(a), y = sin(a);
      return { from: f.slice(0, 3), dir: unit([0, 1, 2].map(i => s.X[i] * x * f[3] + s.U[i] * y * (y > 0 ? f[4] : f[5]))), T: s.T };
    };
    return { place, rings, volume };
  }

  blob({ c, r, skin, paint, k = .06, turn = [0, 0, 0], shell = false, piece = 'skin', detail = 2 }) {
    const size = Array.isArray(r) ? r : [r, r, r], m = rotator(turn), bound = this.skin(skin), tint = typeof paint === 'function' ? (p, o) => paint({ x: p[0], y: p[1], z: p[2], out: { x: o[0], y: o[1], z: o[2] } }) : () => paint;
    if (shell || min(...size) < .03) { this.ball({ c, size, m, skin: bound, paint: tint, detail }); return; }
    const measure = p => { const q = unturn(m, sub(p, c)), e = hypot(q[0] / size[0], q[1] / size[1], q[2] / size[2]); return e < 1e-6 ? -min(...size) : hypot(...q) * (1 - 1 / e); }, R = max(...size);
    const solid = () => { const verts = [], faces = []; const n = 24, r = 14; for (let i = 0; i <= r; i++) for (let j = 0; j < n; j++) { const a = i / r * Math.PI, b = j / n * TAU; verts.push(add(c, turnBy(m, [sin(a) * cos(b) * size[0], cos(a) * size[1], sin(a) * sin(b) * size[2]]))); } for (let i = 0; i < r; i++) for (let j = 0; j < n; j++) { const k = (j + 1) % n; faces.push([i * n + j, i * n + k, i * n + n + k], [i * n + j, i * n + n + k, i * n + n + j]); } return { verts, faces }; };
    this.volumes.push({ measure, solid, lo: c.map(v => v - R), hi: c.map(v => v + R), k, piece, optional: this.optional, skinAt: () => bound, paint: p => tint(p, unit(sub(p, c))) });
  }

  // A tapering limb between two points: thick ones melt in, thin ones stay crisp.
  cone({ from, to, r, tip = 0, skin, paint, k = .05, sides = 9, solid = r >= .075, piece = 'skin' }) {
    if (solid) this.loft({ rings: [0, .5, 1].map(t => ({ c: mix(from, to, t), w: max(.02, lerp(r, tip, t)), up: max(.02, lerp(r, tip, t)), sq: 0, skin })), axis: abs(to[1] - from[1]) > abs(to[2] - from[2]) ? 'y' : 'z', paint, k, piece, caps: .9 });
    else this.tube({ points: [from, to], r: [r, tip], skin, paint, sides });
  }

  // A smooth tube through points, rounded at the end.
  tube({ points, r, skin, skins = null, paint, sides = 9, per = 5 }) {
    const n = points.length - 1, radii = Array.isArray(r) ? r : points.map(() => r), list = [], step = n === 1 ? 2 : per;
    const at = u => { const i = min(n - 1, floor(u)), t = u - i, p = [points[max(0, i - 1)], points[i], points[i + 1], points[min(n, i + 2)]]; return [0, 1, 2].map(k => curve(p[0][k], p[1][k], p[2][k], p[3][k], t)); };
    const wide = u => { const i = min(radii.length - 2, floor(u / n * (radii.length - 1))), t = u / n * (radii.length - 1) - i; return max(.006, lerp(radii[i], radii[i + 1], t)); };
    for (let i = 0; i <= n * step; i++) list.push({ c: at(i / step), r: wide(i / step), u: i / step });
    const end = list.at(-1), T = unit(sub(end.c, list.at(-2).c)); for (const a of [.55, 1.05]) list.push({ c: add(end.c, T, sin(a) * end.r), r: cos(a) * end.r });
    const verts = [], faces = []; let u = null;
    list.forEach(({ c, r }, i) => { const t = unit(sub(list[min(list.length - 1, i + 1)].c, list[max(0, i - 1)].c)); u ??= unit(cross(abs(t[1]) < .9 ? [0, 1, 0] : [1, 0, 0], t)); u = unit(add(u, t, -dot(u, t))); const v = cross(t, u); for (let s = 0; s < sides; s++) verts.push(add(add(c, u, cos(s / sides * TAU) * r), v, sin(s / sides * TAU) * r)); });
    for (let i = 0; i < list.length - 1; i++) for (let s = 0; s < sides; s++) { const a = i * sides + s, b = i * sides + (s + 1) % sides; faces.push([a, b, b + sides], [a, b + sides, a + sides]); }
    const top = verts.length; verts.push(add(end.c, T, end.r)); for (let s = 0; s < sides; s++) faces.push([top - sides + s, top - sides + (s + 1) % sides, top]);
    const bound = skins?.map(v => this.skin(v)), at2 = i => { const u = list[min(list.length - 1, floor(i / sides))].u ?? n, a = min(n - 1, floor(u)); return Sculpt.blend([[bound[a], 1 - (u - a)], [bound[a + 1], u - a]]); };
    this.shell({ verts, faces, skins: verts.map((_, i) => bound ? at2(i) : this.skin(skin)), paint: p => typeof paint === 'function' ? paint({ x: p[0], y: p[1], z: p[2] }) : paint });
  }

  ball({ c, size, m = rotator([0, 0, 0]), skin, paint, detail = 2, cut = null }) {
    const g = (1 + sqrt(5)) / 2, verts = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map(unit);
    let faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for (let d = 0; d < detail; d++) { const made = new Map(), half = (a, b) => { const key = a < b ? `${a},${b}` : `${b},${a}`; if (!made.has(key)) { made.set(key, verts.length); verts.push(unit(add(verts[a], verts[b]))); } return made.get(key); }; faces = faces.flatMap(([a, b, c]) => { const x = half(a, b), y = half(b, c), z = half(c, a); return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]]; }); }
    if (cut) faces = faces.filter(face => face.some(i => verts[i][2] > cut));
    const normals = verts.map(v => unit(turnBy(m, [v[0] / size[0], v[1] / size[1], v[2] / size[2]])));
    this.shell({ verts: verts.map(v => add(c, turnBy(m, [v[0] * size[0], v[1] * size[1], v[2] * size[2]]))), faces, normals, skins: verts.map(() => skin), paint: (p, n) => paint(p, n) });
  }

  // Raw smooth mesh. `paint(point, normal, face)`; `tints` gives a colour per face instead.
  shell({ verts, faces, skins, paint, tints, normals }) {
    if (!normals) { normals = verts.map(() => [0, 0, 0]); for (const [a, b, c] of faces) { const n = cross(sub(verts[b], verts[a]), sub(verts[c], verts[a])); for (const i of [a, b, c]) normals[i] = add(normals[i], n); } normals = normals.map((n, i) => { if (hypot(...n) > 1e-9) return unit(n); const f = faces.find(f => f.includes(i)); return f ? unit(cross(sub(verts[f[1]], verts[f[0]]), sub(verts[f[2]], verts[f[0]]))) : [0, 1, 0]; }); }
    this.shells.push({ verts, faces, skins, normals, tint: (i, face) => tints ? tints[face] : paint(verts[i], normals[i]), whole: !!tints, optional: this.optional });
  }

  // A thin rounded leaf from a few points: the outline and surface are smoothed, the rim is closed and thinner.
  // `paint({ face, up })`: the colour of an original face, seen from its upper or lower side.
  sheet({ points, faces, paint, skins, thickness = .03, rounds = 2, corners = [] }) {
    let verts = points.map(p => [...p]), bound = skins.map(s => this.skin(s)), list = faces.map((f, i) => [...f, i]); const sharp = new Set(corners);
    for (let round = 0; round < rounds; round++) {
      const edges = new Map(), key = (a, b) => a < b ? `${a},${b}` : `${b},${a}`;
      for (const [a, b, c] of list) for (const [p, q, o] of [[a, b, c], [b, c, a], [c, a, b]]) { const k = key(p, q); if (!edges.has(k)) edges.set(k, { p, q, far: [] }); edges.get(k).far.push(o); }
      const next = verts.map(v => v), nextSkin = bound.map(s => s), rim = new Map(), near = verts.map(() => new Set());
      for (const { p, q, far } of edges.values()) { near[p].add(q); near[q].add(p); if (far.length === 1) { (rim.get(p) ?? rim.set(p, []).get(p)).push(q); (rim.get(q) ?? rim.set(q, []).get(q)).push(p); } }
      verts.forEach((v, i) => {
        if (sharp.has(i) || !near[i].size) return;
        const edge = rim.get(i);
        if (edge) { if (edge.length === 2) { next[i] = add(add(v.map(n => n * .75), verts[edge[0]], .125), verts[edge[1]], .125); nextSkin[i] = Sculpt.blend([[bound[i], .75], [bound[edge[0]], .125], [bound[edge[1]], .125]]); } return; }
        const n = near[i].size, beta = n === 3 ? 3 / 16 : 3 / (8 * n); next[i] = v.map(c => c * (1 - n * beta)); const mixSkin = [[bound[i], 1 - n * beta]]; for (const j of near[i]) { next[i] = add(next[i], verts[j], beta); mixSkin.push([bound[j], beta]); } nextSkin[i] = Sculpt.blend(mixSkin);
      });
      for (const edge of edges.values()) { const { p, q, far } = edge; edge.at = next.length; if (far.length === 2) { next.push(add(add(mix(verts[p], verts[q], .5).map(n => n * .75), verts[far[0]], .125), verts[far[1]], .125)); nextSkin.push(Sculpt.blend([[bound[p], .375], [bound[q], .375], [bound[far[0]], .125], [bound[far[1]], .125]])); } else { next.push(mix(verts[p], verts[q], .5)); nextSkin.push(Sculpt.blend([[bound[p], .5], [bound[q], .5]])); } }
      list = list.flatMap(([a, b, c, id]) => { const x = edges.get(key(a, b)).at, y = edges.get(key(b, c)).at, z = edges.get(key(c, a)).at; return [[a, x, z, id], [x, b, y, id], [z, y, c, id], [x, y, z, id]]; });
      verts = next; bound = nextSkin;
    }
    const n = verts.length, normals = verts.map(() => [0, 0, 0]), count = new Map(), rim = new Set();
    for (const [a, b, c] of list) { const m = cross(sub(verts[b], verts[a]), sub(verts[c], verts[a])); for (const i of [a, b, c]) normals[i] = add(normals[i], m); for (const [p, q] of [[a, b], [b, c], [c, a]]) { const k = p < q ? `${p},${q}` : `${q},${p}`; count.set(k, (count.get(k) ?? 0) + 1); } }
    for (const [k, v] of count) if (v === 1) for (const i of k.split(',')) rim.add(Number(i));
    const next = new Set(); for (const [a, b, c] of list) if ([a, b, c].some(i => rim.has(i))) for (const i of [a, b, c]) if (!rim.has(i)) next.add(i);
    const all = [], skinsOut = [], low = [];
    verts.forEach((v, i) => { const m = unit(normals[i]), t = rim.has(i) ? 0 : thickness / 2 * (next.has(i) ? .78 : 1); all.push(add(v, m, t)); skinsOut.push(bound[i]); if (!rim.has(i)) { low[i] = -1; } else low[i] = i; void m; });
    verts.forEach((v, i) => { if (low[i] >= 0) return; low[i] = all.length; all.push(add(v, unit(normals[i]), -thickness / 2 * (next.has(i) ? .78 : 1))); skinsOut.push(bound[i]); });
    const out = [], tints = [], tint = typeof paint === 'function' ? paint : () => paint;
    for (const [a, b, c, id] of list) { const m = cross(sub(verts[b], verts[a]), sub(verts[c], verts[a])), middle = mix(mix(verts[a], verts[b], .5), verts[c], 1 / 3); for (const s of [1, -1]) { out.push(s > 0 ? [a, b, c] : [low[a], low[c], low[b]]); tints.push(tint({ face: id, side: s, up: m[1] * s, out: m[0] * s, x: middle[0], y: middle[1], z: middle[2] })); } }
    this.shell({ verts: all, faces: out, skins: skinsOut, tints }); void n;
  }

  // A cupped ear: a rounded leaf that opens towards `front`, with a paler hollow.
  leaf({ base, tip, w, deep = .05, front, skin, color, inner, point = .5, widest = .55, hollow = .66, end = null, back = null }) {
    const up = sub(tip, base), long = hypot(...up), Y = unit(up), Z = unit(add(front, Y, -dot(front, Y))), X = cross(Y, Z), rows = 12, cols = 18, verts = [], faces = [], tints = [];
    const wide = t => { const s = t < widest ? lerp(.62, 1, sin(t / widest * Math.PI / 2)) : cos((t - widest) / (1 - widest) * Math.PI / 2) ** lerp(.62, 1.15, point); return max(.06, s) * w; };
    const rise = i => { const u = i / rows; return u < .5 ? u * 1.06 : .53 + .47 * sin((u - .5) / .5 * Math.PI / 2); };
    for (let i = 0; i <= rows; i++) { const t = rise(i), W = wide(t), D = deep * (.35 + .65 * sin(min(1, t * 1.1 + .25) * Math.PI)); for (let s = 0; s < cols; s++) { const a = s / cols * TAU, x = cos(a), z = sin(a), cup = z > 0 ? -.55 * (1 - x * x) * sin(t * Math.PI) : 0; verts.push(add(add(add(base, Y, long * t), X, x * W), Z, (z * D * (z > 0 ? .55 : 1) + cup * D * 1.5) + (abs(x) ** 3) * D * .5)); } }
    for (let i = 0; i < rows; i++) for (let s = 0; s < cols; s++) { const a = i * cols + s, b = i * cols + (s + 1) % cols, ang = (s + .5) / cols * TAU, t = (rise(i) + rise(i + 1)) / 2, inside = sin(ang) > 0 && abs(cos(ang)) < hollow * 1.28 && t > .10 && t < .86; faces.push([a, b + cols, b], [a, a + cols, b + cols]); tints.push(...Array(2).fill(end && t > .80 ? end : inside ? inner : color)); }
    const cap = verts.length; verts.push(add(tip, Y, w * .04)); for (let s = 0; s < cols; s++) { faces.push([rows * cols + s, cap, rows * cols + (s + 1) % cols]); tints.push(end ?? color); }
    this.shell({ verts, faces, skins: verts.map(() => this.skin(skin)), tints });
    if (back) this.ball({ c: add(add(base, Y, long * .50), Z, -deep * .80), size: [w * .52, long * .22, deep * .30], m: [[X[0], Y[0], Z[0]], [X[1], Y[1], Z[1]], [X[2], Y[2], Z[2]]], skin: this.skin(skin), paint: () => back, detail: 2 });
  }

  // A soft fin or flipper: a flattened limb through `points`; `chords` are its widths along `along`.
  fin({ points, chords, thick = .03, along = [0, 0, 1], skins, skin, paint, k = .05, piece = 'skin', caps = .8, blunt = false }) {
    // The outline is a curve through the given stations, closed by a round tip.
    const rows = points.map((c, i) => [...c, chords[i], Array.isArray(thick) ? thick[i] : thick]), n = rows.length, bound = i => this.skin(skins ? skins[i] : skin), at = i => rows[clamp(i, 0, n - 1)];
    const curve = (i, t) => rows[0].map((_, k) => { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)].map(r => r[k]); return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); });
    const list = []; for (let i = 0; i < n - 1; i++) { list.push([rows[i], bound(i)], [curve(i, .5), Sculpt.blend([[bound(i), .5], [bound(i + 1), .5]])]); } list.push([rows[n - 1], bound(n - 1)]);
    const end = rows[n - 1], before = rows[n - 2], way = unit(sub(end.slice(0, 3), before.slice(0, 3))), tip = (far, w) => [[...add(end.slice(0, 3), way, end[3] * far), end[3] * w, end[4] * .85], bound(n - 1)]; list.push(...(blunt ? [tip(.10, .90), tip(.18, .68)] : [tip(.24, .80), tip(.42, .46)]));
    this.loft({ axis: along, k, piece, caps, paint, rings: list.map(([[x, y, z, chord, w], skin]) => ({ c: [x, y, z], w: max(.012, w), up: chord / 2, sq: 0, skin })) });
  }

  // A soft thick ear opening towards `front`, with a paler inside.
  ear({ base, tip, w, front, skin, parent = 'head', color, inner = color, end = null, back = null, thick = .36, point = .5 }) {
    const at = t => mix(base, tip, t), wide = [.70, .98, 1.0, lerp(.86, .70, point), lerp(.50, .26, point)], ts = [-.10, .22, .50, .78, .97];
    this.loft({ axis: front, k: .035, caps: .8, rings: ts.map((t, i) => ({ c: at(t), w: w * wide[i], up: w * thick * (i === 4 ? .5 : .62), down: w * thick * (i === 4 ? .7 : 1.15), sq: 0, skin: i ? skin : [[parent, .7], [skin, .3]] })),
      paint: ({ t, across, rise }) => rise > 0 && hypot(across / .68, (t - .50) / .37) < 1 ? inner : back && rise < 0 && hypot(across / .60, (t - .55) / .22) < 1 ? back : end && t > .76 ? end : color });
  }

  // Paint. Everything is laid on the finished skin.
  patch(tube, along, around, { size, color, turn = 0, stretch = 1 }) { this.marks.push({ type: 'spot', ...tube.place(along, around), size, color, turn, stretch }); }
  spot({ at, size, color, stretch = 1, dir, along = [0, 0, 1], turn = 0 }) { this.marks.push({ type: 'spot', from: at, dir: dir ?? null, T: along, size, color, turn, stretch }); }
  ribbon(tube, path, color) { this.marks.push({ type: 'path', color, points: path.map(([a, b, w]) => ({ ...tube.place(a, b), w })) }); }
  stripe(points, color) { this.marks.push({ type: 'path', color, points: points.map(([x, y, z, w]) => ({ from: [x, y, z], dir: null, w })) }); }

  // Round black eyes with one bright point, set into the head. Each has its own bone so it can blink.
  eyes({ x, y, z, r, parent = 'head', tall = 1.06, deep = .52, glint = .30, ring = null, halo = 1.35, color = '#17120f', lid = '#2b1c16', turn = .95, shine = [-.30, .40], sink = .16 }) {
    const names = [[1, 'eyeL', 'lidL'], [-1, 'eyeR', 'lidR']]; for (const [side, name, cover] of names) { this.bone(name, parent, [x * side, y, z]); this.bone(cover, parent, [x * side, y, z]); }
    if (ring) this.marks.push({ type: 'eye', at: [x, y, z], size: r * halo, tall, color: ring });
    this.later.push(() => { for (const [side, name, cover] of names) {
      const { p, n } = this.drop([x * side, y, z]), look = [sin(turn) * side, 0, cos(turn)], facing = unit(mix(n, look, .35)), yaw = Math.atan2(facing[0], facing[2]), pitch = -Math.asin(clamp(facing[1], -1, 1)), m = rotator([pitch, yaw, 0]), c = add(p, facing, -r * sink);
      this.bones[this.index.get(name)].at = c; this.bones[this.index.get(cover)].at = c;
      // Shut: one soft line that curves down.
      this.tube({ points: [-1, -.5, 0, .5, 1].map(a => add(c, turnBy(m, [a * r * .78, r * (-.30 + .42 * a * a), r * deep * sqrt(max(.05, 1 - a * a * .72)) + r * .02]))), r: [r * .08, r * .12, r * .13, r * .12, r * .08], skin: cover, paint: lid, sides: 7 });
      const skin = this.skin(name); this.ball({ c, size: [r, r * tall, r * deep], m, skin, paint: () => color, detail: 2 });
      const s = [shine[0] * side, shine[1]], spot = add(c, turnBy(m, [r * s[0], r * tall * s[1], r * deep * sqrt(max(0, 1 - s[0] ** 2 - s[1] ** 2)) - r * .02])), tilt = rotator([pitch - s[1] * .55, yaw + s[0] * .55, 0]);
      this.ball({ c: spot, size: [r * glint, r * glint, r * .10], m: tilt, skin, paint: () => 'glint', detail: 1 });
    } });
  }

  // A nose sits on the end of the muzzle, half sunk in.
  nose({ at, r, skin = 'head', color, sink = .25 }) {
    this.later.push(() => { const { p, n } = this.drop(at), face = unit(mix(n, [0, 0, 1], .5)), m = rotator([-Math.asin(clamp(face[1], -1, 1)), Math.atan2(face[0], face[2]), 0]); this.ball({ c: add(p, face, -r[2] * sink), size: r, m, skin: this.skin(skin), paint: () => color, detail: 2 }); });
  }

  leg(name, parent, { hip, knee, foot, toe = .1, r, paint, front, paw = 'paw', parentSkin = parent, flat = 1 }) {
    const [r0, r1, r2, r3] = r, tint = part => p => typeof paint === 'function' ? paint({ ...p, part }) : paint;
    this.bone(`${name}U`, parent, hip); this.bone(`${name}L`, `${name}U`, knee); this.bone(`${name}F`, `${name}L`, foot); void front;
    const U = `${name}U`, L = `${name}L`, F = `${name}F`;
    this.loft({ axis: 'y', k: .13, paint: tint('leg'), rings: [
      { c: [hip[0] * .94, hip[1] + r0 * .55, hip[2]], w: r0 * .72 * flat, up: r0 * .9, sq: 0, skin: [[parentSkin, .75], [U, .25]] }, { c: hip, w: r0 * flat, up: r0 * 1.08, sq: 0, skin: [[parentSkin, .35], [U, .65]] },
      { c: mix(hip, knee, .55), w: (r0 * .45 + r1 * .55) * flat, up: r0 * .42 + r1 * .62, sq: 0, skin: U }, { c: knee, w: r1 * flat, up: r1, sq: 0, skin: [[U, .5], [L, .5]] },
      { c: mix(knee, foot, .55), w: r2 * flat, up: r2, sq: 0, skin: L }, { c: foot, w: r2 * 1.02 * flat, up: r2 * 1.02, sq: 0, skin: [[L, .45], [F, .55]] }] });
    if (paw === 'hoof') this.loft({ axis: 'y', k: .03, caps: .5, paint: tint('foot'), rings: [{ c: [foot[0], foot[1] + .015, foot[2] + .004], w: r2 * 1.04, up: r2 * 1.06, sq: 0, skin: F }, { c: [foot[0], .035, foot[2] + toe * .32], w: r3 * 1.05, up: r3 * 1.16, sq: .1, skin: F }] });
    else { const lift = max(foot[1], .05); this.loft({ axis: 'z', k: .05, caps: .95, paint: tint('foot'), rings: [
      { c: [foot[0], lift * .70, foot[2] - r3 * .35], w: r3 * .84, up: lift * .7, down: lift * .72, sq: 0, skin: F }, { c: [foot[0], lift * .70, foot[2] + toe * .30], w: r3 * 1.06, up: lift * .80, down: lift * .74, sq: .1, skin: F }, { c: [foot[0], lift * .60, foot[2] + toe * .82], w: r3 * .92, up: lift * .58, down: lift * .62, sq: .1, skin: F }] }); }
  }

  // ---------------------------------------------------------------- from clay to mesh
  field(piece) {
    const parts = this.volumes.filter(v => v.piece === piece), ground = this.ground;
    return p => { let d = 9; for (const v of parts) { const gap = hypot(max(v.lo[0] - p[0], 0, p[0] - v.hi[0]), max(v.lo[1] - p[1], 0, p[1] - v.hi[1]), max(v.lo[2] - p[2], 0, p[2] - v.hi[2])); if (gap > d + v.k || (gap > .6 && d < 9)) continue; d = d === 9 ? v.measure(p) : smin(d, v.measure(p), v.k); } return ground ? -smin(-d, p[1], .03) : d; };
  }
  slope(field, p, e = .004) { return [field([p[0] + e, p[1], p[2]]) - field([p[0] - e, p[1], p[2]]), field([p[0], p[1] + e, p[2]]) - field([p[0], p[1] - e, p[2]]), field([p[0], p[1], p[2] + e]) - field([p[0], p[1], p[2] - e])].map(v => v / (2 * e)); }
  settle(field, p, times = 4) { let n; for (let i = 0; i < times; i++) { const d = field(p); n = this.slope(field, p); const l = dot(n, n) || 1; p = add(p, n, -clamp(d, -.08, .08) / l); } return { p, n: unit(n) }; }
  drop(p, piece = 'skin') { return this.settle(this.field(piece), p, 12); }
  // Walk inwards from outside until the skin is met.
  cast(from, dir) { const field = this.field('skin'); let far = 2.2, p = add(from, dir, far); for (let i = 0; i < 60; i++) { const d = field(p); if (abs(d) < .0008) break; far -= d * .8; if (far < 0) break; p = add(from, dir, far); } return this.settle(field, p, 2); }

  prepareMarks() {
    return this.marks.map(mark => {
      if (mark.type === 'eye') { const sides = [1, -1].map(s => { const { p, n } = this.drop([mark.at[0] * s, mark.at[1], mark.at[2]]); return { p, n }; }); return { color: mark.color, hit: q => sides.some(({ p, n }) => { const r = sub(q, p), off = dot(r, n), y = r[1], flat = hypot(...add(r, n, -off)); return hypot(flat, y * (1 / mark.tall - 1)) < mark.size && abs(off) < mark.size; }) }; }
      if (mark.type === 'spot') {
        const { p, n } = mark.dir ? this.cast(mark.from, mark.dir) : this.drop(mark.from), T = unit(add(mark.T, n, -dot(mark.T, n))), O = cross(n, T), c = cos(mark.turn), s = sin(mark.turn), front = add(T.map(v => v * c), O, s), side = add(O.map(v => v * c), T, -s);
        return { color: mark.color, hit: q => { const r = sub(q, p); return hypot(dot(r, side) / mark.size, dot(r, front) / (mark.size * mark.stretch), dot(r, n) / (mark.size * max(1, mark.stretch) * 1.15)) < 1; } };
      }
      const pts = mark.points.map(({ from, dir, w }) => ({ p: (dir ? this.cast(from, dir) : this.drop(from)).p, w })), fine = [];
      for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 6; k++) { const g = j => pts[clamp(j, 0, pts.length - 1)], t = k / 6; fine.push({ p: this.drop([0, 1, 2].map(n => curve(g(i - 1).p[n], g(i).p[n], g(i + 1).p[n], g(i + 2).p[n], t))).p, w: lerp(pts[i].w, pts[i + 1].w, t) }); }
      fine.push(pts.at(-1));
      return { color: mark.color, hit: q => { for (let i = 0; i < fine.length - 1; i++) { const a = fine[i], b = fine[i + 1], d = sub(b.p, a.p), t = clamp(dot(sub(q, a.p), d) / (dot(d, d) || 1), 0, 1); if (hypot(...sub(q, mix(a.p, b.p, t))) < lerp(a.w, b.w, t)) return true; } return false; } };
    });
  }

  // What Blender needs: the volumes of each piece, and how fine to cut them.
  recipe() {
    for (const step of this.later) step(); this.later = [];
    const pieces = {}; for (const v of this.volumes) { const p = pieces[v.piece] ??= { solids: [], optional: true, grain: v.piece === 'skin' ? this.grain * .5 : (this.fine[v.piece]?.grain ?? this.grain * .38), points: this.fine[v.piece]?.points ?? (v.piece === 'skin' ? this.points : 420) }; p.solids.push(v.solid()); p.optional &&= !!v.optional; }
    return { pieces, ground: this.ground, shells: this.shells.map(({ verts, faces }) => ({ verts, faces })) };
  }
  // Where a point from Blender lies on the finished skin, with its slope, its bones and how sheltered it is.
  refine(piece, p) { const field = this.fields[piece] ??= this.field(piece), at = this.settle(field, p, 3), parts = this.volumes.filter(v => v.piece === piece); let shade = 0; for (let i = 1; i <= 4; i++) { const d = i * .055 * (this.grain / .028); shade += max(0, d - this.fields[piece](add(at.p, at.n, d))) / 2 ** i; } const near = parts.map(v => [v, v.measure(at.p)]), least = min(...near.map(([, d]) => d)), reach = .085 * (this.grain / .028); return { p: at.p, n: at.n, shade: max(.70, 1 - shade * 5.2 / (this.grain / .028)), skin: Sculpt.blend(near.filter(([, d]) => d - least < reach).map(([v, d]) => [v.skinAt(at.p), (1 - (d - least) / reach) ** 2])) }; }
  painter(piece) { const parts = this.volumes.filter(v => v.piece === piece), marks = piece === 'skin' ? (this.ready ??= this.prepareMarks()) : []; return p => { for (let i = marks.length - 1; i >= 0; i--) if (marks[i].hit(p)) return marks[i].color; let best = null, d = Infinity; for (const v of parts) { const gap = hypot(max(v.lo[0] - p[0], 0, p[0] - v.hi[0]), max(v.lo[1] - p[1], 0, p[1] - v.hi[1]), max(v.lo[2] - p[2], 0, p[2] - v.hi[2])); if (gap > d) continue; const m = v.measure(p); if (m < d) { d = m; best = v; } } return best.paint(p); }; }
  finish(name) { return { name, sculpt: this }; }
}

// Rounded cells for scutes and scales: how far a point is from the nearest centre and from the border between two.
export function cells(x, z, centres) { let a = Infinity, b = Infinity, which = 0; centres.forEach(([cx, cz], i) => { const d = hypot(x - cx, z - cz); if (d < a) { b = a; a = d; which = i; } else if (d < b) b = d; }); return { near: a, seam: b - a, which }; }
export function pebbles(x, z, size) { const u = x / size, v = z / size, list = []; for (let i = floor(u) - 1; i <= floor(u) + 2; i++) for (let j = floor(v) - 1; j <= floor(v) + 2; j++) { const h = sin(i * 127.1 + j * 311.7) * 43758.5453, g = sin(i * 269.5 + j * 183.3) * 43758.5453; list.push([i + .5 + (h - floor(h) - .5) * .5, j + .5 + (g - floor(g) - .5) * .5]); } return cells(u, v, list); }
