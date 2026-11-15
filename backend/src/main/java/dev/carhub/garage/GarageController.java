package dev.carhub.garage;

import dev.carhub.catalog.domain.PhotoAngle;
import dev.carhub.garage.GarageService.AddInput;
import dev.carhub.garage.GarageService.GarageCar;
import dev.carhub.garage.GarageService.GarageCard;
import dev.carhub.garage.GarageService.UpdateInput;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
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
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;

@RestController
public class GarageController {

    public record OrderInput(List<Long> ids) {
    }

    private final GarageService garage;

    public GarageController(GarageService garage) {
        this.garage = garage;
    }

    // ---- público ------------------------------------------------------------------

    @GetMapping("/api/users/{slug}/garage")
    public List<GarageCard> ofUser(@PathVariable String slug) {
        return garage.ofUser(slug);
    }

    @GetMapping("/api/garage/{id}")
    public GarageCar car(@PathVariable long id) {
        return garage.car(id);
    }

    // ---- a minha garagem ------------------------------------------------------------

    @GetMapping("/api/me/garage")
    public List<GarageCard> mine(@AuthenticationPrincipal Jwt jwt) {
        return garage.mine(userId(jwt));
    }

    @PostMapping("/api/me/garage")
    @ResponseStatus(HttpStatus.CREATED)
    public GarageCar add(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody AddInput in) {
        return garage.add(userId(jwt), in);
    }

    @PutMapping("/api/me/garage/{id}")
    public GarageCar update(@AuthenticationPrincipal Jwt jwt, @PathVariable long id, @Valid @RequestBody UpdateInput in) {
        return garage.update(userId(jwt), id, in);
    }

    @DeleteMapping("/api/me/garage/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
        garage.delete(userId(jwt), id);
    }

    @PutMapping("/api/me/garage/order")
    public List<GarageCard> reorder(@AuthenticationPrincipal Jwt jwt, @RequestBody OrderInput in) {
        return garage.reorder(userId(jwt), in.ids());
    }

    /** multipart/form-data com o campo "file" (JPG ou PNG, até 5 MB) e o ângulo opcional. */
    @PostMapping(path = "/api/me/garage/{id}/photos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public GarageCar addPhoto(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
                              @RequestParam("file") MultipartFile file,
                              @RequestParam(required = false) PhotoAngle angle) throws IOException {
        return garage.addPhoto(userId(jwt), id, file.getBytes(), angle);
    }

    /** Ângulo da foto (sem "value" = sem ângulo). */
    @PutMapping("/api/me/garage/{id}/photos/{photoId}/angle")
    public GarageCar setAngle(@AuthenticationPrincipal Jwt jwt, @PathVariable long id, @PathVariable long photoId,
                              @RequestParam(required = false) PhotoAngle value) {
        return garage.setPhotoAngle(userId(jwt), id, photoId, value);
    }

    @DeleteMapping("/api/me/garage/{id}/photos/{photoId}")
    public GarageCar deletePhoto(@AuthenticationPrincipal Jwt jwt, @PathVariable long id, @PathVariable long photoId) {
        return garage.deletePhoto(userId(jwt), id, photoId);
    }

    @PutMapping("/api/me/garage/{id}/cover/{photoId}")
    public GarageCar setCover(@AuthenticationPrincipal Jwt jwt, @PathVariable long id, @PathVariable long photoId) {
        return garage.setCover(userId(jwt), id, photoId);
    }

    private static long userId(Jwt jwt) {
        return Long.parseLong(jwt.getSubject());
    }
}
