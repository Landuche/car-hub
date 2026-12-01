import { ok } from '../../shared/resource';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { CatalogApi } from '../../core/api/catalog.api';
import { BodyType, Fuel, Page, SearchFilter, SearchOrder, VersionSummary } from '../../core/api/catalog.models';
import { BODY_LABEL, FUEL_LABEL } from '../../shared/labels';
import { FeaturedCompare } from './featured-compare';
import { HeroSpotlight } from './hero-spotlight';
import { SearchMemory } from './search-memory';
import { VersionCard } from './version-card';

const BODIES = Object.keys(BODY_LABEL) as BodyType[];
const FUELS = Object.keys(FUEL_LABEL) as Fuel[];
const PAGE_SIZE = 12;
const ORDERS: { key: SearchOrder | null; label: string }[] = [
  { key: null, label: 'Mais relevantes' },
  { key: 'popular', label: 'Mais vistos de sempre' },
  { key: 'newest', label: 'Mais novos' },
  { key: 'oldest', label: 'Mais antigos' },
];

/**
 * Início / busca. Os filtros moram na URL (?q=&brand=&body=...), então
 * qualquer busca é compartilhável e o botão voltar funciona.
 */
@Component({
  selector: 'app-search-page',
  imports: [VersionCard, FeaturedCompare, HeroSpotlight, NgTemplateOutlet],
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
  protected readonly orders = ORDERS;

  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });

  /** Filtro efetivo, derivado da URL. */
  protected readonly filter = computed<SearchFilter>(() => {
    const p = this.params();
    const int = (k: string) => (p.get(k) && !isNaN(+p.get(k)!) ? +p.get(k)! : null);
    return {
      q: p.get('q') ?? '',
      order: ORDERS.some((o) => o.key && o.key === p.get('order')) ? (p.get('order') as SearchOrder) : null,
      brand: int('brand'),
      model: int('model'),
      body: (BODIES as string[]).includes(p.get('body') ?? '') ? (p.get('body') as BodyType) : null,
      fuel: (FUELS as string[]).includes(p.get('fuel') ?? '') ? (p.get('fuel') as Fuel) : null,
      yearFrom: int('yearFrom'),
      yearTo: int('yearTo'),
    };
  });

  /** Identifica o filtro (sem página): mudou → a lista recomeça. */
  private readonly filterKey = computed(() => JSON.stringify(this.filter()));

  // ---- rolagem infinita -----------------------------------------------------
  private readonly memory = inject(SearchMemory);
  /** Volta pelo botão voltar com o mesmo filtro: retoma lista e posição (link novo começa do zero). */
  private readonly restored = this.router.getCurrentNavigation()?.trigger === 'popstate'
    ? this.memory.take(this.filterKey())
    : (this.memory.take(''), null);
  /** Enquanto true, a lista vem da memória e nada é buscado. */
  private readonly usingRestore = signal(!!this.restored);

  /** Página a buscar agora; volta a 0 quando o filtro muda. */
  private readonly pageIndex = linkedSignal<string, number>({
    source: this.filterKey,
    computation: (_key, prev) => (prev === undefined && this.restored ? this.restored.page : 0),
  });

  protected readonly results = this.api.search(() => {
    // Lista restaurada: não refaz as páginas que já estão na memória.
    if (this.usingRestore()) return undefined;
    return { ...this.filter(), page: this.pageIndex(), size: PAGE_SIZE };
  });

  /** Tudo o que já foi carregado para o filtro atual, sem repetir. */
  protected readonly items = linkedSignal<{ key: string; page: Page<VersionSummary> | undefined }, VersionSummary[]>({
    source: () => ({ key: this.filterKey(), page: ok(this.results) }),
    computation: ({ key, page }, prev) => {
      if (!page) {
        if (prev === undefined) return this.restored?.key === key ? this.restored.items : [];
        // Carregando outro filtro: mantém a lista anterior (esmaecida) até chegar a nova.
        return prev.value;
      }
      if (page.page.number === 0) return page.content;
      const seen = new Set((prev?.value ?? []).map((v) => v.id));
      return [...(prev?.value ?? []), ...page.content.filter((v) => !seen.has(v.id))];
    },
  });

  /** Totais da última resposta (ou da memória). */
  // Guardam o último valor conhecido: enquanto uma página carrega (ou ao sair), value() fica vazio.
  protected readonly total = linkedSignal<number | undefined, number | null>({
    source: () => ok(this.results)?.page.totalElements,
    computation: (v, prev) => v ?? prev?.value ?? this.restored?.total ?? null,
  });
  private readonly totalPages = linkedSignal<number | undefined, number>({
    source: () => ok(this.results)?.page.totalPages,
    computation: (v, prev) => v ?? prev?.value ?? this.restored?.totalPages ?? 0,
  });
  protected readonly hasMore = computed(() => this.pageIndex() + 1 < this.totalPages());
  protected readonly loadingMore = computed(() => this.results.isLoading() && this.pageIndex() > 0);
  /** Primeira página do filtro ainda chegando (mostra esqueletos ou esmaece a lista antiga). */
  protected readonly loadingFirst = computed(() => this.results.isLoading() && this.pageIndex() === 0);

  private readonly sentinel = viewChild<ElementRef<HTMLElement>>('sentinel');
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
    () => this.focused() && this.debounced().trim().length >= 2 && (ok(this.suggestions)?.content.length ?? 0) > 0,
  );

  constructor() {
    effect((onCleanup) => {
      const t = this.text();
      const id = setTimeout(() => this.debounced.set(t), 160);
      onCleanup(() => clearTimeout(id));
    });

    // Sentinela no fim da lista: chegou perto → pede a próxima página.
    // Recria o observador a cada página: se o fim ainda estiver visível, ele já dispara de novo.
    effect((onCleanup) => {
      this.items().length;
      const el = this.sentinel()?.nativeElement;
      if (!el || typeof IntersectionObserver === 'undefined') return;
      const io = new IntersectionObserver(([e]) => e.isIntersecting && this.loadMore(), { rootMargin: '800px 0px' });
      io.observe(el);
      onCleanup(() => io.disconnect());
    });

    // A posição de rolagem no "voltar" é restaurada pelo router (withInMemoryScrolling 'enabled');
    // aqui basta a lista já estar inteira na tela quando ele rolar.

    // Saindo da página: guarda lista e posição para o botão voltar.
    inject(DestroyRef).onDestroy(() => {
      this.memory.save({
        key: this.filterKey(),
        items: this.items(),
        page: this.pageIndex(),
        total: this.total() ?? 0,
        totalPages: this.totalPages(),
      });
    });
  }

  protected loadMore(): void {
    if (this.hasMore() && !this.results.isLoading()) {
      this.usingRestore.set(false);
      this.pageIndex.update((n) => n + 1);
    }
  }

  protected onKey(ev: KeyboardEvent): void {
    const items = ok(this.suggestions)?.content ?? [];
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
    this.usingRestore.set(false);
    this.router.navigate([], {
      queryParams: { ...patch, page: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected toggleBody(b: BodyType): void {
    this.set({ body: this.filter().body === b ? null : b });
  }

  protected clear(): void {
    this.usingRestore.set(false);
    this.text.set('');
    this.router.navigate([], { queryParams: {}, replaceUrl: true });
  }

  protected value(ev: Event): string {
    return (ev.target as HTMLInputElement | HTMLSelectElement).value;
  }

  /** Vitrine, atalhos e destaque: o backend escolhe pelas visitas (/api/home). */
  protected readonly home = this.api.home();
  protected readonly quickModels = computed(() => ok(this.home)?.models ?? []);
  protected readonly spotlight = computed(() => ok(this.home)?.spotlight ?? []);
  protected readonly featured = computed(() => ok(this.home)?.featured ?? []);

  protected readonly skeletons = Array.from({ length: 6 }, (_, i) => i);
}
