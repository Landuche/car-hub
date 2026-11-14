import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { Avatar } from './avatar';

/** Avatar no header com o menu da conta. */
@Component({
  selector: 'app-user-menu',
  imports: [RouterLink, Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative',
    '(document:click)': 'onDocClick($event)',
    '(document:keydown.escape)': 'open.set(false)',
  },
  template: `
    @if (auth.user(); as u) {
      <button type="button" class="flex items-center gap-2 rounded-full p-0.5 pr-1 transition hover:bg-surface-2"
              [attr.aria-expanded]="open()" aria-haspopup="menu" [attr.aria-label]="'Conta de ' + u.name"
              (click)="open.set(!open())">
        <app-avatar class="size-8" [size]="32" [name]="u.name" [photoUrl]="u.photoUrl" />
        <svg viewBox="0 0 24 24" class="size-3.5 text-ink-3 transition" [class.rotate-180]="open()" fill="none"
             stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="m6 9 6 6 6-6" /></svg>
      </button>

      @if (open()) {
        <div class="card absolute top-full right-0 z-50 mt-2 w-60 overflow-hidden p-1.5 shadow-xl" role="menu">
          <div class="px-3 pt-2 pb-2.5">
            <p class="truncate text-sm font-semibold">{{ u.name }}</p>
            <p class="truncate text-xs text-ink-3">{{ u.email }}</p>
          </div>
          <div class="border-t border-line pt-1">
            <a routerLink="/conta" role="menuitem" class="menu-item">Minha conta</a>
            <a [routerLink]="['/u', u.slug]" role="menuitem" class="menu-item">Perfil público</a>
            @if (auth.isAdmin()) {
              <a routerLink="/admin" role="menuitem" class="menu-item">
                Admin do catálogo <span class="ml-auto rounded-full bg-accent-soft px-1.5 text-[10px] font-semibold text-accent">ADMIN</span>
              </a>
            }
          </div>
          <div class="mt-1 border-t border-line pt-1">
            <button type="button" role="menuitem" class="menu-item w-full text-left" (click)="logout()">Sair</button>
          </div>
        </div>
      }
    }
  `,
  styles: `
    .menu-item {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      border-radius: 0.6rem;
      padding: 0.5rem 0.75rem;
      font-size: 0.875rem;
      color: var(--ink-2);
      transition: background 0.15s, color 0.15s;
    }
    .menu-item:hover,
    .menu-item:focus-visible {
      background: var(--surface-2);
      color: var(--ink);
    }
  `,
})
export class UserMenu {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly open = signal(false);

  constructor() {
    this.router.events
      .pipe(filter((e) => e instanceof NavigationStart), takeUntilDestroyed())
      .subscribe(() => this.open.set(false));
  }

  protected onDocClick(e: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(e.target as Node)) this.open.set(false);
  }

  protected async logout(): Promise<void> {
    this.open.set(false);
    await this.auth.logout();
    this.router.navigateByUrl('/');
  }
}
