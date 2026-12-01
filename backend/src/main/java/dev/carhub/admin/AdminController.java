package dev.carhub.admin;

import dev.carhub.admin.AdminDtos.BrandInput;
import dev.carhub.admin.AdminDtos.FullInput;
import dev.carhub.admin.AdminDtos.ModelInput;
import dev.carhub.admin.AdminDtos.SheetInput;
import dev.carhub.admin.AdminDtos.VersionInput;
import dev.carhub.catalog.web.CatalogDtos.BrandDto;
import dev.carhub.catalog.web.CatalogDtos.ModelDto;
import dev.carhub.catalog.web.CatalogDtos.VersionDetail;
import jakarta.validation.Valid;
import dev.carhub.catalog.domain.PhotoAngle;
import dev.carhub.fipe.FipeScheduler;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;

/** Escrita do catálogo. Leitura continua nos endpoints públicos (/api/brands, /api/versions...). */
@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final AdminService service;
    private final ImportService importer;
    private final FipeScheduler fipe;

    public AdminController(AdminService service, ImportService importer, FipeScheduler fipe) {
        this.service = service;
        this.importer = importer;
        this.fipe = fipe;
    }

    /** Código FIPE novo ou trocado: a sincronização em segundo plano pega na hora (o serviço já commitou). */
    private <T> T thenSyncFipe(T result) {
        fipe.triggerSoon();
        return result;
    }

    /**
     * Importação em lote (JSON, até 500 versões). Com dryRun=true valida tudo
     * e devolve o relatório sem gravar nada.
     */
    @PostMapping("/import")
    public ImportService.ImportReport importVersions(@RequestBody ImportService.ImportRequest request,
                                                     @RequestParam(defaultValue = "false") boolean dryRun) {
        var report = importer.run(request, dryRun);
        return dryRun ? report : thenSyncFipe(report);
    }

    /** Só confirma que o token vale (tela de entrada do admin). */
    @GetMapping("/session")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void session() {
    }

    @PostMapping("/brands")
    @ResponseStatus(HttpStatus.CREATED)
    public BrandDto createBrand(@Valid @RequestBody BrandInput in) {
        return service.createBrand(in);
    }

    @PostMapping("/brands/{brandId}/models")
    @ResponseStatus(HttpStatus.CREATED)
    public ModelDto createModel(@PathVariable Long brandId, @Valid @RequestBody ModelInput in) {
        return service.createModel(brandId, in);
    }

    @PostMapping("/models/{modelId}/versions")
    @ResponseStatus(HttpStatus.CREATED)
    public VersionDetail createVersion(@PathVariable Long modelId, @Valid @RequestBody VersionInput in) {
        return thenSyncFipe(service.createVersion(modelId, in));
    }

    @PutMapping("/versions/{id}")
    public VersionDetail updateVersion(@PathVariable Long id, @Valid @RequestBody VersionInput in) {
        return thenSyncFipe(service.updateVersion(id, in));
    }

    /**
     * Exclui a versão de vez (ficha, fotos, FIPE, visitas). Recusa (409) se houver
     * avaliação ou carro na garagem de alguém. Modelo e marca que ficarem vazios saem junto.
     */
    @DeleteMapping("/versions/{id}")
    public AdminService.Deleted deleteVersion(@PathVariable Long id) {
        return service.deleteVersion(id);
    }

    /** multipart/form-data com o campo "file" (JPG ou PNG, até 15 MB). */
    @PostMapping(path = "/versions/{id}/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public VersionDetail replacePhoto(@PathVariable Long id, @RequestParam("file") MultipartFile file) throws IOException {
        return service.replacePhoto(id, file.getBytes());
    }

    @DeleteMapping("/versions/{id}/photo")
    public VersionDetail removePhoto(@PathVariable Long id) {
        return service.removePhoto(id);
    }

    /** Foto oficial de um ângulo (multipart "file"). Em ângulo único substitui a anterior; OTHER acumula. */
    @PostMapping(path = "/versions/{id}/photos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public VersionDetail putPhoto(@PathVariable Long id, @RequestParam PhotoAngle angle,
                                  @RequestParam("file") MultipartFile file) throws IOException {
        return service.putPhoto(id, angle, file.getBytes());
    }

    @DeleteMapping("/versions/{id}/photos/{photoId}")
    public VersionDetail deletePhoto(@PathVariable Long id, @PathVariable Long photoId) {
        return service.deletePhoto(id, photoId);
    }

    /** Moderação das fotos dos donos na página da versão (não apaga da garagem da pessoa). */
    @PutMapping("/owner-photos/{photoId}/hidden")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void hideOwnerPhoto(@PathVariable Long photoId, @RequestParam boolean value) {
        service.hideOwnerPhoto(photoId, value);
    }

    /** O que a tela de edição usa: identificação + ficha numa transação. */
    @PutMapping("/versions/{id}/full")
    public VersionDetail saveFull(@PathVariable Long id, @Valid @RequestBody FullInput in) {
        return thenSyncFipe(service.saveFull(id, in));
    }

    @PutMapping("/versions/{id}/sheet")
    public VersionDetail replaceSheet(@PathVariable Long id, @Valid @RequestBody SheetInput in) {
        return service.replaceSheet(id, in);
    }
}
