// Things people leave behind. Each is a small model with a faint smell and a ring on the ground so it is easy to spot.
import * as THREE from 'three';

function attachLitterStink(group) {
  // Subtle rising odor wisps + soft ground highlight ring so litter is clearly visible
  const wisps = [];
  const wispGeo = new THREE.SphereGeometry(0.068, 8, 8);
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: i === 1 ? '#b7c95c' : '#8da84e',
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const puff = new THREE.Mesh(wispGeo, mat);
    puff.position.set((i - 1) * 0.09, 0.24 + i * 0.14, (i % 2 ? 0.05 : -0.05));
    group.add(puff);
    wisps.push({ mesh: puff, phase: i * 2.1, offsetX: (i - 1) * 0.09, offsetZ: (i % 2 ? 0.05 : -0.05) });
  }
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.36, 24),
    new THREE.MeshBasicMaterial({ color: '#d8e36b', transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.015;
  group.add(ring);
  group.userData.stink = wisps;
  group.userData.ring = ring;
  return group;
}

function packagedLitter(style) {
  const group = new THREE.Group(), item = new THREE.Group();
  group.add(item);
  const mesh = (geometry, color, x, y, z, properties = {}) => {
    const piece = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color, ...properties }));
    piece.position.set(x, y, z); item.add(piece);
    return piece;
  };
  const tube = (top, base, length, color, y, properties) => mesh(new THREE.CylinderGeometry(top, base, length, 16), color, 0, y, 0, properties);
  if (style === 'cigarette') {
    // Cluster of 3 oversized recognizable cigarette butts (cork filter + white paper + charred ash tip)
    for (const [cx, cz, ry, tilt] of [[0, 0, 0.4, 0], [-0.14, 0.11, 1.55, 0.06], [0.15, -0.08, -0.85, -0.05]]) {
      const butt = new THREE.Group();
      butt.position.set(cx, 0.048, cz);
      butt.rotation.set(0, ry, Math.PI * 0.5 + tilt);
      const filter = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.14, 12), new THREE.MeshLambertMaterial({ color: '#d98a3b' }));
      filter.position.y = -0.08;
      const paper = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.042, 0.13, 12), new THREE.MeshLambertMaterial({ color: '#f3efe4' }));
      paper.position.y = 0.05;
      const ash = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.041, 0.048, 10), new THREE.MeshLambertMaterial({ color: '#474340' }));
      ash.position.y = 0.135;
      const ember = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), new THREE.MeshBasicMaterial({ color: '#e26a32' }));
      ember.position.y = 0.155;
      butt.add(filter, paper, ash, ember);
      item.add(butt);
    }
  } else if (style === 'mask') {
    // Pleated sky-blue disposable face mask with white ear loops
    mesh(new THREE.BoxGeometry(0.42, 0.036, 0.28), '#6ab3d8', 0, 0.02, 0, {});
    for (const z of [-0.07, 0, 0.07]) mesh(new THREE.BoxGeometry(0.41, 0.015, 0.024), '#8cc9e8', 0, 0.042, z, {});
    for (const side of [-1, 1]) {
      const loop = mesh(new THREE.TorusGeometry(0.075, 0.011, 7, 14), '#f4f4ee', side * 0.24, 0.03, 0, {});
      loop.rotation.x = Math.PI / 2;
    }
  } else if (style === 'net') {
    // Tangled green-teal fishing net bundle with bright orange floats
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05;
      const knot = mesh(new THREE.TorusGeometry(0.14 + (i % 2) * 0.05, 0.026, 7, 14), i % 2 ? '#2f6f62' : '#418776', Math.cos(a) * 0.09, 0.05 + (i % 3) * 0.03, Math.sin(a) * 0.09, {});
      knot.rotation.set(0.6 + i * 0.5, a, 0.4 * i);
    }
    for (const [fx, fy, fz] of [[-0.18, 0.08, 0.1], [0.16, 0.10, -0.08]]) {
      mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.095, 12), '#e36b34', fx, fy, fz, {}).rotation.z = 0.8;
    }
  } else if (style === 'slipper') {
    // Classic Taiwanese blue-and-white slipper
    const sole = mesh(new THREE.BoxGeometry(0.24, 0.045, 0.48), '#f4f4ed', 0, 0.024, 0, {});
    sole.rotation.y = 0.2;
    const footpad = mesh(new THREE.BoxGeometry(0.21, 0.018, 0.44), '#2d6ea8', 0, 0.052, 0, {});
    footpad.rotation.y = 0.2;
    const strap = mesh(new THREE.TorusGeometry(0.095, 0.022, 8, 16, Math.PI), '#245d92', 0, 0.055, 0.05, {});
    strap.rotation.y = 0.2;
  } else if (style === 'bottle') {
    const profile = [[0,-.3],[.128,-.3],[.147,-.27],[.15,-.12],[.129,-.078],[.15,-.03],[.144,.046],[.124,.075],[.143,.12],[.122,.185],[.062,.24],[.057,.31],[0,.31]];
    mesh(new THREE.LatheGeometry(profile.map(([x,y]) => new THREE.Vector2(x,y)), 20), '#8ad4dc', 0, 0, 0, { transparent: true, opacity: .82 });
    tube(.147,.15,.135,'#2e88a3',-.145);
    tube(.072,.072,.072,'#e05548',.285);
  } else if (style === 'cup') {
    tube(.185,.12,.38,'#e6c38d',0);
    tube(.192,.192,.045,'#f7ebd6',.20);
    mesh(new THREE.CylinderGeometry(.024,.024,.34,10), '#d95459', .045, .32, .014).rotation.z = -.15;
  } else if (style === 'can') {
    tube(.14,.138,.36,'#d15843',0,{});
    tube(.138,.138,.024,'#dce0d2',.185,{});
    tube(.132,.132,.028,'#c2ccc0',-.178,{});
    tube(.144,.144,.082,'#f2d699',.035);
    const tab = mesh(new THREE.TorusGeometry(.036,.009,6,14),'#707d75',0,.198,0);
    tab.rotation.x = Math.PI / 2;
  } else if (style === 'wrapper') {
    mesh(new THREE.BoxGeometry(.42,.072,.46),'#e0a63b',0,0,0).rotation.z = .1;
    mesh(new THREE.BoxGeometry(.38,.015,.21),'#c24347',0,.048,-.03).rotation.y = .27;
    for (const z of [-.22,.22]) mesh(new THREE.BoxGeometry(.44,.024,.078),'#ebd07c',0,.01,z).rotation.z = -.11;
  } else {
    for (let i = 0; i < 5; i++) {
      const chunk = mesh(new THREE.IcosahedronGeometry(.155 + i * .014, 0), i % 2 ? '#edf0e4' : '#f7f5eb', (i - 2) * .095, 0, Math.sin(i * 2.4) * .12, {});
      chunk.scale.set(1, .48 + i * .08, .72); chunk.rotation.set(.2 * i, .8 * i, .1 * i);
    }
  }
  if (['bottle', 'cup', 'can'].includes(style)) { item.rotation.x = Math.PI * .49; item.position.y = .14; }
  else item.position.y = .04;
  group.rotation.y = .65;
  return attachLitterStink(group);
}

export function makeLitter(style) {
  if (style !== 'striped' && style !== 'clear') return packagedLitter(style);
  const group = new THREE.Group();
  const bag = new THREE.BufferGeometry();
  // Thin, creased supermarket bag with two open handles.
  const points = [[-.22,.015,-.16], [.20,.014,-.17], [.24,.12,.08], [.17,.062,.24], [-.19,.054,.19], [-.26,.11,.04], [.02,.14,.028], [-.09,.08,-.05]];
  const faces = [0,1,7,1,6,7,1,2,6,2,3,6,3,4,6,4,5,6,5,7,6,0,7,5];
  bag.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3)); bag.setIndex(faces); bag.computeVertexNormals();
  const pale = new THREE.MeshLambertMaterial({ color: '#faf5de', side: THREE.DoubleSide, transparent: true, opacity: .90 });
  const ink = new THREE.MeshLambertMaterial({ color: '#d94843', side: THREE.DoubleSide, transparent: true, opacity: .82 });
  group.add(new THREE.Mesh(bag, pale));
  for (const side of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(.078, .013, 7, 15), pale);
    loop.position.set(side * .115, .08, .235); loop.rotation.set(-1.21, 0, side * .32); group.add(loop);
  }
  if (style === 'striped') {
    for (let i = -1; i <= 1; i++) {
      const stripe = new THREE.BufferGeometry(), x = i * .096;
      stripe.setAttribute('position', new THREE.Float32BufferAttribute([x-.028,.072,-.12, x+.010,.066,-.14, x+.032,.14,.04, x-.028,.072,-.12, x+.032,.14,.04, x-.014,.142,.048, x-.014,.142,.048, x+.032,.14,.04, x+.026,.080,.18, x-.014,.142,.048, x+.026,.080,.18, x-.010,.082,.18], 3));
      stripe.computeVertexNormals(); group.add(new THREE.Mesh(stripe, ink));
    }
  }
  group.rotation.y = .6;
  return attachLitterStink(group);
}
