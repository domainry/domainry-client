import { describe, expect, it } from 'vitest';

import { resolveWindowCommit } from './resolveWindowCommit';

describe('resolveWindowCommit', () => {
  it('holds while the visible range is safely covered by the committed window', () => {
    expect(
      resolveWindowCommit({
        committedWindow: { start: 30, end: 60 },
        visibleRange: { start: 42, end: 48 },
        direction: 'down',
        reason: 'user-scroll',
      }),
    ).toEqual({ kind: 'hold', reason: 'visible-covered' });
  });

  it('commits when the visible range approaches the committed leading edge', () => {
    expect(
      resolveWindowCommit({
        committedWindow: { start: 30, end: 60 },
        visibleRange: { start: 34, end: 42 },
        direction: 'up',
        reason: 'user-scroll',
      }),
    ).toEqual({ kind: 'commit', reason: 'near-edge' });
  });

  it('commits when the visible range approaches the committed trailing edge', () => {
    expect(
      resolveWindowCommit({
        committedWindow: { start: 30, end: 60 },
        visibleRange: { start: 52, end: 56 },
        direction: 'down',
        reason: 'user-scroll',
      }),
    ).toEqual({ kind: 'commit', reason: 'near-edge' });
  });

  it('commits when the visible range leaves the committed window', () => {
    expect(
      resolveWindowCommit({
        committedWindow: { start: 30, end: 60 },
        visibleRange: { start: 61, end: 66 },
        direction: 'down',
        reason: 'user-scroll',
      }),
    ).toEqual({ kind: 'commit', reason: 'visible-outside' });
  });

  it('holds when the committed window still has at least one visible range of directional buffer', () => {
    expect(
      resolveWindowCommit({
        committedWindow: { start: 30, end: 60 },
        visibleRange: { start: 42, end: 48 },
        direction: 'down',
        reason: 'user-scroll',
      }),
    ).toEqual({ kind: 'hold', reason: 'visible-covered' });
  });

  it('forces explicit flows without applying stability holds', () => {
    expect(
      resolveWindowCommit({
        committedWindow: { start: 30, end: 60 },
        visibleRange: { start: 42, end: 48 },
        direction: 'none',
        reason: 'force',
      }),
    ).toEqual({ kind: 'force', reason: 'explicit-flow' });
  });

  it('commits when there is no committed window to hold', () => {
    expect(
      resolveWindowCommit({
        committedWindow: { start: 0, end: 0 },
        visibleRange: { start: 4, end: 10 },
        direction: 'down',
        reason: 'user-scroll',
      }),
    ).toEqual({ kind: 'commit', reason: 'empty-committed' });
  });
});
