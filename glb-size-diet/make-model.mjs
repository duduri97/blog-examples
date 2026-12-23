// 줄이기 전의 실내 모델을 흉내 낸다. 똑같은 가구가 저마다 자기 형상과 재질을 갖고, 그림은 2048px PNG다.
// 방마다 하나씩 있는 조각상은 모양이 모두 달라서 합칠 수 없다.
import { mkdir } from 'node:fs/promises';
import { Document, NodeIO } from '@gltf-transform/core';
import sharp from 'sharp';
import { BoxGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';

const FLOORS = 3, ROOMS = 8, DESKS = 6;
const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene('building');

function randomFrom(seed) { // 같은 씨앗이면 항상 같은 모델이 나온다
  let state = seed;
  return () => ((state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
}

// 큰 얼룩 위에 자잘한 결을 얹어 사진처럼 압축이 잘 안 되게 한다.
async function photo(seed, color, size = 2048) {
  const random = randomFrom(seed);
  const blots = Buffer.from(Array.from({ length: 128 * 128 * 3 }, (_, i) => color[i % 3] + (random() - 0.5) * 50));
  const pixels = await sharp(blots, { raw: { width: 128, height: 128, channels: 3 } }).resize(size, size, { kernel: 'cubic' }).raw().toBuffer();
  for (let i = 0; i < pixels.length; i += 3) {
    const grain = (random() - 0.5) * 24;
    for (let c = 0; c < 3; c++) pixels[i + c] = Math.max(0, Math.min(255, pixels[i + c] + grain));
  }
  return sharp(pixels, { raw: { width: size, height: size, channels: 3 } }).png().toBuffer();
}

function statue(seed) { // 울퉁불퉁한 공. 씨앗마다 모양이 다르다
  const random = randomFrom(seed);
  const [a, b, c] = [2 + random() * 5, 2 + random() * 5, random() * 6];
  const geometry = new SphereGeometry(0.8, 128, 96);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const scale = 1 + 0.18 * Math.sin(a * x + c) * Math.cos(b * y) + 0.05 * Math.sin(9 * z + c);
    position.setXYZ(i, x * scale, y * scale * 1.4, z * scale);
  }
  geometry.computeVertexNormals();
  return geometry;
}
const colors = { 바닥: [150, 130, 105], 벽: [205, 205, 198], 책상: [170, 120, 75], 의자: [60, 85, 120], 화분: [70, 120, 70], 전등: [235, 230, 210], 조각상: [165, 160, 150] };
const images = Object.fromEntries(await Promise.all(Object.entries(colors).map(async ([name, color], i) => [name, await photo(i + 1, color)])));

// 가구 하나를 놓을 때마다 형상과 재질을 새로 만든다. 그림은 종류마다 하나를 같이 쓴다.
const textures = Object.fromEntries(Object.entries(images).map(([name, image]) => [name, doc.createTexture(name).setImage(image).setMimeType('image/png')]));
let count = 0;
function add(kind, geometry, position) {
  const accessor = (attribute, type) => doc.createAccessor().setType(type).setArray(attribute.array.slice()).setBuffer(buffer);
  const material = doc.createMaterial(`${kind}.${String(count).padStart(3, '0')}`).setBaseColorTexture(textures[kind]).setRoughnessFactor(0.8).setMetallicFactor(0);
  const primitive = doc.createPrimitive().setMaterial(material)
    .setIndices(accessor(geometry.index, 'SCALAR'))
    .setAttribute('POSITION', accessor(geometry.attributes.position, 'VEC3'))
    .setAttribute('NORMAL', accessor(geometry.attributes.normal, 'VEC3'))
    .setAttribute('TEXCOORD_0', accessor(geometry.attributes.uv, 'VEC2'));
  const name = `${kind}_${++count}`;
  scene.addChild(doc.createNode(name).setTranslation(position).setMesh(doc.createMesh(name).addPrimitive(primitive)));
}

for (let floor = 0; floor < FLOORS; floor++) {
  const y = floor * 4;
  for (let room = 0; room < ROOMS; room++) {
    const x = (room % 4) * 10, z = Math.floor(room / 4) * 10;
    add('바닥', new BoxGeometry(9.8, 0.2, 9.8), [x, y, z]);
    add('벽', new BoxGeometry(9.8, 1.4, 0.2), [x, y + 0.8, z - 4.8]);
    for (let d = 0; d < DESKS; d++) {
      const dx = x - 3 + (d % 3) * 3, dz = z - 1.5 + Math.floor(d / 3) * 4;
      add('책상', new CylinderGeometry(0.9, 0.9, 0.75, 64, 8), [dx, y + 0.5, dz]);
      add('의자', new TorusGeometry(0.35, 0.12, 24, 48), [dx, y + 0.5, dz + 1.4]);
    }
    add('화분', new SphereGeometry(0.5, 48, 32), [x + 4, y + 0.6, z + 4]);
    add('조각상', statue(floor * ROOMS + room + 1), [x - 4, y + 1.3, z + 4]);
    add('전등', new SphereGeometry(0.25, 48, 32), [x, y + 2.6, z]);
  }
}

await mkdir('out', { recursive: true });
await new NodeIO().write('out/original.glb', doc);
console.log(`out/original.glb: 물체 ${count}개`);
