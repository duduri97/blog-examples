# blog-examples

[블로그](https://dudurian.tistory.com/) 글에 쓴 예제 코드입니다. 번호로 시작하는 폴더는 그 번호가 글 번호이고, 나머지는 주제 이름입니다.

| 폴더 | 글 | 내용 |
| --- | --- | --- |
| [183-slow-history-query](183-slow-history-query) | [Oracle 조회가 느릴 때, WHERE절보다 먼저 본 것](https://dudurian.tistory.com/183) | 함수로 감싼 조건과 범위 조건의 실행계획 비교 |
| [186-lost-update](186-lost-update) | [먼저 저장한 값이 뒤늦은 수정에 덮이는 문제](https://dudurian.tistory.com/186) | 연결 두 개로 덮어쓰기를 재현하고 막기 |
| [205-gateway-304-leak](205-gateway-304-leak) | [304 응답 32번에 게이트웨이가 멈췄다](https://dudurian.tistory.com/205) | Spring Cloud Gateway MVC의 연결 누수 재현 |
| [excel-streaming-memory](excel-streaming-memory) | [엑셀 다운로드를 스트리밍으로 바꿔도 메모리가 그대로인 이유](https://dudurian.tistory.com/206) | 엑셀 내보내기에서 DB를 읽는 방법별 메모리 |
| [one-model-two-canvases](one-model-two-canvases) | [3D 모델 하나를 두 화면에 띄우면 한쪽이 비는 이유](https://dudurian.tistory.com/208) | 3D 모델 하나를 두 화면에 띄우는 방법 비교 |
| [capture-before-render](capture-before-render) | [페이지는 다 떴는데 캡처는 비어 있었다](https://dudurian.tistory.com/207) | 캡처를 기다리는 기준별 빈 그림 횟수 |
| [geojson-rooms-3d](geojson-rooms-3d) | [GeoJSON 도면을 3D 방으로 세우기, 가운데 구멍까지](https://dudurian.tistory.com/209) | GeoJSON 도면을 구멍까지 3D로 세우기 |
| [cesium-eye-level](cesium-eye-level) | [Cesium 지도에서 건물 앞에 선 눈높이로 둘러보기](https://dudurian.tistory.com/210) | Cesium에서 사람 눈높이로 둘러보기 |
| [ngraph-default-distance](ngraph-default-distance) | [최단 경로를 달라고 했더니 더 먼 길을 줬다](https://dudurian.tistory.com/211) | 경로 찾기 라이브러리의 기본 거리와 실제 거리 비교 |
| [cesium-polygon-area](cesium-polygon-area) | [지도 면적 측정이 1,000배 작게 나왔다](https://dudurian.tistory.com/213) | Cesium 지도에서 찍은 점으로 땅 넓이 구하기 |
| [glb-size-diet](glb-size-diet) | [146MB 건물 모델을 16MB로 줄이기](https://dudurian.tistory.com/214) | 3D 모델 용량을 단계별로 줄이며 재기 |
| [cesium-tile-coloring](cesium-tile-coloring) | [3D 건물을 조건별로 칠했는데 지도를 옮기면 회색이 됐다](https://dudurian.tistory.com/215) | 3D 건물을 조건별로 칠하고 새로 보이는 건물까지 채우기 |
| [geoserver-layer-switch](geoserver-layer-switch) | [GeoServer 레이어를 껐더니 관리 목록에서도 사라졌다](https://dudurian.tistory.com/217) | GeoServer 레이어 목록을 읽는 두 방법 비교 |
| [cesium-bim-part-center](cesium-bim-part-center) | [BIM 부재마다 표시를 놓았더니 한 점에 모였다](https://dudurian.tistory.com/218) | 3D 건물 부재의 한가운데에 표시 놓기 |

예제는 폴더마다 따로 실행합니다. Java 21이나 Node.js 22.17 이상이 필요하고, 실행 방법은 각 폴더의 README에 있습니다. 데이터는 모두 만들어 낸 값입니다.

## 다른 저장소에 있는 코드

- 월드 만들기([203](https://dudurian.tistory.com/203) · [204](https://dudurian.tistory.com/204)): [duduri97.github.io/world-src](https://github.com/duduri97/duduri97.github.io/tree/main/world-src)

MIT License
