package dev.carhub.auth;

import dev.carhub.shared.web.Slugs;
import dev.carhub.user.User;
import dev.carhub.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Garante o admin ao subir, a partir do ambiente:
 * <ul>
 *   <li>{@code ADMIN_EMAIL} de uma conta que já existe → ela vira ADMIN (cadastre-se pelo site e reinicie).</li>
 *   <li>{@code ADMIN_EMAIL} + {@code ADMIN_PASSWORD} sem conta → cria o admin com essa senha.</li>
 * </ul>
 * Nunca rebaixa ninguém nem troca senha de conta existente.
 */
@Component
class AdminBootstrap implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminBootstrap.class);

    private final AuthProperties props;
    private final UserRepository users;
    private final PasswordEncoder passwords;

    AdminBootstrap(AuthProperties props, UserRepository users, PasswordEncoder passwords) {
        this.props = props;
        this.users = users;
        this.passwords = passwords;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        String email = props.adminEmail() == null ? "" : props.adminEmail().trim();
        if (email.isEmpty()) {
            if (users.count() > 0 && !users.existsByRole(User.Role.ADMIN)) {
                log.info("Nenhum ADMIN: defina ADMIN_EMAIL com o e-mail da sua conta e reinicie.");
            }
            return;
        }
        users.findByEmail(email).ifPresentOrElse(u -> {
            if (u.getRole() != User.Role.ADMIN) {
                u.promote(User.Role.ADMIN);
                log.info("Conta {} promovida a ADMIN (ADMIN_EMAIL).", u.getSlug());
            }
        }, () -> {
            String password = props.adminPassword();
            if (password == null || password.length() < 8) {
                log.info("ADMIN_EMAIL definido, mas a conta não existe: cadastre-se pelo site com esse e-mail "
                        + "e reinicie (ou defina ADMIN_PASSWORD com 8+ caracteres para criar agora).");
                return;
            }
            String slug = Slugs.of("admin");
            for (int i = 2; users.existsBySlug(slug); i++) {
                slug = "admin-" + i;
            }
            User u = new User("Admin", slug, email, passwords.encode(password));
            u.promote(User.Role.ADMIN);
            users.save(u);
            log.info("Admin criado a partir de ADMIN_EMAIL/ADMIN_PASSWORD.");
        });
    }
}
