import { ChangeDetectionStrategy, Component, computed, effect, inject, input, numberAttribute } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { CatalogApi } from '../../core/api/catalog.api';
import { CarArt } from '../../shared/ui/car-art';
import { BODY_LABEL, FUEL_LABEL, ORIGIN_LABEL } from '../../shared/labels';
import { money, monthLabel, num, pct } from '../../shared/format';
import { FipeChart } from '../../shared/ui/fipe-chart';
import { CountUp } from '../../shared/ui/count-up';
import { StandingRow } from '../../shared/ui/standing-row';
import { StandingMetric } from '../../core/api/catalog.models';
import { fillSheet } from '../catalog/sheet-schema';
import { METRIC_ROWS, EFFICIENCY_ROWS } from '../catalog/compare-schema';
import { CompareStore, versionLabel } from '../../core/compare.store';

/** Ficha da versão: cabeçalho, números-chave e seções recolhíveis. */
@Component({
  selector: 'app-version-page',
  imports: [RouterLink, CarArt, FipeChart, StandingRow, CountUp],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './version-page.html',
})
export class VersionPage {
  /** Vem da rota (:id) via withComponentInputBinding. */
  readonly id = input.required({ transform: numberAttribute });

  private readonly api = inject(CatalogApi);
  private readonly title = inject(Title);
  protected readonly compare = inject(CompareStore);

  protected readonly version = this.api.version(() => (Number.isFinite(this.id()) ? this.id() : undefined));
  protected readonly standing = this.api.standing(() => (Number.isFinite(this.id()) ? this.id() : undefined));

  /** Etiquetas do hero: ano, geração, carroceria, combustível, origem. */
  protected readonly tags = computed(() => {
    const v = this.version.value();
    if (!v) return [];
    return [String(v.year), v.generation, BODY_LABEL[v.model.bodyType], FUEL_LABEL[v.fuel], v.origin ? ORIGIN_LABEL[v.origin] : null]
      .filter((t): t is string => !!t);
  });

  protected readonly emptySections = computed(() => this.sections().filter((s) => !s.rows.length).map((s) => s.section.title));

  protected readonly standingLabel: Record<StandingMetric['key'], { label: string; unit: string }> = {
    power: { label: 'Potência', unit: 'cv' },
    torque: { label: 'Torque', unit: 'kgfm' },
    accel: { label: '0–100 km/h', unit: 's' },
    topSpeed: { label: 'Velocidade máxima', unit: 'km/h' },
    weightToPower: { label: 'Peso / potência', unit: 'kg/cv' },
    cityConsumption: { label: 'Consumo urbano', unit: 'km/l' },
    trunk: { label: 'Porta-malas', unit: 'l' },
  };

  /** Histórico só quando há código FIPE (sem código não há o que buscar). */
  protected readonly fipe = this.api.fipeHistory(() => (this.version.value()?.fipeCode ? this.id() : undefined));
  protected readonly fipeSeries = computed(() => {
    const h = this.fipe.value();
    return h?.points.length ? [{ label: 'Preço FIPE', points: h.points }] : [];
  });

  protected readonly sections = computed(() => {
    const v = this.version.value();
    return v ? fillSheet(v.sheet) : [];
  });

  protected readonly filledCount = computed(() => this.sections().reduce((n, s) => n + s.rows.length, 0));

  /** Números de destaque no topo da ficha. */
  protected readonly highlights = computed(() => {
    const s = this.version.value()?.sheet;
    if (!s) return [];
    // Número cru + casas decimais "naturais" (10 → 0, 10,9 → 1), para a contagem animada.
    const val = (v: unknown) =>
      typeof v === 'number'
        ? { value: v, decimals: Number.isInteger(v) ? 0 : Math.round(v * 10) === v * 10 ? 1 : 2 }
        : { value: null, decimals: 0 };
    return [
      { label: 'Potência', ...val(s.engine['powerCv']), unit: 'cv' },
      { label: 'Torque', ...val(s.engine['torqueKgfm']), unit: 'kgfm' },
      { label: '0–100 km/h', ...val(s.performance['accel0To100S']), unit: 's' },
      { label: 'Vel. máxima', ...val(s.performance['topSpeedKmh']), unit: 'km/h' },
    ];
  });

  /** Métricas calculadas e autonomia que dá para mostrar (só as preenchidas). */
  protected readonly derived = computed(() => {
    const v = this.version.value();
    if (!v) return [];
    return [...METRIC_ROWS, ...EFFICIENCY_ROWS.filter((r) => r.key.startsWith('range.'))]
      .map((row) => ({ row, cell: row.value(v) }))
      .filter((d) => d.cell !== null);
  });

  protected toggleCompare(): void {
    const v = this.version.value();
    if (v) this.compare.toggle({ id: v.id, label: versionLabel(v) });
  }

  protected readonly body = BODY_LABEL;
  protected readonly fuel = FUEL_LABEL;
  protected readonly origin = ORIGIN_LABEL;
  protected readonly money = money;
  protected readonly num = num;
  protected readonly pct = pct;
  protected readonly monthLabel = monthLabel;

  constructor() {
    effect(() => {
      const v = this.version.value();
      if (v) this.title.setTitle(`${v.brand.name} ${v.model.name} ${v.name} ${v.year} — CarHub`);
    });
  }
}
