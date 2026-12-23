// 가상 도시를 두 방법으로 칠하고, 지도를 옮긴 뒤 색이 빠진 건물을 센다. 배경 지도를 쓰지 않아 외부 키가 필요 없다.
import * as Cesium from 'cesium';
import { api } from './api.js';
import { colorAlways, colorOnce, GRADES, UNKNOWN } from './coloring.js';

const { Cartesian3, Color, Math: CMath, Matrix4, Transforms } = Cesium;
const viewer = new Cesium.Viewer('map', {
  baseLayer: new Cesium.ImageryLayer(new Cesium.GridImageryProvider({ cells: 4, color: Color.WHITE.withAlpha(0.15), glowWidth: 0, backgroundColor: Color.fromCssColorString('#2c3e55') })),
  terrainProvider: new Cesium.EllipsoidTerrainProvider(),
  animation: false, baseLayerPicker: false, fullscreenButton: false, geocoder: false, homeButton: false,
  infoBox: false, navigationHelpButton: false, sceneModePicker: false, selectionIndicator: false, timeline: false,
});
const { scene, camera } = viewer;
viewer.clock.currentTime = Cesium.JulianDate.fromIso8601('2026-06-21T03:00:00Z'); // 한낮으로 고정해 색이 잘 보이게 한다
const $ = (id) => document.getElementById(id);

const frame = Transforms.eastNorthUpToFixedFrame(Cartesian3.fromDegrees(125, 36, 0));
const look = ([x, y, z], pitch) => ({ destination: Matrix4.multiplyByPoint(frame, new Cartesian3(x, y, z), new Cartesian3()), orientation: { heading: 0, pitch: CMath.toRadians(pitch), roll: 0 } });
const views = { west: look([-900, -900, 420], -40), east: look([900, -900, 420], -40) };

let tileset;
try {
  tileset = await Cesium.Cesium3DTileset.fromUrl('out/tileset.json');
} catch {
  $('missing').hidden = false;
  throw new Error('out/tileset.json이 없습니다.');
}
let visible = new Set(); // 이번 프레임에 보이는 타일
scene.preUpdate.addEventListener(() => { visible = new Set(); });
tileset.tileVisible.addEventListener((tile) => visible.add(tile));
scene.primitives.add(tileset);
camera.setView(views.west);

function count() {
  let seen = 0;
  let gray = 0;
  for (const { content } of visible) {
    for (let i = 0; i < content.featuresLength; i++) {
      seen++;
      if (content.getFeature(i).color.equalsEpsilon(UNKNOWN, 0.01)) gray++;
    }
  }
  return { seen, gray, requests: api.requests };
}
setInterval(() => {
  const { seen, gray, requests } = count();
  $('seen').textContent = `${seen.toLocaleString()}동`;
  $('gray').textContent = tileset.style ? `${gray.toLocaleString()}동` : '-';
  $('requests').textContent = `${requests}번`;
}, 300);

let stop = () => {};
$('ways').addEventListener('change', async ({ target }) => {
  $('ways').disabled = true; // 답을 기다리는 동안 다른 방법과 섞이지 않게
  stop();
  api.requests = 0;
  try {
    stop = await (target.value === 'once' ? colorOnce : colorAlways)(tileset, [...visible]);
  } finally {
    $('ways').disabled = false;
    target.focus(); // 잠그는 동안 잃은 초점을 돌려준다
  }
});
let side = 'west';
$('move').addEventListener('click', () => {
  side = side === 'west' ? 'east' : 'west';
  camera.flyTo({ ...views[side], duration: 1.5 });
});
const showAll = (duration = 1.5) => camera.flyToBoundingSphere(tileset.boundingSphere, { duration, offset: new Cesium.HeadingPitchRange(0, CMath.toRadians(-48), tileset.boundingSphere.radius * 2.2) });
$('all').addEventListener('click', () => showAll());
$('legend').innerHTML = [...GRADES, { label: '정보 없음', css: UNKNOWN.toCssHexString() }].map(({ label, css }) => `<li><i style="background:${css}"></i>${label}</li>`).join('');

// 보이는 건물의 색을 모두 한 번 계산하는 시간. 화면을 그리는 시간은 들어가지 않는다.
function measure(times = 16) {
  const features = [...visible].flatMap(({ content }) => Array.from({ length: content.featuresLength }, (_, i) => content.getFeature(i)));
  const color = new Color();
  const ms = Array.from({ length: times }, () => {
    const started = performance.now();
    for (const feature of features) tileset.style.color.evaluateColor(feature, color);
    return performance.now() - started;
  });
  return { buildings: features.length, ms };
}
window.example = { viewer, tileset, views, showAll, count, measure }; // 콘솔에서 값을 볼 때 쓴다
