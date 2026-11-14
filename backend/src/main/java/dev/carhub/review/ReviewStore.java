package dev.carhub.review;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.Arrays;
import java.util.Collection;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

/** SQL das avaliações. Médias e distribuição saem do banco. */
@Repository
public class ReviewStore {

    public record Author(String name, String slug, String photoUrl) {
    }

    /** Versão avaliada (para a lista do perfil). */
    public record ReviewedVersion(Long id, String brand, String model, String name, int year) {
    }

    /** @param scores só os critérios preenchidos */
    public record ReviewRow(Long id, Long versionId, Long userId, Author author, ReviewedVersion version,
                            BigDecimal overall, Map<Criterion, Integer> scores, String text, boolean owned,
                            Instant createdAt, Instant updatedAt) {
    }

    /** Média geral com uma casa e quantidade. */
    public record Stats(BigDecimal average, int count) {
    }

    private static final String CRITERIA_COLUMNS = Arrays.stream(Criterion.values())
            .map(c -> "r." + c.column()).collect(Collectors.joining(", "));

    private static final String SELECT = """
            SELECT r.id, r.version_id, r.user_id, r.score, r.body, r.owned, r.created_at, r.updated_at, %s,
                   u.name AS user_name, u.slug AS user_slug, u.photo AS user_photo,
                   b.name AS brand, m.name AS model, v.name AS version_name, v.model_year
            FROM review r
            JOIN app_user u ON u.id = r.user_id
            JOIN car_version v ON v.id = r.version_id
            JOIN car_model m ON m.id = v.model_id
            JOIN brand b ON b.id = m.brand_id
            """.formatted(CRITERIA_COLUMNS);

    private final JdbcClient db;

    public ReviewStore(JdbcClient db) {
        this.db = db;
    }

    /** Cria ou substitui a avaliação do usuário para a versão. Critério ausente = "não sei" (null). */
    void upsert(long userId, long versionId, BigDecimal overall, Map<Criterion, Integer> scores, String text,
                boolean owned) {
        String cols = Arrays.stream(Criterion.values()).map(Criterion::column).collect(Collectors.joining(", "));
        String params = Arrays.stream(Criterion.values()).map(c -> ":" + c.column()).collect(Collectors.joining(", "));
        String updates = Arrays.stream(Criterion.values()).map(c -> c.column() + " = EXCLUDED." + c.column())
                .collect(Collectors.joining(", "));
        var spec = db.sql("""
                INSERT INTO review (user_id, version_id, score, body, owned, %s)
                VALUES (:u, :v, :s, :b, :o, %s)
                ON CONFLICT (user_id, version_id)
                DO UPDATE SET score = EXCLUDED.score, body = EXCLUDED.body, owned = EXCLUDED.owned, %s, updated_at = now()
                """.formatted(cols, params, updates))
                .param("u", userId).param("v", versionId).param("s", overall).param("b", text).param("o", owned);
        for (Criterion c : Criterion.values()) {
            spec = spec.param(c.column(), scores.get(c), java.sql.Types.SMALLINT);
        }
        spec.update();
    }

    boolean delete(long userId, long versionId) {
        return db.sql("DELETE FROM review WHERE user_id = :u AND version_id = :v")
                .param("u", userId).param("v", versionId).update() > 0;
    }

    boolean deleteById(long id) {
        return db.sql("DELETE FROM review WHERE id = :id").param("id", id).update() > 0;
    }

    Optional<ReviewRow> mine(long userId, long versionId) {
        return db.sql(SELECT + " WHERE r.user_id = :u AND r.version_id = :v")
                .param("u", userId).param("v", versionId)
                .query((rs, n) -> row(rs)).optional();
    }

    /** Mais recentes primeiro. */
    List<ReviewRow> ofVersion(long versionId, int limit, long offset) {
        return db.sql(SELECT + " WHERE r.version_id = :v ORDER BY r.created_at DESC, r.id DESC LIMIT :l OFFSET :o")
                .param("v", versionId).param("l", limit).param("o", offset)
                .query((rs, n) -> row(rs)).list();
    }

    List<ReviewRow> ofUser(long userId, int limit, long offset) {
        return db.sql(SELECT + " WHERE r.user_id = :u ORDER BY r.created_at DESC, r.id DESC LIMIT :l OFFSET :o")
                .param("u", userId).param("l", limit).param("o", offset)
                .query((rs, n) -> row(rs)).list();
    }

    long countOfVersion(long versionId) {
        return db.sql("SELECT count(*) FROM review WHERE version_id = :v").param("v", versionId).query(Long.class).single();
    }

    long countOfUser(long userId) {
        return db.sql("SELECT count(*) FROM review WHERE user_id = :u").param("u", userId).query(Long.class).single();
    }

    /** Quantas avaliações em cada nota geral arredondada (índice 0 a 10). */
    int[] distribution(long versionId) {
        int[] d = new int[11];
        db.sql("SELECT round(score)::int AS s, count(*) AS n FROM review WHERE version_id = :v GROUP BY round(score)")
                .param("v", versionId)
                .query(rs -> {
                    d[rs.getInt("s")] = rs.getInt("n");
                });
        return d;
    }

    /** Média geral e quantidade de cada versão pedida (uma query só, para listagens). */
    public Map<Long, Stats> stats(Collection<Long> versionIds) {
        Map<Long, Stats> out = new HashMap<>();
        if (versionIds.isEmpty()) {
            return out;
        }
        db.sql("SELECT version_id, avg(score) AS avg, count(*) AS n FROM review WHERE version_id IN (:ids) GROUP BY version_id")
                .param("ids", versionIds)
                .query(rs -> {
                    out.put(rs.getLong("version_id"), new Stats(
                            rs.getBigDecimal("avg").setScale(1, RoundingMode.HALF_UP), rs.getInt("n")));
                });
        return out;
    }

    /** Média de cada critério (só entre quem avaliou aquele critério), por versão. */
    public Map<Long, Map<Criterion, BigDecimal>> criteria(Collection<Long> versionIds) {
        Map<Long, Map<Criterion, BigDecimal>> out = new HashMap<>();
        if (versionIds.isEmpty()) {
            return out;
        }
        String avgs = Arrays.stream(Criterion.values())
                .map(c -> "avg(" + c.column() + ") AS " + c.column()).collect(Collectors.joining(", "));
        db.sql("SELECT version_id, " + avgs + " FROM review WHERE version_id IN (:ids) GROUP BY version_id")
                .param("ids", versionIds)
                .query(rs -> {
                    Map<Criterion, BigDecimal> m = new EnumMap<>(Criterion.class);
                    for (Criterion c : Criterion.values()) {
                        BigDecimal v = rs.getBigDecimal(c.column());
                        if (v != null) {
                            m.put(c, v.setScale(1, RoundingMode.HALF_UP));
                        }
                    }
                    out.put(rs.getLong("version_id"), m);
                });
        return out;
    }

    private static ReviewRow row(ResultSet rs) throws SQLException {
        String photo = rs.getString("user_photo");
        Map<Criterion, Integer> scores = new EnumMap<>(Criterion.class);
        for (Criterion c : Criterion.values()) {
            int v = rs.getInt(c.column());
            if (!rs.wasNull()) {
                scores.put(c, v);
            }
        }
        return new ReviewRow(rs.getLong("id"), rs.getLong("version_id"), rs.getLong("user_id"),
                new Author(rs.getString("user_name"), rs.getString("user_slug"), photo == null ? null : "/media/" + photo),
                new ReviewedVersion(rs.getLong("version_id"), rs.getString("brand"), rs.getString("model"),
                        rs.getString("version_name"), rs.getInt("model_year")),
                rs.getBigDecimal("score").setScale(1, RoundingMode.HALF_UP), scores, rs.getString("body"),
                rs.getBoolean("owned"), rs.getTimestamp("created_at").toInstant(), rs.getTimestamp("updated_at").toInstant());
    }
}
