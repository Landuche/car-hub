package dev.carhub.views;

import dev.carhub.catalog.repository.VersionRepository;
import dev.carhub.support.PostgresTestConfig;
import dev.carhub.support.TestTokens;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Contador de visitas, ordenação "mais relevantes", home e comparativos relacionados.
 * Cada teste usa navegadores (User-Agent) próprios: a deduplicação é em memória e
 * sobrevive ao rollback entre testes.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("seed")
@Import(PostgresTestConfig.class)
@Transactional
class ViewsApiIT {

    @Autowired
    MockMvcTester mvc;
    @Autowired
    VersionRepository versions;
    @Autowired
    JdbcClient db;
    @Autowired
    ViewService service;

    long bmw;
    long passat;
    long civic;

    @BeforeEach
    void ids() {
        bmw = idOf("323i-2-5");
        passat = idOf("2-8-v6");
        civic = idOf("lxs-1-8-at");
    }

    @Test
    void samePersonCountsOncePerDayAndBotsAndAdminsNeverCount() {
        String me = browser();
        view(civic, me);
        view(civic, me);
        assertThat(totalViews(civic)).isEqualTo(1);

        view(civic, browser());
        assertThat(totalViews(civic)).isEqualTo(2);
        assertThat(monthViews(civic)).isEqualTo(2);

        view(civic, "Googlebot/2.1 (+http://www.google.com/bot.html)");
        assertThat(mvc.post().uri("/api/versions/{id}/view", civic).header("User-Agent", browser())
                .header("Authorization", TestTokens.ADMIN)).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(totalViews(civic)).isEqualTo(2);
    }

    @Test
    void unknownVersionIsIgnoredQuietly() {
        assertThat(mvc.post().uri("/api/versions/{id}/view", 999_999).header("User-Agent", browser()))
                .hasStatus(HttpStatus.NO_CONTENT);
    }

    @Test
    void monthWindowForgetsOldDaysButTotalKeepsThem() {
        db.sql("INSERT INTO version_view_daily (version_id, day, views) VALUES (:v, :d, 5)")
                .param("v", passat).param("d", service.today().minusDays(40)).update();
        db.sql("UPDATE car_version SET total_views = 5, month_views = 5 WHERE id = :v").param("v", passat).update();

        service.refreshMonth();

        assertThat(monthViews(passat)).isZero();
        assertThat(totalViews(passat)).isEqualTo(5);
    }

    @Test
    void searchDefaultsToMostRelevant() {
        // passat: famoso de sempre; civic: famoso agora (o mês vem antes)
        db.sql("UPDATE car_version SET total_views = 50, month_views = 0 WHERE id = :v").param("v", passat).update();
        db.sql("UPDATE car_version SET total_views = 3, month_views = 3 WHERE id = :v").param("v", civic).update();

        assertThat(mvc.get().uri("/api/versions?size=3")).hasStatusOk().bodyJson()
                .extractingPath("$.content[*].id").asArray()
                .containsExactly((int) civic, (int) passat, (int) bmw);
    }

    @Test
    void comparisonsFeedRelatedAndTheHomeHighlight() {
        compare(browser(), bmw, passat);
        compare(browser(), bmw, passat);
        compare(browser(), bmw, civic);

        // na página de comparativo do BMW com o Passat, sugere o par BMW × Civic (o atual some)
        assertThat(mvc.get().uri("/api/compare/related?ids={a},{b}", bmw, passat)).hasStatusOk().bodyJson()
                .extractingPath("$[*].versions[*].id").asArray()
                .containsExactly((int) bmw, (int) civic);

        // home: o par mais comparado, mais o carro mais comparado com eles
        assertThat(mvc.get().uri("/api/home")).hasStatusOk().bodyJson()
                .extractingPath("$.featured[*].id").asArray()
                .containsExactly((int) bmw, (int) passat, (int) civic);
    }

    @Test
    void homeModelsFollowViews() {
        db.sql("UPDATE car_version SET month_views = 9 WHERE id = :v").param("v", civic).update();

        assertThat(mvc.get().uri("/api/home")).hasStatusOk().bodyJson()
                .extractingPath("$.models[0].name").isEqualTo("Civic");
    }

    private void view(long id, String userAgent) {
        assertThat(mvc.post().uri("/api/versions/{id}/view", id).header("User-Agent", userAgent))
                .hasStatus(HttpStatus.NO_CONTENT);
    }

    private void compare(String userAgent, long... ids) {
        String list = java.util.Arrays.stream(ids).mapToObj(Long::toString).reduce((a, b) -> a + "," + b).orElseThrow();
        assertThat(mvc.post().uri("/api/compare/view?ids=" + list).header("User-Agent", userAgent))
                .hasStatus(HttpStatus.NO_CONTENT);
    }

    private static String browser() {
        return "Mozilla/5.0 (teste " + UUID.randomUUID() + ")";
    }

    private long totalViews(long id) {
        return db.sql("SELECT total_views FROM car_version WHERE id = :v").param("v", id).query(Long.class).single();
    }

    private int monthViews(long id) {
        return db.sql("SELECT month_views FROM car_version WHERE id = :v").param("v", id).query(Integer.class).single();
    }

    private long idOf(String slug) {
        return versions.findAll().stream().filter(v -> v.getSlug().equals(slug)).findFirst().orElseThrow().getId();
    }
}
