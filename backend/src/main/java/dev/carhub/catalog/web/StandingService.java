package dev.carhub.catalog.web;

import dev.carhub.catalog.domain.Enums.BodyType;
import dev.carhub.shared.web.NotFoundException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;

/**
 * "Onde esse carro fica no catálogo": para cada número-chave, o valor dele e o
 * de todos os outros (mesma carroceria quando há carros suficientes; senão, o catálogo todo).
 */
@Service
public class StandingService {

    /** Abaixo disso a comparação por carroceria não diz nada: usa o catálogo inteiro. */
    static final int MIN_PEERS = 4;

    public enum Direction { HIGHER_IS_BETTER, LOWER_IS_BETTER }

    /**
     * @param scope   carroceria usada na comparação (null = catálogo todo)
     * @param values  valores de todas as versões no escopo (inclui a própria), em ordem crescente
     * @param beaten  quantas versões do escopo ficam atrás desta
     */
    public record Metric(String key, Direction direction, BigDecimal value, BodyType scope,
                         List<BigDecimal> values, int beaten) {
    }

    public record Standing(Long versionId, BodyType bodyType, List<Metric> metrics) {
    }

    private record Row(long id, BodyType body, Map<String, BigDecimal> values) {
    }

    private record Def(String key, Direction direction) {
    }

    private static final List<Def> DEFS = List.of(
            new Def("power", Direction.HIGHER_IS_BETTER),
            new Def("torque", Direction.HIGHER_IS_BETTER),
            new Def("accel", Direction.LOWER_IS_BETTER),
            new Def("topSpeed", Direction.HIGHER_IS_BETTER),
            new Def("weightToPower", Direction.LOWER_IS_BETTER),
            new Def("cityConsumption", Direction.HIGHER_IS_BETTER),
            new Def("trunk", Direction.HIGHER_IS_BETTER)
    );

    private final JdbcClient db;

    public StandingService(JdbcClient db) {
        this.db = db;
    }

    public Standing of(Long versionId) {
        List<Row> rows = db.sql("""
                SELECT v.id, m.body_type,
                       greatest(s.power_cv, s.power_cv_ethanol) AS power,
                       greatest(s.torque_kgfm, s.torque_kgfm_ethanol) AS torque, s.accel_0_100_s AS accel,
                       s.top_speed_kmh AS top_speed, s.trunk_l AS trunk,
                       round(s.weight_kg::numeric / NULLIF(greatest(s.power_cv, s.power_cv_ethanol), 0), 2) AS weight_to_power,
                       (SELECT max(c.city) FROM consumption c
                         WHERE c.version_id = v.id AND c.energy <> 'ELECTRICITY') AS city
                FROM car_version v
                JOIN car_model m ON m.id = v.model_id
                LEFT JOIN technical_sheet s ON s.version_id = v.id
                WHERE v.status = 'ACTIVE'
                """)
                .query((rs, n) -> row(rs))
                .list();
        Row me = rows.stream().filter(r -> r.id() == versionId).findFirst()
                .orElseThrow(() -> new NotFoundException("Versão " + versionId + " não encontrada"));

        List<Metric> metrics = new ArrayList<>();
        for (Def d : DEFS) {
            BigDecimal mine = me.values().get(d.key());
            if (mine == null) {
                continue;
            }
            List<BigDecimal> sameBody = values(rows, d.key(), r -> r.body() == me.body());
            boolean byBody = sameBody.size() >= MIN_PEERS;
            List<BigDecimal> scope = byBody ? sameBody : values(rows, d.key(), r -> true);
            if (scope.size() < 2) {
                continue;
            }
            int beaten = (int) scope.stream()
                    .filter(x -> d.direction() == Direction.HIGHER_IS_BETTER ? x.compareTo(mine) < 0 : x.compareTo(mine) > 0)
                    .count();
            metrics.add(new Metric(d.key(), d.direction(), mine, byBody ? me.body() : null, scope, beaten));
        }
        return new Standing(versionId, me.body(), metrics);
    }

    private static List<BigDecimal> values(List<Row> rows, String key, java.util.function.Predicate<Row> filter) {
        return rows.stream().filter(filter).map(r -> r.values().get(key)).filter(Objects::nonNull)
                .sorted(Comparator.naturalOrder()).toList();
    }

    private static Row row(ResultSet rs) throws SQLException {
        Function<String, BigDecimal> col = c -> {
            try {
                BigDecimal b = rs.getBigDecimal(c);
                return b == null ? null : b.stripTrailingZeros().setScale(Math.max(0, Math.min(2, b.stripTrailingZeros().scale())), RoundingMode.HALF_UP);
            } catch (SQLException e) {
                throw new IllegalStateException(e);
            }
        };
        var values = new java.util.HashMap<String, BigDecimal>();
        values.put("power", col.apply("power"));
        values.put("torque", col.apply("torque"));
        values.put("accel", col.apply("accel"));
        values.put("topSpeed", col.apply("top_speed"));
        values.put("weightToPower", col.apply("weight_to_power"));
        values.put("cityConsumption", col.apply("city"));
        values.put("trunk", col.apply("trunk"));
        return new Row(rs.getLong("id"), BodyType.valueOf(rs.getString("body_type")), values);
    }
}
