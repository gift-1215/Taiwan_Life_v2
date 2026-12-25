// Loads the models the game really uses into a test. Pictures cannot be decoded without a browser, and
// movement does not need them, so they are left out.
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { addAnimalModel } from '../src/glb-animals.js';

const pad = (buffer, fill) => Buffer.concat([buffer, Buffer.alloc((4 - buffer.length % 4) % 4, fill)]);

export async function loadRealModels(ids) {
  for (const id of ids) {
    const file = await readFile(new URL(`../public/models/${id}.glb`, import.meta.url)), length = file.readUInt32LE(12);
    const json = JSON.parse(file.subarray(20, 20 + length)), binary = file.subarray(20 + length);
    for (const material of json.materials) {
      material.pbrMetallicRoughness = { baseColorFactor: [1, 1, 1, 1] };
      delete material.normalTexture; delete material.occlusionTexture; delete material.emissiveTexture;
    }
    delete json.textures; delete json.images; delete json.samplers;
    const text = pad(Buffer.from(JSON.stringify(json)), 0x20), head = Buffer.alloc(20);
    head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + text.length + binary.length, 8);
    head.writeUInt32LE(text.length, 12); head.write('JSON', 16);
    const glb = Buffer.concat([head, text, binary]);
    const data = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length);
    addAnimalModel(id, await new Promise((resolve, reject) => new GLTFLoader().parse(data, '', resolve, reject)));
  }
}
