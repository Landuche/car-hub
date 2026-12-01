package dev.carhub.catalog.web;

import dev.carhub.shared.media.ImageProcessor;
import dev.carhub.shared.media.ImageStorage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

import java.io.InputStream;
import java.util.HashSet;
import java.util.Set;

/**
 * Na subida, gera a miniatura das fotos oficiais que não têm (as de antes da
 * galeria por ângulo) e atualiza a capa das versões afetadas. Depois da
 * primeira vez não sobra nada para fazer e isto vira uma consulta vazia.
 */
@Component
class ThumbnailBackfill implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(ThumbnailBackfill.class);

    private final VersionPhotos photos;
    private final ImageStorage storage;
    private final ImageProcessor images;

    ThumbnailBackfill(VersionPhotos photos, ImageStorage storage, ImageProcessor images) {
        this.photos = photos;
        this.storage = storage;
        this.images = images;
    }

    @Override
    public void run(ApplicationArguments args) {
        Set<Long> versions = new HashSet<>();
        for (VersionPhotos.Keyed p : photos.withoutThumb()) {
            try {
                var file = storage.load(p.image());
                if (file.isEmpty()) {
                    continue;
                }
                byte[] bytes;
                try (InputStream in = file.get().getInputStream()) {
                    bytes = in.readAllBytes();
                }
                String thumb = storage.store("versions", images.toThumb(bytes).bytes(), "jpg");
                photos.setThumb(p.id(), thumb);
                versions.add(p.versionId());
            } catch (Exception e) {
                log.warn("Miniatura da foto {} não gerada: {}", p.id(), e.getMessage());
            }
        }
        versions.forEach(photos::syncCover);
        if (!versions.isEmpty()) {
            log.info("Miniaturas geradas para {} versões", versions.size());
        }
    }
}
