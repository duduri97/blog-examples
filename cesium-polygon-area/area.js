// 지도에서 찍은 점(Cartesian3)으로 다각형 넓이를 구한다. 화면(main.js)과 검사(check.mjs)가 같이 쓴다.
import { Cartesian3, Cartographic } from 'cesium';

// 첫 점에서 나머지 점으로 삼각형을 만들고, 삼각형마다 외적을 구한다. 외적의 길이가 넓이의 두 배다.
function triangles(points) {
  const [first, ...rest] = points;
  return rest.slice(1).map((point, i) => {
    const a = Cartesian3.subtract(rest[i], first, new Cartesian3());
    const b = Cartesian3.subtract(point, first, new Cartesian3());
    return Cartesian3.cross(a, b, new Cartesian3());
  });
}

// 잘못된 방법: 길이를 먼저 구해 더한다. 반대로 도는 삼각형은 빼야 하는데 그것까지 더해진다.
export function sumOfLengths(points) {
  return triangles(points).reduce((sum, v) => sum + Cartesian3.magnitude(v) / 2, 0);
}

// 맞는 방법: 방향이 있는 채로 모두 더하고 길이는 마지막에 한 번 구한다. 반대로 도는 삼각형은 방향이 반대라 빠진다.
export function polygonArea(points) {
  const total = triangles(points).reduce((sum, v) => Cartesian3.add(sum, v, sum), new Cartesian3());
  return Cartesian3.magnitude(total) / 2;
}

// 옥상처럼 높이가 다른 점이 섞이면 기울어진 면의 넓이가 나온다. 땅의 넓이를 잴 때는 높이를 0으로 맞춘다.
export function toGround(points) {
  return points.map((point) => {
    const { longitude, latitude } = Cartographic.fromCartesian(point);
    return Cartesian3.fromRadians(longitude, latitude, 0);
  });
}

export function formatArea(m2) {
  const [value, unit] = m2 >= 1_000_000 ? [m2 / 1_000_000, 'km²'] : [m2, 'm²'];
  return `${value.toLocaleString('ko-KR', { maximumFractionDigits: 1 })} ${unit}`;
}
