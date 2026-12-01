package dev.carhub.compare;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;

/**
 * Regra de cores do comparativo, por colocação (valores iguais dividem a mesma):
 * <ul>
 *   <li>2 valores diferentes: melhor (verde) e pior (vermelho);</li>
 *   <li>3: 1º verde, 2º amarelo, 3º vermelho;</li>
 *   <li>4 (comparativo cheio): 1º verde, 2º amarelo, 3º vermelho e o último sem cor;</li>
 *   <li>vale o número literal; carro sem o dado não recebe cor (e não conta);</li>
 *   <li>menos de dois valores diferentes, ou atributo NEUTRAL (ex.: cilindrada): ninguém recebe cor.</li>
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
        Comparator<BigDecimal> better = direction == Direction.HIGHER_IS_BETTER
                ? Comparator.reverseOrder() : Comparator.naturalOrder();
        // colocações distintas, da melhor para a pior (compareTo ignora escala: 7.0 == 7)
        List<BigDecimal> places = new ArrayList<>();
        present.stream().sorted(better).forEach(v -> {
            if (places.isEmpty() || places.getLast().compareTo(v) != 0) {
                places.add(v);
            }
        });
        Mark[] byPlace = switch (places.size()) {
            case 2 -> new Mark[]{Mark.BEST, Mark.WORST};
            case 3 -> new Mark[]{Mark.BEST, Mark.MID, Mark.WORST};
            default -> new Mark[]{Mark.BEST, Mark.MID, Mark.WORST, null};
        };

        List<Mark> marks = new ArrayList<>(values.size());
        for (BigDecimal v : values) {
            if (v == null) {
                marks.add(null);
                continue;
            }
            int place = 0;
            while (places.get(place).compareTo(v) != 0) {
                place++;
            }
            marks.add(place < byPlace.length ? byPlace[place] : null);
        }
        return marks;
    }
}
