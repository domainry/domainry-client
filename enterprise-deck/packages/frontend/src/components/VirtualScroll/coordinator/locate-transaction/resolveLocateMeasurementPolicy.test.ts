import { describe, expect, it } from 'vitest';
import { resolveLocateMeasurementPolicy } from './resolveLocateMeasurementPolicy';

describe('resolveLocateMeasurementPolicy', () => {
  it('keeps normal compensation when locate is idle', () => {
    expect(resolveLocateMeasurementPolicy({ phase: 'idle' })).toEqual({
      compensateHeightChanges: true,
    });
  });

  it('updates measurements without scroll compensation while locate is active', () => {
    for (const phase of ['awaiting-data', 'committing', 'settling'] as const) {
      expect(resolveLocateMeasurementPolicy({ phase })).toEqual({
        compensateHeightChanges: false,
      });
    }
  });
});
