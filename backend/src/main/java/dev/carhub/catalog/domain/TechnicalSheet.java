package dev.carhub.catalog.domain;

import dev.carhub.catalog.domain.sheet.DerivedMetrics;
import dev.carhub.catalog.domain.sheet.SheetSections.Chassis;
import dev.carhub.catalog.domain.sheet.SheetSections.ConsumptionFigure;
import dev.carhub.catalog.domain.sheet.SheetSections.Dimensions;
import dev.carhub.catalog.domain.sheet.SheetSections.Drive;
import dev.carhub.catalog.domain.sheet.SheetSections.Engine;
import dev.carhub.catalog.domain.sheet.SheetSections.Equipment;
import dev.carhub.catalog.domain.sheet.SheetSections.Performance;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.MapsId;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

/**
 * Ficha técnica (1:1 com {@link Version}, mesma chave primária).
 * Cada seção é um record imutável; trocar uma seção = substituir o record.
 * Seções totalmente vazias voltam como EMPTY em vez de null.
 */
@Entity
@Table(name = "technical_sheet")
public class TechnicalSheet {

    @Id
    @Column(name = "version_id")
    private Long versionId;

    @MapsId
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "version_id")
    private Version version;

    @Embedded
    private Performance performance;

    @Embedded
    private Engine engine;

    @Embedded
    private Drive drive;

    @Embedded
    private Chassis chassis;

    @Embedded
    private Dimensions dimensions;

    @Embedded
    private Equipment equipment;

    @ElementCollection
    @CollectionTable(name = "consumption", joinColumns = @JoinColumn(name = "version_id"))
    private Set<ConsumptionFigure> consumption = new HashSet<>();

    @Column(name = "updated_at", nullable = false, insertable = false)
    private Instant updatedAt;

    protected TechnicalSheet() {
    }

    public TechnicalSheet(Version version) {
        this.updatedAt = Instant.now();
        this.version = version;
    }

    public static TechnicalSheet emptyFor(Version version) {
        return new TechnicalSheet(version);
    }

    public Long getVersionId() {
        return versionId;
    }

    public Version getVersion() {
        return version;
    }

    public Performance performance() {
        return Objects.requireNonNullElse(performance, Performance.EMPTY);
    }

    public Engine engine() {
        return Objects.requireNonNullElse(engine, Engine.EMPTY);
    }

    public Drive drive() {
        return Objects.requireNonNullElse(drive, Drive.EMPTY);
    }

    public Chassis chassis() {
        return Objects.requireNonNullElse(chassis, Chassis.EMPTY);
    }

    public Dimensions dimensions() {
        return Objects.requireNonNullElse(dimensions, Dimensions.EMPTY);
    }

    public Equipment equipment() {
        return Objects.requireNonNullElse(equipment, Equipment.EMPTY);
    }

    /** Consumo por fonte de energia, em ordem estável (gasolina, etanol, diesel, eletricidade). */
    public List<ConsumptionFigure> consumption() {
        return consumption.stream().sorted(Comparator.comparing(ConsumptionFigure::energy)).toList();
    }

    /** Números derivados (peso/potência, autonomia...), sempre recalculados. */
    public DerivedMetrics metrics() {
        return DerivedMetrics.of(engine(), dimensions(), chassis(), consumption());
    }

    /** Troca a ficha mantendo os equipamentos. */
    public void replace(Performance performance, Engine engine, Drive drive,
                        Chassis chassis, Dimensions dimensions, List<ConsumptionFigure> consumption) {
        replace(performance, engine, drive, chassis, dimensions, equipment(), consumption);
    }

    public void replace(Performance performance, Engine engine, Drive drive, Chassis chassis,
                        Dimensions dimensions, Equipment equipment, List<ConsumptionFigure> consumption) {
        this.equipment = equipment;
        this.performance = performance;
        this.engine = engine;
        this.drive = drive;
        this.chassis = chassis;
        this.dimensions = dimensions;
        this.consumption.clear();
        this.consumption.addAll(consumption);
        this.updatedAt = Instant.now();
    }
}
