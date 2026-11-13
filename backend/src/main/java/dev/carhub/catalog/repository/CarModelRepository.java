package dev.carhub.catalog.repository;

import dev.carhub.catalog.domain.CarModel;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CarModelRepository extends JpaRepository<CarModel, Long> {

    List<CarModel> findByBrandIdOrderByNameAsc(Long brandId);

    boolean existsByBrandIdAndSlug(Long brandId, String slug);
}
