package dev.carhub.auth;

import com.jayway.jsonpath.JsonPath;
import dev.carhub.support.PostgresTestConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;

/** ADMIN_EMAIL + ADMIN_PASSWORD criam o admin ao subir; o token dele abre o /api/admin. */
@SpringBootTest(properties = {
        "carhub.auth.admin-email=chefe@exemplo.dev",
        "carhub.auth.admin-password=senha-do-chefe-123"
})
@AutoConfigureMockMvc
@ActiveProfiles("seed")
@Import(PostgresTestConfig.class)
class AdminBootstrapIT {

    @Autowired
    MockMvcTester mvc;

    @Test
    void createsTheAdminFromTheEnvironment() throws Exception {
        var login = mvc.post().uri("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"chefe@exemplo.dev\",\"password\":\"senha-do-chefe-123\"}").exchange();
        assertThat(login).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.user.role", v -> v.assertThat().isEqualTo("ADMIN"));
        String token = JsonPath.read(login.getResponse().getContentAsString(StandardCharsets.UTF_8), "$.accessToken");
        assertThat(mvc.get().uri("/api/admin/session").header("Authorization", "Bearer " + token))
                .hasStatus(HttpStatus.NO_CONTENT);
    }
}
