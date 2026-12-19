import { describe, expect, it } from 'vitest';

import { resolveNextPendingInput } from '../resolveNextPendingInput';
import type { PendingInputState } from '../types';

const emptyState: PendingInputState = {
  viewData: null,
  viewportMetrics: null,
  heightEntries: [],
  trailingHeight: null,
};

describe('resolveNextPendingInput', () => {
  it('does not drain outside interactive phase', () => {
    expect(
      resolveNextPendingInput(
        { ...emptyState, heightEntries: [{ key: 'a', height: 100 }] },
        { phase: 'awaiting-position-commit', hasEffect: false, flowKind: 'none' },
      ),
    ).toEqual({ kind: 'none' });
  });

  it('does not drain while an effect is active', () => {
    expect(
      resolveNextPendingInput(
        { ...emptyState, heightEntries: [{ key: 'a', height: 100 }] },
        { phase: 'interactive', hasEffect: true, flowKind: 'none' },
      ),
    ).toEqual({ kind: 'none' });
  });

  it('drains in fixed priority order', () => {
    const state: PendingInputState = {
      viewData: { totalCount: 1, keys: ['a'], loadedStart: 0, loadedEnd: 1 },
      viewportMetrics: { scrollTop: 0, viewportHeight: 100, scrollMargin: 0, bottomMargin: 0 },
      heightEntries: [{ key: 'a', height: 100 }],
      trailingHeight: 10,
    };

    expect(
      resolveNextPendingInput(state, {
        phase: 'interactive',
        hasEffect: false,
        flowKind: 'none',
      }),
    ).toEqual({ kind: 'view-data', value: state.viewData });
  });

  it('drains queued measurements as facts', () => {
    const state = { ...emptyState, heightEntries: [{ key: 'a', height: 100 }] };

    expect(
      resolveNextPendingInput(state, {
        phase: 'interactive',
        hasEffect: false,
        flowKind: 'none',
      }),
    ).toEqual({ kind: 'height-entries', value: state.heightEntries, compensate: true });
  });
});
