package dev.carhub.compare;

import dev.carhub.catalog.domain.sheet.DerivedMetrics.ConsumptionPick;
import dev.carhub.catalog.domain.sheet.DerivedMetrics.RangeFigure;
import dev.carhub.catalog.web.CatalogDtos.VersionDetail;
import dev.carhub.compare.Marker.Direction;
import dev.carhub.review.Criterion;

import java.math.BigDecimal;
import java.util.List;
import java.util.Objects;
import java.util.function.Function;

import static dev.carhub.compare.Marker.Direction.HIGHER_IS_BETTER;
import static dev.carhub.compare.Marker.Direction.LOWER_IS_BETTER;
import static dev.carhub.compare.Marker.Direction.NEUTRAL;

/**
 * Atributos que entram na disputa de cores. As chaves são as mesmas do
 * SHEET_SCHEMA do front ("seção.campo"); o que não está aqui não é colorido.
 */
final class CompareAttributes {

    private CompareAttributes() {
    }

    /**
     * @param unit unidade do valor naquele carro; se os carros tiverem unidades
     *             diferentes (km/l × km/kWh), o atributo fica sem cor
     */
    record Attribute(String key, Direction direction, Function<VersionDetail, BigDecimal> value,
                     Function<VersionDetail, String> unit) {

        Attribute(String key, Direction direction, Function<VersionDetail, BigDecimal> value) {
            this(key, direction, value, s -> null);
        }
    }

    static final List<Attribute> ALL = java.util.stream.Stream.concat(java.util.stream.Stream.of(
            new Attribute("fipe.price", LOWER_IS_BETTER, s -> dec(s.fipePriceCents())),
            new Attribute("rating.average", HIGHER_IS_BETTER, s -> dec(s.ratingAverage())),

            new Attribute("performance.topSpeedKmh", HIGHER_IS_BETTER, s -> dec(s.sheet().performance().topSpeedKmh())),
            new Attribute("performance.accel0To100S", LOWER_IS_BETTER, s -> s.sheet().performance().accel0To100S()),

            new Attribute("engine.displacementCc", NEUTRAL, s -> dec(s.sheet().engine().displacementCc())),
            // flex: gasolina numa linha, etanol na linha de baixo (cada uma disputa só com o mesmo combustível)
            new Attribute("engine.power", HIGHER_IS_BETTER, s -> s.sheet().engine().powerCv()),
            new Attribute("engine.powerEthanol", HIGHER_IS_BETTER, s -> s.sheet().engine().powerCvEthanol()),
            new Attribute("engine.torque", HIGHER_IS_BETTER, s -> s.sheet().engine().torqueKgfm()),
            new Attribute("engine.torqueEthanol", HIGHER_IS_BETTER, s -> s.sheet().engine().torqueKgfmEthanol()),

            // medidas: maior é "melhor" (mais espaço); a cor aqui mostra o maior e o menor
            new Attribute("dimensions.lengthMm", HIGHER_IS_BETTER, s -> dec(s.sheet().dimensions().lengthMm())),
            new Attribute("dimensions.widthMm", HIGHER_IS_BETTER, s -> dec(s.sheet().dimensions().widthMm())),
            new Attribute("dimensions.heightMm", HIGHER_IS_BETTER, s -> dec(s.sheet().dimensions().heightMm())),
            new Attribute("dimensions.wheelbaseMm", HIGHER_IS_BETTER, s -> dec(s.sheet().dimensions().wheelbaseMm())),
            new Attribute("dimensions.frontTrackMm", HIGHER_IS_BETTER, s -> dec(s.sheet().dimensions().frontTrackMm())),
            new Attribute("dimensions.rearTrackMm", HIGHER_IS_BETTER, s -> dec(s.sheet().dimensions().rearTrackMm())),
            new Attribute("dimensions.weightKg", LOWER_IS_BETTER, s -> dec(s.sheet().dimensions().weightKg())),
            new Attribute("dimensions.trunkL", HIGHER_IS_BETTER, s -> dec(s.sheet().dimensions().trunkL())),
            new Attribute("dimensions.fuelTankL", HIGHER_IS_BETTER, s -> dec(s.sheet().dimensions().fuelTankL())),
            new Attribute("dimensions.payloadKg", HIGHER_IS_BETTER, s -> dec(s.sheet().dimensions().payloadKg())),

            new Attribute("equipment.airbags", HIGHER_IS_BETTER, s -> dec(s.sheet().equipment().airbags())),
            new Attribute("equipment.ncapStars", HIGHER_IS_BETTER, s -> dec(s.sheet().equipment().ncapStars())),

            new Attribute("consumption.city", HIGHER_IS_BETTER,
                    s -> pick(s.metrics().bestCity()), s -> unit(s.metrics().bestCity())),
            new Attribute("consumption.highway", HIGHER_IS_BETTER,
                    s -> pick(s.metrics().bestHighway()), s -> unit(s.metrics().bestHighway())),
            new Attribute("range.city", HIGHER_IS_BETTER, s -> bestRange(s, RangeFigure::cityKm)),
            new Attribute("range.highway", HIGHER_IS_BETTER, s -> bestRange(s, RangeFigure::highwayKm)),

            new Attribute("metrics.weightToPowerKgPerCv", LOWER_IS_BETTER, s -> s.metrics().weightToPowerKgPerCv()),
            new Attribute("metrics.weightToTorqueKgPerKgfm", LOWER_IS_BETTER, s -> s.metrics().weightToTorqueKgPerKgfm()),
            new Attribute("metrics.specificPowerCvPerL", HIGHER_IS_BETTER, s -> s.metrics().specificPowerCvPerL()),
            new Attribute("metrics.specificTorqueKgfmPerL", HIGHER_IS_BETTER, s -> s.metrics().specificTorqueKgfmPerL())
    ), criteria()).toList();

    /** Uma linha por critério da avaliação ("rating.ECONOMY"): maior média é melhor. */
    private static java.util.stream.Stream<Attribute> criteria() {
        return java.util.Arrays.stream(Criterion.values())
                .map(c -> new Attribute("rating." + c.name(), HIGHER_IS_BETTER, s -> s.ratingCriteria().get(c)));
    }

    private static BigDecimal bestRange(VersionDetail s, Function<RangeFigure, Integer> situation) {
        return s.metrics().range().stream().map(situation).filter(Objects::nonNull)
                .max(Integer::compare).map(BigDecimal::valueOf).orElse(null);
    }

    private static BigDecimal pick(ConsumptionPick p) {
        return p == null ? null : p.value();
    }

    private static String unit(ConsumptionPick p) {
        return p == null ? null : p.unit();
    }

    private static BigDecimal dec(Number n) {
        return n == null ? null : new BigDecimal(n.toString());
    }
}
