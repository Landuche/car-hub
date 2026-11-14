package dev.carhub.review;

import dev.carhub.review.ReviewService.Review;
import dev.carhub.review.ReviewService.ReviewInput;
import dev.carhub.review.ReviewService.ReviewPage;
import dev.carhub.review.ReviewService.Summary;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ReviewController {

    private final ReviewService reviews;

    public ReviewController(ReviewService reviews) {
        this.reviews = reviews;
    }

    // ---- público ------------------------------------------------------------

    @GetMapping("/api/versions/{id}/reviews")
    public ReviewPage ofVersion(@PathVariable long id, @RequestParam(defaultValue = "0") int page,
                                @RequestParam(defaultValue = "10") int size) {
        return reviews.ofVersion(id, page, size);
    }

    @GetMapping("/api/versions/{id}/reviews/summary")
    public Summary summary(@PathVariable long id) {
        return reviews.summary(id);
    }

    @GetMapping("/api/users/{slug}/reviews")
    public ReviewPage ofUser(@PathVariable String slug, @RequestParam(defaultValue = "0") int page,
                             @RequestParam(defaultValue = "10") int size) {
        return reviews.ofUser(slug, page, size);
    }

    // ---- a minha avaliação (logado) -------------------------------------------

    /** 204 quando ainda não avaliou. */
    @GetMapping("/api/me/reviews/{versionId}")
    public ResponseEntity<Review> mine(@AuthenticationPrincipal Jwt jwt, @PathVariable long versionId) {
        return reviews.mine(userId(jwt), versionId).map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    @PutMapping("/api/me/reviews/{versionId}")
    public Review save(@AuthenticationPrincipal Jwt jwt, @PathVariable long versionId,
                       @Valid @RequestBody ReviewInput in) {
        return reviews.save(userId(jwt), versionId, in);
    }

    @DeleteMapping("/api/me/reviews/{versionId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal Jwt jwt, @PathVariable long versionId) {
        reviews.delete(userId(jwt), versionId);
    }

    // ---- moderação ------------------------------------------------------------

    @DeleteMapping("/api/admin/reviews/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void moderate(@PathVariable long id) {
        reviews.deleteAsAdmin(id);
    }

    private static long userId(Jwt jwt) {
        return Long.parseLong(jwt.getSubject());
    }
}
