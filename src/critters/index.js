// Every animal in one place: how big it is, how fast it goes and which way of moving suits it.
import { Group } from 'three';
import { bodyNamed, known, loadAnimals, painted, spawn, unpack } from './library.js';
import { Puppet } from './motion.js';

export { loadAnimals, painted, unpack };
export const loaded = () => known().length > 0;
export const bodyOf = (id, { young = false } = {}) => bodyNamed(young && known().includes(`${id}-young`) ? `${id}-young` : id);

// `size`: world units per body unit. `walk`/`run`: world units a second. `gait`: what it does in a hurry.
// `stride` lengthens or shortens every step. `pose` holds the proportions actions read.
export const TRAITS = {
  muntjac: { size: 1.10, walk: 1.05, run: 3.6, gait: 'bound', tail: .5, pose: { flag: -1.1, tailDown: 0 } },
  sika: { size: 1.12, walk: 1.15, run: 4.2, gait: 'bound', tail: .5, pose: { flag: -1.0, tailDown: 0 } },
  sambar: { size: 1.16, walk: 1.15, run: 3.6, gait: 'trot', tail: .4, pose: { rollOver: .62, flag: -.9, tailDown: 0 } },
  serow: { size: 1.12, walk: .95, run: 3.2, gait: 'bound', tail: .3, pose: { tailDown: 0 } },
  boar: { size: 1.12, walk: 1.05, run: 3.4, gait: 'trot', tail: 1, pose: { noseDown: 1.0, tailDown: 0 } },
  bear: { size: 1.16, walk: .95, run: 2.6, gait: 'trot', tail: .1, pose: { sitUp: .78, tailDown: 0, back: -.10, rearUp: 1.20, armsUp: .30, chinUp: .34 } },
  leopardcat: { size: 1.10, walk: 1.0, run: 3.6, gait: 'bound', tail: 1.2, pose: { paws: true, sitUp: .62, nap: .26 } },
  civet: { size: 1.10, walk: .95, run: 3.0, gait: 'bound', tail: .8, pose: { paws: true, nap: .22, tailDown: -.25 } },
  hare: { size: 1.12, walk: .9, run: 4.4, gait: 'hop', stroll: 'hop', tail: .3, stride: .9, pose: { tailDown: 0, sitUp: .45, earsBack: -.95, nap: .20, haunch: true } },
  pangolin: { size: 1.10, walk: .60, run: 1.1, gait: 'walk', tail: .25, stride: .8, pose: { tailDown: 0, rearUp: .72 } },
  marten: { size: 1.12, walk: 1.2, run: 4.0, gait: 'bound', stroll: 'bound', tail: .9, stride: 1.15, pose: { tailDown: -.2, rearUp: 1.25, paws: true } },
  macaque: { size: 1.14, walk: 1.0, run: 3.2, gait: 'bound', tail: .6, pose: { tailDown: -.55, sitUp: 1.02, rearUp: 1.25, sitDrop: .62 } },
  squirrel: { size: 1.12, walk: .8, run: 2.6, gait: 'bound', stroll: 'hop', tail: .7, pose: { tailDown: .55, sitUp: .86, sitDrop: .54 } },
  magpie: { size: 1.02, walk: .8, run: 1.3, gait: 'hop', fly: 6.2, beat: 3.1, pose: { amp: .92, neckFly: .28, headFly: -.25, dihedral: .10 } },
  pheasant: { size: 1.12, walk: .75, run: 2.0, gait: 'walk', fly: 6.4, beat: 5.0, pose: { amp: .95, neckFly: .55, headFly: -.55, nod: 1.3, deep: 1.85 } },
  barbet: { size: .98, walk: .5, run: .8, gait: 'hop', fly: 6.0, beat: 5.4, pose: { amp: .90, neckFly: .30, headFly: -.28, level: .12 } },
  eagle: { size: 1.12, walk: .6, run: .8, gait: 'walk', fly: 5.2, beat: 1.7, pose: { amp: .70, neckFly: .42, headFly: -.40, dihedral: .22, level: .30 } },
  spoonbill: { size: 1.16, walk: .55, run: 1.0, gait: 'walk', fly: 6.0, beat: 2.3, pose: { amp: .74, neckFly: .72, neck2Fly: .58, headFly: -1.42, dihedral: .06, nod: .7 } },
  frog: { size: 1.10, beat: 1.05 },
  salmon: { size: .98, swim: 1.1, beat: 1.9, pose: { bend: .16 } },
  turtle: { size: 1.32, swim: 1.15, beat: .55 },
  dolphin: { kind: 'cetacean', size: 1.5, swim: 2.6, beat: .95, pose: { bend: .28 } },
  whale: { kind: 'cetacean', size: 1.8, swim: 1.9, beat: .36, pose: { bend: .30 } },
  mudskipper: { kind: 'goby', size: 1.05, beat: 1.25 },
  fiddlercrab: { size: .98, walk: .9 },
  bat: { size: 1.05, fly: 4.6, beat: 2.1, pose: { dihedral: .1 } },
};

// `index` tells family members apart: a male first, then a female, then young ones.
export function castOf(id, index) {
  const young = index === 2 || index === 4, male = index % 2 === 0 && !young;
  return { male, young, scale: young ? .62 : [1, .93, 1, .97][index] ?? .96 };
}

export function createAnimal(id, { index = 0, seed = 1 } = {}) {
  const cast = castOf(id, index), traits = TRAITS[id], body = bodyOf(id, { young: cast.young }), made = spawn(body, { plain: !cast.male, deep: ['dolphin', 'whale', 'turtle'].includes(id) });
  const model = new Group(), scale = traits.size * cast.scale; model.add(made.mesh); model.scale.setScalar(scale);
  const puppet = new Puppet({ body, rig: made.rig, rest: made.rest, traits, seed: seed + index * 101 });
  // Young ones keep a big head on a small body.
  if (cast.young && made.rig.head && !['swimmer', 'turtle'].includes(body.plan)) { puppet.childish = 1.22; }
  return { model, mesh: made.mesh, detail: made.detail, puppet, traits, cast, scale, body };
}
export const heightOf = id => bodyOf(id).box.max.y * TRAITS[id].size;
export const lengthOf = id => (bodyOf(id).box.max.z - bodyOf(id).box.min.z) * TRAITS[id].size;
