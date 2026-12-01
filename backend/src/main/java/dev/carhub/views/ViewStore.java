package dev.carhub.views;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;

/** Contadores de visita (por versão e por par comparado), agregados por dia. */
@Repository
public class ViewStore {

    /** Janela do "famoso agora". */
    public static final int MONTH_DAYS = 30;

    private final JdbcClient db;

    public ViewStore(JdbcClient db) {
        this.db = db;
    }

    /** Conta uma visita; versão inexistente ou arquivada não conta. */
    @Transactional
    public boolean recordVersion(long versionId, LocalDate day) {
        int updated = db.sql("""
                        UPDATE car_version SET total_views = total_views + 1, month_views = month_views + 1
                        WHERE id = :v AND status = 'ACTIVE'
                        """).param("v", versionId).update();
        if (updated == 0) {
            return false;
        }
        db.sql("""
                INSERT INTO version_view_daily (version_id, day, views) VALUES (:v, :d, 1)
                ON CONFLICT (version_id, day) DO UPDATE SET views = version_view_daily.views + 1
                """).param("v", versionId).param("d", day).update();
        return true;
    }

    /** Conta um comparativo: cada par de versões ativas ganha uma visita. */
    @Transactional
    public void recordCompare(Collection<Long> ids, LocalDate day) {
        List<Long> active = db.sql("SELECT id FROM car_version WHERE id IN (:ids) AND status = 'ACTIVE' ORDER BY id")
                .param("ids", ids).query(Long.class).list();
        for (int i = 0; i < active.size(); i++) {
            for (int j = i + 1; j < active.size(); j++) {
                db.sql("""
                        INSERT INTO compare_view_daily (version_a, version_b, day, views) VALUES (:a, :b, :d, 1)
                        ON CONFLICT (version_a, version_b, day) DO UPDATE SET views = compare_view_daily.views + 1
                        """).param("a", active.get(i)).param("b", active.get(j)).param("d", day).update();
            }
        }
    }

    /** Recalcula month_views (o dia que saiu da janela deixa de contar). */
    @Transactional
    public void refreshMonth(LocalDate today) {
        db.sql("""
                UPDATE car_version v SET month_views = coalesce(m.views, 0)
                FROM car_version c
                LEFT JOIN (SELECT version_id, sum(views)::int AS views FROM version_view_daily
                           WHERE day > :since GROUP BY version_id) m ON m.version_id = c.id
                WHERE v.id = c.id AND v.month_views <> coalesce(m.views, 0)
                """).param("since", today.minusDays(MONTH_DAYS)).update();
    }

    /** Par comparado e a pontuação dele (a < b). */
    public record Pair(long a, long b, long score) {
    }

    /**
     * Pares mais comparados que envolvem alguma das versões, menos os que já estão
     * inteiros dentro do comparativo atual. O último mês conta em dobro.
     */
    public List<Pair> relatedPairs(Collection<Long> ids, LocalDate today, int limit) {
        return db.sql("""
                        SELECT p.version_a, p.version_b,
                               sum(p.views + CASE WHEN p.day > :since THEN p.views ELSE 0 END) AS score
                        FROM compare_view_daily p
                        JOIN car_version va ON va.id = p.version_a AND va.status = 'ACTIVE'
                        JOIN car_version vb ON vb.id = p.version_b AND vb.status = 'ACTIVE'
                        WHERE (p.version_a IN (:ids) OR p.version_b IN (:ids))
                          AND NOT (p.version_a IN (:ids) AND p.version_b IN (:ids))
                        GROUP BY p.version_a, p.version_b
                        ORDER BY score DESC, p.version_a, p.version_b
                        LIMIT :limit
                        """)
                .param("ids", ids).param("since", today.minusDays(MONTH_DAYS)).param("limit", limit)
                .query((rs, n) -> new Pair(rs.getLong(1), rs.getLong(2), rs.getLong(3))).list();
    }

    /** Pares mais comparados do último mês (para o destaque da home). */
    public List<Pair> topPairs(LocalDate today, int limit) {
        return db.sql("""
                        SELECT p.version_a, p.version_b, sum(p.views) AS score
                        FROM compare_view_daily p
                        JOIN car_version va ON va.id = p.version_a AND va.status = 'ACTIVE'
                        JOIN car_version vb ON vb.id = p.version_b AND vb.status = 'ACTIVE'
                        WHERE p.day > :since
                        GROUP BY p.version_a, p.version_b
                        ORDER BY score DESC, p.version_a, p.version_b
                        LIMIT :limit
                        """)
                .param("since", today.minusDays(MONTH_DAYS)).param("limit", limit)
                .query((rs, n) -> new Pair(rs.getLong(1), rs.getLong(2), rs.getLong(3))).list();
    }
}
