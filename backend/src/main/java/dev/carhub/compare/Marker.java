package dev.carhub.compare;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Objects;

/**
 * Regra de cores do comparativo: melhor / intermediário / pior.
 * <ul>
 *   <li>vale o número literal; empate divide a mesma marca;</li>
 *   <li>carro sem o dado não recebe cor (e não conta na disputa);</li>
 *   <li>se sobra menos de dois valores diferentes, ninguém recebe cor;</li>
 *   <li>atributo NEUTRAL (ex.: comprimento) nunca é colorido.</li>
 * </ul>
 */
public final class Marker {

    private Marker() {
    }

    public enum Direction { HIGHER_IS_BETTER, LOWER_IS_BETTER, NEUTRAL }

    public enum Mark { BEST, MID, WORST }

    /** Uma marca por posição de {@code values} (null = sem cor). */
    public static List<Mark> mark(List<BigDecimal> values, Direction direction) {
        List<Mark> none = new ArrayList<>(Collections.nCopies(values.size(), null));
        if (direction == Direction.NEUTRAL) {
            return none;
        }
        List<BigDecimal> present = values.stream().filter(Objects::nonNull).toList();
        if (present.stream().map(BigDecimal::stripTrailingZeros).distinct().count() < 2) {
            return none;
        }
        BigDecimal max = present.stream().max(BigDecimal::compareTo).orElseThrow();
        BigDecimal min = present.stream().min(BigDecimal::compareTo).orElseThrow();
        BigDecimal best = direction == Direction.HIGHER_IS_BETTER ? max : min;
        BigDecimal worst = direction == Direction.HIGHER_IS_BETTER ? min : max;

        List<Mark> marks = new ArrayList<>(values.size());
        for (BigDecimal v : values) {
            if (v == null) {
                marks.add(null);
            } else if (v.compareTo(best) == 0) {
                marks.add(Mark.BEST);
            } else if (v.compareTo(worst) == 0) {
                marks.add(Mark.WORST);
            } else {
                marks.add(Mark.MID);
            }
        }
        return marks;
    }
}
