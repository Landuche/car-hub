import { marks } from './featured-compare';

describe('featured compare marks', () => {
  it('colors three places green, yellow and red', () => {
    expect(marks([140, 193, 170], false)).toEqual(['WORST', 'BEST', 'MID']);
    expect(marks([9.8, 7.6, 11.2], true)).toEqual(['MID', 'BEST', 'WORST']);
  });

  it('uses only green and red with two distinct values, and ties share the color', () => {
    expect(marks([200, 200, 180], false)).toEqual(['BEST', 'BEST', 'WORST']);
  });

  it('leaves missing values and all-equal rows without color', () => {
    expect(marks([140, null, 170], false)).toEqual(['WORST', null, 'BEST']);
    expect(marks([5, 5], false)).toEqual([null, null]);
  });
});
