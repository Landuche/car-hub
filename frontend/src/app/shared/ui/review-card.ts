import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Review } from '../../core/api/reviews.api';
import { Avatar } from './avatar';

/** Cor da nota: 8–10 verde, 5–7 amarelo, 0–4 vermelho. */
export function scoreTone(score: number): 'best' | 'mid' | 'worst' {
  return score >= 8 ? 'best' : score >= 5 ? 'mid' : 'worst';
}

/** Uma avaliação: autor (ou a versão, no perfil), nota, selo "tem/teve" e texto. */
@Component({
  selector: 'app-review-card',
  imports: [RouterLink, Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = review();
    <article class="flex gap-4 py-5">
      <div class="grid size-12 shrink-0 place-items-center rounded-xl font-display text-xl font-bold [font-stretch:112%]"
           [class.bg-best-soft]="tone() === 'best'" [class.bg-mid-soft]="tone() === 'mid'" [class.bg-worst-soft]="tone() === 'worst'"
           [attr.aria-label]="'Nota ' + r.score + ' de 10'">
        {{ r.score }}
      </div>
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          @if (showVersion()) {
            <a [routerLink]="['/versoes', r.version.id]" class="font-semibold hover:text-accent">
              {{ r.version.brand }} {{ r.version.model }} <span class="font-normal text-ink-2">{{ r.version.name }} {{ r.version.year }}</span>
            </a>
          } @else {
            <a [routerLink]="['/u', r.author.slug]" class="flex items-center gap-2 font-semibold hover:text-accent">
              <app-avatar class="size-6" [size]="24" [name]="r.author.name" [photoUrl]="r.author.photoUrl" />
              {{ r.author.name }}
            </a>
          }
          @if (r.owned) {
            <span class="chip bg-accent-soft text-accent">tem/teve este carro</span>
          }
          <span class="text-xs text-ink-3">{{ date() }}@if (r.edited) { · editada }</span>
          @if (canModerate()) {
            <button type="button" class="ml-auto text-xs text-ink-3 hover:text-worst" (click)="moderate.emit(r)">Remover (admin)</button>
          }
        </div>
        <p class="mt-2 text-[15px] leading-relaxed whitespace-pre-line text-ink">{{ r.text }}</p>
      </div>
    </article>
  `,
})
export class ReviewCard {
  readonly review = input.required<Review>();
  /** No perfil mostra a versão avaliada em vez do autor. */
  readonly showVersion = input(false);
  readonly canModerate = input(false);
  readonly moderate = output<Review>();

  protected readonly tone = computed(() => scoreTone(this.review().score));
  protected readonly date = computed(() =>
    new Date(this.review().createdAt).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' }),
  );
}
