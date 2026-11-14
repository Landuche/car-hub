package dev.carhub.auth;

import dev.carhub.user.User;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;

/** Emite o access token: sub = id do usuário, roles = [USER] ou [USER, ADMIN]. */
@Service
public class TokenService {

    public static final String ISSUER = "carhub";

    private final JwtEncoder encoder;
    private final AuthProperties props;

    public TokenService(JwtEncoder encoder, AuthProperties props) {
        this.encoder = encoder;
        this.props = props;
    }

    public record AccessToken(String value, Instant expiresAt) {
    }

    public AccessToken issue(User u) {
        Instant now = Instant.now();
        Instant exp = now.plus(props.accessTtl());
        List<String> roles = u.getRole() == User.Role.ADMIN ? List.of("USER", "ADMIN") : List.of("USER");
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(ISSUER)
                .subject(String.valueOf(u.getId()))
                .issuedAt(now)
                .expiresAt(exp)
                .claim("name", u.getName())
                .claim("roles", roles)
                .build();
        String value = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
        return new AccessToken(value, exp);
    }
}
