import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, input, signal } from '@angular/core';
import { num } from '../format';

/**
 * Número que conta de 0 até o valor quando aparece na tela (meio segundo).
 * Sem animação para quem pediu menos movimento; o texto final é sempre o real.
 */
@Component({
  selector: 'app-count-up',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span aria-hidden="true">{{ shown() ?? final() }}</span><span class="sr-only">{{ final() }}</span>`,
})
export class CountUp {
  readonly value = input.required<number>();
  readonly decimals = input(0);

  /** null = mostra o valor final (antes de animar, ou sem animação). */
  protected readonly shown = signal<string | null>(null);
  protected readonly final = () => num(this.value(), this.decimals());

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private frame = 0;
  private io?: IntersectionObserver;

  constructor() {
    afterNextRender(() => {
      const reduce = matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reduce || typeof IntersectionObserver === 'undefined') return;
      this.shown.set(num(0, this.decimals()));
      this.io = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting) return;
        this.io?.disconnect();
        this.run();
      });
      this.io.observe(this.host.nativeElement);
    });
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(this.frame);
      this.io?.disconnect();
    });
  }

  private run(): void {
    const target = this.value();
    const start = performance.now();
    const duration = 650;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      this.shown.set(num(target * eased, this.decimals()));
      if (t < 1) this.frame = requestAnimationFrame(step);
      else this.shown.set(null);
    };
    this.frame = requestAnimationFrame(step);
  }
}
