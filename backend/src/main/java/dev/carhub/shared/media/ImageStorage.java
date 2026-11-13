package dev.carhub.shared.media;

import org.springframework.core.io.Resource;

import java.util.Optional;

/**
 * Onde as imagens moram. Hoje: disco (volume Docker). Trocar por S3/MinIO
 * é uma nova implementação, sem mexer no domínio — que só guarda a chave.
 */
public interface ImageStorage {

    /** Grava e devolve a chave ("versions/9f3c...jpg"), que vira /media/{chave}. */
    String store(String folder, byte[] bytes, String extension);

    Optional<Resource> load(String key);

    void delete(String key);
}
