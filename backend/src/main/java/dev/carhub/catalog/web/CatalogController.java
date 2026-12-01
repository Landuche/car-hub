package dev.carhub.catalog.web;

import dev.carhub.catalog.domain.Enums.BodyType;
import dev.carhub.catalog.domain.Enums.Fuel;
import dev.carhub.catalog.repository.VersionSpecs;
import dev.carhub.catalog.web.CatalogDtos.BrandDto;
import dev.carhub.catalog.web.CatalogDtos.ModelDto;
import dev.carhub.catalog.web.CatalogDtos.VersionDetail;
import dev.carhub.catalog.web.CatalogDtos.VersionSummary;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api")
public class CatalogController {

    private final CatalogQueryService service;
    private final StandingService standing;

    public CatalogController(CatalogQueryService service, StandingService standing) {
        this.service = service;
        this.standing = standing;
    }

    @GetMapping("/versions")
    public Page<VersionSummary> search(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) Long brand,
            @RequestParam(required = false) Long model,
            @RequestParam(required = false) BodyType body,
            @RequestParam(required = false) Integer yearFrom,
            @RequestParam(required = false) Integer yearTo,
            @RequestParam(required = false) Fuel fuel,
            // Padrão = "mais relevantes": visitas do último mês, depois as de sempre, depois o ano.
            // Sem visitas ainda, isso cai no ano (o comportamento antigo).
            @PageableDefault(sort = {"monthViews", "totalViews", "modelYear"}, direction = Sort.Direction.DESC)
            Pageable pageable) {
        return service.search(new VersionSpecs.Filter(q, brand, model, body, yearFrom, yearTo, fuel), pageable);
    }

    @GetMapping("/versions/{id}")
    public VersionDetail version(@PathVariable Long id) {
        return service.detail(id);
    }

    /** Posição da versão no catálogo em cada número-chave (para os gráficos da ficha). */
    @GetMapping("/versions/{id}/standing")
    public StandingService.Standing standing(@PathVariable Long id) {
        return standing.of(id);
    }

    @GetMapping("/brands")
    public List<BrandDto> brands() {
        return service.brands();
    }

    @GetMapping("/brands/{id}/models")
    public List<ModelDto> models(@PathVariable Long id) {
        return service.modelsOf(id);
    }

    @GetMapping("/models/{id}/versions")
    public List<VersionSummary> versions(@PathVariable Long id) {
        return service.versionsOf(id);
    }
}
