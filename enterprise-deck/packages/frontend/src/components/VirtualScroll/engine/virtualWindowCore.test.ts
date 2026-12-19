import { describe, expect, it } from 'vitest';

import {
  calcWindowFromScrollTop,
  calcWindowFromAnchor,
  clampAnchorToCount,
  isAtBottomByValues,
  resolveWindowShiftPolicy,
  type RuntimeAnchor,
} from './virtualWindowCore';

describe('clampAnchorToCount', () => {
  it('index within count returns original anchor', () => {
    const anchor: RuntimeAnchor = { type: 'element', index: 50, offset: 10 };
    const result = clampAnchorToCount(anchor, 100);
    expect(result).toEqual(anchor);
  });

  it('index >= count clamps to count-1', () => {
    const anchor: RuntimeAnchor = { type: 'element', index: 150, offset: 0 };
    const result = clampAnchorToCount(anchor, 100);
    expect(result).toEqual({ type: 'element', index: 99, offset: 0 });
  });

  it('negative index clamps to 0', () => {
    const anchor: RuntimeAnchor = { type: 'element', index: -5, offset: 0 };
    const result = clampAnchorToCount(anchor, 100);
    expect(result).toEqual({ type: 'element', index: 0, offset: 0 });
  });

  it('bottom anchor is no-op', () => {
    const anchor: RuntimeAnchor = { type: 'bottom' };
    const result = clampAnchorToCount(anchor, 100);
    expect(result).toEqual({ type: 'bottom' });
  });

  it('count <= 0 returns anchor as-is', () => {
    const anchor: RuntimeAnchor = { type: 'element', index: 5, offset: 0 };
    const result = clampAnchorToCount(anchor, 0);
    expect(result).toEqual(anchor);
  });

  it('index at boundary count-1 is valid', () => {
    const anchor: RuntimeAnchor = { type: 'element', index: 99, offset: 0 };
    const result = clampAnchorToCount(anchor, 100);
    expect(result).toEqual(anchor);
  });
});

describe('calcWindowFromAnchor', () => {
  const ITEM_GAP = 28;
  const defaultH = 300;
  const itemH = defaultH + ITEM_GAP;

  function makeSums(count: number): number[] {
    const sums = new Array(count + 1);
    sums[0] = 0;
    for (let i = 0; i < count; i++) {
      sums[i + 1] = sums[i] + itemH;
    }
    return sums;
  }

  it('bottom anchor: window ends at totalCount', () => {
    const totalCount = 1473;
    const sums = makeSums(totalCount);
    const result = calcWindowFromAnchor({
      anchor: { type: 'bottom' },
      viewportHeight: 800,
      prefixSums: sums,
      totalCount,
    });
    expect(result.end).toBe(totalCount);
  });

  it('out-of-range anchor clamps to edge instead of degrading to bottom', () => {
    const totalCount = 100;
    const sums = makeSums(totalCount);
    const result = calcWindowFromAnchor({
      anchor: { type: 'element', index: 150, offset: 0 },
      viewportHeight: 800,
      prefixSums: sums,
      totalCount,
    });
    // Clamped to index 99, should render near the end
    expect(result.end).toBe(totalCount);
    expect(result.start).toBeLessThan(totalCount);
  });
});

describe('calcWindowFromScrollTop directional overscan', () => {
  const ITEM_GAP = 28;
  const defaultH = 300;
  const itemH = defaultH + ITEM_GAP;

  function makeSums(count: number): number[] {
    const sums = new Array(count + 1);
    sums[0] = 0;
    for (let i = 0; i < count; i++) {
      sums[i + 1] = sums[i] + itemH;
    }
    return sums;
  }

  it('moves overscan toward the scroll direction without increasing total window size', () => {
    const totalCount = 100;
    const sums = makeSums(totalCount);
    const scrollTop = 50 * itemH;
    const viewportHeight = itemH * 2;

    const stable = calcWindowFromScrollTop(scrollTop, viewportHeight, sums, totalCount);
    const down = calcWindowFromScrollTop(scrollTop, viewportHeight, sums, totalCount, 'down');
    const up = calcWindowFromScrollTop(scrollTop, viewportHeight, sums, totalCount, 'up');

    expect(down.start).toBeGreaterThan(stable.start);
    expect(down.end).toBeGreaterThan(stable.end);
    expect(up.start).toBe(stable.start);
    expect(up.end).toBe(stable.end);
    expect(down.end - down.start).toBe(stable.end - stable.start);
  });
});

describe('resolveWindowShiftPolicy', () => {
  it('keeps the window when both edge buffers exceed the minimum render overscan', () => {
    expect(
      resolveWindowShiftPolicy({
        visibleStart: 30,
        visibleEnd: 40,
        window: { start: 10, end: 60 },
      }),
    ).toEqual({ kind: 'keep' });
  });

  it('shifts when the trailing buffer reaches the minimum render overscan', () => {
    expect(
      resolveWindowShiftPolicy({
        visibleStart: 36,
        visibleEnd: 50,
        window: { start: 20, end: 60 },
      }),
    ).toEqual({ kind: 'shift', reason: 'near-trailing-edge' });
  });

  it('shifts when the leading buffer reaches the minimum render overscan', () => {
    expect(
      resolveWindowShiftPolicy({
        visibleStart: 30,
        visibleEnd: 45,
        window: { start: 20, end: 70 },
      }),
    ).toEqual({ kind: 'shift', reason: 'near-leading-edge' });
  });

  it('shifts immediately when the visible range leaves the current window', () => {
    expect(
      resolveWindowShiftPolicy({
        visibleStart: 71,
        visibleEnd: 80,
        window: { start: 20, end: 70 },
      }),
    ).toEqual({ kind: 'shift', reason: 'outside-window' });
  });

  it('does not shift near an edge when the render window already reaches the data boundary', () => {
    expect(
      resolveWindowShiftPolicy({
        visibleStart: 2,
        visibleEnd: 10,
        window: { start: 0, end: 30 },
        totalCount: 100,
      }),
    ).toEqual({ kind: 'keep' });
    expect(
      resolveWindowShiftPolicy({
        visibleStart: 90,
        visibleEnd: 98,
        window: { start: 70, end: 100 },
        totalCount: 100,
      }),
    ).toEqual({ kind: 'keep' });
  });
});

describe('isAtBottomByValues', () => {
  // Convenience: 5 items × 100px each → sums = [0, 100, 200, 300, 400, 500]
  const sums = [0, 100, 200, 300, 400, 500];
  const totalCount = 5;
  const viewportHeight = 200;

  it('returns true when scrollTop reaches the bottom (no margins, no trailing)', () => {
    // contentBottom = 500 + 0 + 0 + 0 = 500; viewportBottom = 300 + 200 = 500
    expect(isAtBottomByValues(300, viewportHeight, 0, sums, totalCount)).toBe(true);
  });

  it('returns false when farther than threshold from virtual bottom', () => {
    // gap = 4 > 2 threshold
    expect(isAtBottomByValues(296, viewportHeight, 0, sums, totalCount)).toBe(false);
  });

  it('returns true within 2px threshold', () => {
    // gap = 1 < 2
    expect(isAtBottomByValues(299, viewportHeight, 0, sums, totalCount)).toBe(true);
  });

  it('accounts for scrollMargin (leadingContent above items)', () => {
    const scrollMargin = 60;
    // contentBottom = 500 + 60 = 560 → bottom scrollTop = 360
    expect(isAtBottomByValues(360, viewportHeight, scrollMargin, sums, totalCount)).toBe(true);
    expect(isAtBottomByValues(300, viewportHeight, scrollMargin, sums, totalCount)).toBe(false);
  });

  it('accounts for trailingHeight (DOM rendered after the items spacer)', () => {
    const trailingHeight = 120;
    // contentBottom = 500 + 0 + 120 + 0 = 620 → bottom scrollTop = 420
    expect(
      isAtBottomByValues(420, viewportHeight, 0, sums, totalCount, 0, trailingHeight),
    ).toBe(true);
    // Inside the trailing zone but not yet at real bottom — must be reported false,
    // otherwise the engine will auto-stick and "pull back" the user's upward scroll.
    expect(
      isAtBottomByValues(300, viewportHeight, 0, sums, totalCount, 0, trailingHeight),
    ).toBe(false);
  });

  it('accounts for both bottomMargin (padding-bottom) and trailingHeight', () => {
    const bottomMargin = 24;
    const trailingHeight = 100;
    // contentBottom = 500 + 0 + 100 + 24 = 624 → bottom scrollTop = 424
    expect(
      isAtBottomByValues(
        424,
        viewportHeight,
        0,
        sums,
        totalCount,
        bottomMargin,
        trailingHeight,
      ),
    ).toBe(true);
    expect(
      isAtBottomByValues(
        400,
        viewportHeight,
        0,
        sums,
        totalCount,
        bottomMargin,
        trailingHeight,
      ),
    ).toBe(false);
  });

  it('legacy 3-arg form behaves as 5-arg form with margins=0', () => {
    expect(isAtBottomByValues(300, viewportHeight, 0, sums, totalCount)).toBe(
      isAtBottomByValues(300, viewportHeight, 0, sums, totalCount, 0, 0),
    );
  });
});
