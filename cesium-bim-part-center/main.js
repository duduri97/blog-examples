import {
  Cartesian3, Color, HeadingPitchRange, HeadingPitchRoll, Matrix4, Model, Transforms, Viewer,
} from 'cesium';
import { boxCenter, distanceToPart, parts } from './building.mjs';
import { toWorld, ways } from './place.js';

const COLORS = { 바닥: '#2f80ed', 벽: '#7a8699', 문: '#d9480f', 창: '#12a5b8', 조명: '#f2a900' };
const viewer = new Viewer('map', {
  baseLayer: false, baseLayerPicker: false, geocoder: false, homeButton: false, sceneModePicker: false, navigationHelpButton: false,
  animation: false, timeline: false, fullscreenButton: false, infoBox: false, selectionIndicator: false,
});
viewer.scene.globe.baseColor = Color.fromCssColorString('#dfe5ea');
viewer.scene.skyAtmosphere.show = false;

// 건물을 30도 돌려 세운다. 방향이 우연히 맞아떨어지지 않게 하려는 것이다.
const modelMatrix = Transforms.headingPitchRollToFixedFrame(Cartesian3.fromDegrees(127, 37, 0.2), new HeadingPitchRoll(Math.PI / 6, 0, 0));
const $ = (id) => document.getElementById(id);
const state = { file: 'placed', way: 'origin' };
const loaded = {};
let points = [];

async function load(file) {
  if (loaded[file]) return loaded[file];
  const spots = await fetch(`out/${file}-spots.json`).then((r) => { if (!r.ok) throw new Error('missing'); return r.json(); });
  const model = await Model.fromGltfAsync({ url: `out/${file}.glb`, modelMatrix, color: Color.WHITE.withAlpha(0.45) });
  viewer.scene.primitives.add(model);
  await new Promise((done) => { if (model.ready) done(); else model.readyEvent.addEventListener(done); });
  return (loaded[file] = { model, spots });
}

/** 표시 자리를 건물 좌표(동, 북, 위)로 되돌려 실제 부재와 비교한다. */
function measure({ model, spots }, way) {
  const back = Matrix4.inverse(modelMatrix, new Matrix4());
  const rows = parts.map((part) => {
    const world = toWorld(model, ways[way](model, part.id, spots));
    const p = Cartesian3.pack(Matrix4.multiplyByPoint(back, world, new Cartesian3()), []);
    return { part, world, p, fromCenter: Math.hypot(...boxCenter(part).map((v, i) => v - p[i])), outside: distanceToPart(part, p) };
  });
  const seen = new Map();
  for (const { p } of rows) { const key = p.map((v) => (Math.round(v * 100) / 100 + 0).toFixed(2)).join(); seen.set(key, (seen.get(key) ?? 0) + 1); }
  return {
    rows,
    outside: rows.filter((r) => r.outside > 0.01).length,
    farthest: Math.max(...rows.map((r) => r.outside)),
    average: rows.reduce((sum, r) => sum + r.fromCenter, 0) / rows.length,
    stacked: [...seen.values()].filter((n) => n > 1).reduce((a, b) => a + b, 0),
  };
}

async function show() {
  const current = await load(state.file);
  for (const [name, { model }] of Object.entries(loaded)) model.show = name === state.file;
  const result = measure(current, state.way);
  points.forEach((point) => viewer.entities.remove(point));
  points = result.rows.map(({ part, world }) => viewer.entities.add({
    position: world,
    point: { pixelSize: 13, color: Color.fromCssColorString(COLORS[part.type]), outlineColor: Color.WHITE, outlineWidth: 2, disableDepthTestDistance: Number.POSITIVE_INFINITY },
  }));
  $('outside').textContent = `${parts.length}개 중 ${result.outside}개`;
  $('farthest').textContent = `${result.farthest.toFixed(2)}m`;
  $('average').textContent = `${result.average.toFixed(2)}m`;
  $('stacked').textContent = `${result.stacked}개`;
}

for (const input of document.querySelectorAll('input')) {
  input.checked = state[input.name] === input.value;
  input.addEventListener('change', () => { state[input.name] = input.value; show(); });
}
$('legend').innerHTML = Object.entries(COLORS).map(([type, color]) => `<li><i style="background:${color}"></i>${type}</li>`).join('');

const narrow = innerWidth < 700;
const target = Matrix4.multiplyByPoint(modelMatrix, new Cartesian3(12, 8, 2), new Cartesian3());
viewer.camera.lookAt(target, new HeadingPitchRange(Math.PI / 6 + 0.35, -0.75, narrow ? 100 : 48));
viewer.camera.lookAtTransform(Matrix4.IDENTITY);
if (narrow) viewer.camera.moveUp(27); else viewer.camera.moveLeft(10); // 패널에 가리지 않게

window.example = {
  viewer,
  measureAll: async () => {
    const table = {};
    for (const file of ['placed', 'baked']) for (const way of Object.keys(ways)) {
      const { outside, farthest, average, stacked } = measure(await load(file), way);
      table[`${file} ${way}`] = { outside, farthest: +farthest.toFixed(2), average: +average.toFixed(3), stacked };
    }
    await show();
    return table;
  },
};
show().then(() => { document.body.dataset.ready = 'yes'; }, (error) => { $('missing').hidden = false; console.error(error); });
