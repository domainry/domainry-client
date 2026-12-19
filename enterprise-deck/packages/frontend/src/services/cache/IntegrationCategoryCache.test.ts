import type { ComposioIntegrationItem } from '@verdent/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createIntegrationCategoryCache,
  parseIntegrationCategoryCacheEntry,
} from './IntegrationCategoryCache';

const NOW = 1_800_000_000_000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function integration(toolkitSlug: string): ComposioIntegrationItem {
  return {
    id: toolkitSlug,
    provider: 'composio',
    toolkitSlug,
    displayName: toolkitSlug,
    description: `${toolkitSlug} tools`,
    defaultPrompt: `Use ${toolkitSlug}.`,
    authRequired: true,
    authStatus: 'not_connected',
    enabled: false,
    available: false,
    toolCount: 1,
  };
}

function entry(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    cacheKey: '["v1","user-1","developer-tools"]',
    cacheScope: 'user-1',
    categoryId: 'developer-tools',
    cachedAt: NOW - 1_000,
    lastAccessedAt: NOW - 1_000,
    items: [integration('github')],
    ...overrides,
  };
}

describe('parseIntegrationCategoryCacheEntry', () => {
  it('restores a matching entry through the exact seven-day boundary', () => {
    expect(
      parseIntegrationCategoryCacheEntry(
        entry({ cachedAt: NOW - SEVEN_DAYS_MS }),
        'user-1',
        'developer-tools',
        NOW,
      ),
    ).toEqual({ status: 'hit', items: [integration('github')] });
  });

  it('expires an entry older than seven days', () => {
    expect(
      parseIntegrationCategoryCacheEntry(
        entry({ cachedAt: NOW - SEVEN_DAYS_MS - 1 }),
        'user-1',
        'developer-tools',
        NOW,
      ),
    ).toEqual({ status: 'expired' });
  });

  it.each([
    entry({ cacheScope: 'user-2' }),
    entry({ categoryId: 'marketing' }),
    entry({ items: [{ toolkitSlug: '' }] }),
    entry({
      items: [{ ...integration('github'), authStatus: 'invalid-status' }],
    }),
    entry({
      items: [
        {
          ...integration('github'),
          category: { id: 42, name: 'Developer Tools' },
        },
      ],
    }),
    entry({ cachedAt: 'invalid' }),
  ])('rejects a malformed or cross-scope entry', value => {
    expect(
      parseIntegrationCategoryCacheEntry(
        value,
        'user-1',
        'developer-tools',
        NOW,
      ),
    ).toEqual({ status: 'error' });
  });

  it('treats an absent entry as a cache miss', () => {
    expect(
      parseIntegrationCategoryCacheEntry(
        undefined,
        'user-1',
        'developer-tools',
        NOW,
      ),
    ).toEqual({ status: 'miss' });
  });
});

describe('createIntegrationCategoryCache', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('returns an error result when IndexedDB never opens', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('indexedDB', {
      open: vi.fn(() => ({})),
    });
    const cache = createIntegrationCategoryCache('user-1');

    const read = cache.read('developer-tools');
    await vi.advanceTimersByTimeAsync(1_000);

    await expect(read).resolves.toEqual({ status: 'error' });
  });
});
