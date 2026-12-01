package dev.carhub.catalog.web;

import dev.carhub.catalog.domain.Brand;
import dev.carhub.catalog.domain.CarModel;
import dev.carhub.catalog.domain.Enums.BodyType;
import dev.carhub.catalog.domain.Enums.Fuel;
import dev.carhub.catalog.domain.Enums.Origin;
import dev.carhub.catalog.domain.Enums.Energy;
import dev.carhub.catalog.domain.TechnicalSheet;
import dev.carhub.catalog.domain.Version;
import dev.carhub.catalog.domain.sheet.DerivedMetrics;
import dev.carhub.catalog.domain.sheet.SheetSections.Chassis;
import dev.carhub.catalog.domain.sheet.SheetSections.ConsumptionFigure;
import dev.carhub.catalog.domain.sheet.SheetSections.Dimensions;
import dev.carhub.catalog.domain.sheet.SheetSections.Drive;
import dev.carhub.catalog.domain.sheet.SheetSections.Engine;
import dev.carhub.catalog.domain.sheet.SheetSections.Equipment;
import dev.carhub.catalog.domain.sheet.SheetSections.Performance;
import dev.carhub.fipe.FipeQueryService.Latest;
import dev.carhub.review.Criterion;
import dev.carhub.review.ReviewStore.Stats;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

/**
 * Contratos da API pública do catálogo.
 * Nota dos donos: média com uma casa (null sem avaliações) e quantidade.
 */
public final class CatalogDtos {

    private CatalogDtos() {
    }

    public record BrandDto(Long id, String name, String slug, String country) {
        static BrandDto of(Brand b) {
            return new BrandDto(b.getId(), b.getName(), b.getSlug(), b.getCountry());
        }
    }

    public record ModelDto(Long id, Long brandId, String name, String slug, BodyType bodyType) {
        static ModelDto of(CarModel m) {
            return new ModelDto(m.getId(), m.getBrand().getId(), m.getName(), m.getSlug(), m.getBodyType());
        }
    }

    public record VersionSummary(
            Long id,
            String brand,
            String model,
            String name,
            int year,
            String generation,
            BodyType bodyType,
            Fuel fuel,
            String photoUrl,
            /** Miniatura (640 px) da capa, para cards; sem miniatura, a própria foto. */
            String thumbUrl,
            Long fipePriceCents,
            Double ratingAverage,
            int ratingCount,
            /** Números de vitrine (null quando a ficha não tem). */
            BigDecimal powerCv,
            BigDecimal accel0To100S,
            BigDecimal cityKmL
    ) {
        static VersionSummary of(Version v, Latest fipe, KeySpecsQuery.KeySpecs specs, Stats rating) {
            CarModel m = v.getModel();
            var k = specs == null ? KeySpecsQuery.KeySpecs.EMPTY : specs;
            return new VersionSummary(v.getId(), m.getBrand().getName(), m.getName(), v.getName(),
                    v.getModelYear(), v.getGeneration(), m.getBodyType(), v.getFuel(),
                    Media.url(v.getMainPhoto()),
                    Media.url(v.getMainThumb() != null ? v.getMainThumb() : v.getMainPhoto()), fipe == null ? null : fipe.priceCents(),
                    rating == null ? null : rating.average().doubleValue(), rating == null ? 0 : rating.count(),
                    k.powerCv(), k.accel0To100S(), k.cityKmL());
        }
    }

    public record SheetDto(
            Performance performance,
            Engine engine,
            Drive drive,
            Chassis chassis,
            Dimensions dimensions,
            Equipment equipment,
            List<ConsumptionDto> consumption
    ) {
        static SheetDto of(TechnicalSheet s) {
            return new SheetDto(s.performance(), s.engine(), s.drive(), s.chassis(), s.dimensions(), s.equipment(),
                    s.consumption().stream().map(ConsumptionDto::of).toList());
        }
    }

    /** Consumo de uma fonte de energia, já com a unidade (km/l ou km/kWh). */
    public record ConsumptionDto(Energy energy, BigDecimal city, BigDecimal highway, String unit) {
        static ConsumptionDto of(ConsumptionFigure f) {
            return new ConsumptionDto(f.energy(), f.city(), f.highway(), f.energy().unit());
        }
    }

    public record VersionDetail(
            Long id,
            BrandDto brand,
            ModelDto model,
            String name,
            String slug,
            int year,
            String generation,
            Fuel fuel,
            Origin origin,
            String fipeCode,
            String photoUrl,
            SheetDto sheet,
            DerivedMetrics metrics,
            Long fipePriceCents,
            /** Mês de referência do preço FIPE ("2026-11"). */
            String fipeMonth,
            Double ratingAverage,
            int ratingCount,
            /** Média de cada critério da avaliação (só os que alguém avaliou). */
            Map<Criterion, BigDecimal> ratingCriteria,
            /** Fotos oficiais, na ordem dos ângulos (a primeira é a capa). */
            List<VersionPhotos.CatalogPhoto> photos,
            /** Fotos que os donos autorizaram mostrar (mais recentes primeiro). */
            List<VersionPhotos.OwnerPhoto> ownerPhotos
    ) {
        static VersionDetail of(Version v, SheetDto sheet, DerivedMetrics metrics, Latest fipe, Stats rating,
                                Map<Criterion, BigDecimal> criteria, List<VersionPhotos.CatalogPhoto> photos,
                                List<VersionPhotos.OwnerPhoto> ownerPhotos) {
            CarModel m = v.getModel();
            return new VersionDetail(v.getId(), BrandDto.of(m.getBrand()), ModelDto.of(m), v.getName(), v.getSlug(),
                    v.getModelYear(), v.getGeneration(), v.getFuel(), v.getOrigin(),
                    v.getFipeCode(), photos.isEmpty() ? null : photos.get(0).url(), sheet, metrics,
                    fipe == null ? null : fipe.priceCents(), fipe == null ? null : fipe.month(),
                    rating == null ? null : rating.average().doubleValue(), rating == null ? 0 : rating.count(),
                    criteria == null ? Map.of() : criteria, photos, ownerPhotos);
        }
    }

    /** Converte a chave do ImageStorage em URL pública. */
    static final class Media {
        private Media() {
        }

        static String url(String key) {
            return key == null ? null : "/media/" + key;
        }
    }
}
