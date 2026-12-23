// 경과 연수에 따라 건물을 칠하는 두 가지 방법.
import { Cesium3DTileStyle, Color } from 'cesium';
import { fetchBuildings } from './api.js';

export const UNKNOWN = Color.fromCssColorString('#8a94a3');
export const GRADES = [[30, '30년 이상', '#d2452c'], [20, '20년 이상', '#f0a33c'], [10, '10년 이상', '#f4dc7a'], [0, '10년 미만', '#4fa87a']]
  .map(([from, label, css]) => ({ from, label, css, color: Color.fromCssColorString(css) }));
const colorOf = (building) => (building ? GRADES.find((grade) => building.years >= grade.from).color : UNKNOWN);

function styleBy(findBuilding) {
  const style = new Cesium3DTileStyle();
  style.color = { evaluateColor: (feature, result) => Color.clone(colorOf(findBuilding(feature.getProperty('id'))), result) };
  return style;
}

const idsIn = (tile) => Array.from({ length: tile.content.featuresLength }, (_, i) => tile.content.getFeature(i).getProperty('id'));

// 예전 방법: 누른 순간 화면에 있는 건물만 묻고, 칠할 때마다 목록을 처음부터 찾는다.
export async function colorOnce(tileset, visibleTiles) {
  const list = await fetchBuildings(visibleTiles.flatMap(idsIn));
  tileset.style = styleBy((id) => list.find((building) => building.id === id));
  return () => {};
}

// 바꾼 방법: 타일이 처음 보일 때마다 그 안의 건물을 묻고, 답은 번호로 바로 찾게 Map에 넣는다.
export async function colorAlways(tileset) {
  const buildings = new Map();
  const asked = new WeakSet();
  let waiting = [];
  let timer;
  async function ask() {
    const ids = waiting;
    waiting = [];
    timer = undefined;
    for (const building of await fetchBuildings(ids)) buildings.set(building.id, building);
    tileset.makeStyleDirty(); // 답이 왔으니 보이는 건물을 다시 칠한다
  }
  tileset.style = styleBy((id) => buildings.get(id));
  const stop = tileset.tileVisible.addEventListener((tile) => { // 보이는 타일마다 매 프레임 불린다
    if (asked.has(tile)) return;
    asked.add(tile);
    waiting.push(...idsIn(tile));
    if (waiting.length) timer ??= setTimeout(ask, 100); // 타일이 몰려오면 모아서 한 번에 묻는다
  });
  return () => { stop(); clearTimeout(timer); };
}
