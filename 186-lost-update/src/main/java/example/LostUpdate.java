package example;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;

import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/** 연결 두 개(창 A와 창 B)로 같은 행을 저장해, 먼저 저장한 값이 사라지는 경우와 막히는 경우를 비교한다. */
public class LostUpdate {
    private static final PrintStream OUT = new PrintStream(System.out, true, StandardCharsets.UTF_8);
    private static final String BY_ID = "UPDATE account_settings SET billing_cycle = ? WHERE id = ?";
    private static final String BY_ID_AND_ORIGINAL = BY_ID + " AND billing_cycle = ?";
    private static final String NULL_SAFE = BY_ID + " AND billing_cycle IS NOT DISTINCT FROM ?";

    private final Connection a;
    private final Connection b;

    private LostUpdate(Connection a, Connection b) {
        this.a = a;
        this.b = b;
    }

    public static void main(String[] args) throws Exception {
        try (EmbeddedPostgres postgres = EmbeddedPostgres.builder()
                .setLocaleConfig("locale", "C").setLocaleConfig("encoding", "UTF8").start();
             Connection a = postgres.getPostgresDatabase().getConnection();
             Connection b = postgres.getPostgresDatabase().getConnection()) {
            try (Statement statement = a.createStatement()) {
                statement.execute("CREATE TABLE account_settings (id int PRIMARY KEY, billing_cycle text)");
                statement.execute("INSERT INTO account_settings VALUES (1, '월간'), (2, '월간'), (3, '월간')");
            }
            LostUpdate test = new LostUpdate(a, b);
            test.withoutCondition();
            test.recheckBeforeSaving();
            test.withOriginalValue();
            test.whileOtherSaveIsNotCommitted();
            test.conflictInTheMiddleOfABatch();
            test.originalValueIsNull();
            test.valueChangedAndChangedBack();
        }
    }

    private void withoutCondition() throws SQLException {
        reset();
        report("조건 없이 저장", update(a, BY_ID, "주간", 1), update(b, BY_ID, "분기", 1));
    }

    private void recheckBeforeSaving() throws SQLException {
        reset();
        String readByA = read(1);
        String readByB = read(1);
        // 둘 다 저장 전에 다시 조회하고, 아직 바뀌지 않았다고 판단한다.
        boolean unchangedForA = readByA.equals(read(1));
        boolean unchangedForB = readByB.equals(read(1));
        report("다시 조회해서 확인한 뒤 저장",
                unchangedForA ? update(a, BY_ID, "주간", 1) : 0,
                unchangedForB ? update(b, BY_ID, "분기", 1) : 0);
    }

    private void withOriginalValue() throws SQLException {
        reset();
        report("처음 읽은 값을 조건에 넣음",
                update(a, BY_ID_AND_ORIGINAL, "주간", 1, "월간"), update(b, BY_ID_AND_ORIGINAL, "분기", 1, "월간"));
    }

    private void whileOtherSaveIsNotCommitted() throws Exception {
        reset();
        a.setAutoCommit(false);
        try (ExecutorService executor = Executors.newSingleThreadExecutor()) {
            int savedByA = update(a, BY_ID_AND_ORIGINAL, "주간", 1, "월간");
            Future<Integer> savingByB = executor.submit(() -> update(b, BY_ID_AND_ORIGINAL, "분기", 1, "월간"));
            Thread.sleep(500);
            boolean waiting = !savingByB.isDone();
            a.commit();
            report("A가 커밋하기 전에 B가 저장 (B가 기다림: " + (waiting ? "예" : "아니요") + ")", savedByA, savingByB.get());
        } finally {
            a.setAutoCommit(true);
        }
    }

    private void conflictInTheMiddleOfABatch() throws SQLException {
        reset();
        update(a, BY_ID, "주간", 3);
        b.setAutoCommit(false);
        int saved = 0;
        for (int id = 1; id <= 3; id++) {
            if (update(b, BY_ID_AND_ORIGINAL, "분기", id, "월간") == 0) {
                b.rollback();
                break;
            }
            saved++;
        }
        b.setAutoCommit(true);
        OUT.printf("3건 중 3번째가 이미 바뀜: 앞의 %d건을 되돌림, 마지막 값 = %s, %s, %s%n", saved, read(1), read(2), read(3));
    }

    private void originalValueIsNull() throws SQLException {
        reset();
        update(a, BY_ID, null, 1);
        int equals = update(b, BY_ID_AND_ORIGINAL, "분기", 1, null);
        int nullSafe = update(b, NULL_SAFE, "분기", 1, null);
        OUT.printf("처음 값이 NULL: '='는 %d줄, 'IS NOT DISTINCT FROM'은 %d줄%n", equals, nullSafe);
    }

    private void valueChangedAndChangedBack() throws SQLException {
        reset();
        update(a, BY_ID, "주간", 1);
        update(a, BY_ID, "월간", 1);
        OUT.printf("월간 → 주간 → 월간으로 돌아온 뒤 B가 저장: %d줄 (바뀐 줄 모름)%n",
                update(b, BY_ID_AND_ORIGINAL, "분기", 1, "월간"));
    }

    private void report(String title, int savedByA, int savedByB) throws SQLException {
        OUT.printf("%s: A %d줄, B %d줄, 마지막 값 = %s%n", title, savedByA, savedByB, read(1));
    }

    private void reset() throws SQLException {
        try (Statement statement = a.createStatement()) {
            statement.execute("UPDATE account_settings SET billing_cycle = '월간'");
        }
    }

    private String read(int id) throws SQLException {
        try (PreparedStatement statement = a.prepareStatement("SELECT billing_cycle FROM account_settings WHERE id = ?")) {
            statement.setInt(1, id);
            try (ResultSet result = statement.executeQuery()) {
                result.next();
                return result.getString(1);
            }
        }
    }

    private static int update(Connection connection, String sql, String newValue, int id) throws SQLException {
        return update(connection, sql, newValue, id, null);
    }

    private static int update(Connection connection, String sql, String newValue, int id, String original)
            throws SQLException {
        try (PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setString(1, newValue);
            statement.setInt(2, id);
            if (!sql.equals(BY_ID)) {
                statement.setString(3, original);
            }
            return statement.executeUpdate();
        }
    }
}
