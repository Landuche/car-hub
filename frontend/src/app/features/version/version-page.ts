import { ok } from '../../shared/resource';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, linkedSignal, numberAttribute, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { CatalogApi } from '../../core/api/catalog.api';
import { GarageApi } from '../../core/api/garage.api';
import { AdminApi } from '../../core/admin/admin.api';
import { Lightbox, LightboxItem } from '../../shared/ui/lightbox';
import { ANGLE_LABEL } from '../../shared/labels';
import { AuthService } from '../../core/auth/auth.service';
import { Notice } from '../../core/notice';
import { CarArt } from '../../shared/ui/car-art';
import { BODY_LABEL, FUEL_LABEL, ORIGIN_LABEL } from '../../shared/labels';
import { money, monthLabel, num, pct } from '../../shared/format';
import { FipeChart } from '../../shared/ui/fipe-chart';
import { CountUp } from '../../shared/ui/count-up';
import { StandingRow } from '../../shared/ui/standing-row';
import { ReviewsSection } from './reviews-section';
import { StandingMetric } from '../../core/api/catalog.models';
import { fillSheet } from '../catalog/sheet-schema';
import { METRIC_ROWS, EFFICIENCY_ROWS } from '../catalog/compare-schema';
import { CompareStore, versionLabel } from '../../core/compare.store';

/** Ficha da versão: cabeçalho, números-chave e seções recolhíveis. */
@Component({
  selector: 'app-version-page',
  imports: [RouterLink, CarArt, FipeChart, StandingRow, CountUp, ReviewsSection, Lightbox],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './version-page.html',
})
export class VersionPage {
  /** Vem da rota (:id) via withComponentInputBinding. */
  readonly id = input.required({ transform: numberAttribute });

  private readonly api = inject(CatalogApi);
  private readonly title = inject(Title);
  private readonly router = inject(Router);
  protected readonly compare = inject(CompareStore);

  protected readonly version = this.api.version(() => (Number.isFinite(this.id()) ? this.id() : undefined));
  protected readonly standing = this.api.standing(() => (Number.isFinite(this.id()) ? this.id() : undefined));

  /** Etiquetas do hero: ano, geração, carroceria, combustível, origem. */
  protected readonly tags = computed(() => {
    const v = ok(this.version);
    if (!v) return [];
    return [String(v.year), v.generation, BODY_LABEL[v.model.bodyType], FUEL_LABEL[v.fuel], v.origin ? ORIGIN_LABEL[v.origin] : null]
      .filter((t): t is string => !!t);
  });

  // ---- outras versões do mesmo modelo ----------------------------------------
  /** Todas as versões ativas do modelo (ano mais novo primeiro). */
  private readonly modelVersions = this.api.modelVersions(() => ok(this.version)?.model.id);
  protected readonly siblings = computed(() => ok(this.modelVersions) ?? []);

  /** Anos do modelo, do mais novo ao mais antigo. */
  protected readonly years = computed(() =>
    [...new Set(this.siblings().map((s) => s.year))].map((year) => ({ year })),
  );

  /** Versões do mesmo ano desta. */
  protected readonly sameYear = computed(() => {
    const y = ok(this.version)?.year;
    return this.siblings().filter((s) => s.year === y);
  });

  /** Troca o ano mantendo o nome da versão quando ela existe nesse ano (GTS 2024 → GTS 2023). */
  protected pickYear(raw: string): void {
    const year = +raw;
    const current = ok(this.version);
    const inYear = this.siblings().filter((s) => s.year === year);
    const same = inYear.find((s) => s.name.toLowerCase() === current?.name.toLowerCase());
    const target = same ?? inYear[0];
    if (target) this.go(target.id);
  }

  protected go(id: number): void {
    if (id && id !== this.id()) this.router.navigate(['/versoes', id]);
  }

  protected value(e: Event): string {
    return (e.target as HTMLSelectElement).value;
  }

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
  protected readonly fipe = this.api.fipeHistory(() => (ok(this.version)?.fipeCode ? this.id() : undefined));
  /** Sem lançar quando o recurso falha (ver shared/resource). */
  protected readonly fipeData = computed(() => ok(this.fipe));
  protected readonly standingData = computed(() => ok(this.standing));
  protected readonly fipeSeries = computed(() => {
    const h = ok(this.fipe);
    return h?.points.length ? [{ label: 'Preço FIPE', points: h.points }] : [];
  });

  protected readonly sections = computed(() => {
    const v = ok(this.version);
    return v ? fillSheet(v.sheet) : [];
  });

  protected readonly filledCount = computed(() => this.sections().reduce((n, s) => n + s.rows.length, 0));

  /** Números de destaque no topo da ficha. */
  protected readonly highlights = computed(() => {
    const s = ok(this.version)?.sheet;
    if (!s) return [];
    // Número cru + casas decimais "naturais" (10 → 0, 10,9 → 1), para a contagem animada.
    const val = (v: unknown) =>
      typeof v === 'number'
        ? { value: v, decimals: Number.isInteger(v) ? 0 : Math.round(v * 10) === v * 10 ? 1 : 2 }
        : { value: null, decimals: 0 };
    const bestOf = (label: string, gasoline: unknown, ethanol: unknown) => {
      const g = typeof gasoline === 'number' ? gasoline : null;
      const e = typeof ethanol === 'number' ? ethanol : null;
      if (e !== null && (g === null || e > g)) return { label: `${label} (etanol)`, ...val(e) };
      return { label, ...val(g) };
    };
    return [
      // flex: o maior número (normalmente o do etanol), avisando de qual combustível é
      { ...bestOf('Potência', s.engine['powerCv'], s.engine['powerCvEthanol']), unit: 'cv' },
      { ...bestOf('Torque', s.engine['torqueKgfm'], s.engine['torqueKgfmEthanol']), unit: 'kgfm' },
      { label: '0–100 km/h', ...val(s.performance['accel0To100S']), unit: 's' },
      { label: 'Vel. máxima', ...val(s.performance['topSpeedKmh']), unit: 'km/h' },
    ];
  });

  /** Métricas calculadas e autonomia que dá para mostrar (só as preenchidas). */
  protected readonly derived = computed(() => {
    const v = ok(this.version);
    if (!v) return [];
    return [...METRIC_ROWS, ...EFFICIENCY_ROWS.filter((r) => r.key.startsWith('range.'))]
      .map((row) => ({ row, cell: row.value(v) }))
      .filter((d) => d.cell !== null);
  });

  // ---- fotos -------------------------------------------------------------------
  protected readonly angleLabel = ANGLE_LABEL;
  /** Foto oficial mostrada no cabeçalho (índice em v.photos); volta para a capa ao trocar de versão. */
  protected readonly shown = linkedSignal<number | undefined, number>({ source: () => this.id(), computation: () => 0 });
  protected readonly shownIndex = computed(() => Math.min(this.shown(), Math.max(0, (ok(this.version)?.photos.length ?? 1) - 1)));
  protected readonly shownPhoto = computed(() => ok(this.version)?.photos[this.shownIndex()] ?? null);

  /** O visualizador mostra as oficiais ou as dos donos, conforme onde a pessoa clicou. */
  private readonly lightboxSource = signal<'official' | 'owners'>('official');
  protected readonly lightboxIndex = signal<number | null>(null);
  protected readonly lightboxItems = computed<LightboxItem[]>(() => {
    const v = ok(this.version);
    if (!v) return [];
    const name = `${v.brand.name} ${v.model.name} ${v.name} ${v.year}`;
    return this.lightboxSource() === 'official'
      ? v.photos.map((p) => ({ url: p.url, caption: `${name} · ${ANGLE_LABEL[p.angle]}` }))
      : v.ownerPhotos.map((p) => ({
          url: p.url,
          caption: `${name}${p.angle ? ' · ' + ANGLE_LABEL[p.angle] : ''} · foto de ${p.ownerName}`,
          link: ['/garagem', p.carId],
          linkLabel: 'ver na garagem',
        }));
  });

  protected openOfficial(i: number): void {
    this.lightboxSource.set('official');
    this.lightboxIndex.set(i);
  }

  protected openOwner(i: number): void {
    this.lightboxSource.set('owners');
    this.lightboxIndex.set(i);
  }

  /** Moderação: some da página da versão (continua na garagem da pessoa). */
  protected async hideOwnerPhoto(photoId: number): Promise<void> {
    try {
      await this.adminApi.hideOwnerPhoto(photoId, true);
      this.version.reload();
    } catch (e) {
      this.notice.error(e);
    }
  }

  // ---- garagem -----------------------------------------------------------------
  protected readonly auth = inject(AuthService);
  private readonly adminApi = inject(AdminApi);
  private readonly garage = inject(GarageApi);
  private readonly notice = inject(Notice);
  protected readonly addingToGarage = signal(false);

  /** Logado: põe na garagem e abre o carro para colocar fotos e a história. Senão, entrar e voltar. */
  protected async haveIt(): Promise<void> {
    const v = ok(this.version);
    if (!v) return;
    if (!this.auth.loggedIn()) {
      this.router.navigate(['/entrar'], { queryParams: { volta: this.router.url } });
      return;
    }
    this.addingToGarage.set(true);
    try {
      const car = await this.garage.add(v.id);
      this.router.navigate(['/garagem', car.id]);
    } catch (e) {
      this.notice.error(e); // ex.: garagem cheia
    } finally {
      this.addingToGarage.set(false);
    }
  }

  protected toggleCompare(): void {
    const v = ok(this.version);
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
      const v = ok(this.version);
      if (v) this.title.setTitle(`${v.brand.name} ${v.model.name} ${v.name} ${v.year} — CarHub`);
    });

    // Contador de visitas (interno): uma chamada por versão aberta; o servidor deduplica.
    effect(() => this.api.recordView(this.id()));
  }
}
