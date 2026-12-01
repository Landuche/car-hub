package dev.carhub.home;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HomeController {

    private final HomeService service;

    public HomeController(HomeService service) {
        this.service = service;
    }

    /** GET /api/home — vitrine, atalhos e comparativo em destaque, escolhidos pelas visitas. */
    @GetMapping("/api/home")
    public HomeService.Home home() {
        return service.home();
    }
}
