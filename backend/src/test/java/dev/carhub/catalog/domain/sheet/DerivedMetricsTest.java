package dev.carhub.catalog.domain.sheet;

import dev.carhub.catalog.domain.Enums.Energy;
import dev.carhub.catalog.domain.sheet.DerivedMetrics.ConsumptionPick;
import dev.carhub.catalog.domain.sheet.DerivedMetrics.RangeFigure;
import dev.carhub.catalog.domain.sheet.SheetSections.Chassis;
import dev.carhub.catalog.domain.sheet.SheetSections.ConsumptionFigure;
import dev.carhub.catalog.domain.sheet.SheetSections.Dimensions;
import dev.carhub.catalog.domain.sheet.SheetSections.Engine;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class DerivedMetricsTest {

    // Números inventados para o teste (não são de nenhum carro real).
    private static Engine engine(Integer cc, Short cyl, String cv, String kgfm) {
        return new Engine(null, null, null, cyl, null, cc, null, null, null, null, null, null, null, null,
                cv == null ? null : new BigDecimal(cv), null, kgfm == null ? null : new BigDecimal(kgfm), null, null,
                null, null, null, null);
    }

    private static Dimensions dims(Integer weight, Integer tank) {
        return new Dimensions(null, null, null, null, null, null, weight, null, tank, null, null, null);
    }

    private static Chassis tires(String front) {
        return new Chassis(null, null, null, null, null, front, null);
    }

    private static ConsumptionFigure c(Energy e, String city, String highway) {
        return new ConsumptionFigure(e, city == null ? null : new BigDecimal(city), highway == null ? null : new BigDecimal(highway));
    }

    @Test
    void ratiosAndPerLiterFigures() {
        var m = DerivedMetrics.of(engine(2000, (short) 4, "150", "20"), dims(1200, null), Chassis.EMPTY, List.of());

        assertThat(m.weightToPowerKgPerCv()).isEqualByComparingTo("8.00");
        assertThat(m.weightToTorqueKgPerKgfm()).isEqualByComparingTo("60.00");
        assertThat(m.specificPowerCvPerL()).isEqualByComparingTo("75.0");
        assertThat(m.specificTorqueKgfmPerL()).isEqualByComparingTo("10.00");
        assertThat(m.unitDisplacementCc()).isEqualByComparingTo("500.0");
    }

    @Test
    void flexUsesTheHigherFigureFromEthanol() {
        // 2000 cm³, 1200 kg; gasolina 150 cv / 20 kgfm, etanol 160 cv / 21 kgfm
        var e = new Engine(null, null, null, (short) 4, null, 2000, null, null, null, null, null, null, null, null,
                new BigDecimal("150"), null, new BigDecimal("20"), null, null,
                new BigDecimal("160"), null, new BigDecimal("21"), null);
        assertThat(e.bestPowerCv()).isEqualByComparingTo("160");
        var m = DerivedMetrics.of(e, dims(1200, null), Chassis.EMPTY, List.of());
        assertThat(m.weightToPowerKgPerCv()).isEqualByComparingTo("7.50");
        assertThat(m.specificPowerCvPerL()).isEqualByComparingTo("80.0");
    }

    @Test
    void anyMissingInputGivesNullInsteadOfGuessing() {
        var m = DerivedMetrics.of(engine(null, null, "150", null), dims(null, null), Chassis.EMPTY, List.of());

        assertThat(m.weightToPowerKgPerCv()).isNull();
        assertThat(m.weightToTorqueKgPerKgfm()).isNull();
        assertThat(m.specificPowerCvPerL()).isNull();
        assertThat(m.unitDisplacementCc()).isNull();
        assertThat(m.sidewallFrontMm()).isNull();
        assertThat(m.bestCity()).isNull();
        assertThat(m.range()).isEmpty();
    }

    @Test
    void emptySheetDoesNotBlowUp() {
        var m = DerivedMetrics.of(Engine.EMPTY, Dimensions.EMPTY, Chassis.EMPTY, List.of());
        assertThat(m.weightToPowerKgPerCv()).isNull();
    }

    @ParameterizedTest
    @CsvSource(nullValues = "null", value = {
            "'205/55 R16',      112.8",
            "'205/55R16 91V',   112.8",
            "'225/45 ZR17',     101.3",
            "'175/70 R14',      122.5",
            "'6.50-16',         null",
            "'',                null",
    })
    void sidewallFromTireSize(String tire, BigDecimal expected) {
        var m = DerivedMetrics.of(Engine.EMPTY, Dimensions.EMPTY, tires(tire), List.of());
        if (expected == null) {
            assertThat(m.sidewallFrontMm()).isNull();
        } else {
            assertThat(m.sidewallFrontMm()).isEqualByComparingTo(expected);
        }
    }

    @Test
    void flexTakesItsBestFigurePerSituation() {
        var flex = List.of(c(Energy.GASOLINE, "10.0", "12.5"), c(Energy.ETHANOL, "7.0", "13.0"));
        var m = DerivedMetrics.of(Engine.EMPTY, Dimensions.EMPTY, Chassis.EMPTY, flex);

        assertThat(m.bestCity()).isEqualTo(new ConsumptionPick(Energy.GASOLINE, new BigDecimal("10.0"), "km/l"));
        assertThat(m.bestHighway()).isEqualTo(new ConsumptionPick(Energy.ETHANOL, new BigDecimal("13.0"), "km/l"));
    }

    @Test
    void plugInPrefersLiquidFuelFigureAndElectricKeepsKmPerKwh() {
        var plugIn = List.of(c(Energy.GASOLINE, "15.0", null), c(Energy.ELECTRICITY, "6.0", null));
        assertThat(DerivedMetrics.of(Engine.EMPTY, Dimensions.EMPTY, Chassis.EMPTY, plugIn).bestCity().unit())
                .isEqualTo("km/l");

        var electric = List.of(c(Energy.ELECTRICITY, "6.5", "5.5"));
        assertThat(DerivedMetrics.of(Engine.EMPTY, Dimensions.EMPTY, Chassis.EMPTY, electric).bestCity())
                .isEqualTo(new ConsumptionPick(Energy.ELECTRICITY, new BigDecimal("6.5"), "km/kWh"));
    }

    @Test
    void rangeIsTankTimesConsumptionForLiquidFuelsOnly() {
        var figures = List.of(c(Energy.GASOLINE, "10.0", "12.5"), c(Energy.ELECTRICITY, "6.0", null));
        var m = DerivedMetrics.of(Engine.EMPTY, dims(null, 50), Chassis.EMPTY, figures);

        assertThat(m.range()).containsExactly(new RangeFigure(Energy.GASOLINE, 500, 625));
    }
}
