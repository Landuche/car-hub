package dev.carhub.catalog.web;

import dev.carhub.catalog.domain.Enums.VersionStatus;
import dev.carhub.catalog.domain.TechnicalSheet;
import dev.carhub.catalog.repository.BrandRepository;
import dev.carhub.catalog.repository.CarModelRepository;
import dev.carhub.catalog.repository.TechnicalSheetRepository;
import dev.carhub.catalog.repository.VersionRepository;
import dev.carhub.catalog.repository.VersionSpecs;
import dev.carhub.catalog.web.CatalogDtos.BrandDto;
import dev.carhub.catalog.web.CatalogDtos.ModelDto;
import dev.carhub.catalog.web.CatalogDtos.SheetDto;
import dev.carhub.catalog.web.CatalogDtos.VersionDetail;
import dev.carhub.catalog.web.CatalogDtos.VersionSummary;
import dev.carhub.shared.web.NotFoundException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional(readOnly = true)
public class CatalogQueryService {

    private final BrandRepository brands;
    private final CarModelRepository models;
    private final VersionRepository versions;
    private final TechnicalSheetRepository sheets;

    public CatalogQueryService(BrandRepository brands, CarModelRepository models,
                               VersionRepository versions, TechnicalSheetRepository sheets) {
        this.brands = brands;
        this.models = models;
        this.versions = versions;
        this.sheets = sheets;
    }

    public Page<VersionSummary> search(VersionSpecs.Filter filter, Pageable pageable) {
        return versions.findAll(VersionSpecs.matching(filter), pageable).map(VersionSummary::of);
    }

    public VersionDetail detail(Long id) {
        var version = versions.findWithModelById(id)
                .filter(v -> v.getStatus() == VersionStatus.ACTIVE)
                .orElseThrow(() -> new NotFoundException("Versão " + id + " não encontrada"));
        var sheet = sheets.findById(id).orElseGet(() -> TechnicalSheet.emptyFor(version));
        return VersionDetail.of(version, SheetDto.of(sheet), sheet.metrics());
    }

    public List<BrandDto> brands() {
        return brands.findAllByOrderByNameAsc().stream().map(BrandDto::of).toList();
    }

    public List<ModelDto> modelsOf(Long brandId) {
        if (!brands.existsById(brandId)) {
            throw new NotFoundException("Marca " + brandId + " não encontrada");
        }
        return models.findByBrandIdOrderByNameAsc(brandId).stream().map(ModelDto::of).toList();
    }

    public List<VersionSummary> versionsOf(Long modelId) {
        if (!models.existsById(modelId)) {
            throw new NotFoundException("Modelo " + modelId + " não encontrado");
        }
        return versions.findByModelIdAndStatusOrderByModelYearDescNameAsc(modelId, VersionStatus.ACTIVE)
                .stream().map(VersionSummary::of).toList();
    }
}
