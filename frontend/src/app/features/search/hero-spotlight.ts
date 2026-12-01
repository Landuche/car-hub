import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { VersionSummary } from '../../core/api/catalog.models';
import { money, smartNum } from '../../shared/format';
import { FUEL_LABEL } from '../../shared/labels';
import { CarArt } from '../../shared/ui/car-art';

/**
 * Card do topo da home: um carro de verdade do catálogo, com foto e quatro
 * números, trocando no "Outro carro". Mostra o produto em vez de descrever.
 */
@Component({
  selector: 'app-hero-spotlight',
  imports: [RouterLink, CarArt],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (car(); as c) {
      <div class="relative">
        <!-- Cartas "atrás", só para dar profundidade -->
        <div aria-hidden="true" class="absolute inset-0 translate-x-3 translate-y-3 rotate-3 rounded-3xl border border-line bg-surface-2"></div>
        <div aria-hidden="true" class="absolute inset-0 translate-x-1.5 translate-y-1.5 rotate-[1.5deg] rounded-3xl border border-line bg-surface"></div>

        @for (k of [c.id]; track k) {
          <article class="card relative overflow-hidden rounded-3xl shadow-xl transition duration-500 starting:translate-y-2 starting:opacity-0">
            <a [routerLink]="['/versoes', c.id]" class="group block">
              <div class="relative">
                <app-car-art class="aspect-[16/10]" [photoUrl]="c.photoUrl" [thumbUrl]="c.thumbUrl" sizes="(min-width: 1024px) 28rem, 100vw"
                             [label]="c.brand + ' ' + c.model + ' ' + c.name" [bodyType]="c.bodyType" />
                <div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-5 pt-14 pb-4 text-white">
                  <p class="text-[11px] font-medium tracking-wider uppercase opacity-80">{{ c.brand }} · {{ c.year }} · {{ fuel[c.fuel] }}</p>
                  <p class="mt-0.5 text-lg leading-snug font-semibold">
                    {{ c.model }} <span class="font-normal opacity-85">{{ c.name }}</span>
                  </p>
                </div>
              </div>
            </a>

            <dl class="grid grid-cols-2 gap-px bg-line">
              @for (s of stats(); track s.label) {
                <div class="bg-surface px-5 py-3.5">
                  <dt class="text-[11px] text-ink-3">{{ s.label }}</dt>
                  <dd class="num mt-0.5 text-xl font-semibold" [class.text-ink-3]="s.value === null">
                    {{ s.value ?? '—' }}@if (s.value !== null && s.unit) {<span class="ml-1 text-xs font-normal text-ink-3">{{ s.unit }}</span>}
                  </dd>
                </div>
              }
            </dl>

            <div class="flex items-center justify-between gap-2 border-t border-line px-3 py-2.5">
              <a [routerLink]="['/versoes', c.id]" class="btn-ghost h-8 px-3 text-sm">
                Ver ficha completa
                <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              </a>
              @if (pool().length > 1) {
                <button type="button" class="btn-ghost h-8 px-3 text-sm text-ink-2" (click)="next()">
                  <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                    <path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5" />
                  </svg>
                  Outro carro
                </button>
              }
            </div>
          </article>
        }
      </div>
    }
  `,
})
export class HeroSpotlight {
  readonly versions = input.required<VersionSummary[]>();

  /** Só carros com foto e alguma ficha: um card vazio não vende nada. */
  protected readonly pool = computed(() => this.versions().filter((v) => v.photoUrl && v.powerCv !== null));

  /** Começa num carro aleatório a cada visita. */
  private readonly index = signal(Math.floor(Math.random() * 1000));
  protected readonly car = computed(() => {
    const p = this.pool();
    return p.length ? p[this.index() % p.length] : null;
  });

  protected readonly stats = computed(() => {
    const c = this.car()!;
    const f = (x: number | null) => (x === null ? null : smartNum(x));
    return [
      { label: 'Potência', value: f(c.powerCv), unit: 'cv' },
      { label: '0–100 km/h', value: f(c.accel0To100S), unit: 's' },
      { label: 'Consumo urbano', value: f(c.cityKmL), unit: 'km/l' },
      { label: 'Preço FIPE', value: c.fipePriceCents === null ? null : money(c.fipePriceCents), unit: '' },
    ];
  });

  protected readonly fuel = FUEL_LABEL;

  protected next(): void {
    this.index.update((i) => i + 1);
  }
}
