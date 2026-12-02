package dev.carhub.fipe;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.net.http.HttpClient;
import java.time.Duration;
import java.time.Instant;
import java.time.YearMonth;
import java.util.List;
import java.util.Optional;
import java.util.function.Supplier;

/**
 * Cliente da API Parallelum v2 (https://fipe.parallelum.com.br/api/v2).
 * <ul>
 *   <li>Chamadas em fila, com pausa mínima entre elas (a API limita por janela curta).</li>
 *   <li>Retry só em 429 (limite de janela) e 5xx/rede; 429 com cota diária zerada para tudo.</li>
 *   <li>404 = código ou ano desconhecido (resposta vazia, não erro).</li>
 * </ul>
 */
@Component
public class ParallelumClient implements FipeGateway {

    private static final Logger log = LoggerFactory.getLogger(ParallelumClient.class);
    private static final int MAX_ATTEMPTS = 3;
    private static final Duration REFERENCE_TTL = Duration.ofHours(6);

    private final RestClient http;
    private final FipeProperties props;
    private Instant lastCall = Instant.EPOCH;
    private volatile CachedReference reference;

    private record CachedReference(YearMonth month, Instant fetchedAt) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record RefJson(String code, String month) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record YearJson(String code, String name) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record PointJson(String price, String month) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record HistoryJson(List<PointJson> priceHistory) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record PriceJson(String price, String referenceMonth) {
    }

    public ParallelumClient(RestClient.Builder builder, FipeProperties props) {
        this.props = props;
        var jdk = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
        var factory = new JdkClientHttpRequestFactory(jdk);
        factory.setReadTimeout(Duration.ofSeconds(15));
        this.http = builder.clone()
                .baseUrl(props.baseUrl())
                .requestFactory(factory)
                .defaultHeader(HttpHeaders.USER_AGENT, "CarHub/0.1")
                .defaultHeaders(h -> {
                    if (props.hasToken()) {
                        h.set("X-Subscription-Token", props.token().trim());
                    }
                })
                .build();
    }

    @Override
    public YearMonth currentReference() {
        CachedReference c = reference;
        if (c != null && c.fetchedAt().plus(REFERENCE_TTL).isAfter(Instant.now())) {
            return c.month();
        }
        RefJson[] refs = get("/references", RefJson[].class)
                .filter(r -> r.length > 0)
                .orElseThrow(() -> new FipeException("A API não devolveu meses de referência."));
        YearMonth month = FipeFormats.month(refs[0].month());
        reference = new CachedReference(month, Instant.now());
        return month;
    }

    @Override
    public List<YearOption> years(String fipeCode) {
        return get("/cars/{code}/years", YearJson[].class, fipeCode)
                .map(ys -> java.util.Arrays.stream(ys).map(y -> new YearOption(y.code(), y.name())).toList())
                .orElse(List.of());
    }

    @Override
    public List<MonthPrice> history(String fipeCode, String yearCode) {
        try {
            return get("/cars/{code}/years/{year}/history", HistoryJson.class, fipeCode, yearCode)
                    .map(h -> h.priceHistory() == null ? List.<MonthPrice>of() : h.priceHistory().stream()
                            .map(p -> new MonthPrice(FipeFormats.month(p.month()), FipeFormats.cents(p.price())))
                            .toList())
                    .orElse(List.of());
        } catch (PaymentRequired e) {
            // Histórico pode virar recurso pago: cai para o preço do mês vigente.
            return get("/cars/{code}/years/{year}", PriceJson.class, fipeCode, yearCode)
                    .map(p -> List.of(new MonthPrice(FipeFormats.month(p.referenceMonth()), FipeFormats.cents(p.price()))))
                    .orElse(List.of());
        }
    }

    // ---------------------------------------------------------------------------------------------

    private static final class PaymentRequired extends FipeException {
        PaymentRequired() {
            super("Recurso pago na API FIPE.");
        }
    }

    private static final class Retry extends RuntimeException {
        final Duration wait;

        Retry(String message, Duration wait) {
            super(message);
            this.wait = wait;
        }
    }

    private <T> Optional<T> get(String path, Class<T> type, Object... vars) {
        if (!props.enabled()) {
            throw new FipeException("Integração FIPE desligada (carhub.fipe.enabled=false).");
        }
        FipeException last = null;
        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            final long backoff = 2L * attempt;
            try {
                return once(() -> http.get().uri(path, vars).exchange((req, res) -> {
                    HttpStatusCode s = res.getStatusCode();
                    if (s.value() == 404) {
                        return Optional.<T>empty();
                    }
                    if (s.value() == 402 || s.value() == 403) {
                        throw new PaymentRequired();
                    }
                    if (s.value() == 429) {
                        if ("0".equals(res.getHeaders().getFirst("x-ratelimit-remaining"))) {
                            throw new QuotaExceededException("Cota diária da API FIPE esgotada.");
                        }
                        throw new Retry("429", retryAfter(res.getHeaders()));
                    }
                    if (s.is5xxServerError()) {
                        throw new Retry("HTTP " + s.value(), Duration.ofSeconds(backoff));
                    }
                    if (!s.is2xxSuccessful()) {
                        throw new FipeException("A API FIPE respondeu HTTP " + s.value() + " em " + path);
                    }
                    return Optional.ofNullable(res.bodyTo(type));
                }));
            } catch (Retry r) {
                last = new FipeException("A API FIPE falhou (" + r.getMessage() + ") em " + path);
                sleep(r.wait);
            } catch (RestClientException e) {
                last = new FipeException("Sem resposta da API FIPE em " + path, e);
                sleep(Duration.ofSeconds(backoff));
            }
            log.debug("FIPE: tentativa {} de {} falhou em {}", attempt, MAX_ATTEMPTS, path);
        }
        throw last;
    }

    private final java.util.concurrent.atomic.AtomicLong requests = new java.util.concurrent.atomic.AtomicLong();

    @Override
    public long requestsMade() {
        return requests.get();
    }

    /** Uma chamada por vez, com a pausa mínima configurada. */
    private synchronized <T> T once(Supplier<T> call) {
        Duration since = Duration.between(lastCall, Instant.now());
        if (since.compareTo(props.requestInterval()) < 0) {
            sleep(props.requestInterval().minus(since));
        }
        requests.incrementAndGet();
        try {
            return call.get();
        } finally {
            lastCall = Instant.now();
        }
    }

    private static Duration retryAfter(HttpHeaders h) {
        try {
            String v = h.getFirst(HttpHeaders.RETRY_AFTER);
            return v == null ? Duration.ofSeconds(10) : Duration.ofSeconds(Math.min(60, Long.parseLong(v.trim())));
        } catch (NumberFormatException e) {
            return Duration.ofSeconds(10);
        }
    }

    private static void sleep(Duration d) {
        try {
            Thread.sleep(d.toMillis());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new FipeException("Interrompido esperando a API FIPE.");
        }
    }
}
