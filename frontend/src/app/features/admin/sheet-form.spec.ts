import { TechnicalSheet } from '../../core/api/catalog.models';
import { parseNum, toFormState, toSheetInput } from './sheet-form';

describe('parseNum', () => {
  it('accepts pt-BR decimals and thousand separators in integers', () => {
    expect(parseNum('10,5', false)).toBe(10.5);
    expect(parseNum('10.5', false)).toBe(10.5);
    expect(parseNum('1.998', true)).toBe(1998);
    expect(parseNum(' 6000 ', true)).toBe(6000);
  });

  it('rejects junk and fractional integers', () => {
    expect(parseNum('abc', false)).toBeNull();
    expect(parseNum('1,5', true)).toBeNull();
    expect(parseNum('10,5,1', false)).toBeNull();
  });
});

describe('sheet form round trip', () => {
  const sheet: TechnicalSheet = {
    performance: { topSpeedKmh: 190, accel0To100S: 10.5 },
    engine: { powerCv: 140, powerRpm: 6300, cylinderArrangement: 'INLINE' },
    drive: {},
    chassis: { tiresFront: '205/55 R16' },
    dimensions: {},
    equipment: {},
    consumption: [{ energy: 'GASOLINE', city: 10.2, highway: null, unit: 'km/l' }],
  };

  it('shows decimals with comma and empties as blank', () => {
    const state = toFormState(sheet);
    expect(state.values['performance.accel0To100S']).toBe('10,5');
    expect(state.values['engine.torqueKgfm']).toBe('');
    expect(state.consumption[0]).toEqual({ energy: 'GASOLINE', city: '10,2', highway: '' });
  });

  it('sends nulls for blanks and numbers for numeric fields', () => {
    const { sheet: out, errors } = toSheetInput(toFormState(sheet));
    expect(errors).toEqual({});
    expect(out.performance).toEqual({ topSpeedKmh: 190, accel0To100S: 10.5 });
    expect(out.engine['powerCv']).toBe(140);
    expect(out.engine['torqueKgfm']).toBeNull();
    expect(out.engine['cylinderArrangement']).toBe('INLINE');
    expect(out.consumption).toEqual([{ energy: 'GASOLINE', city: 10.2, highway: null }]);
  });

  it('flags typos per field before calling the server', () => {
    const state = toFormState(sheet);
    state.values['engine.powerCv'] = '140cv';
    state.consumption.push({ energy: 'ETHANOL', city: '', highway: '' });
    const { errors } = toSheetInput(state);
    expect(Object.keys(errors)).toEqual(['engine.powerCv', 'consumption[1].city']);
  });
});
