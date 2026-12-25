import { MathUtils } from 'three';

const { clamp, lerp, smoothstep } = MathUtils;

// The player looks north from the south, as on a map: the island's long side runs up the screen and
// nearer land overlaps farther land.
export const HOME_YAW = 0;
// Farther out the lens flattens and looks down, like a map; closer in it widens and drops toward the
// animals' eye level, until the sea horizon and the sky come into view.
export const ZOOM_RANGE = [.05, 5.5];
const RAD = Math.PI/180;
export function lens(zoom) {
  const t = clamp(Math.log(zoom/.14)/Math.log(5/.14),0,1);
  const near = smoothstep(t,.42,1);
  return {
    tilt: lerp(lerp(58,43,smoothstep(t,0,.50)),19,near)*RAD,
    fov: lerp(lerp(24,34,smoothstep(t,0,.55)),43,near)*RAD,
  };
}
export const HOME_TILT = lens(1).tilt;
const STEEPEST = 66*RAD;

// How far the camera has to look down so that no hill between it and the target hides the target.
export function clearTilt(target, height, tilt, yaw = HOME_YAW, reach = 46, steepest = STEEPEST) {
  const sx = Math.sin(yaw), sz = Math.cos(yaw);
  let needed = tilt;
  for (let d=1.6; d<=reach; d+=d<12?.8:1.7) {
    const y = height(target.x+sx*d,target.z+sz*d);
    if (y<=target.y) continue;
    needed = Math.max(needed,Math.atan2(y+.55-target.y,d)+.035);
  }
  return Math.min(needed,Math.max(tilt,steepest));
}

export const cameraDistance = (span, fov) => span/(2*Math.tan(fov/2));

// The best side to see an animal from: no hill in the way, a three-quarter view of its face, and no
// needless turning. `facing` is the animal's heading.
export function portraitYaw(target, height, tilt, facing, current, reach) {
  const turned = angle => Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)));
  let best = current, lowest = Infinity;
  for (let i=0; i<16; i++) {
    const yaw = current+i*Math.PI/8, side = turned(yaw-facing);
    const hidden = clearTilt(target,height,tilt,yaw,reach,Math.PI/2)-tilt;
    const cost = hidden*3+turned(yaw-current)*.12+(side<.45?.12:side<1.35?0:side<1.9?.2:.5);
    if (cost<lowest-1e-6) { lowest = cost; best = yaw; }
  }
  return { yaw: best, cost: lowest };
}

// Where to stand so that every point fits the free part of the screen. A point is [x, z] on the ground
// plus the room its label needs in pixels: [x, z, half width, height].
export function fitView(points, { width, height, left = 0, right = 0, top = 0, bottom = 0 }, spanAt) {
  const freeWidth = width-left-right, freeHeight = height-top-bottom;
  const place = zoom => {
    const { tilt, fov } = lens(zoom), distance = cameraDistance(spanAt(zoom),fov), focal = height/2/Math.tan(fov/2);
    const sin = Math.sin(tilt), cos = Math.cos(tilt);
    let x = 0, z = 0, box;
    for (let pass=0; pass<9; pass++) {
      box = { minX:Infinity, maxX:-Infinity, minY:Infinity, maxY:-Infinity };
      for (const [px,pz,half=0,tall=0] of points) {
        const depth = Math.max(1,distance-(pz-z)*cos), sx = (px-x)/depth*focal, sy = (pz-z)*sin/depth*focal;
        box.minX = Math.min(box.minX,sx-half); box.maxX = Math.max(box.maxX,sx+half);
        box.minY = Math.min(box.minY,sy-tall); box.maxY = Math.max(box.maxY,sy);
      }
      x += (box.minX+box.maxX)/2*distance/focal; z += (box.minY+box.maxY)/2*distance/focal/sin;
    }
    return { x, z, zoom, fits: box.maxX-box.minX<=freeWidth && box.maxY-box.minY<=freeHeight };
  };
  let near = 1, far = .03;
  for (let i=0; i<18; i++) { const middle = Math.sqrt(near*far); if (place(middle).fits) far = middle; else near = middle; }
  return place(far);
}
