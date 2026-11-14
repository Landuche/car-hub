package dev.carhub.catalog.repository;

import dev.carhub.catalog.domain.Brand;
import dev.carhub.catalog.domain.CarModel;
import dev.carhub.catalog.domain.Enums.BodyType;
import dev.carhub.catalog.domain.Enums.Fuel;
import dev.carhub.catalog.domain.Enums.VersionStatus;
import dev.carhub.catalog.domain.Version;
import jakarta.persistence.criteria.Fetch;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

/**
 * Filtros da busca de versões. Texto livre é quebrado em termos e cada termo
 * precisa casar com marca, modelo, versão, geração ou ano ("bmw 323 1999").
 */
public final class VersionSpecs {

    private VersionSpecs() {
    }

    public record Filter(String q, Long brandId, Long modelId, BodyType body, Integer yearFrom, Integer yearTo, Fuel fuel) {
    }

    @SuppressWarnings("unchecked")
    public static Specification<Version> matching(Filter f) {
        return (root, query, cb) -> {
            List<Predicate> and = new ArrayList<>();
            Join<Version, CarModel> model;
            Join<CarModel, Brand> brand;
            boolean countQuery = query != null
                    && (query.getResultType() == Long.class || query.getResultType() == long.class);
            if (countQuery) {
                model = root.join("model", JoinType.INNER);
                brand = model.join("brand", JoinType.INNER);
            } else {
                // Fetch join: a listagem já traz modelo e marca (sem N+1).
                Fetch<Version, CarModel> modelFetch = root.fetch("model", JoinType.INNER);
                Fetch<CarModel, Brand> brandFetch = modelFetch.fetch("brand", JoinType.INNER);
                model = (Join<Version, CarModel>) modelFetch;
                brand = (Join<CarModel, Brand>) brandFetch;
            }

            and.add(cb.equal(root.get("status"), VersionStatus.ACTIVE));

            for (String term : terms(f.q())) {
                String like = "%" + term + "%";
                List<Predicate> or = new ArrayList<>(List.of(
                        cb.like(cb.lower(brand.get("name")), like),
                        cb.like(cb.lower(model.get("name")), like),
                        cb.like(cb.lower(root.get("name")), like),
                        cb.like(cb.lower(root.get("generation")), like)
                ));
                // Termo de 4 dígitos também pode ser o ano-modelo ("bmw 1999").
                if (term.matches("\\d{4}")) {
                    or.add(cb.equal(root.get("modelYear"), Short.parseShort(term)));
                }
                and.add(cb.or(or.toArray(Predicate[]::new)));
            }
            if (f.brandId() != null) {
                and.add(cb.equal(brand.get("id"), f.brandId()));
            }
            if (f.modelId() != null) {
                and.add(cb.equal(model.get("id"), f.modelId()));
            }
            if (f.body() != null) {
                and.add(cb.equal(model.get("bodyType"), f.body()));
            }
            if (f.yearFrom() != null) {
                and.add(cb.greaterThanOrEqualTo(root.get("modelYear"), f.yearFrom().shortValue()));
            }
            if (f.yearTo() != null) {
                and.add(cb.lessThanOrEqualTo(root.get("modelYear"), f.yearTo().shortValue()));
            }
            if (f.fuel() != null) {
                and.add(cb.equal(root.get("fuel"), f.fuel()));
            }
            return cb.and(and.toArray(Predicate[]::new));
        };
    }

    static List<String> terms(String q) {
        if (q == null || q.isBlank()) {
            return List.of();
        }
        return Arrays.stream(q.trim().toLowerCase(Locale.ROOT).split("\\s+"))
                .map(t -> t.replace("%", "").replace("_", ""))
                .filter(t -> !t.isEmpty())
                .limit(6)
                .toList();
    }
}
