import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { RouterLink } from '@angular/router';

export interface LightboxItem {
  url: string;
  caption: string;
  /** Link do crédito (ex.: carro na garagem do dono). */
  link?: unknown[];
  linkLabel?: string;
}

/** Foto em tela cheia com setas e legenda. index = null → fechado. Esc fecha; ← → navegam. */
@Component({
  selector: 'app-lightbox',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'index.set(null)',
    '(document:keydown.arrowleft)': 'step(-1)',
    '(document:keydown.arrowright)': 'step(1)',
  },
  template: `
    @if (current(); as it) {
      <div class="fixed inset-0 z-[60] flex flex-col bg-black/90 backdrop-blur-sm" role="dialog" aria-modal="true"
           [attr.aria-label]="it.caption" (click)="index.set(null)">
        <div class="flex items-center justify-between gap-3 px-4 py-3 text-sm text-white/80">
          <span class="num">{{ index()! + 1 }} / {{ items().length }}</span>
          <button type="button" class="grid size-9 place-items-center rounded-full hover:bg-white/10" aria-label="Fechar"
                  (click)="index.set(null)">
            <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <div class="relative flex min-h-0 flex-1 items-center justify-center px-4">
          <img [src]="it.url" [alt]="it.caption" class="max-h-full max-w-full rounded-lg object-contain" (click)="$event.stopPropagation()" />
          @if (items().length > 1) {
            <button type="button" class="absolute left-3 grid size-11 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
                    aria-label="Foto anterior" (click)="$event.stopPropagation(); step(-1)">
              <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="m15 6-6 6 6 6" /></svg>
            </button>
            <button type="button" class="absolute right-3 grid size-11 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
                    aria-label="Próxima foto" (click)="$event.stopPropagation(); step(1)">
              <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="m9 6 6 6-6 6" /></svg>
            </button>
          }
        </div>
        <p class="px-4 py-4 text-center text-sm text-white/85" (click)="$event.stopPropagation()">
          {{ it.caption }}
          @if (it.link) {
            · <a [routerLink]="it.link" class="underline hover:text-white" (click)="index.set(null)">{{ it.linkLabel ?? 'ver' }}</a>
          }
        </p>
      </div>
    }
  `,
})
export class Lightbox {
  readonly items = input.required<LightboxItem[]>();
  readonly index = model<number | null>(null);

  protected readonly current = computed(() => {
    const i = this.index();
    return i === null ? null : (this.items()[i] ?? null);
  });

  protected step(delta: number): void {
    const i = this.index();
    const n = this.items().length;
    if (i === null || n < 2) return;
    this.index.set((i + delta + n) % n);
  }
}
