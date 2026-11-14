package dev.carhub.user;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public final class UserDtos {

    private UserDtos() {
    }

    /** O próprio usuário (inclui e-mail e papel). */
    public record Me(Long id, String name, String slug, String email, User.Role role, String bio, String photoUrl,
                     Instant createdAt) {
        public static Me of(User u) {
            return new Me(u.getId(), u.getName(), u.getSlug(), u.getEmail(), u.getRole(), u.getBio(),
                    mediaUrl(u), u.getCreatedAt());
        }
    }

    /** Perfil público: sem e-mail. Garagem e avaliações entram nos próximos marcos. */
    public record PublicProfile(String name, String slug, String bio, String photoUrl, Instant memberSince) {
        public static PublicProfile of(User u) {
            return new PublicProfile(u.getName(), u.getSlug(), u.getBio(), mediaUrl(u), u.getCreatedAt());
        }
    }

    public record ProfileInput(
            @NotBlank(message = "informe o nome") @Size(min = 2, max = 60, message = "de 2 a 60 caracteres") String name,
            @Size(max = 280, message = "até 280 caracteres") String bio
    ) {
    }

    static String mediaUrl(User u) {
        return u.getPhoto() == null ? null : "/media/" + u.getPhoto();
    }
}
