package dev.carhub.fipe;

import dev.carhub.catalog.domain.Enums.VersionStatus;
import dev.carhub.catalog.repository.VersionRepository;
import dev.carhub.fipe.FipeStore.PricePoint;
import dev.carhub.fipe.FipeStore.SyncState;
import dev.carhub.shared.web.NotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** Leitura do histórico FIPE para as telas (nunca chama a API). */
@Service
@Transactional(readOnly = true)
public class FipeQueryService {

    /** Último preço conhecido, para cabeçalhos, cards e o comparativo. */
    public record Latest(long priceCents, String month) {
    }

    public record Point(String month, long priceCents, FipeStore.Source source) {
    }

    /**
     * @param changeTotalPct variação do primeiro ao último mês guardado
     * @param change12mPct   variação contra o mesmo mês do ano anterior (null se não houver esse mês)
     */
    public record FipeHistory(Long versionId, String fipeCode, String yearLabel, boolean zeroKm, List<Point> points,
                              Latest latest, BigDecimal changeTotalPct, BigDecimal change12mPct) {
    }

    private final FipeStore store;
    private final VersionRepository versions;

    public FipeQueryService(FipeStore store, VersionRepository versions) {
        this.store = store;
        this.versions = versions;
    }

    public FipeHistory history(Long versionId) {
        var v = versions.findById(versionId)
                .filter(x -> x.getStatus() == VersionStatus.ACTIVE)
                .orElseThrow(() -> new NotFoundException("Versão " + versionId + " não encontrada"));
        List<PricePoint> raw = store.history(versionId);
        Optional<SyncState> sync = store.sync(versionId)
                .filter(s -> s.fipeCode().equals(v.getFipeCode()));
        List<Point> points = raw.stream().map(p -> new Point(p.month().toString(), p.priceCents(), p.source())).toList();
        PricePoint last = raw.isEmpty() ? null : raw.getLast();
        BigDecimal total = raw.size() < 2 ? null : pct(raw.getFirst().priceCents(), last.priceCents());
        BigDecimal yoy = last == null ? null : raw.stream()
                .filter(p -> p.month().equals(last.month().minusYears(1)))
                .findFirst().map(p -> pct(p.priceCents(), last.priceCents())).orElse(null);
        return new FipeHistory(versionId, v.getFipeCode(), sync.map(SyncState::yearLabel).orElse(null),
                sync.map(s -> FipeFormats.isZeroKm(s.yearCode())).orElse(false), points,
                last == null ? null : new Latest(last.priceCents(), last.month().toString()), total, yoy);
    }

    public Optional<Latest> latest(Long versionId) {
        return Optional.ofNullable(latest(List.of(versionId)).get(versionId));
    }

    public Map<Long, Latest> latest(Collection<Long> versionIds) {
        Map<Long, Latest> out = new java.util.HashMap<>();
        store.latest(versionIds).forEach((id, p) -> out.put(id, new Latest(p.priceCents(), p.month().toString())));
        return out;
    }

    static BigDecimal pct(long from, long to) {
        return BigDecimal.valueOf(to - from).multiply(BigDecimal.valueOf(100))
                .divide(BigDecimal.valueOf(from), 1, RoundingMode.HALF_UP);
    }
}
