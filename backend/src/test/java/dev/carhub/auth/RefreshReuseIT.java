package dev.carhub.auth;

import dev.carhub.support.PostgresTestConfig;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Sem transação de teste em volta: cada pedido commita (ou não) como em produção.
 * Garante que o reuso de um token revogado derruba a sessão de verdade.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestConfig.class)
class RefreshReuseIT {

    @Autowired
    MockMvcTester mvc;

    @Autowired
    JdbcClient db;

    @AfterEach
    void cleanUp() {
        db.sql("DELETE FROM app_user WHERE email = 'reuso@exemplo.dev'").update();
    }

    private Cookie cookie(org.springframework.test.web.servlet.assertj.MvcTestResult r) {
        return r.getResponse().getCookie(AuthController.COOKIE);
    }

    @Test
    void reusingAnOldTokenRevokesTheWholeSessionForReal() {
        Cookie first = cookie(mvc.post().uri("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Reuso\",\"email\":\"reuso@exemplo.dev\",\"password\":\"senha-boa-123\"}").exchange());
        Cookie second = cookie(mvc.post().uri("/api/auth/refresh").cookie(first).exchange());

        db.sql("UPDATE refresh_token SET rotated_at = now() - interval '5 minutes' WHERE rotated_at IS NOT NULL").update();
        assertThat(mvc.post().uri("/api/auth/refresh").cookie(first)).hasStatus(HttpStatus.UNAUTHORIZED);

        // a revogação foi commitada: o token "bom" também não vale mais
        assertThat(db.sql("""
                SELECT count(*) FROM refresh_token t JOIN app_user u ON u.id = t.user_id
                WHERE u.email = 'reuso@exemplo.dev' AND t.revoked_at IS NULL""").query(Long.class).single()).isZero();
        assertThat(mvc.post().uri("/api/auth/refresh").cookie(second)).hasStatus(HttpStatus.UNAUTHORIZED);
    }
}
