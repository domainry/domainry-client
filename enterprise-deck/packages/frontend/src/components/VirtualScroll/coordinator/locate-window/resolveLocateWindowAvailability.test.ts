import { describe, expect, it } from 'vitest';
import { resolveLocateWindowAvailability } from './resolveLocateWindowAvailability';

describe('resolveLocateWindowAvailability', () => {
  it('returns covered when the target and desired window are loaded', () => {
    expect(
      resolveLocateWindowAvailability({
        targetIndex: 50,
        desiredWindow: { start: 40, end: 60 },
        loadedRange: { start: 30, end: 70 },
        totalCount: 100,
      }),
    ).toEqual({
      kind: 'covered',
      desiredWindow: { start: 40, end: 60 },
      renderWindow: { start: 40, end: 60 },
    });
  });

  it('returns gap when the target is loaded but the desired window is partial', () => {
    expect(
      resolveLocateWindowAvailability({
        targetIndex: 50,
        desiredWindow: { start: 40, end: 70 },
        loadedRange: { start: 45, end: 55 },
        totalCount: 100,
      }),
    ).toEqual({
      kind: 'gap',
      desiredWindow: { start: 40, end: 70 },
      rangeRequest: { start: 40, end: 70 },
    });
  });

  it('returns gap when the target is outside the loaded range', () => {
    expect(
      resolveLocateWindowAvailability({
        targetIndex: 50,
        desiredWindow: { start: 40, end: 70 },
        loadedRange: { start: 70, end: 90 },
        totalCount: 100,
      }),
    ).toEqual({
      kind: 'gap',
      desiredWindow: { start: 40, end: 70 },
      rangeRequest: { start: 40, end: 70 },
    });
  });

  it('returns invalid when the target index is outside total count', () => {
    expect(
      resolveLocateWindowAvailability({
        targetIndex: 100,
        desiredWindow: { start: 90, end: 100 },
        loadedRange: { start: 90, end: 100 },
        totalCount: 100,
      }),
    ).toEqual({ kind: 'invalid' });
  });
});
