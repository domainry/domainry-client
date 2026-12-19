import { describe, expect, it } from 'vitest';

import {
  getGatewayChannelListSortMs,
  resolveSessionSidebarActivityTimestamp,
} from './sessionSidebarActivity';

describe('getGatewayChannelListSortMs', () => {
  it('uses only snapshot previewTimestamp', () => {
    expect(
      getGatewayChannelListSortMs({
        previewText: 'x',
        previewTimestamp: 1_700_000_000_000,
        previewIsFromAgent: false,
      }),
    ).toBe(1_700_000_000_000);
  });

  it('returns 0 when snapshot is missing or has no timestamp', () => {
    expect(getGatewayChannelListSortMs(null)).toBe(0);
    expect(getGatewayChannelListSortMs({ previewText: null, previewIsFromAgent: false })).toBe(0);
  });
});

describe('resolveSessionSidebarActivityTimestamp', () => {
  it('uses the canonical sidebar snapshot before session metadata fallbacks', () => {
    expect(
      resolveSessionSidebarActivityTimestamp(
        {
          previewText: 'stable preview',
          previewTimestamp: 1_700_000_000_000,
          previewIsFromAgent: false,
        },
        new Date('2026-01-01T00:00:00Z'),
        new Date('2025-01-01T00:00:00Z'),
      ),
    ).toBe(1_700_000_000_000);
  });

  it('falls back to session metadata only when snapshot has no timestamp', () => {
    expect(
      resolveSessionSidebarActivityTimestamp(
        null,
        new Date('2026-01-01T00:00:00Z'),
        new Date('2025-01-01T00:00:00Z'),
      ),
    ).toBe(new Date('2026-01-01T00:00:00Z').getTime());
  });
});
