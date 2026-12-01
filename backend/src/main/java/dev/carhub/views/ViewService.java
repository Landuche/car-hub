package dev.carhub.views;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

/**
 * Regras do contador: a mesma pessoa (IP + navegador) vendo a mesma coisa no
 * mesmo dia conta uma vez; robôs e admins não contam. A deduplicação vive só
 * em memória (hash, nada de IP no banco) e zera na virada do dia (horário de Brasília).
 */
@Service
public class ViewService {

    private static final Pattern BOT = Pattern.compile(
            "(?i)bot|crawl|spider|slurp|preview|facebookexternalhit|headless|curl|wget|python|java/|okhttp|httpclient");
    /** Trava de memória: com tráfego absurdo, esquece o dia (no pior caso conta algo a mais). */
    private static final int MAX_SEEN = 200_000;

    private final ViewStore store;
    private final Clock clock;
    private final Set<String> seen = ConcurrentHashMap.newKeySet();
    private volatile LocalDate seenDay;

    @Autowired
    public ViewService(ViewStore store) {
        this(store, Clock.system(ZoneId.of("America/Sao_Paulo")));
    }

    ViewService(ViewStore store, Clock clock) {
        this.store = store;
        this.clock = clock;
    }

    /** Quem está vendo: IP (X-Real-IP do nginx), navegador e login (se houver). */
    public record Visitor(String ip, String userAgent, Authentication auth) {
    }

    public void version(long versionId, Visitor who) {
        if (counts(who) && firstToday(who, "v" + versionId)) {
            store.recordVersion(versionId, today());
        }
    }

    public void compare(List<Long> ids, Visitor who) {
        List<Long> distinct = ids.stream().distinct().sorted().toList();
        if (distinct.size() >= 2 && counts(who) && firstToday(who, "c" + distinct)) {
            store.recordCompare(distinct, today());
        }
    }

    /** Hora em hora (e na subida): o mês "anda" mesmo sem visita nova. */
    @Scheduled(cron = "0 7 * * * *")
    @EventListener(ApplicationReadyEvent.class)
    public void refreshMonth() {
        store.refreshMonth(today());
    }

    public LocalDate today() {
        return LocalDate.now(clock);
    }

    static boolean counts(Visitor who) {
        String ua = who.userAgent();
        if (ua == null || ua.isBlank() || BOT.matcher(ua).find()) {
            return false;
        }
        Authentication a = who.auth();
        return a == null || a.getAuthorities().stream().noneMatch(g -> "ROLE_ADMIN".equals(g.getAuthority()));
    }

    private boolean firstToday(Visitor who, String subject) {
        LocalDate today = today();
        if (!today.equals(seenDay) || seen.size() > MAX_SEEN) {
            seen.clear();
            seenDay = today;
        }
        return seen.add(hash(who.ip() + "|" + who.userAgent() + "|" + subject));
    }

    private static String hash(String s) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(d, 0, 16);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
