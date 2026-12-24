// 가상 2층 건물의 부재 목록. 좌표는 (동, 북, 위) 미터이고, 상자는 [작은 꼭짓점, 큰 꼭짓점]이다.
// origin은 BIM에서 흔히 쓰는 부재 원점이다. 벽은 시작점, 문과 창은 아래 모서리, 바닥은 층의 원점에 둔다.
const HEIGHT = 3.2;
const T = 0.2; // 벽 두께

// ㄷ자 건물의 바깥선과 안마당 선: [시작점, 끝점]
const WALLS = [
  [[0, 0], [24, 0]], [[24, 0], [24, 5]], [[24, 5], [6, 5]], [[6, 5], [6, 11]],
  [[6, 11], [24, 11]], [[24, 11], [24, 16]], [[24, 16], [0, 16]], [[0, 16], [0, 0]],
];

const box = (a, b) => [a.map((v, i) => Math.min(v, b[i])), a.map((v, i) => Math.max(v, b[i]))];

export const parts = [];
for (const storey of [1, 2]) {
  const base = (storey - 1) * HEIGHT;
  const add = (type, n, origin, pieces) => parts.push({ id: `${storey}F-${type}-${n}`, type, storey, origin, pieces });

  // 바닥: 한 부재지만 가운데가 비어 있다
  add('바닥', 1, [0, 0, base], [{
    color: [0.75, 0.78, 0.82],
    boxes: [box([0, 0, base - 0.2], [24, 5, base]), box([0, 5, base - 0.2], [6, 11, base]), box([0, 11, base - 0.2], [24, 16, base])],
  }]);

  WALLS.forEach(([from, to], n) => {
    const along = from[0] === to[0] ? 1 : 0; // 벽이 뻗은 축
    const sign = Math.sign(to[along] - from[along]);
    const point = (distance, side, up) => {
      const p = [...from, base + up];
      p[along] += sign * distance;
      p[1 - along] += side;
      return p;
    };
    add('벽', n + 1, [...from, base], [{ color: [0.93, 0.91, 0.87], boxes: [box(point(0, -T / 2, 0), point(Math.abs(to[along] - from[along]), T / 2, HEIGHT - 0.2))] }]);

    // 문: 문짝과 유리, 조각이 둘이다
    add('문', n + 1, point(1, 0, 0), [
      { color: [0.45, 0.3, 0.2], boxes: [box(point(1, -0.14, 0), point(1.7, 0.14, 2.1))] },
      { color: [0.55, 0.8, 0.95], boxes: [box(point(1.7, -0.14, 0), point(2.8, 0.14, 2.1))] },
    ]);
    add('창', n + 1, point(3.4, 0, 1), [
      { color: [0.3, 0.33, 0.38], boxes: [box(point(3.4, -0.13, 1), point(4.6, 0.13, 1.1))] },
      { color: [0.55, 0.8, 0.95], boxes: [box(point(3.4, -0.12, 1.1), point(4.6, 0.12, 2.2))] },
    ]);
  });

  [[3, 2.5], [12, 2.5], [21, 2.5], [3, 8], [3, 13.5], [12, 13.5], [21, 13.5]].forEach(([e, n], i) => {
    add('조명', i + 1, [e, n, base + 2.9], [{ color: [1, 0.85, 0.35], boxes: [box([e - 0.6, n - 0.15, base + 2.8], [e + 0.6, n + 0.15, base + 2.9])] }]);
  });
}

const all = (part) => part.pieces.flatMap((piece) => piece.boxes);
const distanceToBox = (p, [min, max]) => Math.hypot(...p.map((v, i) => Math.max(min[i] - v, 0, v - max[i])));

/** 부재를 감싸는 상자의 한가운데 */
export const boxCenter = (part) => [0, 1, 2].map((i) => (Math.min(...all(part).map((b) => b[0][i])) + Math.max(...all(part).map((b) => b[1][i]))) / 2);
/** 점에서 부재까지의 거리. 안에 있으면 0 */
export const distanceToPart = (part, p) => Math.min(...all(part).map((b) => distanceToBox(p, b)));
