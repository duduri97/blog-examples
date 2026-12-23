import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

/** 흉내 낸 타일 서버. /tiles/always200 은 조건부 요청에도 늘 200, /tiles/etag 는 ETag도 붙이고, /tiles/real304 는 304로 답한다. */
public class TileServer {
    static final String LAST_MODIFIED = "Tue, 01 Dec 2026 00:00:00 GMT";
    static final Set<Integer> PORTS = ConcurrentHashMap.newKeySet();
    static final AtomicInteger REQUESTS = new AtomicInteger();

    public static void main(String[] args) throws IOException {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", Integer.parseInt(args[0])), 100);
        server.setExecutor(Executors.newCachedThreadPool());
        server.createContext("/tiles/always200", e -> reply(e, false));
        server.createContext("/tiles/real304", e -> reply(e, true));
        server.createContext("/tiles/etag", e -> {
            e.getResponseHeaders().set("ETag", "\"v1\"");
            reply(e, false);
        });
        server.createContext("/stats", e -> {
            byte[] b = ("{\"requests\":" + REQUESTS + ",\"connections\":" + PORTS.size() + "}").getBytes();
            e.sendResponseHeaders(200, b.length);
            e.getResponseBody().write(b);
            e.close();
        });
        server.start();
        System.out.println("tile server ready");
    }

    static void reply(HttpExchange e, boolean honorCondition) throws IOException {
        REQUESTS.incrementAndGet();
        PORTS.add(e.getRemoteAddress().getPort());
        e.getResponseHeaders().set("Last-Modified", LAST_MODIFIED);
        e.getResponseHeaders().set("Content-Type", "application/octet-stream");
        String since = e.getRequestHeaders().getFirst("If-Modified-Since");
        if (honorCondition && LAST_MODIFIED.equals(since)) {
            e.sendResponseHeaders(304, -1);
        } else {
            byte[] tile = new byte[20_000];
            e.sendResponseHeaders(200, tile.length);
            e.getResponseBody().write(tile);
        }
        e.close();
    }
}
