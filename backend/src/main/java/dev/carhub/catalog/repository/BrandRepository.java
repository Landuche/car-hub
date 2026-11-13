package dev.carhub.catalog.repository;

import dev.carhub.catalog.domain.Brand;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface BrandRepository extends JpaRepository<Brand, Long> {

    List<Brand> findAllByOrderByNameAsc();

    boolean existsBySlugOrNameIgnoreCase(String slug, String name);
}
