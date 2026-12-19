import { describe, expect, it } from 'vitest';

import { VIRTUAL_WINDOW_CONFIG } from '../../../engine/virtualWindowCore';
import { resolveWindowAvailability } from '../resolveWindowAvailability';

describe('resolveWindowAvailability', () => {
  it('returns covered when desired window is fully loaded', () => {
    expect(
      resolveWindowAvailability({
        desiredWindow: { start: 10, end: 20 },
        loadedRange: { start: 0, end: 30 },
        committedWindow: null,
        totalCount: 100,
      }),
    ).toEqual({
      kind: 'covered',
      desiredWindow: { start: 10, end: 20 },
      renderWindow: { start: 10, end: 20 },
    });
  });

  it('returns partial intersection when desired window overlaps loaded range', () => {
    expect(
      resolveWindowAvailability({
        desiredWindow: { start: 10, end: 30 },
        loadedRange: { start: 20, end: 40 },
        committedWindow: null,
        totalCount: 100,
      }),
    ).toEqual({
      kind: 'partial',
      desiredWindow: { start: 10, end: 30 },
      renderWindow: { start: 20, end: 30 },
    });
  });

  it('keeps committed fallback when desired window is in a gap', () => {
    expect(
      resolveWindowAvailability({
        desiredWindow: { start: 70, end: 80 },
        loadedRange: { start: 0, end: 20 },
        committedWindow: { start: 5, end: 15 },
        totalCount: 100,
      }),
    ).toEqual({
      kind: 'gap',
      desiredWindow: { start: 70, end: 80 },
      fallbackWindow: { start: 5, end: 15 },
      rangeRequest: { start: 70, end: 80 },
    });
  });

  it('uses a loaded fallback when no committed window exists', () => {
    const fallbackSize = VIRTUAL_WINDOW_CONFIG.overscanUp + VIRTUAL_WINDOW_CONFIG.overscanDown + 1;

    expect(
      resolveWindowAvailability({
        desiredWindow: { start: 70, end: 80 },
        loadedRange: { start: 0, end: 40 },
        committedWindow: null,
        totalCount: 100,
      }),
    ).toEqual({
      kind: 'gap',
      desiredWindow: { start: 70, end: 80 },
      fallbackWindow: { start: 40 - fallbackSize, end: 40 },
      rangeRequest: { start: 70, end: 80 },
    });
  });

  it('returns null fallback when loaded slice is empty', () => {
    expect(
      resolveWindowAvailability({
        desiredWindow: { start: 70, end: 80 },
        loadedRange: { start: 0, end: 0 },
        committedWindow: null,
        totalCount: 100,
      }),
    ).toEqual({
      kind: 'gap',
      desiredWindow: { start: 70, end: 80 },
      fallbackWindow: null,
      rangeRequest: { start: 70, end: 80 },
    });
  });
});
