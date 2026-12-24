// 같은 건물을 두 가지 파일로 만든다.
//   placed.glb  부재마다 원점과 이동값이 있는 파일
//   baked.glb   모든 꼭짓점이 건물 좌표로 들어가고 이동값이 없는 파일
// spots.json에는 표시를 놓을 자리를 미리 계산해 둔다.
import { mkdir, writeFile } from 'node:fs/promises';
import { Document, NodeIO } from '@gltf-transform/core';
import { parts } from './building.mjs';

const FACES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const toGltf = ([east, north, up]) => [north, up, east]; // Cesium이 glTF의 (x, y, z)를 (z, x, y)로 읽는다

function geometry(boxes, origin) {
  const positions = [], normals = [], indices = [];
  for (const [min, max] of boxes) {
    for (const n of FACES) {
      const u = n[0] ? [0, 1, 0] : [1, 0, 0];
      const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
      const start = positions.length / 3;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        positions.push(...toGltf([0, 1, 2].map((i) => (min[i] + max[i]) / 2 + ((n[i] + a * u[i] + b * v[i]) * (max[i] - min[i])) / 2 - origin[i])));
        normals.push(...toGltf(n));
      }
      indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
    }
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), indices: new Uint16Array(indices) };
}

function build(baked) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const accessor = (array, type) => doc.createAccessor().setArray(array).setType(type).setBuffer(buffer);
  const scene = doc.createScene();
  const storeys = new Map();
  for (const part of parts) {
    if (!storeys.has(part.storey)) {
      const node = doc.createNode(`${part.storey}F`);
      scene.addChild(node);
      storeys.set(part.storey, node);
    }
    const origin = baked ? [0, 0, 0] : part.origin;
    const mesh = doc.createMesh(part.id);
    for (const { color, boxes } of part.pieces) {
      const { positions, normals, indices } = geometry(boxes, origin);
      const material = doc.createMaterial().setBaseColorFactor([...color, 1]).setMetallicFactor(0).setRoughnessFactor(1);
      mesh.addPrimitive(doc.createPrimitive().setMaterial(material)
        .setAttribute('POSITION', accessor(positions, 'VEC3')).setAttribute('NORMAL', accessor(normals, 'VEC3')).setIndices(accessor(indices, 'SCALAR')));
    }
    storeys.get(part.storey).addChild(doc.createNode(part.id).setMesh(mesh).setTranslation(toGltf(origin)));
  }
  return doc;
}

/** GLB만 읽어 표시 자리를 정한다. 감싸는 상자의 한가운데를 쓰고, 그 자리가 비어 있으면 가장 가까운 면으로 옮긴다. */
function spots(doc) {
  const result = {};
  for (const node of doc.getRoot().listNodes()) {
    if (!node.getMesh()) continue;
    const m = node.getWorldMatrix();
    const world = ([x, y, z]) => [0, 1, 2].map((i) => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i]);
    const points = [], triangles = [];
    for (const primitive of node.getMesh().listPrimitives()) {
      const position = primitive.getAttribute('POSITION');
      const own = Array.from({ length: position.getCount() }, (_, i) => world(position.getElement(i, [])));
      const index = primitive.getIndices().getArray();
      for (let i = 0; i < index.length; i += 3) triangles.push([own[index[i]], own[index[i + 1]], own[index[i + 2]]]);
      points.push(...own);
    }
    const center = [0, 1, 2].map((i) => (Math.min(...points.map((p) => p[i])) + Math.max(...points.map((p) => p[i]))) / 2);
    const [x, y, z] = inside(center, triangles) ? center : nearestTriangleCenter(center, triangles);
    result[node.getName()] = [z, x, y]; // Cesium 모델 좌표
  }
  return result;
}

// 한 방향으로 쏜 선이 면을 홀수 번 지나면 안쪽이다. 모서리에 걸리지 않게 비스듬히 쏜다.
function inside(p, triangles) {
  const d = [0.5773, 0.6123, 0.5401];
  return triangles.filter((triangle) => {
    const [a, b, c] = triangle;
    const [e1, e2, s] = [sub(b, a), sub(c, a), sub(p, a)];
    const h = cross(d, e2);
    const det = dot(e1, h);
    if (Math.abs(det) < 1e-12) return false;
    const u = dot(s, h) / det;
    const q = cross(s, e1);
    const v = dot(d, q) / det;
    return u >= 0 && v >= 0 && u + v <= 1 && dot(e2, q) / det > 0;
  }).length % 2 === 1;
}
const nearestTriangleCenter = (p, triangles) => triangles
  .map(([a, b, c]) => a.map((v, i) => (v + b[i] + c[i]) / 3))
  .reduce((best, q) => (Math.hypot(...sub(q, p)) < Math.hypot(...sub(best, p)) ? q : best));
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

await mkdir('out', { recursive: true });
const io = new NodeIO();
for (const name of ['placed', 'baked']) {
  const doc = build(name === 'baked');
  await io.write(`out/${name}.glb`, doc);
  await writeFile(`out/${name}-spots.json`, JSON.stringify(spots(doc)));
}
console.log(`부재 ${parts.length}개, 조각이 둘 이상인 부재 ${parts.filter((p) => p.pieces.length > 1).length}개`);
