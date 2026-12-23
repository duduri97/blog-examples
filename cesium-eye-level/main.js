// 지도를 누르면 그 자리에 선 사람의 눈높이로 내려가고, 끌면 고개를 돌린다.
// 지형과 배경 지도를 쓰지 않아 외부 키가 필요 없다. 건물은 만들어 낸 상자다.
const { Cartesian3, Cartographic, Color, Math: CMath, ScreenSpaceEventHandler, ScreenSpaceEventType } = Cesium;
const EYE = 1.7; // 바닥에서 눈까지 1.7m
const START = { lon: 125.0, lat: 36.0 }; // 서해 바다 위

const viewer = new Cesium.Viewer('map', {
  baseLayer: new Cesium.ImageryLayer(new Cesium.GridImageryProvider({ cells: 4, color: Color.WHITE.withAlpha(0.25), glowWidth: 0, backgroundColor: Color.fromCssColorString('#3d5a80') })),
  terrainProvider: new Cesium.EllipsoidTerrainProvider(),
  animation: false, baseLayerPicker: false, fullscreenButton: false, geocoder: false, homeButton: false,
  infoBox: false, navigationHelpButton: false, sceneModePicker: false, selectionIndicator: false, timeline: false,
});
const { scene, camera, canvas } = viewer;
const mapControl = scene.screenSpaceCameraController;
viewer.screenSpaceEventHandler.removeInputAction(ScreenSpaceEventType.LEFT_DOUBLE_CLICK);

const METER = 1 / 111320;
const place = (x, y, z) => Cartesian3.fromDegrees(START.lon + (x * METER) / Math.cos(CMath.toRadians(START.lat)), START.lat + y * METER, z);
for (let i = 0; i < 36; i++) {
  const height = 12 + ((i * 7) % 5) * 9;
  viewer.entities.add({
    position: place((i % 6) * 45 - 112, Math.floor(i / 6) * 45 - 112, height / 2),
    box: { dimensions: new Cartesian3(24, 24, height), material: Color.fromHsl(0.58, 0.25, 0.55 + (i % 4) * 0.08), outline: true, outlineColor: Color.fromCssColorString('#16243a') },
  });
}
camera.setView({ destination: place(0, -330, 220), orientation: { heading: 0, pitch: CMath.toRadians(-35), roll: 0 } });

const guide = document.getElementById('guide');
const back = document.getElementById('back');
let home; // 돌아갈 자리
let state = 'map'; // map → flying → eye → flying → map

function setState(next) {
  state = next;
  mapControl.enableInputs = next === 'map'; // 눈높이에서는 지도 조작을 끈다
  back.disabled = next !== 'eye';
  guide.textContent = { map: '바닥이나 옥상을 눌러 보세요.', flying: '이동 중', eye: '끌면 고개를 돌립니다.' }[next];
}

function lookFrom(position) {
  const eye = Cartographic.fromCartesian(position);
  eye.height += EYE;
  home = { position: Cartesian3.clone(camera.positionWC), heading: camera.heading, pitch: camera.pitch };
  fly(Cartographic.toCartesian(eye), { heading: camera.heading, pitch: 0, roll: 0 }, 'eye');
}

function fly(destination, orientation, next) {
  setState('flying');
  // flyTo는 도착 콜백을 부른 바로 뒤에 enableInputs를 true로 되돌린다. 그래서 한 박자 뒤에 끈다.
  const arrive = () => (document.getElementById('early').checked ? setState(next) : setTimeout(setState, 0, next));
  camera.flyTo({ destination, orientation, duration: 1.5, complete: arrive, cancel: arrive });
}

new ScreenSpaceEventHandler(canvas).setInputAction(({ position }) => {
  if (state !== 'map') return;
  const picked = scene.pick(position) ? scene.pickPosition(position) : camera.pickEllipsoid(position);
  if (picked) lookFrom(picked);
}, ScreenSpaceEventType.LEFT_CLICK);

let dragging = false;
canvas.addEventListener('pointerdown', (e) => { dragging = state === 'eye'; if (dragging) canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointerup', () => { dragging = false; });
canvas.addEventListener('pointercancel', () => { dragging = false; });
canvas.addEventListener('pointermove', (e) => {
  if (!dragging || state !== 'eye') return;
  const heading = camera.heading - (e.movementX / canvas.clientWidth) * 2;
  const pitch = CMath.clamp(camera.pitch + (e.movementY / canvas.clientHeight) * 1.5, -1.3, 1.3); // 바로 위아래로 넘어가지 않게
  camera.setView({ orientation: { heading, pitch, roll: 0 } });
});

back.addEventListener('click', () => {
  const { position, heading, pitch } = home;
  fly(position, { heading, pitch, roll: 0 }, 'map');
});

setState('map');
window.example = { viewer, get state() { return state; } }; // 콘솔에서 값을 볼 때 쓴다
