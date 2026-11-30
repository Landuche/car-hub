package dev.carhub.admin;

import dev.carhub.catalog.domain.Enums.BodyType;
import dev.carhub.catalog.domain.Enums.Fuel;
import dev.carhub.catalog.domain.Enums.Origin;
import dev.carhub.catalog.domain.sheet.SheetSections.Chassis;
import dev.carhub.catalog.domain.sheet.SheetSections.ConsumptionFigure;
import dev.carhub.catalog.domain.sheet.SheetSections.Dimensions;
import dev.carhub.catalog.domain.sheet.SheetSections.Drive;
import dev.carhub.catalog.domain.sheet.SheetSections.Equipment;
import dev.carhub.catalog.domain.sheet.SheetSections.Engine;
import dev.carhub.catalog.domain.sheet.SheetSections.Performance;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.List;

/** Entradas do admin. A ficha reaproveita os próprios records das seções. */
final class AdminDtos {

    private AdminDtos() {
    }

    record BrandInput(
            @NotBlank @Size(max = 80) String name,
            @Pattern(regexp = "^[A-Z]{2}$", message = "use a sigla ISO de 2 letras (ex.: DE, JP, BR)") String country
    ) {
    }

    record ModelInput(
            @NotBlank @Size(max = 80) String name,
            @NotNull BodyType bodyType
    ) {
    }

    record VersionInput(
            @NotNull @Min(1900) @Max(2100) Integer year,
            @NotBlank @Size(max = 120) String name,
            @Size(max = 40) String generation,
            @NotNull Fuel fuel,
            Origin origin,
            @Pattern(regexp = "^[0-9]{6}-[0-9]$", message = "formato 001234-5") String fipeCode
    ) {
    }

    record SheetInput(
            @Valid Performance performance,
            @Valid Engine engine,
            @Valid Drive drive,
            @Valid Chassis chassis,
            @Valid Dimensions dimensions,
            @Valid Equipment equipment,
            @Valid List<ConsumptionFigure> consumption
    ) {
    }

    /** Identificação + ficha numa tacada só (o combustível valida o consumo junto). */
    record FullInput(@Valid @NotNull VersionInput version, @Valid @NotNull SheetInput sheet) {
    }
}
