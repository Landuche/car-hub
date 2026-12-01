import { TechnicalSheet } from '../../core/api/catalog.models';
import { fillSheet } from './sheet-schema';

const empty = (): TechnicalSheet => ({
  performance: {}, engine: {}, drive: {}, chassis: {}, dimensions: {}, equipment: {}, consumption: [],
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

  it('formats power and torque at a single rpm', () => {
    const s = empty();
    s.engine = { powerCv: 140, powerRpm: 6300, torqueKgfm: 17.7 };
    expect(row(s, 'power')).toBe('140 cv a 6.300 rpm');
    expect(row(s, 'torque')).toBe('17,7 kgfm');
  });

  it('puts flex ethanol figures on a child row and tags the main row as gasoline', () => {
    const s = empty();
    s.engine = { powerCv: 116, powerCvEthanol: 120, torqueKgfm: 16.8, torqueKgfmEthanol: 17.6 };
    const rows = fillSheet(s).find((x) => x.section.id === 'engine')!.rows;
    expect(rows.map((r) => [r.field.label, r.value, r.note ?? null, !!r.field.sub])).toEqual([
      ['Potência máxima', '116 cv', 'gasolina', false],
      ['com etanol', '120 cv', null, true],
      ['Torque máximo', '16,8 kgfm', 'gasolina', false],
      ['com etanol', '17,6 kgfm', null, true],
    ]);
  });

  it('leaves non-flex engines with a single untagged row', () => {
    const s = empty();
    s.engine = { powerCv: 140 };
    const rows = fillSheet(s).find((x) => x.section.id === 'engine')!.rows;
    expect(rows.map((r) => [r.field.key, r.note ?? null])).toEqual([['power', null]]);
  });

  it('lists one consumption row per energy, with its own unit', () => {
    const s = empty();
    s.consumption = [
      { energy: 'GASOLINE', city: 9.8, highway: 13, unit: 'km/l' },
      { energy: 'ELECTRICITY', city: 6.5, highway: null, unit: 'km/kWh' },
    ];
    const consumption = fillSheet(s).find((x) => x.section.id === 'consumption')!;
    expect(consumption.rows.map((r) => `${r.field.label}: ${r.value} ${r.field.unit}`)).toEqual([
      'Urbano (gasolina): 9,8 km/l',
      'Rodoviário (gasolina): 13 km/l',
      'Urbano (eletricidade): 6,5 km/kWh',
    ]);
  });

  it('uses pt-BR number format', () => {
    const s = empty();
    s.dimensions = { lengthMm: 4471 };
    s.engine = { compressionRatio: 10.5 };
    expect(row(s, 'lengthMm')).toBe('4.471');
    expect(row(s, 'compressionRatio')).toBe('10,5:1');
  });
});
