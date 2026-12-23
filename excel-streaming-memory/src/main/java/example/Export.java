package example;

import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.streaming.SXSSFWorkbook;
import org.hibernate.Session;
import org.hibernate.SessionFactory;
import org.hibernate.cfg.Configuration;

import java.io.OutputStream;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;

/** 한 가지 방법으로 엑셀을 만들고, 절반을 썼을 때 살아 있는 메모리를 출력한다. 방법마다 JVM을 따로 띄운다. */
public class Export {
    private static final String SQL = "SELECT id, building, address, grade, memo FROM inspection ORDER BY id";
    private static final int FETCH = 1000;

    private final SXSSFWorkbook workbook = new SXSSFWorkbook(100); // 최근 100줄만 메모리에 둔다
    private final Sheet sheet = workbook.createSheet("점검 이력");
    private final int half;
    private int count;
    private long liveMb;

    private Export(int rows) {
        this.half = rows / 2;
    }

    public static void main(String[] args) throws Exception {
        String way = args[0];
        String url = args[1];
        Export export = new Export(Integer.parseInt(args[2]));
        long from = System.nanoTime();
        switch (way) {
            case "list" -> export.list(url);
            case "no-fetch-size" -> export.jdbc(url, 0, false);
            case "auto-commit" -> export.jdbc(url, FETCH, true);
            case "fetch-size" -> export.jdbc(url, FETCH, false);
            case "jpa" -> export.jpa(url, 0, false);
            case "jpa-fetch-size" -> export.jpa(url, FETCH, false);
            case "jpa-detach" -> export.jpa(url, FETCH, true);
            default -> throw new IllegalArgumentException(way);
        }
        export.workbook.write(OutputStream.nullOutputStream());
        export.workbook.close();
        System.out.printf("RESULT %d %d %d%n", export.count, export.liveMb, (System.nanoTime() - from) / 1_000_000);
    }

    /** 목록을 다 읽은 뒤 stream()을 부른다. 이름만 스트림이다. */
    private void list(String url) throws Exception {
        List<Inspection> all = new ArrayList<>();
        try (Connection db = DriverManager.getConnection(url);
             Statement statement = db.createStatement();
             ResultSet rs = statement.executeQuery(SQL)) {
            while (rs.next()) all.add(read(rs));
        }
        all.stream().forEach(this::write);
    }

    private void jdbc(String url, int fetchSize, boolean autoCommit) throws Exception {
        try (Connection db = DriverManager.getConnection(url)) {
            db.setAutoCommit(autoCommit);
            try (Statement statement = db.createStatement()) {
                statement.setFetchSize(fetchSize);
                try (ResultSet rs = statement.executeQuery(SQL)) {
                    while (rs.next()) write(read(rs));
                }
            }
        }
    }

    /** Spring Data JPA의 Stream 반환 메서드가 안에서 하는 일과 같은 getResultStream()을 쓴다. */
    private void jpa(String url, int fetchSize, boolean detach) {
        Configuration config = new Configuration().addAnnotatedClass(Inspection.class)
                .setProperty("hibernate.connection.url", url);
        try (SessionFactory factory = config.buildSessionFactory(); Session session = factory.openSession()) {
            session.setDefaultReadOnly(true); // @Transactional(readOnly = true)일 때 스프링이 하는 설정
            session.beginTransaction();
            var query = session.createQuery("FROM Inspection ORDER BY id", Inspection.class);
            if (fetchSize > 0) query.setFetchSize(fetchSize);
            try (Stream<Inspection> stream = query.getResultStream()) {
                stream.forEach(row -> {
                    write(row);
                    if (detach) session.detach(row); // 다 쓴 줄은 영속성 컨텍스트에서 뺀다
                });
            }
            session.getTransaction().commit();
        }
    }

    private static Inspection read(ResultSet rs) throws Exception {
        return new Inspection(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5));
    }

    private void write(Inspection item) {
        Row row = sheet.createRow(count++);
        row.createCell(0).setCellValue(item.id);
        row.createCell(1).setCellValue(item.building);
        row.createCell(2).setCellValue(item.address);
        row.createCell(3).setCellValue(item.grade);
        row.createCell(4).setCellValue(item.memo);
        if (count == half) {
            System.gc();
            Runtime runtime = Runtime.getRuntime();
            liveMb = (runtime.totalMemory() - runtime.freeMemory()) / (1024 * 1024);
        }
    }
}
