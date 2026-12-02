import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export type Role = 'USER' | 'ADMIN';

/** A conta logada (GET /api/me). */
export interface Me {
  id: number;
  name: string;
  slug: string;
  email: string;
  role: Role;
  bio: string | null;
  photoUrl: string | null;
  createdAt: string;
}

interface AuthResponse {
  accessToken: string;
  expiresAt: string;
  user: Me;
}

/**
 * Sessão no front:
 * - o access token (JWT, 15 min) fica só em memória — nada em localStorage;
 * - o refresh token vive num cookie HttpOnly que o JavaScript nem enxerga;
 * - ao abrir o site, `restore()` tenta renovar pelo cookie e recupera a sessão.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);

  private readonly _user = signal<Me | null>(null);
  private readonly _ready = signal(false);
  private token: string | null = null;
  private refreshing: Promise<boolean> | null = null;

  readonly user = this._user.asReadonly();
  /** A tentativa de recuperar a sessão ao abrir o site já terminou. */
  readonly ready = this._ready.asReadonly();
  readonly loggedIn = computed(() => !!this._user());
  readonly isAdmin = computed(() => this._user()?.role === 'ADMIN');

  accessToken(): string | null {
    return this.token;
  }

  /** Ao abrir o site: se houver cookie de refresh válido, a sessão volta. */
  async restore(): Promise<void> {
    await this.refresh();
    this._ready.set(true);
  }

  async login(email: string, password: string): Promise<Me> {
    return this.open(await firstValueFrom(this.http.post<AuthResponse>('/api/auth/login', { email, password })));
  }

  async register(name: string, email: string, password: string): Promise<Me> {
    return this.open(
      await firstValueFrom(this.http.post<AuthResponse>('/api/auth/register', { name, email, password })),
    );
  }

  async logout(): Promise<void> {
    try {
      await firstValueFrom(this.http.post('/api/auth/logout', null));
    } finally {
      this.clear();
    }
  }

  /**
   * Troca o refresh por um access token novo. Pedidos simultâneos dividem a mesma
   * chamada (o servidor gira o token: dois refresh em paralelo derrubariam a sessão).
   */
  refresh(): Promise<boolean> {
    this.refreshing ??= firstValueFrom(this.http.post<AuthResponse>('/api/auth/refresh', null))
      .then((r) => {
        this.open(r);
        return true;
      })
      .catch((e: unknown) => {
        // Só 401/403 querem dizer "sessão inválida". Rede fora ou servidor reiniciando (0, 5xx)
        // não apagam o usuário: o cookie continua valendo e a próxima tentativa resolve.
        if (e instanceof HttpErrorResponse && (e.status === 401 || e.status === 403)) this.clear();
        return false;
      })
      .finally(() => (this.refreshing = null));
    return this.refreshing;
  }

  async changePassword(current: string, next: string): Promise<void> {
    this.open(await firstValueFrom(this.http.put<AuthResponse>('/api/auth/password', { current, next })));
  }

  /** Atualiza o usuário em memória depois de editar o perfil. */
  setUser(me: Me): void {
    this._user.set(me);
  }

  private open(r: AuthResponse): Me {
    this.token = r.accessToken;
    this._user.set(r.user);
    return r.user;
  }

  private clear(): void {
    this.token = null;
    this._user.set(null);
  }
}

/** Mensagem legível de um erro da API (problem+json). */
export function authError(e: unknown): string {
  if (e instanceof HttpErrorResponse) {
    if (e.status === 0) return 'Sem conexão com o servidor.';
    const detail = e.error?.detail as string | undefined;
    if (detail) return detail;
  }
  return 'Algo deu errado. Tente de novo.';
}
