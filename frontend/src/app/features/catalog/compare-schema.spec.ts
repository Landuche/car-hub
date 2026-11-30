import { VersionDetail } from '../../core/api/catalog.models';
import { fillComparison } from './compare-schema';

/** Versão mínima para teste — números inventados. */
export function fakeVersion(id: number, patch: { engine?: Record<string, unknown>; dims?: Record<string, unknown>; metrics?: Partial<VersionDetail['metrics']> } = {}): VersionDetail {
  return {
    id,
    brand: { id: 1, name: 'Marca', slug: 'marca', country: null },
    model: { id: 1, brandId: 1, name: `Modelo ${id}`, slug: `m${id}`, bodyType: 'SEDAN' },
    name: `V${id}`,
    slug: `v${id}`,
    year: 2000 + id,
    generation: null,
    fuel: 'GASOLINE',
    origin: null,
    fipeCode: null,
    photoUrl: null,
    sheet: { performance: {}, engine: patch.engine ?? {}, drive: {}, chassis: {}, dimensions: patch.dims ?? {}, equipment: {}, consumption: [] },
    metrics: {
      weightToPowerKgPerCv: null, weightToTorqueKgPerKgfm: null, specificPowerCvPerL: null,
      specificTorqueKgfmPerL: null, unitDisplacementCc: null, sidewallFrontMm: null,
      bestCity: null, bestHighway: null, range: [],
      ...patch.metrics,
    },
    fipePriceCents: null,
    fipeMonth: null,
    ratingCriteria: {},
    photos: [],
    ownerPhotos: [],
    ratingAverage: null,
    ratingCount: 0,
  };
}

const keys = (sections: ReturnType<typeof fillComparison>) => sections.flatMap((s) => s.rows.map((r) => r.row.key));

describe('fillComparison', () => {
  const a = fakeVersion(1, { engine: { powerCv: 140, cylinders: 4 }, dims: { weightKg: 1200 } });
  const b = fakeVersion(2, { engine: { powerCv: 193, cylinders: 4 } });

  it('uses the same keys as the backend marks', () => {
    const marks = { 'engine.power': ['WORST', 'BEST'] as const };
    const power = fillComparison([a, b], { ...marks } as never, false)
      .flatMap((s) => s.rows)
      .find((r) => r.row.key === 'engine.power')!;
    expect(power.cells.map((c) => c?.text)).toEqual(['140 cv', '193 cv']);
    expect(power.marks).toEqual(['WORST', 'BEST']);
  });

  it('drops rows nobody has and keeps rows only one car has', () => {
    const k = keys(fillComparison([a, b], {}, false));
    expect(k).toContain('dimensions.weightKg');
    expect(k).not.toContain('performance.topSpeedKmh');
  });

  it('"only differences" hides rows where every car matches', () => {
    const k = keys(fillComparison([a, b], {}, true));
    expect(k).toContain('engine.power');
    expect(k).not.toContain('engine.cylinders');
  });

  it('shows the best consumption with its energy as a note', () => {
    const c = fakeVersion(3, { metrics: { bestCity: { energy: 'ETHANOL', value: 7.5, unit: 'km/l' } } });
    const row = fillComparison([c], {}, false).flatMap((s) => s.rows).find((r) => r.row.key === 'consumption.city')!;
    expect(row.cells[0]).toEqual({ text: '7,5', unit: 'km/l', note: 'etanol' });
  });
});
