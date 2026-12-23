# 엑셀 다운로드를 스트리밍으로 바꿔도 메모리가 그대로인 이유

점검 이력 30만 줄을 엑셀로 쓰면서, 읽는 방법 7가지의 메모리를 비교합니다. 쓰는 쪽은 모두 POI의 `SXSSFWorkbook`으로 같습니다.

## 실행

Java 21이 필요합니다. DB는 따로 설치하지 않아도 됩니다. 처음 실행할 때 PostgreSQL을 내려받습니다. 1분쯤 걸리고 메모리는 1GB쯤 비어 있어야 합니다.

```bash
../mvnw -q compile exec:java
```

## 결과

메모리는 절반을 쓴 순간 GC를 돌린 뒤 남아 있는 양입니다. 방법마다 JVM을 새로 띄웁니다.

| 읽는 방법 | 살아 있는 메모리 | 힙 64MB에서 |
| --- | --- | --- |
| 목록을 다 읽고 `stream()` | 117MB | `OutOfMemoryError` |
| 한 줄씩 읽기, fetch size 없음 | 90MB | `OutOfMemoryError` |
| fetch size 1000, 자동 커밋 켬 | 90MB | `OutOfMemoryError` |
| **fetch size 1000, 트랜잭션 안** | **10MB** | **완료** |
| JPA 스트림, fetch size 없음 | 177MB | `OutOfMemoryError` |
| JPA 스트림, fetch size 1000 | 98MB | `OutOfMemoryError` |
| **JPA 스트림, fetch size + `detach`** | **15MB** | **완료** |

방법마다 다른 부분은 [`Export.java`](src/main/java/example/Export.java)에 있습니다.

## 버전

PostgreSQL 16.4 · Apache POI 5.4.1 · Hibernate 6.6.29 · Java 21
