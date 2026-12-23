package example;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;

import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.List;

/** 함수로 감싼 날짜 조건과 범위 조건의 실행계획을 비교한다. 데이터는 모두 만들어 낸 값이다. */
public class SlowHistoryQuery {
    private static final PrintStream OUT = new PrintStream(System.out, true, StandardCharsets.UTF_8);

    /** 고객 5,000명 x 66개월 = 33만 건. 50번째 고객마다 묶음 번호가 있다. */
    private static final List<String> SETUP = List.of(
            "SET max_parallel_workers_per_gather = 0",
            "SET jit = off",
            """
            CREATE TABLE mail_log (
                id bigint PRIMARY KEY, customer_no text NOT NULL, bundle_no text, sent_at text NOT NULL,
                bill_year text, bill_month text, result text)
            """,
            """
            CREATE TABLE bill_history (
                id bigint PRIMARY KEY, customer_no text NOT NULL, bundle_no text, billed_on date NOT NULL)
            """,
            """
            INSERT INTO bill_history
            SELECT row_number() OVER (ORDER BY m, c),
                   'C' || lpad(c::text, 5, '0'),
                   CASE WHEN c % 50 = 0 THEN 'B' || lpad((c / 500)::text, 4, '0') END,
                   (date '2021-01-08' + (m || ' month')::interval)::date
            FROM generate_series(1, 5000) c, generate_series(0, 65) m
            """,
            """
            INSERT INTO mail_log
            SELECT id, customer_no, bundle_no,
                   to_char(billed_on, 'YYYYMMDD') || lpad((substr(customer_no, 2)::int % 24)::text, 2, '0') || '0000',
                   to_char(billed_on, 'YYYY'), to_char(billed_on, 'MM'), 'OK'
            FROM bill_history ORDER BY id
            """,
            "CREATE INDEX mail_customer_idx ON mail_log (customer_no)",
            "CREATE INDEX mail_sent_bundle_idx ON mail_log (sent_at, bundle_no)",
            "CREATE INDEX history_customer_idx ON bill_history (customer_no)",
            "VACUUM ANALYZE mail_log",
            "VACUUM ANALYZE bill_history");

    private static final String BEFORE = """
            SELECT m.id, m.sent_at
            FROM bill_history h
            JOIN mail_log m
              ON SUBSTR(m.sent_at, 1, 8) = TO_CHAR(h.billed_on, 'YYYYMMDD')
             AND m.bundle_no = h.bundle_no
            WHERE h.customer_no = '%s'
            """;

    private static final String AFTER = """
            SELECT m.id, m.sent_at
            FROM bill_history h
            JOIN mail_log m
              ON m.sent_at >= TO_CHAR(h.billed_on,     'YYYYMMDD')
             AND m.sent_at <  TO_CHAR(h.billed_on + 1, 'YYYYMMDD')
             AND m.bundle_no = h.bundle_no
            WHERE h.customer_no = '%s'
              AND h.bundle_no IS NOT NULL
            """;

    public static void main(String[] args) throws Exception {
        try (EmbeddedPostgres postgres = EmbeddedPostgres.builder()
                .setLocaleConfig("locale", "C").setLocaleConfig("encoding", "UTF8").start();
             Connection connection = postgres.getPostgresDatabase().getConnection();
             Statement statement = connection.createStatement()) {
            for (String sql : SETUP) {
                statement.execute(sql);
            }
            compare(statement, "묶음 고객", "C01050");
            compare(statement, "묶음이 아닌 고객", "C00007");
        }
    }

    private static void compare(Statement statement, String title, String customerNo) throws SQLException {
        String before = BEFORE.formatted(customerNo);
        String after = AFTER.formatted(customerNo);
        OUT.printf("%n===== %s %s%n", title, customerNo);
        explain(statement, "바꾸기 전", before);
        explain(statement, "바꾼 뒤", after);
        OUT.printf("%n두 결과의 차이: %d줄%n", count(statement, """
                (SELECT * FROM (%1$s) a EXCEPT ALL SELECT * FROM (%2$s) b)
                UNION ALL
                (SELECT * FROM (%2$s) c EXCEPT ALL SELECT * FROM (%1$s) d)
                """.formatted(before, after)));
    }

    private static void explain(Statement statement, String title, String sql) throws SQLException {
        // 처음 한 번은 디스크에서 읽을 수 있어 결과에서 뺀다.
        int rows = count(statement, sql);
        OUT.printf("%n--- %s (%d줄)%n", title, rows);
        try (ResultSet plan = statement.executeQuery("EXPLAIN (ANALYZE, BUFFERS, COSTS OFF) " + sql)) {
            while (plan.next()) {
                OUT.println(plan.getString(1));
            }
        }
    }

    private static int count(Statement statement, String sql) throws SQLException {
        try (ResultSet result = statement.executeQuery("SELECT count(*) FROM (" + sql + ") q")) {
            result.next();
            return result.getInt(1);
        }
    }
}
