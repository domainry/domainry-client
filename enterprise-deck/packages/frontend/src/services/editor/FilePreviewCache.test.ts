import { describe, expect, it, vi } from 'vitest';
import { FilePreviewCache } from './FilePreviewCache';

describe('FilePreviewCache', () => {
  it('deduplicates concurrent loads and reuses the cached resource', async () => {
    const cache = new FilePreviewCache<string>();
    const loader = vi.fn().mockResolvedValue('content');

    const firstLoad = cache.load('/workspace/report.csv', loader);
    const concurrentLoad = cache.load('/workspace/report.csv', loader);
    const [first, concurrent] = await Promise.all([firstLoad, concurrentLoad]);
    const remounted = await cache.load('/workspace/report.csv', loader);

    expect(concurrent).toBe(first);
    expect(remounted).toBe(first);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('drops an in-flight stale result after invalidation', async () => {
    let resolveLoad: ((value: string) => void) | undefined;
    const disposedValues: string[] = [];
    const cache = new FilePreviewCache<string>(value => disposedValues.push(value));
    const load = cache.load(
      '/workspace/report.csv',
      () =>
        new Promise(resolve => {
          resolveLoad = resolve;
        }),
    );

    cache.invalidate();
    resolveLoad?.('stale content');

    await expect(load).resolves.toBeNull();
    expect(cache.cachedResource).toBeNull();
    expect(disposedValues).toEqual(['stale content']);
  });

  it('disposes the cached value when invalidated', async () => {
    const disposeValue = vi.fn();
    const cache = new FilePreviewCache<string>(disposeValue);
    await cache.load('/workspace/report.csv', async () => 'content');

    cache.invalidate();

    expect(disposeValue).toHaveBeenCalledWith('content');
    expect(cache.cachedResource).toBeNull();
    expect(cache.revision).toBe(1);
  });
});
