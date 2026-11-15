package dev.carhub.garage;

import dev.carhub.catalog.domain.PhotoAngle;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

/** SQL da garagem (garage_car + garage_photo). */
@Repository
class GarageStore {

    record CarRow(long id, long userId, String ownerName, String ownerSlug, String ownerPhoto,
                  String nickname, String description, boolean current, boolean sharePhotos, int position,
                  Instant createdAt,
                  long versionId, String brand, String model, String versionName, int year, String versionPhoto,
                  Long coverPhotoId, String coverImage, String coverThumb, int photoCount) {
    }

    record PhotoRow(long id, String imageKey, String thumbKey, int position, PhotoAngle angle, boolean hidden) {
    }

    private static final String SELECT = """
            SELECT g.id, g.user_id, g.nickname, g.description, g.is_current, g.share_photos, g.position, g.created_at,
                   g.cover_photo_id,
                   u.name AS owner_name, u.slug AS owner_slug, u.photo AS owner_photo,
                   v.id AS version_id, v.name AS version_name, v.model_year, v.main_photo,
                   m.name AS model, b.name AS brand,
                   cp.image_key AS cover_image, cp.thumb_key AS cover_thumb,
                   (SELECT count(*) FROM garage_photo p WHERE p.car_id = g.id) AS photo_count
            FROM garage_car g
            JOIN app_user u ON u.id = g.user_id
            JOIN car_version v ON v.id = g.version_id
            JOIN car_model m ON m.id = v.model_id
            JOIN brand b ON b.id = m.brand_id
            LEFT JOIN garage_photo cp ON cp.id = g.cover_photo_id
            """;

    private final JdbcClient db;

    GarageStore(JdbcClient db) {
        this.db = db;
    }

    long insert(long userId, long versionId, String nickname, String description, boolean current) {
        return db.sql("""
                INSERT INTO garage_car (user_id, version_id, nickname, description, is_current, position)
                VALUES (:u, :v, :n, :d, :c, (SELECT coalesce(max(position), -1) + 1 FROM garage_car WHERE user_id = :u))
                RETURNING id
                """)
                .param("u", userId).param("v", versionId).param("n", nickname).param("d", description).param("c", current)
                .query(Long.class).single();
    }

    void update(long id, String nickname, String description, boolean current, boolean share) {
        db.sql("""
                UPDATE garage_car SET nickname = :n, description = :d, is_current = :c, share_photos = :s, updated_at = now()
                WHERE id = :id
                """)
                .param("n", nickname).param("d", description).param("c", current).param("s", share).param("id", id)
                .update();
    }

    boolean sharing(long carId) {
        return db.sql("SELECT share_photos FROM garage_car WHERE id = :id").param("id", carId).query(Boolean.class).single();
    }

    boolean setAngle(long carId, long photoId, PhotoAngle angle) {
        return db.sql("UPDATE garage_photo SET angle = :a WHERE id = :p AND car_id = :c")
                .param("a", angle == null ? null : angle.name()).param("p", photoId).param("c", carId).update() > 0;
    }

    void delete(long id) {
        db.sql("DELETE FROM garage_car WHERE id = :id").param("id", id).update();
    }

    Optional<Long> ownerOf(long carId) {
        return db.sql("SELECT user_id FROM garage_car WHERE id = :id").param("id", carId).query(Long.class).optional();
    }

    int countCars(long userId) {
        return db.sql("SELECT count(*) FROM garage_car WHERE user_id = :u").param("u", userId).query(Integer.class).single();
    }

    int countPhotos(long carId) {
        return db.sql("SELECT count(*) FROM garage_photo WHERE car_id = :c").param("c", carId).query(Integer.class).single();
    }

    List<CarRow> cardsOf(long userId) {
        return db.sql(SELECT + " WHERE g.user_id = :u ORDER BY g.position, g.id").param("u", userId)
                .query((rs, n) -> car(rs)).list();
    }

    Optional<CarRow> car(long carId) {
        return db.sql(SELECT + " WHERE g.id = :id").param("id", carId).query((rs, n) -> car(rs)).optional();
    }

    List<PhotoRow> photos(long carId) {
        return db.sql("""
                SELECT id, image_key, thumb_key, position, angle, hidden FROM garage_photo WHERE car_id = :c ORDER BY position, id
                """)
                .param("c", carId)
                .query((rs, n) -> {
                    String angle = rs.getString("angle");
                    return new PhotoRow(rs.getLong("id"), rs.getString("image_key"), rs.getString("thumb_key"),
                            rs.getInt("position"), angle == null ? null : PhotoAngle.valueOf(angle), rs.getBoolean("hidden"));
                })
                .list();
    }

    /** A primeira foto do carro vira capa automaticamente. */
    long addPhoto(long carId, String imageKey, String thumbKey, PhotoAngle angle) {
        long id = db.sql("""
                INSERT INTO garage_photo (car_id, image_key, thumb_key, angle, position)
                VALUES (:c, :i, :t, :a, (SELECT coalesce(max(position), -1) + 1 FROM garage_photo WHERE car_id = :c))
                RETURNING id
                """)
                .param("c", carId).param("i", imageKey).param("t", thumbKey).param("a", angle == null ? null : angle.name())
                .query(Long.class).single();
        db.sql("UPDATE garage_car SET cover_photo_id = :p, updated_at = now() WHERE id = :c AND cover_photo_id IS NULL")
                .param("p", id).param("c", carId).update();
        return id;
    }

    /** Apaga a foto; se era a capa, a próxima foto vira capa. */
    Optional<PhotoRow> deletePhoto(long carId, long photoId) {
        Optional<PhotoRow> photo = photos(carId).stream().filter(p -> p.id() == photoId).findFirst();
        photo.ifPresent(p -> {
            db.sql("DELETE FROM garage_photo WHERE id = :p").param("p", photoId).update();
            db.sql("""
                    UPDATE garage_car SET cover_photo_id =
                        (SELECT id FROM garage_photo WHERE car_id = :c ORDER BY position, id LIMIT 1), updated_at = now()
                    WHERE id = :c AND cover_photo_id IS NULL
                    """).param("c", carId).update();
        });
        return photo;
    }

    boolean setCover(long carId, long photoId) {
        return db.sql("""
                UPDATE garage_car SET cover_photo_id = :p, updated_at = now()
                WHERE id = :c AND EXISTS (SELECT 1 FROM garage_photo WHERE id = :p AND car_id = :c)
                """).param("p", photoId).param("c", carId).update() > 0;
    }

    /** Nova ordem dos carros do usuário (ids de outros usuários são ignorados). */
    void reorder(long userId, List<Long> ids) {
        for (int i = 0; i < ids.size(); i++) {
            db.sql("UPDATE garage_car SET position = :p WHERE id = :id AND user_id = :u")
                    .param("p", i).param("id", ids.get(i)).param("u", userId).update();
        }
    }

    private static CarRow car(ResultSet rs) throws SQLException {
        long cover = rs.getLong("cover_photo_id");
        Long coverId = rs.wasNull() ? null : cover;
        return new CarRow(rs.getLong("id"), rs.getLong("user_id"), rs.getString("owner_name"), rs.getString("owner_slug"),
                rs.getString("owner_photo"), rs.getString("nickname"), rs.getString("description"),
                rs.getBoolean("is_current"), rs.getBoolean("share_photos"), rs.getInt("position"),
                rs.getTimestamp("created_at").toInstant(),
                rs.getLong("version_id"), rs.getString("brand"), rs.getString("model"), rs.getString("version_name"),
                rs.getInt("model_year"), rs.getString("main_photo"), coverId, rs.getString("cover_image"),
                rs.getString("cover_thumb"), rs.getInt("photo_count"));
    }
}
