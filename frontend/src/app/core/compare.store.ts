import { Injectable, computed, effect, signal } from '@angular/core';
import { VersionDetail } from './api/catalog.models';

export const MAX_COMPARE = 4;
const KEY = 'carhub.compare';
const DISMISSED_KEY = 'carhub.compare.trayClosed';

/** Item escolhido para comparar, com o mínimo para mostrar na bandeja. */
export interface CompareItem {
  id: number;
  label: string;
}

/** "Civic LXS 1.8 AT 2010" — rótulo curto da bandeja e do título. */
export const versionLabel = (v: VersionDetail): string => `${v.model.name} ${v.name} ${v.year}`;

/**
 * Seleção do comparativo (até 4 versões). Vive no navegador só como
 * conveniência: o link /comparar?v=1,2,3 é o que vale para compartilhar.
 */
@Injectable({ providedIn: 'root' })
export class CompareStore {
  private readonly _items = signal<CompareItem[]>(load());

  readonly items = this._items.asReadonly();
  readonly ids = computed(() => this._items().map((i) => i.id));
  readonly count = computed(() => this._items().length);
  readonly full = computed(() => this._items().length >= MAX_COMPARE);

  /** Bandeja fechada no X. Volta a abrir ao adicionar um carro ou ao entrar no comparativo. */
  private readonly _trayClosed = signal(readFlag());
  readonly trayClosed = this._trayClosed.asReadonly();

  constructor() {
    effect(() => save(this._items()));
    effect(() => writeFlag(this._trayClosed()));
  }

  closeTray(): void {
    this._trayClosed.set(true);
  }

  openTray(): void {
    this._trayClosed.set(false);
  }

  has(id: number): boolean {
    return this._items().some((i) => i.id === id);
  }

  add(item: CompareItem): void {
    if (this.has(item.id) || this.full()) return;
    this._items.update((list) => [...list, item]);
    this._trayClosed.set(false);
  }

  remove(id: number): void {
    this._items.update((list) => list.filter((i) => i.id !== id));
  }

  toggle(item: CompareItem): void {
    if (this.has(item.id)) this.remove(item.id);
    else this.add(item);
  }

  /** Alinha a seleção com o que está na tela do comparativo (ex.: link compartilhado). */
  replace(items: CompareItem[]): void {
    const next = items.slice(0, MAX_COMPARE);
    const same =
      next.length === this._items().length &&
      next.every((it, i) => it.id === this._items()[i].id && it.label === this._items()[i].label);
    if (!same) this._items.set(next);
  }

  clear(): void {
    this._items.set([]);
  }
}

function load(): CompareItem[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(raw)
      ? raw.filter((i) => Number.isInteger(i?.id) && typeof i?.label === 'string').slice(0, MAX_COMPARE)
      : [];
  } catch {
    return [];
  }
}

function readFlag(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

function writeFlag(closed: boolean): void {
  try {
    if (closed) localStorage.setItem(DISMISSED_KEY, '1');
    else localStorage.removeItem(DISMISSED_KEY);
  } catch {
    /* sem storage: vale só nesta aba */
  }
}

function save(items: CompareItem[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    /* modo privado / storage bloqueado: segue só em memória */
  }
}
