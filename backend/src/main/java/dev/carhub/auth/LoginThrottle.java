package dev.carhub.auth;

import dev.carhub.shared.web.Problems;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Freio contra força bruta no login: muitas falhas seguidas por e-mail ou por IP
 * bloqueiam novas tentativas por um tempo. Em memória (uma instância só);
 * com mais réplicas, isso iria para o Redis.
 */
@Component
class LoginThrottle {

    static final int MAX_FAILURES = 5;
    static final Duration WINDOW = Duration.ofMinutes(15);
    /** Por IP o limite é maior: várias pessoas podem sair do mesmo IP. */
    static final int MAX_FAILURES_PER_CLIENT = 20;

    private final Map<String, Deque<Instant>> failures = new ConcurrentHashMap<>();
    private final Clock clock;

    LoginThrottle() {
        this(Clock.systemUTC());
    }

    LoginThrottle(Clock clock) {
        this.clock = clock;
    }

    void check(String email, String client) {
        if (count("e:" + email) >= MAX_FAILURES || count("c:" + client) >= MAX_FAILURES_PER_CLIENT) {
            throw Problems.tooManyRequests("Muitas tentativas de login. Espere alguns minutos e tente de novo.");
        }
    }

    void failed(String email, String client) {
        add("e:" + email);
        add("c:" + client);
    }

    void succeeded(String email, String client) {
        failures.remove("e:" + email);
    }

    private int count(String key) {
        Deque<Instant> q = failures.get(key);
        if (q == null) {
            return 0;
        }
        synchronized (q) {
            Instant limit = clock.instant().minus(WINDOW);
            while (!q.isEmpty() && q.peekFirst().isBefore(limit)) {
                q.pollFirst();
            }
            return q.size();
        }
    }

    private void add(String key) {
        Deque<Instant> q = failures.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (q) {
            q.addLast(clock.instant());
        }
        if (failures.size() > 10_000) {
            failures.entrySet().removeIf(e -> count(e.getKey()) == 0);
        }
    }
}
