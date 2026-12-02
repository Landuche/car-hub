package dev.carhub.fipe;

import dev.carhub.fipe.FipeGateway.FipeException;
import dev.carhub.fipe.FipeGateway.MonthPrice;
import dev.carhub.fipe.FipeGateway.QuotaExceededException;
import dev.carhub.fipe.FipeGateway.YearOption;
import dev.carhub.fipe.FipeStore.Candidate;
import dev.carhub.fipe.FipeStore.Status;
import dev.carhub.fipe.FipeStore.SyncState;
import dev.carhub.shared.web.NotFoundException;
import dev.carhub.shared.web.Problems;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.time.YearMonth;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.locks.ReentrantLock;
import java.util.stream.Collectors;

/**
 * Mantém o histórico FIPE no nosso banco. Telas nunca chamam a API: leem o que está aqui.
 * <ul>
 *   <li><b>Vincular</b> (código novo ou trocado): descobre o ano-combustível na FIPE e grava os meses que a API der.</li>
 *   <li><b>Atualizar</b> (já vinculada): se falta o mês vigente, busca o histórico curto e acrescenta.</li>
 *   <li>Código removido: apaga os preços que vieram da API (os importados ficam).</li>
 * </ul>
 * Cada execução tem teto de requisições; o que sobrar fica para a próxima.
 */
@Service
public class FipeSyncService {

    private static final Logger log = LoggerFactory.getLogger(FipeSyncService.class);

    public record RunReport(Instant startedAt, Instant finishedAt, YearMonth reference, int linked, int updated,
                            int removed, int notFound, int errors, int pending, int requests,
                            boolean quotaExceeded, String failure) {
    }

    private final FipeGateway api;
    private final FipeStore store;
    private final FipeProperties props;
    private final TransactionTemplate tx;
    private final ReentrantLock running = new ReentrantLock();
    private volatile RunReport lastRun;

    public FipeSyncService(FipeGateway api, FipeStore store, FipeProperties props, TransactionTemplate tx) {
        this.api = api;
        this.store = store;
        this.props = props;
        this.tx = tx;
    }

    public boolean isRunning() {
        return running.isLocked();
    }

    public Optional<RunReport> lastRun() {
        return Optional.ofNullable(lastRun);
    }

    /** Passa por todas as versões e faz só o que estiver faltando. Se já houver uma execução, não faz nada. */
    public Optional<RunReport> syncPending() {
        if (!running.tryLock()) {
            return Optional.empty();
        }
        try {
            lastRun = runPending();
            log.info("FIPE: {}", lastRun);
            return Optional.of(lastRun);
        } finally {
            running.unlock();
        }
    }

    /** Admin pediu: refaz o vínculo da versão agora (2 requisições). */
    public SyncState syncNow(Long versionId) {
        Candidate c = store.candidate(versionId)
                .orElseThrow(() -> new NotFoundException("Versão " + versionId + " não encontrada"));
        if (c.fipeCode() == null) {
            throw Problems.badRequest("Sem código FIPE", "Preencha e salve o código FIPE da versão antes de sincronizar.");
        }
        if (!running.tryLock()) {
            throw Problems.conflict("Uma sincronização geral está em andamento. Tente de novo em alguns minutos.");
        }
        try {
            var counter = new int[1];
            YearMonth ref = call(counter, api::currentReference);
            link(c, ref, counter);
        } catch (FipeException e) {
            saveError(c, null, e);
        } catch (DataAccessException e) {
            throw new NotFoundException("Versão " + versionId + " não encontrada");
        } finally {
            running.unlock();
        }
        return store.sync(versionId).orElseThrow(() -> new NotFoundException("Versão " + versionId + " não encontrada"));
    }

    // ---------------------------------------------------------------------------------------------

    private RunReport runPending() {
        Instant start = Instant.now();
        int[] requests = {0};
        int linked = 0, updated = 0, removed = 0, notFound = 0, errors = 0, pending = 0;
        YearMonth ref;
        try {
            ref = call(requests, api::currentReference);
        } catch (FipeException e) {
            return new RunReport(start, Instant.now(), null, 0, 0, 0, 0, 0, 0, requests[0],
                    e instanceof QuotaExceededException, e.getMessage());
        }
        boolean quota = false;
        for (Candidate c : store.candidates()) {
            Action action = actionFor(c, ref);
            if (action == Action.NONE) {
                continue;
            }
            if (action == Action.REMOVE) {
                tx.executeWithoutResult(s -> {
                    store.deleteApiPrices(c.versionId());
                    store.deleteSync(c.versionId());
                });
                removed++;
                continue;
            }
            if (quota || requests[0] + action.cost > props.maxRequestsPerRun()) {
                pending++;
                continue;
            }
            try {
                try {
                    Status st = action == Action.LINK ? link(c, ref, requests) : update(c, ref, requests);
                    switch (st) {
                        case OK -> {
                            if (action == Action.LINK) linked++;
                            else updated++;
                        }
                        case NOT_FOUND -> notFound++;
                        case ERROR -> errors++;
                    }
                } catch (QuotaExceededException e) {
                    quota = true;
                    pending++;
                } catch (FipeException e) {
                    saveError(c, ref, e);
                    errors++;
                }
            } catch (DataAccessException e) {
                // Em geral, a versão foi excluída no meio da rodada: segue com as outras.
                log.warn("FIPE: versão {} não gravada ({}); seguindo com as próximas.", c.versionId(), e.getMostSpecificCause().getMessage());
            }
        }
        return new RunReport(start, Instant.now(), ref, linked, updated, removed, notFound, errors, pending,
                requests[0], quota, null);
    }

    private enum Action {
        NONE(0), REMOVE(0), LINK(2), UPDATE(1);

        final int cost;

        Action(int cost) {
            this.cost = cost;
        }
    }

    static Action actionFor(Candidate c, YearMonth ref) {
        SyncState s = c.sync();
        if (c.fipeCode() == null) {
            return s == null ? Action.NONE : Action.REMOVE;
        }
        if (s == null || !c.fipeCode().equals(s.fipeCode())) {
            return Action.LINK;
        }
        boolean checkedThisMonth = ref.equals(s.checkedMonth());
        return switch (s.status()) {
            case OK -> (c.latestApiMonth() == null || c.latestApiMonth().isBefore(ref)) && !checkedThisMonth
                    ? Action.UPDATE : Action.NONE;
            case NOT_FOUND -> checkedThisMonth ? Action.NONE : Action.LINK;
            case ERROR -> Action.LINK;
        };
    }

    private Status link(Candidate c, YearMonth ref, int[] counter) {
        List<YearOption> years = call(counter, () -> api.years(c.fipeCode()));
        if (years.isEmpty()) {
            return saveResult(c, null, Status.NOT_FOUND, ref, "O código " + c.fipeCode() + " não existe na FIPE.", List.of());
        }
        Optional<YearOption> pick = FipeFormats.pickYear(years, c.modelYear(), c.fuel(), ref.getYear());
        if (pick.isEmpty()) {
            String options = years.stream().map(YearOption::name).collect(Collectors.joining(", "));
            return saveResult(c, null, Status.NOT_FOUND, ref,
                    "A FIPE não tem " + c.modelYear() + " para esse código. Anos disponíveis: " + options + ".", List.of());
        }
        List<MonthPrice> prices = call(counter, () -> api.history(c.fipeCode(), pick.get().code()));
        if (prices.isEmpty()) {
            return saveResult(c, pick.get(), Status.NOT_FOUND, ref, "A FIPE não devolveu preço para " + pick.get().name() + ".", List.of());
        }
        String note = FipeFormats.isZeroKm(pick.get().code())
                ? "Preço de 0 km: a FIPE ainda não lista o ano " + c.modelYear() + "." : null;
        return saveResult(c, pick.get(), Status.OK, ref, note, prices);
    }

    private Status update(Candidate c, YearMonth ref, int[] counter) {
        SyncState s = c.sync();
        List<MonthPrice> prices = call(counter, () -> api.history(c.fipeCode(), s.yearCode()));
        if (prices.isEmpty()) {
            // O ano sumiu da FIPE (ex.: saiu do "0 km"): na próxima execução o vínculo é refeito.
            return saveResult(c, new YearOption(s.yearCode(), s.yearLabel()), Status.NOT_FOUND, ref,
                    "A FIPE deixou de responder para " + s.yearLabel() + "; o vínculo será refeito.", List.of());
        }
        return saveResult(c, new YearOption(s.yearCode(), s.yearLabel()), Status.OK, ref, s.message(), prices);
    }

    private Status saveResult(Candidate c, YearOption year, Status status, YearMonth ref, String message,
                              List<MonthPrice> prices) {
        boolean codeChanged = c.sync() != null && !Objects.equals(c.sync().fipeCode(), c.fipeCode());
        tx.executeWithoutResult(s -> {
            if (codeChanged) {
                store.deleteApiPrices(c.versionId());
            }
            store.upsertApi(c.versionId(), prices);
            store.saveSync(new SyncState(c.versionId(), c.fipeCode(), year == null ? null : year.code(),
                    year == null ? null : year.name(), status, message, ref, null));
        });
        return status;
    }

    private void saveError(Candidate c, YearMonth ref, FipeException e) {
        log.warn("FIPE: versão {} ({}): {}", c.versionId(), c.fipeCode(), e.getMessage());
        SyncState old = c.sync();
        boolean sameCode = old != null && Objects.equals(old.fipeCode(), c.fipeCode());
        if (old != null && !sameCode) {
            store.deleteApiPrices(c.versionId());
        }
        store.saveSync(new SyncState(c.versionId(), c.fipeCode(), sameCode ? old.yearCode() : null,
                sameCode ? old.yearLabel() : null, Status.ERROR, e.getMessage(), ref, null));
    }

    /** Conta as requisições HTTP reais da chamada (novas tentativas incluídas) no orçamento da execução. */
    private <T> T call(int[] counter, java.util.function.Supplier<T> request) {
        long before = api.requestsMade();
        try {
            return request.get();
        } finally {
            counter[0] += (int) Math.max(1, api.requestsMade() - before);
        }
    }
}
