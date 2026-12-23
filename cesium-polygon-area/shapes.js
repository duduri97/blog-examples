// 넓이를 아는 도형들. 단위는 m이고 서해 바다 위 한 점을 기준으로 놓는다.
import { Cartesian3, Cartographic, Matrix4, Transforms } from 'cesium';

const frame = Transforms.eastNorthUpToFixedFrame(Cartesian3.fromDegrees(125, 36, 0));

export function place([x, y, height = 0]) {
  const { longitude, latitude } = Cartographic.fromCartesian(Matrix4.multiplyByPoint(frame, new Cartesian3(x, y, 0), new Cartesian3()));
  return Cartesian3.fromRadians(longitude, latitude, height);
}

const square = (size) => [[0, 0], [size, 0], [size, size], [0, size]];
const uShape = [[0, 0], [100, 0], [100, 100], [80, 100], [80, 20], [20, 20], [20, 100], [0, 100]];

export const shapes = {
  정사각형: square(100),
  'ㄷ자': uShape,
  'ㄷ자, 다른 점부터': [...uShape.slice(5), ...uShape.slice(0, 5)],
  '한 점만 50m 옥상': [[0, 0], [100, 0], [100, 100, 50], [0, 100]],
  '한 변 1km': square(1_000),
  '한 변 10km': square(10_000),
  '한 변 100km': square(100_000),
};
