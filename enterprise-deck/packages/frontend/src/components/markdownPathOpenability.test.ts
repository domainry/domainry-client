import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  type PathOpenableCacheIdentity,
  probePathTypeWithCache,
} from './markdownPathOpenability';

function identity(projectSource: 'local' | 'cloud', projectId: number): PathOpenableCacheIdentity {
  return {
    projectSource,
    projectId,
    workspaceId: `workspace-${projectId}`,
  };
}

describe('probePathTypeWithCache', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shares an in-flight probe for the same source-qualified path', async () => {
    let resolveProbe: ((value: 'file') => void) | undefined;
    const checkPathType = vi.fn(
      () =>
        new Promise<'file'>(resolve => {
          resolveProbe = resolve;
        }),
    );
    const cacheIdentity = identity('local', 81_001);
    const options = {
      identity: cacheIdentity,
      filePath: '/workspace/src/live.ts',
      checkPathType,
      retryDelaysMs: [0] as const,
    };

    const first = probePathTypeWithCache(options);
    const second = probePathTypeWithCache(options);

    await Promise.resolve();
    expect(checkPathType).toHaveBeenCalledTimes(1);
    resolveProbe?.('file');
    await expect(Promise.all([first, second])).resolves.toEqual(['file', 'file']);
  });

  it('reuses a recent negative result instead of probing on every remount', async () => {
    const checkPathType = vi.fn().mockResolvedValue(null);
    const options = {
      identity: identity('local', 81_002),
      filePath: '/workspace/src/missing.ts',
      checkPathType,
      retryDelaysMs: [0] as const,
    };

    await expect(probePathTypeWithCache(options)).resolves.toBeNull();
    await expect(probePathTypeWithCache(options)).resolves.toBeNull();

    expect(checkPathType).toHaveBeenCalledTimes(1);
  });

  it('retries once after 300ms before caching a missing path', async () => {
    vi.useFakeTimers();
    const checkPathType = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce('file');
    const request = probePathTypeWithCache({
      identity: identity('local', 81_005),
      filePath: '/workspace/src/created-during-stream.ts',
      checkPathType,
    });

    await Promise.resolve();
    expect(checkPathType).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(300);

    await expect(request).resolves.toBe('file');
    expect(checkPathType).toHaveBeenCalledTimes(2);
  });

  it('allows a missing path to be checked again after the negative-cache TTL', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-26T00:00:00Z'));
    const checkPathType = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce('file');
    const options = {
      identity: identity('local', 81_006),
      filePath: '/workspace/src/created-later.ts',
      checkPathType,
      retryDelaysMs: [0] as const,
    };

    await expect(probePathTypeWithCache(options)).resolves.toBeNull();
    await vi.advanceTimersByTimeAsync(1_001);
    await expect(probePathTypeWithCache(options)).resolves.toBe('file');

    expect(checkPathType).toHaveBeenCalledTimes(2);
  });

  it('does not share probes across local and cloud projects with the same id', async () => {
    const localProbe = vi.fn().mockResolvedValue('file');
    const cloudProbe = vi.fn().mockResolvedValue('directory');
    const filePath = '/workspace/shared/path';

    await expect(
      probePathTypeWithCache({
        identity: identity('local', 81_003),
        filePath,
        checkPathType: localProbe,
        retryDelaysMs: [0],
      }),
    ).resolves.toBe('file');
    await expect(
      probePathTypeWithCache({
        identity: identity('cloud', 81_003),
        filePath,
        checkPathType: cloudProbe,
        retryDelaysMs: [0],
      }),
    ).resolves.toBe('directory');

    expect(localProbe).toHaveBeenCalledTimes(1);
    expect(cloudProbe).toHaveBeenCalledTimes(1);
  });

  it('does not cache a rejected probe', async () => {
    const checkPathType = vi
      .fn<() => Promise<'file' | null>>()
      .mockRejectedValueOnce(new Error('IPC failed'))
      .mockResolvedValueOnce('file');
    const options = {
      identity: identity('local', 81_004),
      filePath: '/workspace/src/retry.ts',
      checkPathType,
      retryDelaysMs: [0] as const,
    };

    await expect(probePathTypeWithCache(options)).rejects.toThrow('IPC failed');
    await expect(probePathTypeWithCache(options)).resolves.toBe('file');

    expect(checkPathType).toHaveBeenCalledTimes(2);
  });
});
