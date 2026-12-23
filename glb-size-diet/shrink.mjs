// 모델을 한 단계씩 줄이면서 무엇이 얼마나 줄었는지 잰다. 다른 파일은 `node shrink.mjs 경로.glb`로 넣는다.
import { mkdir, writeFile } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, draco, instance, join, prune, textureCompress } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.encoder': await draco3d.createEncoderModule(),
  'draco3d.decoder': await draco3d.createDecoderModule(),
});

const steps = [
  ['0-원본', []],
  ['1-같은 것 합치기', [dedup(), prune()]],
  ['2-묶어 그리기', [instance({ min: 5 }), prune()]], // 모양까지 같은 것
  ['3-재질별로 합치기', [join(), prune()]], // 모양은 달라도 재질이 같은 것
  ['4-형상 압축', [draco()]],
  ['5-그림 WebP', [textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 80 })]],
  ['6-그림 1024px', [textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 80, resize: [1024, 1024] })]],
];

const MB = (bytes) => Number((bytes / 1e6).toFixed(1));
const doc = await io.read(process.argv[2] ?? 'out/original.glb');
const rows = {};
await mkdir('out', { recursive: true });
for (const [i, [name, transforms]] of steps.entries()) {
  const started = performance.now();
  await doc.transform(...transforms);
  const glb = await io.writeBinary(doc);
  await writeFile(`out/step-${i}.glb`, glb);
  const root = doc.getRoot();
  const images = root.listTextures();
  const imageBytes = images.reduce((sum, t) => sum + t.getImage().byteLength, 0);
  rows[name] = {
    '파일 MB': MB(glb.byteLength),
    '그림 MB': MB(imageBytes),
    '나머지 MB': MB(glb.byteLength - imageBytes),
    // 그림은 어떤 형식으로 저장하든 그래픽 메모리에서는 풀린 크기(한 점에 4바이트, 축소본 포함 4/3배)를 쓴다.
    '그림 메모리 MB': MB(images.reduce((sum, t) => sum + (t.getSize()[0] * t.getSize()[1] * 4 * 4) / 3, 0)),
    메시: root.listMeshes().length,
    재질: root.listMaterials().length,
    노드: root.listNodes().length,
    초: Number(((performance.now() - started) / 1000).toFixed(1)),
  };
}
console.table(rows);
