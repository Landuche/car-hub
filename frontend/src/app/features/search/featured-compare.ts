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
 * "Comparativo em destaque" da home: até 3 carros da mesma carroceria,
 * frente a frente em 4 números, com link para o comparativo completo.
 * Escolhe sozinho a partir da página atual do catálogo (sem endpoint próprio).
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
            <p class="kicker">Em destaque · {{ bodyLabel[p.body] }}</p>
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
  readonly versions = input.required<VersionSummary[]>();

  protected readonly bodyLabel = BODY_LABEL;

  /** A carroceria com mais carros que têm foto e ficha; até 3 deles, mais novos primeiro. */
  protected readonly pick = computed(() => {
    const ok = this.versions().filter((v) => v.photoUrl && v.powerCv !== null);
    const groups = new Map<BodyType, VersionSummary[]>();
    for (const v of ok) groups.set(v.bodyType, [...(groups.get(v.bodyType) ?? []), v]);
    const best = [...groups.entries()].filter(([, g]) => g.length >= 2).sort((a, b) => b[1].length - a[1].length)[0];
    if (!best) return null;
    const cars = best[1].slice(0, 3);
    return { body: best[0], cars, duels: duels(cars) };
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
