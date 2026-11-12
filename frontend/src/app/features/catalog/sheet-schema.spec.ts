import { TechnicalSheet } from '../../core/api/catalog.models';
import { fillSheet } from './sheet-schema';

const empty = (): TechnicalSheet => ({
  performance: {}, engine: {}, drive: {}, chassis: {}, dimensions: {}, consumption: {},
});

function row(sheet: TechnicalSheet, key: string): string | undefined {
  return fillSheet(sheet).flatMap((s) => s.rows).find((r) => r.field.key === key)?.value;
}

describe('fillSheet', () => {
  it('omits empty fields instead of rendering dashes', () => {
    expect(fillSheet(empty()).every((s) => s.rows.length === 0)).toBe(true);
  });

  it('joins cylinders and arrangement', () => {
    const s = empty();
    s.engine = { cylinders: 6, cylinderArrangement: 'INLINE' };
    expect(row(s, 'cylinders')).toBe('6 em linha');
  });

  it('formats flex power with both fuels and an rpm range', () => {
    const s = empty();
    s.engine = { powerCv: 140, powerEthanolCv: 138.5, powerRpmFrom: 6200, powerRpmTo: 6300 };
    expect(row(s, 'power')).toBe('140 cv (G) / 138,5 cv (E) a 6.200–6.300 rpm');
  });

  it('uses pt-BR number format', () => {
    const s = empty();
    s.dimensions = { lengthMm: 4471 };
    s.engine = { compressionRatio: 10.5 };
    expect(row(s, 'lengthMm')).toBe('4.471');
    expect(row(s, 'compressionRatio')).toBe('10,5:1');
  });
});
