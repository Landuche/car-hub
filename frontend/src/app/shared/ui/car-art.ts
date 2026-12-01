import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { BodyType } from '../../core/api/catalog.models';

/**
 * Foto do carro ou, sem foto, uma ilustração de perfil em SVG sobre um
 * gradiente gerado a partir do nome (cada carro ganha um tom estável).
 */
@Component({
  selector: 'app-car-art',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block overflow-hidden bg-surface-2' },
  template: `
    @if (photoUrl()) {
      <img [src]="photoUrl()" [attr.srcset]="srcset()" [attr.sizes]="srcset() ? sizes() : null"
           [alt]="label()" class="h-full w-full object-cover" loading="lazy" />
    } @else {
      <div class="absolute inset-0" [style.background]="gradient()"></div>
      <div class="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/10 to-transparent dark:from-black/30"></div>
      <svg viewBox="0 0 200 80" class="absolute inset-x-[10%] bottom-[14%] w-[80%] text-ink/80 drop-shadow-sm" aria-hidden="true">
        <ellipse cx="102" cy="74" rx="88" ry="4" class="fill-black/10 dark:fill-black/40" />
        <path [attr.d]="body()" fill="currentColor" />
        <path [attr.d]="glass()" class="fill-surface/70" />
        <circle cx="50" cy="63" r="12.5" class="fill-ink" />
        <circle cx="50" cy="63" r="6" class="fill-surface-2" />
        <circle cx="158" cy="63" r="12.5" class="fill-ink" />
        <circle cx="158" cy="63" r="6" class="fill-surface-2" />
      </svg>
      <span class="sr-only">{{ label() }}</span>
    }
  `,
})
export class CarArt {
  readonly photoUrl = input<string | null>(null);
  /**
   * Miniatura (640 px). Com ela, o navegador escolhe pelo tamanho na tela: reduzir
   * a foto de 1600 px para um card de 300 px no navegador deixa a imagem serrilhada.
   */
  readonly thumbUrl = input<string | null>(null);
  /** Largura do card na tela (atributo sizes do img). */
  readonly sizes = input('100vw');

  protected readonly srcset = computed(() => {
    const full = this.photoUrl();
    const thumb = this.thumbUrl();
    return full && thumb && thumb !== full ? `${thumb} 640w, ${full} 1600w` : null;
  });
  readonly label = input('');
  readonly bodyType = input<BodyType>('SEDAN');

  protected readonly gradient = computed(() => {
    const h = hue(this.label());
    return `radial-gradient(120% 90% at 20% 10%, oklch(0.9 0.06 ${h} / 0.9), transparent 60%),
            radial-gradient(90% 80% at 90% 30%, oklch(0.8 0.09 ${(h + 50) % 360} / 0.55), transparent 65%),
            var(--surface-2)`;
  });

  protected readonly body = computed(() => SHAPES[this.bodyType()]?.body ?? SHAPES.SEDAN.body);
  protected readonly glass = computed(() => SHAPES[this.bodyType()]?.glass ?? SHAPES.SEDAN.glass);
}

function hue(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
  return h;
}

// Silhuetas simples por carroceria (viewBox 200×80, rodas em x=50 e x=158).
const SEDAN = {
  body: 'M8 60c0-7 3-11 12-13l30-5c11-11 24-18 42-19h30c13 0 24 7 34 17l26 4c9 2 12 6 12 14v2c0 2-1 3-3 3h-12a17 17 0 0 0-33 0H67a17 17 0 0 0-34 0H11c-2 0-3-1-3-3z',
  glass: 'M58 42c8-9 19-15 34-15.5h12V42zM110 26.5h13c11 0 20 6 27 15.5h-40z',
};
const HATCH = {
  body: 'M10 60c0-7 3-11 12-13l28-6c12-12 26-19 44-19h26c16 0 28 5 38 13l18 9c6 3 8 7 8 14v2c0 2-1 3-3 3h-14a17 17 0 0 0-33 0H67a17 17 0 0 0-34 0H13c-2 0-3-1-3-3z',
  glass: 'M58 41c9-9 21-15 36-15h12v15zM112 26h9c13 0 23 4 31 11l2 4h-42z',
};
const SUV = {
  body: 'M8 58c0-8 3-12 11-13l26-4 10-16c3-4 7-6 12-6h70c8 0 14 3 19 9l12 14 13 3c7 2 11 6 11 13v4c0 2-1 3-3 3h-13a17 17 0 0 0-33 0H67a17 17 0 0 0-34 0H11c-2 0-3-1-3-3z',
  glass: 'M54 40l9-14c2-2 4-3 7-3h31v17zM107 23h34c6 0 10 2 14 7l8 10h-56z',
};
const COUPE = {
  body: 'M6 61c0-7 4-10 12-12l34-7c13-10 28-16 46-16h22c16 0 28 6 38 15l25 4c8 2 11 6 11 13v2c0 2-1 3-3 3h-12a17 17 0 0 0-33 0H67a17 17 0 0 0-34 0H9c-2 0-3-1-3-3z',
  glass: 'M62 41c10-8 22-12 36-12.5h10V41zM114 28.5h7c12 0 22 4 30 12.5h-37z',
};
const PICKUP = {
  body: 'M8 58c0-8 3-12 11-13l28-4 9-15c3-4 6-5 11-5h40c5 0 8 2 9 6l3 14h66c6 0 9 3 9 9v7c0 2-1 3-3 3h-14a17 17 0 0 0-33 0H67a17 17 0 0 0-34 0H11c-2 0-3-1-3-3z',
  glass: 'M55 40l8-13c2-2 3-3 6-3h22v16zM97 24h7c3 0 5 1 5 4l3 12H97z',
};

const SHAPES: Record<BodyType, { body: string; glass: string }> = {
  SEDAN,
  HATCH,
  SUV,
  WAGON: HATCH,
  COUPE,
  CONVERTIBLE: COUPE,
  PICKUP,
};
