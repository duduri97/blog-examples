package example;

import static org.springframework.cloud.gateway.server.mvc.filter.AfterFilterFunctions.removeResponseHeader;
import static org.springframework.cloud.gateway.server.mvc.filter.BeforeFilterFunctions.uri;
import static org.springframework.cloud.gateway.server.mvc.handler.GatewayRouterFunctions.route;
import static org.springframework.cloud.gateway.server.mvc.handler.HandlerFunctions.http;

import java.util.Map;

import org.apache.hc.client5.http.config.RequestConfig;
import org.apache.hc.client5.http.impl.classic.HttpClientBuilder;
import org.apache.hc.client5.http.impl.classic.HttpClients;
import org.apache.hc.client5.http.impl.io.PoolingHttpClientConnectionManager;
import org.apache.hc.client5.http.impl.io.PoolingHttpClientConnectionManagerBuilder;
import org.apache.hc.core5.util.TimeValue;
import org.apache.hc.core5.util.Timeout;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.http.HttpHeaders;
import org.springframework.http.client.ClientHttpRequestFactory;
import org.springframework.http.client.HttpComponentsClientHttpRequestFactory;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.function.RouterFunction;
import org.springframework.web.servlet.function.ServerResponse;

/** 게이트웨이가 304를 만들 때 연결을 돌려주지 않는 현상을 보는 예제. */
@SpringBootApplication
public class GatewayApplication {

    static final int POOL_SIZE = 32;

    public static void main(String[] args) {
        SpringApplication.run(GatewayApplication.class, args);
    }

    @Bean
    PoolingHttpClientConnectionManager connectionManager() {
        return PoolingHttpClientConnectionManagerBuilder.create()
                .setMaxConnTotal(POOL_SIZE)
                .setMaxConnPerRoute(POOL_SIZE)
                .build();
    }

    @Bean
    ClientHttpRequestFactory requestFactory(PoolingHttpClientConnectionManager manager,
            @Value("${demo.evict-idle:false}") boolean evictIdle) {
        HttpClientBuilder client = HttpClients.custom()
                .setConnectionManager(manager)
                .setDefaultRequestConfig(RequestConfig.custom()
                        .setConnectionRequestTimeout(Timeout.ofSeconds(2)) // 풀에서 빈 연결을 기다리는 시간
                        .build());
        if (evictIdle) {
            client.evictIdleConnections(TimeValue.ofSeconds(5)).evictExpiredConnections();
        }
        return new HttpComponentsClientHttpRequestFactory(client.build());
    }

    @Bean
    RouterFunction<ServerResponse> tiles(@Value("${demo.upstream}") String upstream,
            @Value("${demo.strip-validators:false}") boolean stripValidators) {
        var tiles = route("tiles").GET("/tiles/**", http()).before(uri(upstream));
        if (stripValidators) {
            tiles = tiles.after(removeResponseHeader(HttpHeaders.LAST_MODIFIED))
                    .after(removeResponseHeader(HttpHeaders.ETAG));
        }
        return tiles.build();
    }

    @RestController
    static class PoolStatus {

        private final PoolingHttpClientConnectionManager manager;

        PoolStatus(PoolingHttpClientConnectionManager manager) {
            this.manager = manager;
        }

        @GetMapping("/pool")
        Map<String, Integer> pool() {
            var stats = manager.getTotalStats();
            return Map.of("leased", stats.getLeased(), "available", stats.getAvailable(), "max", stats.getMax());
        }
    }
}
