import { FipePriceRow } from '../../core/admin/admin.api';
import { csvRows } from './import-format';

export const MAX_PRICE_ROWS = 5000;

export interface ParsedPrices {
  rows: FipePriceRow[];
  errors: string[];
}

const COLUMNS = ['fipeCode', 'year', 'month', 'price'] as const;

/**
 * Histórico FIPE antigo por arquivo. CSV com cabeçalho fipeCode;year;month;price
 * (ou JSON: lista dessas linhas ou { prices: [...] }).
 * Aceita mês "2025-03" ou "03/2025" e preço "21500.50", "21.500,50" ou "R$ 21.500,50".
 */
export function parsePrices(fileName: string, text: string): ParsedPrices {
  const clean = text.replace(/^﻿/, '');
  const looksJson = fileName.toLowerCase().endsWith('.json') || /^\s*[[{]/.test(clean);
  const out = looksJson ? fromJson(clean) : fromCsv(clean);
  if (!out.errors.length && !out.rows.length) out.errors.push('Nenhuma linha encontrada.');
  if (out.rows.length > MAX_PRICE_ROWS) out.errors.push(`Máximo de ${MAX_PRICE_ROWS} linhas por arquivo.`);
  return out;
}

function fromJson(text: string): ParsedPrices {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { rows: [], errors: [`JSON inválido: ${(e as Error).message}`] };
  }
  const list = Array.isArray(data) ? data : (data as { prices?: unknown })?.prices;
  if (!Array.isArray(list)) return { rows: [], errors: ['Esperava uma lista ou { "prices": [...] }.'] };
  const errors: string[] = [];
  const rows = list.flatMap((item, i) => {
    const r = item as Record<string, unknown>;
    const row = toRow(String(r?.['fipeCode'] ?? ''), String(r?.['year'] ?? ''), String(r?.['month'] ?? ''),
      String(r?.['price'] ?? ''), `item ${i + 1}`, errors);
    return row ? [row] : [];
  });
  return { rows, errors };
}

function fromCsv(text: string): ParsedPrices {
  const first = text.split(/\r?\n/, 1)[0] ?? '';
  const sep = (first.match(/;/g)?.length ?? 0) >= (first.match(/,/g)?.length ?? 0) ? ';' : ',';
  const table = csvRows(text, sep).filter((r) => r.some((c) => c.trim() !== ''));
  if (table.length < 2) return { rows: [], errors: ['O CSV precisa de um cabeçalho e pelo menos uma linha.'] };
  const header = table[0].map((h) => h.trim());
  const idx = COLUMNS.map((c) => header.indexOf(c));
  const missing = COLUMNS.filter((_, i) => idx[i] < 0);
  const extra = header.filter((h) => h && !(COLUMNS as readonly string[]).includes(h));
  if (missing.length || extra.length) {
    return {
      rows: [],
      errors: [
        ...missing.map((c) => `Falta a coluna "${c}".`),
        ...extra.map((c) => `Coluna desconhecida: "${c}".`),
      ],
    };
  }
  const errors: string[] = [];
  const rows = table.slice(1).flatMap((cells, i) => {
    const get = (k: number) => (cells[idx[k]] ?? '').trim();
    const row = toRow(get(0), get(1), get(2), get(3), `linha ${i + 2}`, errors);
    return row ? [row] : [];
  });
  return { rows, errors };
}

function toRow(code: string, yearRaw: string, monthRaw: string, priceRaw: string, where: string,
               errors: string[]): FipePriceRow | null {
  const before = errors.length;
  const fipeCode = code.trim();
  if (!/^\d{6}-\d$/.test(fipeCode)) errors.push(`${where}: fipeCode "${code}" fora do formato 001234-5.`);
  const year = Number(yearRaw);
  if (!Number.isInteger(year) || year < 1900 || year > 2100) errors.push(`${where}: year "${yearRaw}" inválido.`);
  const month = normalizeMonth(monthRaw);
  if (!month) errors.push(`${where}: month "${monthRaw}" (use 2025-03 ou 03/2025).`);
  const price = parsePrice(priceRaw);
  if (price === null) errors.push(`${where}: price "${priceRaw}" (use 21500.50 ou 21.500,50).`);
  return errors.length > before ? null : { fipeCode, year, month: month!, price: price! };
}

/** "2025-3", "2025-03" ou "03/2025" → "2025-03". */
export function normalizeMonth(raw: string): string | null {
  const s = raw.trim();
  let m = /^(\d{4})-(\d{1,2})$/.exec(s);
  let y: number, mo: number;
  if (m) {
    [y, mo] = [Number(m[1]), Number(m[2])];
  } else if ((m = /^(\d{1,2})\/(\d{4})$/.exec(s))) {
    [y, mo] = [Number(m[2]), Number(m[1])];
  } else {
    return null;
  }
  return mo >= 1 && mo <= 12 ? `${y}-${String(mo).padStart(2, '0')}` : null;
}

/** Reais com até 2 casas, no formato brasileiro ou com ponto decimal. */
export function parsePrice(raw: string): number | null {
  let s = raw.replace(/R\$|\s/g, '');
  if (!s) return null;
  if (s.includes(',')) {
    s = s.replace(/\./g, '').replace(',', '.'); // 21.500,50
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, ''); // 21.500 (milhar sem centavos)
  }
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}
