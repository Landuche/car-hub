import { Injectable, signal } from '@angular/core';
import { ApiProblem, toProblem } from './api/problem';

/**
 * Aviso de erro global (canto da tela) para ações rápidas que não têm um lugar
 * próprio para a mensagem: botões de garagem, moderação, foto... Some sozinho.
 */
@Injectable({ providedIn: 'root' })
export class Notice {
  private readonly _current = signal<ApiProblem | null>(null);
  readonly current = this._current.asReadonly();
  private timer: ReturnType<typeof setTimeout> | undefined;

  error(e: unknown): void {
    this._current.set(toProblem(e));
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this._current.set(null), 6000);
  }

  dismiss(): void {
    clearTimeout(this.timer);
    this._current.set(null);
  }
}
