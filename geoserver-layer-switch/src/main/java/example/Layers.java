package example;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.ByteArrayInputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.TreeSet;
import java.util.concurrent.Executors;
import java.util.stream.StreamSupport;
import javax.xml.parsers.DocumentBuilderFactory;
import org.w3c.dom.Element;

/** 레이어 목록을 읽고 켜고 끄는 관리 화면의 서버 쪽 코드 */
final class Layers {
    record Layer(String name, boolean enabled) {}

    private static final ObjectMapper JSON = new ObjectMapper();
    private final HttpClient http = HttpClient.newHttpClient();
    private final String base;
    private final String workspace;
    private final String store;
    private final String auth;

    Layers(String base, String workspace, String store, String user, String password) {
        this.base = base;
        this.workspace = workspace;
        this.store = store;
        this.auth = "Basic " + Base64.getEncoder().encodeToString((user + ":" + password).getBytes(StandardCharsets.UTF_8));
    }

    /** 방법 1: 지도에 공개된 목록을 읽는다. 꺼진 레이어는 여기에 없다. */
    List<Layer> fromCapabilities() throws Exception {
        String xml = get("/" + workspace + "/wms?service=WMS&version=1.1.1&request=GetCapabilities").body();
        var factory = DocumentBuilderFactory.newInstance();
        factory.setFeature("http://apache.org/xml/features/nonvalidating/load-external-dtd", false);
        var nodes = factory.newDocumentBuilder().parse(new ByteArrayInputStream(xml.getBytes(StandardCharsets.UTF_8))).getElementsByTagName("Layer");
        var layers = new ArrayList<Layer>();
        for (int i = 0; i < nodes.getLength(); i++) {
            var layer = (Element) nodes.item(i);
            if (!layer.hasAttribute("queryable")) continue; // 레이어를 묶는 바깥 요소
            layers.add(new Layer(layer.getElementsByTagName("Name").item(0).getTextContent(), true));
        }
        return layers;
    }

    /** 방법 2: 관리용 목록을 읽고, 하나씩 켜짐 상태를 묻는다. */
    List<Layer> fromRest() throws Exception {
        var layers = new ArrayList<Layer>();
        for (String name : names()) layers.add(new Layer(name, enabled(name)));
        return layers;
    }

    /** 방법 2와 같지만 한 번에 8개씩 묻는다. */
    List<Layer> fromRestParallel() throws Exception {
        try (var pool = Executors.newFixedThreadPool(8)) {
            var jobs = names().stream().map(name -> pool.submit(() -> new Layer(name, enabled(name)))).toList();
            var layers = new ArrayList<Layer>();
            for (var job : jobs) layers.add(job.get());
            return layers;
        }
    }

    List<String> names() throws Exception {
        JsonNode types = JSON.readTree(get(featureTypes() + ".json").body()).path("featureTypes");
        // 레이어가 하나도 없으면 featureTypes가 객체가 아니라 빈 문자열이다. path()는 이때 빈 값을 돌려준다.
        return StreamSupport.stream(types.path("featureType").spliterator(), false).map(t -> t.path("name").asText()).toList();
    }

    boolean enabled(String name) throws Exception {
        return detail(name).path("enabled").asBoolean();
    }

    /** 저장소가 꺼져 있으면 레이어가 켜져 있어도 지도에 나오지 않는다. */
    boolean storeEnabled() throws Exception {
        return JSON.readTree(get("/rest/workspaces/" + workspace + "/datastores/" + store + ".json").body()).path("dataStore").path("enabled").asBoolean();
    }

    JsonNode detail(String name) throws Exception {
        return JSON.readTree(get(featureTypes() + "/" + encode(name) + ".json").body()).path("featureType");
    }

    /** 화면에서는 이름만 받고, 주소는 서버가 만든다. */
    void setEnabled(String name, boolean enabled) throws Exception {
        if (!names().contains(name)) throw new IllegalArgumentException("없는 레이어: " + name);
        put(featureTypes() + "/" + encode(name) + ".json", "{\"featureType\":{\"enabled\":" + enabled + "}}");
    }

    private String featureTypes() {
        return "/rest/workspaces/" + workspace + "/datastores/" + store + "/featuretypes";
    }

    HttpResponse<String> get(String path) throws Exception {
        return send(request(path).GET(), true);
    }

    /** 상태 코드와 내용 종류만 보려는 요청 */
    HttpResponse<String> look(String path) throws Exception {
        return send(request(path).GET(), false);
    }

    void post(String path, String json) throws Exception {
        send(request(path).header("Content-Type", "application/json").POST(BodyPublishers.ofString(json)), true);
    }

    void put(String path, String json) throws Exception {
        send(request(path).header("Content-Type", "application/json").PUT(BodyPublishers.ofString(json)), true);
    }

    private HttpRequest.Builder request(String path) {
        return HttpRequest.newBuilder(URI.create(base + path)).header("Authorization", auth);
    }

    private HttpResponse<String> send(HttpRequest.Builder request, boolean check) throws Exception {
        var response = http.send(request.build(), BodyHandlers.ofString());
        if (check && response.statusCode() >= 300) throw new IllegalStateException(response.uri() + " " + response.statusCode() + " " + response.body());
        return response;
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8).replace("+", "%20");
    }

    static TreeSet<String> names(List<Layer> layers) {
        var names = new TreeSet<String>();
        for (Layer layer : layers) names.add(layer.name());
        return names;
    }
}
