import { ok } from '../../shared/resource';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { AccountApi } from '../../core/auth/account.api';
import { AuthService } from '../../core/auth/auth.service';
import { Avatar } from '../../shared/ui/avatar';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { GarageApi, GarageCard } from '../../core/api/garage.api';
import { toProblem } from '../../core/api/problem';
import { VersionPicker } from '../compare/version-picker';
import { ReviewCard } from '../../shared/ui/review-card';
import { Review, ReviewsApi } from '../../core/api/reviews.api';

/** /u/:slug — perfil público: garagem (o dono adiciona e reordena aqui) e avaliações. */
@Component({
  selector: 'app-profile-page',
  imports: [RouterLink, Avatar, ReviewCard, VersionPicker, CdkDropList, CdkDrag, CdkDragHandle],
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

      <!-- Garagem -->
      <section class="mt-14" aria-labelledby="garage-title">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p class="kicker">01</p>
            <h2 id="garage-title" class="font-display text-2xl font-bold tracking-tight [font-stretch:112%]">
              Garagem @if (garage().length) { <span class="num text-base font-medium text-ink-3">{{ garage().length }}</span> }
            </h2>
          </div>
          @if (isMe()) {
            <button type="button" class="btn-ghost h-9 border border-line px-3 text-sm" (click)="adding.set(!adding())">
              {{ adding() ? 'Cancelar' : '+ Adicionar carro' }}
            </button>
          }
        </div>
        @if (adding()) {
          <div class="card mt-4 p-4">
            <p class="mb-2 text-sm text-ink-2">Qual versão? Depois você coloca apelido, fotos e a história.</p>
            <app-version-picker class="block w-full" placeholder="Buscar no catálogo: civic 2010" (picked)="addCar($event.id)" />
            @if (addError(); as e) { <p class="mt-2 text-sm text-worst">{{ e }}</p> }
          </div>
        }

        @if (garage().length) {
          <div class="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
               cdkDropList cdkDropListOrientation="mixed" [cdkDropListDisabled]="!isMe()" (cdkDropListDropped)="drop($event)">
            @for (g of garage(); track g.id) {
              <a [routerLink]="['/garagem', g.id]" cdkDrag [cdkDragDisabled]="!isMe()"
                 class="card group block overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
                <div class="relative aspect-[16/10] bg-surface-2">
                  @if (g.coverUrl) {
                    <img [src]="g.coverUrl" [alt]="g.nickname ?? g.version.model" class="h-full w-full object-cover" loading="lazy" />
                  }
                  <span class="absolute top-2 left-2 rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
                    {{ g.current ? 'Tem agora' : 'Já teve' }}
                  </span>
                  @if (g.photoCount) {
                    <span class="num absolute right-2 bottom-2 rounded-full bg-black/45 px-2 py-0.5 text-[11px] text-white backdrop-blur">{{ g.photoCount }} fotos</span>
                  }
                  @if (isMe()) {
                    <div class="absolute top-2 right-2 flex gap-1">
                      @if (garage().length > 1) {
                        <button type="button" class="grid size-7 place-items-center rounded-full bg-black/45 text-white backdrop-blur transition hover:bg-black/70 disabled:opacity-30"
                                [disabled]="$first" [attr.aria-label]="'Mover ' + (g.nickname ?? g.version.model) + ' para trás'"
                                (click)="$event.preventDefault(); $event.stopPropagation(); move($index, -1)">
                          <svg viewBox="0 0 24 24" class="size-3.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="m15 6-6 6 6 6" /></svg>
                        </button>
                        <button type="button" class="grid size-7 place-items-center rounded-full bg-black/45 text-white backdrop-blur transition hover:bg-black/70 disabled:opacity-30"
                                [disabled]="$last" [attr.aria-label]="'Mover ' + (g.nickname ?? g.version.model) + ' para frente'"
                                (click)="$event.preventDefault(); $event.stopPropagation(); move($index, 1)">
                          <svg viewBox="0 0 24 24" class="size-3.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="m9 6 6 6-6 6" /></svg>
                        </button>
                      }
                      <span cdkDragHandle class="grid size-7 cursor-grab place-items-center rounded-full bg-black/45 text-white backdrop-blur"
                            title="Arraste para reordenar" (click)="$event.preventDefault()">
                        <svg viewBox="0 0 24 24" class="size-3.5" fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>
                      </span>
                    </div>
                  }
                </div>
                <div class="p-4">
                  <p class="truncate font-semibold group-hover:text-accent">{{ g.nickname ?? g.version.model }}</p>
                  <p class="truncate text-sm text-ink-2">{{ g.version.brand }} {{ g.version.model }} {{ g.version.name }} <span class="num">{{ g.version.year }}</span></p>
                  @if (g.description) { <p class="mt-2 line-clamp-2 text-sm text-ink-3">{{ g.description }}</p> }
                </div>
              </a>
            }
          </div>
          @if (isMe() && garage().length > 1) {
            <p class="mt-2 text-xs text-ink-3">Arraste pelos pontinhos (ou use as setas) para mudar a ordem.</p>
          }
        } @else if (!adding()) {
          <p class="mt-3 text-sm text-ink-2">
            {{ isMe() ? 'Sua garagem está vazia. Adicione os carros que você tem ou já teve.' : 'Ainda sem carros na garagem.' }}
          </p>
        }
      </section>

      <!-- Avaliações -->
      <section class="mt-14 max-w-3xl" aria-labelledby="reviews-title">
        <p class="kicker">02</p>
        <h2 id="reviews-title" class="font-display text-2xl font-bold tracking-tight [font-stretch:112%]">
          Avaliações @if (total()) { <span class="num text-base font-medium text-ink-3">{{ total() }}</span> }
        </h2>
        @if (reviews().length) {
          <div class="mt-2 divide-y divide-line border-t border-line">
            @for (r of reviews(); track r.id) {
              <app-review-card [review]="r" [showVersion]="true" />
            }
          </div>
          @if (hasMore()) {
            <button type="button" class="btn-ghost mt-4 border border-line" [disabled]="loading()" (click)="loadMore()">
              {{ loading() ? 'Carregando…' : 'Ver mais' }}
            </button>
          }
        } @else if (!loading()) {
          <p class="mt-3 text-sm text-ink-2">
            @if (isMe()) {
              Você ainda não avaliou nenhum carro. Abra a ficha de um que você tem ou teve e conte como ele é.
            } @else {
              Ainda sem avaliações.
            }
          </p>
        }
      </section>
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
    const d = ok(this.profile)?.memberSince;
    return d ? new Date(d).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) : '';
  });

  private readonly reviewsApi = inject(ReviewsApi);
  protected readonly reviews = signal<Review[]>([]);
  protected readonly total = signal(0);
  protected readonly hasMore = signal(false);
  protected readonly loading = signal(false);
  private page = 0;

  protected async loadMore(): Promise<void> {
    await this.load(this.slug()!, this.page + 1);
  }

  private async load(slug: string, page: number): Promise<void> {
    this.loading.set(true);
    try {
      const p = await this.reviewsApi.ofUser(slug, page);
      if (slug !== this.slug()) return;
      this.page = p.page;
      this.reviews.update((list) => (page === 0 ? p.items : [...list, ...p.items]));
      this.total.set(p.total);
      this.hasMore.set(p.hasMore);
    } catch {
      if (page === 0) this.reviews.set([]);
    } finally {
      this.loading.set(false);
    }
  }

  // ---- garagem -----------------------------------------------------------------
  private readonly garageApi = inject(GarageApi);
  private readonly router = inject(Router);
  protected readonly garage = signal<GarageCard[]>([]);
  protected readonly adding = signal(false);
  protected readonly addError = signal<string | null>(null);

  protected async addCar(versionId: number): Promise<void> {
    this.addError.set(null);
    try {
      const car = await this.garageApi.add(versionId);
      this.router.navigate(['/garagem', car.id]);
    } catch (e) {
      this.addError.set(toProblem(e).detail);
    }
  }

  /** Arrastou um card: mostra a nova ordem na hora e grava (volta atrás se falhar). */
  protected drop(e: CdkDragDrop<GarageCard[]>): Promise<void> {
    return this.reorder(e.previousIndex, e.currentIndex);
  }

  /** Setas (teclado e celular): uma posição para trás (-1) ou para frente (+1). */
  protected move(index: number, delta: -1 | 1): Promise<void> {
    return this.reorder(index, index + delta);
  }

  private async reorder(from: number, to: number): Promise<void> {
    if (from === to || to < 0 || to >= this.garage().length) return;
    const before = this.garage();
    const next = [...before];
    moveItemInArray(next, from, to);
    this.garage.set(next);
    try {
      this.garage.set(await this.garageApi.reorder(next.map((g) => g.id)));
    } catch {
      this.garage.set(before);
    }
  }

  private async loadGarage(slug: string): Promise<void> {
    try {
      const list = await this.garageApi.ofUser(slug);
      if (slug === this.slug()) this.garage.set(list);
    } catch {
      this.garage.set([]);
    }
  }

  constructor() {
    effect(() => {
      const s = this.slug();
      if (s) {
        void this.load(s, 0);
        void this.loadGarage(s);
      }
    });
    const title = inject(Title);
    effect(() => {
      const p = ok(this.profile);
      if (p) title.setTitle(`${p.name} — CarHub`);
    });
  }
}
