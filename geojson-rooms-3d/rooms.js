import { ExtrudeGeometry, Path, Shape, Vector2 } from 'three';

/** 경위도를 기준점에서 몇 m 떨어졌는지로 바꾼다. 건물 한 층 크기에서 쓰는 간단한 식이다. */
export function toMeters([lon, lat], [lon0, lat0]) {
  const radian = Math.PI / 180;
  return new Vector2((lon - lon0) * 111320 * Math.cos(lat0 * radian), (lat - lat0) * 110940);
}

/** GeoJSON 도형 하나를 Shape 목록으로 바꾼다. 첫 고리는 테두리, 나머지 고리는 구멍이다. */
export function toShapes(geometry, origin, withHoles = true) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return polygons.map(([outer, ...holes]) => {
    const shape = new Shape(outer.map((p) => toMeters(p, origin)));
    if (withHoles) shape.holes = holes.map((hole) => new Path(hole.map((p) => toMeters(p, origin))));
    return shape;
  });
}

/** 바닥 도형을 height만큼 세운다. 북쪽이 -z, 위가 +y가 된다. */
export function toRoom(shapes, height) {
  return new ExtrudeGeometry(shapes, { depth: height, bevelEnabled: false }).rotateX(-Math.PI / 2);
}
