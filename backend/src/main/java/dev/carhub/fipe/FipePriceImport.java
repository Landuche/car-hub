package dev.carhub.fipe;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.DateTimeException;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;

/**
 * Meses antigos que a API gratuita não dá: entram por arquivo (código FIPE + ano + mês + preço).
 * O valor vale para todas as versões ativas com aquele código e ano. Mês que já veio da API não é sobrescrito.
 */
@Service
public class FipePriceImport {

    public static final int MAX_ROWS = 5000;

    /** @param price em reais (ex.: 89990.00) */
    public record PriceRow(String fipeCode, Integer year, String month, BigDecimal price) {
    }

    public record PriceImportRequest(List<PriceRow> prices) {
    }

    public record RowError(int index, String message) {
    }

    /**
     * @param saved    linhas gravadas (uma linha pode valer para mais de uma versão)
     * @param keptApi  linhas ignoradas porque o mês já tinha o valor oficial da API
     * @param unmatched linhas sem versão com aquele código e ano
     */
    public record PriceImportReport(int total, int saved, int keptApi, int unmatched, List<RowError> errors) {
    }

    private final FipeStore store;

    public FipePriceImport(FipeStore store) {
        this.store = store;
    }

    @Transactional
    public PriceImportReport run(PriceImportRequest request) {
        List<PriceRow> rows = request == null || request.prices() == null ? List.of() : request.prices();
        if (rows.size() > MAX_ROWS) {
            throw dev.carhub.shared.web.Problems.badRequest("Arquivo grande demais",
                    "Envie no máximo " + MAX_ROWS + " linhas por vez.");
        }
        int saved = 0, keptApi = 0, unmatched = 0;
        List<RowError> errors = new ArrayList<>();
        YearMonth limit = YearMonth.now().plusMonths(1);
        for (int i = 0; i < rows.size(); i++) {
            PriceRow r = rows.get(i);
            String problem = validate(r, limit);
            if (problem != null) {
                errors.add(new RowError(i, problem));
                continue;
            }
            List<Long> ids = store.versionsWith(r.fipeCode(), r.year());
            if (ids.isEmpty()) {
                unmatched++;
                errors.add(new RowError(i, "Nenhuma versão com código " + r.fipeCode() + " e ano " + r.year() + "."));
                continue;
            }
            long cents = r.price().movePointRight(2).longValueExact();
            boolean any = false;
            for (Long id : ids) {
                any |= store.upsertImported(id, YearMonth.parse(r.month()), cents);
            }
            if (any) saved++;
            else keptApi++;
        }
        return new PriceImportReport(rows.size(), saved, keptApi, unmatched, errors);
    }

    private static String validate(PriceRow r, YearMonth limit) {
        if (r == null) return "Linha vazia.";
        if (r.fipeCode() == null || !r.fipeCode().matches("^[0-9]{6}-[0-9]$")) return "fipeCode no formato 001234-5.";
        if (r.year() == null || r.year() < 1900 || r.year() > 2100) return "year inválido.";
        try {
            if (r.month() == null || YearMonth.parse(r.month()).isAfter(limit)) return "month no formato AAAA-MM, sem data futura.";
        } catch (DateTimeException e) {
            return "month no formato AAAA-MM (ex.: 2025-03).";
        }
        if (r.price() == null || r.price().signum() <= 0) return "price precisa ser maior que zero (em reais).";
        if (r.price().scale() > 2) return "price com no máximo 2 casas decimais.";
        return null;
    }
}
