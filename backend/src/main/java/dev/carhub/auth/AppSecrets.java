package dev.carhub.auth;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import java.security.SecureRandom;
import java.util.Base64;

/**
 * Segredos que a aplicação gera sozinha e guarda no banco: o primeiro a subir cria,
 * os próximos reaproveitam (ON CONFLICT cobre duas instâncias subindo juntas).
 */
@Component
class AppSecrets {

    private final JdbcClient db;
    private final SecureRandom random = new SecureRandom();

    AppSecrets(JdbcClient db) {
        this.db = db;
    }

    /** Bytes aleatórios do segredo `name`, criados na primeira chamada e iguais daí em diante. */
    byte[] getOrCreate(String name, int bytes) {
        byte[] fresh = new byte[bytes];
        random.nextBytes(fresh);
        db.sql("INSERT INTO app_secret (name, value) VALUES (:n, :v) ON CONFLICT (name) DO NOTHING")
                .param("n", name).param("v", Base64.getEncoder().encodeToString(fresh)).update();
        String stored = db.sql("SELECT value FROM app_secret WHERE name = :n").param("n", name).query(String.class).single();
        return Base64.getDecoder().decode(stored);
    }
}
