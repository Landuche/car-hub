import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom, tap } from 'rxjs';

const KEY = 'carhub.adminToken';
export const ADMIN_HEADER = 'X-Admin-Token';

/**
 * Acesso provisório ao admin (até as contas do marco 4): um token que fica
 * só na aba atual (sessionStorage) e vai no header das chamadas /api/admin.
 */
@Injectable({ providedIn: 'root' })
export class AdminAuth {
  private readonly http = inject(HttpClient);
  private readonly _token = signal<string | null>(read());

  readonly token = this._token.asReadonly();

  /** Confere o token no backend antes de guardar. */
  async signIn(token: string): Promise<boolean> {
    try {
      await firstValueFrom(this.http.get('/api/admin/session', { headers: { [ADMIN_HEADER]: token } }));
    } catch {
      return false;
    }
    this._token.set(token);
    write(token);
    return true;
  }

  signOut(): void {
    this._token.set(null);
    write(null);
  }
}

/** Põe o token nas chamadas do admin; 401 derruba a sessão (token trocado no servidor). */
export const adminTokenInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/admin/') || req.headers.has(ADMIN_HEADER)) return next(req);
  const auth = inject(AdminAuth);
  const token = auth.token();
  const authed = token ? req.clone({ setHeaders: { [ADMIN_HEADER]: token } }) : req;
  return next(authed).pipe(
    tap({ error: (e) => e instanceof HttpErrorResponse && e.status === 401 && auth.signOut() }),
  );
};

function read(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function write(token: string | null): void {
  try {
    if (token) sessionStorage.setItem(KEY, token);
    else sessionStorage.removeItem(KEY);
  } catch {
    /* storage bloqueado: fica só em memória */
  }
}
