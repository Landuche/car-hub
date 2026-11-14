import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { BodyType, StandingMetric } from '../../core/api/catalog.models';
import { smartNum } from '../format';

const VERB: Record<StandingMetric['key'], string> = {
  power: 'Mais potente que',
  torque: 'Mais torque que',
  accel: 'Acelera mais rápido que',
  topSpeed: 'Mais veloz que',
  weightToPower: 'Menos peso por cavalo que',
  cityConsumption: 'Mais econômico na cidade que',
  trunk: 'Porta-malas maior que',
};

const BODY_PLURAL: Record<BodyType, string> = {
  SEDAN: 'sedãs',
  HATCH: 'hatches',
  SUV: 'SUVs',
  WAGON: 'peruas',
  COUPE: 'cupês',
  CONVERTIBLE: 'conversíveis',
  PICKUP: 'picapes',
};

/**
 * Uma linha "onde ele fica": todos os carros do escopo como pontos numa régua,
 * este em destaque. A régua sempre vai de pior (esquerda) para melhor (direita).
 */
@Component({
  selector: 'app-standing-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @let m = metric();
    <div class="flex items-baseline justify-between gap-4">
      <span class="text-sm text-ink-2">{{ label() }}</span>
      <span class="num text-lg font-semibold">
        {{ fmt(m.value) }}<span class="ml-1 text-xs font-normal text-ink-3">{{ unit() }}</span>
      </span>
    </div>

    <div class="relative mt-3 h-4" aria-hidden="true">
      <div class="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-surface-2"></div>
      <div class="absolute top-1/2 left-0 h-1 w-[var(--x)] -translate-y-1/2 rounded-full bg-gradient-to-r from-accent/10 to-accent
                  transition-[width] duration-700 ease-out starting:w-0" [style.--x]="pos(m.value)"></div>
      @for (x of others(); track $index) {
        <span class="absolute top-1/2 size-2 -translate-1/2 rounded-full bg-ink-3/45" [style.left]="pos(x)"></span>
      }
      <span class="absolute top-1/2 left-[var(--x)] size-4 -translate-1/2 rounded-full border-[3px] border-bg bg-accent shadow
                   transition-[left] duration-700 ease-out starting:left-0" [style.--x]="pos(m.value)"></span>
    </div>

    <div class="mt-2 flex items-center justify-between gap-3 text-xs">
      <span class="text-ink-2">{{ caption() }}</span>
      <span class="num shrink-0 text-ink-3">{{ fmt(worst()) }} → {{ fmt(best()) }}</span>
    </div>
  `,
})
export class StandingRow {
  readonly metric = input.required<StandingMetric>();
  readonly label = input.required<string>();
  readonly unit = input('');

  private readonly lowerIsBetter = computed(() => this.metric().direction === 'LOWER_IS_BETTER');
  private readonly min = computed(() => this.metric().values[0]);
  private readonly max = computed(() => this.metric().values[this.metric().values.length - 1]);

  protected readonly worst = computed(() => (this.lowerIsBetter() ? this.max() : this.min()));
  protected readonly best = computed(() => (this.lowerIsBetter() ? this.min() : this.max()));

  /** Os outros carros (tira uma ocorrência do valor deste). */
  protected readonly others = computed(() => {
    const m = this.metric();
    const i = m.values.indexOf(m.value);
    return m.values.filter((_, j) => j !== i);
  });

  protected readonly caption = computed(() => {
    const m = this.metric();
    const others = m.values.length - 1;
    const scope = m.scope ? BODY_PLURAL[m.scope] : 'carros do catálogo';
    if (m.beaten === others) return `O melhor entre ${m.values.length} ${scope}`;
    if (m.beaten === 0) return `Atrás dos outros ${others} ${scope}`;
    return `${VERB[m.key]} ${m.beaten} de ${others} ${scope}`;
  });

  /** Posição na régua (0% = pior, 100% = melhor), com uma margem para o ponto não cortar. */
  protected pos(x: number): string {
    const span = this.max() - this.min();
    let t = span === 0 ? 0.5 : (x - this.min()) / span;
    if (this.lowerIsBetter()) t = 1 - t;
    return `${(4 + t * 92).toFixed(2)}%`;
  }

  protected fmt(x: number): string {
    return smartNum(x);
  }
}
