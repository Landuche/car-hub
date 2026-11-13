import { SHEET_FORM, parseNum } from './sheet-form';

/**
 * Lê o arquivo de importação (JSON ou CSV) e devolve o corpo de
 * POST /api/admin/import. Formato: docs/importacao.md.
 *
 * O backend ignora campos desconhecidos; aqui eles viram erro antes de
 * enviar, para um "engine.powerHP" não sumir em silêncio.
 */
export type ImportItem = Record<string, unknown>;

export interface ParsedImport {
  items: ImportItem[];
  /** Problemas que impedem o envio (campo desconhecido, número inválido...). */
  errors: string[];
}

export const MAX_IMPORT = 500;

const ROOT_FIELDS = ['brand', 'brandCountry', 'model', 'bodyType', 'year', 'name', 'generation', 'fuel', 'origin', 'fipeCode'];
const ENERGIES = ['GASOLINE', 'ETHANOL', 'DIESEL', 'ELECTRICITY'];
const SECTIONS = new Map(SHEET_FORM.map((s) => [s.id as string, new Map(s.fields.map((f) => [f.key.split('.')[1], f.kind]))]));

export function parseImport(fileName: string, text: string): ParsedImport {
  const clean = text.replace(/^﻿/, '');
  const isJson = fileName.toLowerCase().endsWith('.json') || /^\s*[[{]/.test(clean);
  const parsed = isJson ? fromJson(clean) : fromCsv(clean);
  if (parsed.items.length > MAX_IMPORT) {
    parsed.errors.unshift(`O arquivo tem ${parsed.items.length} versões; o máximo por vez é ${MAX_IMPORT}.`);
  }
  if (!parsed.items.length && !parsed.errors.length) parsed.errors.push('Nenhuma versão encontrada no arquivo.');
  return parsed;
}

// ---- JSON --------------------------------------------------------------------

function fromJson(text: string): ParsedImport {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { items: [], errors: [`JSON inválido: ${(e as Error).message}`] };
  }
  const list = Array.isArray(data) ? data : (data as { versions?: unknown })?.versions;
  if (!Array.isArray(list)) {
    return { items: [], errors: ['O JSON precisa ser { "versions": [ ... ] } (ou uma lista de versões).'] };
  }
  const errors: string[] = [];
  list.forEach((item, i) => errors.push(...unknownKeys(item, `item ${i + 1}`)));
  return { items: list as ImportItem[], errors };
}

/** Aponta chaves que o backend não conhece (em qualquer nível). */
export function unknownKeys(item: unknown, where: string): string[] {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return [`${where}: não é um objeto`];
  const errors: string[] = [];
  for (const [key, value] of Object.entries(item)) {
    if (key === 'sheet') {
      if (value === null || value === undefined) continue;
      if (typeof value !== 'object' || Array.isArray(value)) {
        errors.push(`${where}: "sheet" precisa ser um objeto`);
        continue;
      }
      for (const [sec, fields] of Object.entries(value as object)) {
        if (sec === 'consumption') {
          if (fields === null) continue;
          if (!Array.isArray(fields)) {
            errors.push(`${where}: "sheet.consumption" precisa ser uma lista`);
            continue;
          }
          fields.forEach((row, j) => {
            for (const k of Object.keys(row ?? {})) {
              if (!['energy', 'city', 'highway'].includes(k)) errors.push(`${where}: campo desconhecido "sheet.consumption[${j}].${k}"`);
            }
          });
          continue;
        }
        const known = SECTIONS.get(sec);
        if (!known) {
          errors.push(`${where}: seção desconhecida "sheet.${sec}"`);
          continue;
        }
        for (const k of Object.keys((fields as object) ?? {})) {
          if (!known.has(k)) errors.push(`${where}: campo desconhecido "sheet.${sec}.${k}"`);
        }
      }
    } else if (!ROOT_FIELDS.includes(key)) {
      errors.push(`${where}: campo desconhecido "${key}"`);
    }
  }
  return errors;
}

// ---- CSV ---------------------------------------------------------------------

/** Cabeçalho com os caminhos do JSON: brand, engine.powerCv, consumption.GASOLINE.city... */
function fromCsv(text: string): ParsedImport {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows = csvRows(text, sep).filter((r) => r.some((c) => c.trim() !== ''));
  if (rows.length < 2) return { items: [], errors: ['O CSV precisa de um cabeçalho e pelo menos uma linha.'] };

  const header = rows[0].map((h) => h.trim());
  const errors: string[] = [];
  const columns = header.map((h) => {
    const col = describeColumn(h);
    if (!col) errors.push(`Coluna desconhecida: "${h}"`);
    return col;
  });

  const items = rows.slice(1).map((cells, r) => {
    const item: ImportItem = {};
    const sheet: Record<string, Record<string, unknown>> = {};
    const consumption = new Map<string, { energy: string; city: number | null; highway: number | null }>();
    columns.forEach((col, c) => {
      const raw = (cells[c] ?? '').trim();
      if (!col || raw === '') return;
      const where = `linha ${r + 2}, coluna "${header[c]}"`;
      const value = convert(raw, col.kind, where, errors);
      if (value === undefined) return;
      if (col.type === 'root') item[col.field] = value;
      else if (col.type === 'sheet') (sheet[col.section] ??= {})[col.field] = value;
      else {
        const row = consumption.get(col.energy) ?? { energy: col.energy, city: null, highway: null };
        row[col.field] = value as number;
        consumption.set(col.energy, row);
      }
    });
    if (consumption.size) (sheet as Record<string, unknown>)['consumption'] = [...consumption.values()];
    if (Object.keys(sheet).length) item['sheet'] = sheet;
    return item;
  });
  return { items, errors };
}

type Column =
  | { type: 'root'; field: string; kind: Kind }
  | { type: 'sheet'; section: string; field: string; kind: Kind }
  | { type: 'consumption'; energy: string; field: 'city' | 'highway'; kind: Kind };
type Kind = 'int' | 'dec' | 'text' | 'enum';

function describeColumn(h: string): Column | null {
  if (ROOT_FIELDS.includes(h)) return { type: 'root', field: h, kind: h === 'year' ? 'int' : 'text' };
  const parts = h.split('.');
  if (parts.length === 3 && parts[0] === 'consumption' && ENERGIES.includes(parts[1]) && ['city', 'highway'].includes(parts[2])) {
    return { type: 'consumption', energy: parts[1], field: parts[2] as 'city' | 'highway', kind: 'dec' };
  }
  if (parts.length === 2) {
    const kind = SECTIONS.get(parts[0])?.get(parts[1]);
    if (kind) return { type: 'sheet', section: parts[0], field: parts[1], kind };
  }
  return null;
}

function convert(raw: string, kind: Kind, where: string, errors: string[]): unknown {
  if (kind === 'int' || kind === 'dec') {
    const n = parseNum(raw, kind === 'int');
    if (n === null) {
      errors.push(`${where}: "${raw}" não é ${kind === 'int' ? 'um número inteiro' : 'um número'}`);
      return undefined;
    }
    return n;
  }
  return kind === 'enum' ? raw.toUpperCase() : raw;
}

/** CSV com aspas ("a, b"), aspas escapadas ("") e quebras de linha dentro de aspas. */
export function csvRows(text: string, sep: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === sep) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** "Honda Civic LXS 1.8 AT 2010" para a pré-visualização. */
export function itemLabel(item: ImportItem): string {
  return [item['brand'], item['model'], item['name'], item['year']].filter((x) => x !== undefined && x !== '').join(' ');
}
