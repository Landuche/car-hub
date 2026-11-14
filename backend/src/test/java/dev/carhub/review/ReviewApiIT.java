package dev.carhub.review;

import dev.carhub.support.PostgresTestConfig;
import dev.carhub.support.TestTokens;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** Avaliações: uma por pessoa por versão, média na ficha e no comparativo, moderação. Rollback no fim. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("seed")
@Import(PostgresTestConfig.class)
@Transactional
class ReviewApiIT {

    @Autowired
    MockMvcTester mvc;
    @Autowired
    JdbcClient db;

    long bmw;
    long passat;
    String ana;
    String rui;

    @BeforeEach
    void setUp() {
        bmw = db.sql("SELECT id FROM car_version WHERE slug = '323i-2-5'").query(Long.class).single();
        passat = db.sql("SELECT id FROM car_version WHERE slug = '2-8-v6'").query(Long.class).single();
        ana = TestTokens.bearer(user("Ana", "ana"), List.of("USER"));
        rui = TestTokens.bearer(user("Rui", "rui"), List.of("USER"));
    }

    private long user(String name, String slug) {
        return db.sql("""
                INSERT INTO app_user (name, slug, email, password_hash) VALUES (:n, :s, :e, 'x') RETURNING id
                """).param("n", name).param("s", slug).param("e", slug + "@exemplo.dev").query(Long.class).single();
    }

    /** Mesma nota em três critérios: a nota geral fica igual a ela. */
    private MvcTestResult review(String token, long version, int score, String text, boolean owned) {
        return put(token, version, "{\"PERFORMANCE\":%d,\"COMFORT\":%d,\"VALUE\":%d}".formatted(score, score, score),
                text, owned);
    }

    private MvcTestResult put(String token, long version, String scoresJson, String text, boolean owned) {
        String t = text == null ? "null" : "\"" + text + "\"";
        return mvc.put().uri("/api/me/reviews/{v}", version).header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"scores\":%s,\"text\":%s,\"owned\":%s}".formatted(scoresJson, t, owned)).exchange();
    }

    static final String LONG_TEXT = "Motor liso, câmbio macio e consumo honesto na estrada.";

    @Test
    void oneReviewPerUserIsEditableAndFeedsTheAverage() {
        assertThat(review(ana, bmw, 9, LONG_TEXT, true)).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.author.slug", v -> v.assertThat().isEqualTo("ana"))
                .hasPathSatisfying("$.owned", v -> v.assertThat().isEqualTo(true));
        review(ana, bmw, 8, LONG_TEXT, true); // edita, não duplica
        review(rui, bmw, 5, LONG_TEXT, false);

        assertThat(mvc.get().uri("/api/versions/{v}", bmw)).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.ratingAverage", v -> v.assertThat().isEqualTo(6.5))
                .hasPathSatisfying("$.ratingCount", v -> v.assertThat().isEqualTo(2));

        assertThat(mvc.get().uri("/api/versions/{v}/reviews/summary", bmw)).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.distribution[8]", v -> v.assertThat().isEqualTo(1))
                .hasPathSatisfying("$.distribution[5]", v -> v.assertThat().isEqualTo(1));

        assertThat(mvc.get().uri("/api/versions/{v}/reviews?size=1", bmw)).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.total", v -> v.assertThat().isEqualTo(2))
                .hasPathSatisfying("$.hasMore", v -> v.assertThat().isEqualTo(true))
                .hasPathSatisfying("$.items[0].author.name", v -> v.assertThat().isEqualTo("Rui"));

        assertThat(mvc.get().uri("/api/users/ana/reviews")).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.items[0].version.model", v -> v.assertThat().isEqualTo("Série 3"))
                .hasPathSatisfying("$.items[0].overall", v -> v.assertThat().isEqualTo(8.0));
    }

    @Test
    void overallIsTheMeanOfTheRatedCriteriaAndTextIsOptional() {
        assertThat(put(ana, bmw, "{\"ECONOMY\":9,\"COMFORT\":8,\"MAINTENANCE\":4,\"VALUE\":null}", null, true))
                .hasStatusOk().bodyJson()
                .hasPathSatisfying("$.overall", v -> v.assertThat().isEqualTo(7.0))
                .hasPathSatisfying("$.scores.ECONOMY", v -> v.assertThat().isEqualTo(9))
                .doesNotHavePath("$.scores.VALUE")
                .hasPathSatisfying("$.text", v -> v.assertThat().isNull());
        put(rui, bmw, "{\"ECONOMY\":6,\"COMFORT\":5,\"SPACE\":7}", "", false);

        // média por critério só entre quem avaliou aquele critério
        assertThat(mvc.get().uri("/api/versions/{v}", bmw)).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.ratingCriteria.ECONOMY", v -> v.assertThat().isEqualTo(7.5))
                .hasPathSatisfying("$.ratingCriteria.MAINTENANCE", v -> v.assertThat().isEqualTo(4.0))
                .hasPathSatisfying("$.ratingCriteria.SPACE", v -> v.assertThat().isEqualTo(7.0))
                .doesNotHavePath("$.ratingCriteria.FINISH");
        assertThat(mvc.get().uri("/api/versions/{v}/reviews/summary", bmw)).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.criteria.COMFORT", v -> v.assertThat().isEqualTo(6.5));
    }

    @Test
    void ratingEntersTheComparisonColors() {
        review(ana, bmw, 9, LONG_TEXT, true);
        review(ana, passat, 6, LONG_TEXT, true);
        assertThat(mvc.get().uri("/api/compare?ids={a},{b}", bmw, passat)).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.marks['rating.average']", v -> v.assertThat().asArray().containsExactly("BEST", "WORST"))
                .hasPathSatisfying("$.marks['rating.COMFORT']", v -> v.assertThat().asArray().containsExactly("BEST", "WORST"));
    }

    @Test
    void validatesScoreAndText() {
        assertThat(review(ana, bmw, 11, LONG_TEXT, false)).hasStatus(HttpStatus.BAD_REQUEST);
        // menos de 3 critérios
        assertThat(put(ana, bmw, "{\"ECONOMY\":8,\"COMFORT\":7}", LONG_TEXT, false)).hasStatus(HttpStatus.BAD_REQUEST);
        // critério que não existe
        assertThat(put(ana, bmw, "{\"ECONOMY\":8,\"COMFORT\":7,\"COR\":9}", LONG_TEXT, false)).hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(review(ana, 999_999, 7, LONG_TEXT, false)).hasStatus(HttpStatus.NOT_FOUND);
    }

    @Test
    void mineAndDelete() {
        assertThat(mvc.get().uri("/api/me/reviews/{v}", bmw).header("Authorization", ana)).hasStatus(HttpStatus.NO_CONTENT);
        review(ana, bmw, 7, LONG_TEXT, false);
        assertThat(mvc.get().uri("/api/me/reviews/{v}", bmw).header("Authorization", ana)).hasStatusOk();
        assertThat(mvc.delete().uri("/api/me/reviews/{v}", bmw).header("Authorization", ana)).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(mvc.get().uri("/api/versions/{v}", bmw)).bodyJson()
                .hasPathSatisfying("$.ratingCount", v -> v.assertThat().isEqualTo(0));
    }

    @Test
    void writingNeedsLoginAndModerationNeedsAdmin() throws Exception {
        assertThat(mvc.put().uri("/api/me/reviews/{v}", bmw).contentType(MediaType.APPLICATION_JSON)
                .content("{\"scores\":{\"ECONOMY\":7,\"COMFORT\":7,\"VALUE\":7}}")).hasStatus(HttpStatus.UNAUTHORIZED);

        long id = ((Number) com.jayway.jsonpath.JsonPath.read(
                review(rui, bmw, 2, LONG_TEXT, false).getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8),
                "$.id")).longValue();
        assertThat(mvc.delete().uri("/api/admin/reviews/{id}", id).header("Authorization", ana)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(mvc.delete().uri("/api/admin/reviews/{id}", id).header("Authorization", TestTokens.ADMIN))
                .hasStatus(HttpStatus.NO_CONTENT);
        assertThat(mvc.get().uri("/api/versions/{v}/reviews", bmw)).bodyJson()
                .hasPathSatisfying("$.total", v -> v.assertThat().isEqualTo(0));
    }
}
