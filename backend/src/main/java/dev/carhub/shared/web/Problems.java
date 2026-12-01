package dev.carhub.shared.web;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.ErrorResponseException;

/** Erros de negócio já no formato application/problem+json. */
public final class Problems {

    private Problems() {
    }

    public static ErrorResponseException badRequest(String title, String detail) {
        return of(HttpStatus.BAD_REQUEST, title, detail);
    }

    public static ErrorResponseException conflict(String detail) {
        return of(HttpStatus.CONFLICT, "Já existe", detail);
    }

    public static ErrorResponseException conflict(String title, String detail) {
        return of(HttpStatus.CONFLICT, title, detail);
    }

    public static ErrorResponseException unauthorized(String detail) {
        return of(HttpStatus.UNAUTHORIZED, "Não autenticado", detail);
    }

    public static ErrorResponseException tooManyRequests(String detail) {
        return of(HttpStatus.TOO_MANY_REQUESTS, "Muitas tentativas", detail);
    }

    private static ErrorResponseException of(HttpStatus status, String title, String detail) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(status, detail);
        pd.setTitle(title);
        return new ErrorResponseException(status, pd, null);
    }
}
