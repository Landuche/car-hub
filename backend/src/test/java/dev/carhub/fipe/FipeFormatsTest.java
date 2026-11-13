package dev.carhub.fipe;

import dev.carhub.catalog.domain.Enums.Fuel;
import dev.carhub.fipe.FipeGateway.FipeException;
import dev.carhub.fipe.FipeGateway.YearOption;
import org.junit.jupiter.api.Test;

import java.time.YearMonth;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class FipeFormatsTest {

    @Test
    void parsesBrazilianPrice() {
        assertThat(FipeFormats.cents("R$ 7.434,00")).isEqualTo(743_400);
        assertThat(FipeFormats.cents("R$ 1.234.567,89")).isEqualTo(123_456_789);
        assertThat(FipeFormats.cents("R$ 950,50")).isEqualTo(95_050);
        assertThatThrownBy(() -> FipeFormats.cents("7434")).isInstanceOf(FipeException.class);
    }

    @Test
    void parsesReferenceMonthInBothFormats() {
        assertThat(FipeFormats.month("novembro de 2026")).isEqualTo(YearMonth.of(2026, 11));
        assertThat(FipeFormats.month("março/2025")).isEqualTo(YearMonth.of(2025, 3));
        assertThat(FipeFormats.month(" Fevereiro de 2024 ")).isEqualTo(YearMonth.of(2024, 2));
        assertThatThrownBy(() -> FipeFormats.month("2026-11")).isInstanceOf(FipeException.class);
    }

    static final List<YearOption> FLEX = List.of(
            new YearOption("2025-5", "2025 Flex"), new YearOption("2026-5", "2026 Flex"),
            new YearOption("32000-5", "32000 Flex"));

    @Test
    void picksExactYear() {
        assertThat(FipeFormats.pickYear(FLEX, 2025, Fuel.FLEX, 2026)).map(YearOption::code).hasValue("2025-5");
    }

    @Test
    void fallsBackToZeroKmOnlyForCurrentOrFutureYears() {
        assertThat(FipeFormats.pickYear(FLEX, 2027, Fuel.FLEX, 2026)).map(YearOption::code).hasValue("32000-5");
        assertThat(FipeFormats.pickYear(FLEX, 2019, Fuel.FLEX, 2026)).isEmpty();
    }

    @Test
    void breaksTiesByFuel() {
        var options = List.of(new YearOption("1999-1", "1999 Gasolina"), new YearOption("1999-2", "1999 Álcool"));
        assertThat(FipeFormats.pickYear(options, 1999, Fuel.ETHANOL, 2026)).map(YearOption::code).hasValue("1999-2");
        assertThat(FipeFormats.pickYear(options, 1999, Fuel.GASOLINE, 2026)).map(YearOption::code).hasValue("1999-1");
        assertThat(FipeFormats.pickYear(options, 1999, Fuel.DIESEL, 2026)).isEmpty();
    }

    @Test
    void percentChangeRoundsToOneDecimal() {
        assertThat(FipeQueryService.pct(10_000, 9_000)).hasToString("-10.0");
        assertThat(FipeQueryService.pct(30_000, 31_000)).hasToString("3.3");
    }
}
