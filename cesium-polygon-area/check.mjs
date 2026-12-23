// 두 계산 방법을 타원체 위의 넓이(GeographicLib)와 비교한다.
import { createRequire } from 'node:module';
import { Cartographic, Math as CMath } from 'cesium';
import { formatArea, polygonArea, sumOfLengths, toGround } from './area.js';
import { place, shapes } from './shapes.js';

const { Geodesic } = createRequire(import.meta.url)('geographiclib-geodesic');

function trueArea(points) {
  const polygon = Geodesic.WGS84.Polygon(false);
  for (const point of points) {
    const { latitude, longitude } = Cartographic.fromCartesian(point);
    polygon.AddPoint(CMath.toDegrees(latitude), CMath.toDegrees(longitude));
  }
  return Math.abs(polygon.Compute(false, true).area);
}
const off = (value, truth) => `${(((value - truth) / truth) * 100).toFixed(2).replace('-0.00', '0.00')}%`;

const rows = {};
for (const [name, shape] of Object.entries(shapes)) {
  const points = shape.map(place);
  const truth = trueArea(points);
  const [lengths, vectors, ground] = [sumOfLengths(points), polygonArea(points), polygonArea(toGround(points))];
  rows[name] = {
    '실제 넓이': formatArea(truth),
    '길이를 먼저': `${formatArea(lengths)} (${off(lengths, truth)})`,
    '방향째 더함': `${formatArea(vectors)} (${off(vectors, truth)})`,
    '높이 0으로 맞춤': `${formatArea(ground)} (${off(ground, truth)})`,
  };
  if (Math.abs(ground / truth - 1) > 0.0001) process.exitCode = 1; // 0.01% 넘게 틀리면 실패
}
console.table(rows);
