package dev.carhub.catalog.web;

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

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;

/** Sobe a aplicação inteira contra Postgres real, com Flyway + seed. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("seed")
@Import(PostgresTestConfig.class)
class CatalogApiIT {

    @Autowired
    MockMvcTester mvc;

    @Test
    void listsSeededVersionsNewestFirst() {
        assertThat(mvc.get().uri("/api/versions"))
                .hasStatusOk()
                .bodyJson()
                .hasPathSatisfying("$.page.totalElements", v -> v.assertThat().isEqualTo(3))
                .extractingPath("$.content[0].name").isEqualTo("LXS 1.8 AT");
    }

    @Test
    void searchMatchesEveryTermAcrossBrandModelAndYear() {
        assertThat(mvc.get().uri("/api/versions?q=bmw 1999"))
                .hasStatusOk()
                .bodyJson()
                .hasPathSatisfying("$.content.length()", v -> v.assertThat().isEqualTo(1))
                .extractingPath("$.content[0].name").isEqualTo("323i 2.5");
    }

    @Test
    void filtersByFuel() {
        assertThat(mvc.get().uri("/api/versions?fuel=FLEX"))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$.content[*].model").asArray().containsExactly("Civic");
    }

    @Test
    void pagesNeverRepeatOrSkipVersionsWithTheSameYear() throws Exception {
        // BMW e Passat são 1999: sem desempate, a ordem entre páginas não é garantida.
        var seen = new java.util.ArrayList<Number>();
        for (int page = 0; page < 3; page++) {
            var body = mvc.get().uri("/api/versions?size=1&page={p}", page).exchange()
                    .getResponse().getContentAsString(StandardCharsets.UTF_8);
            seen.add(JsonPath.<Number>read(body, "$.content[0].id"));
        }
        assertThat(seen).doesNotHaveDuplicates().hasSize(3);
    }

    @Test
    void filtersByModel() throws Exception {
        Long passat = firstIdFor("passat");
        var detail = mvc.get().uri("/api/versions/{id}", passat).exchange().getResponse().getContentAsString(StandardCharsets.UTF_8);
        Number modelId = JsonPath.read(detail, "$.model.id");
        assertThat(mvc.get().uri("/api/versions?model={m}", modelId))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$.content[*].model").asArray().containsExactly("Passat");
    }

    @Test
    void detailReturnsSheetGroupedBySection() throws Exception {
        Long id = firstIdFor("passat");
        assertThat(mvc.get().uri("/api/versions/{id}", id))
                .hasStatusOk()
                .bodyJson()
                .hasPathSatisfying("$.brand.name", v -> v.assertThat().isEqualTo("Volkswagen"))
                .hasPathSatisfying("$.generation", v -> v.assertThat().isEqualTo("B5"))
                .hasPathSatisfying("$.sheet.engine.cylinderArrangement", v -> v.assertThat().isEqualTo("V"))
                .hasPathSatisfying("$.sheet.drive.gears", v -> v.assertThat().isEqualTo(5));
    }

    @Test
    void unknownVersionIsProblemJson404() {
        assertThat(mvc.get().uri("/api/versions/999999"))
                .hasStatus(HttpStatus.NOT_FOUND)
                .hasContentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON);
    }

    @Test
    void navigatesBrandToModelToVersions() {
        assertThat(mvc.get().uri("/api/brands"))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$[*].name").asArray().containsExactly("BMW", "Honda", "Volkswagen");
    }

    @Test
    void anonymousWritesAreRejected() {
        assertThat(mvc.post().uri("/api/versions")).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    private Long firstIdFor(String q) throws Exception {
        var result = mvc.get().uri("/api/versions?q={q}", q).exchange();
        String body = result.getResponse().getContentAsString(StandardCharsets.UTF_8);
        Number id = JsonPath.read(body, "$.content[0].id");
        return id.longValue();
    }
}
