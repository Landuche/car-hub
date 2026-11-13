package dev.carhub.fipe;

import dev.carhub.support.PostgresTestConfig;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Sincronização FIPE contra uma API falsa (nada sai para a rede).
 * Sem @Transactional: a sincronização grava em transações próprias, então a limpeza é manual.
 */
@SpringBootTest(properties = "carhub.admin.token=token-de-teste")
@AutoConfigureMockMvc
@ActiveProfiles("seed")
@Import({PostgresTestConfig.class, FipeSyncIT.FakeApi.class})
class FipeSyncIT {

    static final String TOKEN = "token-de-teste";

    /** API de mentira: meses e preços inventados, controlados pelo teste. */
    static class FakeFipe implements FipeGateway {
        YearMonth current = YearMonth.of(2026, 11);
        final Map<String, List<YearOption>> years = new HashMap<>();
        final Map<String, Long> basePrice = new HashMap<>();
        int calls;

        @Override
        public YearMonth currentReference() {
            calls++;
            return current;
        }

        @Override
        public List<YearOption> years(String fipeCode) {
            calls++;
            return years.getOrDefault(fipeCode, List.of());
        }

        @Override
        public List<MonthPrice> history(String fipeCode, String yearCode) {
            calls++;
            Long base = basePrice.get(fipeCode + "/" + yearCode);
            if (base == null) {
                return List.of();
            }
            List<MonthPrice> out = new ArrayList<>();
            for (int i = 0; i < 3; i++) { // como o plano gratuito: 3 meses, do mais novo ao mais antigo
                out.add(new MonthPrice(current.minusMonths(i), base + i * 10_000L));
            }
            return out;
        }
    }

    @TestConfiguration
    static class FakeApi {
        @Bean
        @Primary
        FakeFipe fakeFipe() {
            return new FakeFipe();
        }
    }

    @Autowired
    MockMvcTester mvc;
    @Autowired
    JdbcClient db;
    @Autowired
    FipeSyncService sync;
    @Autowired
    FakeFipe api;
    @Autowired
    FipeStore store;

    long bmw;
    long passat;

    @BeforeEach
    void setUp() {
        bmw = idOf("323i-2-5");      // 1999, gasolina
        passat = idOf("2-8-v6");     // 1999, gasolina
        api.current = YearMonth.of(2026, 11);
        api.years.clear();
        api.basePrice.clear();
        api.years.put("001234-5", List.of(new FipeGateway.YearOption("1999-1", "1999 Gasolina"),
                new FipeGateway.YearOption("1999-2", "1999 Álcool")));
        api.basePrice.put("001234-5/1999-1", 2_000_000L);
        api.years.put("009999-1", List.of(new FipeGateway.YearOption("1999-1", "1999 Gasolina")));
        api.basePrice.put("009999-1/1999-1", 3_000_000L);
    }

    @AfterEach
    void cleanUp() {
        db.sql("DELETE FROM fipe_price").update();
        db.sql("DELETE FROM fipe_sync").update();
        db.sql("UPDATE car_version SET fipe_code = NULL").update();
    }

    @Test
    void linksNewCodeAndExposesPriceEverywhere() {
        setCode(bmw, "001234-5");

        var run = sync.syncPending().orElseThrow();
        assertThat(run.linked()).isEqualTo(1);
        assertThat(run.requests()).isEqualTo(3); // referência + anos + histórico

        assertThat(mvc.get().uri("/api/versions/{id}/fipe-history", bmw)).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.points[*].month", v -> v.assertThat().asArray()
                        .containsExactly("2026-09", "2026-10", "2026-11"))
                .hasPathSatisfying("$.yearLabel", v -> v.assertThat().isEqualTo("1999 Gasolina"))
                .hasPathSatisfying("$.latest.priceCents", v -> v.assertThat().isEqualTo(2_000_000))
                // 2.020.000 → 2.000.000
                .hasPathSatisfying("$.changeTotalPct", v -> v.assertThat().isEqualTo(-1.0));

        assertThat(mvc.get().uri("/api/versions/{id}", bmw)).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.fipePriceCents", v -> v.assertThat().isEqualTo(2_000_000))
                .hasPathSatisfying("$.fipeMonth", v -> v.assertThat().isEqualTo("2026-11"));
    }

    @Test
    void secondRunInSameMonthDoesNothingAndNextMonthAppends() {
        setCode(bmw, "001234-5");
        sync.syncPending();

        var again = sync.syncPending().orElseThrow();
        assertThat(again.linked() + again.updated()).isZero();
        assertThat(again.requests()).isEqualTo(1); // só a referência

        api.current = YearMonth.of(2026, 12);
        var next = sync.syncPending().orElseThrow();
        assertThat(next.updated()).isEqualTo(1);
        assertThat(next.requests()).isEqualTo(2); // referência + histórico (o ano já está vinculado)
        assertThat(months(bmw)).containsExactly("2026-09", "2026-10", "2026-11", "2026-12");
    }

    @Test
    void changingOrRemovingTheCodeDropsApiPricesButKeepsImported() {
        setCode(bmw, "001234-5");
        sync.syncPending();
        importPrice("001234-5", 1999, "2020-01", "15000.00");
        assertThat(months(bmw)).hasSize(4);

        setCode(bmw, "009999-1");
        assertThat(sync.syncPending().orElseThrow().linked()).isEqualTo(1);
        assertThat(db.sql("SELECT min(price_cents) FROM fipe_price WHERE version_id = :v AND source = 'API'")
                .param("v", bmw).query(Long.class).single()).isEqualTo(3_000_000L);
        assertThat(months(bmw)).contains("2020-01");

        setCode(bmw, null);
        assertThat(sync.syncPending().orElseThrow().removed()).isEqualTo(1);
        assertThat(months(bmw)).containsExactly("2020-01");
        assertThat(sync.lastRun()).isPresent();
    }

    @Test
    void unknownCodeOrYearBecomesNotFoundWithAReason() {
        setCode(bmw, "000000-0");
        setCode(passat, "009999-1");
        db.sql("UPDATE car_version SET model_year = 2005 WHERE id = :v").param("v", passat).update();
        try {
            var run = sync.syncPending().orElseThrow();
            assertThat(run.notFound()).isEqualTo(2);
            assertThat(state(bmw).message()).contains("não existe");
            assertThat(state(passat).message()).contains("2005").contains("1999 Gasolina");

            // No mesmo mês não tenta de novo (economiza cota).
            assertThat(sync.syncPending().orElseThrow().requests()).isEqualTo(1);
        } finally {
            db.sql("UPDATE car_version SET model_year = 1999 WHERE id = :v").param("v", passat).update();
        }
    }

    @Test
    void adminCanForceSyncAndImportOlderMonths() {
        setCode(bmw, "001234-5");
        setCode(passat, "001234-5"); // um código FIPE pode cobrir mais de uma versão nossa

        assertThat(mvc.post().uri("/api/admin/versions/{id}/fipe/sync", bmw).header("X-Admin-Token", TOKEN))
                .hasStatusOk().bodyJson()
                .hasPathSatisfying("$.status", v -> v.assertThat().isEqualTo("OK"));
        sync.syncNow(passat);

        String body = """
                {"prices": [
                  {"fipeCode": "001234-5", "year": 1999, "month": "2025-11", "price": 21500.50},
                  {"fipeCode": "001234-5", "year": 1999, "month": "2026-11", "price": 1.00},
                  {"fipeCode": "001234-5", "year": 2001, "month": "2025-11", "price": 100},
                  {"fipeCode": "001234-5", "year": 1999, "month": "nov/25", "price": 100}
                ]}""";
        assertThat(mvc.post().uri("/api/admin/fipe/prices").header("X-Admin-Token", TOKEN)
                .contentType(MediaType.APPLICATION_JSON).content(body))
                .hasStatusOk().bodyJson()
                .hasPathSatisfying("$.saved", v -> v.assertThat().isEqualTo(1))
                .hasPathSatisfying("$.keptApi", v -> v.assertThat().isEqualTo(1)) // 2026-11 já veio da API
                .hasPathSatisfying("$.unmatched", v -> v.assertThat().isEqualTo(1))
                .hasPathSatisfying("$.errors[*].index", v -> v.assertThat().asArray().containsExactly(2, 3));

        // 2025-11 vale para as duas versões; dá a variação de 12 meses.
        assertThat(months(passat)).containsExactly("2025-11", "2026-09", "2026-10", "2026-11");
        assertThat(mvc.get().uri("/api/versions/{id}/fipe-history", bmw)).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.change12mPct", v -> v.assertThat().isEqualTo(-7.0)); // 21.500,50 → 20.000,00
    }

    @Test
    void adminEndpointsNeedTokenAndHistoryIsPublic() {
        assertThat(mvc.post().uri("/api/admin/fipe/sync")).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(mvc.get().uri("/api/admin/fipe").header("X-Admin-Token", TOKEN)).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.enabled", v -> v.assertThat().isEqualTo(false));
        assertThat(mvc.get().uri("/api/versions/{id}/fipe-history", bmw)).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.points", v -> v.assertThat().asArray().isEmpty());
        assertThat(mvc.get().uri("/api/versions/999999/fipe-history")).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(mvc.post().uri("/api/admin/versions/{id}/fipe/sync", bmw).header("X-Admin-Token", TOKEN))
                .hasStatus(HttpStatus.BAD_REQUEST);
    }

    // ---------------------------------------------------------------------------------------------

    private void importPrice(String code, int year, String month, String price) {
        assertThat(mvc.post().uri("/api/admin/fipe/prices").header("X-Admin-Token", TOKEN)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"prices\":[{\"fipeCode\":\"%s\",\"year\":%d,\"month\":\"%s\",\"price\":%s}]}"
                        .formatted(code, year, month, price)))
                .hasStatusOk();
    }

    private FipeStore.SyncState state(long id) {
        return store.sync(id).orElseThrow();
    }

    private List<String> months(long id) {
        return db.sql("SELECT to_char(ref_month, 'YYYY-MM') FROM fipe_price WHERE version_id = :v ORDER BY ref_month")
                .param("v", id).query(String.class).list();
    }

    private void setCode(long id, String code) {
        db.sql("UPDATE car_version SET fipe_code = :c WHERE id = :v").param("c", code).param("v", id).update();
    }

    private long idOf(String slug) {
        return db.sql("SELECT id FROM car_version WHERE slug = :s").param("s", slug).query(Long.class).single();
    }
}
