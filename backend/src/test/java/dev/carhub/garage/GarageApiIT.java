package dev.carhub.garage;

import com.jayway.jsonpath.JsonPath;
import dev.carhub.support.PostgresTestConfig;
import dev.carhub.support.TestTokens;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.annotation.Transactional;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** Garagem: carros, fotos com capa, ordem e dono. Rollback no fim; fotos num diretório temporário. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("seed")
@Import(PostgresTestConfig.class)
@Transactional
class GarageApiIT {

    static final Path MEDIA;

    static {
        try {
            MEDIA = Files.createTempDirectory("carhub-garage-");
        } catch (IOException e) {
            throw new ExceptionInInitializerError(e);
        }
    }

    @DynamicPropertySource
    static void media(DynamicPropertyRegistry r) {
        r.add("carhub.media.dir", MEDIA::toString);
    }

    @Autowired
    MockMvcTester mvc;
    @Autowired
    JdbcClient db;

    long bmw;
    long civic;
    String ana;
    String rui;

    @BeforeEach
    void setUp() {
        bmw = db.sql("SELECT id FROM car_version WHERE slug = '323i-2-5'").query(Long.class).single();
        civic = db.sql("SELECT id FROM car_version WHERE slug = 'lxs-1-8-at'").query(Long.class).single();
        ana = TestTokens.bearer(user("Ana", "ana"), List.of("USER"));
        rui = TestTokens.bearer(user("Rui", "rui"), List.of("USER"));
    }

    private long user(String name, String slug) {
        return db.sql("INSERT INTO app_user (name, slug, email, password_hash) VALUES (:n, :s, :e, 'x') RETURNING id")
                .param("n", name).param("s", slug).param("e", slug + "@exemplo.dev").query(Long.class).single();
    }

    private MvcTestResult add(String token, long version, String nickname) {
        return mvc.post().uri("/api/me/garage").header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                .content("{\"versionId\":%d,\"nickname\":\"%s\",\"description\":\"Comprei em 2015.\"}".formatted(version, nickname))
                .exchange();
    }

    private static long id(MvcTestResult r, String path) throws Exception {
        return ((Number) JsonPath.read(r.getResponse().getContentAsString(StandardCharsets.UTF_8), path)).longValue();
    }

    private static byte[] jpeg(int w, int h) throws IOException {
        var out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB), "jpg", out);
        return out.toByteArray();
    }

    private MvcTestResult upload(String token, long car) throws IOException {
        return mvc.post().uri("/api/me/garage/{id}/photos", car).header("Authorization", token)
                .multipart().file(new MockMultipartFile("file", "f.jpg", "image/jpeg", jpeg(1200, 800))).exchange();
    }

    @Test
    void addsCarsInOrderAndShowsThemOnTheProfile() throws Exception {
        assertThat(add(ana, bmw, "Azulão")).hasStatus(HttpStatus.CREATED).bodyJson()
                .hasPathSatisfying("$.version.model", v -> v.assertThat().isEqualTo("Série 3"))
                .hasPathSatisfying("$.current", v -> v.assertThat().isEqualTo(true));
        long second = id(add(ana, civic, "Civiquinho"), "$.id");
        long first = db.sql("SELECT id FROM garage_car WHERE nickname = 'Azulão'").query(Long.class).single();

        assertThat(mvc.get().uri("/api/users/ana/garage")).hasStatusOk().bodyJson()
                .hasPathSatisfying("$[*].nickname", v -> v.assertThat().asArray().containsExactly("Azulão", "Civiquinho"));

        assertThat(mvc.put().uri("/api/me/garage/order").header("Authorization", ana).contentType(MediaType.APPLICATION_JSON)
                .content("{\"ids\":[%d,%d]}".formatted(second, first))).hasStatusOk();
        assertThat(mvc.get().uri("/api/users/ana/garage")).bodyJson()
                .hasPathSatisfying("$[*].nickname", v -> v.assertThat().asArray().containsExactly("Civiquinho", "Azulão"));
    }

    @Test
    void photosGetAThumbnailAndTheFirstBecomesTheCover() throws Exception {
        long car = id(add(ana, bmw, "Azulão"), "$.id");
        var r1 = upload(ana, car);
        assertThat(r1).hasStatusOk();
        long p1 = id(r1, "$.photos[0].id");
        long p2 = id(upload(ana, car), "$.photos[1].id");

        assertThat(mvc.get().uri("/api/garage/{id}", car)).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.coverPhotoId", v -> v.assertThat().isEqualTo((int) p1))
                .hasPathSatisfying("$.owner.slug", v -> v.assertThat().isEqualTo("ana"));
        String thumb = JsonPath.read(mvc.get().uri("/api/garage/{id}", car).exchange().getResponse()
                .getContentAsString(StandardCharsets.UTF_8), "$.photos[0].thumbUrl");
        var img = ImageIO.read(MEDIA.resolve(thumb.substring("/media/".length())).toFile());
        assertThat(img.getWidth()).isEqualTo(640);

        assertThat(mvc.put().uri("/api/me/garage/{c}/cover/{p}", car, p2).header("Authorization", ana)).hasStatusOk()
                .bodyJson().hasPathSatisfying("$.coverPhotoId", v -> v.assertThat().isEqualTo((int) p2));
        // apagar a capa: a outra foto assume
        assertThat(mvc.delete().uri("/api/me/garage/{c}/photos/{p}", car, p2).header("Authorization", ana)).hasStatusOk()
                .bodyJson().hasPathSatisfying("$.coverPhotoId", v -> v.assertThat().isEqualTo((int) p1));
        assertThat(mvc.get().uri("/api/users/ana/garage")).bodyJson()
                .hasPathSatisfying("$[0].photoCount", v -> v.assertThat().isEqualTo(1));
    }

    @Test
    void onlyTheOwnerCanChangeACar() throws Exception {
        long car = id(add(ana, bmw, "Azulão"), "$.id");
        assertThat(mvc.put().uri("/api/me/garage/{id}", car).header("Authorization", rui).contentType(MediaType.APPLICATION_JSON)
                .content("{\"nickname\":\"meu\",\"current\":false}")).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(upload(rui, car)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(mvc.delete().uri("/api/me/garage/{id}", car).header("Authorization", rui)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(mvc.post().uri("/api/me/garage").contentType(MediaType.APPLICATION_JSON)
                .content("{\"versionId\":" + bmw + "}")).hasStatus(HttpStatus.UNAUTHORIZED);

        assertThat(mvc.put().uri("/api/me/garage/{id}", car).header("Authorization", ana).contentType(MediaType.APPLICATION_JSON)
                .content("{\"nickname\":\"  \",\"description\":\"Vendido em 2020.\",\"current\":false}")).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.nickname", v -> v.assertThat().isNull())
                .hasPathSatisfying("$.current", v -> v.assertThat().isEqualTo(false));
    }

    @Test
    void deletingACarRemovesItsPhotos() throws Exception {
        long car = id(add(ana, bmw, "Azulão"), "$.id");
        upload(ana, car);
        assertThat(mvc.delete().uri("/api/me/garage/{id}", car).header("Authorization", ana)).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(mvc.get().uri("/api/garage/{id}", car)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(db.sql("SELECT count(*) FROM garage_photo").query(Long.class).single()).isZero();
    }

    @Test
    void rejectsSmallImagesAndUnknownVersions() throws Exception {
        long car = id(add(ana, bmw, "Azulão"), "$.id");
        assertThat(mvc.post().uri("/api/me/garage/{id}/photos", car).header("Authorization", ana)
                .multipart().file(new MockMultipartFile("file", "f.jpg", "image/jpeg", jpeg(200, 150))))
                .hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(add(ana, 999_999, "x")).hasStatus(HttpStatus.NOT_FOUND);
    }
}
