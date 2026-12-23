// 도면에 적힌 넓이와 3D 바닥 넓이를 비교하고, 눕히는 방향이 맞는지 확인한다.
import { readFile } from 'node:fs/promises';
import { Triangle, Vector3 } from 'three';
import { toRoom, toShapes } from './rooms.js';

const { features } = JSON.parse(await readFile(new URL('./floor.geojson', import.meta.url)));
const origin = [125.0, 36.0];

/** 세운 방에서 바닥(y = 0)에 놓인 삼각형의 넓이를 모두 더한다. */
function floorArea(shapes) {
  const { position } = toRoom(shapes, 3).attributes;
  let sum = 0;
  for (let i = 0; i < position.count; i += 3) {
    const corners = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(position, i + k));
    if (corners.every((p) => Math.abs(p.y) < 0.001)) sum += new Triangle(...corners).getArea();
  }
  return sum;
}

console.log('방 | 도면 넓이 | 테두리만 | 구멍까지');
for (const { properties, geometry } of features) {
  const [outer, full] = [false, true].map((holes) => floorArea(toShapes(geometry, origin, holes)).toFixed(1));
  console.log(`${properties.name} | ${properties.area_m2} | ${outer} | ${full}`);
}

const room = toRoom(toShapes(features[0].geometry, origin), 3);
room.computeBoundingBox();
const { min, max } = room.boundingBox;
console.log(`\n회의실(서쪽 0~8m, 북쪽 20~30m): x ${min.x.toFixed(1)}~${max.x.toFixed(1)}, y ${min.y.toFixed(1)}~${max.y.toFixed(1)}, z ${min.z.toFixed(1)}~${max.z.toFixed(1)}`);

// 위에서 북쪽을 위로 두고 내려다볼 때 동쪽이 오른쪽이어야 한다.
for (const [name, angle] of [['rotateX(-90도)', -Math.PI / 2], ['rotateX(+90도)', Math.PI / 2]]) {
  const xAxis = new Vector3(1, 0, 0);
  const north = new Vector3(0, 1, 0).applyAxisAngle(xAxis, angle);
  const right = new Vector3(0, -1, 0).cross(north);
  console.log(`${name}: 동쪽이 ${right.x > 0 ? '오른쪽 (맞음)' : '왼쪽 (좌우가 뒤집힘)'}`);
}
