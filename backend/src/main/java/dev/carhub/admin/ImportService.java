package dev.carhub.admin;

import dev.carhub.admin.AdminDtos.SheetInput;
import dev.carhub.admin.AdminDtos.VersionInput;
import dev.carhub.catalog.domain.Brand;
import dev.carhub.catalog.domain.CarModel;
import dev.carhub.catalog.domain.Enums.BodyType;
import dev.carhub.catalog.domain.Enums.Fuel;
import dev.carhub.catalog.domain.Enums.Origin;
import dev.carhub.catalog.domain.TechnicalSheet;
import dev.carhub.catalog.domain.Version;
import dev.carhub.catalog.repository.BrandRepository;
import dev.carhub.catalog.repository.CarModelRepository;
import dev.carhub.catalog.repository.TechnicalSheetRepository;
import dev.carhub.catalog.repository.VersionRepository;
import dev.carhub.shared.web.Problems;
import dev.carhub.shared.web.Slugs;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Valid;
import jakarta.validation.Validator;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.ErrorResponseException;

import java.lang.reflect.RecordComponent;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Importação em lote (JSON). Cada item é uma versão completa; a chave é
 * marca + modelo + ano + nome da versão. Marca e modelo que não existem são
 * criados. Versão que já existe é atualizada só nos campos enviados
 * (campo ausente ou null = mantém o que está no banco).
 *
 * <p>Cada item roda na própria transação: um erro não derruba os outros.
 * Com {@code dryRun}, tudo é executado e desfeito — a validação é a mesma
 * da gravação de verdade (duplicados, faixas, combustível × consumo).
 */
@Service
public class ImportService {

    public static final int MAX_ITEMS = 500;

    record ImportRequest(@NotNull List<ImportItem> versions) {
    }

    /** Uma linha da importação. Formato documentado em docs/importacao.md. */
    record ImportItem(
            @NotBlank @Size(max = 80) String brand,
            @Pattern(regexp = "^[A-Z]{2}$", message = "use a sigla ISO de 2 letras (ex.: DE, JP, BR)") String brandCountry,
            @NotBlank @Size(max = 80) String model,
            BodyType bodyType,
            @NotNull @Min(1900) @Max(2100) Integer year,
            @NotBlank @Size(max = 120) String name,
            @Size(max = 40) String generation,
            Fuel fuel,
            Origin origin,
            @Pattern(regexp = "^[0-9]{6}-[0-9]$", message = "formato 001234-5") String fipeCode,
            @Valid SheetInput sheet
    ) {
        String label() {
            return "%s %s %s %s".formatted(brand, model, name, year);
        }
    }

    public enum Status { CREATED, UPDATED, ERROR }

    public record ItemResult(int index, String label, Status status, List<String> errors) {
    }

    public record ImportReport(boolean dryRun, int total, long created, long updated, long failed,
                               List<ItemResult> items) {
    }

    /** Sinaliza que o item deu certo mas deve ser desfeito (dry run). */
    private static final class DryRunRollback extends RuntimeException {
        final Status status;

        DryRunRollback(Status status) {
            super(null, null, false, false);
            this.status = status;
        }
    }

    private final BrandRepository brands;
    private final CarModelRepository models;
    private final VersionRepository versions;
    private final TechnicalSheetRepository sheets;
    private final Validator validator;
    private final TransactionTemplate perItem;

    public ImportService(BrandRepository brands, CarModelRepository models, VersionRepository versions,
                         TechnicalSheetRepository sheets, Validator validator, PlatformTransactionManager tx) {
        this.brands = brands;
        this.models = models;
        this.versions = versions;
        this.sheets = sheets;
        this.validator = validator;
        this.perItem = new TransactionTemplate(tx);
        this.perItem.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    public ImportReport run(ImportRequest request, boolean dryRun) {
        List<ImportItem> items = request.versions() == null ? List.of() : request.versions();
        if (items.isEmpty() || items.size() > MAX_ITEMS) {
            throw Problems.badRequest("Importação inválida", "Envie de 1 a " + MAX_ITEMS + " versões por vez.");
        }
        BatchHints hints = BatchHints.of(items);
        List<ItemResult> results = new ArrayList<>();
        for (int i = 0; i < items.size(); i++) {
            Integer firstSeen = hints.duplicateOf(i);
            if (firstSeen != null) {
                results.add(new ItemResult(i, items.get(i).label(), Status.ERROR,
                        List.of("repetido no arquivo (mesma versão do item " + firstSeen + ")")));
                continue;
            }
            results.add(runOne(i, items.get(i), dryRun, hints));
        }
        return new ImportReport(dryRun, items.size(),
                results.stream().filter(r -> r.status() == Status.CREATED).count(),
                results.stream().filter(r -> r.status() == Status.UPDATED).count(),
                results.stream().filter(r -> r.status() == Status.ERROR).count(),
                results);
    }

    private ItemResult runOne(int index, ImportItem item, boolean dryRun, BatchHints hints) {
        if (item == null) {
            return new ItemResult(index, "(vazio)", Status.ERROR, List.of("item vazio"));
        }
        List<String> violations = validator.validate(item).stream()
                .sorted(Comparator.comparing(v -> v.getPropertyPath().toString()))
                .map(ImportService::describe)
                .toList();
        if (!violations.isEmpty()) {
            return new ItemResult(index, item.label(), Status.ERROR, violations);
        }
        try {
            Status status = perItem.execute(tx -> {
                Status s = upsert(item, hints);
                if (dryRun) {
                    throw new DryRunRollback(s);
                }
                return s;
            });
            return new ItemResult(index, item.label(), status, List.of());
        } catch (DryRunRollback ok) {
            return new ItemResult(index, item.label(), ok.status, List.of());
        } catch (ErrorResponseException e) {
            return new ItemResult(index, item.label(), Status.ERROR, List.of(e.getBody().getDetail()));
        } catch (RuntimeException e) {
            return new ItemResult(index, item.label(), Status.ERROR, List.of("erro inesperado ao gravar"));
        }
    }

    private Status upsert(ImportItem in, BatchHints hints) {
        Brand brand = findBrand(in.brand()).orElseGet(() ->
                brands.save(new Brand(in.brand().trim(), Slugs.of(in.brand()), hints.country(in))));

        String modelSlug = Slugs.of(in.model());
        CarModel model = models.findByBrandIdOrderByNameAsc(brand.getId()).stream()
                .filter(m -> m.getSlug().equals(modelSlug)).findFirst()
                .orElseGet(() -> {
                    BodyType body = hints.bodyType(in);
                    if (body == null) {
                        throw Problems.badRequest("Importação", "modelo novo precisa de bodyType (em pelo menos uma linha desse modelo)");
                    }
                    return models.save(new CarModel(brand, in.model().trim(), modelSlug, body));
                });

        short year = in.year().shortValue();
        String slug = Slugs.of(in.name());
        Optional<Version> existing = versions.findByModelIdAndModelYearAndSlug(model.getId(), year, slug);

        Version v;
        TechnicalSheet sheet;
        Status status;
        if (existing.isPresent()) {
            v = existing.get();
            sheet = sheets.findById(v.getId()).orElseGet(() -> sheets.save(TechnicalSheet.emptyFor(existing.get())));
            status = Status.UPDATED;
        } else {
            if (in.fuel() == null) {
                throw Problems.badRequest("Importação", "versão nova precisa de fuel");
            }
            v = versions.save(new Version(model, year, in.name().trim(), slug, in.fuel()));
            sheet = sheets.save(TechnicalSheet.emptyFor(v));
            status = Status.CREATED;
        }

        Fuel fuel = in.fuel() != null ? in.fuel() : v.getFuel();
        v.update(year, in.name().trim(), slug,
                keep(in.generation(), v.getGeneration()), fuel,
                in.origin() != null ? in.origin() : v.getOrigin(),
                keep(in.fipeCode(), v.getFipeCode()));

        SheetInput patch = in.sheet();
        var consumption = patch != null && patch.consumption() != null ? patch.consumption() : sheet.consumption();
        AdminService.checkEnergies(fuel, consumption);
        AdminService.checkEthanolEngine(fuel, patch != null && patch.engine() != null
                ? merge(sheet.engine(), patch.engine()) : sheet.engine());
        if (patch != null) {
            sheet.replace(
                    merge(sheet.performance(), patch.performance()),
                    merge(sheet.engine(), patch.engine()),
                    merge(sheet.drive(), patch.drive()),
                    merge(sheet.chassis(), patch.chassis()),
                    merge(sheet.dimensions(), patch.dimensions()),
                    merge(sheet.equipment(), patch.equipment()),
                    consumption);
        }
        versions.flush();
        return status;
    }

    /**
     * O que vale para o lote inteiro: bodyType/país podem vir em só uma linha
     * do modelo/marca, e linhas repetidas (mesma chave) são apontadas.
     */
    record BatchHints(Map<String, BodyType> bodies, Map<String, String> countries,
                      Map<Integer, Integer> duplicates) {

        static BatchHints of(List<ImportItem> items) {
            var bodies = new HashMap<String, BodyType>();
            var countries = new HashMap<String, String>();
            var firstByKey = new HashMap<String, Integer>();
            var duplicates = new HashMap<Integer, Integer>();
            for (int i = 0; i < items.size(); i++) {
                ImportItem it = items.get(i);
                if (it == null || it.brand() == null || it.model() == null || it.name() == null) {
                    continue;
                }
                if (it.bodyType() != null) {
                    bodies.putIfAbsent(modelKey(it), it.bodyType());
                }
                if (it.brandCountry() != null) {
                    countries.putIfAbsent(Slugs.of(it.brand()), it.brandCountry());
                }
                String key = modelKey(it) + "|" + it.year() + "|" + Slugs.of(it.name());
                Integer first = firstByKey.putIfAbsent(key, i);
                if (first != null) {
                    duplicates.put(i, first);
                }
            }
            return new BatchHints(bodies, countries, duplicates);
        }

        private static String modelKey(ImportItem it) {
            return Slugs.of(it.brand()) + "|" + Slugs.of(it.model());
        }

        BodyType bodyType(ImportItem it) {
            return it.bodyType() != null ? it.bodyType() : bodies.get(modelKey(it));
        }

        String country(ImportItem it) {
            return it.brandCountry() != null ? it.brandCountry() : countries.get(Slugs.of(it.brand()));
        }

        Integer duplicateOf(int index) {
            return duplicates.get(index);
        }
    }

    private Optional<Brand> findBrand(String name) {
        String slug = Slugs.of(name);
        return brands.findAllByOrderByNameAsc().stream()
                .filter(b -> b.getSlug().equals(slug) || b.getName().equalsIgnoreCase(name.trim()))
                .findFirst();
    }

    private static String keep(String incoming, String current) {
        return incoming == null || incoming.isBlank() ? current : incoming.trim();
    }

    /** Campo a campo: o que veio no arquivo (não null) sobrescreve; o resto fica. */
    static <R extends Record> R merge(R base, R patch) {
        if (patch == null) {
            return base;
        }
        try {
            RecordComponent[] parts = base.getClass().getRecordComponents();
            Object[] args = new Object[parts.length];
            Class<?>[] types = new Class<?>[parts.length];
            for (int i = 0; i < parts.length; i++) {
                Object incoming = parts[i].getAccessor().invoke(patch);
                args[i] = incoming != null ? incoming : parts[i].getAccessor().invoke(base);
                types[i] = parts[i].getType();
            }
            @SuppressWarnings("unchecked")
            R merged = (R) base.getClass().getDeclaredConstructor(types).newInstance(args);
            return merged;
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException("Falha ao mesclar " + base.getClass().getSimpleName(), e);
        }
    }

    private static String describe(ConstraintViolation<?> v) {
        return v.getPropertyPath() + ": " + v.getMessage();
    }
}
