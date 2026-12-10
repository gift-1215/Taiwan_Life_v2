import { AdditiveBlending, BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, Points, PointsMaterial, RingGeometry, Sprite, SpriteMaterial, SRGBColorSpace } from 'three';
import { randomFrom } from './models.js';

export function glimmerTexture() {
  const paper = document.createElement('canvas');
  paper.width = paper.height = 64;
  const context = paper.getContext('2d');
  const glow = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, '#fffbdb');
  glow.addColorStop(.19, '#fff2bfed');
  glow.addColorStop(.43, '#ffdda477');
  glow.addColorStop(1, '#ffdd9c00');
  context.fillStyle = glow;
  context.fillRect(0, 0, 64, 64);
  const texture = new CanvasTexture(paper);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function discoveryEffect(texture, radius, kind) {
  const land = kind === 'land';
  const group = new Group();
  const material = { color: land ? '#e5dfab' : '#f5d78a', transparent: true, depthWrite: false, blending: AdditiveBlending };
  const rings = Array.from({ length: 2 }, () => {
    const ring = new Mesh(new RingGeometry(.90, 1, 72), new MeshBasicMaterial({ ...material, side: DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = .04; group.add(ring);
    return ring;
  });
  const glow = new Sprite(new SpriteMaterial({ ...material, map: texture }));
  glow.position.y = land ? .4 : .68;
  group.add(glow);

  const random = randomFrom(land ? 5971 : 449);
  const colors = [], positions = [];
  const seeds = Array.from({ length: land ? 76 : 24 }, (_, i) => {
    const color = new Color(['#fdf0b8', '#e7f2cb', '#f0c474'][i % 3]);
    colors.push(color.r, color.g, color.b);
    positions.push(0, 0, 0);
    return { angle: i * 2.399, radius: .37 + random() * .60, rise: .24 + random() * .76, offset: random() * .36 };
  });
  const geometry = new BufferGeometry();
  const coordinates = new Float32BufferAttribute(positions, 3);
  geometry.setAttribute('position', coordinates);
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const sparkles = new Points(geometry, new PointsMaterial({ ...material, color: '#ffffff', vertexColors: true, map: texture, size: land ? 14 : 10, sizeAttenuation: false }));
  sparkles.frustumCulled = false;
  group.add(sparkles);

  return {
    group,
    update(progress) {
      const fade = Math.sin(Math.PI * progress) ** .80;
      const reach = .47 + .80 * progress;
      rings.forEach((ring, index) => {
        ring.scale.setScalar(radius * Math.max(.16, reach - index * .17));
        ring.material.opacity = fade * (index ? .30 : .57);
      });
      glow.scale.setScalar(radius * (land ? .29 : 1.38) * (.65 + progress * .75));
      glow.material.opacity = fade * (land ? .32 : .80);
      sparkles.material.opacity = fade * .94;
      seeds.forEach((seed, index) => {
        const r = seed.radius * radius * (land ? reach : .26 + progress * .70);
        const y = seed.offset + seed.rise * (land ? 4.2 : 1.95) * Math.sin(progress * Math.PI * .83);
        coordinates.setXYZ(index, Math.cos(seed.angle) * r, y, Math.sin(seed.angle) * r);
      });
      coordinates.needsUpdate = true;
    },
    dispose() {
      for (const item of group.children) {
        if (!item.isSprite) item.geometry.dispose();
        item.material.dispose();
      }
    },
  };
}
