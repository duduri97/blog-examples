// 지도를 눌러 다각형을 그리고 넓이를 세 가지로 보여 준다. 배경 지도를 쓰지 않아 외부 키가 필요 없다.
import * as Cesium from 'cesium';
import { formatArea, polygonArea, sumOfLengths, toGround } from './area.js';
import { place, shapes } from './shapes.js';

const { Color, Math: CMath, ScreenSpaceEventHandler, ScreenSpaceEventType } = Cesium;
const viewer = new Cesium.Viewer('map', {
  baseLayer: new Cesium.ImageryLayer(new Cesium.GridImageryProvider({ cells: 4, color: Color.WHITE.withAlpha(0.25), glowWidth: 0, backgroundColor: Color.fromCssColorString('#3d5a80') })),
  terrainProvider: new Cesium.EllipsoidTerrainProvider(),
  animation: false, baseLayerPicker: false, fullscreenButton: false, geocoder: false, homeButton: false,
  infoBox: false, navigationHelpButton: false, sceneModePicker: false, selectionIndicator: false, timeline: false,
});
const { camera, canvas, entities } = viewer;
viewer.screenSpaceEventHandler.removeInputAction(ScreenSpaceEventType.LEFT_DOUBLE_CLICK);
camera.setView({ destination: place([50, -190, 230]), orientation: { heading: 0, pitch: CMath.toRadians(-45), roll: 0 } });

let points = [];
function show(next) {
  points = next;
  entities.removeAll();
  for (const position of points) entities.add({ position, point: { pixelSize: 9, color: Color.WHITE, outlineColor: Color.fromCssColorString('#16243a'), outlineWidth: 2 } });
  if (points.length > 2) entities.add({ polygon: { hierarchy: points, height: 0, material: Color.fromCssColorString('#ffb454').withAlpha(0.75) } });
  const ground = toGround(points);
  const wrong = sumOfLengths(ground);
  const text = (value) => (points.length > 2 ? value : '-');
  document.getElementById('divided').textContent = text(formatArea(wrong > 1_000_000 ? wrong : wrong / 1000)); // 1km²보다 작을 때만 틀린다
  document.getElementById('lengths').textContent = text(formatArea(wrong));
  document.getElementById('area').textContent = text(formatArea(polygonArea(ground)));
}

new ScreenSpaceEventHandler(canvas).setInputAction(({ position }) => {
  const picked = camera.pickEllipsoid(position);
  if (picked) show([...points, picked]);
}, ScreenSpaceEventType.LEFT_CLICK);

const button = (label, onClick) => {
  const element = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
  element.addEventListener('click', onClick);
  document.getElementById('shapes').append(element);
};
for (const name of ['정사각형', 'ㄷ자', 'ㄷ자, 다른 점부터']) button(name, () => show(shapes[name].map(place)));
button('지우기', () => show([]));

show([]);
window.example = { viewer, get points() { return points; } }; // 콘솔에서 값을 볼 때 쓴다
