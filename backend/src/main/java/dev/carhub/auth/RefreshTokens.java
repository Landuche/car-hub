package dev.carhub.auth;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;

/**
 * Refresh tokens opacos (256 bits aleatórios). No banco só fica o SHA-256.
 * Rotação: cada uso revoga o atual e emite outro da mesma família. Se alguém
 * apresentar um token já revogado, é sinal de vazamento: a família toda cai.
 */
@Repository
class RefreshTokens {

    private static final SecureRandom RANDOM = new SecureRandom();

    record Issued(String raw, Instant expiresAt) {
    }

    record Rotated(long userId, Issued token) {
    }

    private record Row(long id, long userId, UUID family, Instant expiresAt, Instant revokedAt) {
    }

    private final JdbcClient db;

    RefreshTokens(JdbcClient db) {
        this.db = db;
    }

    Issued create(long userId, Instant expiresAt) {
        return insert(userId, UUID.randomUUID(), expiresAt);
    }

    /** @return o dono e o token novo; vazio se o token não vale (expirado, revogado ou desconhecido) */
    Optional<Rotated> rotate(String raw, Instant newExpiresAt) {
        Optional<Row> found = find(raw);
        if (found.isEmpty()) {
            return Optional.empty();
        }
        Row row = found.get();
        if (row.revokedAt() != null) {
            revokeFamily(row.family()); // reuso de token revogado: derruba a sessão inteira
            return Optional.empty();
        }
        if (row.expiresAt().isBefore(Instant.now())) {
            return Optional.empty();
        }
        // Só revoga se ainda não foi revogado: com dois pedidos simultâneos, só um vence.
        int changed = db.sql("UPDATE refresh_token SET revoked_at = now() WHERE id = :id AND revoked_at IS NULL")
                .param("id", row.id()).update();
        if (changed == 0) {
            return Optional.empty();
        }
        return Optional.of(new Rotated(row.userId(), insert(row.userId(), row.family(), newExpiresAt)));
    }

    void revoke(String raw) {
        find(raw).ifPresent(r -> revokeFamily(r.family()));
    }

    void revokeAllOf(long userId) {
        db.sql("UPDATE refresh_token SET revoked_at = now() WHERE user_id = :u AND revoked_at IS NULL")
                .param("u", userId).update();
    }

    private void revokeFamily(UUID family) {
        db.sql("UPDATE refresh_token SET revoked_at = now() WHERE family = :f AND revoked_at IS NULL")
                .param("f", family).update();
    }

    private Issued insert(long userId, UUID family, Instant expiresAt) {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        db.sql("INSERT INTO refresh_token (user_id, token_hash, family, expires_at) VALUES (:u, :h, :f, :e)")
                .param("u", userId).param("h", hash(raw)).param("f", family)
                .param("e", Timestamp.from(expiresAt))
                .update();
        return new Issued(raw, expiresAt);
    }

    private Optional<Row> find(String raw) {
        if (raw == null || raw.isBlank() || raw.length() > 100) {
            return Optional.empty();
        }
        return db.sql("SELECT id, user_id, family, expires_at, revoked_at FROM refresh_token WHERE token_hash = :h")
                .param("h", hash(raw))
                .query((rs, n) -> new Row(rs.getLong("id"), rs.getLong("user_id"), rs.getObject("family", UUID.class),
                        rs.getTimestamp("expires_at").toInstant(),
                        rs.getTimestamp("revoked_at") == null ? null : rs.getTimestamp("revoked_at").toInstant()))
                .optional();
    }

    static String hash(String raw) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
