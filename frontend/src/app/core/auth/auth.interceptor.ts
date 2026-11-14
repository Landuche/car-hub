import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';

/** Chamadas que não levam o access token (e não tentam renovar). */
const OPEN = ['/api/auth/login', '/api/auth/register', '/api/auth/refresh', '/api/auth/logout'];

/**
 * Põe o "Authorization: Bearer" nas chamadas da API. Se o servidor responder 401
 * (token expirou), renova uma vez pelo cookie e repete o pedido.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/') || OPEN.some((p) => req.url.startsWith(p))) return next(req);

  const auth = inject(AuthService);
  const withToken = (r: HttpRequest<unknown>) => {
    const t = auth.accessToken();
    return t ? r.clone({ setHeaders: { Authorization: `Bearer ${t}` } }) : r;
  };

  const hadToken = !!auth.accessToken();
  return next(withToken(req)).pipe(
    catchError((e) => {
      if (!(e instanceof HttpErrorResponse) || e.status !== 401 || !hadToken) return throwError(() => e);
      return from(auth.refresh()).pipe(
        switchMap((ok) => (ok ? next(withToken(req)) : throwError(() => e))),
      );
    }),
  );
};
