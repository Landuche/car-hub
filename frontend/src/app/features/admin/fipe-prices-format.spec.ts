import { normalizeMonth, parsePrice, parsePrices } from './fipe-prices-format';

describe('parsePrices (histórico FIPE por arquivo)', () => {
  it('lê CSV com ; e formatos brasileiros', () => {
    const csv = '﻿fipeCode;year;month;price\n005540-9;2026;2025-11;98500,00\n005540-9;2026;12/2025;"97.900,50"\n';
    const { rows, errors } = parsePrices('h.csv', csv);
    expect(errors).toEqual([]);
    expect(rows).toEqual([
      { fipeCode: '005540-9', year: 2026, month: '2025-11', price: 98500 },
      { fipeCode: '005540-9', year: 2026, month: '2025-12', price: 97900.5 },
    ]);
  });

  it('aponta linha e campo errados', () => {
    const csv = 'fipeCode,year,month,price\n5540-9,2026,2025-13,abc\n';
    const { rows, errors } = parsePrices('h.csv', csv);
    expect(rows).toEqual([]);
    expect(errors.length).toBe(3);
    expect(errors[0]).toContain('linha 2');
  });

  it('recusa coluna desconhecida ou faltando', () => {
    const { errors } = parsePrices('h.csv', 'fipeCode;ano;month;price\n005540-9;2026;2025-11;1\n');
    expect(errors).toEqual(['Falta a coluna "year".', 'Coluna desconhecida: "ano".']);
  });

  it('aceita JSON em lista ou { prices }', () => {
    const one = { fipeCode: '001494-0', year: 2026, month: '2026-01', price: 80000 };
    expect(parsePrices('h.json', JSON.stringify([one])).rows).toEqual([one]);
    expect(parsePrices('h.json', JSON.stringify({ prices: [one] })).rows).toEqual([one]);
  });

  it('normaliza mês e preço', () => {
    expect(normalizeMonth('2025-3')).toBe('2025-03');
    expect(normalizeMonth('3/2025')).toBe('2025-03');
    expect(normalizeMonth('2025-00')).toBeNull();
    expect(parsePrice('R$ 1.234.567,89')).toBe(1234567.89);
    expect(parsePrice('21.500')).toBe(21500);
    expect(parsePrice('21500.5')).toBe(21500.5);
    expect(parsePrice('1,234')).toBeNull();
    expect(parsePrice('0')).toBeNull();
  });
});
