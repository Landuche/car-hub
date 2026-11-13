package dev.carhub.admin;

import com.jayway.jsonpath.JsonPath;
import dev.carhub.support.PostgresTestConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;

/** Cadastro pelo admin. Tudo some no rollback; os números são inventados. */
@SpringBootTest(properties = "carhub.admin.token=token-de-teste")
@AutoConfigureMockMvc
@ActiveProfiles("seed")
@Import(PostgresTestConfig.class)
@Transactional
class AdminApiIT {

    static final String TOKEN = "token-de-teste";

    @Autowired
    MockMvcTester mvc;

    private MvcTestResult send(String method, String uri, String json) {
        var req = switch (method) {
            case "POST" -> mvc.post();
            case "PUT" -> mvc.put();
            default -> mvc.get();
        };
        var r = req.uri(uri).header("X-Admin-Token", TOKEN);
        return json == null ? r.exchange() : r.contentType(MediaType.APPLICATION_JSON).content(json).exchange();
    }

    private static long id(MvcTestResult r) throws Exception {
        return ((Number) JsonPath.read(r.getResponse().getContentAsString(StandardCharsets.UTF_8), "$.id")).longValue();
    }

    @Test
    void withoutTheRightTokenEverythingIs401() {
        assertThat(mvc.get().uri("/api/admin/session")).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(mvc.get().uri("/api/admin/session").header("X-Admin-Token", "errado")).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(mvc.post().uri("/api/admin/brands").contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"X\"}"))
                .hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(send("GET", "/api/admin/session", null)).hasStatus(HttpStatus.NO_CONTENT);
    }

    @Test
    void createsBrandModelVersionAndFillsTheSheet() throws Exception {
        var brand = send("POST", "/api/admin/brands", "{\"name\":\"Marca Teste\",\"country\":\"BR\"}");
        assertThat(brand).hasStatus(HttpStatus.CREATED).bodyJson().extractingPath("$.slug").isEqualTo("marca-teste");

        var model = send("POST", "/api/admin/brands/" + id(brand) + "/models", "{\"name\":\"Sedã X\",\"bodyType\":\"SEDAN\"}");
        assertThat(model).hasStatus(HttpStatus.CREATED);

        var version = send("POST", "/api/admin/models/" + id(model) + "/versions",
                "{\"year\":2015,\"name\":\"1.6 Flex\",\"fuel\":\"FLEX\",\"fipeCode\":\"000000-1\"}");
        assertThat(version).hasStatus(HttpStatus.CREATED).bodyJson().extractingPath("$.slug").isEqualTo("1-6-flex");
        long v = id(version);

        var sheet = send("PUT", "/api/admin/versions/" + v + "/sheet", """
                {"engine": {"powerCv": 120, "powerRpm": 6000, "displacementCc": 1600, "cylinders": 4},
                 "dimensions": {"weightKg": 1200, "fuelTankL": 50},
                 "consumption": [{"energy": "GASOLINE", "city": 10.0, "highway": 12.0},
                                 {"energy": "ETHANOL", "city": 7.0}]}""");
        assertThat(sheet).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.sheet.engine.powerCv", p -> p.assertThat().isEqualTo(120))
                .hasPathSatisfying("$.metrics.weightToPowerKgPerCv", p -> p.assertThat().isEqualTo(10.0))
                .hasPathSatisfying("$.sheet.consumption.length()", p -> p.assertThat().isEqualTo(2));

        // a leitura pública já enxerga
        assertThat(mvc.get().uri("/api/versions?q=marca teste")).hasStatusOk().bodyJson()
                .extractingPath("$.content[0].name").isEqualTo("1.6 Flex");
    }

    @Test
    void duplicatesAre409() throws Exception {
        assertThat(send("POST", "/api/admin/brands", "{\"name\":\"bmw\"}")).hasStatus(HttpStatus.CONFLICT);

        var brand = send("POST", "/api/admin/brands", "{\"name\":\"Outra\"}");
        var model = send("POST", "/api/admin/brands/" + id(brand) + "/models", "{\"name\":\"M\",\"bodyType\":\"HATCH\"}");
        String body = "{\"year\":2020,\"name\":\"1.0\",\"fuel\":\"FLEX\"}";
        assertThat(send("POST", "/api/admin/models/" + id(model) + "/versions", body)).hasStatus(HttpStatus.CREATED);
        assertThat(send("POST", "/api/admin/models/" + id(model) + "/versions", body)).hasStatus(HttpStatus.CONFLICT);
    }

    @Test
    void invalidNumbersComeBackPerField() throws Exception {
        long v = idOfSeeded("323i");
        assertThat(send("PUT", "/api/admin/versions/" + v + "/sheet", "{\"engine\":{\"powerCv\":-5},\"dimensions\":{\"doors\":9}}"))
                .hasStatus(HttpStatus.BAD_REQUEST).bodyJson()
                .extractingPath("$.errors[*].field").asArray().containsExactlyInAnyOrder("engine.powerCv", "dimensions.doors");
    }

    @Test
    void consumptionMustMatchTheFuel() throws Exception {
        long gasolineOnly = idOfSeeded("323i");
        assertThat(send("PUT", "/api/admin/versions/" + gasolineOnly + "/sheet",
                "{\"consumption\":[{\"energy\":\"ELECTRICITY\",\"city\":6.0}]}"))
                .hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(send("PUT", "/api/admin/versions/" + gasolineOnly + "/sheet",
                "{\"consumption\":[{\"energy\":\"GASOLINE\"}]}"))
                .hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void editingTheVersionKeepsTheSheet() throws Exception {
        long v = idOfSeeded("passat");
        assertThat(send("PUT", "/api/admin/versions/" + v,
                "{\"year\":1999,\"name\":\"2.8 V6 30V\",\"generation\":\"B5\",\"fuel\":\"GASOLINE\",\"origin\":\"IMPORTED\"}"))
                .hasStatusOk().bodyJson()
                .hasPathSatisfying("$.slug", p -> p.assertThat().isEqualTo("2-8-v6-30v"))
                .hasPathSatisfying("$.sheet.engine.cylinders", p -> p.assertThat().isEqualTo(6));
    }

    private long idOfSeeded(String q) throws Exception {
        var r = mvc.get().uri("/api/versions?q={q}", q).exchange();
        return ((Number) JsonPath.read(r.getResponse().getContentAsString(StandardCharsets.UTF_8), "$.content[0].id")).longValue();
    }
}
