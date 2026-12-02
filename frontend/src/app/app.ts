import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map, tap } from 'rxjs';
import { CompareStore } from './core/compare.store';
import { ThemeService } from './core/theme.service';
import { CompareTray } from './features/compare/compare-tray';
import { AuthService } from './core/auth/auth.service';
import { UserMenu } from './shared/ui/user-menu';
import { Notice } from './core/notice';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, CompareTray, UserMenu],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="sticky top-0 z-40 border-b border-line/70 bg-bg/80 backdrop-blur-xl">
      <nav class="mx-auto flex h-16 max-w-6xl items-center gap-1 px-4 sm:gap-2 sm:px-6">
        <a routerLink="/" class="group mr-1 flex shrink-0 items-center gap-2.5 sm:mr-4" aria-label="CarHub — início">
          <svg viewBox="0 0 32 32" class="size-8" aria-hidden="true">
            <rect width="32" height="32" rx="9" class="fill-ink" />
            <path d="M8 21a8 8 0 1 1 16 0" fill="none" class="stroke-bg" stroke-width="2.5" stroke-linecap="round" />
            <path d="M16 21l5-6" class="stroke-accent origin-[16px_21px] transition-transform duration-500 group-hover:rotate-[38deg]"
                  stroke-width="2.5" stroke-linecap="round" />
            <circle cx="16" cy="21" r="2" class="fill-accent" />
          </svg>
          <span class="text-[17px] font-semibold tracking-tight max-[400px]:hidden">Car<span class="text-accent">Hub</span></span>
        </a>

        <a routerLink="/" routerLinkActive="!text-ink bg-surface-2" [routerLinkActiveOptions]="{ exact: true }"
           class="btn-ghost h-9 px-2.5 sm:px-3">Explorar</a>
        <a routerLink="/comparar" routerLinkActive="!text-ink bg-surface-2" class="btn-ghost h-9 gap-2 px-2.5 sm:px-3">
          Comparar
          @if (compare.count()) {
            <span class="num grid size-5 place-items-center rounded-full bg-accent text-[11px] font-semibold text-accent-ink">
              {{ compare.count() }}
            </span>
          }
        </a>

        <div class="flex-1"></div>

        @if (auth.ready()) {
          @if (auth.loggedIn()) {
            <app-user-menu />
          } @else {
            <a routerLink="/entrar" class="btn-ghost h-9 px-2.5 text-sm sm:px-3">Entrar</a>
          }
        }

        <button type="button" class="btn-ghost size-9 shrink-0 p-0" (click)="theme.toggle()"
                [attr.aria-label]="theme.theme() === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'">
          @if (theme.theme() === 'dark') {
            <svg viewBox="0 0 24 24" class="size-[18px]" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </svg>
          } @else {
            <svg viewBox="0 0 24 24" class="size-[18px]" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
              <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" />
            </svg>
          }
        </button>
      </nav>
    </header>

    <main class="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
      <router-outlet />
    </main>

    @if (notice.current(); as n) {
      <div class="fixed inset-x-4 top-20 z-50 mx-auto flex max-w-md items-start gap-3 rounded-2xl border border-worst/40 bg-surface px-4 py-3 shadow-xl sm:inset-x-auto sm:right-6"
           role="alert">
        <p class="min-w-0 flex-1 text-sm">
          <span class="block font-medium">{{ n.title }}</span>
          <span class="text-ink-2">{{ n.detail }}</span>
        </p>
        <button type="button" class="grid size-7 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-surface-2 hover:text-ink"
                (click)="notice.dismiss()" aria-label="Fechar aviso">
          <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </div>
    }

    @if (compare.count() && !hideTray() && !compare.trayClosed()) {
      <app-compare-tray />
    }

    <footer class="border-t border-line/70">
      <div class="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-8 text-xs text-ink-3 sm:flex-row sm:justify-between sm:px-6">
        <span>CarHub — fichas cadastradas pela comunidade e pelo admin.</span>
        <span>Preços de referência: Tabela FIPE.</span>
      </div>
    </footer>
  `,
})
export class App {
  protected readonly theme = inject(ThemeService);
  protected readonly compare = inject(CompareStore);
  protected readonly auth = inject(AuthService);
  protected readonly notice = inject(Notice);

  private readonly router = inject(Router);
  /** A bandeja some onde atrapalha: no próprio comparativo e no admin (barra de salvar). */
  protected readonly hideTray = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      // Entrar no comparativo reabre a bandeja que tinha sido fechada no X.
      tap((e) => /^\/comparar/.test(e.urlAfterRedirects) && this.compare.openTray()),
      map((e) => /^\/(comparar|admin)/.test(e.urlAfterRedirects)),
    ),
    { initialValue: false },
  );
}
