package dev.carhub.admin;

import dev.carhub.support.PostgresTestConfig;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Importação em lote. Sem @Transactional de propósito: cada item da
 * importação tem a própria transação (REQUIRES_NEW) e grava de verdade —
 * por isso o teste usa uma marca só dele e limpa tudo no fim.
 */
@SpringBootTest(properties = "carhub.admin.token=token-de-teste")
@AutoConfigureMockMvc
@ActiveProfiles("seed")
@Import(PostgresTestConfig.class)
class ImportApiIT {

    static final String BRAND = "Marca Importada";

    @Autowired
    MockMvcTester mvc;
    @Autowired
    JdbcTemplate jdbc;

    // números inventados
    static final String CREATE = """
            {"versions": [
              {"brand": "Marca Importada", "brandCountry": "IT", "model": "Modelo A", "bodyType": "HATCH",
               "year": 2012, "name": "1.4 Flex", "fuel": "FLEX",
               "sheet": {"engine": {"powerCv": 88, "displacementCc": 1368},
                         "dimensions": {"weightKg": 1000, "fuelTankL": 48},
                         "consumption": [{"energy": "GASOLINE", "city": 11.0}]}},
              {"brand": "Marca Importada", "model": "Modelo A", "year": 2012, "name": "1.0",
               "fuel": "GASOLINE", "sheet": {"consumption": [{"energy": "ELECTRICITY", "city": 6.0}]}},
              {"brand": "", "model": "X", "year": 1800, "name": "Y"},
              {"brand": "Marca Importada", "model": "Modelo A", "year": 2012, "name": "1.4 flex"}
            ]}""";

    static final String PATCH = """
            {"versions": [
              {"brand": "marca importada", "model": "modelo a", "year": 2012, "name": "1.4 FLEX",
               "sheet": {"performance": {"topSpeedKmh": 175}}}
            ]}""";

    private MvcTestResult post(String uri, String json) {
        return mvc.post().uri(uri).header("X-Admin-Token", "token-de-teste")
                .contentType(MediaType.APPLICATION_JSON).content(json).exchange();
    }

    @AfterEach
    void cleanUp() {
        // technical_sheet e consumption caem em cascata com a versão
        jdbc.update("""
                DELETE FROM car_version WHERE model_id IN
                  (SELECT m.id FROM car_model m JOIN brand b ON b.id = m.brand_id WHERE b.name = ?)""", BRAND);
        jdbc.update("DELETE FROM car_model WHERE brand_id IN (SELECT id FROM brand WHERE name = ?)", BRAND);
        jdbc.update("DELETE FROM brand WHERE name = ?", BRAND);
    }

    @Test
    void dryRunReportsEachItemButSavesNothing() {
        assertThat(post("/api/admin/import?dryRun=true", CREATE)).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.dryRun", p -> p.assertThat().isEqualTo(true))
                .hasPathSatisfying("$.items[*].status", p -> p.assertThat().asArray()
                        .containsExactly("CREATED", "ERROR", "ERROR", "ERROR"))
                .hasPathSatisfying("$.items[3].errors[0]", p -> p.assertThat().asString().contains("repetido"))
                // gasolina não pode ter consumo elétrico
                .hasPathSatisfying("$.items[1].errors[0]", p -> p.assertThat().asString().contains("ELECTRICITY"))
                // marca vazia e ano fora da faixa
                .hasPathSatisfying("$.items[2].errors.length()", p -> p.assertThat().isEqualTo(2));

        assertThat(jdbc.queryForObject("SELECT count(*) FROM brand WHERE name = ?", Integer.class, BRAND)).isZero();
    }

    @Test
    void createsThenUpdatesOnlyTheFieldsSent() {
        assertThat(post("/api/admin/import", CREATE)).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.created", p -> p.assertThat().isEqualTo(1))
                .hasPathSatisfying("$.failed", p -> p.assertThat().isEqualTo(3));

        // mesma chave escrita de outro jeito (caixa) → atualiza, não duplica
        assertThat(post("/api/admin/import", PATCH)).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.updated", p -> p.assertThat().isEqualTo(1));

        assertThat(mvc.get().uri("/api/versions?q=importada")).bodyJson()
                .hasPathSatisfying("$.content.length()", p -> p.assertThat().isEqualTo(1));
        Integer id = jdbc.queryForObject("""
                SELECT v.id FROM car_version v JOIN car_model m ON m.id = v.model_id
                JOIN brand b ON b.id = m.brand_id WHERE b.name = ?""", Integer.class, BRAND);
        assertThat(mvc.get().uri("/api/versions/" + id)).bodyJson()
                .hasPathSatisfying("$.sheet.performance.topSpeedKmh", p -> p.assertThat().isEqualTo(175))
                .hasPathSatisfying("$.sheet.engine.powerCv", p -> p.assertThat().isEqualTo(88.0))
                .hasPathSatisfying("$.sheet.consumption.length()", p -> p.assertThat().isEqualTo(1));
    }

    @Test
    void rejectsEmptyOrHugeBatches() {
        assertThat(post("/api/admin/import", "{\"versions\": []}")).hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(mvc.post().uri("/api/admin/import").contentType(MediaType.APPLICATION_JSON).content(CREATE))
                .hasStatus(HttpStatus.UNAUTHORIZED);
    }
}
