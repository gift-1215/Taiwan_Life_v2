// The sea, the ponds, 大甲溪 and its falls.
import * as THREE from 'three';
import { REACH, RIVER, SEA, SITES, STEPS, drawnCoast, groundAt, landDistance, poolsOf, riverLevel, waterLevel } from './geo.js';
import { REGION_COUNT, world } from './land.js';

const SHORE = 22;
export function shoreTexture() {
  const step = 1.25, nx = Math.ceil((REACH.x1 - REACH.x0) / step), nz = Math.ceil((REACH.z1 - REACH.z0) / step), data = new Uint8Array(nx * nz * 4);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = REACH.x0 + (i + .5) * step, z = REACH.z0 + (j + .5) * step, d = -drawnCoast(x, z), n = (j * nx + i) * 4; data[n] = Math.max(0, Math.min(255, Math.round((d + 2) / SHORE * 255))); data[n + 3] = 255; }
  const texture = new THREE.DataTexture(data, nx, nz); texture.minFilter = texture.magFilter = THREE.LinearFilter; texture.needsUpdate = true; return texture;
}

export const waterUniforms = { time: world.time, shallow: { value: new THREE.Color('#8fe6d8') }, middle: { value: new THREE.Color('#57cfd1') }, deep: { value: new THREE.Color('#35b3cb') }, foam: { value: new THREE.Color('#ffffff') }, horizon: { value: new THREE.Color('#cfeef2') } };
const noiseCode = `float hash(vec2 p) { return fract(sin(dot(p, vec2(123.34, 456.21))) * 43758.5453); }
  float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }`;

export function makeSea() {
  const shore = shoreTexture(), abyss = SITES['deep-water'], bay = SITES.estuary;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...waterUniforms, shore: { value: shore }, box: { value: new THREE.Vector4(REACH.x0, REACH.z0, REACH.x1 - REACH.x0, REACH.z1 - REACH.z0) }, alive: world.alive, haze: { value: new THREE.Vector2(260, 1100) }, trench: { value: new THREE.Vector4(abyss.x, abyss.z, abyss.rx, abyss.rz) }, bay: { value: new THREE.Vector4(bay.x, bay.z, bay.rx, bay.rz) } },
    vertexShader: 'varying vec2 spot; void main() { vec4 w = modelMatrix * vec4(position, 1.); spot = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec2 spot; uniform float time, alive[${REGION_COUNT}]; uniform vec3 shallow, middle, deep, foam, horizon; uniform sampler2D shore; uniform vec4 box, trench, bay; uniform vec2 haze; ${noiseCode}
      // One short drawn wave per cell of a wide grid, bobbing in place.
      float strokes(vec2 p, float size) { vec2 cell = floor(p / size), l = fract(p / size) - .5; float c = hash(cell + 7.3); l += vec2(hash(cell) - .5, hash(cell + 3.1) - .5) * .44; float life = sin(time * .6 + c * 40.), bend = .020 * sin(l.x * 34. + c * 6.), span = .07 + .10 * hash(cell + 1.7); return smoothstep(.013, .006, abs(l.y + bend)) * smoothstep(span, span * .72, abs(l.x)) * step(.56, c) * smoothstep(-.1, .7, life); }
      void main() {
        float away = distance(cameraPosition, vec3(spot.x, 0., spot.y)); vec2 uv = (spot - box.xy) / box.zw; float inside = step(0., uv.x) * step(uv.x, 1.) * step(0., uv.y) * step(uv.y, 1.);
        float d = mix(20., texture2D(shore, uv).r * ${SHORE.toFixed(1)} - 2., inside), swell = soft(spot * .13 + vec2(time * .09, -time * .05)), wob = soft(spot * .55 + vec2(-time * .15, time * .10)) - .5, blur = clamp(away * .0012, .03, .5);
        float a = smoothstep(3.4 - blur, 3.4 + blur, d + wob * 1.4 + swell), b = smoothstep(8.6 - blur, 8.6 + blur, d + wob * 2.2 + swell * 2.);
        vec3 water = mix(shallow, mix(middle, deep, b), a);
        // The trench off Hualien turns dark blue; the shallow bay in the west turns clear once each is cared for.
        vec2 q = (spot - trench.xy) / trench.zw; float hole = smoothstep(1.28, .55, length(q) + wob * .22) * alive[${abyss.region}]; water = mix(water, deep * vec3(.40, .62, .82), hole * .85);
        vec2 r = (spot - bay.xy) / bay.zw; float reef = smoothstep(1.2, .7, length(r) + wob * .25) * alive[${bay.region}]; water = mix(water, mix(middle, shallow, .55), reef * .55 * a);
        float line = .34 + .14 * sin(time * .9 + spot.x * .30 + spot.y * .24) + wob * .30, edge = 1. - smoothstep(line - blur * .5, line + blur * .7, d), roll = fract(time * .10 + swell * .25), front = mix(3.0, .5, roll) + wob * .6;
        float rolling = (1. - smoothstep(.07, .07 + blur, abs(d - front))) * smoothstep(0., .25, roll) * (1. - smoothstep(.75, 1., roll)), near = 1. - smoothstep(110., 300., away);
        float drawn = max(strokes(spot, 9.4), strokes(spot + vec2(31.7, 12.9), 14.8)) * near * smoothstep(3.6, 5.2, d);
        water = mix(water, foam, clamp(edge * .96 + rolling * .62 + drawn * .46, 0., 1.));
        // Behind the line of foam a thin sheet of water over sand.
        water = mix(water, mix(shallow, vec3(.88, .77, .47), .62), smoothstep(-.10, -.62, d + wob * .3));
        // Under the beach it is sand, for the hairlines where two pieces of ground meet, and further in it is earth.
        water = mix(water, mix(vec3(.91, .79, .46), vec3(.42, .30, .15), smoothstep(-1.75, -1.95, d)), smoothstep(-.7, -1.1, d));
        water = mix(water, horizon, smoothstep(haze.x, haze.y, away));
        gl_FragColor = vec4(water, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(4800, 4800), material); sea.rotation.x = -Math.PI / 2; sea.position.y = SEA; sea.name = 'sea'; return sea;
}

// Fresh water: a pond in each home that has one, and the river. `flow` 1 streams along the river, 0 lies still.
function freshMaterial() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...waterUniforms, alive: world.alive }, vertexShader: 'attribute vec4 stream; varying vec4 s; varying vec3 spot; void main() { s = stream; vec4 w = modelMatrix * vec4(position, 1.); spot = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    // stream: distance to the bank, distance run, how steep, region
    fragmentShader: `varying vec4 s; varying vec3 spot; uniform float time, alive[${REGION_COUNT}]; uniform vec3 shallow, middle, deep, foam; ${noiseCode}
      void main() { float melt = clamp(fract(s.w + .002) / .45, 0., 1.), home = floor(s.w + .002), on = smoothstep(.15, .7, alive[int(home + .5)]), fall = smoothstep(.2, .8, s.z), run = s.y - time * mix(1.3, 5., fall); float wob = soft(vec2(spot.x, spot.z) * 1.3 + time * .25) - .5;
        vec3 water = mix(shallow, middle, smoothstep(.2, 1.3, s.x + wob * .6)); water = mix(water, mix(middle, deep, .45), smoothstep(1.7, 2.9, s.x + wob));
        float streak = smoothstep(.62, .72, soft(vec2(s.x * mix(2.2, 5., fall), run * mix(.55, .30, fall)))), rim = 1. - smoothstep(.12 + wob * .16, .24 + wob * .16, s.x);
        float ring = s.y < 0. ? smoothstep(.10, .03, abs(fract(length(spot.xz) * .8 - time * .12) - .5) ) * 0. : 0.;
        water = mix(water, foam, clamp(rim * .75 + streak * mix(.30, .95, fall) * step(0., s.y) + ring, 0., 1.) * (1. - melt)); water = mix(water, shallow, melt); gl_FragColor = vec4(mix(vec3(.90, .89, .84), water, on), mix(.75, mix(abs(home - ${SITES['spring-creek'].region}.) < .4 ? .50 : .80, .96, fall), on) * (1. - smoothstep(.1, 1., melt))); // A mountain stream is clear enough to see the trout.
        #include <colorspace_fragment>
      }` });
}
export function makeFresh() {
  const position = [], stream = [], quad = (a, b, c, d) => { for (const [p, s] of [a, b, c, a, c, d]) { position.push(...p); stream.push(...s); } };
  for (const site of Object.values(SITES)) for (const [px, pz, rx, rz] of site.sea ? [] : poolsOf(site.id)) {
    const y = waterLevel(site), n = 36, at = (i, k) => { const a = i / n * Math.PI * 2, x = Math.cos(a) * (rx + .9) * k, z = Math.sin(a) * (rz + .9) * k; return [[site.x + px + x, y, site.z + pz + z], [(1 - k) * Math.min(rx, rz) + .02, -1, 0, site.region]]; };
    for (let i = 0; i < n; i++) for (const [k, l] of [[0, .4], [.4, .7], [.7, .88], [.88, 1]]) quad(at(i, k), at(i + 1, k), at(i + 1, l), at(i, l));
  }
  // The river follows the ground down, with a white sheet wherever it drops.
  const region = SITES['spring-creek'].region, ridge = SITES.ridge.region, path = []; let run = 0;
  for (let i = 0; i < RIVER.length - 1; i++) { const [ax, az, ar] = RIVER[i], [bx, bz, br] = RIVER[i + 1], long = Math.hypot(bx - ax, bz - az), n = Math.ceil(long / .45); for (let k = 0; k < n; k++) { const t = k / n, u = t * t * (3 - 2 * t) * .4 + t * .6, x = ax + (bx - ax) * u + Math.sin(run * .35) * .12, z = az + (bz - az) * t; const land = landDistance(x, z); if (land > -3) path.push({ x, z, r: ar + (br - ar) * t, run, melt: Math.min(1, Math.max(0, (-.1 - land) / 2.6)) }); run += long / n; } }
  let level = waterLevel(SITES['spring-creek']);
  for (const p of path) { const ground = p.z > 41 && groundAt(p.x, p.z) < STEPS[0] + .1 ? riverLevel(p.z) - .07 : groundAt(p.x, p.z); level = Math.min(level, Math.max(SEA + .06, ground + .07)); p.y = level; }
  // Water leaves the edge a little before it falls, clear of the rock.
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1], c = path[Math.min(path.length - 1, i + 2)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, ex = c.x - b.x, ez = c.z - b.z, m = Math.hypot(ex, ez) || l, n1 = [-dz / l, dx / l], n2 = i + 2 < path.length ? [-ez / m, ex / m] : n1, steep = Math.min(1, (a.y - b.y) / .8), where = i / path.length < .55 ? region : ridge;
    for (const [u, v] of [[-1, -.5], [-.5, 0], [0, .5], [.5, 1]]) { const edge = k => a.r * (1 - Math.abs(k)) + .02, at = (p, n, k, r, out) => [[p.x + n[0] * k * p.r + dx / l * out, p.y, p.z + n[1] * k * p.r + dz / l * out], [edge(k), r, steep, where + p.melt * .45]]; quad(at(a, n1, u, a.run, steep > .3 ? .5 : 0), at(b, n2, u, b.run, steep > .3 ? .35 : 0), at(b, n2, v, b.run, steep > .3 ? .35 : 0), at(a, n1, v, a.run, steep > .3 ? .5 : 0)); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('stream', new THREE.Float32BufferAttribute(stream, 4)); g.computeBoundingSphere();
  const material = freshMaterial(); material.side = THREE.DoubleSide; const mesh = new THREE.Mesh(g, material); mesh.name = 'fresh water'; mesh.renderOrder = 2; return mesh;
}

export function makeSky() {
  const material = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { zenith: { value: new THREE.Color('#7fcdf0') }, horizon: waterUniforms.horizon }, vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); }',
    fragmentShader: 'varying vec3 way; uniform vec3 zenith, horizon; void main() { gl_FragColor = vec4(mix(horizon, zenith, smoothstep(0., .34, normalize(way).y)), 1.);\n#include <colorspace_fragment>\n}' });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 12), material); dome.frustumCulled = false; dome.renderOrder = -10; return dome;
}
