import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal } from '@angular/core';
import { AdminApi, ApiProblem, FipeSyncState, toProblem } from '../../core/admin/admin.api';
import { money, monthLabel } from '../../shared/format';

const LABEL: Record<FipeSyncState['status'], { text: string; cls: string }> = {
  OK: { text: 'vinculado', cls: 'bg-best-soft' },
  NOT_FOUND: { text: 'não encontrado', cls: 'bg-mid-soft' },
  ERROR: { text: 'erro', cls: 'bg-worst-soft' },
};

/**
 * Quadro FIPE de uma versão no admin: estado do vínculo, preço mais recente e
 * "Sincronizar agora". Depois de salvar um código novo a sincronização roda em
 * segundo plano, então o quadro confere de novo por alguns segundos.
 */
@Component({
  selector: 'app-fipe-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="rounded-xl border border-line bg-surface-2/60 px-4 py-3 text-sm">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span class="font-medium">FIPE</span>
        @if (state(); as s) {
          <span class="chip {{ label[s.status].cls }}">{{ label[s.status].text }}</span>
          @if (s.yearLabel) { <span class="text-ink-2">{{ s.yearLabel }}</span> }
        } @else if (waiting()) {
          <span class="chip">sincronizando…</span>
        } @else {
          <span class="chip">ainda não sincronizado</span>
        }
        @if (priceCents() !== null) {
          <span class="num text-ink-2">{{ money(priceCents()!) }}@if (priceMonth()) { · {{ monthLabel(priceMonth()!) }} }</span>
        }
        <button type="button" class="btn-ghost ml-auto h-8 border border-line px-3 text-xs disabled:opacity-50"
                [disabled]="busy() || dirty()" (click)="syncNow()"
                [attr.title]="dirty() ? 'Salve as alterações antes' : null">
          {{ busy() ? 'Consultando a FIPE…' : 'Sincronizar agora' }}
        </button>
      </div>
      @if (state()?.message; as m) { <p class="mt-1.5 text-xs text-ink-2">{{ m }}</p> }
      @if (problem(); as p) { <p class="mt-1.5 text-xs text-worst">{{ p.title }}: {{ p.detail }}</p> }
    </div>
  `,
})
export class FipeStatus {
  readonly versionId = input.required<number>();
  /** Código salvo (não o que está sendo digitado). */
  readonly fipeCode = input.required<string>();
  readonly priceCents = input<number | null>(null);
  readonly priceMonth = input<string | null>(null);
  /** Há alterações não salvas: sincronizar agora usaria o código antigo. */
  readonly dirty = input(false);
  /** Novo resultado da FIPE: a tela recarrega a versão para mostrar o preço. */
  readonly synced = output<FipeSyncState>();

  private readonly admin = inject(AdminApi);

  protected readonly state = signal<FipeSyncState | null>(null);
  protected readonly busy = signal(false);
  protected readonly problem = signal<ApiProblem | null>(null);
  private readonly polls = signal(0);
  /** Código salvo sem vínculo correspondente: o job em segundo plano deve pegar logo. */
  protected readonly waiting = computed(() => this.state()?.fipeCode !== this.fipeCode() && this.polls() < 6);

  protected readonly label = LABEL;
  protected readonly money = money;
  protected readonly monthLabel = monthLabel;

  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      const id = this.versionId();
      this.fipeCode(); // código trocado e salvo: confere de novo
      this.polls.set(0);
      void this.load(id);
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected async syncNow(): Promise<void> {
    this.busy.set(true);
    this.problem.set(null);
    try {
      const s = await this.admin.fipeSyncVersion(this.versionId());
      this.state.set(s);
      this.synced.emit(s);
    } catch (e) {
      this.problem.set(toProblem(e));
    } finally {
      this.busy.set(false);
    }
  }

  private async load(id: number): Promise<void> {
    clearTimeout(this.timer);
    try {
      const s = await this.admin.fipeState(id);
      if (id !== this.versionId()) return;
      const wasWaiting = this.polls() > 0;
      this.state.set(s);
      if (s && wasWaiting && s.fipeCode === this.fipeCode()) this.synced.emit(s);
      if (this.waiting()) {
        this.timer = setTimeout(() => {
          this.polls.update((n) => n + 1);
          void this.load(id);
        }, 2500);
      }
    } catch {
      /* quadro informativo: falha aqui não atrapalha a edição */
    }
  }
}
