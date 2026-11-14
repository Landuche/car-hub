import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import {
  AdminApi,
  ApiProblem,
  FipeAdminStatus,
  FipePriceReport,
  FipePriceRow,
  toProblem,
} from '../../core/admin/admin.api';
import { monthLabel } from '../../shared/format';
import { MAX_PRICE_ROWS, parsePrices } from './fipe-prices-format';

/** Aba "FIPE" do admin: sincronização geral e meses antigos por arquivo. */
@Component({
  selector: 'app-fipe-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid gap-6 lg:grid-cols-2 lg:items-start">
      <!-- Sincronização -->
      <section class="card p-5">
        <div class="flex items-baseline justify-between gap-3">
          <h2 class="font-display text-xl font-bold tracking-tight [font-stretch:112%]">Sincronização</h2>
          @if (status(); as s) {
            <span class="chip" [class.bg-best-soft]="s.enabled" [class.bg-worst-soft]="!s.enabled">
              {{ s.enabled ? 'ligada' : 'desligada' }}
            </span>
          }
        </div>
        <p class="mt-1 text-sm text-ink-2">
          Todo dia às 6h o CarHub busca o mês novo de cada versão com código FIPE e guarda no banco.
          Também roda ao subir o servidor e logo depois de salvar uma versão.
        </p>

        @if (status(); as s) {
          <dl class="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div class="rounded-xl bg-surface-2 px-3 py-2">
              <dt class="text-xs text-ink-3">Token da API</dt>
              <dd class="font-medium">{{ s.hasToken ? 'configurado' : 'sem token (cota menor)' }}</dd>
            </div>
            <div class="rounded-xl bg-surface-2 px-3 py-2">
              <dt class="text-xs text-ink-3">Agora</dt>
              <dd class="font-medium">{{ s.running ? 'sincronizando…' : 'parado' }}</dd>
            </div>
          </dl>

          @if (s.lastRun; as r) {
            <div class="mt-4 rounded-xl border border-line px-4 py-3 text-sm">
              <p class="text-xs text-ink-3">
                Última passada: {{ time(r.finishedAt) }}@if (r.reference) { · tabela de {{ monthLabel(r.reference, true) }} }
              </p>
              @if (r.failure) {
                <p class="mt-1 text-worst">{{ r.failure }}</p>
              } @else {
                <div class="mt-2 flex flex-wrap gap-1.5 text-xs">
                  <span class="chip bg-best-soft">{{ r.linked }} vinculadas</span>
                  <span class="chip bg-best-soft">{{ r.updated }} atualizadas</span>
                  @if (r.notFound) { <span class="chip bg-mid-soft">{{ r.notFound }} não encontradas</span> }
                  @if (r.errors) { <span class="chip bg-worst-soft">{{ r.errors }} com erro</span> }
                  @if (r.removed) { <span class="chip">{{ r.removed }} desvinculadas</span> }
                  @if (r.pending) { <span class="chip">{{ r.pending }} para a próxima</span> }
                  <span class="chip">{{ r.requests }} requisições</span>
                </div>
                @if (r.quotaExceeded) {
                  <p class="mt-2 text-xs text-ink-2">A cota diária da API acabou; o resto entra amanhã.</p>
                }
              }
            </div>
          } @else {
            <p class="mt-4 text-sm text-ink-3">Nenhuma passada desde que o servidor subiu.</p>
          }

          <button type="button" class="btn-primary mt-4 h-9 px-4 text-sm disabled:opacity-50"
                  [disabled]="!s.enabled || s.running || syncing()" (click)="syncAll()">
            {{ s.running || syncing() ? 'Sincronizando…' : 'Sincronizar pendentes agora' }}
          </button>
          <p class="mt-2 text-xs text-ink-3">
            Só consulta o que falta: versões novas, códigos trocados e o mês que ainda não está no banco.
          </p>
        } @else {
          <div class="mt-4 h-24 animate-pulse rounded-xl bg-surface-2"></div>
        }
        @if (problem(); as p) { <p class="mt-3 text-sm text-worst">{{ p.title }}: {{ p.detail }}</p> }
      </section>

      <!-- Meses antigos -->
      <section class="card p-5">
        <h2 class="font-display text-xl font-bold tracking-tight [font-stretch:112%]">Meses antigos (arquivo)</h2>
        <p class="mt-1 text-sm text-ink-2">
          A API gratuita só devolve os últimos meses. Se você tiver o histórico de outra fonte, envie aqui.
          O valor vale para todas as versões com aquele código e ano. Mês que já veio da API não é trocado.
        </p>
        <pre class="mt-3 overflow-x-auto rounded-xl bg-surface-2 px-3 py-2 font-mono text-xs text-ink-2">fipeCode;year;month;price
005540-9;2026;2025-11;98500,00
005540-9;2026;12/2025;97.900,00</pre>

        <label class="btn-ghost mt-4 h-9 cursor-pointer border border-line px-4 text-sm">
          Escolher CSV ou JSON
          <input #picker type="file" class="sr-only" accept=".csv,.json,text/csv,application/json" (change)="onPick(picker)" />
        </label>
        @if (fileName(); as f) { <span class="ml-3 text-sm text-ink-2">{{ f }}</span> }

        @if (parseErrors().length) {
          <div class="mt-4 rounded-2xl border border-worst/40 bg-worst-soft px-4 py-3 text-sm" role="alert">
            <p class="font-medium">Arrume o arquivo antes de enviar ({{ parseErrors().length }})</p>
            <ul class="mt-1 max-h-40 list-disc overflow-auto pl-5 text-xs text-ink-2">
              @for (e of parseErrors(); track $index) { <li>{{ e }}</li> }
            </ul>
          </div>
        } @else if (rows().length) {
          <div class="mt-4 flex items-center gap-3">
            <p class="flex-1 text-sm"><span class="num font-semibold">{{ rows().length }}</span> preços lidos.</p>
            <button type="button" class="btn-primary h-9 px-4 text-sm disabled:opacity-50" [disabled]="sending()" (click)="send()">
              {{ sending() ? 'Enviando…' : 'Gravar preços' }}
            </button>
          </div>
        }

        @if (report(); as r) {
          <div class="mt-4 text-sm">
            <div class="flex flex-wrap gap-1.5 text-xs">
              <span class="chip bg-best-soft">{{ r.saved }} gravados</span>
              @if (r.keptApi) { <span class="chip">{{ r.keptApi }} já vieram da API</span> }
              @if (r.unmatched) { <span class="chip bg-mid-soft">{{ r.unmatched }} sem versão</span> }
              @if (r.errors.length - r.unmatched > 0) { <span class="chip bg-worst-soft">{{ r.errors.length - r.unmatched }} inválidos</span> }
            </div>
            @if (r.errors.length) {
              <ul class="mt-2 max-h-40 list-disc overflow-auto pl-5 text-xs text-ink-2">
                @for (e of r.errors; track e.index) { <li>Linha {{ e.index + 1 }}: {{ e.message }}</li> }
              </ul>
            }
          </div>
        }
        @if (importProblem(); as p) { <p class="mt-3 text-sm text-worst">{{ p.title }}: {{ p.detail }}</p> }
      </section>
    </div>
  `,
})
export class FipePanel {
  private readonly admin = inject(AdminApi);

  protected readonly status = signal<FipeAdminStatus | null>(null);
  protected readonly syncing = signal(false);
  protected readonly problem = signal<ApiProblem | null>(null);

  protected readonly fileName = signal<string | null>(null);
  protected readonly rows = signal<FipePriceRow[]>([]);
  protected readonly parseErrors = signal<string[]>([]);
  protected readonly sending = signal(false);
  protected readonly report = signal<FipePriceReport | null>(null);
  protected readonly importProblem = signal<ApiProblem | null>(null);

  protected readonly monthLabel = monthLabel;
  protected readonly maxRows = MAX_PRICE_ROWS;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    void this.refresh();
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected async syncAll(): Promise<void> {
    this.syncing.set(true);
    this.problem.set(null);
    try {
      this.status.set(await this.admin.fipeSyncAll());
      this.schedule(1500);
    } catch (e) {
      this.problem.set(toProblem(e));
      this.syncing.set(false);
    }
  }

  protected onPick(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (file) void this.load(file);
  }

  protected async send(): Promise<void> {
    this.sending.set(true);
    this.importProblem.set(null);
    try {
      this.report.set(await this.admin.importFipePrices(this.rows()));
      this.rows.set([]);
    } catch (e) {
      this.importProblem.set(toProblem(e));
    } finally {
      this.sending.set(false);
    }
  }

  protected time(iso: string): string {
    return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  }

  private async load(file: File): Promise<void> {
    this.fileName.set(file.name);
    this.report.set(null);
    this.importProblem.set(null);
    const { rows, errors } = parsePrices(file.name, await file.text());
    this.rows.set(errors.length ? [] : rows);
    this.parseErrors.set(errors);
  }

  /** Enquanto estiver rodando, confere o status a cada poucos segundos. */
  private async refresh(): Promise<void> {
    try {
      const s = await this.admin.fipeStatus();
      this.status.set(s);
      if (s.running) {
        this.schedule(3000);
      } else {
        this.syncing.set(false);
      }
    } catch (e) {
      this.problem.set(toProblem(e));
      this.syncing.set(false);
    }
  }

  private schedule(ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.refresh(), ms);
  }
}
