import { csvRows, parseImport } from './import-format';

describe('parseImport (JSON)', () => {
  it('accepts { versions: [...] } and a bare list', () => {
    expect(parseImport('a.json', '{"versions":[{"brand":"X","model":"Y","year":2020,"name":"Z"}]}').items).toHaveLength(1);
    expect(parseImport('a.json', '[{"brand":"X","model":"Y","year":2020,"name":"Z"}]').items).toHaveLength(1);
  });

  it('flags unknown keys at every level instead of dropping them silently', () => {
    const { errors } = parseImport(
      'a.json',
      JSON.stringify({
        versions: [
          {
            brand: 'X', model: 'Y', year: 2020, name: 'Z', color: 'red',
            sheet: { engine: { powerHP: 100 }, wheels: {}, consumption: [{ energy: 'GASOLINE', mpg: 30 }] },
          },
        ],
      }),
    );
    expect(errors).toEqual([
      'item 1: campo desconhecido "color"',
      'item 1: campo desconhecido "sheet.engine.powerHP"',
      'item 1: seção desconhecida "sheet.wheels"',
      'item 1: campo desconhecido "sheet.consumption[0].mpg"',
    ]);
  });

  it('reports broken JSON', () => {
    expect(parseImport('a.json', '{"versions": [').errors[0]).toContain('JSON inválido');
  });
});

describe('parseImport (CSV)', () => {
  it('maps dotted headers to the nested format, with pt-BR numbers and ; separator', () => {
    const csv = [
      'brand;model;bodyType;year;name;fuel;engine.powerCv;engine.cylinderArrangement;consumption.GASOLINE.city;consumption.ETHANOL.city',
      'Marca;Modelo;HATCH;2020;1.0;FLEX;75,5;inline;13,0;9',
    ].join('\r\n');
    const { items, errors } = parseImport('carros.csv', csv);
    expect(errors).toEqual([]);
    expect(items[0]).toEqual({
      brand: 'Marca', model: 'Modelo', bodyType: 'HATCH', year: 2020, name: '1.0', fuel: 'FLEX',
      sheet: {
        engine: { powerCv: 75.5, cylinderArrangement: 'INLINE' },
        consumption: [
          { energy: 'GASOLINE', city: 13, highway: null },
          { energy: 'ETHANOL', city: 9, highway: null },
        ],
      },
    });
  });

  it('skips empty cells and flags unknown columns and bad numbers', () => {
    const csv = 'brand,model,year,name,engine.powerHP,dimensions.weightKg\nA,B,20x0,C,,1.200\n';
    const { items, errors } = parseImport('x.csv', csv);
    expect(errors).toEqual(['Coluna desconhecida: "engine.powerHP"', 'linha 2, coluna "year": "20x0" não é um número inteiro']);
    expect(items[0]).toEqual({ brand: 'A', model: 'B', name: 'C', sheet: { dimensions: { weightKg: 1200 } } });
  });

  it('handles quotes, escaped quotes and commas inside cells', () => {
    expect(csvRows('a,"b, c","d ""e"""\n', ',')).toEqual([['a', 'b, c', 'd "e"']]);
  });
});
