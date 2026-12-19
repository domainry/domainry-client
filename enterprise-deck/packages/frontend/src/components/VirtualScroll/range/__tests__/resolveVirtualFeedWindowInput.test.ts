import { describe, expect, it } from 'vitest';
import { resolveVirtualFeedWindowInput } from '../resolveVirtualFeedWindowInput';

describe('resolveVirtualFeedWindowInput', () => {
  it('uses sparse global coordinates when total and loaded slice agree with rendered turns', () => {
    expect(
      resolveVirtualFeedWindowInput({
        totalTurnCount: 100,
        loadedStartIndex: 80,
        loadedEndIndex: 100,
        turnCount: 20,
      }),
    ).toEqual({
      mode: 'sparse',
      totalCount: 100,
      loadedStartIndex: 80,
      loadedEndIndex: 100,
    });
  });

  it('keeps an empty sparse loaded slice so gap loading can still be requested', () => {
    expect(
      resolveVirtualFeedWindowInput({
        totalTurnCount: 100,
        loadedStartIndex: 40,
        loadedEndIndex: 40,
        turnCount: 0,
      }),
    ).toEqual({
      mode: 'sparse',
      totalCount: 100,
      loadedStartIndex: 40,
      loadedEndIndex: 40,
    });
  });

  it('falls back to dense local coordinates when total count is not provided', () => {
    expect(
      resolveVirtualFeedWindowInput({
        totalTurnCount: 0,
        loadedStartIndex: 80,
        loadedEndIndex: 100,
        turnCount: 20,
      }),
    ).toEqual({
      mode: 'dense',
      totalCount: 20,
      loadedStartIndex: 0,
      loadedEndIndex: 20,
    });
  });

  it('falls back to dense local coordinates when loaded slice length disagrees with rendered turns', () => {
    expect(
      resolveVirtualFeedWindowInput({
        totalTurnCount: 100,
        loadedStartIndex: 80,
        loadedEndIndex: 99,
        turnCount: 20,
      }),
    ).toEqual({
      mode: 'dense',
      totalCount: 20,
      loadedStartIndex: 0,
      loadedEndIndex: 20,
    });
  });

  it('falls back to dense local coordinates when loaded range is invalid', () => {
    expect(
      resolveVirtualFeedWindowInput({
        totalTurnCount: 100,
        loadedStartIndex: 20,
        loadedEndIndex: 10,
        turnCount: 10,
      }),
    ).toEqual({
      mode: 'dense',
      totalCount: 10,
      loadedStartIndex: 0,
      loadedEndIndex: 10,
    });
  });

  it('falls back to dense local coordinates when loaded range exceeds total count', () => {
    expect(
      resolveVirtualFeedWindowInput({
        totalTurnCount: 90,
        loadedStartIndex: 80,
        loadedEndIndex: 100,
        turnCount: 20,
      }),
    ).toEqual({
      mode: 'dense',
      totalCount: 20,
      loadedStartIndex: 0,
      loadedEndIndex: 20,
    });
  });
});
