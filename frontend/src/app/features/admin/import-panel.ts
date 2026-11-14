import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { AdminApi, ApiProblem, ImportReport, ImportStatus, toProblem } from '../../core/admin/admin.api';
import { ImportItem, MAX_IMPORT, itemLabel, parseImport } from './import-format';

const MAX_FILE_BYTES = 10 * 1024 * 1024;

const STATUS: Record<ImportStatus, { label: string; dry: string; cls: string }> = {
  CREATED: { label: 'criada', dry: 'vai criar', cls: 'bg-best-soft' },
  UPDATED: { label: 'atualizada', dry: 'vai atualizar', cls: 'bg-mid-soft' },
  ERROR: { label: 'erro', dry: 'erro', cls: 'bg-worst-soft' },
};

/** Aba "Importar": arquivo → validar (dry run) → importar. */
@Component({
  selector: 'app-import-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card p-5">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="font-display text-xl font-bold tracking-tight [font-stretch:112%]">Importar em lote</h2>
        <span class="text-xs text-ink-3">JSON ou CSV · até {{ max }} versões · formato em <span class="font-mono">docs/importacao.md</span></span>
      </div>
      <p class="mt-1 text-sm text-ink-2">
        Versão que já existe (marca + modelo + ano + nome) é atualizada só nos campos que vierem no arquivo.
        Marca e modelo que faltarem são criados. Fotos continuam na tela de edição.
      </p>

      <label class="mt-4 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition"
             [class.border-accent]="dragging()" [class.bg-accent-soft]="dragging()" [class.border-line]="!dragging()"
             (dragover)="$event.preventDefault(); dragging.set(true)" (dragleave)="dragging.set(false)" (drop)="onDrop($event)">
        <svg viewBox="0 0 24 24" class="size-7 text-ink-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M12 18v-6M9 15l3-3 3 3" />
        </svg>
        @if (fileName(); as f) {
          <span class="text-sm font-medium">{{ f }}</span>
          <span class="text-xs text-ink-3">clique ou arraste outro arquivo para trocar</span>
        } @else {
          <span class="text-sm font-medium">Arraste o arquivo aqui ou clique para escolher</span>
          <span class="text-xs text-ink-3">.json ou .csv (planilha exportada como CSV)</span>
        }
        <input #picker type="file" class="sr-only" accept=".json,.csv,application/json,text/csv" (change)="onPick(picker)" />
      </label>

      @if (parseErrors().length) {
        <div class="mt-4 rounded-2xl border border-worst/40 bg-worst-soft px-4 py-3 text-sm" role="alert">
          <p class="font-medium">Arrume o arquivo antes de enviar ({{ parseErrors().length }})</p>
          <ul class="mt-1 max-h-48 list-disc overflow-auto pl-5 text-xs text-ink-2">
            @for (e of parseErrors(); track $index) { <li>{{ e }}</li> }
          </ul>
        </div>
      }

      @if (problem(); as p) {
        <div class="mt-4 rounded-2xl border border-worst/40 bg-worst-soft px-4 py-3 text-sm" role="alert">
          <span class="font-medium">{{ p.title }}:</span> {{ p.detail }}
        </div>
      }

      @if (items().length && !parseErrors().length) {
        <div class="mt-5 flex flex-wrap items-center gap-3">
          <p class="flex-1 text-sm">
            <span class="num font-semibold">{{ items().length }}</span> versões lidas.
            @if (!report()) { Valide primeiro: nada é gravado. }
          </p>
          <button type="button" class="btn-ghost h-9 border border-line px-4 text-sm" [disabled]="busy()" (click)="run(true)">
            {{ busy() === 'dry' ? 'Validando…' : 'Validar' }}
          </button>
          <button type="button" class="btn-primary h-9 px-4 text-sm disabled:opacity-50"
                  [disabled]="busy() || !canImport()" (click)="run(false)"
                  [attr.title]="canImport() ? null : 'Valide antes de importar'">
            {{ busy() === 'real' ? 'Importando…' : 'Importar ' + importable() + ' versões' }}
          </button>
        </div>
      }

      @if (report(); as r) {
        <div class="mt-5">
          <div class="mb-3 flex flex-wrap gap-2 text-xs">
            <span class="chip">{{ r.dryRun ? 'Validação (nada foi gravado)' : 'Importação concluída' }}</span>
            <span class="chip bg-best-soft">{{ r.created }} {{ r.dryRun ? 'a criar' : 'criadas' }}</span>
            <span class="chip bg-mid-soft">{{ r.updated }} {{ r.dryRun ? 'a atualizar' : 'atualizadas' }}</span>
            <span class="chip bg-worst-soft">{{ r.failed }} com erro</span>
          </div>
          <div class="max-h-[28rem] overflow-auto rounded-xl border border-line">
            <table class="w-full text-left text-sm">
              <thead class="sticky top-0 bg-surface-2 text-xs text-ink-3">
                <tr><th class="px-3 py-2 font-medium">#</th><th class="px-3 py-2 font-medium">Versão</th><th class="px-3 py-2 font-medium">Resultado</th></tr>
              </thead>
              <tbody>
                @for (it of r.items; track it.index) {
                  <tr class="border-t border-line/70 align-top">
                    <td class="num px-3 py-2 text-xs text-ink-3">{{ it.index + 1 }}</td>
                    <td class="px-3 py-2">
                      {{ it.label }}
                      @for (e of it.errors; track $index) { <p class="text-xs text-worst">{{ e }}</p> }
                    </td>
                    <td class="px-3 py-2">
                      <span class="chip {{ status[it.status].cls }}">{{ r.dryRun ? status[it.status].dry : status[it.status].label }}</span>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      } @else if (items().length && !parseErrors().length) {
        <ul class="mt-4 max-h-64 divide-y divide-line/70 overflow-auto rounded-xl border border-line text-sm">
          @for (it of preview(); track $index) {
            <li class="flex items-center gap-3 px-3 py-2">
              <span class="num w-8 text-xs text-ink-3">{{ $index + 1 }}</span>
              <span class="flex-1 truncate">{{ it }}</span>
            </li>
          }
          @if (items().length > preview().length) {
            <li class="px-3 py-2 text-xs text-ink-3">… e mais {{ items().length - preview().length }}</li>
          }
        </ul>
      }
    </section>
  `,
})
export class ImportPanel {
  /** Avisa a página quando algo foi gravado (para recarregar marcas/modelos). */
  readonly imported = output<ImportReport>();

  private readonly admin = inject(AdminApi);

  protected readonly max = MAX_IMPORT;
  protected readonly status = STATUS;
  protected readonly fileName = signal<string | null>(null);
  protected readonly items = signal<ImportItem[]>([]);
  protected readonly parseErrors = signal<string[]>([]);
  protected readonly report = signal<ImportReport | null>(null);
  protected readonly busy = signal<'dry' | 'real' | null>(null);
  protected readonly problem = signal<ApiProblem | null>(null);
  protected readonly dragging = signal(false);

  protected readonly preview = computed(() => this.items().slice(0, 50).map(itemLabel));
  /** Só deixa importar depois de validar este mesmo arquivo. */
  protected readonly canImport = computed(() => {
    const r = this.report();
    return !!r && r.dryRun && r.failed < r.total;
  });
  protected readonly importable = computed(() => {
    const r = this.report();
    return r?.dryRun ? r.total - r.failed : this.items().length;
  });

  protected onPick(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (file) void this.load(file);
  }

  protected onDrop(ev: DragEvent): void {
    ev.preventDefault();
    this.dragging.set(false);
    const file = ev.dataTransfer?.files?.[0];
    if (file) void this.load(file);
  }

  async load(file: File): Promise<void> {
    this.report.set(null);
    this.problem.set(null);
    this.fileName.set(file.name);
    if (file.size > MAX_FILE_BYTES) {
      this.items.set([]);
      this.parseErrors.set(['Arquivo maior que 10 MB — divida em partes.']);
      return;
    }
    const { items, errors } = parseImport(file.name, await file.text());
    this.items.set(items);
    this.parseErrors.set(errors);
  }

  async run(dryRun: boolean): Promise<void> {
    this.busy.set(dryRun ? 'dry' : 'real');
    this.problem.set(null);
    try {
      const report = await this.admin.importVersions(this.items(), dryRun);
      this.report.set(report);
      if (!dryRun && report.created + report.updated > 0) this.imported.emit(report);
    } catch (e) {
      this.problem.set(toProblem(e));
    } finally {
      this.busy.set(null);
    }
  }
}
