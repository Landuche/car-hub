package dev.carhub.auth;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Sem JWT_SECRET, a chave nasce num arquivo na primeira subida e é reaproveitada depois. */
class JwtKeyFileTest {

    @TempDir
    Path dir;

    @Test
    void createsOnceAndReusesAfterwards() {
        Path file = dir.resolve("keys/jwt.key");
        byte[] first = JwtKeyFile.readOrCreate(file);
        assertThat(first).hasSize(JwtKeyFile.BYTES);
        assertThat(file).exists();
        assertThat(JwtKeyFile.readOrCreate(file)).isEqualTo(first);
        assertThat(JwtKeyFile.readOrCreate(dir.resolve("outra.key"))).isNotEqualTo(first);
    }

    @Test
    void refusesAShortKey() throws Exception {
        Path file = dir.resolve("curta.key");
        Files.writeString(file, "YWJj");
        assertThatThrownBy(() -> JwtKeyFile.readOrCreate(file)).hasMessageContaining("curta demais");
    }
}
