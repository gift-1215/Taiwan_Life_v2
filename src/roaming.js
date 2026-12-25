import { CatmullRomCurve3, CubicBezierCurve3, CurvePath, LineCurve3, MathUtils, Vector3 } from 'three';
import { SEA_LEVEL, boundaryDistance, groundHeight } from './landscape.js';
import { randomFrom } from './models.js';

const TAU = Math.PI * 2;
const GRID = .64;
const profiles = {
  muntjac: { speed: .93, clearance: .91, range: [5.5, 11], rest: [7, 14], rare: [33, 66], special: [5, 9], anchor: 'tree', visit: ['water','drink'], idle: 'graze', active: [.68, .94, .38, .90] },
  magpie: { speed: .85, clearance: 1.37, range: [2.1, 5.5], rest: [4, 10], rare: [23, 56], special: [3, 5], travel: 2.65, idle: 'peck', active: [.92, .58, .11, .88] },
  salmon: { clearance:.54, rare:[12,20] },
  frog: { speed: .48, clearance: .34, range: [1.3, 3.5], rest: [9, 18], rare: [32, 58], special: [7, 13], anchor: 'pond', idle: 'watch', active: [.21, .70, .91, .42] },
  hare: { speed: 1.34, clearance: .66, range: [3.5, 7.5], rest: [7, 16], rare: [29, 60], special: [4, 7], visit: ['form','rest'], idle: 'graze', active: [.32, .84, .89, .63] },
  pangolin: { speed: .48, clearance: 1.01, range: [2.1, 5.8], rest: [11, 22], rare: [42, 78], special: [8, 13], visit: ['den','rest'], idle: 'graze', active: [.15, .67, .86, .34] },
  civet: { speed: .86, clearance: .97, range: [4, 9], rest: [8, 17], rare: [35, 72], special: [4, 8], visit: ['fruit','special'], idle: 'watch', active: [.22, .74, .92, .45] },
  leopardcat: { speed: .74, clearance: .94, range: [4.7, 10], rest: [6, 15], rare: [38, 76], special: [4, 8], travel: .34, visit: ['overlook','watch'], idle: 'watch', active: [.30, .87, .81, .63] },
  turtle: { speed: 1.15, clearance: 1.62, range: [5, 8], rest: [4, 8], rare: [30, 50], idle:'swim', active:[.7,.8,.8,.7] },
  whale: { speed: 1.84, clearance: 4.55, range: [8, 16], rest: [5, 9], rare: [33, 59], idle:'swim', active:[.7,.7,.7,.7] },
  bear: { speed: .73, clearance: 1.24, range: [5.7, 14], rest: [9, 21], rare: [38, 70], special: [4, 8], visit: ['food','graze'], idle: 'graze', active: [.70, .83, .51, .78] },
};
const lightIndex = { day: 0, dusk: 1, night: 2, dawn: 3 };
const gaits = {
  muntjac: { stride:.73, stance:.59, lift:.13, left:[.07,.81], right:[.57,.31] },
  hare: { stride:.82, stance:.39, lift:.13, left:[.49,.02], right:[.55,.08] },
  pangolin: { stride:.43, stance:.71, lift:.073, left:[.15,.40], right:[.65,.90] },
  civet: { stride:.63, stance:.64, lift:.109, left:[.08,.78], right:[.58,.28] },
  leopardcat: { stride:.72, stance:.65, lift:.114, left:[.18,.91], right:[.68,.41] },
  bear: { stride:.91, stance:.69, lift:.142, left:[.10,.38], right:[.60,.88] },
};
const scriptedSpecial = new Set(['bear','pangolin']);

export function gaitFor(id, behavior) {
  const base=gaits[id];
  if(!base || !['walk','trot','stalk','chase','skitter','hop'].includes(behavior)) return null;
  if(behavior==='trot') return { ...base,stride:.97,stance:.50,lift:.16,left:[.08,.55],right:[.57,.05] };
  if(behavior==='stalk') return { ...base,stride:.46,lift:.055,stance:.77 };
  if(behavior==='chase') return { ...base,stride:.92,stance:.52,lift:.17,left:[.08,.53],right:[.57,.03] };
  if(behavior==='skitter') return { ...base,stride:base.stride*.84,lift:.12,stance:.53 };
  if(behavior==='hop') return { ...base,stride:1.08,lift:.21,stance:.33 };
  return base;
}

export function routeSample(route, distance) {
  const rate = MathUtils.clamp(distance / route.length, 0, 1);
  return { point: route.curve.getPointAt(rate), heading: route.curve.getTangentAt(rate).normalize() };
}

export function roamingSpace(area, id, worldObstacles, worldInterest = [], { air = [], height } = {}) {
  const profile = profiles[id];
  if (id === 'whale' || id === 'turtle' || id==='salmon') {
    return { area, id, profile, clear:()=>false, perches:[], nodes:[], anchors:[], interest:[], marine:true };
  }
  const margin = profile.clearance + .06;
  const blockers = worldObstacles.map(obstacle => ({ ...obstacle, x: obstacle.x - area.x, z: obstacle.z - area.z, safeX: obstacle.rx + margin, safeZ: obstacle.rz + margin }))
    .filter(({ x, z, rx, rz }) => Math.abs(x) < area.rx + rx + 2.4 && Math.abs(z) < area.rz + rz + 2.4);
  const elevation = height ? (x,z)=>height(area.x+x,area.z+z) : (x,z)=>groundHeight(area,x,z);
  const inside = (x, z) => {
    const edge = boundaryDistance(area,x,z);
    if (edge < Math.max(1.16,margin+.38)) return false;
    const y = elevation(x,z);
    if (y < SEA_LEVEL+.26 || (height && edge < 4.0 && y > groundHeight(area,x,z,area.stage)+.58)) return false;
    if (id==='leopardcat' && (y<5.30 || edge<2.8)) return false;
    const slope = Math.hypot(elevation(x+.45,z)-elevation(x-.45,z),elevation(x,z+.45)-elevation(x,z-.45));
    return slope < (id==='bear' ? 1.10 : .64);
  };
  const clear = (x, z) => inside(x, z) && blockers.every(blocker =>
    ((x - blocker.x) / blocker.safeX) ** 2 + ((z - blocker.z) / blocker.safeZ) ** 2 >= 1);
  const segmentClear = (from, to) => {
    const dx = to.x - from.x, dz = to.z - from.z;
    if (blockers.some(blocker => {
      const x = (from.x - blocker.x) / blocker.safeX, z = (from.z - blocker.z) / blocker.safeZ;
      const vx = dx / blocker.safeX, vz = dz / blocker.safeZ;
      const t = MathUtils.clamp(-(x * vx + z * vz) / (vx * vx + vz * vz || 1), 0, 1);
      return (x + t * vx) ** 2 + (z + t * vz) ** 2 < 1;
    })) return false;
    const samples = Math.ceil(from.distanceTo(to) / .14);
    for (let i = 1; i < samples; i++) {
      const t = i / samples;
      if (!inside(from.x + dx * t, from.z + dz * t)) return false;
    }
    return true;
  };

  const grid = new Map();
  const horizontal = Math.ceil(area.rx / GRID), vertical = Math.ceil(area.rz / GRID);
  for (let row = -vertical; row <= vertical; row++) {
    for (let col = -horizontal; col <= horizontal; col++) {
      const x = col * GRID, z = row * GRID;
      if (clear(x, z)) grid.set(`${col}:${row}`, { col, row, point: new Vector3(x, 0, z), neighbors: [] });
    }
  }
  for (const node of grid.values()) {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const neighbor = grid.get(`${node.col + dx}:${node.row + dz}`);
      if (neighbor && segmentClear(node.point, neighbor.point)) node.neighbors.push(neighbor);
    }
  }

  // Keep the largest connected clearing, including corridors around ponds and rocks.
  let nodes = [];
  const seen = new Set();
  for (const node of grid.values()) {
    if (seen.has(node)) continue;
    const region = [node]; seen.add(node);
    for (const visit of region) for (const neighbor of visit.neighbors) {
      if (!seen.has(neighbor)) { region.push(neighbor); seen.add(neighbor); }
    }
    if (region.length > nodes.length) nodes = region;
  }
  const interest = worldInterest.filter(site => site.area === area.id).map(site => ({ ...site, x: site.x - area.x, z: site.z - area.z }));
  const anchors = blockers.filter(blocker => blocker.area === area.id && blocker.kind === profile.anchor);
  const airspace = id === 'magpie' ? magpieAirspace(area,air,elevation,interest) : null;
  return { area, id, profile, clear, segmentClear, nodes, anchors, interest, perches: airspace?.perches ?? [], airspace };
}

const wingsAndTail = 1.56, belowFeet = .19, aboveWings = 1.47;

function magpieAirspace(area, boxes, elevation, interest) {
  const air = boxes.map(box=>({ ...box, minX:box.minX-area.x,maxX:box.maxX-area.x,minZ:box.minZ-area.z,maxZ:box.maxZ-area.z }))
    .filter(box=>box.minX<area.rx+5&&box.maxX>-area.rx-5&&box.minZ<area.rz+5&&box.maxZ>-area.rz-5);
  const footprint = [[0,0], ...Array.from({length:8},(_,index)=>[Math.cos(index*TAU/8)*wingsAndTail, Math.sin(index*TAU/8)*wingsAndTail])];
  function withinReach(box,x,z,spare=0) {
    const dx=Math.max(0,box.minX-x,x-box.maxX), dz=Math.max(0,box.minZ-z,z-box.maxZ);
    return dx*dx+dz*dz < (wingsAndTail+spare)**2;
  }
  // `spare` asks for that much extra room below the feet, above the wings and at the wing tips.
  function clear(point, spare = 0) {
    const reach=1+spare/wingsAndTail;
    if (footprint.some(([dx,dz])=>elevation(point.x+dx*reach,point.z+dz*reach)>point.y-belowFeet-spare)) return false;
    return !air.some(box=>box.maxY>point.y-belowFeet-spare&&box.minY<point.y+aboveWings+spare&&withinReach(box,point.x,point.z,spare));
  }
  function ceiling(x,z) {
    let y=Math.max(...footprint.map(([dx,dz])=>elevation(x+dx,z+dz)));
    for(const box of air) if(withinReach(box,x,z)) y=Math.max(y,box.maxY);
    return y;
  }
  const perches=[];
  for(const site of interest){
    if(site.kind!=='perch') continue;
    const point=new Vector3(site.x,site.y,site.z), top=ceiling(site.x,site.z)+belowFeet+.10;
    // A perch must be clear all the way up, including the first wingbeat.
    if(!clear(point)||Array.from({length:12},(_,index)=>point.clone().setY(MathUtils.lerp(point.y,Math.max(point.y,top),index/11))).some(next=>!clear(next))) continue;
    point.yaw=site.yaw;
    point.support=site.support;
    perches.push(point);
  }
  return { clear,ceiling,perches };
}

function flightSafe(airspace, route, from = 0) {
  const count=Math.max(1,Math.ceil((route.length-from)/.06));
  for(let i=0;i<=count;i++){
    const at=MathUtils.lerp(from,route.length,i/count), away=Math.min(at,route.length-at);
    // Leave a hand's width of extra room along the way; at either perch the branch itself is close.
    if(!airspace.clear(routeSample(route,at).point,Math.min(.06,away*.05))) return false;
  }
  return true;
}

function flightRoute(airspace, start, end) {
  const horizDist = Math.hypot(end.x - start.x, end.z - start.z);
  if (horizDist < 0.5) return null;
  const samples=Math.max(8,Math.ceil(horizDist/.42));
  const clearance=Array.from({length:samples},(_,index)=>{
    const point=start.clone().lerp(end,index/(samples-1));
    return airspace.ceiling(point.x,point.z);
  });
  const cruise=Math.max(start.y+1.25,end.y+1.25,...clearance.map(height=>height+belowFeet+.82));
  const direction=end.clone().sub(start).setY(0).normalize();
  const side=new Vector3(-direction.z, 0, direction.x);
  const sweep=Math.min(1.6, horizDist * 0.16) * ((Math.sin(start.x * 3.1 + end.z * 2.3) >= 0) ? 1 : -1);
  // Natural bird flight: forward-angled climb, sweeping glide arc, flared angled landing. Among trees the
  // shallow arc often clips a crown, so try the other side next, then steeper climbs that leave and
  // reach the perch almost vertically. Without these a bird boxed in by crowns never takes off.
  for (const [lead, lift, bend] of [[.28,.85,1],[.28,.85,-1],[.12,.96,.6],[.12,.96,-.6],[.03,1,0]]) {
    const reach=Math.min(2.2, horizDist*lead), arcSweep=sweep*bend;
    const c1 = start.clone().addScaledVector(direction, reach).addScaledVector(side, arcSweep * 0.55);
    c1.y = MathUtils.lerp(start.y, cruise, lift);
    const mid = start.clone().lerp(end, 0.5).addScaledVector(side, arcSweep);
    mid.y = cruise + Math.min(0.85, horizDist * 0.08);
    const c2 = end.clone().addScaledVector(direction, -reach).addScaledVector(side, arcSweep * 0.55);
    c2.y = MathUtils.lerp(end.y, cruise, lift-.05);
    const curve = new CatmullRomCurve3([start.clone(), c1, mid, c2, end.clone()]);
    curve.arcLengthDivisions = 120;
    const route={curve,length:curve.getLength()};
    if (flightSafe(airspace,route)) return route;
  }
  return null;
}

export function bodyRoom(a, radiusA, b, radiusB) {
  const height = Math.max(.56, (radiusA + radiusB) * .66);
  return Math.abs(a.y - b.y) >= height || Math.hypot(a.x - b.x, a.z - b.z) >= radiusA + radiusB + .15;
}

function nearestNode(space, point, predicate = () => true) {
  let best, distance = Infinity;
  for (const node of space.nodes) {
    const squared = node.point.distanceToSquared(point);
    if (squared < distance && predicate(node.point)) { best = node; distance = squared; }
  }
  return best;
}

function connectedWaypoints(space, start, end) {
  if (space.segmentClear(start, end)) return [start, end];
  const first = nearestNode(space, start, point => space.segmentClear(start, point));
  const last = nearestNode(space, end, point => space.segmentClear(end, point));
  if (!first || !last) return null;
  const costs = new Map([[first, 0]]), parent = new Map();
  const remaining = new Set([first]);
  while (remaining.size) {
    let selected, estimate = Infinity;
    for (const node of remaining) {
      const total = costs.get(node) + node.point.distanceTo(end);
      if (total < estimate) { selected = node; estimate = total; }
    }
    if (selected === last) break;
    remaining.delete(selected);
    for (const neighbor of selected.neighbors) {
      const cost = costs.get(selected) + selected.point.distanceTo(neighbor.point);
      if (cost >= (costs.get(neighbor) ?? Infinity)) continue;
      costs.set(neighbor, cost); parent.set(neighbor, selected); remaining.add(neighbor);
    }
  }
  if (last !== first && !parent.has(last)) return null;
  const reversed = [end];
  for (let node = last; node; node = parent.get(node)) reversed.push(node.point);
  reversed.push(start);
  const points = reversed.reverse();
  const waypoints = [start];
  for (let cursor = 0; cursor < points.length - 1;) {
    let next = points.length - 1;
    while (next > cursor + 1 && !space.segmentClear(points[cursor], points[next])) next--;
    if (waypoints.at(-1).distanceToSquared(points[next]) > 1e-6) waypoints.push(points[next]);
    cursor = next;
  }
  return waypoints;
}

function alongClear(space, route, from = 0) {
  const count = Math.max(1, Math.ceil((route.length - from) / .21));
  let previous = null;
  for (let i = 0; i <= count; i++) {
    const { point } = routeSample(route, MathUtils.lerp(from, route.length, i / count));
    if (!space.clear(point.x, point.z) || (previous && !space.segmentClear(previous, point))) return false;
    previous = point;
  }
  return true;
}

function planRoute(space, start, end) {
  if (!space.clear(end.x, end.z) || start.distanceToSquared(end) < .08 ** 2) return null;
  const points = connectedWaypoints(space, start, end);
  if (!points || points.length < 2) return null;
  if (points.length > 2) {
    const curve = new CatmullRomCurve3(points);
    curve.arcLengthDivisions = 100;
    const route = { curve, length: curve.getLength() };
    if (alongClear(space, route)) return route;
  }
  const curve = new CurvePath();
  for (let i = 1; i < points.length; i++) curve.add(new LineCurve3(points[i - 1], points[i]));
  return { curve, length: curve.getLength() };
}

const roll = (track, [low, high]) => MathUtils.lerp(low, high, track.random());

export function roamingTrack(space, index, seed, occupied = [], light = 'day') {
  const { area, profile } = space;
  const random=randomFrom(seed);
  const angle = .72 + index * 2.399+(space.id==='bear'?(random()-.5)*.84:0);
  const preferred = space.id === 'bear'
    ? new Vector3(Math.cos(angle)*area.rx*.56,0,Math.sin(angle)*area.rz*.57)
    : new Vector3(area.rx*.47*Math.cos(angle),0,area.rz*.46*Math.sin(angle));
  const available = point => occupied.every(other => bodyRoom(point,profile.clearance,other,profile.clearance));
  const spawn = nearestNode(space, preferred, available);
  const track = {
    space, index, random, age: 0, point: spawn?.point.clone() ?? preferred,
    heading: new Vector3(0, 0, 1), phase: null, needsPlacement:!spawn,
  };
  track.specialAt = scriptedSpecial.has(space.id) ? Infinity : roll(track, profile.rare);
  track.visitAt = roll(track,[16,34]);
  if (space.marine) return track;
  if (space.perches.length) {
    const places = space.perches.filter(available);
    const position = places[(index * 3) % places.length];
    track.needsPlacement=!position;
    if(position){track.point.copy(position);facePerch(track,position);}
    setStill(track, 'watch', roll(track,[3,6]));
  } else if (profile.active[lightIndex[light]] > .30) move(track, null);
  else setStill(track, track.random() < .72 ? 'rest' : profile.idle, roll(track, [4, 10]));
  return track;
}

export function updateRoamingSpace(track, space, available = () => true) {
  track.space = space;
  if (space.marine) return;
  if (space.airspace) {
    if (available(track.point) && track.phase?.route && flightSafe(space.airspace,track.phase.route,track.phase.distance)) return;
    const perch=space.perches.find(point=>point.distanceToSquared(track.point)<.022&&available(point));
    if(perch) { track.point.copy(perch); return; }
    if(space.airspace.clear(track.point)&&available(track.point)) {
      track.phase=null;
      return;
    }
    const fallback=space.perches.filter(available).reduce((best,point)=>!best||point.distanceToSquared(track.point)<best.distanceToSquared(track.point)?point:best,null);
    if(fallback) { track.point.copy(fallback); facePerch(track,fallback); }
    track.needsPlacement=!fallback;
    track.phase=null;
    return;
  }
  if (!space.clear(track.point.x, track.point.z)||!available(track.point)) {
    const nearest = nearestNode(space, track.point, available);
    if (nearest) track.point.copy(nearest.point);
    track.needsPlacement=!nearest;
    track.phase = null;
  } else if (track.phase?.route && !alongClear(space, track.phase.route, track.phase.distance)) {
    track.phase = null;
  }
}

function move(track, mission) {
  const { space, point } = track;
  const { profile } = space;
  const radius = roll(track, profile.range);
  const angle = roll(track, [0, TAU]);
  let route;
  for(const offset of [0,1.28,-1.28,2.57,-2.57]){
    const aim=angle+offset;
    const target=new Vector3(point.x+Math.cos(aim)*radius,0,point.z+Math.sin(aim)*radius);
    const closest=nearestNode(space,target,next=>next.distanceToSquared(point)>(profile.range[0]*.75)**2);
    if(!closest) continue;
    const path=planRoute(space,point.clone(),closest.point);
    if(path && path.length<=profile.range[1]*1.75){route=path;break;}
  }
  if(!route) return false;
  const quicker=!mission && ['muntjac','hare'].includes(space.id) && track.random()<.21;
  const behavior=quicker ? (space.id==='muntjac' ? 'trot' : 'hop') : mission || 'walk';
  const speed = (quicker ? profile.speed*1.58 : mission === 'special' ? profile.travel : profile.speed) * roll(track, [.87, 1.14]);
  track.phase = { behavior, route, speed, distance: 0, remaining: route.length / speed };
  return true;
}

function setStill(track, behavior, duration, face) {
  track.phase = { behavior, remaining: duration, distance: 0, route: null };
  if (face) track.heading.copy(face).sub(track.point).normalize();
}

function giveWay(track, room) {
  const {space,point,heading}=track;
  const right=new Vector3(heading.z,0,-heading.x);
  const first=track.index%2?1:-1;
  for(const side of [first,-first]){
    const target=point.clone().addScaledVector(right,side*(space.profile.clearance+1.1)).addScaledVector(heading,-.63);
    const open=next=>next.distanceToSquared(point)>.72 && next.distanceToSquared(point)<11 && room(next);
    const node=nearestNode(space,target,open);
    if(!node) continue;
    const route=planRoute(space,point.clone(),node.point);
    if(!route || route.length>4.4 || ![.26,.53,.78].every(at=>room(routeSample(route,route.length*at).point))) continue;
    const speed=space.profile.speed*.82;
    track.phase={behavior:'walk',route,speed,distance:0,remaining:route.length/speed};
    return true;
  }
  return false;
}

function towardAnchor(track, anchors, behavior, duration) {
  const { profile } = track.space;
  const anchor = anchors[Math.floor(track.random() * anchors.length)];
  if (!anchor) return false;
  const face = new Vector3(anchor.x, 0, anchor.z);
  const bearing = Math.atan2(track.point.z - anchor.z, track.point.x - anchor.x);
  for (const turn of [0, -.6, .6, -1.25, 1.25, Math.PI]) {
    const angle = bearing + turn;
    const margin = profile.clearance + (anchor.kind === 'water' ? .30 : .11);
    const target = anchor.rx ? new Vector3(
      anchor.x + Math.cos(angle) * (anchor.rx + margin), 0,
      anchor.z + Math.sin(angle) * (anchor.rz + margin),
    ) : face;
    const route = planRoute(track.space, track.point.clone(), target);
    if (!route) continue;
    track.phase = { behavior: 'walk', route, speed: profile.speed, distance: 0,
      remaining: route.length / profile.speed, arrival: { behavior, duration, face: anchor.rx ? face : null } };
    return true;
  }
  return false;
}

// Use the same path and collision checks for authored wildlife visits and free roaming.
export function directVisit(track, location, { speed = track.space.profile.speed, pose = 'walk', room = () => true, maxDistance = Infinity, exact = false } = {}) {
  const point = new Vector3(location.x, 0, location.z);
  const node = exact && track.space.clear(point.x,point.z) && room(point) ? {point} : nearestNode(track.space, point, target => room(target));
  if (!node || point.distanceTo(node.point) > 1.95) return null;
  const target = node.point;
  const route = planRoute(track.space, track.point.clone(), target);
  if ((!route && track.point.distanceTo(target) > .10) || route?.length > maxDistance) return null;
  const phase = { behavior:pose, route, speed, distance:0, remaining:route ? route.length/speed : 0 };
  track.phase = phase;
  return phase;
}

export function squabble(track, other, duration) {
  if (!track.space.airspace || track.phase?.route || other.phase?.route ||
      !track.space.perches.some(point=>point.distanceToSquared(track.point)<.024)) return false;
  setStill(track,'squabble',duration,other.point);
  return true;
}

export function approachMagpie(track, partner, room) {
  if (!track.space.airspace || track.phase?.route) return false;
  const options=track.space.perches.filter(point=>point.distanceToSquared(track.point)>3 && room(point));
  options.sort((a,b)=>a.distanceToSquared(partner.point)-b.distanceToSquared(partner.point));
  for (const destination of options) {
    if(destination.distanceTo(partner.point)>12.5) break;
    const route=flightRoute(track.space.airspace,track.point.clone(),destination);
    if(!route) continue;
    const speed=6.4;
    track.phase={behavior:'flight',route,speed,distance:0,remaining:route.length/speed,destination};
    return true;
  }
  return false;
}

function facePerch(track, perch) {
  track.heading.set(Math.sin(perch.yaw ?? 0),0,Math.cos(perch.yaw ?? 0));
}

function birdAction(track, light, previous, room) {
  const resting = track.space.profile.active[lightIndex[light]] < .25;
  if (previous?.destination && previous.remaining <= 0) {
    facePerch(track,previous.destination);
    setStill(track,resting||track.random()<.33?'rest':'watch',roll(track,resting?[9,21]:[3,8]));
    return true;
  }
  const perching=track.space.perches.some(point=>point.distanceToSquared(track.point)<.055);
  if (perching && resting && track.random() < .80) {
    setStill(track,'rest',roll(track,[9,21]));
    return true;
  }
  const options=track.space.perches.filter(point=>point.distanceToSquared(track.point)>3.0&&room(point,true));
  while(options.length){
    const [destination]=options.splice(Math.floor(track.random()*options.length),1);
    const route=flightRoute(track.space.airspace,track.point.clone(),destination);
    if(!route) continue;
    const rare=track.age>=track.specialAt&&track.random()<(resting?.15:.61);
    if(rare) track.specialAt=track.age+roll(track,track.space.profile.rare);
    const speed=roll(track,[5.6,7.4]);
    track.phase={ behavior:rare?'special':'flight',distance:0,route,speed,remaining:route.length/speed,destination };
    return true;
  }
  if(perching) setStill(track,'watch',1.1);
  else if(!track.phase || track.phase.remaining<=0) setStill(track,'flight',.32);
  return false;
}

function choosePhase(track, light, previous, room) {
  const { profile } = track.space;
  if (track.space.airspace) { birdAction(track,light,previous,room); return; }
  if (previous?.arrival) {
    const { behavior, duration, face } = previous.arrival;
    setStill(track,behavior,duration,face); return;
  }
  const activity = profile.active[lightIndex[light]];
  if (track.age >= track.specialAt && track.random() < .15 + activity * .8) {
    track.specialAt = track.age + roll(track, profile.rare);
    if (profile.travel) {
      if (move(track, 'special')) return;
    } else if (!profile.anchor || !track.space.anchors.length) {
      setStill(track, 'special', roll(track, profile.special));
      return;
    } else if (towardAnchor(track,track.space.anchors,'special',roll(track,profile.special))) return;
    else track.specialAt = track.age + roll(track, [6, 14]);
  }
  if (profile.visit && track.age >= track.visitAt) {
    track.visitAt = track.age + roll(track,[27,56]);
    const [kind,behavior] = profile.visit;
    const anchors = track.space.interest.filter(site => site.kind === kind);
    if (anchors.length && towardAnchor(track,anchors,behavior,roll(track, behavior === 'rest' ? profile.rest : [4,8]))) return;
  }
  if (!previous?.route && track.random() < activity && move(track, null)) return;
  const rest = (previous?.behavior !== 'rest' && track.random() < 1 - activity * .73) || track.random() < .14;
  setStill(track, rest ? 'rest' : profile.idle, roll(track, rest ? profile.rest : [1.8, 5.5]));
}

export function roamingPose(track, delta, light = 'day', room = () => true) {
  if (!track.phase || track.phase.remaining <= 0) choosePhase(track, light, track.phase, room);
  const phase = track.phase;
  const dt = Math.min(delta, phase.remaining);
  if (phase.route) {
    const distance = Math.min(phase.route.length, phase.distance + phase.speed * dt);
    const sample = routeSample(phase.route, distance);
    const safe = track.space.airspace ? track.space.airspace.clear(sample.point) : track.space.clear(sample.point.x,sample.point.z);
    if (dt && (!safe || !room(sample.point))) {
      if (track.space.airspace) {
        phase.wait = (phase.wait ?? 0) + dt;
        if (phase.wait >= .45) { phase.wait = 0; birdAction(track,light,null,room); }
        return { point: track.point, heading: track.heading, route: phase.route, distance: phase.distance, behavior: 'flight', progress: phase.distance / phase.route.length };
      }
      if(!giveWay(track,room)) setStill(track,'watch',roll(track,[.45,1.14]));
      track.age += dt;
      return { point: track.point, heading: track.heading, route: null, distance: 0, behavior: 'watch', progress: 0 };
    }
    phase.wait = 0;
    phase.distance = distance;
    track.point.copy(sample.point); track.heading.copy(sample.heading);
  }
  phase.remaining -= dt;
  track.age += dt;
  const progress = phase.route ? phase.distance / phase.route.length : 0;
  return { point: track.point, heading: track.heading, route: phase.route, distance: phase.distance, behavior: phase.behavior, progress };
}

// Hooves retain their contact point during stance, then step along the body's route.
export function hoofContact(route, distance, lateral, forward, phaseOffset, stride = .73, stance = .62, hopHeight = .12) {
  const beat = distance / stride + phaseOffset;
  const step = Math.floor(beat);
  const phase = beat - step;
  const strike = (step - phaseOffset + stance / 2) * stride;
  const contact = at => {
    const { point, heading } = routeSample(route, at);
    point.x += heading.x * forward + heading.z * lateral;
    point.z += heading.z * forward - heading.x * lateral;
    return point;
  };
  if (phase <= stance) return { point: contact(strike), lift: 0 };
  const swing = (phase - stance) / (1 - stance);
  const smooth = swing * swing * (3 - 2 * swing);
  return { point: contact(strike).lerp(contact(strike + stride), smooth), lift: Math.sin(swing * Math.PI) * hopHeight };
}
