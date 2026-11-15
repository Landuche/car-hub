package dev.carhub.catalog.web;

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

/** Galeria por ângulo (catálogo) e fotos dos donos na página da versão. Rollback no fim. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("seed")
@Import(PostgresTestConfig.class)
@Transactional
class PhotoGalleryIT {

    static final Path MEDIA;

    static {
        try {
            MEDIA = Files.createTempDirectory("carhub-gallery-");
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

    long passat;
    String ana;

    @BeforeEach
    void setUp() {
        passat = db.sql("SELECT id FROM car_version WHERE slug = '2-8-v6'").query(Long.class).single();
        long id = db.sql("INSERT INTO app_user (name, slug, email, password_hash) VALUES ('Ana', 'ana', 'ana@exemplo.dev', 'x') RETURNING id")
                .query(Long.class).single();
        ana = TestTokens.bearer(id, List.of("USER"));
    }

    private static MockMultipartFile jpeg() throws IOException {
        var out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(1000, 600, BufferedImage.TYPE_INT_RGB), "jpg", out);
        return new MockMultipartFile("file", "f.jpg", "image/jpeg", out.toByteArray());
    }

    private MvcTestResult adminPhoto(String angle) throws IOException {
        return mvc.post().uri("/api/admin/versions/{v}/photos?angle={a}", passat, angle)
                .header("Authorization", TestTokens.ADMIN).multipart().file(jpeg()).exchange();
    }

    private static String body(MvcTestResult r) throws Exception {
        return r.getResponse().getContentAsString(StandardCharsets.UTF_8);
    }

    @Test
    void catalogKeepsOnePhotoPerAngleInOrderAndTheFront34IsTheCover() throws Exception {
        adminPhoto("SIDE");
        adminPhoto("INTERIOR");
        adminPhoto("OTHER");
        adminPhoto("OTHER");
        var front = adminPhoto("FRONT_34");
        assertThat(front).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.photos[*].angle", v -> v.assertThat().asArray()
                        .containsExactly("FRONT_34", "SIDE", "INTERIOR", "OTHER", "OTHER"));
        String cover = JsonPath.read(body(front), "$.photos[0].url");
        assertThat(JsonPath.<String>read(body(front), "$.photoUrl")).isEqualTo(cover);

        // trocar a lateral substitui (não acumula) e apaga o arquivo antigo depois do commit
        var again = adminPhoto("SIDE");
        assertThat(JsonPath.<List<String>>read(body(again), "$.photos[*].angle")).containsOnlyOnce("SIDE");

        // a capa dos cards (main_photo) acompanha
        assertThat(mvc.get().uri("/api/versions?q=passat")).bodyJson()
                .hasPathSatisfying("$.content[0].photoUrl", v -> v.assertThat().isEqualTo(cover));

        long frontId = ((Number) JsonPath.read(body(again), "$.photos[0].id")).longValue();
        var deleted = mvc.delete().uri("/api/admin/versions/{v}/photos/{p}", passat, frontId)
                .header("Authorization", TestTokens.ADMIN).exchange();
        assertThat(deleted).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.photos[0].angle", v -> v.assertThat().isEqualTo("SIDE"));
        assertThat(mvc.post().uri("/api/admin/versions/{v}/photos?angle=SIDE", passat).header("Authorization", ana)
                .multipart().file(jpeg())).hasStatus(HttpStatus.FORBIDDEN);
    }

    @Test
    void ownerPhotosShowOnTheVersionOnlyWhenSharedAndNotHidden() throws Exception {
        long car = ((Number) JsonPath.read(body(mvc.post().uri("/api/me/garage").header("Authorization", ana)
                .contentType(MediaType.APPLICATION_JSON).content("{\"versionId\":" + passat + "}").exchange()), "$.id")).longValue();
        var up = mvc.post().uri("/api/me/garage/{c}/photos?angle=SIDE", car).header("Authorization", ana)
                .multipart().file(jpeg()).exchange();
        long photo = ((Number) JsonPath.read(body(up), "$.photos[0].id")).longValue();

        assertThat(mvc.get().uri("/api/versions/{v}", passat)).bodyJson()
                .hasPathSatisfying("$.ownerPhotos", v -> v.assertThat().asArray().isEmpty());

        // ligar sem confirmar os direitos: recusado
        assertThat(mvc.put().uri("/api/me/garage/{c}", car).header("Authorization", ana).contentType(MediaType.APPLICATION_JSON)
                .content("{\"current\":true,\"sharePhotos\":true}")).hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(mvc.put().uri("/api/me/garage/{c}", car).header("Authorization", ana).contentType(MediaType.APPLICATION_JSON)
                .content("{\"current\":true,\"sharePhotos\":true,\"rightsConfirmed\":true}")).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.sharePhotos", v -> v.assertThat().isEqualTo(true));

        assertThat(mvc.get().uri("/api/versions/{v}", passat)).bodyJson()
                .hasPathSatisfying("$.ownerPhotos[0].ownerSlug", v -> v.assertThat().isEqualTo("ana"))
                .hasPathSatisfying("$.ownerPhotos[0].angle", v -> v.assertThat().isEqualTo("SIDE"))
                .hasPathSatisfying("$.ownerPhotos[0].carId", v -> v.assertThat().isEqualTo((int) car));

        // admin esconde: some da versão, continua na garagem (marcada como escondida)
        assertThat(mvc.put().uri("/api/admin/owner-photos/{p}/hidden?value=true", photo).header("Authorization", TestTokens.ADMIN))
                .hasStatus(HttpStatus.NO_CONTENT);
        assertThat(mvc.get().uri("/api/versions/{v}", passat)).bodyJson()
                .hasPathSatisfying("$.ownerPhotos", v -> v.assertThat().asArray().isEmpty());
        assertThat(mvc.get().uri("/api/garage/{c}", car)).bodyJson()
                .hasPathSatisfying("$.photos[0].hidden", v -> v.assertThat().isEqualTo(true));

        // desligar o compartilhamento (já ligado antes não pede confirmação de novo)
        assertThat(mvc.put().uri("/api/me/garage/{c}", car).header("Authorization", ana).contentType(MediaType.APPLICATION_JSON)
                .content("{\"current\":true,\"sharePhotos\":false}")).hasStatusOk();
    }
}
