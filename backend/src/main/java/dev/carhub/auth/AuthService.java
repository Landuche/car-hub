package dev.carhub.auth;

import dev.carhub.auth.RefreshTokens.Issued;
import dev.carhub.auth.TokenService.AccessToken;
import dev.carhub.shared.web.Problems;
import dev.carhub.shared.web.Slugs;
import dev.carhub.user.User;
import dev.carhub.user.UserRepository;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.ErrorResponseException;

import java.time.Instant;

/** Cadastro, login, renovação e saída. */
@Service
@Transactional
public class AuthService {

    public record RegisterInput(
            @NotBlank(message = "informe o nome") @Size(min = 2, max = 60, message = "de 2 a 60 caracteres") String name,
            @NotBlank(message = "informe o e-mail") @Email(message = "e-mail inválido") @Size(max = 254) String email,
            @NotBlank(message = "informe a senha") @Size(min = 8, max = 72, message = "de 8 a 72 caracteres") String password
    ) {
    }

    public record LoginInput(@NotBlank String email, @NotBlank String password) {
    }

    /** Resultado de entrar/renovar: o usuário, o access token (vai no corpo) e o refresh (vai no cookie). */
    public record Session(User user, AccessToken access, Issued refresh) {
    }

    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final TokenService tokens;
    private final RefreshTokens refreshTokens;
    private final AuthProperties props;
    private final LoginThrottle throttle;
    /** Usado quando o e-mail não existe, para o login levar o mesmo tempo nos dois casos. */
    private final String dummyHash;

    public AuthService(UserRepository users, PasswordEncoder passwords, TokenService tokens,
                       RefreshTokens refreshTokens, AuthProperties props, LoginThrottle throttle) {
        this.users = users;
        this.passwords = passwords;
        this.tokens = tokens;
        this.refreshTokens = refreshTokens;
        this.props = props;
        this.throttle = throttle;
        this.dummyHash = passwords.encode("senha-que-ninguem-usa");
    }

    public Session register(RegisterInput in) {
        String email = in.email().trim();
        if (users.existsByEmail(email)) {
            throw Problems.conflict("Já existe uma conta com esse e-mail.");
        }
        String name = in.name().trim();
        User u;
        try {
            u = users.saveAndFlush(new User(name, uniqueSlug(name), email, passwords.encode(in.password())));
        } catch (DataIntegrityViolationException e) {
            // Dois cadastros juntos (duplo clique): o índice único decide e o segundo recebe 409, não 500.
            throw Problems.conflict("Já existe uma conta com esse e-mail.");
        }
        return open(u);
    }

    public Session login(LoginInput in, String clientKey) {
        String email = in.email().trim().toLowerCase();
        throttle.check(email, clientKey);
        User u = users.findByEmail(email).orElse(null);
        boolean ok = passwords.matches(in.password(), u == null ? dummyHash : u.getPasswordHash());
        if (u == null || !ok) {
            throttle.failed(email, clientKey);
            throw Problems.unauthorized("E-mail ou senha incorretos.");
        }
        throttle.succeeded(email, clientKey);
        return open(u);
    }

    /**
     * O 401 não desfaz a transação: quando um token revogado é reusado, a revogação da
     * sessão inteira (feita logo antes do erro) precisa ficar gravada.
     */
    @Transactional(noRollbackFor = ErrorResponseException.class)
    public Session refresh(String raw) {
        var rotated = refreshTokens.rotate(raw, Instant.now().plus(props.refreshTtl()), props.rotationGrace())
                .orElseThrow(() -> Problems.unauthorized("Sessão expirada. Entre de novo."));
        User u = users.findById(rotated.userId())
                .orElseThrow(() -> Problems.unauthorized("Sessão expirada. Entre de novo."));
        return new Session(u, tokens.issue(u), rotated.token());
    }

    public void logout(String raw) {
        refreshTokens.revoke(raw);
    }

    /** Troca de senha derruba as outras sessões. */
    public Session changePassword(long userId, String current, String next) {
        User u = users.findById(userId).orElseThrow(() -> Problems.unauthorized("Sessão expirada."));
        if (!passwords.matches(current, u.getPasswordHash())) {
            throw Problems.badRequest("Senha atual incorreta", "Confira a senha atual.");
        }
        u.changePassword(passwords.encode(next));
        refreshTokens.revokeAllOf(userId);
        return open(u);
    }

    private Session open(User u) {
        return new Session(u, tokens.issue(u),
                refreshTokens.create(u.getId(), Instant.now().plus(props.refreshTtl())));
    }

    private String uniqueSlug(String name) {
        String base = Slugs.of(name);
        if (base.isBlank()) {
            base = "usuario";
        }
        base = base.length() > 60 ? base.substring(0, 60) : base;
        String slug = base;
        for (int i = 2; users.existsBySlug(slug); i++) {
            slug = base + "-" + i;
        }
        return slug;
    }
}
