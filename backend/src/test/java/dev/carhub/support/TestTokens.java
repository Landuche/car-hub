package dev.carhub.support;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;

/**
 * Access tokens para os testes, assinados com o mesmo segredo fixo de
 * src/test/resources/application.properties. Já vêm com o "Bearer ".
 */
public final class TestTokens {

    /** Igual a carhub.auth.jwt-secret dos testes. */
    public static final String SECRET = "segredo-de-teste-com-mais-de-32-caracteres";

    public static final String ADMIN = bearer(0, List.of("USER", "ADMIN"));
    public static final String USER = bearer(0, List.of("USER"));

    private TestTokens() {
    }

    public static String bearer(long userId, List<String> roles) {
        var encoder = new NimbusJwtEncoder(new ImmutableSecret<>(
                new SecretKeySpec(SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256")));
        Instant now = Instant.now();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("carhub").subject(String.valueOf(userId))
                .issuedAt(now).expiresAt(now.plusSeconds(3600))
                .claim("roles", roles)
                .build();
        return "Bearer " + encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
    }
}
