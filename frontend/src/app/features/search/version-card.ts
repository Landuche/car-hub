import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { VersionSummary } from '../../core/api/catalog.models';
import { CarArt } from '../../shared/ui/car-art';
import { BODY_LABEL, FUEL_LABEL } from '../../shared/labels';
import { money, num } from '../../shared/format';

@Component({
  selector: 'app-version-card',
  imports: [RouterLink, CarArt],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let v = version();
    <a [routerLink]="['/versoes', v.id]"
       class="card group flex h-full flex-col overflow-hidden transition duration-300 hover:-translate-y-0.5 hover:border-ink/15 hover:shadow-lg">
      <app-car-art class="aspect-[16/10]" [photoUrl]="v.photoUrl" [label]="v.brand + ' ' + v.model + ' ' + v.name"
                   [bodyType]="v.bodyType" />
      <div class="flex flex-1 flex-col gap-3 p-4">
        <div>
          <p class="text-xs font-medium uppercase tracking-wider text-ink-3">{{ v.brand }}</p>
          <h3 class="mt-0.5 text-[15px] leading-snug font-semibold text-ink">
            {{ v.model }} <span class="text-ink-2">{{ v.name }}</span>
          </h3>
        </div>
        <div class="flex flex-wrap gap-1.5">
          <span class="chip num">{{ v.year }}</span>
          @if (v.generation) { <span class="chip">{{ v.generation }}</span> }
          <span class="chip">{{ body[v.bodyType] }}</span>
          <span class="chip">{{ fuel[v.fuel] }}</span>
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
  protected readonly body = BODY_LABEL;
  protected readonly fuel = FUEL_LABEL;
  protected readonly money = money;
  protected readonly num = num;
}
