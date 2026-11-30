package dev.carhub.catalog.domain.sheet;

import dev.carhub.catalog.domain.Enums.Availability;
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
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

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
            @Positive @Max(600) @Column(name = "top_speed_kmh") Short topSpeedKmh,
            @Positive @Digits(integer = 3, fraction = 1) @Column(name = "accel_0_100_s", precision = 4, scale = 1) BigDecimal accel0To100S
    ) {
        public static final Performance EMPTY = new Performance(null, null);
    }

    @Embeddable
    public record Engine(
            @Enumerated(EnumType.STRING) @Column(name = "engine_position") EnginePosition position,
            @Enumerated(EnumType.STRING) @Column(name = "engine_layout") EngineLayout layout,
            @Size(max = 40) @Column(name = "engine_code") String code,
            @Min(1) @Max(16) @Column(name = "cylinders") Short cylinders,
            @Enumerated(EnumType.STRING) @Column(name = "cylinder_arrangement") CylinderArrangement cylinderArrangement,
            @Positive @Max(20000) @Column(name = "displacement_cc") Integer displacementCc,
            @Positive @Digits(integer = 3, fraction = 2) @Column(name = "bore_mm", precision = 5, scale = 2) BigDecimal boreMm,
            @Positive @Digits(integer = 3, fraction = 2) @Column(name = "stroke_mm", precision = 5, scale = 2) BigDecimal strokeMm,
            @Positive @Digits(integer = 3, fraction = 1) @Column(name = "compression_ratio", precision = 4, scale = 1) BigDecimal compressionRatio,
            @Min(1) @Max(6) @Column(name = "valves_per_cylinder") Short valvesPerCylinder,
            @Enumerated(EnumType.STRING) @Column(name = "valvetrain") Valvetrain valvetrain,
            @Enumerated(EnumType.STRING) @Column(name = "cam_drive") CamDrive camDrive,
            @Enumerated(EnumType.STRING) @Column(name = "aspiration") Aspiration aspiration,
            @Size(max = 80) @Column(name = "fuel_system") String fuelSystem,
            @Positive @Digits(integer = 4, fraction = 1) @Column(name = "power_cv", precision = 5, scale = 1) BigDecimal powerCv,
            @Positive @Max(25000) @Column(name = "power_rpm") Integer powerRpm,
            @Positive @Digits(integer = 3, fraction = 2) @Column(name = "torque_kgfm", precision = 5, scale = 2) BigDecimal torqueKgfm,
            @Positive @Max(25000) @Column(name = "torque_rpm") Integer torqueRpm,
            @Positive @Max(25000) @Column(name = "max_rpm") Integer maxRpm,
            // Flex: potência e torque no etanol (os campos acima são os da gasolina)
            @Positive @Digits(integer = 4, fraction = 1) @Column(name = "power_cv_ethanol", precision = 5, scale = 1) BigDecimal powerCvEthanol,
            @Positive @Max(25000) @Column(name = "power_rpm_ethanol") Integer powerRpmEthanol,
            @Positive @Digits(integer = 3, fraction = 2) @Column(name = "torque_kgfm_ethanol", precision = 5, scale = 2) BigDecimal torqueKgfmEthanol,
            @Positive @Max(25000) @Column(name = "torque_rpm_ethanol") Integer torqueRpmEthanol
    ) {
        public static final Engine EMPTY = new Engine(null, null, null, null, null, null, null, null, null,
                null, null, null, null, null, null, null, null, null, null, null, null, null, null);

        /** Maior potência entre gasolina e etanol (o que entra no comparativo e nas contas). */
        public BigDecimal bestPowerCv() {
            return max(powerCv, powerCvEthanol);
        }

        public BigDecimal bestTorqueKgfm() {
            return max(torqueKgfm, torqueKgfmEthanol);
        }

        public boolean hasEthanolFigures() {
            return powerCvEthanol != null || powerRpmEthanol != null || torqueKgfmEthanol != null || torqueRpmEthanol != null;
        }

        private static BigDecimal max(BigDecimal a, BigDecimal b) {
            if (a == null) return b;
            if (b == null) return a;
            return a.max(b);
        }
    }

    @Embeddable
    public record Drive(
            @Enumerated(EnumType.STRING) @Column(name = "transmission") Transmission transmission,
            @Min(1) @Max(12) @Column(name = "gears") Short gears,
            @Enumerated(EnumType.STRING) @Column(name = "drivetrain") Drivetrain drivetrain
    ) {
        public static final Drive EMPTY = new Drive(null, null, null);
    }

    @Embeddable
    public record Chassis(
            @Size(max = 120) @Column(name = "suspension_front") String suspensionFront,
            @Size(max = 120) @Column(name = "suspension_rear") String suspensionRear,
            @Size(max = 80) @Column(name = "brakes_front") String brakesFront,
            @Size(max = 80) @Column(name = "brakes_rear") String brakesRear,
            @Enumerated(EnumType.STRING) @Column(name = "steering") Steering steering,
            @Size(max = 20) @Column(name = "tires_front") String tiresFront,
            @Size(max = 20) @Column(name = "tires_rear") String tiresRear
    ) {
        public static final Chassis EMPTY = new Chassis(null, null, null, null, null, null, null);
    }

    @Embeddable
    public record Dimensions(
            @Positive @Max(30000) @Column(name = "length_mm") Integer lengthMm,
            @Positive @Max(10000) @Column(name = "width_mm") Integer widthMm,
            @Positive @Max(10000) @Column(name = "height_mm") Integer heightMm,
            @Positive @Max(20000) @Column(name = "wheelbase_mm") Integer wheelbaseMm,
            @Positive @Max(10000) @Column(name = "front_track_mm") Integer frontTrackMm,
            @Positive @Max(10000) @Column(name = "rear_track_mm") Integer rearTrackMm,
            @Positive @Max(100000) @Column(name = "weight_kg") Integer weightKg,
            @PositiveOrZero @Max(100000) @Column(name = "trunk_l") Integer trunkL,
            @Positive @Max(2000) @Column(name = "fuel_tank_l") Integer fuelTankL,
            @Positive @Max(100000) @Column(name = "payload_kg") Integer payloadKg,
            @Min(1) @Max(12) @Column(name = "seats") Short seats,
            @Min(0) @Max(6) @Column(name = "doors") Short doors
    ) {
        public static final Dimensions EMPTY = new Dimensions(null, null, null, null, null, null, null,
                null, null, null, null, null);
    }

    /** Uma linha da tabela consumption (uma por fonte de energia). */
    @Embeddable
    public record ConsumptionFigure(
            @NotNull @Enumerated(EnumType.STRING) @Column(name = "energy", nullable = false) Energy energy,
            @Positive @Digits(integer = 3, fraction = 1) @Column(name = "city", precision = 4, scale = 1) BigDecimal city,
            @Positive @Digits(integer = 3, fraction = 1) @Column(name = "highway", precision = 4, scale = 1) BigDecimal highway
    ) {
    }

    /** Equipamentos: segurança e conforto/tecnologia. Item null = sem informação (não é "não tem"). */
    @Embeddable
    public record Equipment(
            @Min(0) @Max(12) @Column(name = "airbags") Short airbags,
            @Min(0) @Max(5) @Column(name = "ncap_stars") Short ncapStars,
            @Min(1997) @Max(2100) @Column(name = "ncap_year") Short ncapYear,
            @Enumerated(EnumType.STRING) @Column(name = "eq_abs") Availability abs,
            @Enumerated(EnumType.STRING) @Column(name = "eq_stability") Availability stabilityControl,
            @Enumerated(EnumType.STRING) @Column(name = "eq_traction") Availability tractionControl,
            @Enumerated(EnumType.STRING) @Column(name = "eq_isofix") Availability isofix,
            @Enumerated(EnumType.STRING) @Column(name = "eq_hill_assist") Availability hillStartAssist,
            @Enumerated(EnumType.STRING) @Column(name = "eq_auto_braking") Availability autonomousBraking,
            @Enumerated(EnumType.STRING) @Column(name = "eq_air_conditioning") Availability airConditioning,
            @Enumerated(EnumType.STRING) @Column(name = "eq_climate_control") Availability climateControl,
            @Enumerated(EnumType.STRING) @Column(name = "eq_smartphone") Availability smartphoneMirroring,
            @Enumerated(EnumType.STRING) @Column(name = "eq_rear_camera") Availability rearCamera,
            @Enumerated(EnumType.STRING) @Column(name = "eq_parking_sensors") Availability parkingSensors,
            @Enumerated(EnumType.STRING) @Column(name = "eq_cruise_control") Availability cruiseControl,
            @Enumerated(EnumType.STRING) @Column(name = "eq_adaptive_cruise") Availability adaptiveCruise,
            @Enumerated(EnumType.STRING) @Column(name = "eq_led_headlights") Availability ledHeadlights
    ) {
        public static final Equipment EMPTY = new Equipment(null, null, null, null, null, null, null, null, null,
                null, null, null, null, null, null, null, null);
    }
}
