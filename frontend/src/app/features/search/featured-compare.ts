import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BodyType, VersionSummary } from '../../core/api/catalog.models';
import { money, smartNum } from '../../shared/format';
import { BODY_LABEL } from '../../shared/labels';
import { CarArt } from '../../shared/ui/car-art';

interface Duel {
  label: string;
  unit: string;
  values: (number | null)[];
  text: (string | null)[];
  /** Índice do melhor (null = empate ou faltando dado). */
  winner: number | null;
}

/**
 * "Comparativo em destaque" da home: 2 ou 3 carros frente a frente em 4 números,
 * com link para o comparativo completo. Quem escolhe os carros é o backend (/api/home).
 */
@Component({
  selector: 'app-featured-compare',
  imports: [RouterLink, CarArt],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (pick(); as p) {
      <section class="card overflow-hidden" aria-labelledby="featured-title">
        <div class="flex flex-wrap items-end justify-between gap-3 px-5 pt-5 sm:px-6 sm:pt-6">
          <div>
            <p class="kicker">Em destaque@if (p.body) { · {{ bodyLabel[p.body] }} }</p>
            <h2 id="featured-title" class="display mt-2 text-3xl sm:text-4xl">
              @for (c of p.cars; track c.id; let last = $last) {
                {{ c.model }}@if (!last) {<span class="mx-2 text-accent">×</span>}
              }
            </h2>
          </div>
          <a routerLink="/comparar" [queryParams]="{ v: ids() }" class="btn-primary h-9 px-4 text-sm">
            Ver comparativo completo
            <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          </a>
        </div>

        <div class="mt-5 grid gap-px bg-line" [style.grid-template-columns]="'repeat(' + p.cars.length + ', minmax(0, 1fr))'">
          @for (c of p.cars; track c.id) {
            <a [routerLink]="['/versoes', c.id]" class="group bg-surface">
              <app-car-art class="aspect-[16/10] transition duration-500 group-hover:brightness-105" [photoUrl]="c.photoUrl"
                           [thumbUrl]="c.thumbUrl" sizes="(min-width: 640px) min(33vw, 23rem), 50vw"
                           [label]="c.brand + ' ' + c.model + ' ' + c.name" [bodyType]="c.bodyType" />
              <div class="px-3 py-2.5 sm:px-4">
                <p class="truncate text-[11px] font-medium tracking-wider text-ink-3 uppercase">{{ c.brand }} · {{ c.year }}</p>
                <p class="truncate text-sm font-semibold group-hover:text-accent">{{ c.model }} <span class="font-normal text-ink-2">{{ c.name }}</span></p>
              </div>
            </a>
          }
        </div>

        <dl class="divide-y divide-line border-t border-line">
          @for (d of p.duels; track d.label) {
            <div class="grid items-center gap-px" [style.grid-template-columns]="'repeat(' + p.cars.length + ', minmax(0, 1fr))'">
              @for (t of d.text; track $index; let i = $index) {
                <div class="px-3 py-2.5 sm:px-4">
                  @if (i === 0) { <dt class="kicker mb-0.5">{{ d.label }}</dt> } @else { <div class="mb-0.5 h-[15px]" aria-hidden="true"></div> }
                  <dd class="num text-sm" [class.font-semibold]="d.winner === i" [class.text-best]="d.winner === i"
                      [class.text-ink-3]="t === null">
                    {{ t ?? '—' }}@if (t !== null && d.unit) {<span class="ml-1 text-xs font-normal text-ink-3">{{ d.unit }}</span>}
                    @if (d.winner === i) { <span class="sr-only">(melhor)</span> }
                  </dd>
                </div>
              }
            </div>
          }
        </dl>
      </section>
    }
  `,
})
export class FeaturedCompare {
  /** Os carros já escolhidos pelo backend (/api/home): o par mais comparado ou o mesmo segmento. */
  readonly cars = input.required<VersionSummary[]>();

  protected readonly bodyLabel = BODY_LABEL;

  protected readonly pick = computed(() => {
    const cars = this.cars();
    if (cars.length < 2) return null;
    // Rótulo da carroceria só quando todos são da mesma
    const body: BodyType | null = cars.every((c) => c.bodyType === cars[0].bodyType) ? cars[0].bodyType : null;
    return { body, cars, duels: duels(cars) };
  });

  protected readonly ids = computed(() => this.pick()?.cars.map((c) => c.id).join(',') ?? '');
}

function duels(cars: VersionSummary[]): Duel[] {
  const make = (label: string, unit: string, values: (number | null)[], lowerIsBetter: boolean,
                fmt: (n: number) => string = smartNum): Duel => {
    const present = values.filter((x): x is number => x !== null);
    const target = lowerIsBetter ? Math.min(...present) : Math.max(...present);
    const hits = values.filter((x) => x === target).length;
    const winner = present.length >= 2 && hits === 1 ? values.indexOf(target) : null;
    return { label, unit, values, winner, text: values.map((x) => (x === null ? null : fmt(x))) };
  };
  return [
    make('Potência', 'cv', cars.map((c) => c.powerCv), false),
    make('0–100 km/h', 's', cars.map((c) => c.accel0To100S), true),
    make('Consumo urbano', 'km/l', cars.map((c) => c.cityKmL), false),
    make('Preço FIPE', '', cars.map((c) => c.fipePriceCents), true, money),
  ];
}
