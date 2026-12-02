package dev.carhub.garage;

import dev.carhub.catalog.domain.Enums.VersionStatus;
import dev.carhub.catalog.domain.PhotoAngle;
import dev.carhub.catalog.repository.VersionRepository;
import dev.carhub.garage.GarageStore.CarRow;
import dev.carhub.garage.GarageStore.PhotoRow;
import dev.carhub.shared.media.ImageProcessor;
import dev.carhub.shared.media.ImageStorage;
import dev.carhub.shared.web.NotFoundException;
import dev.carhub.shared.web.Problems;
import dev.carhub.user.UserRepository;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Service
@Transactional
public class GarageService {

    public static final int MAX_CARS = 30;
    public static final int MAX_PHOTOS = 10;
    public static final int MAX_PHOTO_BYTES = 5 * 1024 * 1024;

    public record AddInput(@NotNull(message = "escolha a versão") Long versionId,
                           @Size(max = 60, message = "até 60 caracteres") String nickname,
                           @Size(max = 2000, message = "até 2.000 caracteres") String description,
                           Boolean current) {
    }

    /**
     * @param sharePhotos     mostrar as fotos deste carro na página da versão (null = não muda)
     * @param rightsConfirmed obrigatório ao ligar o compartilhamento: "as fotos são minhas ou tenho direito de usá-las"
     */
    public record UpdateInput(@Size(max = 60, message = "até 60 caracteres") String nickname,
                              @Size(max = 2000, message = "até 2.000 caracteres") String description,
                              boolean current, Boolean sharePhotos, Boolean rightsConfirmed) {
    }

    public record Owner(String name, String slug, String photoUrl) {
    }

    public record CarVersion(Long id, String brand, String model, String name, int year) {
    }

    /** @param hidden escondida pelo admin da página da versão (continua na garagem) */
    public record Photo(Long id, String url, String thumbUrl, PhotoAngle angle, boolean hidden) {
    }

    /** Card no perfil: capa (miniatura) ou, sem fotos, a foto da versão. */
    public record GarageCard(Long id, String nickname, String description, boolean current, CarVersion version,
                             String coverUrl, int photoCount) {
    }

    /** Página do carro: todas as fotos e o dono. */
    public record GarageCar(Long id, Owner owner, String nickname, String description, boolean current,
                            boolean sharePhotos, CarVersion version, Long coverPhotoId, List<Photo> photos,
                            String fallbackPhotoUrl, Instant createdAt) {
    }

    private final GarageStore store;
    private final VersionRepository versions;
    private final UserRepository users;
    private final ImageProcessor images;
    private final ImageStorage storage;

    public GarageService(GarageStore store, VersionRepository versions, UserRepository users,
                         ImageProcessor images, ImageStorage storage) {
        this.store = store;
        this.versions = versions;
        this.users = users;
        this.images = images;
        this.storage = storage;
    }

    // ---- leitura ----------------------------------------------------------------

    @Transactional(readOnly = true)
    public List<GarageCard> ofUser(String slug) {
        long userId = users.findBySlug(slug).orElseThrow(() -> new NotFoundException("Perfil " + slug + " não encontrado")).getId();
        return store.cardsOf(userId).stream().map(GarageService::card).toList();
    }

    @Transactional(readOnly = true)
    public List<GarageCard> mine(long userId) {
        return store.cardsOf(userId).stream().map(GarageService::card).toList();
    }

    @Transactional(readOnly = true)
    public GarageCar car(long carId) {
        CarRow r = store.car(carId).orElseThrow(() -> notFound(carId));
        List<Photo> photos = store.photos(carId).stream()
                .map(p -> new Photo(p.id(), url(p.imageKey()), url(p.thumbKey()), p.angle(), p.hidden())).toList();
        return new GarageCar(r.id(), new Owner(r.ownerName(), r.ownerSlug(), url(r.ownerPhoto())), r.nickname(),
                r.description(), r.current(), r.sharePhotos(), version(r), r.coverPhotoId(), photos,
                url(r.versionPhoto()), r.createdAt());
    }

    // ---- escrita (sempre do próprio usuário) -----------------------------------------

    public GarageCar add(long userId, AddInput in) {
        versions.findById(in.versionId()).filter(v -> v.getStatus() == VersionStatus.ACTIVE)
                .orElseThrow(() -> new NotFoundException("Versão " + in.versionId() + " não encontrada"));
        if (store.countCars(userId) >= MAX_CARS) {
            throw Problems.badRequest("Garagem cheia", "Cabem até " + MAX_CARS + " carros na garagem.");
        }
        long id = store.insert(userId, in.versionId(), blankToNull(in.nickname()), blankToNull(in.description()),
                in.current() == null || in.current());
        return car(id);
    }

    public GarageCar update(long userId, long carId, UpdateInput in) {
        own(userId, carId);
        boolean wasSharing = store.sharing(carId);
        boolean share = in.sharePhotos() == null ? wasSharing : in.sharePhotos();
        if (share && !wasSharing && !Boolean.TRUE.equals(in.rightsConfirmed())) {
            throw Problems.badRequest("Confirme os direitos",
                    "Para mostrar as fotos na página da versão, confirme que elas são suas ou que você tem direito de usá-las.");
        }
        store.update(carId, blankToNull(in.nickname()), blankToNull(in.description()), in.current(), share);
        return car(carId);
    }

    public void delete(long userId, long carId) {
        own(userId, carId);
        List<String> keys = new ArrayList<>();
        store.photos(carId).forEach(p -> {
            keys.add(p.imageKey());
            keys.add(p.thumbKey());
        });
        store.delete(carId);
        deleteFiles(keys, List.of());
    }

    public GarageCar setPhotoAngle(long userId, long carId, long photoId, PhotoAngle angle) {
        own(userId, carId);
        if (!store.setAngle(carId, photoId, angle)) {
            throw new NotFoundException("Foto " + photoId + " não encontrada");
        }
        return car(carId);
    }

    public GarageCar addPhoto(long userId, long carId, byte[] upload, PhotoAngle angle) {
        own(userId, carId);
        if (upload.length > MAX_PHOTO_BYTES) {
            throw Problems.badRequest("Foto grande demais", "Envie fotos de até 5 MB.");
        }
        if (store.countPhotos(carId) >= MAX_PHOTOS) {
            throw Problems.badRequest("Limite de fotos", "Cada carro tem até " + MAX_PHOTOS + " fotos.");
        }
        var processed = images.toJpegWithThumb(upload);
        // A limpeza do rollback é registrada logo após gravar cada arquivo, antes de qualquer SQL.
        String image = storage.store("garage", processed.full().bytes(), "jpg");
        deleteFiles(List.of(), List.of(image));
        String thumb = storage.store("garage", processed.thumb().bytes(), "jpg");
        deleteFiles(List.of(), List.of(thumb));
        store.addPhoto(carId, image, thumb, angle);
        return car(carId);
    }

    public GarageCar deletePhoto(long userId, long carId, long photoId) {
        own(userId, carId);
        PhotoRow p = store.deletePhoto(carId, photoId)
                .orElseThrow(() -> new NotFoundException("Foto " + photoId + " não encontrada"));
        deleteFiles(List.of(p.imageKey(), p.thumbKey()), List.of());
        return car(carId);
    }

    public GarageCar setCover(long userId, long carId, long photoId) {
        own(userId, carId);
        if (!store.setCover(carId, photoId)) {
            throw new NotFoundException("Foto " + photoId + " não encontrada");
        }
        return car(carId);
    }

    public List<GarageCard> reorder(long userId, List<Long> ids) {
        store.reorder(userId, ids == null ? List.of() : ids);
        return mine(userId);
    }

    // ---------------------------------------------------------------------------------

    /** Carro de outra pessoa responde 404 (não confirma que existe). */
    private void own(long userId, long carId) {
        long owner = store.ownerOf(carId).orElseThrow(() -> notFound(carId));
        if (owner != userId) {
            throw notFound(carId);
        }
    }

    private static NotFoundException notFound(long carId) {
        return new NotFoundException("Carro " + carId + " não encontrado na garagem");
    }

    private static GarageCard card(CarRow r) {
        String cover = r.coverThumb() != null ? url(r.coverThumb()) : url(r.versionPhoto());
        return new GarageCard(r.id(), r.nickname(), r.description(), r.current(), version(r), cover, r.photoCount());
    }

    private static CarVersion version(CarRow r) {
        return new CarVersion(r.versionId(), r.brand(), r.model(), r.versionName(), r.year());
    }

    private static String url(String key) {
        return key == null ? null : "/media/" + key;
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.strip();
    }

    /** Arquivos somem depois do commit (os antigos) ou no rollback (os recém-gravados). */
    private void deleteFiles(List<String> onCommit, List<String> onRollback) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            onCommit.forEach(storage::delete);
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                (status == STATUS_COMMITTED ? onCommit : onRollback).forEach(storage::delete);
            }
        });
    }
}
