package dev.carhub.fipe;

import dev.carhub.fipe.FipePriceImport.PriceImportReport;
import dev.carhub.fipe.FipePriceImport.PriceImportRequest;
import dev.carhub.fipe.FipeQueryService.FipeHistory;
import dev.carhub.fipe.FipeStore.SyncState;
import dev.carhub.fipe.FipeSyncService.RunReport;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class FipeController {

    private final FipeQueryService query;
    private final FipeSyncService sync;
    private final FipeScheduler scheduler;
    private final FipePriceImport importer;
    private final FipeStore store;
    private final FipeProperties props;

    public FipeController(FipeQueryService query, FipeSyncService sync, FipeScheduler scheduler,
                          FipePriceImport importer, FipeStore store, FipeProperties props) {
        this.query = query;
        this.sync = sync;
        this.scheduler = scheduler;
        this.importer = importer;
        this.store = store;
        this.props = props;
    }

    // ---- público --------------------------------------------------------------------------------

    @GetMapping("/api/versions/{id}/fipe-history")
    public FipeHistory history(@PathVariable Long id) {
        return query.history(id);
    }

    // ---- admin ----------------------------------------------------------------------------------

    public record Status(boolean enabled, boolean hasToken, boolean running, RunReport lastRun) {
    }

    @GetMapping("/api/admin/fipe")
    public Status status() {
        return new Status(props.enabled(), props.hasToken(), sync.isRunning(), sync.lastRun().orElse(null));
    }

    /** Dispara uma passada em segundo plano; acompanhe por GET /api/admin/fipe. */
    @PostMapping("/api/admin/fipe/sync")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public Status syncAll() {
        scheduler.triggerSoon();
        return status();
    }

    /** Estado do vínculo da versão (null = nunca sincronizada). */
    @GetMapping("/api/admin/versions/{id}/fipe")
    public SyncState versionState(@PathVariable Long id) {
        return store.sync(id).orElse(null);
    }

    /** Refaz o vínculo da versão agora, de forma síncrona. */
    @PostMapping("/api/admin/versions/{id}/fipe/sync")
    public SyncState syncVersion(@PathVariable Long id) {
        return sync.syncNow(id);
    }

    @PostMapping("/api/admin/fipe/prices")
    public PriceImportReport importPrices(@RequestBody PriceImportRequest request) {
        return importer.run(request);
    }
}
