package dev.carhub.admin;

import dev.carhub.admin.AdminDtos.BrandInput;
import dev.carhub.admin.AdminDtos.FullInput;
import dev.carhub.admin.AdminDtos.ModelInput;
import dev.carhub.admin.AdminDtos.SheetInput;
import dev.carhub.admin.AdminDtos.VersionInput;
import dev.carhub.catalog.domain.Brand;
import dev.carhub.catalog.domain.CarModel;
import dev.carhub.catalog.domain.Enums.Energy;
import dev.carhub.catalog.domain.Enums.Fuel;
import dev.carhub.catalog.domain.TechnicalSheet;
import dev.carhub.catalog.domain.PhotoAngle;
import dev.carhub.catalog.domain.Version;
import dev.carhub.catalog.domain.sheet.SheetSections.Chassis;
import dev.carhub.catalog.domain.sheet.SheetSections.ConsumptionFigure;
import dev.carhub.catalog.domain.sheet.SheetSections.Dimensions;
import dev.carhub.catalog.domain.sheet.SheetSections.Drive;
import dev.carhub.catalog.domain.sheet.SheetSections.Engine;
import dev.carhub.catalog.domain.sheet.SheetSections.Equipment;
import dev.carhub.catalog.domain.sheet.SheetSections.Performance;
import dev.carhub.catalog.repository.BrandRepository;
import dev.carhub.catalog.repository.CarModelRepository;
import dev.carhub.catalog.repository.TechnicalSheetRepository;
import dev.carhub.catalog.repository.VersionRepository;
import dev.carhub.catalog.web.CatalogDtos.BrandDto;
import dev.carhub.catalog.web.CatalogDtos.ModelDto;
import dev.carhub.catalog.web.CatalogDtos.VersionDetail;
import dev.carhub.catalog.web.CatalogQueryService;
import dev.carhub.catalog.web.VersionPhotos;
import dev.carhub.shared.media.ImageProcessor;
import dev.carhub.shared.media.ImageStorage;
import dev.carhub.shared.web.NotFoundException;
import dev.carhub.shared.web.Problems;
import dev.carhub.shared.web.Slugs;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.EnumSet;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

import static dev.carhub.catalog.domain.Enums.Energy.DIESEL;
import static dev.carhub.catalog.domain.Enums.Energy.ELECTRICITY;
import static dev.carhub.catalog.domain.Enums.Energy.ETHANOL;
import static dev.carhub.catalog.domain.Enums.Energy.GASOLINE;

/** Cadastro do catálogo pelo admin. */
@Service
@Transactional
public class AdminService {

    /** Que linhas de consumo fazem sentido para cada combustível da versão. */
    static final Map<Fuel, Set<Energy>> ALLOWED_ENERGY = Map.of(
            Fuel.GASOLINE, EnumSet.of(GASOLINE),
            Fuel.ETHANOL, EnumSet.of(ETHANOL),
            Fuel.FLEX, EnumSet.of(GASOLINE, ETHANOL),
            Fuel.DIESEL, EnumSet.of(DIESEL),
            Fuel.HYBRID, EnumSet.of(GASOLINE, ETHANOL),
            Fuel.PLUG_IN_HYBRID, EnumSet.of(GASOLINE, ETHANOL, ELECTRICITY),
            Fuel.ELECTRIC, EnumSet.of(ELECTRICITY)
    );

    private final BrandRepository brands;
    private final CarModelRepository models;
    private final VersionRepository versions;
    private final TechnicalSheetRepository sheets;
    private final CatalogQueryService catalog;
    private final ImageProcessor images;
    private final ImageStorage storage;
    private final VersionPhotos photos;
    private final JdbcClient db;
    @jakarta.persistence.PersistenceContext
    private jakarta.persistence.EntityManager entities;

    public AdminService(BrandRepository brands, CarModelRepository models, VersionRepository versions,
                        TechnicalSheetRepository sheets, CatalogQueryService catalog,
                        ImageProcessor images, ImageStorage storage, VersionPhotos photos, JdbcClient db) {
        this.brands = brands;
        this.models = models;
        this.versions = versions;
        this.sheets = sheets;
        this.catalog = catalog;
        this.images = images;
        this.storage = storage;
        this.photos = photos;
        this.db = db;
    }

    /** Resultado da exclusão: se o modelo e a marca ficaram vazios e saíram também. */
    public record Deleted(boolean modelRemoved, boolean brandRemoved) {
    }

    /**
     * Exclui a versão de vez. O banco leva junto (cascade) ficha, consumo, fotos oficiais,
     * preços e estado da FIPE e o contador de visitas; os arquivos das fotos saem do disco
     * depois do commit. Conteúdo de usuários (avaliações, carros na garagem) bloqueia.
     */
    public Deleted deleteVersion(Long id) {
        Version v = version(id);
        long modelId = v.getModel().getId();
        long brandId = v.getModel().getBrand().getId();
        // Trava modelo e versão antes de contar: avaliação ou garagem nova dessa versão espera
        // (e falha depois, sem apagar nada de ninguém); outra exclusão no mesmo modelo também.
        db.sql("SELECT id FROM car_model WHERE id = :v FOR UPDATE").param("v", modelId).query(Long.class).list();
        db.sql("SELECT id FROM car_version WHERE id = :v FOR UPDATE").param("v", id).query(Long.class).list();
        long reviews = count("SELECT count(*) FROM review WHERE version_id = :v", id);
        long garage = count("SELECT count(*) FROM garage_car WHERE version_id = :v", id);
        if (reviews + garage > 0) {
            throw Problems.conflict("Versão em uso", "Não dá para excluir: " + inUse(reviews, garage)
                    + " usam esta versão. Isso apagaria conteúdo de usuários.");
        }
        List<String> files = db.sql("""
                        SELECT image_key AS k FROM version_photo WHERE version_id = :v
                        UNION SELECT thumb_key FROM version_photo WHERE version_id = :v
                        UNION SELECT main_photo FROM car_version WHERE id = :v
                        UNION SELECT main_thumb FROM car_version WHERE id = :v
                        """).param("v", id).query(String.class).list().stream().filter(Objects::nonNull).toList();
        versions.flush();
        entities.detach(v);
        db.sql("DELETE FROM car_version WHERE id = :v").param("v", id).update();
        boolean modelGone = count("SELECT count(*) FROM car_version WHERE model_id = :v", modelId) == 0;
        if (modelGone) db.sql("DELETE FROM car_model WHERE id = :m").param("m", modelId).update();
        boolean brandGone = modelGone && count("SELECT count(*) FROM car_model WHERE brand_id = :v", brandId) == 0;
        if (brandGone) db.sql("DELETE FROM brand WHERE id = :b").param("b", brandId).update();
        afterCommitAll(files, List.of());
        return new Deleted(modelGone, brandGone);
    }

    private long count(String sql, long id) {
        return db.sql(sql).param("v", id).query(Long.class).single();
    }

    private static String inUse(long reviews, long garage) {
        String r = reviews == 1 ? "1 avaliação" : reviews + " avaliações";
        String g = garage == 1 ? "1 carro na garagem" : garage + " carros na garagem";
        return reviews > 0 && garage > 0 ? r + " e " + g : reviews > 0 ? r : g;
    }

    public BrandDto createBrand(BrandInput in) {
        String name = in.name().trim();
        String slug = Slugs.of(name);
        if (brands.existsBySlugOrNameIgnoreCase(slug, name)) {
            throw Problems.conflict("A marca " + name + " já existe.");
        }
        Brand b = brands.save(new Brand(name, slug, in.country()));
        return catalog.brands().stream().filter(x -> x.id().equals(b.getId())).findFirst().orElseThrow();
    }

    public ModelDto createModel(Long brandId, ModelInput in) {
        Brand brand = brands.findById(brandId).orElseThrow(() -> new NotFoundException("Marca " + brandId + " não encontrada"));
        String name = in.name().trim();
        String slug = Slugs.of(name);
        if (models.existsByBrandIdAndSlug(brandId, slug)) {
            throw Problems.conflict("O modelo " + name + " já existe nessa marca.");
        }
        CarModel m = models.save(new CarModel(brand, name, slug, in.bodyType()));
        return catalog.modelsOf(brandId).stream().filter(x -> x.id().equals(m.getId())).findFirst().orElseThrow();
    }

    public VersionDetail createVersion(Long modelId, VersionInput in) {
        CarModel model = models.findById(modelId).orElseThrow(() -> new NotFoundException("Modelo " + modelId + " não encontrado"));
        String slug = uniqueSlug(modelId, in, null);
        Version v = new Version(model, in.year().shortValue(), in.name().trim(), slug, in.fuel());
        apply(v, in, slug);
        versions.save(v);
        sheets.save(TechnicalSheet.emptyFor(v));
        versions.flush();
        return catalog.detail(v.getId());
    }

    public VersionDetail updateVersion(Long id, VersionInput in) {
        Version v = version(id);
        apply(v, in, uniqueSlug(v.getModel().getId(), in, id));
        TechnicalSheet sheet = sheets.findById(id).orElseThrow();
        checkEnergies(in.fuel(), sheet.consumption());
        checkEthanolEngine(in.fuel(), sheet.engine());
        versions.flush();
        return catalog.detail(id);
    }

    public VersionDetail replaceSheet(Long id, SheetInput in) {
        Version v = version(id);
        applySheet(v, in, v.getFuel());
        sheets.flush();
        return catalog.detail(id);
    }

    /** Salva identificação e ficha juntas: o consumo é validado contra o combustível novo. */
    public VersionDetail saveFull(Long id, FullInput in) {
        Version v = version(id);
        applySheet(v, in.sheet(), in.version().fuel());
        apply(v, in.version(), uniqueSlug(v.getModel().getId(), in.version(), id));
        versions.flush();
        return catalog.detail(id);
    }

    private void applySheet(Version v, SheetInput in, Fuel fuel) {
        List<ConsumptionFigure> consumption = in.consumption() == null ? List.of()
                : in.consumption().stream().filter(Objects::nonNull).toList();
        checkEnergies(fuel, consumption);
        checkEthanolEngine(fuel, or(in.engine(), Engine.EMPTY));
        TechnicalSheet sheet = sheets.findById(v.getId()).orElseGet(() -> sheets.save(TechnicalSheet.emptyFor(v)));
        sheet.replace(
                or(in.performance(), Performance.EMPTY),
                or(in.engine(), Engine.EMPTY),
                or(in.drive(), Drive.EMPTY),
                or(in.chassis(), Chassis.EMPTY),
                or(in.dimensions(), Dimensions.EMPTY),
                or(in.equipment(), Equipment.EMPTY),
                consumption);
    }

    /**
     * Foto principal: normaliza (JPEG, ≤1600 px, sem EXIF), grava e troca a
     * referência. O arquivo antigo só é apagado depois do commit; se a
     * transação falhar, quem é apagado é o novo.
     */
    /** Foto principal = ângulo "frente 3/4" (rota antiga, mantida). */
    public VersionDetail replacePhoto(Long id, byte[] upload) {
        return putPhoto(id, PhotoAngle.FRONT_34, upload);
    }

    public VersionDetail removePhoto(Long id) {
        version(id);
        photos.idOf(id, PhotoAngle.FRONT_34).ifPresent(photoId -> deletePhoto(id, photoId));
        return catalog.detail(id);
    }

    /** Foto oficial de um ângulo. Em ângulo único, troca a anterior (que some do disco depois do commit). */
    public VersionDetail putPhoto(Long id, PhotoAngle angle, byte[] upload) {
        Version v = version(id);
        var img = images.toJpegWithThumb(upload);
        // Cada arquivo novo já nasce com a limpeza do rollback registrada: se algo falhar daqui em diante, ele some.
        String image = storage.store("versions", img.full().bytes(), "jpg");
        afterCommitAll(List.of(), List.of(image));
        String thumb = storage.store("versions", img.thumb().bytes(), "jpg");
        afterCommitAll(List.of(), List.of(thumb));
        versions.flush(); // nada pendente na entidade antes do SQL direto
        photos.put(id, angle, image, thumb)
                .ifPresent(old -> afterCommitAll(List.of(old.image(), nonNull(old.thumb())), List.of()));
        entities.refresh(v); // a capa (main_photo) mudou por SQL: a entidade em memória precisa ver
        return catalog.detail(id);
    }

    public VersionDetail deletePhoto(Long id, Long photoId) {
        Version v = version(id);
        versions.flush();
        var keys = photos.delete(id, photoId)
                .orElseThrow(() -> new NotFoundException("Foto " + photoId + " não encontrada"));
        afterCommitAll(List.of(keys.image(), nonNull(keys.thumb())), List.of());
        entities.refresh(v);
        return catalog.detail(id);
    }

    /** Moderação: esconde (ou mostra de novo) uma foto de dono na página da versão. */
    public void hideOwnerPhoto(Long photoId, boolean hidden) {
        if (!photos.hideOwnerPhoto(photoId, hidden)) {
            throw new NotFoundException("Foto " + photoId + " não encontrada");
        }
    }

    private static String nonNull(String s) {
        return s == null ? "" : s;
    }

    /** Vários arquivos: os do primeiro grupo somem depois do commit; os do segundo, no rollback. */
    private void afterCommitAll(List<String> onCommit, List<String> onRollback) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            onCommit.stream().filter(k -> !k.isEmpty()).forEach(storage::delete);
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                (status == STATUS_COMMITTED ? onCommit : onRollback).stream().filter(k -> !k.isEmpty())
                        .forEach(storage::delete);
            }
        });
    }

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

    /** Consumo: uma linha por energia, com pelo menos um número, e compatível com o combustível. */
    static void checkEnergies(Fuel fuel, List<ConsumptionFigure> figures) {
        Set<Energy> seen = new HashSet<>();
        for (ConsumptionFigure f : figures) {
            if (!seen.add(f.energy())) {
                throw Problems.badRequest("Consumo inválido", "Há mais de uma linha de consumo para " + f.energy() + ".");
            }
            if (f.city() == null && f.highway() == null) {
                throw Problems.badRequest("Consumo inválido", "Linha de " + f.energy() + " sem urbano nem rodoviário.");
            }
        }
        Set<Energy> allowed = ALLOWED_ENERGY.get(fuel);
        Set<Energy> wrong = seen.stream().filter(e -> !allowed.contains(e)).collect(Collectors.toSet());
        if (!wrong.isEmpty()) {
            throw Problems.badRequest("Consumo inválido",
                    "Versão " + fuel + " não pode ter consumo de " + wrong + ". Permitido: " + allowed + ".");
        }
    }

    /** Potência/torque no etanol só fazem sentido em versão que roda com etanol (flex e híbridos flex). */
    static void checkEthanolEngine(Fuel fuel, Engine engine) {
        if (engine != null && engine.hasEthanolFigures() && !ALLOWED_ENERGY.get(fuel).contains(ETHANOL)) {
            throw Problems.badRequest("Motor inválido",
                    "Potência e torque no etanol só para versões que rodam com etanol (flex). Esta é " + fuel + ".");
        }
    }

    private void apply(Version v, VersionInput in, String slug) {
        v.update(in.year().shortValue(), in.name().trim(), slug, blankToNull(in.generation()), in.fuel(),
                in.origin(), blankToNull(in.fipeCode()));
    }

    private String uniqueSlug(Long modelId, VersionInput in, Long selfId) {
        String slug = Slugs.of(in.name());
        if (slug.isEmpty()) {
            throw Problems.badRequest("Nome inválido", "O nome da versão precisa ter letras ou números.");
        }
        short year = in.year().shortValue();
        boolean taken = selfId == null
                ? versions.existsByModelIdAndModelYearAndSlug(modelId, year, slug)
                : versions.existsByModelIdAndModelYearAndSlugAndIdNot(modelId, year, slug, selfId);
        if (taken) {
            throw Problems.conflict("Já existe " + in.name().trim() + " " + in.year() + " nesse modelo.");
        }
        return slug;
    }

    private Version version(Long id) {
        return versions.findById(id).orElseThrow(() -> new NotFoundException("Versão " + id + " não encontrada"));
    }

    private static <T> T or(T value, T fallback) {
        return value == null ? fallback : value;
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
