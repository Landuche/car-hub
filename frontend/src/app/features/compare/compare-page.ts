import { NgTemplateOutlet } from '@angular/common';
import { ok } from '../../shared/resource';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnInit,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { CatalogApi } from '../../core/api/catalog.api';
import { Mark, VersionDetail, VersionSummary } from '../../core/api/catalog.models';
import { ANGLES, ANGLE_LABEL, PhotoAngle } from '../../shared/labels';
import { CompareStore, MAX_COMPARE, versionLabel } from '../../core/compare.store';
import { money } from '../../shared/format';
import { CarArt } from '../../shared/ui/car-art';
import { FipeChart, FipeSeries } from '../../shared/ui/fipe-chart';
import { fillComparison } from '../catalog/compare-schema';
import { VersionPicker } from './version-picker';

/** Sinal que acompanha uma media query (false fora do navegador). */
function mediaQuery(query: string) {
  const mq = typeof matchMedia === 'function' ? matchMedia(query) : null;
  const s = signal(mq?.matches ?? false);
  mq?.addEventListener('change', (e) => s.set(e.matches));
  return s.asReadonly();
}

/** "3,1,x,3,7,9,11" → [3, 1, 7, 9] (inteiros positivos, sem repetir, no máximo MAX_COMPARE). */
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
  imports: [RouterLink, NgTemplateOutlet, CarArt, VersionPicker, FipeChart],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './compare-page.html',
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
  /** A barra fixa com os nomes aparece quando os cards com foto saem da tela. */
  protected readonly showBar = signal(false);
  private readonly cards = viewChild<ElementRef<HTMLElement>>('cards');
  protected readonly max = MAX_COMPARE;

  protected readonly versions = computed(() => ok(this.comparison)?.versions ?? []);

  // ---- ângulo das fotos ---------------------------------------------------------
  protected readonly angle = signal<PhotoAngle>('FRONT_34');
  protected readonly angleLabel = ANGLE_LABEL;
  /** Ângulos que pelo menos um carro tem (oficial ou de dono). "Outros" fica de fora: não dá para comparar. */
  protected readonly angles = computed(() => {
    const have = new Set<PhotoAngle>(['FRONT_34']);
    for (const v of this.versions()) {
      v.photos.forEach((p) => have.add(p.angle));
      v.ownerPhotos.forEach((p) => p.angle && have.add(p.angle));
    }
    return ANGLES.filter((a) => a.key !== 'OTHER' && have.has(a.key));
  });

  /** Foto do ângulo: oficial; sem oficial, a mais recente de um dono (com crédito); na frente 3/4, a capa. */
  protected photoFor(v: VersionDetail): { url: string; thumb?: string; owner?: string } | null {
    const a = this.angle();
    const official = v.photos.find((p) => p.angle === a);
    if (official) return { url: official.url, thumb: official.thumbUrl };
    const owner = v.ownerPhotos.find((p) => p.angle === a);
    if (owner) return { url: owner.url, thumb: owner.thumbUrl, owner: owner.ownerName };
    return a === 'FRONT_34' && v.photoUrl ? { url: v.photoUrl } : null;
  }

  /** Largura de cada foto na tela, para o navegador escolher entre miniatura e foto cheia. */
  protected readonly photoSizes = computed(() => {
    const n = Math.max(1, this.versions().length);
    // página tem no máximo 72rem, menos ~13rem da coluna de rótulos
    return `(min-width: 768px) min(36rem, ${Math.round(59 / n)}rem), ${Math.round(100 / n)}vw`;
  });

  /** Histórico FIPE de quem tem código; o gráfico só aparece com 2+ meses em alguma versão. */
  private readonly histories = this.api.fipeHistories(() =>
    this.versions().filter((v) => v.fipeCode).map((v) => v.id),
  );
  protected readonly fipeSeries = computed<FipeSeries[]>(() => {
    const byId = new Map((ok(this.histories) ?? []).filter((h) => !!h).map((h) => [h!.versionId, h!]));
    // Cor pela posição da coluna, para casar com a legenda.
    return this.versions()
      .map((v, i) => ({ v, colorVar: `--series-${i + 1}`, h: byId.get(v.id) }))
      .filter((x) => x.h?.points.length)
      .map((x) => ({ label: versionLabel(x.v), points: x.h!.points, colorVar: x.colorVar }));
  });
  protected readonly showFipeChart = computed(() => this.fipeSeries().some((s) => s.points.length > 1));

  protected readonly sections = computed(() => {
    const c = ok(this.comparison);
    return c ? fillComparison(c.versions, c.marks, this.onlyDiff()) : [];
  });

  /**
   * Tela estreita (celular, tablet em pé): sem coluna de rótulos. O rótulo vira uma
   * linha própria acima dos valores e os carros dividem a largura — nada de rolar de lado.
   */
  protected readonly narrow = mediaQuery('(max-width: 767px)');

  /**
   * Coluna de rótulos + uma por carro (larga) ou só os carros (estreita). As colunas
   * dividem a largura toda, com 1 carro ou com 4; o teto fica só na foto (ver template).
   * Na estreita com 4 carros cada coluna tem um mínimo e a tabela rola de lado.
   */
  protected readonly columns = computed(() => {
    const n = Math.max(1, this.versions().length);
    if (this.narrow()) return `repeat(${n}, minmax(${n > 3 ? '6.5rem' : '0'}, 1fr))`;
    return `var(--label-col) repeat(${n}, minmax(11.5rem, 1fr))`;
  });

  /** Largura mínima: abaixo disso a tabela rola na horizontal. */
  protected readonly minWidth = computed(() => {
    const n = Math.max(1, this.versions().length);
    if (this.narrow()) return n > 3 ? `${n * 6.5}rem` : null;
    return `calc(var(--label-col) + ${n} * 12.25rem)`;
  });

  /** Comparativos que outras pessoas fizeram com estes carros (do contador de visitas). */
  protected readonly related = this.api.related(() => this.ids());

  protected relatedLink(r: { versions: VersionSummary[] }): string {
    return r.versions.map((v) => v.id).join(',');
  }

  protected readonly markLabel = MARK_LABEL;
  protected readonly money = money;

  constructor() {
    // Observa os cards: fora da tela (abaixo do header de 64px) → mostra a barra.
    effect((onCleanup) => {
      const el = this.cards()?.nativeElement;
      if (!el || typeof IntersectionObserver === 'undefined') return;
      const io = new IntersectionObserver(([entry]) => this.showBar.set(!entry.isIntersecting), {
        rootMargin: '-64px 0px 0px 0px',
      });
      io.observe(el);
      onCleanup(() => io.disconnect());
    });

    // Contador de comparativos (interno): uma vez por conjunto aberto; o servidor deduplica no dia.
    let counted = '';
    effect(() => {
      const ids = ok(this.comparison)?.versions.map((v) => v.id) ?? [];
      const key = [...ids].sort((a, b) => a - b).join(',');
      if (ids.length >= 2 && key !== counted) {
        counted = key;
        this.api.recordCompareView(ids);
      }
    });

    // Mantém a bandeja do comparativo alinhada com o que está na tela.
    effect(() => {
      const c = ok(this.comparison);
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

  protected syncScroll(head: HTMLElement, body: HTMLElement): void {
    head.scrollLeft = body.scrollLeft;
  }

  private go(ids: number[], replaceUrl = false): void {
    this.router.navigate([], { queryParams: { v: ids.length ? ids.join(',') : null }, replaceUrl });
  }
}
