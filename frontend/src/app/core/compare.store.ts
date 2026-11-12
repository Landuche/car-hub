import { Injectable, computed, effect, signal } from '@angular/core';
import { VersionDetail } from './api/catalog.models';

export const MAX_COMPARE = 3;
const KEY = 'carhub.compare';

/** Item escolhido para comparar, com o mínimo para mostrar na bandeja. */
export interface CompareItem {
  id: number;
  label: string;
}

/** "Civic LXS 1.8 AT 2010" — rótulo curto da bandeja e do título. */
export const versionLabel = (v: VersionDetail): string => `${v.model.name} ${v.name} ${v.year}`;

/**
 * Seleção do comparativo (até 3 versões). Vive no navegador só como
 * conveniência: o link /comparar?v=1,2,3 é o que vale para compartilhar.
 */
@Injectable({ providedIn: 'root' })
export class CompareStore {
  private readonly _items = signal<CompareItem[]>(load());

  readonly items = this._items.asReadonly();
  readonly ids = computed(() => this._items().map((i) => i.id));
  readonly count = computed(() => this._items().length);
  readonly full = computed(() => this._items().length >= MAX_COMPARE);

  constructor() {
    effect(() => save(this._items()));
  }

  has(id: number): boolean {
    return this._items().some((i) => i.id === id);
  }

  add(item: CompareItem): void {
    if (this.has(item.id) || this.full()) return;
    this._items.update((list) => [...list, item]);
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

function save(items: CompareItem[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    /* modo privado / storage bloqueado: segue só em memória */
  }
}
