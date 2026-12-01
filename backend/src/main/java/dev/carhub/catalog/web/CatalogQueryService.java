package dev.carhub.catalog.web;

import dev.carhub.catalog.domain.Enums.VersionStatus;
import dev.carhub.catalog.domain.TechnicalSheet;
import dev.carhub.catalog.domain.Version;
import dev.carhub.fipe.FipeQueryService;
import dev.carhub.fipe.FipeQueryService.Latest;
import dev.carhub.review.ReviewStore;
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
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;

@Service
@Transactional(readOnly = true)
public class CatalogQueryService {

    private final BrandRepository brands;
    private final CarModelRepository models;
    private final VersionRepository versions;
    private final TechnicalSheetRepository sheets;
    private final FipeQueryService fipe;
    private final KeySpecsQuery keySpecs;
    private final ReviewStore reviews;
    private final VersionPhotos photos;

    public CatalogQueryService(BrandRepository brands, CarModelRepository models, VersionRepository versions,
                               TechnicalSheetRepository sheets, FipeQueryService fipe, KeySpecsQuery keySpecs,
                               ReviewStore reviews, VersionPhotos photos) {
        this.brands = brands;
        this.models = models;
        this.versions = versions;
        this.sheets = sheets;
        this.fipe = fipe;
        this.keySpecs = keySpecs;
        this.reviews = reviews;
        this.photos = photos;
    }

    public Page<VersionSummary> search(VersionSpecs.Filter filter, Pageable pageable) {
        // Desempate estável (id): sem ele, carros com o mesmo ano trocam de lugar entre
        // páginas e a rolagem infinita repete uns e pula outros.
        Pageable stable = PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(),
                pageable.getSort().and(Sort.by(Sort.Direction.DESC, "id")));
        Page<Version> page = versions.findAll(VersionSpecs.matching(filter), stable);
        List<Long> ids = page.map(Version::getId).toList();
        Map<Long, Latest> prices = fipe.latest(ids);
        var specs = keySpecs.of(ids);
        var ratings = reviews.stats(ids);
        return page.map(v -> VersionSummary.of(v, prices.get(v.getId()), specs.get(v.getId()), ratings.get(v.getId())));
    }

    /** Resumos de versões ativas, na ordem pedida (ids inexistentes ou arquivados somem). */
    public List<VersionSummary> summaries(List<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, Version> byId = new java.util.HashMap<>();
        versions.findWithModelByIdIn(ids).stream().filter(v -> v.getStatus() == VersionStatus.ACTIVE)
                .forEach(v -> byId.put(v.getId(), v));
        List<Long> found = ids.stream().filter(byId::containsKey).distinct().toList();
        Map<Long, Latest> prices = fipe.latest(found);
        var specs = keySpecs.of(found);
        var ratings = reviews.stats(found);
        return found.stream()
                .map(id -> VersionSummary.of(byId.get(id), prices.get(id), specs.get(id), ratings.get(id)))
                .toList();
    }

    public VersionDetail detail(Long id) {
        var version = versions.findWithModelById(id)
                .filter(v -> v.getStatus() == VersionStatus.ACTIVE)
                .orElseThrow(() -> new NotFoundException("Versão " + id + " não encontrada"));
        var sheet = sheets.findById(id).orElseGet(() -> TechnicalSheet.emptyFor(version));
        return VersionDetail.of(version, SheetDto.of(sheet), sheet.metrics(), fipe.latest(id).orElse(null),
                reviews.stats(List.of(id)).get(id), reviews.criteria(List.of(id)).get(id),
                photos.catalog(id), photos.owners(id));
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
        List<Version> list = versions.findByModelIdAndStatusOrderByModelYearDescNameAsc(modelId, VersionStatus.ACTIVE);
        List<Long> ids = list.stream().map(Version::getId).toList();
        Map<Long, Latest> prices = fipe.latest(ids);
        var specs = keySpecs.of(ids);
        var ratings = reviews.stats(ids);
        return list.stream()
                .map(v -> VersionSummary.of(v, prices.get(v.getId()), specs.get(v.getId()), ratings.get(v.getId())))
                .toList();
    }
}
