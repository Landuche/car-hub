package dev.carhub.catalog.web;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;

/** Três números de vitrine por versão (cards da busca), numa query só por página. */
@Repository
class KeySpecsQuery {

    /** @param cityKmL melhor consumo urbano em combustível líquido */
    record KeySpecs(BigDecimal powerCv, BigDecimal accel0To100S, BigDecimal cityKmL) {
        static final KeySpecs EMPTY = new KeySpecs(null, null, null);
    }

    private final JdbcClient db;

    KeySpecsQuery(JdbcClient db) {
        this.db = db;
    }

    Map<Long, KeySpecs> of(Collection<Long> versionIds) {
        Map<Long, KeySpecs> out = new HashMap<>();
        if (versionIds.isEmpty()) {
            return out;
        }
        db.sql("""
                SELECT s.version_id, greatest(s.power_cv, s.power_cv_ethanol) AS power_cv, s.accel_0_100_s,
                       (SELECT max(c.city) FROM consumption c
                         WHERE c.version_id = s.version_id AND c.energy <> 'ELECTRICITY') AS city
                FROM technical_sheet s WHERE s.version_id IN (:ids)
                """)
                .param("ids", versionIds)
                .query(rs -> {
                    out.put(rs.getLong("version_id"), new KeySpecs(rs.getBigDecimal("power_cv"),
                            rs.getBigDecimal("accel_0_100_s"), rs.getBigDecimal("city")));
                });
        return out;
    }
}
