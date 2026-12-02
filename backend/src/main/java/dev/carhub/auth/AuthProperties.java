package dev.carhub.auth;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;

/**
 * @param jwtSecret     segredo HMAC dos access tokens (mín. 32 caracteres). Vazio = usa a chave de jwtKeyFile
 * @param jwtKeyFile    arquivo da chave gerada na primeira subida, quando não há jwtSecret (fora do banco)
 * @param accessTtl     validade do access token (curta: vive só na memória do front)
 * @param refreshTtl    validade do refresh token (cookie HttpOnly)
 * @param rotationGrace por quanto tempo um refresh token recém-trocado ainda é aceito (várias abas abrindo juntas)
 * @param secureCookie  cookie só por HTTPS (ligar em produção)
 * @param adminEmail    esse usuário vira ADMIN ao subir (e é criado se houver adminPassword)
 * @param adminPassword senha do admin criado no primeiro boot (opcional)
 */
@ConfigurationProperties("carhub.auth")
public record AuthProperties(
        String jwtSecret,
        String jwtKeyFile,
        Duration accessTtl,
        Duration refreshTtl,
        Duration rotationGrace,
        boolean secureCookie,
        String adminEmail,
        String adminPassword
) {
}
