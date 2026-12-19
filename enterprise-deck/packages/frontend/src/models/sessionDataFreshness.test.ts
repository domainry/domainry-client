import { describe, expect, it } from 'vitest';
import { isOlderSessionData } from './sessionDataFreshness';

describe('isOlderSessionData', () => {
  it('rejects a snapshot older than the current live event', () => {
    expect(
      isOlderSessionData(
        { updatedAt: new Date('2026-08-26T10:00:02.000Z') },
        { updatedAt: new Date('2026-08-26T10:00:01.000Z') },
      ),
    ).toBe(true);
  });

  it('accepts equal or newer revisions', () => {
    expect(
      isOlderSessionData(
        { updatedAt: '2026-08-26T10:00:01.000Z' },
        { updatedAt: '2026-08-26T10:00:01.000Z' },
      ),
    ).toBe(false);
    expect(
      isOlderSessionData(
        { updatedAt: 1_000 },
        { updatedAt: 2_000 },
      ),
    ).toBe(false);
  });

  it('keeps existing behavior when either revision is unavailable', () => {
    expect(isOlderSessionData({}, { updatedAt: new Date() })).toBe(false);
    expect(isOlderSessionData({ updatedAt: new Date() }, {})).toBe(false);
  });
});
