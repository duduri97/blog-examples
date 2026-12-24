import { BoundingSphere, Cartesian3, Matrix3, Matrix4 } from 'cesium';

// Cesium은 glTF의 (x, y, z)를 (z, x, y)로 돌려서 그린다.
const axis = Matrix4.fromRotationTranslation(new Matrix3(0, 0, 1, 1, 0, 0, 0, 1, 0));

// 아래 세 방법이 쓰는 _runtimeNode는 Cesium의 비공개 값이라 버전이 바뀌면 달라질 수 있다.
const toModel = (node, point) => {
  const matrix = Matrix4.multiply(axis, node._runtimeNode.computedTransform, new Matrix4());
  return Matrix4.multiplyByPoint(matrix, point, new Cartesian3());
};
const spheres = (node) => node._runtimeNode.runtimePrimitives.map((primitive) => primitive.boundingSphere);

/** 부재 이름을 받아 모델 안의 표시 자리를 돌려준다. */
export const ways = {
  origin: (model, id) => toModel(model.getNode(id), Cartesian3.ZERO),
  first: (model, id) => toModel(model.getNode(id), spheres(model.getNode(id))[0].center),
  merged: (model, id) => toModel(model.getNode(id), BoundingSphere.fromBoundingSpheres(spheres(model.getNode(id))).center),
  ready: (model, id, spots) => Cartesian3.fromArray(spots[id]),
};

/** 모델 안의 자리를 지도 위의 자리로 옮긴다. */
export const toWorld = (model, point) => Matrix4.multiplyByPoint(model.modelMatrix, point, new Cartesian3());
