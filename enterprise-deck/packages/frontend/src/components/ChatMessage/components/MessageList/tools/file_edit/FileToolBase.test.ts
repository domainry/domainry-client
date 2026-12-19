import { describe, expect, it, vi } from 'vitest';

import { computeCheckpointDiff } from './FileToolBase';
import { resolveFileActivityCheckpointId } from './useCheckpointFileContent';

describe('computeCheckpointDiff', () => {
  it('counts every removed line when a file is deleted', () => {
    expect(
      computeCheckpointDiff('first\nsecond\nthird\n', '', {
        insertions: 0,
        deletions: 0,
        isDelete: true,
      }),
    ).toEqual({
      insertions: 0,
      deletions: 3,
      isDelete: true,
    });
  });

  it('preserves normal edit insertion and deletion counts', () => {
    expect(
      computeCheckpointDiff('first\nsecond\n', 'first\nupdated\n', {
        insertions: 0,
        deletions: 0,
      }),
    ).toEqual({
      insertions: 1,
      deletions: 1,
    });
  });
});

describe('resolveFileActivityCheckpointId', () => {
  it('uses the checkpoint already attached to the turn', async () => {
    const resolveTurnCheckpointIds = vi.fn();

    await expect(
      resolveFileActivityCheckpointId(
        'checkpoint-direct',
        1,
        2,
        resolveTurnCheckpointIds,
      ),
    ).resolves.toBe('checkpoint-direct');
    expect(resolveTurnCheckpointIds).not.toHaveBeenCalled();
  });

  it('resolves a late checkpoint from the completed turn ids', async () => {
    const resolveTurnCheckpointIds = vi.fn().mockResolvedValue({
      fromCheckpointId: 'checkpoint-resolved',
    });

    await expect(
      resolveFileActivityCheckpointId(undefined, 1, 2, resolveTurnCheckpointIds),
    ).resolves.toBe('checkpoint-resolved');
    expect(resolveTurnCheckpointIds).toHaveBeenCalledWith(1, 2);
  });
});
