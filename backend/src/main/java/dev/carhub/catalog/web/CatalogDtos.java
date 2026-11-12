package dev.carhub.catalog.web;

import dev.carhub.catalog.domain.Brand;
import dev.carhub.catalog.domain.CarModel;
import dev.carhub.catalog.domain.Enums.BodyType;
import dev.carhub.catalog.domain.Enums.Fuel;
import dev.carhub.catalog.domain.Enums.Origin;
import dev.carhub.catalog.domain.Enums.Energy;
import dev.carhub.catalog.domain.TechnicalSheet;
import dev.carhub.catalog.domain.Version;
import dev.carhub.catalog.domain.sheet.SheetSections.Chassis;
import dev.carhub.catalog.domain.sheet.SheetSections.ConsumptionFigure;
import dev.carhub.catalog.domain.sheet.SheetSections.Dimensions;
import dev.carhub.catalog.domain.sheet.SheetSections.Drive;
import dev.carhub.catalog.domain.sheet.SheetSections.Engine;
import dev.carhub.catalog.domain.sheet.SheetSections.Performance;

import java.math.BigDecimal;
import java.util.List;

/**
 * Contratos da API pública do catálogo.
 * Campos de FIPE e avaliações já fazem parte do contrato e chegam preenchidos
 * nos próximos marcos (por enquanto voltam null/0).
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
            Long fipePriceCents,
            Double ratingAverage,
            int ratingCount
    ) {
        static VersionSummary of(Version v) {
            CarModel m = v.getModel();
            return new VersionSummary(v.getId(), m.getBrand().getName(), m.getName(), v.getName(),
                    v.getModelYear(), v.getGeneration(), m.getBodyType(), v.getFuel(),
                    Media.url(v.getMainPhoto()), null, null, 0);
        }
    }

    public record SheetDto(
            Performance performance,
            Engine engine,
            Drive drive,
            Chassis chassis,
            Dimensions dimensions,
            List<ConsumptionDto> consumption
    ) {
        static SheetDto of(TechnicalSheet s) {
            return new SheetDto(s.performance(), s.engine(), s.drive(), s.chassis(), s.dimensions(),
                    s.consumption().stream().map(ConsumptionDto::of).toList());
        }

        static final SheetDto EMPTY = new SheetDto(Performance.EMPTY, Engine.EMPTY, Drive.EMPTY,
                Chassis.EMPTY, Dimensions.EMPTY, List.of());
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
            Long fipePriceCents,
            Double ratingAverage,
            int ratingCount
    ) {
        static VersionDetail of(Version v, SheetDto sheet) {
            CarModel m = v.getModel();
            return new VersionDetail(v.getId(), BrandDto.of(m.getBrand()), ModelDto.of(m), v.getName(), v.getSlug(),
                    v.getModelYear(), v.getGeneration(), v.getFuel(), v.getOrigin(),
                    v.getFipeCode(), Media.url(v.getMainPhoto()), sheet, null, null, 0);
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
