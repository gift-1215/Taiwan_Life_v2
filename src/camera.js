// The way the player looks at the island: from the west and a little from above, with north to the left. A phone held
// upright gets a taller lens so that one home fills the width of the screen.
import { MathUtils } from 'three';
const { clamp, lerp, smoothstep } = MathUtils;
export const RAD = Math.PI / 180, ZOOM = [.32, 3.6], HOME = 60;
export function lens(zoom, aspect) {
  const near = smoothstep(zoom, 1, 2.6), far = 1 - smoothstep(zoom, .34, 1), tall = smoothstep(1.35 - aspect, 0, .9);
  return { tilt: lerp(lerp(33, 46, far), 24, near) * RAD, fov: lerp(34, 52, tall) * RAD, distance: HOME * lerp(1.0, 1.04, tall) / zoom };
}
// How far the camera must look down for nothing on the ground to stand between it and the target.
export function clearTilt(target, height, tilt, yaw = 0, reach = 46, steepest = 64 * RAD, wide = 0) {
  const sx = Math.sin(yaw), sz = Math.cos(yaw); let needed = tilt;
  for (let d = 1.6; d <= reach; d += d < 12 ? .8 : 1.7) { let y = height(target.x + sx * d, target.z + sz * d); if (wide) for (const w of [-wide, wide]) y = Math.max(y, height(target.x + sx * d + sz * w, target.z + sz * d - sx * w)); if (y > target.y) needed = Math.max(needed, Math.atan2(y + .6 - target.y, d) + .03); }
  return Math.min(needed, Math.max(tilt, steepest));
}
export { clamp, lerp, smoothstep };
