# blog-examples

[블로그](https://dudurian.tistory.com/) 글에 쓴 예제 코드입니다. 번호로 시작하는 폴더는 그 번호가 글 번호이고, 나머지는 주제 이름입니다.

| 폴더 | 글 | 내용 |
| --- | --- | --- |
| [183-slow-history-query](183-slow-history-query) | [Oracle 조회가 느릴 때, WHERE절보다 먼저 본 것](https://dudurian.tistory.com/183) | 함수로 감싼 조건과 범위 조건의 실행계획 비교 |
| [186-lost-update](186-lost-update) | [먼저 저장한 값이 뒤늦은 수정에 덮이는 문제](https://dudurian.tistory.com/186) | 연결 두 개로 덮어쓰기를 재현하고 막기 |
| [205-gateway-304-leak](205-gateway-304-leak) | [304 응답 32번에 게이트웨이가 멈췄다](https://dudurian.tistory.com/205) | Spring Cloud Gateway MVC의 연결 누수 재현 |
| [excel-streaming-memory](excel-streaming-memory) | 준비 중 | 엑셀 내보내기에서 DB를 읽는 방법별 메모리 |
| [one-model-two-canvases](one-model-two-canvases) | 준비 중 | 3D 모델 하나를 두 화면에 띄우는 방법 비교 |
| [capture-before-render](capture-before-render) | 준비 중 | 캡처를 기다리는 기준별 빈 그림 횟수 |
| [geojson-rooms-3d](geojson-rooms-3d) | 준비 중 | GeoJSON 도면을 구멍까지 3D로 세우기 |
| [cesium-eye-level](cesium-eye-level) | 준비 중 | Cesium에서 사람 눈높이로 둘러보기 |

예제는 폴더마다 따로 실행합니다. Java 21이나 Node.js 22.17 이상이 필요하고, 실행 방법은 각 폴더의 README에 있습니다. 데이터는 모두 만들어 낸 값입니다.

## 다른 저장소에 있는 코드

- 월드 만들기([203](https://dudurian.tistory.com/203) · [204](https://dudurian.tistory.com/204)): [duduri97.github.io/world-src](https://github.com/duduri97/duduri97.github.io/tree/main/world-src)

MIT License
