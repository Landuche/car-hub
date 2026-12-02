package dev.carhub.fipe;

import java.time.YearMonth;
import java.util.List;

/** O que o CarHub precisa da API FIPE. Implementação real: {@link ParallelumClient}. */
public interface FipeGateway {

    /** Mês de referência vigente (o mais recente publicado). */
    YearMonth currentReference();

    /** Anos-modelo do código, ex.: [{2026-5, "2026 Flex"}, {32000-5, "32000 Flex"}]. Vazio = código desconhecido. */
    List<YearOption> years(String fipeCode);

    /** Preços dos últimos meses (no plano gratuito, 3), do mais novo para o mais antigo. */
    List<MonthPrice> history(String fipeCode, String yearCode);

    /**
     * Requisições HTTP feitas desde que a aplicação subiu (cada nova tentativa conta).
     * Quem não sabe contar devolve 0, e cada chamada vale uma requisição.
     */
    default long requestsMade() {
        return 0;
    }

    record YearOption(String code, String name) {
    }

    record MonthPrice(YearMonth month, long priceCents) {
    }

    /** Falha da API (rede, 5xx, resposta estranha). Não derruba a aplicação: vira status ERROR. */
    class FipeException extends RuntimeException {
        public FipeException(String message) {
            super(message);
        }

        public FipeException(String message, Throwable cause) {
            super(message, cause);
        }
    }

    /** Acabou a cota do dia: a execução para e continua na próxima. */
    class QuotaExceededException extends FipeException {
        public QuotaExceededException(String message) {
            super(message);
        }
    }
}
