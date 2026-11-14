import { ok } from '../../shared/resource';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { CatalogApi } from '../../core/api/catalog.api';
import { VersionSummary } from '../../core/api/catalog.models';

/** Caixa de busca que escolhe uma versão para entrar no comparativo. */
@Component({
  selector: 'app-version-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative">
      <svg viewBox="0 0 24 24" class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3"
           fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
      </svg>
      <input #box type="search" class="field h-10 w-full pl-9 text-sm" [placeholder]="placeholder()"
             autocomplete="off" role="combobox" aria-autocomplete="list" [attr.aria-expanded]="open()"
             [attr.aria-label]="placeholder()" [value]="text()"
             (input)="text.set(box.value); active.set(0); focused.set(true)"
             (focus)="focused.set(true)" (blur)="blurSoon()" (keydown)="onKey($event)" />

      @if (open()) {
        <ul role="listbox" class="card absolute inset-x-0 top-full z-50 mt-2 max-h-80 overflow-auto p-1.5 shadow-xl">
          @for (s of options(); track s.id; let i = $index) {
            <li role="option" [attr.aria-selected]="i === active()">
              <button type="button" class="flex w-full flex-col rounded-xl px-3 py-2 text-left transition hover:bg-surface-2"
                      [class.bg-surface-2]="i === active()" (mousedown)="$event.preventDefault()" (click)="choose(s)">
                <span class="text-sm font-medium">{{ s.brand }} {{ s.model }} <span class="text-ink-2">{{ s.name }}</span></span>
                <span class="num text-xs text-ink-3">{{ s.year }}@if (s.generation) { · {{ s.generation }} }</span>
              </button>
            </li>
          } @empty {
            <li class="px-3 py-3 text-sm text-ink-3">Nada encontrado para “{{ debounced() }}”.</li>
          }
        </ul>
      }
    </div>
  `,
})
export class VersionPicker {
  readonly exclude = input<number[]>([]);
  readonly placeholder = input('Buscar versão: “civic 2010”');
  readonly picked = output<VersionSummary>();

  private readonly api = inject(CatalogApi);

  protected readonly text = signal('');
  protected readonly debounced = signal('');
  protected readonly focused = signal(false);
  protected readonly active = signal(0);

  private readonly results = this.api.search(() => {
    const q = this.debounced().trim();
    return q.length >= 2 ? { q, size: 8 } : undefined;
  });

  protected readonly options = computed(() =>
    (ok(this.results)?.content ?? []).filter((s) => !this.exclude().includes(s.id)),
  );

  protected readonly open = computed(
    () => this.focused() && this.debounced().trim().length >= 2 && this.results.hasValue(),
  );

  constructor() {
    effect((onCleanup) => {
      const t = this.text();
      const id = setTimeout(() => this.debounced.set(t), 160);
      onCleanup(() => clearTimeout(id));
    });
  }

  protected choose(s: VersionSummary): void {
    this.picked.emit(s);
    this.text.set('');
    this.debounced.set('');
  }

  protected onKey(ev: KeyboardEvent): void {
    const items = this.options();
    if (ev.key === 'ArrowDown' && items.length) {
      ev.preventDefault();
      this.active.update((i) => (i + 1) % items.length);
    } else if (ev.key === 'ArrowUp' && items.length) {
      ev.preventDefault();
      this.active.update((i) => (i <= 0 ? items.length - 1 : i - 1));
    } else if (ev.key === 'Enter' && items[this.active()]) {
      ev.preventDefault();
      this.choose(items[this.active()]);
    } else if (ev.key === 'Escape') {
      this.focused.set(false);
    }
  }

  protected blurSoon(): void {
    setTimeout(() => this.focused.set(false), 120);
  }
}
