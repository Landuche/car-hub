package dev.carhub.shared.media;

import dev.carhub.shared.web.NotFoundException;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;

/** GET /media/{pasta}/{arquivo}. As chaves são únicas (uuid), então o cache pode ser eterno. */
@RestController
public class MediaController {

    private final ImageStorage storage;

    public MediaController(ImageStorage storage) {
        this.storage = storage;
    }

    @GetMapping("/media/{folder}/{file}")
    public ResponseEntity<Resource> get(@PathVariable String folder, @PathVariable String file) {
        String key = folder + "/" + file;
        Resource resource = storage.load(key).orElseThrow(() -> new NotFoundException("Imagem não encontrada"));
        MediaType type = key.endsWith(".png") ? MediaType.IMAGE_PNG : MediaType.IMAGE_JPEG;
        return ResponseEntity.ok()
                .contentType(type)
                .cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable())
                .header("X-Content-Type-Options", "nosniff")
                .body(resource);
    }
}
