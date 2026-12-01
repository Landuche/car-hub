package dev.carhub.compare;

import dev.carhub.catalog.web.CatalogDtos.VersionDetail;
import dev.carhub.catalog.web.CatalogQueryService;
import dev.carhub.compare.CompareAttributes.Attribute;
import dev.carhub.compare.Marker.Direction;
import dev.carhub.compare.Marker.Mark;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.IntStream;

@Service
@Transactional(readOnly = true)
public class CompareService {

    public static final int MAX_VERSIONS = 4;

    private final CatalogQueryService catalog;

    public CompareService(CatalogQueryService catalog) {
        this.catalog = catalog;
    }

    /**
     * @param versions as versões na ordem pedida
     * @param marks    por chave de atributo, uma marca por versão (null = sem cor);
     *                 só aparecem atributos com alguma cor
     * @param directions sentido de cada atributo disputado (para a legenda do front)
     */
    public record Comparison(List<VersionDetail> versions, Map<String, List<Mark>> marks,
                             Map<String, Direction> directions) {
    }

    public Comparison compare(List<Long> ids) {
        List<VersionDetail> versions = ids.stream().map(catalog::detail).toList();
        return new Comparison(versions, marks(versions), directions());
    }

    static Map<String, List<Mark>> marks(List<VersionDetail> versions) {
        Map<String, List<Mark>> marks = new LinkedHashMap<>();
        for (Attribute a : CompareAttributes.ALL) {
            List<BigDecimal> values = versions.stream().map(a.value()).toList();
            if (!sameUnit(versions, a, values)) {
                continue;
            }
            List<Mark> m = Marker.mark(values, a.direction());
            if (m.stream().anyMatch(Objects::nonNull)) {
                marks.put(a.key(), m);
            }
        }
        return marks;
    }

    /** km/l contra km/kWh não se compara: atributo fica sem cor. */
    private static boolean sameUnit(List<VersionDetail> versions, Attribute a, List<BigDecimal> values) {
        return IntStream.range(0, versions.size())
                .filter(i -> values.get(i) != null)
                .mapToObj(i -> a.unit().apply(versions.get(i)))
                .distinct().count() <= 1;
    }

    private static Map<String, Direction> directions() {
        Map<String, Direction> d = new LinkedHashMap<>();
        CompareAttributes.ALL.forEach(a -> d.put(a.key(), a.direction()));
        return d;
    }
}
