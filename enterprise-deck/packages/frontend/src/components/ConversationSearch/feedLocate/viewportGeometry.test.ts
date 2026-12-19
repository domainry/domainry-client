import { describe, expect, it } from 'vitest';
import { computeScrollDeltaForRect } from './viewportGeometry';

describe('computeScrollDeltaForRect', () => {
  it('uses vertical geometry even when the target has no width', () => {
    expect(
      computeScrollDeltaForRect(
        { top: 0, bottom: 100, width: 100, height: 100 },
        { top: 220, bottom: 260, width: 0, height: 40 },
      ),
    ).toBe(184);
  });
});
