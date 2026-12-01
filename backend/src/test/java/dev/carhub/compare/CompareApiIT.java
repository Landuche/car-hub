package dev.carhub.compare;

import dev.carhub.catalog.domain.Enums.Energy;
import dev.carhub.catalog.domain.TechnicalSheet;
import dev.carhub.catalog.domain.sheet.SheetSections.ConsumptionFigure;
import dev.carhub.catalog.domain.sheet.SheetSections.Dimensions;
import dev.carhub.catalog.domain.sheet.SheetSections.Engine;
import dev.carhub.catalog.repository.TechnicalSheetRepository;
import dev.carhub.catalog.repository.VersionRepository;
import dev.carhub.support.PostgresTestConfig;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Comparativo ponta a ponta. Os números da ficha são inventados só para o
 * teste e somem no rollback (@Transactional) — o seed continua sem eles.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("seed")
@Import(PostgresTestConfig.class)
@Transactional
class CompareApiIT {

    @Autowired
    MockMvcTester mvc;
    @Autowired
    VersionRepository versions;
    @Autowired
    TechnicalSheetRepository sheets;
    @Autowired
    EntityManager em;

    long bmw;
    long passat;
    long civic;

    @BeforeEach
    void fakeNumbers() {
        bmw = idOf("323i-2-5");
        passat = idOf("2-8-v6");
        civic = idOf("lxs-1-8-at");
        fill(bmw, 1400, "170", List.of(fig(Energy.GASOLINE, "8.0")));
        fill(passat, 1500, "193", List.of());
        fill(civic, null, null, List.of(fig(Energy.GASOLINE, "10.0"), fig(Energy.ETHANOL, "7.0")));
        em.flush();
        em.clear();
    }

    @Test
    void marksBestAndWorstInRequestedOrder() {
        assertThat(mvc.get().uri("/api/compare?ids={a},{b},{c}", passat, bmw, civic))
                .hasStatusOk()
                .bodyJson()
                .hasPathSatisfying("$.versions[*].id", v -> v.assertThat().asArray()
                        .containsExactly((int) passat, (int) bmw, (int) civic))
                .hasPathSatisfying("$.marks['engine.power']", v -> v.assertThat().asArray()
                        .containsExactly("BEST", "WORST", null))
                .hasPathSatisfying("$.marks['dimensions.weightKg']", v -> v.assertThat().asArray()
                        .containsExactly("WORST", "BEST", null))
                // 1500/193 = 7,77 kg/cv  ×  1400/170 = 8,24 kg/cv
                .hasPathSatisfying("$.marks['metrics.weightToPowerKgPerCv']", v -> v.assertThat().asArray()
                        .containsExactly("BEST", "WORST", null))
                // Civic flex entra com o melhor número dele (10,0 na gasolina)
                .hasPathSatisfying("$.marks['consumption.city']", v -> v.assertThat().asArray()
                        .containsExactly(null, "WORST", "BEST"))
                .hasPathSatisfying("$.directions['performance.accel0To100S']", v -> v.assertThat()
                        .isEqualTo("LOWER_IS_BETTER"))
                .hasPathSatisfying("$.versions[0].metrics.weightToPowerKgPerCv", v -> v.assertThat()
                        .isEqualTo(7.77));
    }

    @Test
    void differentUnitsAreNotColored() {
        fill(passat, 1500, "193", List.of(fig(Energy.ELECTRICITY, "6.0")));
        em.flush();
        em.clear();

        assertThat(mvc.get().uri("/api/compare?ids={a},{b}", bmw, passat))
                .hasStatusOk()
                .bodyJson()
                .doesNotHavePath("$.marks['consumption.city']");
    }

    @Test
    void rejectsMoreThanFourOrRepeatedIds() {
        assertThat(mvc.get().uri("/api/compare?ids=1,2,3,4,5"))
                .hasStatus(HttpStatus.BAD_REQUEST)
                .hasContentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON);
        assertThat(mvc.get().uri("/api/compare?ids=" + bmw + "," + bmw)).hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(mvc.get().uri("/api/compare")).hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void unknownVersionIs404() {
        assertThat(mvc.get().uri("/api/compare?ids={a},999999", bmw)).hasStatus(HttpStatus.NOT_FOUND);
    }

    private long idOf(String slug) {
        return versions.findAll().stream().filter(v -> v.getSlug().equals(slug)).findFirst().orElseThrow().getId();
    }

    private void fill(long id, Integer weightKg, String powerCv, List<ConsumptionFigure> consumption) {
        TechnicalSheet s = sheets.findById(id).orElseThrow();
        Engine e = s.engine();
        Engine engine = new Engine(e.position(), e.layout(), e.code(), e.cylinders(), e.cylinderArrangement(),
                e.displacementCc(), e.boreMm(), e.strokeMm(), e.compressionRatio(), e.valvesPerCylinder(),
                e.valvetrain(), e.camDrive(), e.aspiration(), e.fuelSystem(),
                powerCv == null ? null : new BigDecimal(powerCv), null, null, null, null, null, null, null, null);
        Dimensions dims = new Dimensions(null, null, null, null, null, null, weightKg, null, null, null, null, null);
        s.replace(s.performance(), engine, s.drive(), s.chassis(), dims, consumption);
    }

    private static ConsumptionFigure fig(Energy energy, String city) {
        return new ConsumptionFigure(energy, new BigDecimal(city), null);
    }
}
