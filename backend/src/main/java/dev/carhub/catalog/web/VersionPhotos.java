package dev.carhub.catalog.web;

import dev.carhub.catalog.domain.PhotoAngle;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;

/**
 * Fotos de uma versão: as oficiais (version_photo) e as dos donos que autorizaram
 * mostrar (garage_photo de carros com share_photos, não escondidas pelo admin).
 */
@Repository
public class VersionPhotos {

    /** Foto oficial do catálogo. */
    public record CatalogPhoto(Long id, PhotoAngle angle, String url, String thumbUrl) {
    }

    /** Foto de um dono, com o crédito e o link para o carro na garagem. */
    public record OwnerPhoto(Long id, PhotoAngle angle, String url, String thumbUrl, Long carId,
                             String ownerName, String ownerSlug) {
    }

    /** Arquivos de uma foto (para apagar do disco). */
    public record Keys(String image, String thumb) {
    }

    /** Ordem dos ângulos no SQL (a mesma do enum). */
    private static final String ANGLE_ORDER = "array_position(ARRAY[" + Arrays.stream(PhotoAngle.values())
            .map(a -> "'" + a.name() + "'").collect(Collectors.joining(",")) + "]::varchar[], %s)";

    /** Quantas fotos de donos a ficha mostra no máximo. */
    static final int MAX_OWNER_PHOTOS = 48;

    private final JdbcClient db;

    public VersionPhotos(JdbcClient db) {
        this.db = db;
    }

    public List<CatalogPhoto> catalog(long versionId) {
        return db.sql("SELECT id, angle, image_key, thumb_key FROM version_photo WHERE version_id = :v ORDER BY "
                        + ANGLE_ORDER.formatted("angle") + ", position, id")
                .param("v", versionId)
                .query((rs, n) -> new CatalogPhoto(rs.getLong("id"), PhotoAngle.valueOf(rs.getString("angle")),
                        url(rs.getString("image_key")), url(thumbOr(rs.getString("thumb_key"), rs.getString("image_key")))))
                .list();
    }

    public List<OwnerPhoto> owners(long versionId) {
        return db.sql("""
                SELECT p.id, p.angle, p.image_key, p.thumb_key, g.id AS car_id, u.name, u.slug
                FROM garage_photo p
                JOIN garage_car g ON g.id = p.car_id
                JOIN app_user u ON u.id = g.user_id
                WHERE g.version_id = :v AND g.share_photos AND NOT p.hidden
                ORDER BY p.created_at DESC, p.id DESC
                LIMIT :max
                """)
                .param("v", versionId).param("max", MAX_OWNER_PHOTOS)
                .query((rs, n) -> {
                    String angle = rs.getString("angle");
                    return new OwnerPhoto(rs.getLong("id"), angle == null ? null : PhotoAngle.valueOf(angle),
                            url(rs.getString("image_key")), url(rs.getString("thumb_key")), rs.getLong("car_id"),
                            rs.getString("name"), rs.getString("slug"));
                })
                .list();
    }

    /** Grava a foto do ângulo. Em ângulo único, substitui a anterior e devolve os arquivos dela. */
    public Optional<Keys> put(long versionId, PhotoAngle angle, String image, String thumb) {
        Optional<Keys> old = Optional.empty();
        if (angle.single()) {
            old = db.sql("SELECT image_key, thumb_key FROM version_photo WHERE version_id = :v AND angle = :a")
                    .param("v", versionId).param("a", angle.name())
                    .query((rs, n) -> new Keys(rs.getString("image_key"), rs.getString("thumb_key"))).optional();
            db.sql("DELETE FROM version_photo WHERE version_id = :v AND angle = :a")
                    .param("v", versionId).param("a", angle.name()).update();
        }
        db.sql("""
                INSERT INTO version_photo (version_id, angle, image_key, thumb_key, position)
                VALUES (:v, :a, :i, :t, (SELECT coalesce(max(position), -1) + 1 FROM version_photo WHERE version_id = :v))
                """).param("v", versionId).param("a", angle.name()).param("i", image).param("t", thumb).update();
        syncCover(versionId);
        return old;
    }

    public Optional<Keys> delete(long versionId, long photoId) {
        Optional<Keys> keys = db.sql("SELECT image_key, thumb_key FROM version_photo WHERE id = :p AND version_id = :v")
                .param("p", photoId).param("v", versionId)
                .query((rs, n) -> new Keys(rs.getString("image_key"), rs.getString("thumb_key"))).optional();
        keys.ifPresent(k -> {
            db.sql("DELETE FROM version_photo WHERE id = :p").param("p", photoId).update();
            syncCover(versionId);
        });
        return keys;
    }

    public Optional<Long> idOf(long versionId, PhotoAngle angle) {
        return db.sql("SELECT id FROM version_photo WHERE version_id = :v AND angle = :a ORDER BY id LIMIT 1")
                .param("v", versionId).param("a", angle.name()).query(Long.class).optional();
    }

    /** Admin esconde (ou volta a mostrar) uma foto de dono na página da versão. */
    public boolean hideOwnerPhoto(long photoId, boolean hidden) {
        return db.sql("UPDATE garage_photo SET hidden = :h WHERE id = :p").param("h", hidden).param("p", photoId).update() > 0;
    }

    /**
     * Capa (car_version.main_photo e main_thumb) = frente 3/4 ou, sem ela, a primeira
     * foto na ordem dos ângulos.
     */
    public void syncCover(long versionId) {
        String first = "FROM version_photo WHERE version_id = :v ORDER BY " + ANGLE_ORDER.formatted("angle") + ", position, id LIMIT 1";
        db.sql("UPDATE car_version SET main_photo = (SELECT image_key " + first + "), main_thumb = (SELECT thumb_key "
                        + first + "), updated_at = now() WHERE id = :v")
                .param("v", versionId).update();
    }

    /** Fotos oficiais sem miniatura (de antes da galeria): id, versão e chave da imagem. */
    public List<Keyed> withoutThumb() {
        return db.sql("SELECT id, version_id, image_key FROM version_photo WHERE thumb_key IS NULL ORDER BY id")
                .query((rs, n) -> new Keyed(rs.getLong("id"), rs.getLong("version_id"), rs.getString("image_key"))).list();
    }

    public record Keyed(long id, long versionId, String image) {
    }

    public void setThumb(long photoId, String thumb) {
        db.sql("UPDATE version_photo SET thumb_key = :t WHERE id = :p").param("t", thumb).param("p", photoId).update();
    }

    private static String thumbOr(String thumb, String image) {
        return thumb != null ? thumb : image;
    }

    private static String url(String key) {
        return key == null ? null : "/media/" + key;
    }
}
