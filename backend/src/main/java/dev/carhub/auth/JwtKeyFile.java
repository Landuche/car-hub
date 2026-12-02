package dev.carhub.auth;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.PosixFilePermissions;
import java.security.SecureRandom;
import java.util.Base64;

/**
 * Chave dos logins gerada pela própria aplicação, guardada num arquivo fora do banco
 * (backups e dumps do banco não levam a chave). Criada na primeira subida, lida nas próximas.
 */
final class JwtKeyFile {

    static final int BYTES = 32;

    private JwtKeyFile() {
    }

    static byte[] readOrCreate(Path file) {
        try {
            if (!Files.exists(file)) {
                create(file);
            }
            byte[] key = Base64.getDecoder().decode(Files.readString(file).strip());
            if (key.length < BYTES) {
                throw new IllegalStateException("A chave em " + file + " é curta demais (apague o arquivo para gerar outra).");
            }
            return key;
        } catch (IOException e) {
            throw new UncheckedIOException("Não deu para ler ou criar a chave dos logins em " + file, e);
        }
    }

    /** Grava num temporário e move: nunca fica um arquivo pela metade; se outro processo criou antes, vale o dele. */
    private static void create(Path file) throws IOException {
        Path dir = file.toAbsolutePath().getParent();
        Files.createDirectories(dir);
        byte[] key = new byte[BYTES];
        new SecureRandom().nextBytes(key);
        Path tmp = Files.createTempFile(dir, ".jwt", ".tmp");
        try {
            ownerOnly(tmp);
            Files.writeString(tmp, Base64.getEncoder().encodeToString(key));
            try {
                Files.move(tmp, file, StandardCopyOption.ATOMIC_MOVE);
            } catch (AtomicMoveNotSupportedException e) {
                Files.move(tmp, file);
            }
        } catch (FileAlreadyExistsException e) {
            // outra instância criou primeiro
        } finally {
            Files.deleteIfExists(tmp);
        }
    }

    private static void ownerOnly(Path p) throws IOException {
        if (p.getFileSystem().supportedFileAttributeViews().contains("posix")) {
            Files.setPosixFilePermissions(p, PosixFilePermissions.fromString("rw-------"));
        }
    }
}
