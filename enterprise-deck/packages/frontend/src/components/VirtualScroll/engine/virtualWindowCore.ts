// --- Types ---

export type RuntimeAnchor = { type: 'bottom' } | { type: 'element'; index: number; offset: number };

/** Snapshot of measured heights + anchor for a single viewKey. */
export interface MeasurementCacheEntry {
  /** turnKey → measured height (px, integer-rounded) */
  measuredHeights: Map<string, number>;
  /** Anchor position at the moment of tab-away. null = at bottom. */
  anchor: { turnKey: string; offsetFromTop: number } | null;
}

export type AnchorTransition = { type: 'mount' } | { type: 'switch' } | { type: 'unmount' };

export interface WindowState {
  start: number;
  end: number;
}

export type VirtualScrollDirection = 'up' | 'down' | 'none';

// --- Constants ---

export const DEFAULT_ITEM_HEIGHT = 300;

/**
 * Default gap between virtual items. Callers whose spacing is already part of
 * each measured item height must configure the engine with a zero item gap.
 */
export const ITEM_GAP = 28;

/**
 * Pixel threshold for detecting virtual-list pinned-to-bottom state.
 * Keep this strict so a tiny upward user scroll can stop stream auto-follow.
 */
export const AT_BOTTOM_THRESHOLD = 2;

/**
 * Asymmetric buffer configuration.
 * Users primarily scroll upward to read history, so we prefetch more above.
 */
export const VIRTUAL_WINDOW_CONFIG = {
  /** Render overscan: extra turns to render above the viewport */
  overscanUp: 20,
  /** Render overscan: extra turns to render below the viewport */
  overscanDown: 10,
  /** IPC prefetch buffer: how many turns to pre-fetch above the loaded range */
  prefetchUp: 50,
  /** IPC prefetch buffer: how many turns to pre-fetch below the loaded range */
  prefetchDown: 20,
  /** Trigger threshold: start fetching when window is within this many turns of loaded edge */
  triggerUp: 30,
  /** Trigger threshold: start fetching when window is within this many turns of loaded edge */
  triggerDown: 15,
  /** Minimum upward trigger distance after accounting for render overscan. */
  prefetchTriggerUpMin: 100,
  /** Minimum downward trigger distance after accounting for render overscan. */
  prefetchTriggerDownMin: 80,
  /** Minimum upward request size for history prefetch. */
  prefetchUpMin: 80,
  /** Minimum downward request size for forward prefetch. */
  prefetchDownMin: 60,
  /** Pixel proximity trigger as a multiplier of viewport height. */
  prefetchPixelViewportMultiplier: 5,
  /** Treat scroll delta above this viewport ratio as fast scrolling. */
  fastScrollViewportRatio: 0.75,
  /** Expand prefetch request size by this multiplier while fast scrolling. */
  fastScrollPrefetchMultiplier: 1,
};

function resolveDirectionalOverscan(direction: VirtualScrollDirection): {
  overscanUp: number;
  overscanDown: number;
} {
  const totalOverscan = VIRTUAL_WINDOW_CONFIG.overscanUp + VIRTUAL_WINDOW_CONFIG.overscanDown;
  if (direction === 'down') {
    return {
      overscanUp: VIRTUAL_WINDOW_CONFIG.overscanDown,
      overscanDown: VIRTUAL_WINDOW_CONFIG.overscanUp,
    };
  }
  if (direction === 'up') {
    return {
      overscanUp: VIRTUAL_WINDOW_CONFIG.overscanUp,
      overscanDown: totalOverscan - VIRTUAL_WINDOW_CONFIG.overscanUp,
    };
  }
  return {
    overscanUp: VIRTUAL_WINDOW_CONFIG.overscanUp,
    overscanDown: VIRTUAL_WINDOW_CONFIG.overscanDown,
  };
}

function getMinimumRenderOverscan(): number {
  return Math.max(1, Math.min(VIRTUAL_WINDOW_CONFIG.overscanUp, VIRTUAL_WINDOW_CONFIG.overscanDown));
}

// --- Pure functions ---

/**
 * Binary search: find the largest index i such that prefixSums[i] <= target.
 * Returns 0 if target < prefixSums[0].
 */
export function upperBound(prefixSums: number[], target: number): number {
  let lo = 0;
  let hi = prefixSums.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >>> 1;
    if (prefixSums[mid] <= target) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return lo;
}

export function clampAnchorToCount(anchor: RuntimeAnchor, count: number): RuntimeAnchor {
  if (anchor.type === 'bottom' || count <= 0) {
    return anchor;
  }

  return {
    type: 'element',
    index: Math.max(0, Math.min(anchor.index, count - 1)),
    offset: anchor.offset,
  };
}

export function calcWindowFromScrollTop(
  scrollTop: number,
  viewportHeight: number,
  prefixSums: number[],
  totalCount: number,
  direction: VirtualScrollDirection = 'none',
): WindowState {
  if (totalCount === 0) {
    return { start: 0, end: 0 };
  }
  const { overscanUp, overscanDown } = resolveDirectionalOverscan(direction);
  const maxScrollTop = Math.max(0, (prefixSums[totalCount] ?? 0) - viewportHeight);
  const clampedScrollTop = Math.max(0, Math.min(scrollTop, maxScrollTop));
  const visibleStartRaw = upperBound(prefixSums, clampedScrollTop);
  const visibleEndRaw = upperBound(prefixSums, clampedScrollTop + viewportHeight);
  const start = Math.max(0, visibleStartRaw - overscanUp);
  const end = Math.min(totalCount, visibleEndRaw + overscanDown + 1);
  return { start, end };
}

export function calcWindowFromAnchor(params: {
  anchor: RuntimeAnchor;
  viewportHeight: number;
  prefixSums: number[];
  totalCount: number;
  direction?: VirtualScrollDirection;
}): WindowState {
  const { anchor, viewportHeight, prefixSums, totalCount, direction = 'none' } = params;

  if (totalCount === 0) {
    return { start: 0, end: 0 };
  }

  if (anchor.type === 'bottom') {
    const anchorScrollTop = Math.max(0, prefixSums[totalCount] - viewportHeight);
    return calcWindowFromScrollTop(anchorScrollTop, viewportHeight, prefixSums, totalCount, direction);
  }

  const clampedAnchor = clampAnchorToCount(anchor, totalCount);
  if (clampedAnchor.type === 'bottom') {
    const anchorScrollTop = Math.max(0, prefixSums[totalCount] - viewportHeight);
    return calcWindowFromScrollTop(anchorScrollTop, viewportHeight, prefixSums, totalCount, direction);
  }

  const anchorScrollTop = Math.max(0, prefixSums[clampedAnchor.index] + clampedAnchor.offset);
  return calcWindowFromScrollTop(anchorScrollTop, viewportHeight, prefixSums, totalCount, direction);
}

export type WindowShiftPolicyDecision =
  | { kind: 'keep' }
  | { kind: 'shift'; reason: 'outside-window' | 'near-leading-edge' | 'near-trailing-edge' };

export function resolveWindowShiftPolicy(params: {
  visibleStart: number;
  visibleEnd: number;
  window: WindowState;
  totalCount?: number;
}): WindowShiftPolicyDecision {
  const { visibleStart, visibleEnd, window, totalCount } = params;

  if (visibleStart < window.start || visibleEnd > window.end) {
    return { kind: 'shift', reason: 'outside-window' };
  }

  if (visibleEnd <= visibleStart) {
    return { kind: 'shift', reason: 'outside-window' };
  }

  const minimumRenderOverscan = getMinimumRenderOverscan();
  const leadingItems = visibleStart - window.start;
  const trailingItems = window.end - visibleEnd;
  if (window.start > 0 && leadingItems <= minimumRenderOverscan) {
    return { kind: 'shift', reason: 'near-leading-edge' };
  }
  if ((totalCount === undefined || window.end < totalCount) && trailingItems <= minimumRenderOverscan) {
    return { kind: 'shift', reason: 'near-trailing-edge' };
  }

  return { kind: 'keep' };
}

export function createInitialWindowState(params: {
  count: number;
  defaultHeight: number;
  initialTurnKey: string | null;
  turnKeys?: string[];
  /**
   * Global start index of the loaded turnKeys within the full turn list.
   * Used to convert the local index in turnKeys to a global index for
   * correct window positioning in sparse mode.
   */
  loadedStartIndex?: number;
}): WindowState {
  const {
    count,
    defaultHeight: _defaultHeight,
    initialTurnKey,
    turnKeys,
    loadedStartIndex = 0,
  } = params;
  const overscan = VIRTUAL_WINDOW_CONFIG.overscanUp;
  if (count === 0) {
    return { start: 0, end: 0 };
  }

  if (initialTurnKey == null) {
    // No anchor → show bottom (standard chat behavior)
    const start = Math.max(0, count - overscan * 2);
    return { start, end: count };
  }

  // Has anchor with turnKeys: pure math — compute windowed view around target index
  if (turnKeys != null) {
    const localIndex = turnKeys.indexOf(initialTurnKey);
    if (localIndex === -1) {
      // turnKey not found in data, fallback to bottom
      const start = Math.max(0, count - overscan * 2);
      return { start, end: count };
    }
    const globalIndex = loadedStartIndex + localIndex;
    const start = Math.max(0, globalIndex - overscan);
    const end = Math.min(count, globalIndex + overscan * 2);
    return { start, end };
  }

  // Has anchor but no turnKeys: render all items (legacy fallback)
  return { start: 0, end: count };
}

export function isAtBottomPosition(
  scroller: HTMLElement,
  sums: number[],
  totalCount: number,
  scrollMargin: number,
  bottomMargin = 0,
  trailingHeight = 0,
): boolean {
  // Virtual content bottom in DOM coordinates: items + leading + trailing + bottom padding
  const contentBottom = sums[totalCount] + scrollMargin + trailingHeight + bottomMargin;
  // Current viewport bottom
  const viewportBottom = scroller.scrollTop + scroller.clientHeight;
  return contentBottom - viewportBottom <= AT_BOTTOM_THRESHOLD;
}

/**
 * Pure numeric version of isAtBottomPosition — no DOM access.
 * Suitable for use inside VirtualWindowEngine or any non-DOM context.
 *
 * `trailingHeight` covers any DOM placed after the items spacer (e.g. inline
 * message queue, h-48 sibling) so the virtual bottom matches the real bottom.
 */
export function isAtBottomByValues(
  scrollTop: number,
  viewportHeight: number,
  scrollMargin: number,
  sums: number[],
  totalCount: number,
  bottomMargin = 0,
  trailingHeight = 0,
): boolean {
  const contentBottom = sums[totalCount] + scrollMargin + trailingHeight + bottomMargin;
  const viewportBottom = scrollTop + viewportHeight;
  return contentBottom - viewportBottom <= AT_BOTTOM_THRESHOLD;
}

/**
 * Determines the anchor transition type for a view change.
 * Pure function — no side effects, no DOM access.
 * The actual action (bottom vs restore) is decided by measurementCache at apply time.
 */
export function resolveAnchorTransition(
  prev: string | null,
  next: string | null,
): AnchorTransition | null {
  if (prev === null && next !== null) return { type: 'mount' };
  if (prev !== null && next !== null && prev !== next) return { type: 'switch' };
  if (prev !== null && next === null) return { type: 'unmount' };
  return null;
}
