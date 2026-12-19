import { describe, expect, it } from 'vitest';

import { resolveCommitFlow } from '../resolveCommitFlow';

describe('resolveCommitFlow', () => {
  it('moves jump settle from commit-applied to visible measurement', () => {
    expect(
      resolveCommitFlow({
        event: 'commit-applied',
        pendingFlow: { kind: 'jump-settle' },
        phase: 'awaiting-position-commit',
        anchorIndex: 10,
        measuredEntries: [],
      }),
    ).toEqual({ kind: 'measure-visible-items', reason: 'jump-settle', anchorIndex: 10 });
  });

  it('marks layout reconcile measurement reason explicitly', () => {
    expect(
      resolveCommitFlow({
        event: 'commit-applied',
        pendingFlow: { kind: 'layout-reconcile' },
        phase: 'awaiting-position-commit',
        anchorIndex: 10,
        measuredEntries: [],
      }),
    ).toEqual({ kind: 'measure-visible-items', reason: 'layout-reconcile', anchorIndex: 10 });
  });

  it('marks locate settle measurement reason explicitly', () => {
    expect(
      resolveCommitFlow({
        event: 'commit-applied',
        pendingFlow: { kind: 'locate-settle' },
        phase: 'awaiting-position-commit',
        anchorIndex: 10,
        measuredEntries: [],
      }),
    ).toEqual({ kind: 'measure-visible-items', reason: 'locate-settle', anchorIndex: 10 });
  });

  it('applies jump measurements with compensation', () => {
    const entries = [{ key: 'a', height: 120 }];

    expect(
      resolveCommitFlow({
        event: 'settle-measured',
        pendingFlow: { kind: 'jump-settle' },
        phase: 'awaiting-settle-measure',
        anchorIndex: 0,
        measuredEntries: entries,
      }),
    ).toEqual({ kind: 'apply-measurements', compensate: true, entries });
  });

  it('applies locate, restore, and layout measurements without compensation', () => {
    const entries = [{ key: 'a', height: 120 }];

    expect(
      resolveCommitFlow({
        event: 'settle-measured',
        pendingFlow: { kind: 'locate-settle' },
        phase: 'awaiting-settle-measure',
        anchorIndex: 0,
        measuredEntries: entries,
      }),
    ).toEqual({ kind: 'apply-measurements', compensate: false, entries });

    expect(
      resolveCommitFlow({
        event: 'settle-measured',
        pendingFlow: {
          kind: 'restore-settle',
          snapshot: { measuredHeights: new Map(), position: { kind: 'bottom' } },
          anchorTurnKey: 'a',
          anchorGlobalIndex: 0,
        },
        phase: 'awaiting-settle-measure',
        anchorIndex: 0,
        measuredEntries: entries,
      }),
    ).toEqual({ kind: 'apply-measurements', compensate: false, entries });

    expect(
      resolveCommitFlow({
        event: 'settle-measured',
        pendingFlow: { kind: 'layout-reconcile' },
        phase: 'awaiting-settle-measure',
        anchorIndex: 0,
        measuredEntries: entries,
      }),
    ).toEqual({ kind: 'apply-measurements', compensate: false, entries });
  });

  it('finishes flow on empty measurement or settle failure', () => {
    expect(
      resolveCommitFlow({
        event: 'settle-measured',
        pendingFlow: { kind: 'jump-settle' },
        phase: 'awaiting-settle-measure',
        anchorIndex: 0,
        measuredEntries: [],
      }),
    ).toEqual({ kind: 'finish-flow' });

    expect(
      resolveCommitFlow({
        event: 'settle-failed',
        pendingFlow: { kind: 'jump-settle' },
        phase: 'awaiting-settle-measure',
        anchorIndex: 0,
        measuredEntries: [],
      }),
    ).toEqual({ kind: 'finish-flow' });
  });
});
