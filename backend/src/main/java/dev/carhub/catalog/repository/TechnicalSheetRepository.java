package dev.carhub.catalog.repository;

import dev.carhub.catalog.domain.TechnicalSheet;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TechnicalSheetRepository extends JpaRepository<TechnicalSheet, Long> {
}
