package dev.carhub.admin;

import com.jayway.jsonpath.JsonPath;
import dev.carhub.support.PostgresTestConfig;
import dev.carhub.support.TestTokens;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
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

import static org.assertj.core.api.Assertions.assertThat;

/** Cadastro pelo admin. Tudo some no rollback; os números são inventados. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("seed")
@Import(PostgresTestConfig.class)
@Transactional
class AdminApiIT {

    static final String TOKEN = TestTokens.ADMIN;
    static final Path MEDIA;

    static {
        try {
            MEDIA = Files.createTempDirectory("carhub-media-");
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
    org.springframework.jdbc.core.simple.JdbcClient db;

    private MvcTestResult send(String method, String uri, String json) {
        var req = switch (method) {
            case "POST" -> mvc.post();
            case "PUT" -> mvc.put();
            case "DELETE" -> mvc.delete();
            default -> mvc.get();
        };
        var r = req.uri(uri).header("Authorization", TOKEN);
        return json == null ? r.exchange() : r.contentType(MediaType.APPLICATION_JSON).content(json).exchange();
    }

    private static long id(MvcTestResult r) throws Exception {
        return ((Number) JsonPath.read(r.getResponse().getContentAsString(StandardCharsets.UTF_8), "$.id")).longValue();
    }

    @Test
    void withoutTheRightTokenEverythingIs401() {
        assertThat(mvc.get().uri("/api/admin/session")).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(mvc.get().uri("/api/admin/session").header("Authorization", "Bearer errado")).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(mvc.post().uri("/api/admin/brands").contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"X\"}"))
                .hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(send("GET", "/api/admin/session", null)).hasStatus(HttpStatus.NO_CONTENT);
        // logado, mas sem papel ADMIN
        assertThat(mvc.get().uri("/api/admin/session").header("Authorization", TestTokens.USER)).hasStatus(HttpStatus.FORBIDDEN);
    }

    @Test
    void createsBrandModelVersionAndFillsTheSheet() throws Exception {
        var brand = send("POST", "/api/admin/brands", "{\"name\":\"Marca Teste\",\"country\":\"BR\"}");
        assertThat(brand).hasStatus(HttpStatus.CREATED).bodyJson().extractingPath("$.slug").isEqualTo("marca-teste");

        var model = send("POST", "/api/admin/brands/" + id(brand) + "/models", "{\"name\":\"Sedã X\",\"bodyType\":\"SEDAN\"}");
        assertThat(model).hasStatus(HttpStatus.CREATED);

        var version = send("POST", "/api/admin/models/" + id(model) + "/versions",
                "{\"year\":2015,\"name\":\"1.6 Flex\",\"fuel\":\"FLEX\",\"fipeCode\":\"000000-1\"}");
        assertThat(version).hasStatus(HttpStatus.CREATED).bodyJson().extractingPath("$.slug").isEqualTo("1-6-flex");
        long v = id(version);

        var sheet = send("PUT", "/api/admin/versions/" + v + "/sheet", """
                {"engine": {"powerCv": 120, "powerRpm": 6000, "displacementCc": 1600, "cylinders": 4},
                 "dimensions": {"weightKg": 1200, "fuelTankL": 50},
                 "consumption": [{"energy": "GASOLINE", "city": 10.0, "highway": 12.0},
                                 {"energy": "ETHANOL", "city": 7.0}]}""");
        assertThat(sheet).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.sheet.engine.powerCv", p -> p.assertThat().isEqualTo(120))
                .hasPathSatisfying("$.metrics.weightToPowerKgPerCv", p -> p.assertThat().isEqualTo(10.0))
                .hasPathSatisfying("$.sheet.consumption.length()", p -> p.assertThat().isEqualTo(2));

        // a leitura pública já enxerga
        assertThat(mvc.get().uri("/api/versions?q=marca teste")).hasStatusOk().bodyJson()
                .extractingPath("$.content[0].name").isEqualTo("1.6 Flex");
    }

    @Test
    void duplicatesAre409() throws Exception {
        assertThat(send("POST", "/api/admin/brands", "{\"name\":\"bmw\"}")).hasStatus(HttpStatus.CONFLICT);

        var brand = send("POST", "/api/admin/brands", "{\"name\":\"Outra\"}");
        var model = send("POST", "/api/admin/brands/" + id(brand) + "/models", "{\"name\":\"M\",\"bodyType\":\"HATCH\"}");
        String body = "{\"year\":2020,\"name\":\"1.0\",\"fuel\":\"FLEX\"}";
        assertThat(send("POST", "/api/admin/models/" + id(model) + "/versions", body)).hasStatus(HttpStatus.CREATED);
        assertThat(send("POST", "/api/admin/models/" + id(model) + "/versions", body)).hasStatus(HttpStatus.CONFLICT);
    }

    @Test
    void invalidNumbersComeBackPerField() throws Exception {
        long v = idOfSeeded("323i");
        assertThat(send("PUT", "/api/admin/versions/" + v + "/sheet", "{\"engine\":{\"powerCv\":-5},\"dimensions\":{\"doors\":9}}"))
                .hasStatus(HttpStatus.BAD_REQUEST).bodyJson()
                .extractingPath("$.errors[*].field").asArray().containsExactlyInAnyOrder("engine.powerCv", "dimensions.doors");
    }

    @Test
    void ethanolFiguresOnlyForVersionsThatRunOnEthanol() throws Exception {
        long v = idOfSeeded("323i"); // gasolina
        var sheet = "{\"engine\":{\"powerCv\":150,\"powerCvEthanol\":160}}";
        assertThat(send("PUT", "/api/admin/versions/" + v + "/sheet", sheet)).hasStatus(HttpStatus.BAD_REQUEST);
        long flex = idOfSeeded("civic"); // flex
        assertThat(send("PUT", "/api/admin/versions/" + flex + "/sheet", sheet)).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.sheet.engine.powerCvEthanol", x -> x.assertThat().asNumber().isEqualTo(160));
    }

    @Test
    void equipmentKeepsUnknownApartFromAbsent() throws Exception {
        long v = idOfSeeded("passat");
        var sheet = "{\"equipment\":{\"airbags\":6,\"ncapStars\":4,\"ncapYear\":2019,"
                + "\"abs\":\"STANDARD\",\"rearCamera\":\"OPTIONAL\",\"ledHeadlights\":\"ABSENT\"}}";
        assertThat(send("PUT", "/api/admin/versions/" + v + "/sheet", sheet)).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.sheet.equipment.airbags", x -> x.assertThat().asNumber().isEqualTo(6))
                .hasPathSatisfying("$.sheet.equipment.rearCamera", x -> x.assertThat().isEqualTo("OPTIONAL"))
                .hasPathSatisfying("$.sheet.equipment.ledHeadlights", x -> x.assertThat().isEqualTo("ABSENT"))
                // não informado continua null (sem informação), não vira "não tem"
                .hasPathSatisfying("$.sheet.equipment.isofix", x -> x.assertThat().isNull());
        assertThat(send("PUT", "/api/admin/versions/" + v + "/sheet", "{\"equipment\":{\"airbags\":20}}"))
                .hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(send("PUT", "/api/admin/versions/" + v + "/sheet", "{\"equipment\":{\"abs\":\"TALVEZ\"}}"))
                .hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void consumptionMustMatchTheFuel() throws Exception {
        long gasolineOnly = idOfSeeded("323i");
        assertThat(send("PUT", "/api/admin/versions/" + gasolineOnly + "/sheet",
                "{\"consumption\":[{\"energy\":\"ELECTRICITY\",\"city\":6.0}]}"))
                .hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(send("PUT", "/api/admin/versions/" + gasolineOnly + "/sheet",
                "{\"consumption\":[{\"energy\":\"GASOLINE\"}]}"))
                .hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void editingTheVersionKeepsTheSheet() throws Exception {
        long v = idOfSeeded("passat");
        assertThat(send("PUT", "/api/admin/versions/" + v,
                "{\"year\":1999,\"name\":\"2.8 V6 30V\",\"generation\":\"B5\",\"fuel\":\"GASOLINE\",\"origin\":\"IMPORTED\"}"))
                .hasStatusOk().bodyJson()
                .hasPathSatisfying("$.slug", p -> p.assertThat().isEqualTo("2-8-v6-30v"))
                .hasPathSatisfying("$.sheet.engine.cylinders", p -> p.assertThat().isEqualTo(6));
    }

    @Test
    void uploadsAPhotoAndServesItAsJpeg() throws Exception {
        long v = idOfSeeded("civic");
        var png = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(2400, 1500, BufferedImage.TYPE_INT_RGB), "png", png);

        var upload = mvc.post().uri("/api/admin/versions/" + v + "/photo").header("Authorization", TOKEN)
                .multipart().file(new MockMultipartFile("file", "civic.png", "image/png", png.toByteArray())).exchange();
        assertThat(upload).hasStatusOk();
        String url = JsonPath.read(upload.getResponse().getContentAsString(StandardCharsets.UTF_8), "$.photoUrl");
        assertThat(url).matches("/media/versions/[a-f0-9-]{36}\\.jpg");

        assertThat(mvc.get().uri(url)).hasStatusOk().hasContentType(MediaType.IMAGE_JPEG);
        // a busca pública já devolve a foto no card
        assertThat(mvc.get().uri("/api/versions?q=civic")).bodyJson().extractingPath("$.content[0].photoUrl").isEqualTo(url);

        assertThat(send("DELETE", "/api/admin/versions/" + v + "/photo", null)).hasStatusOk()
                .bodyJson().extractingPath("$.photoUrl").isNull();
    }

    @Test
    void rejectsNonImagesAndPathTricks() throws Exception {
        long v = idOfSeeded("civic");
        assertThat(mvc.post().uri("/api/admin/versions/" + v + "/photo").header("Authorization", TOKEN)
                .multipart().file(new MockMultipartFile("file", "x.jpg", "image/jpeg", "não sou imagem".getBytes())))
                .hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(mvc.get().uri("/media/versions/..%2F..%2Fetc%2Fpasswd")).hasStatus4xxClientError();
        assertThat(mvc.get().uri("/media/versions/nao-existe.jpg")).hasStatus(HttpStatus.NOT_FOUND);
    }

    @Test
    void fullSaveValidatesConsumptionAgainstTheNewFuel() throws Exception {
        long civic = idOfSeeded("civic");
        // flex -> elétrico trocando o consumo junto: válido só se salvo numa tacada
        assertThat(send("PUT", "/api/admin/versions/" + civic + "/full", """
                {"version": {"year": 2010, "name": "LXS 1.8 AT", "fuel": "ELECTRIC"},
                 "sheet": {"consumption": [{"energy": "ELECTRICITY", "city": 6.5}]}}"""))
                .hasStatusOk().bodyJson()
                .hasPathSatisfying("$.fuel", p -> p.assertThat().isEqualTo("ELECTRIC"))
                .hasPathSatisfying("$.sheet.consumption[0].unit", p -> p.assertThat().isEqualTo("km/kWh"));

        assertThat(send("PUT", "/api/admin/versions/" + civic + "/full", """
                {"version": {"year": 2010, "name": "", "fuel": "FLEX"}, "sheet": {"engine": {"powerCv": -1}}}"""))
                .hasStatus(HttpStatus.BAD_REQUEST).bodyJson()
                .extractingPath("$.errors[*].field").asArray().containsExactlyInAnyOrder("version.name", "sheet.engine.powerCv");
    }

    @Test
    void deletesAVersionAndTheEmptyModelAndBrand() throws Exception {
        var brand = send("POST", "/api/admin/brands", "{\"name\":\"Some Já\"}");
        var model = send("POST", "/api/admin/brands/" + id(brand) + "/models", "{\"name\":\"Efêmero\",\"bodyType\":\"HATCH\"}");
        long a = id(send("POST", "/api/admin/models/" + id(model) + "/versions", "{\"year\":2020,\"name\":\"1.0\",\"fuel\":\"FLEX\"}"));
        long b = id(send("POST", "/api/admin/models/" + id(model) + "/versions", "{\"year\":2021,\"name\":\"1.0\",\"fuel\":\"FLEX\"}"));
        var png = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(800, 500, BufferedImage.TYPE_INT_RGB), "png", png);
        assertThat(mvc.post().uri("/api/admin/versions/" + a + "/photos?angle=FRONT_34").header("Authorization", TOKEN)
                .multipart().file(new MockMultipartFile("file", "a.png", "image/png", png.toByteArray()))).hasStatusOk();

        // a primeira sai sozinha: o modelo ainda tem a outra
        assertThat(send("DELETE", "/api/admin/versions/" + a, null)).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.modelRemoved", p -> p.assertThat().isEqualTo(false));
        assertThat(mvc.get().uri("/api/versions/" + a)).hasStatus(HttpStatus.NOT_FOUND);

        // a última leva modelo e marca
        assertThat(send("DELETE", "/api/admin/versions/" + b, null)).hasStatusOk().bodyJson()
                .hasPathSatisfying("$.modelRemoved", p -> p.assertThat().isEqualTo(true))
                .hasPathSatisfying("$.brandRemoved", p -> p.assertThat().isEqualTo(true));
        assertThat(send("DELETE", "/api/admin/versions/" + b, null)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(mvc.get().uri("/api/brands")).bodyJson().extractingPath("$[*].name").asArray().doesNotContain("Some Já");
    }

    @Test
    void wontDeleteAVersionSomeoneReviewedOrOwns() throws Exception {
        long civic = idOfSeeded("civic");
        long ana = db.sql("INSERT INTO app_user (name, slug, email, password_hash) VALUES ('Ana', 'ana', 'ana@exemplo.dev', 'x') RETURNING id")
                .query(Long.class).single();
        assertThat(mvc.post().uri("/api/me/garage").header("Authorization", TestTokens.bearer(ana, java.util.List.of("USER")))
                .contentType(MediaType.APPLICATION_JSON).content("{\"versionId\":" + civic + "}")).hasStatus2xxSuccessful();
        assertThat(send("DELETE", "/api/admin/versions/" + civic, null)).hasStatus(HttpStatus.CONFLICT).bodyJson()
                .extractingPath("$.detail").asString().contains("1 carro na garagem");
        assertThat(mvc.get().uri("/api/versions/" + civic)).hasStatusOk();
        // e só admin exclui
        assertThat(mvc.delete().uri("/api/admin/versions/" + civic).header("Authorization", TestTokens.USER))
                .hasStatus(HttpStatus.FORBIDDEN);
    }

    private long idOfSeeded(String q) throws Exception {
        var r = mvc.get().uri("/api/versions?q={q}", q).exchange();
        return ((Number) JsonPath.read(r.getResponse().getContentAsString(StandardCharsets.UTF_8), "$.content[0].id")).longValue();
    }
}
