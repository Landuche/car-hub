import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CompareStore, MAX_COMPARE } from '../../core/compare.store';

/** Bandeja flutuante com o que já foi escolhido para comparar. */
@Component({
  selector: 'app-compare-tray',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4' },
  template: `
    <div class="card pointer-events-auto flex max-w-full items-center gap-2 rounded-2xl p-2 pl-3 shadow-2xl" role="region"
         aria-label="Comparativo em montagem">
      <!-- Celular: só a contagem (as chips não cabem) -->
      <p class="pr-1 text-sm text-ink-2 sm:hidden">
        <span class="num font-semibold text-ink">{{ store.count() }}</span> {{ store.count() === 1 ? 'versão escolhida' : 'versões escolhidas' }}
      </p>
      <ul class="hidden min-w-0 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] sm:flex">
        @for (item of store.items(); track item.id) {
          <li class="chip shrink-0 gap-1 py-1 pr-1">
            <span class="max-w-[10rem] truncate">{{ item.label }}</span>
            <button type="button" class="grid size-5 place-items-center rounded-full text-ink-3 hover:bg-line hover:text-ink"
                    (click)="store.remove(item.id)" [attr.aria-label]="'Tirar ' + item.label">
              <svg viewBox="0 0 24 24" class="size-3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </li>
        }
        @for (i of empty(); track i) {
          <li class="hidden h-7 w-16 shrink-0 rounded-full border border-dashed border-line sm:block" aria-hidden="true"></li>
        }
      </ul>
      <a routerLink="/comparar" [queryParams]="{ v: store.ids().join(',') }" class="btn-primary h-9 shrink-0 px-4 text-sm">
        Comparar <span class="num opacity-70">{{ store.count() }}/{{ max }}</span>
      </a>
      <!-- Fecha só a bandeja (a seleção continua); volta ao adicionar um carro ou abrir o comparativo -->
      <button type="button" class="grid size-8 shrink-0 place-items-center rounded-full text-ink-3 transition hover:bg-surface-2 hover:text-ink"
              (click)="store.closeTray()" aria-label="Fechar a barra do comparativo" title="Fechar">
        <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>
  `,
})
export class CompareTray {
  protected readonly store = inject(CompareStore);
  protected readonly max = MAX_COMPARE;
  protected readonly empty = computed(() => Array.from({ length: MAX_COMPARE - this.store.count() }, (_, i) => i));
}
