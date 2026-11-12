import { ChangeDetectionStrategy, Component, OnInit, computed, effect, inject, input, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { CatalogApi } from '../../core/api/catalog.api';
import { Mark, VersionSummary } from '../../core/api/catalog.models';
import { CompareStore, MAX_COMPARE, versionLabel } from '../../core/compare.store';
import { money } from '../../shared/format';
import { CarArt } from '../../shared/ui/car-art';
import { fillComparison } from '../catalog/compare-schema';
import { VersionPicker } from './version-picker';

/** "3,1,x,3,7,9" → [3, 1, 7] (inteiros positivos, sem repetir, no máximo 3). */
export function parseIds(raw: string | null | undefined): number[] {
  const ids = (raw ?? '')
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);
  return [...new Set(ids)].slice(0, MAX_COMPARE);
}

const MARK_LABEL: Record<Mark, string> = { BEST: 'melhor', MID: 'intermediário', WORST: 'pior' };

/**
 * Comparativo lado a lado. A URL (?v=1,2,3) é a fonte da verdade: dá para
 * compartilhar e o voltar do navegador desfaz uma troca de carro.
 */
@Component({
  selector: 'app-compare-page',
  imports: [RouterLink, CarArt, VersionPicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './compare-page.html',
  host: { '(window:scroll)': 'onScroll()' },
})
export class ComparePage implements OnInit {
  /** Query param ?v= (withComponentInputBinding). */
  readonly v = input<string>();

  private readonly api = inject(CatalogApi);
  private readonly router = inject(Router);
  private readonly store = inject(CompareStore);
  private readonly title = inject(Title);

  protected readonly ids = computed(() => parseIds(this.v()));
  protected readonly comparison = this.api.compare(this.ids);
  protected readonly onlyDiff = signal(false);
  protected readonly copied = signal(false);
  /** Ao rolar, o cabeçalho dos carros perde a imagem para não ocupar meia tela. */
  protected readonly compact = signal(false);
  protected readonly max = MAX_COMPARE;

  protected readonly versions = computed(() => this.comparison.value()?.versions ?? []);

  protected readonly sections = computed(() => {
    const c = this.comparison.value();
    return c ? fillComparison(c.versions, c.marks, this.onlyDiff()) : [];
  });

  /** Coluna de rótulos + uma por carro + o espaço de "adicionar". */
  protected readonly columns = computed(() => {
    const n = this.versions().length + (this.versions().length < MAX_COMPARE ? 1 : 0);
    return `var(--label-col) repeat(${n}, minmax(11.5rem, 1fr))`;
  });

  /** Largura mínima: abaixo disso a tabela rola na horizontal (celular). */
  protected readonly minWidth = computed(() => {
    const n = this.versions().length + (this.versions().length < MAX_COMPARE ? 1 : 0);
    return `calc(var(--label-col) + ${n} * 12.25rem)`;
  });

  protected readonly markLabel = MARK_LABEL;
  protected readonly money = money;

  constructor() {
    // Mantém a bandeja do comparativo alinhada com o que está na tela.
    effect(() => {
      const c = this.comparison.value();
      if (!c) return;
      this.store.replace(c.versions.map((v) => ({ id: v.id, label: versionLabel(v) })));
      this.title.setTitle(`${c.versions.map(versionLabel).join(' × ')} — Comparativo CarHub`);
    });
  }

  ngOnInit(): void {
    // Sem ?v= na URL: retoma o que a pessoa já tinha escolhido.
    if (!this.ids().length && this.store.count()) {
      this.go(this.store.ids(), true);
    }
  }

  protected add(s: VersionSummary): void {
    this.go([...this.ids(), s.id]);
  }

  protected remove(id: number): void {
    this.store.remove(id);
    this.go(this.ids().filter((i) => i !== id));
  }

  protected clear(): void {
    this.store.clear();
    this.go([]);
  }

  protected async copyLink(): Promise<void> {
    try {
      await navigator.clipboard.writeText(location.href);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1800);
    } catch {
      /* sem permissão de clipboard: o link continua na barra de endereço */
    }
  }

  protected onScroll(): void {
    this.compact.set(window.scrollY > 240);
  }

  protected syncScroll(head: HTMLElement, body: HTMLElement): void {
    head.scrollLeft = body.scrollLeft;
  }

  private go(ids: number[], replaceUrl = false): void {
    this.router.navigate([], { queryParams: { v: ids.length ? ids.join(',') : null }, replaceUrl });
  }
}
