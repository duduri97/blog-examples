# 205. 304 응답 32번에 게이트웨이가 멈췄다

Spring Cloud Gateway Server MVC가 `304 Not Modified`를 만들 때 타일 서버(업스트림) 연결을 풀에 돌려주지 않는 현상을 재현하고, 고친 뒤와 비교하는 작은 예제입니다.

- 원인과 해결 과정: [304 응답 32번에 게이트웨이가 멈췄다](https://dudurian.tistory.com/205)
- 공식 저장소의 같은 문제: [spring-cloud-gateway 이슈 4259](https://github.com/spring-cloud/spring-cloud-gateway/issues/4259)

## 결과

연결 풀 32개, 같은 요청을 40번씩 차례로 보낸 값입니다. 한 PC에서 쟀습니다.

| 번호 | 조건 | 응답 40번 | 쓰는 중인 연결 |
| --- | --- | --- | --- |
| 1 | 일반 요청 | 200 × 40 | 0 |
| 2 | **조건부 요청** | **304 × 32, 500 × 8** | **32** |
| 3 | 조건부 + 유휴 연결 정리 | 304 × 32, 500 × 8 | 32 |
| 4 | 조건부, 업스트림이 직접 304로 답함 | 304 × 40 | 0 |
| 5 | **조건부 + 응답 헤더 제거(수정)** | **200 × 40** | **0** |
| 6 | `ETag`로 조건부 요청 | 304 × 32, 500 × 8 | 32 |
| 7 | `ETag` 조건부 + 응답 헤더 제거(수정) | 200 × 40 | 0 |

수정은 [`GatewayApplication.java`](src/main/java/example/GatewayApplication.java)의 `removeResponseHeader` 두 줄입니다.

## 실행

Java 21과 Python 3이 필요합니다. 이 폴더에서 실행합니다. Windows에서 확인했습니다(`measure.py`가 `CLOSE_WAIT`를 Windows `netstat` 형식으로 셉니다).

```bash
../mvnw -B package
javac -d target/upstream upstream/TileServer.java
python measure.py          # 7가지 조건을 동시에, 약 1분
python measure.py 2 5      # 고치기 전과 후만
```

직접 띄워 보려면:

```bash
java -cp target/upstream TileServer 18082
java -jar target/gateway-304-leak-1.0.0.jar                                  # 고치기 전
java -jar target/gateway-304-leak-1.0.0.jar --demo.strip-validators=true     # 고친 뒤
```

`http://localhost:18081/pool`에서 쓰는 중인 연결(`leased`) 수를 볼 수 있습니다.

## 버전

Spring Boot 3.5.16 · Spring Cloud 2025.0.2(Gateway Server MVC 4.3.4) · Apache HttpClient 5.5.2 · Java 21
