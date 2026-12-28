// What an animal knows about a home: where it may walk, what stands in the way, and the spots worth going to.
import { FIXTURES, solidRadius } from '../world/flora.js';
import { MUD, SITES, getTrails, groundAt, polygonDistance, poolDistance, poolsOf } from '../world/geo.js';
import { world } from '../world/land.js';

const TREES = new Set(['camphor', 'round', 'cherry', 'koelreuteria', 'elaeocarpus', 'lagerstroemia', 'fig', 'oak', 'cypress', 'fir', 'hemlock', 'treefern', 'pandanus']);
export class Place {
  constructor(id, plants) {
    const site = this.site = SITES[id]; this.id = id; this.pools = poolsOf(id).map(([x, z, rx, rz]) => ({ x: site.x + x, z: site.z + z, rx, rz, raw: [x, z, rx, rz] }));
    const mud = MUD[id]; this.mud = mud ? { x: site.x + mud[0], z: site.z + mud[1], rx: mud[2], rz: mud[3] } : null;
    this.solid = plants.filter(p => p.home === id && solidRadius(p.kind)).map(p => ({ x: p.x, z: p.z, r: solidRadius(p.kind) * p.size * (TREES.has(p.kind) ? .8 : p.kind === 'mound' ? 1.24 : 1), rank: p.rank, kind: p.kind }));
    // A long pond is a row of circles to walk round.
    this.wet = this.pools.flatMap(({ x, z, rx, rz }) => { const n = Math.max(1, Math.round(rx / rz * 1.4)); return Array.from({ length: n }, (_, i) => ({ x: x + (n === 1 ? 0 : (i / (n - 1) * 2 - 1) * (rx - rz * .85)), z, r: rz + .35, rank: 0, wet: true })); });
    // Where a trail leaves on a raised bank there is a step to keep clear of.
    this.banks = getTrails().flatMap(t => t.a === id ? t.points.slice(0, 4) : t.b === id ? t.points.slice(-4) : []).filter(([, y]) => Math.abs(y - site.floor) > .25).map(([x, , z]) => ({ x, z, r: 1.5, rank: 0, bank: true }));
    this.things = (FIXTURES[id] ?? []).map(([kind, x, z, size, turn = 0]) => ({ kind, x: site.x + x, z: site.z + z, size, turn, r: solidRadius(kind) * size }));
  }
  get blocks() { const grown = world.growth.value[this.site.region]; if (this.grown !== grown) { this.grown = grown; this.cache = [...this.solid.filter(b => b.rank < grown + .4), ...this.wet, ...this.banks]; this.dry = this.cache.filter(b => !b.wet); } return this.cache; }
  // Something new to walk round.
  stand(block) { this.solid.push(block); this.grown = null; }
  get landBlocks() { void this.blocks; return this.dry; }
  thing(...kinds) { return this.things.filter(t => kinds.includes(t.kind)); }
  open(x, z, room = .5, edge = 1.1, wade = false) {
    if (polygonDistance(this.site.polygon, x, z) < edge) return false;
    if (!wade && this.pools.some(p => poolDistance(p.raw, x - this.site.x, z - this.site.z) < room * .8 + .2)) return false;
    if (this.id === 'turtle-shore' && z - this.site.z > 1.5) return false;
    return (wade ? this.landBlocks : this.blocks).every(b => b.wet || Math.hypot(b.x - x, b.z - z) > b.r + room);
  }
  // A free spot, near `from` when given; the middle and the front are liked best because the player can see them.
  spot(random, { from = null, far = 11, room = .6, wade = false, edge = 1.3 } = {}) {
    const { site } = this; let best = null, score = -1;
    for (let i = 0; i < 90 && (i < 26 || !best); i++) { if (i === 60) room = Math.min(room, .45);
      const x = site.x + (random() * 2 - 1) * site.rx, z = site.z + (random() * 2 - 1) * site.rz; if (!this.open(x, z, room, edge, wade)) continue;
      const d = from ? Math.hypot(x - from.x, z - from.z) : 4, s = random() + (z > site.z - site.rz * .35 ? .35 : 0) + (d < 2 ? -.8 : 0) - Math.max(0, d - far) * .15; if (s > score) { score = s; best = { x, z }; }
    }
    // Nowhere free: any dry ground will do, tried in a fixed order from the front.
    if (!best) for (let k = 0; k < 160 && !best; k++) { const x = site.x + ((k * 7 % 16) / 15 * 1.7 - .85) * site.rx, z = site.z + (.8 - Math.floor(k / 16) / 10 * 1.6) * site.rz; if (this.open(x, z, .3, .9, wade)) best = { x, z }; }
    return best ?? { x: site.x, z: site.z + site.rz * .3 };
  }
  // Can it be reached in a straight line, past trees, rocks and water?
  lane(from, to, radius, thing = null) {
    const dx = to.x - from.x, dz = to.z - from.z, l2 = dx * dx + dz * dz || 1; return this.blocks.every(b => { if (b.bank || thing && b.x === thing.x && b.z === thing.z) return true; const t = Math.min(1, Math.max(0, ((b.x - from.x) * dx + (b.z - from.z) * dz) / l2)), d = Math.hypot(b.x - from.x - dx * t, b.z - from.z - dz * t), room = b.r * (b.wet ? .9 : 1) + radius; return d > room || d > Math.hypot(b.x - from.x, b.z - from.z) - .05; });
  }
  // Beside a thing, looking at it. The far side is avoided so the animal is not hidden.
  beside(thing, gap, random, { sides = [-1.9, 1.9] } = {}) {
    for (let i = 0; i < 24; i++) { const a = sides[0] + random() * (sides[1] - sides[0]), d = thing.r + gap, x = thing.x + Math.sin(a) * d, z = thing.z + Math.cos(a) * d; if (polygonDistance(this.site.polygon, x, z) > .8 && this.pools.every(p => poolDistance(p.raw, x - this.site.x, z - this.site.z) > .3) && this.landBlocks.every(b => Math.hypot(b.x - thing.x, b.z - thing.z) < .1 || Math.hypot(b.x - x, b.z - z) > b.r + .45)) return { x, z, heading: Math.atan2(thing.x - x, thing.z - z) }; }
    return null;
  }
  // At the water's edge with the mouth over it.
  bank(gap, random, pool = this.pools[0]) {
    if (!pool) return null;
    for (let i = 0; i < 30; i++) { const a = random() * Math.PI * 2, cx = Math.sin(a), cz = Math.cos(a); if (cz > .72) continue; let k = 1; const inside = s => poolDistance(pool.raw, pool.x + cx * pool.rx * s - this.site.x, pool.z + cz * pool.rz * s - this.site.z); while (inside(k) < .15 && k < 1.8) k += .03; const ex = pool.x + cx * pool.rx * k, ez = pool.z + cz * pool.rz * k, nx = cx / pool.rx, nz = cz / pool.rz, l = Math.hypot(nx, nz), x = ex + nx / l * gap, z = ez + nz / l * gap;
      if (polygonDistance(this.site.polygon, x, z) > .7 && this.landBlocks.every(b => Math.hypot(b.x - x, b.z - z) > b.r + .5)) return { x, z, heading: Math.atan2(-nx, -nz), edge: { x: ex, z: ez } }; }
    return null;
  }
  // Close to the rim of the home, or to the water: which way is back on to dry ground, and how far over the line. Trails lead out over the rim.
  get fence() {
    return this.rim ??= (x, z, radius = .5) => {
      const { polygon } = this.site, field = at => { let d = polygonDistance(polygon, ...at) - .95; for (const { raw } of this.pools) d = Math.min(d, poolDistance(raw, at[0] - this.site.x, at[1] - this.site.z) - Math.min(.45, radius * .5)); return d; }, d = field([x, z]); if (d > 0) return null;
      const nx = field([x + .2, z]) - d, nz = field([x, z + .2]) - d, l = Math.hypot(nx, nz) || 1; return { nx: nx / l, nz: nz / l, deep: -d };
    };
  }
  ground(x, z) { return groundAt(x, z); }
}
