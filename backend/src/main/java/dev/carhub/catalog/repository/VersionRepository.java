package dev.carhub.catalog.repository;

import dev.carhub.catalog.domain.Version;
import dev.carhub.catalog.domain.Enums.VersionStatus;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.List;
import java.util.Optional;

public interface VersionRepository extends JpaRepository<Version, Long>, JpaSpecificationExecutor<Version> {

    @EntityGraph(attributePaths = {"model", "model.brand"})
    Optional<Version> findWithModelById(Long id);

    @EntityGraph(attributePaths = {"model", "model.brand"})
    List<Version> findWithModelByIdIn(java.util.Collection<Long> ids);

    @EntityGraph(attributePaths = {"model", "model.brand"})
    List<Version> findByModelIdAndStatusOrderByModelYearDescNameAsc(Long modelId, VersionStatus status);

    Optional<Version> findByModelIdAndModelYearAndSlug(Long modelId, short modelYear, String slug);

    boolean existsByModelIdAndModelYearAndSlug(Long modelId, short modelYear, String slug);

    boolean existsByModelIdAndModelYearAndSlugAndIdNot(Long modelId, short modelYear, String slug, Long id);
}
