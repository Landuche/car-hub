package dev.carhub.user;

import dev.carhub.user.UserDtos.Me;
import dev.carhub.user.UserDtos.ProfileInput;
import dev.carhub.user.UserDtos.PublicProfile;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;

@RestController
public class UserController {

    private final UserService users;

    public UserController(UserService users) {
        this.users = users;
    }

    /** Perfil público (sem e-mail). Garagem e avaliações entram aqui nos próximos marcos. */
    @GetMapping("/api/users/{slug}")
    public PublicProfile profile(@PathVariable String slug) {
        return users.profile(slug);
    }

    @GetMapping("/api/me")
    public Me me(@AuthenticationPrincipal Jwt jwt) {
        return users.me(id(jwt));
    }

    @PutMapping("/api/me")
    public Me update(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody ProfileInput in) {
        return users.update(id(jwt), in);
    }

    /** multipart/form-data com o campo "file" (JPG ou PNG); vira um quadrado de 512 px. */
    @PostMapping(path = "/api/me/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Me photo(@AuthenticationPrincipal Jwt jwt, @RequestParam("file") MultipartFile file) throws IOException {
        return users.replacePhoto(id(jwt), file.getBytes());
    }

    @DeleteMapping("/api/me/photo")
    public Me removePhoto(@AuthenticationPrincipal Jwt jwt) {
        return users.removePhoto(id(jwt));
    }

    private static long id(Jwt jwt) {
        return Long.parseLong(jwt.getSubject());
    }
}
