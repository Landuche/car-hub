import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiProblem, toProblem } from '../../core/api/problem';
import { Notice } from '../../core/notice';
import { CRITERIA, Criterion, MIN_RATED, REVIEW_MAX, Review, ReviewsApi } from '../../core/api/reviews.api';
import { AuthService } from '../../core/auth/auth.service';
import { num } from '../../shared/format';
import { ok } from '../../shared/resource';
import { ReviewCard, scoreTone } from '../../shared/ui/review-card';

const PAGE = 10;
type Scores = Partial<Record<Criterion, number>>;

/** Opinião dos donos na ficha: médias por critério, a avaliação de quem está logado e a lista. */
@Component({
  selector: 'app-reviews-section',
  imports: [RouterLink, ReviewCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid gap-8 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-12">
      <!-- Resumo -->
      <div>
        @if (summary(); as s) {
          @if (s.count) {
            <p class="display text-6xl">{{ fmt(s.average!) }}<span class="font-sans text-xl font-medium tracking-normal text-ink-3">/10</span></p>
            <p class="mt-1 text-sm text-ink-2">Nota geral · {{ s.count }} {{ s.count === 1 ? 'avaliação' : 'avaliações' }}</p>
            <dl class="mt-6 space-y-2.5" aria-label="Média por critério">
              @for (c of criteriaAvg(); track c.key) {
                <div>
                  <div class="flex items-baseline justify-between text-sm">
                    <dt class="text-ink-2">{{ c.label }}</dt>
                    <dd class="num font-semibold" [class.text-ink-3]="c.value === null">{{ c.value === null ? '—' : fmt(c.value) }}</dd>
                  </div>
                  <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                    @if (c.value !== null) {
                      <div class="h-full rounded-full" [style.width.%]="c.value * 10"
                           [class.bg-best]="c.tone === 'best'" [class.bg-mid]="c.tone === 'mid'" [class.bg-worst]="c.tone === 'worst'"></div>
                    }
                  </div>
                </div>
              }
            </dl>
          } @else {
            <p class="display text-5xl text-ink-3">—</p>
            <p class="mt-2 text-sm text-ink-2">Ninguém avaliou esta versão ainda. Seja o primeiro.</p>
          }
        }
      </div>

      <div class="min-w-0">
        <!-- A minha -->
        @if (!auth.loggedIn()) {
          <div class="card flex flex-wrap items-center justify-between gap-3 p-5">
            <div>
              <p class="font-medium">Tem ou já teve esse carro?</p>
              <p class="text-sm text-ink-2">Dê nota para consumo, conforto, manutenção e o resto.</p>
            </div>
            <a routerLink="/entrar" [queryParams]="{ volta: router.url }" class="btn-primary h-10 px-5">Entrar para avaliar</a>
          </div>
        } @else if (mine() && !editing()) {
          @let m = mine()!;
          <div class="card p-5">
            <div class="flex items-center justify-between gap-3">
              <p class="kicker">Sua avaliação</p>
              <div class="flex gap-1">
                <button type="button" class="btn-ghost h-8 px-3 text-xs" (click)="startEdit(m)">Editar</button>
                <button type="button" class="btn-ghost h-8 px-3 text-xs text-ink-3 hover:text-worst" [disabled]="busy()"
                        (click)="remove()">{{ confirmDelete() ? 'Confirmar exclusão' : 'Excluir' }}</button>
              </div>
            </div>
            <app-review-card [review]="m" />
          </div>
        } @else if (!editing()) {
          <div class="card flex flex-wrap items-center justify-between gap-3 p-5">
            <div>
              <p class="font-medium">Tem ou já teve esse carro?</p>
              <p class="text-sm text-ink-2">Dê nota para consumo, conforto, manutenção e o resto.</p>
            </div>
            <button type="button" class="btn-primary h-10 px-5" (click)="editing.set(true)">Avaliar</button>
          </div>
        } @else {
          <form class="card p-5" (submit)="$event.preventDefault(); save()" aria-labelledby="my-review-title">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <p id="my-review-title" class="kicker">{{ mine() ? 'Editar avaliação' : 'Sua avaliação' }}</p>
              <p class="text-sm text-ink-2">
                Nota geral
                <span class="num ml-1 font-display text-xl font-bold text-ink [font-stretch:112%]">{{ preview() === null ? '—' : fmt(preview()!) }}</span>
              </p>
            </div>
            <p class="mt-1 text-xs text-ink-3">
              De 0 a 10. Avalie pelo menos {{ minRated }} critérios; no que não souber, deixe em “não sei”.
            </p>

            <div class="mt-4 divide-y divide-line/70">
              @for (c of criteria; track c.key) {
                <fieldset class="grid gap-2 py-3 sm:grid-cols-[10rem_1fr] sm:items-center sm:gap-4">
                  <legend class="contents">
                    <span class="block">
                      <span class="block text-sm font-medium">{{ c.label }}</span>
                      <span class="block text-xs text-ink-3">{{ c.hint }}</span>
                    </span>
                  </legend>
                  <div class="flex items-center gap-1" role="radiogroup" [attr.aria-label]="c.label">
                    <div class="grid flex-1 grid-cols-11 gap-0.5 sm:gap-1">
                      @for (n of scale; track n) {
                        <button type="button" role="radio" [attr.aria-checked]="scores()[c.key] === n"
                                class="num h-8 rounded-md border text-xs font-semibold transition sm:h-9 sm:text-sm"
                                [class]="scores()[c.key] === n ? toneClass(n) : 'border-line bg-surface text-ink-2 hover:border-ink/30 hover:text-ink'"
                                (click)="rate(c.key, n)">{{ n }}</button>
                      }
                    </div>
                    <button type="button" role="radio" [attr.aria-checked]="scores()[c.key] === undefined"
                            class="h-8 shrink-0 rounded-md border px-2 text-[11px] transition sm:h-9"
                            [class]="scores()[c.key] === undefined ? 'border-ink/40 bg-surface-2 text-ink' : 'border-line text-ink-3 hover:text-ink'"
                            (click)="rate(c.key, undefined)">não sei</button>
                  </div>
                </fieldset>
              }
            </div>

            <label class="mt-4 block">
              <span class="mb-1 flex justify-between text-sm text-ink-2">
                <span>Comentário <span class="text-ink-3">(opcional)</span></span>
                <span class="num text-xs" [class.text-worst]="tooLong()" [class.text-ink-3]="!tooLong()">{{ length() }}/{{ max }}</span>
              </span>
              <textarea class="field h-auto min-h-24 py-2.5 leading-relaxed" rows="4" [value]="text()"
                        placeholder="O que surpreendeu, o que decepcionou, defeitos que apareceram…"
                        (input)="text.set(val($event))"></textarea>
            </label>

            <label class="mt-3 flex cursor-pointer items-center gap-2.5 text-sm select-none">
              <input type="checkbox" class="size-4 accent-[var(--accent)]" [checked]="owned()" (change)="owned.set(!owned())" />
              Tenho ou já tive este carro
            </label>

            @if (problem(); as p) { <p class="mt-3 text-sm text-worst">{{ p.detail }}</p> }

            <div class="mt-4 flex flex-wrap items-center gap-2">
              <button type="submit" class="btn-primary h-10 px-5 disabled:opacity-50" [disabled]="busy() || !canSave()">
                {{ busy() ? 'Publicando…' : mine() ? 'Salvar alterações' : 'Publicar avaliação' }}
              </button>
              <button type="button" class="btn-ghost h-10 px-4" (click)="cancelEdit()">Cancelar</button>
              @if (ratedCount() < minRated) {
                <span class="text-xs text-ink-3">Faltam {{ minRated - ratedCount() }} {{ minRated - ratedCount() === 1 ? 'critério' : 'critérios' }}</span>
              }
            </div>
          </form>
        }

        <!-- Lista -->
        @if (others().length) {
          <div class="mt-6 divide-y divide-line border-t border-line">
            @for (r of others(); track r.id) {
              <app-review-card [review]="r" [canModerate]="auth.isAdmin()" (moderate)="moderate($event)" />
            }
          </div>
          @if (hasMore()) {
            <div class="mt-4 flex justify-center">
              <button type="button" class="btn-ghost border border-line" [disabled]="loading()" (click)="loadMore()">
                {{ loading() ? 'Carregando…' : 'Ver mais avaliações' }}
              </button>
            </div>
          }
        }
      </div>
    </div>
  `,
})
export class ReviewsSection {
  readonly versionId = input.required<number>();
  /** Publicou, editou ou apagou: a ficha recarrega a nota do cabeçalho. */
  readonly changed = output<void>();

  protected readonly auth = inject(AuthService);
  protected readonly router = inject(Router);
  private readonly api = inject(ReviewsApi);

  private readonly summaryRes = this.api.summary(() => this.versionId());
  protected readonly summary = computed(() => ok(this.summaryRes));
  protected readonly criteria = CRITERIA;
  protected readonly scale = Array.from({ length: 11 }, (_, i) => i);
  protected readonly minRated = MIN_RATED;
  protected readonly max = REVIEW_MAX;

  /** Média de cada critério, na ordem das telas. */
  protected readonly criteriaAvg = computed(() => {
    const avg = this.summary()?.criteria ?? {};
    return CRITERIA.map((c) => {
      const value = avg[c.key] ?? null;
      return { key: c.key, label: c.label, value, tone: value === null ? null : scoreTone(value) };
    });
  });

  // lista
  protected readonly items = signal<Review[]>([]);
  protected readonly hasMore = signal(false);
  protected readonly loading = signal(false);
  private page = 0;

  /** A lista sem a avaliação de quem está logado (ela já aparece no cartão "Sua avaliação"). */
  protected readonly others = computed(() => {
    const mine = this.mine()?.id;
    return this.items().filter((r) => r.id !== mine);
  });

  // a minha
  protected readonly mine = signal<Review | null>(null);
  protected readonly editing = signal(false);
  protected readonly scores = signal<Scores>({});
  protected readonly text = signal('');
  protected readonly owned = signal(false);
  protected readonly busy = signal(false);
  protected readonly confirmDelete = signal(false);
  protected readonly problem = signal<ApiProblem | null>(null);
  private readonly notice = inject(Notice);

  protected readonly ratedCount = computed(() => Object.values(this.scores()).filter((v) => v !== undefined).length);
  /** Nota geral que vai sair: média dos critérios preenchidos. */
  protected readonly preview = computed(() => {
    const v = Object.values(this.scores()).filter((x): x is number => x !== undefined);
    return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
  });
  protected readonly length = computed(() => this.text().trim().length);
  protected readonly tooLong = computed(() => this.length() > REVIEW_MAX);
  protected readonly canSave = computed(() => this.ratedCount() >= MIN_RATED && !this.tooLong());

  constructor() {
    // Versão nova (ou login/logout): recarrega lista e a avaliação de quem está logado.
    effect(() => {
      const id = this.versionId();
      const logged = this.auth.loggedIn();
      void this.reloadList(id);
      this.mine.set(null);
      this.editing.set(false);
      this.resetForm(null);
      if (logged) void this.loadMine(id);
    });
  }

  protected rate(c: Criterion, n: number | undefined): void {
    this.scores.update((s) => {
      const next = { ...s };
      if (n === undefined) delete next[c];
      else next[c] = n;
      return next;
    });
  }

  /** Fecha o formulário e volta ao que estava salvo (ou vazio). */
  protected cancelEdit(): void {
    this.resetForm(this.mine());
    this.editing.set(false);
  }

  protected startEdit(r: Review): void {
    this.resetForm(r);
    this.editing.set(true);
  }

  protected async save(): Promise<void> {
    if (!this.canSave()) return;
    this.busy.set(true);
    this.problem.set(null);
    try {
      const saved = await this.api.save(this.versionId(), this.scores(), this.text().trim() || null, this.owned());
      this.mine.set(saved);
      this.editing.set(false);
      this.afterChange();
    } catch (e) {
      this.problem.set(toProblem(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(): Promise<void> {
    if (!this.confirmDelete()) {
      this.confirmDelete.set(true);
      setTimeout(() => this.confirmDelete.set(false), 4000);
      return;
    }
    this.busy.set(true);
    this.problem.set(null);
    try {
      await this.api.remove(this.versionId());
      this.mine.set(null);
      this.resetForm(null);
      this.afterChange();
    } catch (e) {
      this.problem.set(toProblem(e));
    } finally {
      this.busy.set(false);
      this.confirmDelete.set(false);
    }
  }

  protected async moderate(r: Review): Promise<void> {
    try {
      await this.api.moderate(r.id);
    } catch (e) {
      this.notice.error(e);
      return;
    }
    if (this.mine()?.id === r.id) this.mine.set(null);
    this.afterChange();
  }

  protected async loadMore(): Promise<void> {
    const id = this.versionId();
    this.loading.set(true);
    try {
      const p = await this.api.page(id, this.page + 1, PAGE);
      if (id !== this.versionId()) return; // trocou de versão enquanto carregava: descarta
      this.page = p.page;
      const seen = new Set(this.items().map((r) => r.id));
      this.items.update((list) => [...list, ...p.items.filter((r) => !seen.has(r.id))]);
      this.hasMore.set(p.hasMore);
    } finally {
      this.loading.set(false);
    }
  }

  protected toneClass(n: number): string {
    const t = scoreTone(n);
    return t === 'best'
      ? 'border-best bg-best text-white'
      : t === 'mid'
        ? 'border-mid bg-mid text-ink'
        : 'border-worst bg-worst text-white';
  }

  protected fmt(n: number): string {
    return num(n, 1);
  }

  protected val(e: Event): string {
    return (e.target as HTMLTextAreaElement).value;
  }

  private afterChange(): void {
    this.summaryRes.reload();
    void this.reloadList(this.versionId());
    this.changed.emit();
  }

  private async reloadList(id: number): Promise<void> {
    this.loading.set(true);
    try {
      const p = await this.api.page(id, 0, PAGE);
      if (id !== this.versionId()) return;
      this.page = 0;
      this.items.set(p.items);
      this.hasMore.set(p.hasMore);
    } catch {
      this.items.set([]);
      this.hasMore.set(false);
    } finally {
      this.loading.set(false);
    }
  }

  private async loadMine(id: number): Promise<void> {
    try {
      const r = await this.api.mine(id);
      if (id === this.versionId()) {
        this.mine.set(r);
        this.resetForm(r);
      }
    } catch {
      /* sem a minha: fica o formulário vazio */
    }
  }

  private resetForm(r: Review | null): void {
    this.scores.set({ ...(r?.scores ?? {}) });
    this.text.set(r?.text ?? '');
    this.owned.set(r?.owned ?? false);
    this.problem.set(null);
  }
}
