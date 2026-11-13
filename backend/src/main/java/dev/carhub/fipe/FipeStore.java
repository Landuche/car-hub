package dev.carhub.fipe;

import dev.carhub.catalog.domain.Enums.Fuel;
import dev.carhub.fipe.FipeGateway.MonthPrice;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** Acesso às tabelas fipe_price e fipe_sync (SQL direto: são tabelas simples, sem regra de entidade). */
@Repository
public class FipeStore {

    public enum Source { API, IMPORT }

    public enum Status { OK, NOT_FOUND, ERROR }

    public record PricePoint(YearMonth month, long priceCents, Source source) {
    }

    public record SyncState(Long versionId, String fipeCode, String yearCode, String yearLabel, Status status,
                            String message, YearMonth checkedMonth, Instant checkedAt) {
    }

    /** Uma versão que tem (ou tinha) código FIPE, com o estado da sincronização. */
    record Candidate(Long versionId, String fipeCode, int modelYear, Fuel fuel,
                     SyncState sync, YearMonth latestApiMonth) {
    }

    private final JdbcClient db;

    public FipeStore(JdbcClient db) {
        this.db = db;
    }

    // ---- preços ---------------------------------------------------------------------------------

    /** A API é a fonte oficial: sobrescreve inclusive valores importados. */
    void upsertApi(Long versionId, List<MonthPrice> prices) {
        for (MonthPrice p : prices) {
            db.sql("""
                    INSERT INTO fipe_price (version_id, ref_month, price_cents, source)
                    VALUES (:v, :m, :c, 'API')
                    ON CONFLICT (version_id, ref_month)
                    DO UPDATE SET price_cents = EXCLUDED.price_cents, source = 'API', updated_at = now()
                    """)
                    .param("v", versionId).param("m", date(p.month())).param("c", p.priceCents())
                    .update();
        }
    }

    /** Importação manual não sobrescreve o que veio da API. @return false se o mês já tinha valor da API */
    boolean upsertImported(Long versionId, YearMonth month, long cents) {
        return db.sql("""
                INSERT INTO fipe_price (version_id, ref_month, price_cents, source)
                VALUES (:v, :m, :c, 'IMPORT')
                ON CONFLICT (version_id, ref_month)
                DO UPDATE SET price_cents = EXCLUDED.price_cents, updated_at = now()
                WHERE fipe_price.source = 'IMPORT'
                """)
                .param("v", versionId).param("m", date(month)).param("c", cents)
                .update() > 0;
    }

    void deleteApiPrices(Long versionId) {
        db.sql("DELETE FROM fipe_price WHERE version_id = :v AND source = 'API'").param("v", versionId).update();
    }

    public List<PricePoint> history(Long versionId) {
        return db.sql("SELECT ref_month, price_cents, source FROM fipe_price WHERE version_id = :v ORDER BY ref_month")
                .param("v", versionId)
                .query((rs, n) -> new PricePoint(month(rs, "ref_month"), rs.getLong("price_cents"),
                        Source.valueOf(rs.getString("source"))))
                .list();
    }

    /** Preço mais recente de cada versão pedida (uma query só, para listagens). */
    public Map<Long, PricePoint> latest(Collection<Long> versionIds) {
        Map<Long, PricePoint> out = new HashMap<>();
        if (versionIds.isEmpty()) {
            return out;
        }
        db.sql("""
                SELECT DISTINCT ON (version_id) version_id, ref_month, price_cents, source
                FROM fipe_price WHERE version_id IN (:ids)
                ORDER BY version_id, ref_month DESC
                """)
                .param("ids", versionIds)
                .query(rs -> {
                    out.put(rs.getLong("version_id"), new PricePoint(month(rs, "ref_month"),
                            rs.getLong("price_cents"), Source.valueOf(rs.getString("source"))));
                });
        return out;
    }

    /** Versões ativas com o código e ano informados (um código FIPE pode cobrir mais de uma versão nossa). */
    List<Long> versionsWith(String fipeCode, int modelYear) {
        return db.sql("""
                SELECT id FROM car_version
                WHERE fipe_code = :c AND model_year = :y AND status = 'ACTIVE' ORDER BY id
                """)
                .param("c", fipeCode).param("y", modelYear)
                .query(Long.class).list();
    }

    // ---- sincronização --------------------------------------------------------------------------

    public Optional<SyncState> sync(Long versionId) {
        return db.sql("SELECT * FROM fipe_sync WHERE version_id = :v").param("v", versionId)
                .query(FipeStore::syncState).optional();
    }

    void saveSync(SyncState s) {
        db.sql("""
                INSERT INTO fipe_sync (version_id, fipe_code, year_code, year_label, status, message, checked_month, checked_at)
                VALUES (:v, :code, :yc, :yl, :st, :msg, :cm, now())
                ON CONFLICT (version_id) DO UPDATE SET
                    fipe_code = EXCLUDED.fipe_code, year_code = EXCLUDED.year_code, year_label = EXCLUDED.year_label,
                    status = EXCLUDED.status, message = EXCLUDED.message,
                    checked_month = EXCLUDED.checked_month, checked_at = now()
                """)
                .param("v", s.versionId()).param("code", s.fipeCode())
                .param("yc", s.yearCode()).param("yl", s.yearLabel())
                .param("st", s.status().name()).param("msg", truncate(s.message()))
                .param("cm", s.checkedMonth() == null ? null : date(s.checkedMonth()))
                .update();
    }

    void deleteSync(Long versionId) {
        db.sql("DELETE FROM fipe_sync WHERE version_id = :v").param("v", versionId).update();
    }

    /** Versões ativas com código FIPE, mais as que perderam o código mas ainda têm vínculo salvo. */
    List<Candidate> candidates() {
        return db.sql("""
                SELECT v.id, v.fipe_code AS version_code, v.model_year, v.fuel, s.*,
                       (SELECT max(p.ref_month) FROM fipe_price p WHERE p.version_id = v.id AND p.source = 'API') AS latest_api
                FROM car_version v
                LEFT JOIN fipe_sync s ON s.version_id = v.id
                WHERE (v.fipe_code IS NOT NULL AND v.status = 'ACTIVE') OR s.version_id IS NOT NULL
                ORDER BY v.id
                """)
                .query((rs, n) -> candidate(rs))
                .list();
    }

    Optional<Candidate> candidate(Long versionId) {
        return db.sql("""
                SELECT v.id, v.fipe_code AS version_code, v.model_year, v.fuel, s.*,
                       (SELECT max(p.ref_month) FROM fipe_price p WHERE p.version_id = v.id AND p.source = 'API') AS latest_api
                FROM car_version v
                LEFT JOIN fipe_sync s ON s.version_id = v.id
                WHERE v.id = :v
                """)
                .param("v", versionId)
                .query((rs, n) -> candidate(rs))
                .optional();
    }

    // ---- mapeamento -----------------------------------------------------------------------------

    private static Candidate candidate(ResultSet rs) throws SQLException {
        SyncState sync = rs.getObject("version_id") == null ? null : syncState(rs, 0);
        return new Candidate(rs.getLong("id"), rs.getString("version_code"), rs.getInt("model_year"),
                Fuel.valueOf(rs.getString("fuel")), sync, month(rs, "latest_api"));
    }

    private static SyncState syncState(ResultSet rs, int row) throws SQLException {
        return new SyncState(rs.getLong("version_id"), rs.getString("fipe_code"), rs.getString("year_code"),
                rs.getString("year_label"), Status.valueOf(rs.getString("status")), rs.getString("message"),
                month(rs, "checked_month"), rs.getTimestamp("checked_at").toInstant());
    }

    private static YearMonth month(ResultSet rs, String column) throws SQLException {
        Date d = rs.getDate(column);
        return d == null ? null : YearMonth.from(d.toLocalDate());
    }

    private static LocalDate date(YearMonth m) {
        return m.atDay(1);
    }

    private static String truncate(String s) {
        return s == null || s.length() <= 300 ? s : s.substring(0, 297) + "...";
    }
}
