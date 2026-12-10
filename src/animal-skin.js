import { BufferGeometry, Float32BufferAttribute, Matrix4, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3 } from 'three';

const cache = new Map();
const cells = [[0, 1, 3, 7], [0, 3, 2, 7], [0, 2, 6, 7], [0, 6, 4, 7], [0, 4, 5, 7], [0, 5, 1, 7]];

function localVolumes(root, parts, joints) {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  return parts.map(({ joint, center, radii, tilt = 0, blend = .085 }) => {
    const rest = new Matrix4().multiplyMatrices(inverse, joint.matrixWorld);
    const offset = new Vector3(...center).applyMatrix4(rest);
    const scale = new Vector3().setFromMatrixScale(rest);
    const angle = tilt + Math.atan2(rest.elements[6], rest.elements[5]);
    return { offset, radii: radii.map((radius, index) => radius * scale.getComponent(index)),
      cosine: Math.cos(angle), sine: Math.sin(angle), blend, joint: joints.indexOf(joint) };
  });
}

function distance(volume, x, y, z) {
  const { offset, radii: [a, b, c], cosine, sine } = volume;
  const dx = x - offset.x, dy = y - offset.y, dz = z - offset.z;
  const u = dx / a, v = (dy * cosine + dz * sine) / b, w = (dz * cosine - dy * sine) / c;
  const k = Math.sqrt(u * u + v * v + w * w);
  const gradient = Math.sqrt((u / a) ** 2 + (v / b) ** 2 + (w / c) ** 2);
  return gradient > 1e-7 ? k * (k - 1) / gradient : -Math.min(a, b, c);
}

// Taubin smoothing (alternating shrink and inflate steps) removes the sampling grid's ripples
// without letting the body lose volume.
function relax(points, indices, rounds = 5) {
  const count = points.length / 3, positions = Float32Array.from(points);
  const links = Array.from({ length: count }, () => new Set());
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    links[a].add(b).add(c); links[b].add(a).add(c); links[c].add(a).add(b);
  }
  const lists = links.map(set => Int32Array.from(set));
  const next = new Float32Array(positions.length);
  for (let pass = 0; pass < rounds * 2; pass++) {
    const factor = pass % 2 ? -.53 : .5;
    for (let v = 0; v < count; v++) {
      const list = lists[v];
      if (!list.length) { next[v*3] = positions[v*3]; next[v*3+1] = positions[v*3+1]; next[v*3+2] = positions[v*3+2]; continue; }
      let x = 0, y = 0, z = 0;
      for (const n of list) { x += positions[n*3]; y += positions[n*3+1]; z += positions[n*3+2]; }
      const k = 1 / list.length;
      next[v*3] = positions[v*3] + factor * (x * k - positions[v*3]);
      next[v*3+1] = positions[v*3+1] + factor * (y * k - positions[v*3+1]);
      next[v*3+2] = positions[v*3+2] + factor * (z * k - positions[v*3+2]);
    }
    positions.set(next);
  }
  return positions;
}

function makeSurface(volumes, colorAt, stride) {
  const min = new Vector3(Infinity, Infinity, Infinity), max = new Vector3(-Infinity, -Infinity, -Infinity);
  for (const volume of volumes) {
    const [x, y, z] = volume.radii;
    const radius = new Vector3(x, Math.hypot(y * volume.cosine, z * volume.sine), Math.hypot(z * volume.cosine, y * volume.sine));
    radius.addScalar(stride * 2.5);
    min.min(volume.offset.clone().sub(radius)); max.max(volume.offset.clone().add(radius));
  }
  const size = max.clone().sub(min).divideScalar(stride).ceil().addScalar(1);
  const { x: width, y: height, z: depth } = size;
  const plane = width * height, field = new Float32Array(plane * depth);
  const valueAt = (x, y, z) => {
    let value = Infinity;
    for (const volume of volumes) {
      const next = distance(volume, x, y, z);
      const blend = Math.max(volume.blend - Math.abs(next - value), 0) / volume.blend;
      value = Math.min(next, value) - blend * blend * volume.blend * .25;
    }
    return value;
  };
  for (let k = 0; k < depth; k++) for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    field[k * plane + j * width + i] = valueAt(min.x + i * stride, min.y + j * stride, min.z + k * stride);
  }

  const positions = [], normals = [], colors = [], skinIndices = [], skinWeights = [], indices = [];
  const visited = new Map();
  const coordinate = index => new Vector3(min.x + (index % width) * stride, min.y + (Math.floor(index / width) % height) * stride, min.z + Math.floor(index / plane) * stride);
  const gradient = index => new Vector3(field[index + 1] - field[index - 1], field[index + width] - field[index - width], field[index + plane] - field[index - plane]);
  const cross = (one, two) => {
    const edge = Math.min(one, two) * field.length + Math.max(one, two);
    if (visited.has(edge)) return visited.get(edge);
    const alpha = field[one] / (field[one] - field[two]);
    const point = coordinate(one).lerp(coordinate(two), alpha);
    const normal = gradient(one).lerp(gradient(two), alpha).normalize();
    const index = positions.length / 3;
    positions.push(point.x, point.y, point.z);
    normals.push(normal.x, normal.y, normal.z);
    const color = colorAt(point, normal); colors.push(color.r, color.g, color.b);
    const parts = new Map();
    for (const volume of volumes) {
      const d = distance(volume, point.x, point.y, point.z);
      parts.set(volume.joint, Math.min(d, parts.get(volume.joint) ?? Infinity));
    }
    const nearest = [...parts].sort((a, b) => a[1] - b[1]).slice(0, 4);
    const bias = nearest[0][1];
    const weights = nearest.map(([, distance]) => Math.max(0, 1 - (distance - bias) / .105) ** 2);
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    for (let i = 0; i < 4; i++) {
      skinIndices.push(nearest[i]?.[0] ?? 0);
      skinWeights.push((weights[i] ?? 0) / total);
    }
    visited.set(edge, index);
    return index;
  };
  function triangle(a, b, c) {
    const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2];
    const bx = positions[b * 3] - ax, by = positions[b * 3 + 1] - ay, bz = positions[b * 3 + 2] - az;
    const cx = positions[c * 3] - ax, cy = positions[c * 3 + 1] - ay, cz = positions[c * 3 + 2] - az;
    const dot = (by * cz - bz * cy) * normals[a * 3] + (bz * cx - bx * cz) * normals[a * 3 + 1] + (bx * cy - by * cx) * normals[a * 3 + 2];
    if (dot > 0) indices.push(a, b, c);
    else indices.push(a, c, b);
  }
  for (let k = 0; k < depth - 1; k++) for (let j = 0; j < height - 1; j++) for (let i = 0; i < width - 1; i++) {
    const base = k * plane + j * width + i;
    const corners = [base, base + 1, base + width, base + width + 1, base + plane, base + plane + 1, base + plane + width, base + plane + width + 1];
    const filled = corners.reduce((count, index) => count + (field[index] < 0), 0);
    if (!filled || filled === 8) continue;
    for (const tet of cells) {
      const inside = [], outside = [];
      for (const corner of tet) {
        const index = corners[corner];
        (field[index] < 0 ? inside : outside).push(index);
      }
      if (inside.length === 1) triangle(...outside.map(index => cross(inside[0], index)));
      else if (outside.length === 1) triangle(...inside.map(index => cross(outside[0], index)));
      else if (inside.length === 2) {
        const [a, b, c, d] = inside.flatMap(one => outside.map(two => cross(one, two)));
        triangle(a, b, c); triangle(b, d, c);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(relax(positions, indices), 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(skinIndices, 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(skinWeights, 4));
  geometry.setIndex(indices);
  // Normals from the relaxed surface itself: no jagged tone patches from the sampling grid.
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}

export function attachSkin(root, key, parts, colorAt, stride, material) {
  const joints = [...new Set(parts.map(part => part.joint))];
  if (!cache.has(key)) cache.set(key, makeSurface(localVolumes(root, parts, joints), colorAt, stride));
  const skin = new SkinnedMesh(cache.get(key), material);
  root.add(skin); root.updateMatrixWorld(true);
  skin.bind(new Skeleton(joints));
  skin.frustumCulled = false;
  return skin;
}
