package example;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import org.eclipse.jetty.ee11.webapp.WebAppContext;
import org.eclipse.jetty.server.Server;
import org.eclipse.jetty.server.ServerConnector;

/** 빈 데이터 폴더로 GeoServer를 이 PC 안에서만 띄운다. */
final class GeoServer implements AutoCloseable {
    private final Server server = new Server();
    final String url;
    final Path data = Path.of("target", "data").toAbsolutePath();

    GeoServer() throws Exception {
        if (Files.exists(data)) {
            try (var files = Files.walk(data)) {
                for (Path p : files.sorted(Comparator.reverseOrder()).toList()) Files.delete(p);
            }
        }
        Files.createDirectories(data);
        System.setProperty("GEOSERVER_DATA_DIR", data.toString());
        System.setProperty("java.awt.headless", "true");

        var connector = new ServerConnector(server);
        connector.setHost("127.0.0.1");
        connector.setPort(0);
        server.addConnector(connector);

        var app = new WebAppContext();
        app.setContextPath("/geoserver");
        app.setWar(Path.of("target", "geoserver.war").toAbsolutePath().toString());
        app.setTempDirectory(Path.of("target", "webapp").toFile());
        app.setThrowUnavailableOnStartupException(true);
        server.setHandler(app);
        server.start();
        url = "http://127.0.0.1:" + connector.getLocalPort() + "/geoserver";
    }

    @Override
    public void close() throws Exception {
        server.stop();
    }
}
