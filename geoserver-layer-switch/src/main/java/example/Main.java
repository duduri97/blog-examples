package example;

import example.Layers.Layer;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/** 레이어를 하나 끈 뒤, 목록을 읽는 두 방법에 무엇이 보이는지 비교한다. */
public class Main {
    static final PrintStream out = System.out;
    static final String STORE = "places";
    static final List<String> NAMES = List.of("schools", "parks", "libraries", "stations", "hospitals");

    public static void main(String[] args) throws Exception {
        var log = new PrintStream("target/geoserver.log", StandardCharsets.UTF_8); // GeoServer 로그는 파일로 보낸다
        System.setOut(log);
        System.setErr(log);
        long start = System.nanoTime();
        try (var geoserver = new GeoServer()) {
            var layers = new Layers(geoserver.url, "demo", STORE, "admin", "geoserver");
            out.printf("GeoServer 준비: %.0f초%n%n", (System.nanoTime() - start) / 1e9);
            createStore(geoserver, layers);
            out.println("레이어가 없을 때 응답: " + layers.get("/rest/workspaces/demo/datastores/" + STORE + "/featuretypes.json").body());
            out.println("읽은 목록: " + layers.fromRest() + "\n");

            for (String name : NAMES) publish(geoserver, layers, name);
            show("모두 켬", layers);

            var before = layers.detail("parks");
            layers.setEnabled("parks", false);
            show("parks를 끔", layers);
            var after = layers.detail("parks");
            out.println("바뀐 설정: " + before.properties().stream().map(Map.Entry::getKey).filter(key -> !before.get(key).equals(after.get(key))).toList() + "\n");

            layers.setEnabled("parks", true);
            show("parks를 다시 켬", layers);

            String parks = "/rest/workspaces/demo/datastores/" + STORE + "/featuretypes/parks.json";
            layers.put(parks, "{\"featureType\":{\"advertised\":false}}");
            show("parks를 켜 둔 채 목록에서만 숨김", layers);
            layers.put(parks, "{\"featureType\":{\"advertised\":true}}");

            layers.put("/rest/workspaces/demo/datastores/" + STORE + ".json", "{\"dataStore\":{\"enabled\":false}}");
            show("저장소를 끔", layers);
            layers.put("/rest/workspaces/demo/datastores/" + STORE + ".json", "{\"dataStore\":{\"enabled\":true}}");

            for (int i = 1; i <= 95; i++) publish(geoserver, layers, "extra" + i);
            out.println("레이어 " + layers.names().size() + "개 목록을 읽는 시간(10번 중앙값)");
            time("공개 목록 한 번", layers::fromCapabilities);
            time("관리용 목록 + 하나씩", layers::fromRest);
            time("관리용 목록 + 8개씩", layers::fromRestParallel);
        } catch (Exception e) {
            e.printStackTrace(out);
            System.exit(1);
        }
        System.exit(0);
    }

    static void createStore(GeoServer geoserver, Layers layers) throws Exception {
        Files.createDirectories(geoserver.data.resolve(STORE));
        layers.post("/rest/workspaces", "{\"workspace\":{\"name\":\"demo\"}}");
        layers.post("/rest/workspaces/demo/datastores", """
            {"dataStore":{"name":"%s","type":"Properties","connectionParameters":{"entry":[
              {"@key":"directory","$":"file:%s"},{"@key":"namespace","$":"http://demo"}]}}}""".formatted(STORE, STORE));
    }

    /** 점 하나짜리 파일을 만들고 레이어로 등록한다. */
    static void publish(GeoServer geoserver, Layers layers, String name) throws Exception {
        Files.writeString(geoserver.data.resolve(STORE).resolve(name + ".properties"),
            "_=name:String,geom:Point:srid=4326\n" + name + ".1=" + name + "|POINT(127.0 37.5)\n" + name + ".2=" + name + "|POINT(127.1 37.6)\n");
        layers.post("/rest/workspaces/demo/datastores/" + STORE + "/featuretypes", "{\"featureType\":{\"name\":\"" + name + "\"}}");
    }

    static void show(String title, Layers layers) throws Exception {
        var map = layers.look("/demo/wms?service=WMS&version=1.1.1&request=GetMap&layers=parks&styles=&bbox=126.9,37.4,127.2,37.7&width=64&height=64&srs=EPSG:4326&format=image/png");
        out.println("[" + title + "]");
        out.println("  공개 목록:   " + Layers.names(layers.fromCapabilities()));
        out.println("  관리용 목록: " + layers.fromRest().stream().map(l -> l.name() + (l.enabled() ? "(켬)" : "(끔)")).sorted().collect(Collectors.joining(", ")));
        out.println("  저장소:      " + (layers.storeEnabled() ? "켬" : "끔"));
        out.println("  parks 그림:  " + (map.headers().firstValue("Content-Type").orElse("").startsWith("image/") ? "나옴" : "오류"));
        out.println();
    }

    interface Read { List<Layer> run() throws Exception; }

    static void time(String title, Read read) throws Exception {
        for (int i = 0; i < 5; i++) read.run();
        var times = new ArrayList<Double>();
        int size = 0;
        for (int i = 0; i < 10; i++) {
            long t = System.nanoTime();
            size = read.run().size();
            times.add((System.nanoTime() - t) / 1e6);
        }
        times.sort(null);
        out.printf("  %s: %d개, %.0fms%n", title, size, times.get(5));
    }
}
