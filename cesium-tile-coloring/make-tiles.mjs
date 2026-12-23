// 상자 건물로 된 가상 도시를 3D Tiles로 만든다. `node make-tiles.mjs 20`이면 가로세로 20칸, 한 칸에 건물 64개다.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { Cartesian3, Matrix4, Transforms } from 'cesium';

const GRID = Number(process.argv[2] ?? 10);
const SIDE = 8; // 한 칸의 한 변에 놓는 건물 수
const GAP = 40; // 건물 간격(m)
const SIZE = SIDE * GAP;
const FACES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

const pad = (buffer, multiple, fill) => Buffer.concat([buffer, Buffer.alloc((multiple - (buffer.length % multiple)) % multiple, fill)]);

// 건물 하나의 여섯 면. glTF는 y축이 위라서 (동, 북, 위)를 (동, 위, -북)으로 바꿔 넣는다.
function addBox(mesh, batchId, [east, north], [width, depth, height]) {
  for (const n of FACES) {
    const u = n[0] ? [0, 1, 0] : [1, 0, 0];
    const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const start = mesh.batchIds.length;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const [x, y, z] = [0, 1, 2].map((i) => (n[i] + a * u[i] + b * v[i]) / 2);
      mesh.positions.push(east + x * width, (z + 0.5) * height, -(north + y * depth));
      mesh.normals.push(n[0], n[2], -n[1]);
      mesh.batchIds.push(batchId);
    }
    mesh.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
}

function toGlb({ positions, normals, batchIds, indices }) {
  const parts = [new Float32Array(positions), new Float32Array(normals), new Float32Array(batchIds), new Uint16Array(indices)];
  let byteOffset = 0;
  const bufferViews = parts.map((part, i) => {
    const view = { buffer: 0, byteOffset, byteLength: part.byteLength, target: i === 3 ? 34963 : 34962 };
    byteOffset += part.byteLength;
    return view;
  });
  const range = (axis, pick) => pick(...positions.filter((_, i) => i % 3 === axis));
  const count = batchIds.length;
  const json = {
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, _BATCHID: 2 }, indices: 3, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 1 } }],
    accessors: [
      { bufferView: 0, componentType: 5126, count, type: 'VEC3', min: [0, 1, 2].map((a) => range(a, Math.min)), max: [0, 1, 2].map((a) => range(a, Math.max)) },
      { bufferView: 1, componentType: 5126, count, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count, type: 'SCALAR' },
      { bufferView: 3, componentType: 5123, count: indices.length, type: 'SCALAR' },
    ],
    bufferViews, buffers: [{ byteLength: byteOffset }],
  };
  const text = pad(Buffer.from(JSON.stringify(json)), 4, ' ');
  const bin = pad(Buffer.concat(parts.map((part) => Buffer.from(part.buffer))), 4, 0);
  const header = Buffer.alloc(20);
  header.write('glTF'); header.writeUInt32LE(2, 4); header.writeUInt32LE(28 + text.length + bin.length, 8);
  header.writeUInt32LE(text.length, 12); header.write('JSON', 16);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(bin.length); binHeader.write('BIN\0', 4);
  return Buffer.concat([header, text, binHeader, bin]);
}

function toB3dm(glb, ids) { // 건물 번호를 속성으로 붙인다
  const align = (object, before) => { const text = JSON.stringify(object); return Buffer.from(text + ' '.repeat((8 - ((before + Buffer.byteLength(text)) % 8)) % 8)); };
  const feature = align({ BATCH_LENGTH: ids.length }, 28);
  const batch = align({ id: ids }, 28 + feature.length);
  const body = pad(glb, 8, 0);
  const header = Buffer.alloc(28);
  header.write('b3dm');
  [1, 28 + feature.length + batch.length + body.length, feature.length, 0, batch.length, 0].forEach((value, i) => header.writeUInt32LE(value, 4 + i * 4));
  return Buffer.concat([header, feature, batch, body]);
}

const frame = Transforms.eastNorthUpToFixedFrame(Cartesian3.fromDegrees(125, 36, 0));
await rm('out', { recursive: true, force: true });
await mkdir('out', { recursive: true });
const children = [];
for (let tile = 0; tile < GRID * GRID; tile++) {
  const mesh = { positions: [], normals: [], batchIds: [], indices: [] };
  const ids = [];
  for (let i = 0; i < SIDE * SIDE; i++) {
    const id = tile * SIDE * SIDE + i;
    const height = 9 + ((id * 7919) % 11) * 4;
    addBox(mesh, i, [((i % SIDE) + 0.5) * GAP - SIZE / 2, (Math.floor(i / SIDE) + 0.5) * GAP - SIZE / 2], [24, 22, height]);
    ids.push(id);
  }
  await writeFile(`out/${tile}.b3dm`, toB3dm(toGlb(mesh), ids));
  const center = new Cartesian3(((tile % GRID) + 0.5 - GRID / 2) * SIZE, (Math.floor(tile / GRID) + 0.5 - GRID / 2) * SIZE, 0);
  children.push({
    transform: Matrix4.toArray(Matrix4.fromTranslation(center)),
    boundingVolume: { box: [0, 0, 25, SIZE / 2, 0, 0, 0, SIZE / 2, 0, 0, 0, 25] },
    geometricError: 0, content: { uri: `${tile}.b3dm` },
  });
}
const half = (GRID * SIZE) / 2;
await writeFile('out/tileset.json', JSON.stringify({
  asset: { version: '1.0' }, geometricError: 5000,
  root: { transform: Matrix4.toArray(frame), boundingVolume: { box: [0, 0, 25, half, 0, 0, 0, half, 0, 0, 0, 25] }, geometricError: 5000, refine: 'ADD', children },
}));
console.log(`건물 ${GRID * GRID * SIDE * SIDE}동, 타일 ${GRID * GRID}개`);
