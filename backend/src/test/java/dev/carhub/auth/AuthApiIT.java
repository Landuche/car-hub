package dev.carhub.auth;

import com.jayway.jsonpath.JsonPath;
import dev.carhub.support.PostgresTestConfig;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;

/** Cadastro, login, refresh com rotação, saída e perfil. Tudo some no rollback. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("seed")
@Import(PostgresTestConfig.class)
@Transactional
class AuthApiIT {

    @Autowired
    MockMvcTester mvc;

    @Autowired
    org.springframework.jdbc.core.simple.JdbcClient db;

    private MvcTestResult post(String uri, String json) {
        return mvc.post().uri(uri).contentType(MediaType.APPLICATION_JSON).content(json).exchange();
    }

    private MvcTestResult register(String name, String email) {
        return post("/api/auth/register",
                "{\"name\":\"%s\",\"email\":\"%s\",\"password\":\"senha-boa-123\"}".formatted(name, email));
    }

    private static String token(MvcTestResult r) throws Exception {
        return "Bearer " + JsonPath.read(r.getResponse().getContentAsString(StandardCharsets.UTF_8), "$.accessToken");
    }

    private static Cookie refreshCookie(MvcTestResult r) {
        return r.getResponse().getCookie(AuthController.COOKIE);
    }

    @Test
    void registerLogsInAndMeReturnsTheAccount() throws Exception {
        var r = register("Maria Silva", "Maria@Exemplo.dev");
        assertThat(r).hasStatus(HttpStatus.CREATED).bodyJson()
                .hasPathSatisfying("$.user.slug", v -> v.assertThat().isEqualTo("maria-silva"))
                .hasPathSatisfying("$.user.role", v -> v.assertThat().isEqualTo("USER"));

        Cookie c = refreshCookie(r);
        assertThat(c.isHttpOnly()).isTrue();
        assertThat(c.getPath()).isEqualTo("/api/auth");
        assertThat(r.getResponse().getHeader("Set-Cookie")).contains("SameSite=Strict");

        assertThat(mvc.get().uri("/api/me").header("Authorization", token(r))).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.email", v -> v.assertThat().isEqualTo("Maria@Exemplo.dev"));
        assertThat(mvc.get().uri("/api/me")).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void duplicateEmailIgnoresCaseAndSlugsStayUnique() {
        register("Ana", "ana@exemplo.dev");
        assertThat(register("Outra Ana", "ANA@exemplo.dev")).hasStatus(HttpStatus.CONFLICT);
        assertThat(register("Ana", "ana2@exemplo.dev")).bodyJson()
                .hasPathSatisfying("$.user.slug", v -> v.assertThat().isEqualTo("ana-2"));
    }

    @Test
    void invalidInputComesBackPerField() {
        assertThat(post("/api/auth/register", "{\"name\":\"A\",\"email\":\"nao-e-email\",\"password\":\"curta\"}"))
                .hasStatus(HttpStatus.BAD_REQUEST).bodyJson()
                .hasPathSatisfying("$.errors[*].field", v -> v.assertThat().asArray()
                        .contains("name", "email", "password"));
    }

    @Test
    void loginChecksThePasswordWithAGenericMessage() {
        register("Joao", "joao@exemplo.dev");
        var wrong = post("/api/auth/login", "{\"email\":\"joao@exemplo.dev\",\"password\":\"errada-errada\"}");
        var unknown = post("/api/auth/login", "{\"email\":\"ninguem@exemplo.dev\",\"password\":\"errada-errada\"}");
        assertThat(wrong).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(unknown).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(wrong.getResponse().getContentAsByteArray()).isEqualTo(unknown.getResponse().getContentAsByteArray());

        assertThat(post("/api/auth/login", "{\"email\":\"JOAO@exemplo.dev\",\"password\":\"senha-boa-123\"}"))
                .hasStatusOk();
    }

    @Test
    void tooManyFailuresAreThrottled() {
        register("Lia", "lia@exemplo.dev");
        for (int i = 0; i < LoginThrottle.MAX_FAILURES; i++) {
            post("/api/auth/login", "{\"email\":\"lia@exemplo.dev\",\"password\":\"errada-errada\"}");
        }
        assertThat(post("/api/auth/login", "{\"email\":\"lia@exemplo.dev\",\"password\":\"senha-boa-123\"}"))
                .hasStatus(HttpStatus.TOO_MANY_REQUESTS);
    }

    @Test
    void refreshRotatesAndReusingAnOldTokenKillsTheSession() throws Exception {
        Cookie first = refreshCookie(register("Rui", "rui@exemplo.dev"));

        var r1 = mvc.post().uri("/api/auth/refresh").cookie(first).exchange();
        assertThat(r1).hasStatusOk();
        Cookie second = refreshCookie(r1);
        assertThat(second.getValue()).isNotEqualTo(first.getValue());

        // outra aba com o mesmo cookie, segundos depois: ainda vale (mesma sessão)
        var otherTab = mvc.post().uri("/api/auth/refresh").cookie(first).exchange();
        assertThat(otherTab).hasStatusOk();
        assertThat(refreshCookie(otherTab).getValue()).isNotEqualTo(second.getValue());

        // passada a tolerância, reapresentar o primeiro é reuso: derruba a família (inclusive o segundo)
        db.sql("UPDATE refresh_token SET rotated_at = now() - interval '5 minutes' WHERE rotated_at IS NOT NULL").update();
        var reuse = mvc.post().uri("/api/auth/refresh").cookie(first).exchange();
        assertThat(reuse).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(refreshCookie(reuse).getMaxAge()).isZero();
        assertThat(mvc.post().uri("/api/auth/refresh").cookie(second)).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void failuresFromOneIpDontLockTheOwnerOut() {
        register("Lu", "lu@exemplo.dev");
        for (int i = 0; i < LoginThrottle.MAX_FAILURES; i++) {
            mvc.post().uri("/api/auth/login").header("X-Real-IP", "203.0.113.9").contentType(MediaType.APPLICATION_JSON)
                    .content("{\"email\":\"lu@exemplo.dev\",\"password\":\"errada-errada\"}").exchange();
        }
        // de outro IP, a dona entra normalmente
        assertThat(mvc.post().uri("/api/auth/login").header("X-Real-IP", "198.51.100.7").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"lu@exemplo.dev\",\"password\":\"senha-boa-123\"}")).hasStatusOk();
    }

    @Test
    void logoutRevokesTheRefreshToken() {
        Cookie c = refreshCookie(register("Bia", "bia@exemplo.dev"));
        assertThat(mvc.post().uri("/api/auth/logout").cookie(c)).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(mvc.post().uri("/api/auth/refresh").cookie(c)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(mvc.post().uri("/api/auth/refresh")).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void profileIsEditableAndPublicWithoutEmail() throws Exception {
        String t = token(register("Caio", "caio@exemplo.dev"));
        assertThat(mvc.put().uri("/api/me").header("Authorization", t).contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Caio Lima\",\"bio\":\"Dono de um Passat B5.\"}")).hasStatusOk();

        assertThat(mvc.get().uri("/api/users/caio")).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.name", v -> v.assertThat().isEqualTo("Caio Lima"))
                .hasPathSatisfying("$.bio", v -> v.assertThat().isEqualTo("Dono de um Passat B5."))
                .doesNotHavePath("$.email");
        assertThat(mvc.get().uri("/api/users/nao-existe")).hasStatus(HttpStatus.NOT_FOUND);
    }

    @Test
    void changingThePasswordEndsOtherSessions() throws Exception {
        var r = register("Gil", "gil@exemplo.dev");
        Cookie other = refreshCookie(r);
        var changed = mvc.put().uri("/api/auth/password").header("Authorization", token(r))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"current\":\"senha-boa-123\",\"next\":\"outra-senha-456\"}").exchange();
        assertThat(changed).hasStatusOk();
        assertThat(mvc.post().uri("/api/auth/refresh").cookie(other)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(post("/api/auth/login", "{\"email\":\"gil@exemplo.dev\",\"password\":\"outra-senha-456\"}"))
                .hasStatusOk();
    }

    @Test
    void regularUsersCannotReachTheAdmin() throws Exception {
        String t = token(register("Duda", "duda@exemplo.dev"));
        assertThat(mvc.get().uri("/api/admin/session").header("Authorization", t)).hasStatus(HttpStatus.FORBIDDEN);
    }
}
