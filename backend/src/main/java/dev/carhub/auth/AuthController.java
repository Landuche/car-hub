package dev.carhub.auth;

import dev.carhub.auth.AuthService.LoginInput;
import dev.carhub.auth.AuthService.RegisterInput;
import dev.carhub.auth.AuthService.Session;
import dev.carhub.user.UserDtos.Me;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.time.Instant;

/**
 * Access token no corpo (o front guarda só em memória); refresh token em cookie
 * HttpOnly + SameSite=Strict restrito a /api/auth (o JavaScript nunca o vê).
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    static final String COOKIE = "carhub_refresh";
    static final String COOKIE_PATH = "/api/auth";

    public record AuthResponse(String accessToken, Instant expiresAt, Me user) {
    }

    public record PasswordInput(
            @NotBlank String current,
            @NotBlank(message = "informe a nova senha") @Size(min = 8, max = 72, message = "de 8 a 72 caracteres") String next
    ) {
    }

    private final AuthService auth;
    private final AuthProperties props;

    public AuthController(AuthService auth, AuthProperties props) {
        this.auth = auth;
        this.props = props;
    }

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterInput in) {
        return respond(HttpStatus.CREATED, auth.register(in));
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginInput in, HttpServletRequest req) {
        return respond(HttpStatus.OK, auth.login(in, clientIp(req)));
    }

    @PostMapping("/refresh")
    public ResponseEntity<?> refresh(@CookieValue(name = COOKIE, required = false) String raw) {
        try {
            return respond(HttpStatus.OK, auth.refresh(raw));
        } catch (ErrorResponseException e) {
            // cookie inválido: além do 401, apaga o cookie para o navegador parar de mandar
            return ResponseEntity.status(e.getStatusCode())
                    .header(HttpHeaders.SET_COOKIE, clear().toString())
                    .body(e.getBody());
        }
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@CookieValue(name = COOKIE, required = false) String raw) {
        auth.logout(raw);
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, clear().toString()).build();
    }

    @PutMapping("/password")
    public ResponseEntity<AuthResponse> changePassword(@AuthenticationPrincipal Jwt jwt,
                                                       @Valid @RequestBody PasswordInput in) {
        return respond(HttpStatus.OK, auth.changePassword(Long.parseLong(jwt.getSubject()), in.current(), in.next()));
    }

    private ResponseEntity<AuthResponse> respond(HttpStatus status, Session s) {
        ResponseCookie cookie = ResponseCookie.from(COOKIE, s.refresh().raw())
                .httpOnly(true)
                .secure(props.secureCookie())
                .sameSite("Strict")
                .path(COOKIE_PATH)
                .maxAge(Duration.between(Instant.now(), s.refresh().expiresAt()))
                .build();
        return ResponseEntity.status(status)
                .header(HttpHeaders.SET_COOKIE, cookie.toString())
                .body(new AuthResponse(s.access().value(), s.access().expiresAt(), Me.of(s.user())));
    }

    /** IP do cliente: o nginx do front manda X-Real-IP; acesso direto à API usa o endereço da conexão. */
    private static String clientIp(HttpServletRequest req) {
        String real = req.getHeader("X-Real-IP");
        return real != null && !real.isBlank() && real.length() <= 45 ? real.trim() : req.getRemoteAddr();
    }

    private ResponseCookie clear() {
        return ResponseCookie.from(COOKIE, "").httpOnly(true).secure(props.secureCookie())
                .sameSite("Strict").path(COOKIE_PATH).maxAge(0).build();
    }
}
