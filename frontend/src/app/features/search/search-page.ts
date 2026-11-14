import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { CatalogApi } from '../../core/api/catalog.api';
import { BodyType, Fuel, SearchFilter } from '../../core/api/catalog.models';
import { BODY_LABEL, FUEL_LABEL } from '../../shared/labels';
import { FeaturedCompare } from './featured-compare';
import { VersionCard } from './version-card';

const BODIES = Object.keys(BODY_LABEL) as BodyType[];
const FUELS = Object.keys(FUEL_LABEL) as Fuel[];

/**
 * Início / busca. Os filtros moram na URL (?q=&brand=&body=...), então
 * qualquer busca é compartilhável e o botão voltar funciona.
 */
@Component({
  selector: 'app-search-page',
  imports: [VersionCard, FeaturedCompare],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './search-page.html',
})
export class SearchPage {
  private readonly api = inject(CatalogApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly bodies = BODIES;
  protected readonly fuels = FUELS;
  protected readonly bodyLabel = BODY_LABEL;
  protected readonly fuelLabel = FUEL_LABEL;

  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });

  /** Filtro efetivo, derivado da URL. */
  protected readonly filter = computed<SearchFilter>(() => {
    const p = this.params();
    const int = (k: string) => (p.get(k) && !isNaN(+p.get(k)!) ? +p.get(k)! : null);
    return {
      q: p.get('q') ?? '',
      brand: int('brand'),
      model: int('model'),
      body: (BODIES as string[]).includes(p.get('body') ?? '') ? (p.get('body') as BodyType) : null,
      fuel: (FUELS as string[]).includes(p.get('fuel') ?? '') ? (p.get('fuel') as Fuel) : null,
      yearFrom: int('yearFrom'),
      yearTo: int('yearTo'),
      page: int('page') ?? 0,
      size: 12,
    };
  });

  protected readonly results = this.api.search(this.filter);
  protected readonly brands = this.api.brands();
  /** Modelos da marca escolhida (o select de modelo só aparece com marca). */
  protected readonly models = this.api.models(() => this.filter().brand ?? undefined);

  protected readonly hasFilters = computed(() => {
    const f = this.filter();
    return !!(f.q || f.brand || f.model || f.body || f.fuel || f.yearFrom || f.yearTo);
  });

  // ---- caixa de busca com sugestões --------------------------------------
  protected readonly text = signal(this.filter().q ?? '');
  protected readonly focused = signal(false);
  protected readonly active = signal(-1);
  private readonly debounced = signal('');

  protected readonly suggestions = this.api.search(() => {
    const q = this.debounced().trim();
    return q.length >= 2 ? { q, size: 6 } : undefined;
  });

  protected readonly showSuggestions = computed(
    () => this.focused() && this.debounced().trim().length >= 2 && (this.suggestions.value()?.content.length ?? 0) > 0,
  );

  constructor() {
    effect((onCleanup) => {
      const t = this.text();
      const id = setTimeout(() => this.debounced.set(t), 160);
      onCleanup(() => clearTimeout(id));
    });
  }

  protected onKey(ev: KeyboardEvent): void {
    const items = this.suggestions.value()?.content ?? [];
    if (ev.key === 'ArrowDown' && items.length) {
      ev.preventDefault();
      this.active.update((i) => (i + 1) % items.length);
    } else if (ev.key === 'ArrowUp' && items.length) {
      ev.preventDefault();
      this.active.update((i) => (i <= 0 ? items.length - 1 : i - 1));
    } else if (ev.key === 'Enter') {
      ev.preventDefault();
      const pick = this.showSuggestions() ? items[this.active()] : undefined;
      if (pick) {
        this.open(pick.id);
      } else {
        this.commit();
      }
    } else if (ev.key === 'Escape') {
      this.focused.set(false);
    }
  }

  protected commit(): void {
    this.focused.set(false);
    this.active.set(-1);
    this.set({ q: this.text().trim() || null });
  }

  protected open(id: number): void {
    this.router.navigate(['/versoes', id]);
  }

  protected blurSoon(): void {
    // deixa o clique na sugestão acontecer antes de fechar a lista
    setTimeout(() => this.focused.set(false), 120);
  }

  protected set(patch: Record<string, string | number | null>): void {
    this.router.navigate([], {
      queryParams: { ...patch, page: patch['page'] ?? null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected toggleBody(b: BodyType): void {
    this.set({ body: this.filter().body === b ? null : b });
  }

  protected clear(): void {
    this.text.set('');
    this.router.navigate([], { queryParams: {}, replaceUrl: true });
  }

  protected value(ev: Event): string {
    return (ev.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected readonly skeletons = Array.from({ length: 6 }, (_, i) => i);
}
