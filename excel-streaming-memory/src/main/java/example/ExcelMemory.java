package example;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;

import java.io.File;
import java.io.PrintStream;
import java.net.URL;
import java.net.URLClassLoader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Scanner;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Stream;

/** 엑셀 내보내기 방법 7가지의 메모리를 비교한다. 데이터는 모두 만들어 낸 값이다. */
public class ExcelMemory {
    private static final PrintStream OUT = new PrintStream(System.out, true, StandardCharsets.UTF_8);
    private static final int ROWS = 300_000;
    /** 메모리가 모자라 멈춘 방법은 SXSSF 임시 파일을 남긴다. 한곳에 모아 끝나면 지운다. */
    private static final Path TEMP = Path.of("target", "poi-temp").toAbsolutePath();

    private static final String TABLE = """
            CREATE TABLE inspection AS
            SELECT i::bigint AS id,
                   '건물 ' || i AS building,
                   '가상시 예시구 샘플로 ' || (i % 900 + 1) || '번길 ' || (i % 70 + 1) AS address,
                   (ARRAY['A','B','C','D'])[i % 4 + 1] AS grade,
                   '점검 메모 ' || md5(i::text) AS memo
            FROM generate_series(1, ROWS) i
            """.replace("ROWS", String.valueOf(ROWS));

    public static void main(String[] args) throws Exception {
        Map<String, String> ways = new LinkedHashMap<>();
        ways.put("list", "목록을 다 읽고 stream()");
        ways.put("no-fetch-size", "한 줄씩 읽기, fetch size 없음");
        ways.put("auto-commit", "fetch size 1000, 자동 커밋 켬");
        ways.put("fetch-size", "fetch size 1000, 트랜잭션 안");
        ways.put("jpa", "JPA 스트림, fetch size 없음");
        ways.put("jpa-fetch-size", "JPA 스트림, fetch size 1000");
        ways.put("jpa-detach", "JPA 스트림, fetch size + detach");

        Files.createDirectories(TEMP);
        try (EmbeddedPostgres pg = EmbeddedPostgres.start()) {
            try (Connection db = pg.getPostgresDatabase().getConnection(); Statement statement = db.createStatement()) {
                statement.execute(TABLE);
                statement.execute("ALTER TABLE inspection ADD PRIMARY KEY (id)");
                statement.execute("VACUUM ANALYZE inspection");
            }
            String url = pg.getJdbcUrl("postgres", "postgres");
            OUT.printf("%,d줄, 모두 SXSSF로 쓴다. 살아 있는 메모리는 절반을 쓴 순간 GC 뒤에 잰 값%n", ROWS);
            Map<String, String[]> roomy = new LinkedHashMap<>();
            for (String way : ways.keySet()) roomy.put(way, run(way, url, "1g")); // 시간도 재므로 하나씩
            Map<String, CompletableFuture<String[]>> tight = new LinkedHashMap<>();
            for (String way : ways.keySet()) tight.put(way, CompletableFuture.supplyAsync(() -> run(way, url, "64m")));
            for (var way : ways.entrySet()) {
                String[] result = roomy.get(way.getKey());
                String[] small = tight.get(way.getKey()).join();
                OUT.printf("  %s: %sMB, %sms, 힙 64MB에서 %s%n", way.getValue(), result[2], result[3],
                        small == null ? "OutOfMemoryError" : "완료(" + small[1] + "줄)");
            }
        } finally {
            try (Stream<Path> files = Files.walk(TEMP)) {
                for (Path file : files.sorted(Comparator.reverseOrder()).toList()) Files.deleteIfExists(file);
            }
        }
    }

    /** 결과 줄을 돌려준다. 메모리가 모자라 죽으면 null이다. */
    private static String[] run(String way, String url, String heap) {
        try {
            return runProcess(way, url, heap);
        } catch (Exception e) {
            throw new IllegalStateException(way, e);
        }
    }

    private static String[] runProcess(String way, String url, String heap) throws Exception {
        Process process = new ProcessBuilder(List.of(
                Path.of(System.getProperty("java.home"), "bin", "java").toString(), "-Xmx" + heap, "-Djava.io.tmpdir=" + TEMP,
                "-cp", classpath(),
                "example.Export", way, url, String.valueOf(ROWS))).redirectErrorStream(true).start();
        String output;
        try (Scanner scanner = new Scanner(process.getInputStream(), StandardCharsets.UTF_8).useDelimiter("\\A")) {
            output = scanner.hasNext() ? scanner.next() : "";
        }
        process.waitFor();
        for (String line : output.lines().toList()) if (line.startsWith("RESULT")) return line.split(" ");
        if (output.contains("OutOfMemoryError")) return null;
        throw new IllegalStateException(way + " 실패:\n" + output);
    }

    /** exec:java로 실행하면 클래스 경로가 시스템 속성이 아니라 클래스로더에 들어 있다. */
    private static String classpath() throws Exception {
        if (!(ExcelMemory.class.getClassLoader() instanceof URLClassLoader loader)) return System.getProperty("java.class.path");
        List<String> paths = new ArrayList<>();
        for (URL url : loader.getURLs()) paths.add(Path.of(url.toURI()).toString());
        return String.join(File.pathSeparator, paths);
    }
}
