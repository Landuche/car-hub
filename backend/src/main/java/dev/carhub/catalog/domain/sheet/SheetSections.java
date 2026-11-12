package dev.carhub.catalog.domain.sheet;

import dev.carhub.catalog.domain.Enums.Aspiration;
import dev.carhub.catalog.domain.Enums.CamDrive;
import dev.carhub.catalog.domain.Enums.CylinderArrangement;
import dev.carhub.catalog.domain.Enums.Drivetrain;
import dev.carhub.catalog.domain.Enums.Energy;
import dev.carhub.catalog.domain.Enums.EngineLayout;
import dev.carhub.catalog.domain.Enums.EnginePosition;
import dev.carhub.catalog.domain.Enums.Steering;
import dev.carhub.catalog.domain.Enums.Transmission;
import dev.carhub.catalog.domain.Enums.Valvetrain;
import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;

import java.math.BigDecimal;

/**
 * Seções da ficha técnica como records imutáveis (embeddables do JPA).
 * A tabela continua "achatada"; os records só agrupam as colunas.
 * Todos os campos são opcionais.
 */
public final class SheetSections {

    private SheetSections() {
    }

    @Embeddable
    public record Performance(
            @Column(name = "top_speed_kmh") Short topSpeedKmh,
            @Column(name = "accel_0_100_s", precision = 4, scale = 1) BigDecimal accel0To100S
    ) {
        public static final Performance EMPTY = new Performance(null, null);
    }

    @Embeddable
    public record Engine(
            @Enumerated(EnumType.STRING) @Column(name = "engine_position") EnginePosition position,
            @Enumerated(EnumType.STRING) @Column(name = "engine_layout") EngineLayout layout,
            @Column(name = "engine_code") String code,
            @Column(name = "cylinders") Short cylinders,
            @Enumerated(EnumType.STRING) @Column(name = "cylinder_arrangement") CylinderArrangement cylinderArrangement,
            @Column(name = "displacement_cc") Integer displacementCc,
            @Column(name = "bore_mm", precision = 5, scale = 2) BigDecimal boreMm,
            @Column(name = "stroke_mm", precision = 5, scale = 2) BigDecimal strokeMm,
            @Column(name = "compression_ratio", precision = 4, scale = 1) BigDecimal compressionRatio,
            @Column(name = "valves_per_cylinder") Short valvesPerCylinder,
            @Enumerated(EnumType.STRING) @Column(name = "valvetrain") Valvetrain valvetrain,
            @Enumerated(EnumType.STRING) @Column(name = "cam_drive") CamDrive camDrive,
            @Enumerated(EnumType.STRING) @Column(name = "aspiration") Aspiration aspiration,
            @Column(name = "fuel_system") String fuelSystem,
            @Column(name = "power_cv", precision = 5, scale = 1) BigDecimal powerCv,
            @Column(name = "power_rpm") Integer powerRpm,
            @Column(name = "torque_kgfm", precision = 5, scale = 2) BigDecimal torqueKgfm,
            @Column(name = "torque_rpm") Integer torqueRpm,
            @Column(name = "max_rpm") Integer maxRpm
    ) {
        public static final Engine EMPTY = new Engine(null, null, null, null, null, null, null, null, null,
                null, null, null, null, null, null, null, null, null, null);
    }

    @Embeddable
    public record Drive(
            @Enumerated(EnumType.STRING) @Column(name = "transmission") Transmission transmission,
            @Column(name = "gears") Short gears,
            @Enumerated(EnumType.STRING) @Column(name = "drivetrain") Drivetrain drivetrain
    ) {
        public static final Drive EMPTY = new Drive(null, null, null);
    }

    @Embeddable
    public record Chassis(
            @Column(name = "suspension_front") String suspensionFront,
            @Column(name = "suspension_rear") String suspensionRear,
            @Column(name = "brakes_front") String brakesFront,
            @Column(name = "brakes_rear") String brakesRear,
            @Enumerated(EnumType.STRING) @Column(name = "steering") Steering steering,
            @Column(name = "tires_front") String tiresFront,
            @Column(name = "tires_rear") String tiresRear
    ) {
        public static final Chassis EMPTY = new Chassis(null, null, null, null, null, null, null);
    }

    @Embeddable
    public record Dimensions(
            @Column(name = "length_mm") Integer lengthMm,
            @Column(name = "width_mm") Integer widthMm,
            @Column(name = "height_mm") Integer heightMm,
            @Column(name = "wheelbase_mm") Integer wheelbaseMm,
            @Column(name = "front_track_mm") Integer frontTrackMm,
            @Column(name = "rear_track_mm") Integer rearTrackMm,
            @Column(name = "weight_kg") Integer weightKg,
            @Column(name = "trunk_l") Integer trunkL,
            @Column(name = "fuel_tank_l") Integer fuelTankL,
            @Column(name = "payload_kg") Integer payloadKg,
            @Column(name = "seats") Short seats,
            @Column(name = "doors") Short doors
    ) {
        public static final Dimensions EMPTY = new Dimensions(null, null, null, null, null, null, null,
                null, null, null, null, null);
    }

    /** Uma linha da tabela consumption (uma por fonte de energia). */
    @Embeddable
    public record ConsumptionFigure(
            @Enumerated(EnumType.STRING) @Column(name = "energy", nullable = false) Energy energy,
            @Column(name = "city", precision = 4, scale = 1) BigDecimal city,
            @Column(name = "highway", precision = 4, scale = 1) BigDecimal highway
    ) {
    }
}
