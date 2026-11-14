package dev.carhub.review;

import dev.carhub.catalog.domain.Enums.VersionStatus;
import dev.carhub.catalog.repository.VersionRepository;
import dev.carhub.review.ReviewStore.Author;
import dev.carhub.review.ReviewStore.ReviewRow;
import dev.carhub.review.ReviewStore.ReviewedVersion;
import dev.carhub.shared.web.NotFoundException;
import dev.carhub.shared.web.Problems;
import dev.carhub.user.UserRepository;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
@Transactional
public class ReviewService {

    public static final int MAX_TEXT = 2000;
    public static final int MAX_PAGE = 50;

    /**
     * @param scores nota de 0 a 10 por critério; critério ausente = "não sei". Pelo menos {@link Criterion#MIN_RATED}.
     * @param text   opcional
     */
    public record ReviewInput(
            @NotNull(message = "dê nota para pelo menos 3 critérios")
            Map<Criterion, @Min(value = 0, message = "de 0 a 10") @Max(value = 10, message = "de 0 a 10") Integer> scores,
            @Size(max = MAX_TEXT, message = "até 2.000 caracteres") String text,
            boolean owned
    ) {
    }

    /** O que as telas recebem. {@code overall}: média dos critérios. {@code edited}: mexeu depois de publicar. */
    public record Review(Long id, Author author, ReviewedVersion version, BigDecimal overall,
                         Map<Criterion, Integer> scores, String text, boolean owned, Instant createdAt, boolean edited) {
        static Review of(ReviewRow r) {
            return new Review(r.id(), r.author(), r.version(), r.overall(), r.scores(), r.text(), r.owned(),
                    r.createdAt(), r.updatedAt().isAfter(r.createdAt().plusSeconds(60)));
        }
    }

    public record ReviewPage(List<Review> items, long total, int page, int size, boolean hasMore) {
    }

    /** Resumo da versão: média geral, quantidade, distribuição (0 a 10) e média de cada critério. */
    public record Summary(BigDecimal average, int count, int[] distribution, Map<Criterion, BigDecimal> criteria) {
    }

    private final ReviewStore store;
    private final VersionRepository versions;
    private final UserRepository users;

    public ReviewService(ReviewStore store, VersionRepository versions, UserRepository users) {
        this.store = store;
        this.versions = versions;
        this.users = users;
    }

    @Transactional(readOnly = true)
    public ReviewPage ofVersion(long versionId, int page, int size) {
        activeVersion(versionId);
        int s = Math.clamp(size, 1, MAX_PAGE);
        int p = Math.max(0, page);
        List<Review> items = store.ofVersion(versionId, s, (long) p * s).stream().map(Review::of).toList();
        long total = store.countOfVersion(versionId);
        return new ReviewPage(items, total, p, s, (long) (p + 1) * s < total);
    }

    @Transactional(readOnly = true)
    public ReviewPage ofUser(String slug, int page, int size) {
        long userId = users.findBySlug(slug).orElseThrow(() -> new NotFoundException("Perfil " + slug + " não encontrado")).getId();
        int s = Math.clamp(size, 1, MAX_PAGE);
        int p = Math.max(0, page);
        List<Review> items = store.ofUser(userId, s, (long) p * s).stream().map(Review::of).toList();
        long total = store.countOfUser(userId);
        return new ReviewPage(items, total, p, s, (long) (p + 1) * s < total);
    }

    @Transactional(readOnly = true)
    public Summary summary(long versionId) {
        activeVersion(versionId);
        var stats = store.stats(List.of(versionId)).get(versionId);
        return new Summary(stats == null ? null : stats.average(), stats == null ? 0 : stats.count(),
                store.distribution(versionId), store.criteria(List.of(versionId)).getOrDefault(versionId, Map.of()));
    }

    @Transactional(readOnly = true)
    public Optional<Review> mine(long userId, long versionId) {
        activeVersion(versionId);
        return store.mine(userId, versionId).map(Review::of);
    }

    public Review save(long userId, long versionId, ReviewInput in) {
        activeVersion(versionId);
        Map<Criterion, Integer> scores = new EnumMap<>(Criterion.class);
        if (in.scores() != null) {
            in.scores().forEach((c, v) -> {
                if (c != null && v != null) {
                    scores.put(c, v);
                }
            });
        }
        if (scores.size() < Criterion.MIN_RATED) {
            throw Problems.badRequest("Poucas notas",
                    "Dê nota para pelo menos " + Criterion.MIN_RATED + " critérios (os outros podem ficar em \"não sei\").");
        }
        String text = in.text() == null || in.text().isBlank() ? null : in.text().strip();
        BigDecimal overall = BigDecimal.valueOf(scores.values().stream().mapToInt(Integer::intValue).sum())
                .divide(BigDecimal.valueOf(scores.size()), 1, RoundingMode.HALF_UP);
        store.upsert(userId, versionId, overall, scores, text, in.owned());
        return store.mine(userId, versionId).map(Review::of).orElseThrow();
    }

    public void delete(long userId, long versionId) {
        if (!store.delete(userId, versionId)) {
            throw new NotFoundException("Você ainda não avaliou esta versão");
        }
    }

    /** Moderação. */
    public void deleteAsAdmin(long reviewId) {
        if (!store.deleteById(reviewId)) {
            throw new NotFoundException("Avaliação " + reviewId + " não encontrada");
        }
    }

    private void activeVersion(long id) {
        versions.findById(id).filter(v -> v.getStatus() == VersionStatus.ACTIVE)
                .orElseThrow(() -> new NotFoundException("Versão " + id + " não encontrada"));
    }
}
