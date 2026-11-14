import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Foto de perfil ou, sem foto, as iniciais sobre um tom estável derivado do nome. */
@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full select-none' },
  template: `
    @if (photoUrl()) {
      <img [src]="photoUrl()" [alt]="'Foto de ' + name()" class="h-full w-full object-cover" />
    } @else {
      <span class="grid h-full w-full place-items-center font-semibold text-white" [style.background]="bg()"
            [style.font-size]="fontSize()" aria-hidden="true">{{ initials() }}</span>
      <span class="sr-only">{{ name() }}</span>
    }
  `,
})
export class Avatar {
  readonly name = input('');
  readonly photoUrl = input<string | null>(null);
  /** Tamanho em px (define a fonte das iniciais). */
  readonly size = input(36);

  protected readonly initials = computed(() => {
    const parts = this.name().trim().split(/\s+/).filter(Boolean);
    const first = parts[0]?.[0] ?? '?';
    const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
    return (first + last).toUpperCase();
  });

  protected readonly bg = computed(() => {
    let h = 0;
    for (const ch of this.name()) h = (h * 31 + ch.charCodeAt(0)) % 360;
    return `linear-gradient(135deg, oklch(0.62 0.13 ${h}), oklch(0.5 0.14 ${(h + 40) % 360}))`;
  });

  protected readonly fontSize = computed(() => `${Math.round(this.size() * 0.38)}px`);
}
