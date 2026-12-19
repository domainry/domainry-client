import { describe, expect, it } from 'vitest';
import { aggregateManagerTaskDiffStats } from './ManagerTaskCardDiffStats';

describe('aggregateManagerTaskDiffStats', () => {
  it('aggregates checkpoint file stats across all task turns', () => {
    expect(
      aggregateManagerTaskDiffStats([
        {
          metadata: {
            checkpoint: {
              files: [
                { additions: 10, deletions: 2 },
                { additions: 3, deletions: 1 },
              ],
            },
          },
        },
        {
          metadata: {
            checkpoint: {
              files: [{ additions: 5, deletions: 4 }],
            },
          },
        },
      ]),
    ).toEqual({ additions: 18, deletions: 7 });
  });

  it('returns null when no checkpoint files changed', () => {
    expect(
      aggregateManagerTaskDiffStats([
        {},
        { metadata: null },
        { metadata: { checkpoint: { files: [{ additions: 0, deletions: 0 }] } } },
      ]),
    ).toBeNull();
  });
});