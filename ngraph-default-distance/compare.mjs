// ngraph.path에 거리 함수를 넘기지 않으면 어떤 길이 나오는지 비교한다. 지도는 모두 만들어 낸 값이다.
import createGraph from 'ngraph.graph';
import pathModule from 'ngraph.path';

const { aStar } = pathModule;
const length = (from, to, link) => link.data.length;
const straight = (from, to) => Math.hypot(from.data.x - to.data.x, from.data.y - to.data.y);

/** 찾은 길의 실제 길이. find()는 도착지부터 출발지 순서로 돌려준다. */
const totalLength = (graph, path) =>
  path.slice(1).reduce((sum, node, i) => sum + graph.getLink(node.id, path[i].id).data.length, 0);

const connect = (graph, a, b, meters) => {
  graph.addLink(a, b, { length: meters });
  graph.addLink(b, a, { length: meters });
};

function smallMap() {
  const graph = createGraph();
  connect(graph, '출발', '긴 복도', 50);
  connect(graph, '긴 복도', '출구', 50);
  connect(graph, '출발', '방 1', 10);
  connect(graph, '방 1', '방 2', 10);
  connect(graph, '방 2', '출구', 10);
  return graph;
}

/** 같은 씨앗이면 늘 같은 지도가 나온다. */
function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 500m x 500m에 지점 1,000개를 뿌리고 35m 안의 지점끼리 잇는다. */
function randomMap(next, count = 1000, size = 500, reach = 35) {
  const graph = createGraph();
  const points = Array.from({ length: count }, (_, id) => ({ id, x: next() * size, y: next() * size }));
  for (const p of points) graph.addNode(p.id, { x: p.x, y: p.y });
  for (const a of points) {
    for (const b of points) {
      const meters = Math.hypot(a.x - b.x, a.y - b.y);
      if (a.id < b.id && meters <= reach) connect(graph, a.id, b.id, meters);
    }
  }
  return graph;
}

/** 라이브러리와 따로 짠 정답. 가장 가까운 지점부터 하나씩 확정한다. */
function shortest(graph, start) {
  const best = new Map([[start, 0]]);
  const done = new Set();
  for (;;) {
    let current;
    for (const [id, d] of best) if (!done.has(id) && (current === undefined || d < best.get(current))) current = id;
    if (current === undefined) return best;
    done.add(current);
    graph.forEachLinkedNode(current, (node, link) => {
      const d = best.get(current) + link.data.length;
      if (d < (best.get(node.id) ?? Infinity)) best.set(node.id, d);
    }, true);
  }
}

const small = smallMap();
console.log('[작은 지도]');
for (const [name, options] of [['기본 설정', undefined], ['거리 지정', { distance: length }]]) {
  const path = aStar(small, options).find('출발', '출구');
  console.log(`  ${name}: ${path.map((n) => n.id).reverse().join(' → ')} = ${totalLength(small, path)}m`);
}

// 방향도 기본값은 무시한다. A에서 B로만 가는 구간을 거꾸로 찾아 본다.
const oneWay = createGraph();
oneWay.addLink('A', 'B', { length: 10 });
console.log('[A → B 한쪽 길에서 B → A 찾기]');
for (const [name, options] of [['기본 설정', { distance: length }], ['oriented: true', { distance: length, oriented: true }]]) {
  console.log(`  ${name}: ${aStar(oneWay, options).find('B', 'A').length ? '길이 나옴' : '길 없음'}`);
}

const next = random(20261223);
const graph = randomMap(next);
const finders = {
  '기본 설정': aStar(graph),
  '거리 지정': aStar(graph, { distance: length }),
  '거리 + 직선거리 예상': aStar(graph, { distance: length, heuristic: straight }),
};
const stats = Object.fromEntries(Object.keys(finders).map((k) => [k, { longer: 0, extra: 0, worst: 0, ms: 0 }]));
let pairs = 0;
for (let s = 0; s < 50; s++) {
  const start = Math.floor(next() * 1000);
  const answer = shortest(graph, start);
  for (let e = 0; e < 20; e++) {
    const end = Math.floor(next() * 1000);
    if (end === start || !answer.has(end)) continue;
    pairs++;
    for (const [name, finder] of Object.entries(finders)) {
      const from = performance.now();
      const path = finder.find(start, end);
      stats[name].ms += performance.now() - from;
      const ratio = totalLength(graph, path) / answer.get(end) - 1;
      if (ratio > 1e-9) stats[name].longer++;
      stats[name].extra += ratio;
      stats[name].worst = Math.max(stats[name].worst, ratio);
    }
  }
}
console.log(`[무작위 지도] 지점 ${graph.getNodesCount()}개, 출발·도착 ${pairs}쌍. 정답은 따로 짠 다익스트라`);
for (const [name, s] of Object.entries(stats)) {
  console.log(`  ${name}: 더 먼 길 ${s.longer}쌍 (${((s.longer / pairs) * 100).toFixed(1)}%), 평균 +${((s.extra / pairs) * 100).toFixed(1)}%, 최대 +${(s.worst * 100).toFixed(1)}%, 한 번에 ${(s.ms / pairs).toFixed(2)}ms`);
}
