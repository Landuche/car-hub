import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  viewChild,
} from '@angular/core';
import {
  CategoryScale,
  Chart,
  Filler,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
  type ChartConfiguration,
} from 'chart.js';
import { FipePoint } from '../../core/api/catalog.models';
import { ThemeService } from '../../core/theme.service';
import { money, monthLabel } from '../format';

// Só o que o gráfico de linha usa (o resto do Chart.js fica fora do bundle).
Chart.register(LineController, LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Filler);

export interface FipeSeries {
  label: string;
  points: FipePoint[];
  /** Variável CSS da cor (padrão: --series-N pela posição). */
  colorVar?: string;
}

/**
 * Linha do preço FIPE ao longo dos meses. Uma série na ficha da versão,
 * até três no comparativo (meses unidos no eixo; mês sem valor fica em branco).
 */
@Component({
  selector: 'app-fipe-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="relative" [style.height]="height()">
      <canvas #canvas role="img" [attr.aria-label]="summary()"></canvas>
    </div>
  `,
})
export class FipeChart {
  readonly series = input.required<FipeSeries[]>();
  readonly height = input('16rem');

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly theme = inject(ThemeService);
  private chart?: Chart<'line'>;

  /** Meses de todas as séries, em ordem. */
  private readonly months = computed(() =>
    [...new Set(this.series().flatMap((s) => s.points.map((p) => p.month)))].sort(),
  );

  /** Texto para leitor de tela: primeiro e último valor de cada série. */
  protected readonly summary = computed(() =>
    this.series()
      .filter((s) => s.points.length)
      .map((s) => {
        const first = s.points[0];
        const last = s.points[s.points.length - 1];
        return `${s.label}: ${money(first.priceCents)} em ${monthLabel(first.month, true)}` +
          (s.points.length > 1 ? `, ${money(last.priceCents)} em ${monthLabel(last.month, true)}` : '');
      })
      .join('; ') || 'Sem histórico FIPE',
  );

  constructor() {
    afterRenderEffect(() => {
      this.theme.theme(); // redesenha ao trocar o tema
      this.draw(this.series(), this.months());
    });
    inject(DestroyRef).onDestroy(() => this.chart?.destroy());
  }

  private draw(series: FipeSeries[], months: string[]): void {
    const css = getComputedStyle(document.documentElement);
    const v = (name: string) => css.getPropertyValue(name).trim();
    const ink3 = v('--ink-3');
    const line = v('--line');
    const single = series.length === 1;

    const datasets = series.map((s, i) => {
      const color = v(s.colorVar ?? `--series-${i + 1}`) || v('--accent');
      const byMonth = new Map(s.points.map((p) => [p.month, p.priceCents / 100]));
      return {
        label: s.label,
        data: months.map((m) => byMonth.get(m) ?? null),
        borderColor: color,
        backgroundColor: single ? withAlpha(color, 0.12) : color,
        pointBackgroundColor: color,
        pointBorderColor: v('--surface'),
        pointBorderWidth: 2,
        pointRadius: months.length > 24 ? 0 : 4,
        pointHoverRadius: 6,
        borderWidth: 2.5,
        tension: 0.3,
        fill: single,
        spanGaps: true,
      };
    });

    // Escala honesta: a faixa do eixo é de pelo menos 10% do preço, para
    // uma variação de 0,1% não parecer um despenhadeiro.
    const all = datasets.flatMap((d) => d.data.filter((x): x is number => x !== null));
    const lo = Math.min(...all);
    const hi = Math.max(...all);
    const minSpan = ((lo + hi) / 2) * 0.1;
    const pad = Math.max(0, (minSpan - (hi - lo)) / 2);

    const config: ChartConfiguration<'line'> = {
      type: 'line',
      data: { labels: months.map((m) => monthLabel(m)), datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 300 },
        interaction: { mode: 'index', intersect: false },
        layout: { padding: { top: 8, right: 4 } },
        scales: {
          x: {
            grid: { display: false },
            border: { color: line },
            ticks: { color: ink3, maxRotation: 0, autoSkipPadding: 16, font: { size: 11 } },
          },
          y: {
            grid: { color: line },
            border: { display: false },
            grace: '8%',
            suggestedMin: all.length ? lo - pad : undefined,
            suggestedMax: all.length ? hi + pad : undefined,
            ticks: {
              color: ink3,
              font: { size: 11 },
              maxTicksLimit: 5,
              callback: (value) => compactMoney(Number(value)),
            },
          },
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: v('--ink'),
            titleColor: v('--bg'),
            bodyColor: v('--bg'),
            padding: 10,
            cornerRadius: 8,
            displayColors: !single,
            boxPadding: 4,
            callbacks: {
              title: (items) => (items[0] ? monthLabel(months[items[0].dataIndex], true) : ''),
              label: (item) =>
                item.parsed.y === null
                  ? ''
                  : `${single ? '' : item.dataset.label + ': '}${money(item.parsed.y * 100)}`,
            },
          },
        },
      },
    };

    this.chart?.destroy();
    this.chart = new Chart(this.canvas().nativeElement, config);
  }
}

/** "oklch(0.66 0.2 42)" → "oklch(0.66 0.2 42 / 0.12)". */
function withAlpha(color: string, alpha: number): string {
  return color.endsWith(')') && !color.includes('/') ? `${color.slice(0, -1)} / ${alpha})` : color;
}

/** 85000 → "R$ 85 mil", 1250000 → "R$ 1,25 mi". */
function compactMoney(reais: number): string {
  if (Math.abs(reais) >= 1_000_000) {
    return `R$ ${(reais / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} mi`;
  }
  if (Math.abs(reais) >= 1_000) {
    return `R$ ${(reais / 1_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`;
  }
  return `R$ ${reais.toLocaleString('pt-BR')}`;
}
