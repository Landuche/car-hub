import { ok } from '../../shared/resource';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiProblem, toProblem } from '../../core/api/problem';
import { REVIEW_MAX, REVIEW_MIN, Review, ReviewsApi } from '../../core/api/reviews.api';
import { AuthService } from '../../core/auth/auth.service';
import { num } from '../../shared/format';
import { ReviewCard, scoreTone } from '../../shared/ui/review-card';

const PAGE = 10;

/** Opinião dos donos na ficha: resumo com distribuição, a avaliação de quem está logado e a lista. */
@Component({
  selector: 'app-reviews-section',
  imports: [RouterLink, ReviewCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-12">
      <!-- Resumo -->
      <div>
        @if (summary.hasValue() ? summary.value() : null; as s) {
          @if (s.count) {
            <p class="display text-6xl">{{ fmt(s.average!) }}<span class="font-sans text-xl font-medium tracking-normal text-ink-3">/10</span></p>
            <p class="mt-1 text-sm text-ink-2">{{ s.count }} {{ s.count === 1 ? 'avaliação' : 'avaliações' }}</p>
            <ul class="mt-5 space-y-1.5" aria-label="Distribuição das notas">
              @for (row of bands(); track row.label) {
                <li class="flex items-center gap-2 text-xs">
                  <span class="num w-10 shrink-0 text-ink-3">{{ row.label }}</span>
                  <span class="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
                    <span class="block h-full rounded-full" [style.width.%]="row.pct"
                          [class.bg-best]="row.tone === 'best'" [class.bg-mid]="row.tone === 'mid'" [class.bg-worst]="row.tone === 'worst'"></span>
                  </span>
                  <span class="num w-6 shrink-0 text-right text-ink-3">{{ row.count }}</span>
                </li>
              }
            </ul>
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
              <p class="text-sm text-ink-2">Conte como ele é no dia a dia.</p>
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
        } @else {
          <form class="card p-5" (submit)="$event.preventDefault(); save()" aria-labelledby="my-review-title">
            <p id="my-review-title" class="kicker">{{ mine() ? 'Editar avaliação' : 'Sua avaliação' }}</p>

            <fieldset class="mt-3">
              <legend class="mb-2 text-sm text-ink-2">Nota de 0 a 10</legend>
              <div class="grid grid-cols-11 gap-1" role="radiogroup">
                @for (n of scores; track n) {
                  <button type="button" role="radio" [attr.aria-checked]="score() === n"
                          class="num h-10 rounded-lg border text-sm font-semibold transition"
                          [class]="score() === n ? toneClass(n) : 'border-line bg-surface text-ink-2 hover:border-ink/30 hover:text-ink'"
                          (click)="score.set(n)">{{ n }}</button>
                }
              </div>
              @if (fields()['score']; as e) { <p class="mt-1 text-xs text-worst">{{ e }}</p> }
            </fieldset>

            <label class="mt-4 block">
              <span class="mb-1 flex justify-between text-sm text-ink-2">
                Como ele é no dia a dia?
                <span class="num text-xs" [class.text-worst]="tooLong()" [class.text-ink-3]="!tooLong()">
                  {{ length() }}/{{ max }}@if (length() < min) { · mínimo {{ min }} }
                </span>
              </span>
              <textarea class="field h-auto min-h-32 py-2.5 leading-relaxed" rows="5" [value]="text()"
                        placeholder="Consumo de verdade, manutenção, conforto, o que surpreendeu, o que decepcionou…"
                        (input)="text.set(val($event))"></textarea>
              @if (fields()['text']; as e) { <span class="mt-1 block text-xs text-worst">{{ e }}</span> }
            </label>

            <label class="mt-3 flex cursor-pointer items-center gap-2.5 text-sm select-none">
              <input type="checkbox" class="size-4 accent-[var(--accent)]" [checked]="owned()" (change)="owned.set(!owned())" />
              Tenho ou já tive este carro
            </label>

            @if (problem(); as p) {
              @if (!fields()['score'] && !fields()['text']) { <p class="mt-3 text-sm text-worst">{{ p.detail }}</p> }
            }

            <div class="mt-4 flex items-center gap-2">
              <button type="submit" class="btn-primary h-10 px-5 disabled:opacity-50" [disabled]="busy() || !canSave()">
                {{ busy() ? 'Publicando…' : mine() ? 'Salvar alterações' : 'Publicar avaliação' }}
              </button>
              @if (mine()) {
                <button type="button" class="btn-ghost h-10 px-4" (click)="editing.set(false)">Cancelar</button>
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

  protected readonly summary = this.api.summary(() => this.versionId());
  protected readonly scores = Array.from({ length: 11 }, (_, i) => i);
  protected readonly min = REVIEW_MIN;
  protected readonly max = REVIEW_MAX;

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
  protected readonly score = signal<number | null>(null);
  protected readonly text = signal('');
  protected readonly owned = signal(false);
  protected readonly busy = signal(false);
  protected readonly confirmDelete = signal(false);
  protected readonly problem = signal<ApiProblem | null>(null);
  protected readonly fields = computed(() => this.problem()?.fields ?? {});

  protected readonly length = computed(() => this.text().trim().length);
  protected readonly tooLong = computed(() => this.length() > REVIEW_MAX);
  protected readonly canSave = computed(
    () => this.score() !== null && this.length() >= REVIEW_MIN && !this.tooLong(),
  );

  /** Faixas da distribuição, de cima (melhores) para baixo. */
  protected readonly bands = computed(() => {
    const d = ok(this.summary)?.distribution ?? [];
    const total = d.reduce((a, b) => a + b, 0) || 1;
    const sum = (from: number, to: number) => d.slice(from, to + 1).reduce((a, b) => a + b, 0);
    return [
      { label: '9–10', count: sum(9, 10), tone: 'best' },
      { label: '7–8', count: sum(7, 8), tone: 'best' },
      { label: '5–6', count: sum(5, 6), tone: 'mid' },
      { label: '3–4', count: sum(3, 4), tone: 'worst' },
      { label: '0–2', count: sum(0, 2), tone: 'worst' },
    ].map((b) => ({ ...b, pct: (b.count / total) * 100 }));
  });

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

  protected startEdit(r: Review): void {
    this.resetForm(r);
    this.editing.set(true);
  }

  protected async save(): Promise<void> {
    if (!this.canSave()) return;
    this.busy.set(true);
    this.problem.set(null);
    try {
      const saved = await this.api.save(this.versionId(), this.score()!, this.text().trim(), this.owned());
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
    try {
      await this.api.remove(this.versionId());
      this.mine.set(null);
      this.resetForm(null);
      this.afterChange();
    } finally {
      this.busy.set(false);
      this.confirmDelete.set(false);
    }
  }

  protected async moderate(r: Review): Promise<void> {
    await this.api.moderate(r.id);
    if (this.mine()?.id === r.id) this.mine.set(null);
    this.afterChange();
  }

  protected async loadMore(): Promise<void> {
    this.loading.set(true);
    try {
      const p = await this.api.page(this.versionId(), this.page + 1, PAGE);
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
    this.summary.reload();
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
    this.score.set(r?.score ?? null);
    this.text.set(r?.text ?? '');
    this.owned.set(r?.owned ?? false);
    this.problem.set(null);
  }
}
