package dev.carhub.auth;

import dev.carhub.support.PostgresTestConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThat;

/** Sem JWT_SECRET, a chave é criada uma vez e reaproveitada (sobrevive a reinícios). */
@SpringBootTest
@Import(PostgresTestConfig.class)
@Transactional
class AppSecretsIT {

    @Autowired
    AppSecrets secrets;

    @Test
    void createsOnceAndReusesAfterwards() {
        byte[] first = secrets.getOrCreate("teste", 32);
        assertThat(first).hasSize(32);
        assertThat(secrets.getOrCreate("teste", 32)).isEqualTo(first);
        assertThat(secrets.getOrCreate("outro", 32)).isNotEqualTo(first);
    }
}
