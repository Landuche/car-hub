import { ChangeDetectionStrategy, Component, computed, effect, inject, input, numberAttribute } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { CatalogApi } from '../../core/api/catalog.api';
import { CarArt } from '../../shared/ui/car-art';
import { BODY_LABEL, FUEL_LABEL, ORIGIN_LABEL, PROPULSION_LABEL } from '../../shared/labels';
import { money, num, smartNum } from '../../shared/format';
import { fillSheet } from '../catalog/sheet-schema';

/** Ficha da versão: cabeçalho, números-chave e seções recolhíveis. */
@Component({
  selector: 'app-version-page',
  imports: [RouterLink, CarArt],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './version-page.html',
})
export class VersionPage {
  /** Vem da rota (:id) via withComponentInputBinding. */
  readonly id = input.required({ transform: numberAttribute });

  private readonly api = inject(CatalogApi);
  private readonly title = inject(Title);

  protected readonly version = this.api.version(() => (Number.isFinite(this.id()) ? this.id() : undefined));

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

  protected readonly body = BODY_LABEL;
  protected readonly fuel = FUEL_LABEL;
  protected readonly origin = ORIGIN_LABEL;
  protected readonly propulsion = PROPULSION_LABEL;
  protected readonly money = money;
  protected readonly num = num;

  constructor() {
    effect(() => {
      const v = this.version.value();
      if (v) this.title.setTitle(`${v.brand.name} ${v.model.name} ${v.name} ${v.year} — CarHub`);
    });
  }
}
