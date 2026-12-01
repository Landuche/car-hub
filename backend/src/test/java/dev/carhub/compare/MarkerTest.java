package dev.carhub.compare;

import dev.carhub.compare.Marker.Direction;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;

import static dev.carhub.compare.Marker.Mark.BEST;
import static dev.carhub.compare.Marker.Mark.MID;
import static dev.carhub.compare.Marker.Mark.WORST;
import static org.assertj.core.api.Assertions.assertThat;

class MarkerTest {

    private static List<BigDecimal> v(String... values) {
        return Arrays.stream(values).map(s -> s == null ? null : new BigDecimal(s)).toList();
    }

    @Test
    void higherIsBetterOrdersThreeCars() {
        assertThat(Marker.mark(v("140", "193", "170"), Direction.HIGHER_IS_BETTER))
                .containsExactly(WORST, BEST, MID);
    }

    @Test
    void lowerIsBetterFlipsTheOrder() {
        assertThat(Marker.mark(v("9.8", "7.6", "11.2"), Direction.LOWER_IS_BETTER))
                .containsExactly(MID, BEST, WORST);
    }

    @Test
    void twoCarsGetBestAndWorst() {
        assertThat(Marker.mark(v("5", "6"), Direction.HIGHER_IS_BETTER)).containsExactly(WORST, BEST);
    }

    @Test
    void tiesShareTheMark() {
        assertThat(Marker.mark(v("200", "200", "180"), Direction.HIGHER_IS_BETTER))
                .containsExactly(BEST, BEST, WORST);
        assertThat(Marker.mark(v("10.0", "10", "12"), Direction.LOWER_IS_BETTER))
                .containsExactly(BEST, BEST, WORST);
    }

    @Test
    void fourPlacesLeaveTheLastOneWithoutColor() {
        assertThat(Marker.mark(v("140", "193", "170", "120"), Direction.HIGHER_IS_BETTER))
                .containsExactly(WORST, BEST, MID, null);
        assertThat(Marker.mark(v("9.8", "7.6", "11.2", "8.0"), Direction.LOWER_IS_BETTER))
                .containsExactly(WORST, BEST, null, MID);
    }

    @Test
    void fourCarsWithATieStillUseThreeColors() {
        // três colocações: 1º verde, 2º amarelo (dividido), 3º vermelho
        assertThat(Marker.mark(v("200", "180", "180", "150"), Direction.HIGHER_IS_BETTER))
                .containsExactly(BEST, MID, MID, WORST);
    }

    @Test
    void missingValueGetsNoColorAndDoesNotCompete() {
        assertThat(Marker.mark(v("140", null, "170"), Direction.HIGHER_IS_BETTER))
                .containsExactly(WORST, null, BEST);
    }

    @Test
    void nothingToCompareMeansNoColor() {
        assertThat(Marker.mark(v("140", null, null), Direction.HIGHER_IS_BETTER)).containsOnlyNulls();
        assertThat(Marker.mark(v("140", "140.0", null), Direction.HIGHER_IS_BETTER)).containsOnlyNulls();
        assertThat(Marker.mark(v(null, null), Direction.HIGHER_IS_BETTER)).containsOnlyNulls();
    }

    @Test
    void neutralIsNeverColored() {
        assertThat(Marker.mark(v("4500", "4700"), Direction.NEUTRAL)).containsOnlyNulls();
    }
}
