package dev.carhub.shared.media;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

/** Imagens num diretório local (no Docker, o volume montado em /data/media). */
@Component
public class LocalImageStorage implements ImageStorage {

    /** Só chaves geradas aqui: pasta/uuid.ext — nada de "../". */
    static final Pattern KEY = Pattern.compile("^[a-z0-9-]+/[a-f0-9-]{36}\\.(jpg|png)$");

    private final Path root;

    public LocalImageStorage(@Value("${carhub.media.dir}") String dir) {
        this.root = Path.of(dir).toAbsolutePath().normalize();
    }

    @Override
    public String store(String folder, byte[] bytes, String extension) {
        String key = folder + "/" + UUID.randomUUID() + "." + extension;
        if (!KEY.matcher(key).matches()) {
            throw new IllegalArgumentException("Chave inválida: " + key);
        }
        try {
            Path target = root.resolve(key);
            Files.createDirectories(target.getParent());
            Path tmp = Files.createTempFile(target.getParent(), ".upload-", ".tmp");
            Files.write(tmp, bytes);
            Files.move(tmp, target, java.nio.file.StandardCopyOption.ATOMIC_MOVE);
            return key;
        } catch (IOException e) {
            throw new UncheckedIOException("Não deu para gravar a imagem", e);
        }
    }

    @Override
    public Optional<Resource> load(String key) {
        if (key == null || !KEY.matcher(key).matches()) {
            return Optional.empty();
        }
        Path file = root.resolve(key).normalize();
        return file.startsWith(root) && Files.isRegularFile(file) ? Optional.of(new FileSystemResource(file)) : Optional.empty();
    }

    @Override
    public void delete(String key) {
        if (key == null || !KEY.matcher(key).matches()) {
            return;
        }
        try {
            Files.deleteIfExists(root.resolve(key));
        } catch (IOException e) {
            // arquivo órfão não quebra o fluxo; no pior caso sobra lixo no disco
        }
    }
}
