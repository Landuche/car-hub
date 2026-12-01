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

// Silhuetas por carroceria, de perfil com a frente à esquerda (viewBox 200×80).
// Rodas em x=50 e x=158 (raio 12.5); as caixas de roda (raio 16) são centradas nelas.
const SEDAN = {
  body: 'M12 63H34A16 16 0 0 1 66 63H142A16 16 0 0 1 174 63H188C191 63 192 61 192 58V53C192 49 190 47 186 46.5L162 43C151 32 140 26 124 25.5H98C83 25.5 71 32 59 41L24 45C15 46 10 49 10 55V60C10 62 11 63 12 63Z',
  glass: 'M65 40.5C75 33 85 29 97 29H108V40.5ZM113 29H123C136 29 145 33 153 40.5H113Z',
};
const HATCH = {
  body: 'M12 63H34A16 16 0 0 1 66 63H142A16 16 0 0 1 174 63H184C187 63 188 61 188 58V49C188 45 186.5 41 184 38L168 27.5C166 26 163 25.5 160 25.5H98C83 25.5 71 32 59 41L24 45C15 46 10 49 10 55V60C10 62 11 63 12 63Z',
  glass: 'M65 40.5C75 33 85 29 97 29H118V40.5ZM123 29H158C161 29 163 29.5 165 31L178 40.5H123Z',
};
const WAGON = {
  body: 'M12 63H34A16 16 0 0 1 66 63H142A16 16 0 0 1 174 63H188C191 63 192 61 192 58V47C192 41 191 36 188 31L185 27C183 25.5 180 25 176 25H98C83 25 71 31.5 59 40.5L24 45C15 46 10 49 10 55V60C10 62 11 63 12 63Z',
  glass: 'M65 40C75 32.5 85 28.5 97 28.5H118V40ZM123 28.5H150V40H123ZM155 28.5H175C178 28.5 180 29.5 181 31.5L185 40H155Z',
};
const SUV = {
  body: 'M12 63H34A16 16 0 0 1 66 63H142A16 16 0 0 1 174 63H188C191 63 192 61 192 58V46C192 43 191 41 189 39L185.5 21C185 18.5 182.5 16.5 179 16.5H86C80 16.5 76 18 72 22L59 37L23 41.5C14 42.5 10 46 10 52V60C10 62 11 63 12 63Z',
  glass: 'M65 36.5L76 24C78 21.5 80 20.5 83 20.5H112V36.5ZM117 20.5H151V36.5H117ZM156 20.5H177.5C179.5 20.5 181 21.5 181.5 23.5L184 36.5H156Z',
};
const COUPE = {
  body: 'M12 63H34A16 16 0 0 1 66 63H142A16 16 0 0 1 174 63H189C192 63 193 61 193 58V54C193 50 191 48 187 47.5L167 44.5C153 33 139 28.5 121 28.5H106C90 28.5 76 34 63 42L22 46.5C14 47.5 9 50.5 9 56V60C9 62 10 63 12 63Z',
  glass: 'M70 41.5C81 35.5 92 32 105 32H115V41.5ZM120 32H121C136 32 147 36 158 41.5H120Z',
};
const PICKUP = {
  body: 'M12 63H34A16 16 0 0 1 66 63H142A16 16 0 0 1 174 63H190C192 63 193 62 193 60V42.5H116V22C116 18.5 114 16.5 110 16.5H84C79 16.5 75 18 72 21.5L59 37L23 41.5C14 42.5 10 46 10 52V60C10 62 11 63 12 63Z',
  glass: 'M65 36.5L75 24C77 21.5 79 20.5 82 20.5H94V36.5ZM99 20.5H109C110.5 20.5 111.5 21.5 111.5 23V36.5H99Z',
};

const SHAPES: Record<BodyType, { body: string; glass: string }> = {
  SEDAN,
  HATCH,
  SUV,
  WAGON,
  COUPE,
  CONVERTIBLE: COUPE,
  PICKUP,
};
