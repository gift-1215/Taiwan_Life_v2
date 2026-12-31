// Clouds over the parts of the island nobody has found yet. Soft, many-lobed banks drift over the land but stay off
// the beaches, so the coastline can always be made out. Over the next place to find they thin to a mist with a shape
// waiting inside. When a home comes back its clouds roll away to all sides.
import * as THREE from 'three';
import { SITES, groundAt, landDistance, noise, randomFrom, regionOf } from './geo.js';
import { REGION_COUNT, world } from './land.js';

// `next` is where the shape waits: x, z, and how far the clouds there have thinned.
export const mist = { thin: { value: new Array(REGION_COUNT).fill(0) }, next: { value: new THREE.Vector3(0, 0, 0) } };

// Four banks of cloud painted once: many balls melted together, lit from above on the left, with a rim that frays out.
// Red holds how bright each point is, green how dense.
const CELL = 224;
function paintBanks() {
  const random = randomFrom(9_131), size = CELL * 2, data = new Uint8Array(size * size * 4);
  for (let bank = 0; bank < 4; bank++) {
    const balls = [], n = 15 + bank; for (let i = 0; i < n; i++) { const t = (i + .5) / n * 2 - 1, r = (.17 + random() * .13) * (1 - Math.abs(t) * .42), x = t * .66 + (random() - .5) * .10, y = -.20 + r * .55 + random() * .34 * (1 - t * t); balls.push([x, y, (random() - .5) * .3, r]); }
    balls.push([-.12 + random() * .2, .06, 0, .34], [.30, -.08, .05, .27], [-.36, -.08, .05, .27]);
    const high = new Float32Array(CELL * CELL).fill(-1), rim = new Float32Array(CELL * CELL);
    for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) {
      const u = (i + .5) / CELL * 2 - 1, v = 1 - (j + .5) / CELL * 2, fray = (noise(i * .055, j * .055, 70 + bank) - .5) * .085 + (noise(i * .15, j * .15, 80 + bank) - .5) * .035; let sum = 0, edge = 0;
      for (const [x, y, z, r] of balls) { const d2 = (u - x) ** 2 + ((v - y) * 1.12) ** 2, h = r * r - d2, d = r - Math.sqrt(d2) + fray; if (d > edge) edge = d; if (h > 0) sum += Math.exp((z * .5 + Math.sqrt(h)) * 17); }
      high[j * CELL + i] = sum ? Math.log(sum) / 17 : -.02; rim[j * CELL + i] = edge;
    }
    for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) {
      const at = (a, b) => high[Math.min(CELL - 1, Math.max(0, b)) * CELL + Math.min(CELL - 1, Math.max(0, a))], gx = (at(i + 2, j) - at(i - 2, j)) * CELL / 8, gy = (at(i, j - 2) - at(i, j + 2)) * CELL / 8, l = Math.hypot(gx, gy, 1), v = 1 - (j + .5) / CELL * 2;
      const sun = (-gx * -.46 + -gy * .74 + .5) / l, bright = .40 + sun * .46 + (v + .16) * .62, k = ((bank >> 1) * CELL + j) * size * 4 + ((bank & 1) * CELL + i) * 4, d = rim[j * CELL + i] / .15, soft = d <= 0 ? 0 : d >= 1 ? 1 : d * d * (3 - 2 * d);
      // Flat and faint along the foot, so a bank seems to rise out of the mist under it.
      const foot = Math.min(1, Math.max(0, (v + .62) / .36)); data[k] = Math.max(0, Math.min(255, bright * 255)); data[k + 1] = soft * foot * foot * (3 - 2 * foot) * 255; data[k + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(data, size, size); map.minFilter = THREE.LinearMipmapLinearFilter; map.magFilter = THREE.LinearFilter; map.generateMipmaps = true; map.needsUpdate = true; return map;
}

export function makeClouds() {
  const random = randomFrom(4_411), banks = [], veils = [], homes = Object.values(SITES);
  const add = (x, y, z, size, region, veil = random() < .6) => { const site = homes[region], seed = random() * 6.28; banks.push({ x, y, z, size, region, site, seed }); if (veil) veils.push({ x: x + (random() - .5) * 5, y: y - size * .25, z: z + 2, size: size * 2.7, region, site, seed: random() * 6.28 }); };
  for (let z = -126; z < 126; z += 7.2) for (let x = -230; x < 232; x += 9.2) {
    const px = x + (random() - .5) * 4 + (Math.round(z / 7.2) % 2) * 4.6, pz = z + (random() - .5) * 3, land = landDistance(px, pz); if (land < 6) continue; const size = Math.min(8.2, 3.3 + land * .20) * (.78 + random() * .48); add(px, groundAt(px, pz) + 1.4 + size * .24 + random() * 1.2, pz, size, regionOf(px, pz));
  }
  for (const site of homes) if (site.sea || ['grove', 'turtle-shore', 'cape', 'dune'].includes(site.id)) { const n = site.sea ? 34 : 17, rx = site.sea ? site.rx : 12, rz = site.sea ? site.rz : 8; for (let i = 0; i < n; i++) { const a = i * 2.4, r = Math.sqrt((i + .5) / n) * (site.sea ? 1.05 : 1), x = site.x + Math.cos(a) * rx * r, z = site.z + Math.sin(a) * rz * r - (site.sea ? 0 : 3), size = 3.4 + random() * 1.9; if (site.sea && landDistance(x, z) > -5) continue; add(x, (site.sea ? .6 : site.floor + 1.8) + random() * .8, z, size, site.region, i % 2 === 0); } }
  // Low, small banks curl over the floor of every home on land, thickest towards its rim, so the place waiting to be found lies in cloud as well.
  for (const site of homes) if (!site.sea) for (let i = 0; i < 26; i++) { const a = i * 2.4 + site.region, r = Math.sqrt((i + 4) / 30), size = 1.7 + random() * 1.1; add(site.x + Math.cos(a) * site.rx * r, site.floor + .5 + size * .3, site.z + Math.sin(a) * site.rz * r, size, site.region, i % 2 === 0); }
  // A bank that would stand between the viewer and a home settles to a low ground mist when that home comes back; right in front of it, it leaves.
  const grounded = homes.filter(({ sea }) => !sea), before = ({ x, y, z, size }, h) => { const d = z - h.z; return d > 2 && d < 44 && Math.abs(x - h.x) < h.rx + size && (d < h.rz + 11 || y + size * .8 > h.floor + d * .56 - 1.5) ? d : Infinity; };
  for (const list of [banks, veils]) { for (const item of list) { const others = grounded.filter(({ region }) => region !== item.region).map(h => [before(item, h), h.region]).filter(([d]) => d < Infinity).sort((a, b) => a[0] - b[0]); item.hides = others.length ? others[0][1] + (others[0][0] < homes[others[0][1]].rz + 4 ? .25 : 0) : -1; item.front = !item.site.sea && before(item, item.site) < Infinity ? 1 : 0; } list.sort((a, b) => a.z - b.z); }

  const uniforms = { alive: world.alive, thin: mist.thin, next: mist.next, time: world.time, tone: { value: new THREE.Color('#ffffff') }, under: { value: new THREE.Color('#a9c8dc') }, banks: { value: paintBanks() } };
  // `dense`: how much of it is left where it stands; `haze`: 1 where it has thinned to a mist round the waiting shape.
  const move = `attribute vec2 home; attribute vec4 kind; uniform float alive[${REGION_COUNT}], thin[${REGION_COUNT}], time; uniform vec3 next; varying float dense, haze; varying vec2 q; float low;
    vec3 drift(vec3 at) {
      int r = int(kind.x + .5), h = int(kind.z + 1.5) - 1; float gone = smoothstep(0., 1., alive[r]), over = h < 0 ? 0. : smoothstep(0., 1., alive[h]); if (fract(kind.z + 1.) > .1) { gone = max(gone, over); } low = over * (1. - gone); float light = thin[r] * (1. - gone); vec2 out2 = at.xz - home, way = out2 / max(length(out2), .5);
      float ahead = h < 0 ? 0. : thin[h]; ahead = max(ahead, kind.w * thin[r]);
      haze = max(light * .55, next.z * (1. - smoothstep(4.5, 9., length((at.xz - next.xy - vec2(0., 2.5)) * vec2(1., .62))))); haze = max(max(haze, ahead * .62), low * .30); dense = 1. - gone;
      at.xz += way * gone * 24.; at.y += gone * 5. - haze * .9; at.x += sin(time * .10 + kind.y) * 2.1 + haze * sin(time * .16 + kind.y * 1.7) * 2.4; at.z += cos(time * .08 + kind.y * 1.3) * .9; at.y += sin(time * .24 + kind.y * 2.) * .26; return at; }`;
  const instanced = (material, list) => { const geometry = new THREE.PlaneGeometry(2, 2), mesh = new THREE.InstancedMesh(geometry, material, list.length), d = new THREE.Object3D(); geometry.setAttribute('home', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(({ site }) => [site.x, site.z])), 2)); geometry.setAttribute('kind', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(({ region, seed, hides, front }) => [region, seed, hides, front])), 4)); list.forEach(({ x, y, z, size }, i) => { d.position.set(x, y, z); d.scale.setScalar(size); d.updateMatrix(); mesh.setMatrixAt(i, d.matrix); }); mesh.frustumCulled = false; return mesh; };
  // They face the viewer, and are pushed a little towards the lens in depth, so the ground never cuts through them.
  const place = `float size = length(vec3(instanceMatrix[0])); vec3 at = drift(vec3(instanceMatrix[3])); at.y -= low * (1.1 + size * .22); vec4 v = viewMatrix * vec4(at, 1.); float away = -v.z; dense *= smoothstep(9., 26., away);`, settle = 'gl_Position = projectionMatrix * v; vec4 nearer = projectionMatrix * vec4(v.xy, v.z + size * 1.5, 1.); if (nearer.w > 1.) gl_Position.z = nearer.z / nearer.w * gl_Position.w; if (dense < .004) gl_Position = vec4(0., 0., 2., 1.);';
  const cloud = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms, vertexShader: `${move} varying float own, far; void main() { ${place} own = fract(kind.y * 5.31); far = smoothstep(170., 560., away); vec2 cell = vec2(step(.5, fract(kind.y * 1.37)), step(.5, fract(kind.y * 2.71))), flip = vec2(fract(kind.y * 3.3) > .5 ? 1. : -1., 1.); q = (cell + (position.xy * flip * .985 * vec2(1., -1.) * .5 + .5)) * .5; float swell = mix(.72, 1., dense) * (1. + .035 * sin(time * .45 + kind.y * 3.)) * (1. + haze * .35); v.xy += position.xy * vec2(1.62 + low * .5, 1.30 - haze * .38 - low * .30) * size * swell; ${settle} }`,
    fragmentShader: `uniform sampler2D banks; uniform vec3 tone, under; varying float dense, haze, own, far; varying vec2 q; void main() { vec4 t = texture2D(banks, q); float shade = t.r + (own - .5) * .10, a = t.g * dense * mix(.97, .42, haze); if (a < .004) discard;
      vec3 c = mix(under, mix(under, tone, .72), smoothstep(.16, .50, shade)); c = mix(c, tone, smoothstep(.48, .86, shade)); c = mix(c, tone * .97, max(far * .35, haze * .22)); gl_FragColor = vec4(c, a);\n#include <colorspace_fragment>\n}` });
  // Veils: wide, faint wisps that stream slowly past and fade out at both ends of their way.
  const veil = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms, vertexShader: `${move} varying float pass; void main() { ${place} float way = fract(time * .012 + kind.y * .73); v.x += (way - .5) * 17.; pass = sin(way * 3.14159); q = position.xy; v.xy += position.xy * vec2(.86, .24) * size; ${settle} }`,
    fragmentShader: `varying float dense, haze, pass; varying vec2 q; uniform vec3 tone; void main() { float a = smoothstep(1., 0., length(q)); gl_FragColor = vec4(vec3(.975, .992, 1.) * tone, a * a * mix(.55, .62, haze) * dense * pass);\n#include <colorspace_fragment>\n}` });
  const group = new THREE.Group(), body = instanced(cloud, banks), wisps = instanced(veil, veils); body.renderOrder = 5; wisps.renderOrder = 6; group.add(body, wisps); group.name = 'clouds';
  return { group, count: banks.length, tone: uniforms.tone.value, shade: uniforms.under.value };
}
