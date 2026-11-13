package dev.carhub.fipe;

import dev.carhub.catalog.domain.Enums.Fuel;
import dev.carhub.fipe.FipeGateway.YearOption;

import java.text.Normalizer;
import java.time.YearMonth;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Conversões dos textos da API FIPE ("R$ 7.434,00", "novembro de 2026", "2026 Flex"). */
final class FipeFormats {

    private FipeFormats() {
    }

    /** Na FIPE, ano-modelo 32000 = veículo 0 km. */
    static final String ZERO_KM_YEAR = "32000";

    private static final Pattern PRICE = Pattern.compile("R\\$\\s*([\\d.]+),(\\d{2})");

    private static final List<String> MONTHS = List.of("janeiro", "fevereiro", "marco", "abril", "maio", "junho",
            "julho", "agosto", "setembro", "outubro", "novembro", "dezembro");

    /** Nomes de combustível da FIPE aceitos para cada combustível nosso, na ordem de preferência. */
    private static final Map<Fuel, List<String>> FUEL_NAMES = Map.of(
            Fuel.GASOLINE, List.of("gasolina"),
            Fuel.ETHANOL, List.of("alcool"),
            Fuel.FLEX, List.of("flex", "gasolina"),
            Fuel.DIESEL, List.of("diesel"),
            Fuel.HYBRID, List.of("hibrido", "gasolina", "flex"),
            Fuel.PLUG_IN_HYBRID, List.of("hibrido", "gasolina", "flex"),
            Fuel.ELECTRIC, List.of("eletrico")
    );

    /** "R$ 7.434,00" → 743400 centavos. */
    static long cents(String text) {
        Matcher m = text == null ? null : PRICE.matcher(text);
        if (m == null || !m.find()) {
            throw new FipeGateway.FipeException("Preço em formato inesperado: " + text);
        }
        return Long.parseLong(m.group(1).replace(".", "")) * 100 + Long.parseLong(m.group(2));
    }

    /** "novembro de 2026" ou "novembro/2026" → 2026-11. */
    static YearMonth month(String text) {
        String[] parts = plain(text == null ? "" : text).trim().split("\\s+de\\s+|/");
        int idx = parts.length == 2 ? MONTHS.indexOf(parts[0].trim()) : -1;
        if (idx < 0 || !parts[1].trim().matches("\\d{4}")) {
            throw new FipeGateway.FipeException("Mês em formato inesperado: " + text);
        }
        return YearMonth.of(Integer.parseInt(parts[1].trim()), idx + 1);
    }

    /**
     * Escolhe o ano-combustível da FIPE que corresponde à versão.
     * Ano exato primeiro; se a FIPE ainda não tem o ano e a versão é do ano corrente
     * (ou futuro), usa o "0 km". Com mais de uma opção, desempata pelo combustível.
     */
    static Optional<YearOption> pickYear(List<YearOption> options, int modelYear, Fuel fuel, int currentYear) {
        List<YearOption> sameYear = withYear(options, String.valueOf(modelYear));
        if (sameYear.isEmpty() && modelYear >= currentYear) {
            sameYear = withYear(options, ZERO_KM_YEAR);
        }
        if (sameYear.size() <= 1) {
            return sameYear.stream().findFirst();
        }
        for (String wanted : FUEL_NAMES.getOrDefault(fuel, List.of())) {
            Optional<YearOption> hit = sameYear.stream().filter(o -> plain(o.name()).contains(wanted)).findFirst();
            if (hit.isPresent()) {
                return hit;
            }
        }
        return Optional.empty();
    }

    static boolean isZeroKm(String yearCode) {
        return yearCode != null && yearCode.startsWith(ZERO_KM_YEAR + "-");
    }

    private static List<YearOption> withYear(List<YearOption> options, String year) {
        return options.stream().filter(o -> o.code() != null && o.code().startsWith(year + "-")).toList();
    }

    private static String plain(String s) {
        return Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase();
    }
}
