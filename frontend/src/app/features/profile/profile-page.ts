import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { AccountApi } from '../../core/auth/account.api';
import { AuthService } from '../../core/auth/auth.service';
import { Avatar } from '../../shared/ui/avatar';

/** /u/:slug — perfil público. Garagem e avaliações entram nos próximos marcos. */
@Component({
  selector: 'app-profile-page',
  imports: [RouterLink, Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (profile.error()) {
      <div class="mx-auto mt-20 max-w-md text-center">
        <p class="display text-3xl">Perfil não encontrado.</p>
        <p class="mt-2 text-sm text-ink-2">O endereço pode estar errado.</p>
        <a routerLink="/" class="btn-primary mt-5">Voltar ao catálogo</a>
      </div>
    } @else if (profile.hasValue()) {
      @let p = profile.value();
      <section class="flex flex-col items-start gap-6 pt-12 sm:flex-row sm:items-end">
        <app-avatar class="size-28 ring-4 ring-surface sm:size-36" [size]="144" [name]="p.name" [photoUrl]="p.photoUrl" />
        <div class="min-w-0 flex-1">
          <p class="kicker">Membro desde {{ since() }}</p>
          <h1 class="display mt-2 text-4xl sm:text-6xl">{{ p.name }}</h1>
          @if (p.bio) { <p class="mt-3 max-w-2xl text-ink-2">{{ p.bio }}</p> }
        </div>
        @if (isMe()) {
          <a routerLink="/conta" class="btn-ghost h-9 border border-line px-3 text-sm">Editar perfil</a>
        }
      </section>

      <div class="mt-14 grid gap-6 md:grid-cols-2">
        <section class="card p-6" aria-labelledby="garage-title">
          <p class="kicker">01</p>
          <h2 id="garage-title" class="font-display text-2xl font-bold tracking-tight [font-stretch:112%]">Garagem</h2>
          <p class="mt-3 text-sm text-ink-2">
            {{ isMe() ? 'Em breve você vai poder adicionar seus carros aqui, com fotos.' : 'Ainda sem carros na garagem.' }}
          </p>
        </section>
        <section class="card p-6" aria-labelledby="reviews-title">
          <p class="kicker">02</p>
          <h2 id="reviews-title" class="font-display text-2xl font-bold tracking-tight [font-stretch:112%]">Avaliações</h2>
          <p class="mt-3 text-sm text-ink-2">
            {{ isMe() ? 'Em breve você vai poder avaliar os carros que teve.' : 'Ainda sem avaliações.' }}
          </p>
        </section>
      </div>
    } @else {
      <div class="flex items-end gap-6 pt-12" aria-busy="true">
        <div class="size-36 animate-pulse rounded-full bg-surface-2"></div>
        <div class="flex-1 space-y-3">
          <div class="h-3 w-32 animate-pulse rounded bg-surface-2"></div>
          <div class="h-12 w-2/3 animate-pulse rounded bg-surface-2"></div>
        </div>
      </div>
    }
  `,
})
export class ProfilePage {
  readonly slug = input<string>();

  private readonly auth = inject(AuthService);
  protected readonly profile = inject(AccountApi).profile(() => this.slug());

  protected readonly isMe = computed(() => this.auth.user()?.slug === this.slug());
  protected readonly since = computed(() => {
    const d = this.profile.value()?.memberSince;
    return d ? new Date(d).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) : '';
  });

  constructor() {
    const title = inject(Title);
    effect(() => {
      const p = this.profile.value();
      if (p) title.setTitle(`${p.name} — CarHub`);
    });
  }
}
