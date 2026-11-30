package dev.carhub.catalog.domain.sheet;

import dev.carhub.catalog.domain.Enums.Energy;
import dev.carhub.catalog.domain.sheet.SheetSections.Chassis;
import dev.carhub.catalog.domain.sheet.SheetSections.ConsumptionFigure;
import dev.carhub.catalog.domain.sheet.SheetSections.Dimensions;
import dev.carhub.catalog.domain.sheet.SheetSections.Engine;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Números calculados a partir da ficha. Nada disso é armazenado: se qualquer
 * entrada faltar, a métrica correspondente volta null.
 *
 * @param weightToPowerKgPerCv    peso / potência (kg/cv), menor é melhor
 * @param weightToTorqueKgPerKgfm peso / torque (kg/kgfm), menor é melhor
 * @param specificPowerCvPerL     potência por litro de cilindrada (cv/l)
 * @param specificTorqueKgfmPerL  torque por litro de cilindrada (kgfm/l)
 * @param unitDisplacementCc      cilindrada de cada cilindro (cm³)
 * @param sidewallFrontMm         altura do flanco do pneu dianteiro (mm), de "205/55 R16"
 * @param bestCity                melhor consumo urbano do carro (ver {@link #bestOf})
 * @param bestHighway             melhor consumo rodoviário do carro
 * @param range                   autonomia = tanque × consumo, por combustível líquido
 */
public record DerivedMetrics(
        BigDecimal weightToPowerKgPerCv,
        BigDecimal weightToTorqueKgPerKgfm,
        BigDecimal specificPowerCvPerL,
        BigDecimal specificTorqueKgfmPerL,
        BigDecimal unitDisplacementCc,
        BigDecimal sidewallFrontMm,
        ConsumptionPick bestCity,
        ConsumptionPick bestHighway,
        List<RangeFigure> range
) {

    /** Um valor de consumo escolhido, com a energia e a unidade dele. */
    public record ConsumptionPick(Energy energy, BigDecimal value, String unit) {
    }

    /** Autonomia em km para uma energia (só combustíveis líquidos: não há capacidade de bateria). */
    public record RangeFigure(Energy energy, Integer cityKm, Integer highwayKm) {
    }

    private static final Pattern TIRE = Pattern.compile("(\\d{3})\\s*/\\s*(\\d{2})");
    private static final BigDecimal THOUSAND = BigDecimal.valueOf(1000);
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    public static DerivedMetrics of(Engine engine, Dimensions dims, Chassis chassis, List<ConsumptionFigure> consumption) {
        BigDecimal weight = dec(dims.weightKg());
        BigDecimal power = engine.bestPowerCv();
        BigDecimal torque = engine.bestTorqueKgfm();
        BigDecimal liters = dec(engine.displacementCc()) == null ? null
                : dec(engine.displacementCc()).divide(THOUSAND, 6, RoundingMode.HALF_UP);

        return new DerivedMetrics(
                div(weight, power, 2),
                div(weight, torque, 2),
                div(power, liters, 1),
                div(torque, liters, 2),
                div(dec(engine.displacementCc()), dec(engine.cylinders()), 1),
                sidewall(chassis.tiresFront()),
                bestOf(consumption, ConsumptionFigure::city),
                bestOf(consumption, ConsumptionFigure::highway),
                range(dims.fuelTankL(), consumption)
        );
    }

    /**
     * O melhor (maior) consumo do carro numa situação. Se o carro tem números
     * em km/l e em km/kWh (híbrido plug-in), vale o de combustível líquido,
     * que é o que dá para comparar com a maioria dos carros.
     */
    static ConsumptionPick bestOf(List<ConsumptionFigure> figures, Function<ConsumptionFigure, BigDecimal> situation) {
        Comparator<ConsumptionFigure> byValue = Comparator.comparing(situation);
        List<ConsumptionFigure> withValue = figures.stream().filter(f -> situation.apply(f) != null).toList();
        Optional<ConsumptionFigure> liquid = withValue.stream()
                .filter(f -> f.energy() != Energy.ELECTRICITY).max(byValue);
        return liquid.or(() -> withValue.stream().max(byValue))
                .map(f -> new ConsumptionPick(f.energy(), situation.apply(f), f.energy().unit()))
                .orElse(null);
    }

    static List<RangeFigure> range(Integer tankL, List<ConsumptionFigure> figures) {
        if (tankL == null) {
            return List.of();
        }
        BigDecimal tank = BigDecimal.valueOf(tankL);
        return figures.stream()
                .filter(f -> f.energy() != Energy.ELECTRICITY)
                .map(f -> new RangeFigure(f.energy(), km(tank, f.city()), km(tank, f.highway())))
                .filter(r -> r.cityKm() != null || r.highwayKm() != null)
                .toList();
    }

    /** "205/55 R16" → 205 × 55% = 112,8 mm. Formatos que não seguem largura/perfil voltam null. */
    static BigDecimal sidewall(String tire) {
        if (tire == null) {
            return null;
        }
        Matcher m = TIRE.matcher(tire);
        if (!m.find()) {
            return null;
        }
        return new BigDecimal(m.group(1)).multiply(new BigDecimal(m.group(2)))
                .divide(HUNDRED, 1, RoundingMode.HALF_UP);
    }

    private static Integer km(BigDecimal tank, BigDecimal kmPerUnit) {
        return kmPerUnit == null ? null : tank.multiply(kmPerUnit).setScale(0, RoundingMode.HALF_UP).intValueExact();
    }

    private static BigDecimal div(BigDecimal a, BigDecimal b, int scale) {
        if (a == null || b == null || b.signum() == 0) {
            return null;
        }
        return a.divide(b, scale, RoundingMode.HALF_UP);
    }

    private static BigDecimal dec(Number n) {
        return n == null ? null : new BigDecimal(n.toString());
    }
}
