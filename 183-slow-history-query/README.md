# 183. Oracle 조회가 느릴 때, WHERE절보다 먼저 본 것

날짜 컬럼을 함수로 감싼 조건과 범위 조건의 실행계획을 비교합니다. 글: [dudurian.tistory.com/183](https://dudurian.tistory.com/183)

가짜 데이터 33만 건을 만들어 PostgreSQL 16.4에서 실행합니다. 글에 나온 18.6초와 0.02초는 실무 Oracle에서 잰 값이라 이 예제로는 나오지 않습니다.

## 실행

Java 21이 필요합니다. DB는 따로 설치하지 않아도 됩니다. 처음 실행할 때 PostgreSQL을 내려받습니다.

```bash
../mvnw -q compile exec:java
```

## 결과

묶음 고객 한 명을 조회한 값입니다. 시간은 PC마다 다릅니다.

| | 바꾸기 전 | 바꾼 뒤 |
| --- | --- | --- |
| 메일 테이블을 읽는 방법 | 33만 줄 전부 | 인덱스로 10줄씩 66번 |
| 읽은 버퍼 | 3,153 | 962 |
| 결과 | 660줄 | 660줄 |

두 SQL은 [`SlowHistoryQuery.java`](src/main/java/example/SlowHistoryQuery.java)의 `BEFORE`와 `AFTER`입니다.
