package dev.carhub.user;

import dev.carhub.shared.media.ImageProcessor;
import dev.carhub.shared.media.ImageStorage;
import dev.carhub.shared.web.NotFoundException;
import dev.carhub.shared.web.Problems;
import dev.carhub.user.UserDtos.Me;
import dev.carhub.user.UserDtos.ProfileInput;
import dev.carhub.user.UserDtos.PublicProfile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
@Transactional
public class UserService {

    private final UserRepository users;
    private final ImageProcessor images;
    private final ImageStorage storage;

    public UserService(UserRepository users, ImageProcessor images, ImageStorage storage) {
        this.users = users;
        this.images = images;
        this.storage = storage;
    }

    @Transactional(readOnly = true)
    public Me me(long id) {
        return Me.of(user(id));
    }

    @Transactional(readOnly = true)
    public PublicProfile profile(String slug) {
        return users.findBySlug(slug).map(PublicProfile::of)
                .orElseThrow(() -> new NotFoundException("Perfil " + slug + " não encontrado"));
    }

    public Me update(long id, ProfileInput in) {
        User u = user(id);
        String bio = in.bio() == null || in.bio().isBlank() ? null : in.bio().trim();
        u.updateProfile(in.name().trim(), bio);
        return Me.of(u);
    }

    public Me replacePhoto(long id, byte[] upload) {
        User u = user(id);
        String key = storage.store("users", images.toAvatar(upload).bytes(), "jpg");
        afterCommit(u.replacePhoto(key), key);
        return Me.of(u);
    }

    public Me removePhoto(long id) {
        User u = user(id);
        afterCommit(u.replacePhoto(null), null);
        return Me.of(u);
    }

    private User user(long id) {
        // Token válido de conta apagada: trata como sessão expirada.
        return users.findById(id).orElseThrow(() -> Problems.unauthorized("Sessão expirada. Entre de novo."));
    }

    /** Foto antiga some só depois do commit; a nova some se der rollback. */
    private void afterCommit(String deleteOnCommit, String deleteOnRollback) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            storage.delete(deleteOnCommit);
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                storage.delete(status == STATUS_COMMITTED ? deleteOnCommit : deleteOnRollback);
            }
        });
    }
}
