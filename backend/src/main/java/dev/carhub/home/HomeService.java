package dev.carhub.home;

import dev.carhub.catalog.domain.Enums.BodyType;
import dev.carhub.catalog.web.CatalogDtos.VersionSummary;
import dev.carhub.catalog.web.CatalogQueryService;
import dev.carhub.views.ViewService;
import dev.carhub.views.ViewStore;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

/**
 * O que a home mostra, escolhido pelos dados (nada fixo no código):
 * <ul>
 *   <li>vitrine: as 20 versões mais relevantes com foto e ficha (o front sorteia uma);</li>
 *   <li>atalhos: os 4 modelos mais vistos;</li>
 *   <li>destaque: o par mais comparado do mês (+ o carro mais comparado com eles);
 *       sem comparativos ainda, carros da mesma carroceria com preço FIPE parecido.</li>
 * </ul>
 * "Relevante" = visitas do último mês, depois as de sempre, depois o ano. Sem visitas,
 * tudo cai no ano: a home funciona desde o primeiro dia e vai se ajustando sozinha.
 */
@Service
public class HomeService {

    static final int SPOTLIGHT = 20;
    static final int MODELS = 4;
    static final int FEATURED = 3;

    private final JdbcClient db;
    private final CatalogQueryService catalog;
    private final ViewStore views;
    private final ViewService clock;

    public HomeService(JdbcClient db, CatalogQueryService catalog, ViewStore views, ViewService clock) {
        this.db = db;
        this.catalog = catalog;
        this.views = views;
        this.clock = clock;
    }

    public record QuickModel(long id, String name, String brand) {
    }

    public record Home(List<VersionSummary> spotlight, List<QuickModel> models, List<VersionSummary> featured) {
    }

    public Home home() {
        List<VersionSummary> spotlight = catalog.summaries(db.sql("""
                        SELECT v.id FROM car_version v
                        JOIN technical_sheet s ON s.version_id = v.id
                        WHERE v.status = 'ACTIVE' AND v.main_photo IS NOT NULL
                          AND (s.power_cv IS NOT NULL OR s.power_cv_ethanol IS NOT NULL)
                        ORDER BY v.month_views DESC, v.total_views DESC, v.model_year DESC, v.id DESC
                        LIMIT :n
                        """).param("n", SPOTLIGHT).query(Long.class).list());

        List<QuickModel> models = db.sql("""
                        SELECT m.id, m.name, b.name AS brand FROM car_model m
                        JOIN brand b ON b.id = m.brand_id
                        JOIN car_version v ON v.model_id = m.id AND v.status = 'ACTIVE'
                        GROUP BY m.id, m.name, b.name
                        ORDER BY sum(v.month_views) DESC, sum(v.total_views) DESC, max(v.model_year) DESC, m.id
                        LIMIT :n
                        """).param("n", MODELS)
                .query((rs, n) -> new QuickModel(rs.getLong("id"), rs.getString("name"), rs.getString("brand"))).list();

        return new Home(spotlight, models, featured(spotlight));
    }

    private List<VersionSummary> featured(List<VersionSummary> spotlight) {
        var top = views.topPairs(clock.today(), 1);
        if (!top.isEmpty()) {
            ViewStore.Pair p = top.getFirst();
            List<Long> ids = new ArrayList<>(List.of(p.a(), p.b()));
            views.relatedPairs(ids, clock.today(), 1).stream()
                    .flatMap(r -> Stream.of(r.a(), r.b()))
                    .filter(id -> !ids.contains(id))
                    .findFirst().ifPresent(ids::add);
            List<VersionSummary> cars = catalog.summaries(ids);
            if (cars.size() >= 2) {
                return cars;
            }
        }
        return sameSegment(spotlight);
    }

    /**
     * Sem comparativos: a carroceria com mais carros entre os relevantes; o mais
     * relevante dela e os dois com o preço FIPE mais perto do dele.
     */
    static List<VersionSummary> sameSegment(List<VersionSummary> candidates) {
        Map<BodyType, List<VersionSummary>> byBody = new LinkedHashMap<>();
        candidates.forEach(v -> byBody.computeIfAbsent(v.bodyType(), b -> new ArrayList<>()).add(v));
        return byBody.values().stream()
                .filter(g -> g.size() >= 2)
                .max(Comparator.comparingInt(List::size)) // empate: a carroceria que apareceu primeiro
                .map(g -> {
                    VersionSummary anchor = g.getFirst();
                    Long price = anchor.fipePriceCents();
                    List<VersionSummary> rest = g.subList(1, g.size()).stream()
                            .sorted(Comparator.comparingLong(v -> distance(price, v.fipePriceCents())))
                            .limit(FEATURED - 1)
                            .toList();
                    return Stream.concat(Stream.of(anchor), rest.stream()).toList();
                })
                .orElse(List.of());
    }

    /** Distância de preço; sem preço de um dos lados, vai para o fim (mantendo a ordem de relevância). */
    private static long distance(Long anchor, Long other) {
        return anchor == null || other == null ? Long.MAX_VALUE : Math.abs(anchor - other);
    }
}
