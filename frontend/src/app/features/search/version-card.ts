import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { VersionSummary } from '../../core/api/catalog.models';
import { CarArt } from '../../shared/ui/car-art';
import { BODY_LABEL, FUEL_LABEL } from '../../shared/labels';
import { money, num, smartNum } from '../../shared/format';

@Component({
  selector: 'app-version-card',
  imports: [RouterLink, CarArt],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let v = version();
    <a [routerLink]="['/versoes', v.id]"
       class="card group flex h-full flex-col overflow-hidden transition duration-300 hover:-translate-y-0.5 hover:border-ink/15 hover:shadow-lg">
      <app-car-art class="aspect-[16/10]" [style.view-transition-name]="'car-' + v.id" [photoUrl]="v.photoUrl" [thumbUrl]="v.thumbUrl"
                   sizes="(min-width: 1024px) 23rem, (min-width: 640px) 50vw, 100vw" [label]="v.brand + ' ' + v.model + ' ' + v.name"
                   [bodyType]="v.bodyType" />
      <div class="flex flex-1 flex-col gap-3 p-4">
        <div>
          <p class="text-xs font-medium uppercase tracking-wider text-ink-3">{{ v.brand }}</p>
          <h3 class="mt-0.5 text-[15px] leading-snug font-semibold text-ink">
            {{ v.model }} <span class="text-ink-2">{{ v.name }}</span>
          </h3>
        </div>
        <!-- Chips; no hover viram os números de vitrine (quando a ficha tem) -->
        <div class="relative">
          <div class="flex flex-wrap gap-1.5 transition duration-300" [class.group-hover:opacity-0]="specs().length"
               [class.group-hover:-translate-y-1]="specs().length">
            <span class="chip num">{{ v.year }}</span>
            @if (v.generation) { <span class="chip">{{ v.generation }}</span> }
            <span class="chip">{{ body[v.bodyType] }}</span>
            <span class="chip">{{ fuel[v.fuel] }}</span>
          </div>
          @if (specs().length) {
            <dl class="pointer-events-none absolute inset-0 flex translate-y-1 items-center gap-4 opacity-0 transition duration-300
                       group-hover:translate-y-0 group-hover:opacity-100" aria-hidden="true">
              @for (sp of specs(); track sp.label) {
                <div class="flex items-baseline gap-1">
                  <dt class="sr-only">{{ sp.label }}</dt>
                  <dd class="num text-sm font-semibold">{{ sp.value }}</dd>
                  <span class="text-[11px] text-ink-3">{{ sp.unit }}</span>
                </div>
              }
            </dl>
          }
        </div>
        <div class="mt-auto flex items-end justify-between border-t border-line pt-3">
          <div>
            <p class="text-[11px] text-ink-3">FIPE</p>
            <p class="num text-sm font-semibold">{{ v.fipePriceCents !== null ? money(v.fipePriceCents) : '—' }}</p>
          </div>
          <div class="text-right">
            <p class="text-[11px] text-ink-3">Nota</p>
            @if (v.ratingAverage !== null) {
              <p class="num text-sm font-semibold">
                {{ num(v.ratingAverage, 1) }}<span class="text-ink-3">/10</span>
                <span class="text-xs font-normal text-ink-3">({{ v.ratingCount }})</span>
              </p>
            } @else {
              <p class="text-sm text-ink-3">sem avaliações</p>
            }
          </div>
        </div>
      </div>
    </a>
  `,
})
export class VersionCard {
  readonly version = input.required<VersionSummary>();

  /** Potência, 0–100 e consumo urbano, só os que existem. */
  protected readonly specs = computed(() => {
    const v = this.version();
    return [
      { label: 'Potência', value: v.powerCv, unit: 'cv' },
      { label: '0–100 km/h', value: v.accel0To100S, unit: 's' },
      { label: 'Consumo urbano', value: v.cityKmL, unit: 'km/l' },
    ]
      .filter((x) => x.value !== null)
      .map((x) => ({ ...x, value: smartNum(x.value!) }));
  });
  protected readonly body = BODY_LABEL;
  protected readonly fuel = FUEL_LABEL;
  protected readonly money = money;
  protected readonly num = num;
}
