package dev.carhub.compare;

import dev.carhub.compare.CompareService.Comparison;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/compare")
public class CompareController {

    private final CompareService service;

    public CompareController(CompareService service) {
        this.service = service;
    }

    /** GET /api/compare?ids=3,1,7 — de 1 a 3 versões distintas, na ordem pedida. */
    @GetMapping
    public Comparison compare(@RequestParam List<Long> ids) {
        if (ids.isEmpty() || ids.size() > CompareService.MAX_VERSIONS) {
            throw badRequest("Informe de 1 a " + CompareService.MAX_VERSIONS + " versões.");
        }
        if (ids.stream().distinct().count() != ids.size()) {
            throw badRequest("A mesma versão apareceu mais de uma vez.");
        }
        return service.compare(ids);
    }

    private static ErrorResponseException badRequest(String detail) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, detail);
        pd.setTitle("Comparativo inválido");
        return new ErrorResponseException(HttpStatus.BAD_REQUEST, pd, null);
    }
}
