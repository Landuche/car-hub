package dev.carhub.views;

import dev.carhub.catalog.web.CatalogDtos.VersionSummary;
import dev.carhub.catalog.web.CatalogQueryService;
import dev.carhub.compare.CompareService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

/**
 * Contador de visitas (o front avisa ao abrir a ficha ou um comparativo) e os
 * comparativos relacionados, que saem desse contador.
 */
@RestController
public class ViewController {

    private static final int RELATED = 6;

    private final ViewService views;
    private final ViewStore store;
    private final CatalogQueryService catalog;

    public ViewController(ViewService views, ViewStore store, CatalogQueryService catalog) {
        this.views = views;
        this.store = store;
        this.catalog = catalog;
    }

    @PostMapping("/api/versions/{id}/view")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void version(@PathVariable long id, HttpServletRequest req, Authentication auth) {
        views.version(id, visitor(req, auth));
    }

    @PostMapping("/api/compare/view")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void compare(@RequestParam List<Long> ids, HttpServletRequest req, Authentication auth) {
        if (ids.size() <= CompareService.MAX_VERSIONS) {
            views.compare(ids, visitor(req, auth));
        }
    }

    /** Um comparativo sugerido: as versões (na ordem da dupla) e a pontuação. */
    public record Related(List<VersionSummary> versions, long score) {
    }

    /** GET /api/compare/related?ids=3,7 — pares mais comparados que envolvem essas versões. */
    @GetMapping("/api/compare/related")
    public List<Related> related(@RequestParam List<Long> ids) {
        if (ids.isEmpty() || ids.size() > CompareService.MAX_VERSIONS) {
            return List.of();
        }
        List<ViewStore.Pair> pairs = store.relatedPairs(ids, views.today(), RELATED);
        List<Long> all = pairs.stream().flatMap(p -> Stream.of(p.a(), p.b())).distinct().toList();
        Map<Long, VersionSummary> byId = new HashMap<>();
        catalog.summaries(all).forEach(s -> byId.put(s.id(), s));
        return pairs.stream()
                .filter(p -> byId.containsKey(p.a()) && byId.containsKey(p.b()))
                // a versão que já está na tela vem primeiro ("Polo × Onix" na página do Polo)
                .map(p -> ids.contains(p.a()) || !ids.contains(p.b())
                        ? new Related(List.of(byId.get(p.a()), byId.get(p.b())), p.score())
                        : new Related(List.of(byId.get(p.b()), byId.get(p.a())), p.score()))
                .toList();
    }

    /** IP do cliente: o nginx do front manda X-Real-IP; acesso direto usa o endereço da conexão. */
    private static ViewService.Visitor visitor(HttpServletRequest req, Authentication auth) {
        String real = req.getHeader("X-Real-IP");
        String ip = real != null && !real.isBlank() && real.length() <= 45 ? real.trim() : req.getRemoteAddr();
        return new ViewService.Visitor(ip, req.getHeader(HttpHeaders.USER_AGENT), auth);
    }
}
