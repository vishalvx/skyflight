import { describe, expect, it } from 'vitest';
import { SEASONS } from '../rules/season';
import { modelsFor, mountainsFor } from './nature';

// The brief: "Season buttons swap autumn and bare winter trees and snowy mountains."
describe('seasonal models', () => {
  it('draws broad-leaved trees green in spring and summer, autumn-coloured in autumn and bare in winter', () => {
    expect(modelsFor('broad', 'spring')).toEqual(['tree-broadleaf', 'tree-broadleaf-b']);
    expect(modelsFor('broad', 'summer')).toEqual(['tree-broadleaf', 'tree-broadleaf-b']);
    expect(modelsFor('broad', 'autumn')).toEqual(['tree-autumn']);
    expect(modelsFor('broad', 'winter')).toEqual(['tree-bare', 'tree-bare-b']);
  });

  it('keeps pines in every season', () => {
    for (const s of SEASONS) expect(modelsFor('pine', s)).toEqual(['tree-pine', 'tree-pine-b']);
  });

  it('leaves grass and flowers out of the winter and flowers out of autumn', () => {
    expect(modelsFor('grass', 'winter')).toEqual([]);
    expect(modelsFor('flower', 'winter')).toEqual([]);
    expect(modelsFor('flower', 'autumn')).toEqual([]);
    expect(modelsFor('flower', 'spring')).toEqual(['flowers']);
  });

  it('swaps the ring of mountains for snowy peaks in winter only', () => {
    expect(mountainsFor('winter')).toEqual(['mountain-snow-a', 'mountain-snow-b']);
    for (const s of ['spring', 'summer', 'autumn'] as const) expect(mountainsFor(s)).toEqual(['mountain-a', 'mountain-b', 'mountain-c', 'mountain-d']);
  });
});
