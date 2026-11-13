import { ChangeDetectionStrategy, Component, computed, effect, inject, input, numberAttribute } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { CatalogApi } from '../../core/api/catalog.api';
import { CarArt } from '../../shared/ui/car-art';
import { BODY_LABEL, FUEL_LABEL, ORIGIN_LABEL } from '../../shared/labels';
import { money, monthLabel, num, pct, smartNum } from '../../shared/format';
import { FipeChart } from '../../shared/ui/fipe-chart';
import { fillSheet } from '../catalog/sheet-schema';
import { METRIC_ROWS, EFFICIENCY_ROWS } from '../catalog/compare-schema';
import { CompareStore, versionLabel } from '../../core/compare.store';

/** Ficha da versão: cabeçalho, números-chave e seções recolhíveis. */
@Component({
  selector: 'app-version-page',
  imports: [RouterLink, CarArt, FipeChart],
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
    const val = (v: unknown) => (typeof v === 'number' ? smartNum(v) : null);
    return [
      { label: 'Potência', value: val(s.engine['powerCv']), unit: 'cv' },
      { label: 'Torque', value: val(s.engine['torqueKgfm']), unit: 'kgfm' },
      { label: '0–100 km/h', value: val(s.performance['accel0To100S']), unit: 's' },
      { label: 'Vel. máxima', value: val(s.performance['topSpeedKmh']), unit: 'km/h' },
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
