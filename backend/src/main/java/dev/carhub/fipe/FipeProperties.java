package dev.carhub.fipe;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;

/**
 * @param enabled         desliga toda chamada externa (testes, ambiente sem rede)
 * @param baseUrl         API Parallelum v2
 * @param token           token gratuito/pago (header X-Subscription-Token); vazio = sem token
 * @param cron            quando o job procura versões desatualizadas
 * @param requestInterval pausa mínima entre duas chamadas (a API limita por janela curta)
 * @param maxRequestsPerRun teto por execução, para sobrar cota no dia
 */
@ConfigurationProperties("carhub.fipe")
public record FipeProperties(
        boolean enabled,
        String baseUrl,
        String token,
        String cron,
        Duration requestInterval,
        int maxRequestsPerRun
) {
    public boolean hasToken() {
        return token != null && !token.isBlank();
    }
}
