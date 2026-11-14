import { Injectable } from '@angular/core';
import { VersionSummary } from '../../core/api/catalog.models';

export interface SearchSnapshot {
  /** Filtro (sem página) a que a lista pertence. */
  key: string;
  items: VersionSummary[];
  /** Última página carregada. */
  page: number;
  total: number;
  totalPages: number;
}

/**
 * Lembra a lista da rolagem infinita ao sair da home. Ao voltar (botão voltar)
 * com o mesmo filtro, a página recupera os itens e a posição em vez de começar do zero.
 */
@Injectable({ providedIn: 'root' })
export class SearchMemory {
  private snapshot: SearchSnapshot | null = null;

  save(s: SearchSnapshot): void {
    this.snapshot = s;
  }

  /** Devolve (e consome) o que foi guardado para este filtro. */
  take(key: string): SearchSnapshot | null {
    const s = this.snapshot;
    this.snapshot = null;
    return s && s.key === key ? s : null;
  }
}
