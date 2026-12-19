/**
 * Tests for the virtual scrolling window calculation.
 *
 * Three-segment layout:
 *
 *   ┌────────────────────────────────────────────────────────┐
 *   │            spacerTop  (NOT RENDERED)                   │
 *   │   items [0, windowStart) — height = prefixSums[windowStart]
 *   ├────────────────────────────────────────────────────────┤
 *   │            window  (RENDERED)                          │
 *   │   items [windowStart, windowEnd)                       │
 *   ├────────────────────────────────────────────────────────┤
 *   │            spacerBottom  (NOT RENDERED)                │
 *   │   items [windowEnd, count)                             │
 *   │   height = prefixSums[count] - prefixSums[windowEnd]   │
 *   └────────────────────────────────────────────────────────┘
 */

import { beforeEach, describe, expect, it } from 'vitest';

import { createInitialWindowState, upperBound, VIRTUAL_WINDOW_CONFIG } from './virtualWindowCore';

// ---------------------------------------------------------------------------
// upperBound
// ---------------------------------------------------------------------------

describe('upperBound', () => {
  it('returns 0 when target is below all values', () => {
    expect(upperBound([0, 100, 200, 300], -1)).toBe(0);
  });

  it('returns 0 for target equal to prefixSums[0]', () => {
    expect(upperBound([0, 100, 200, 300], 0)).toBe(0);
  });

  it('finds exact match in the middle', () => {
    // sums[2] = 200 <= 200, sums[3] = 300 > 200 → index 2
    expect(upperBound([0, 100, 200, 300], 200)).toBe(2);
  });

  it('finds the largest i where sums[i] <= target (between two values)', () => {
    // sums[1] = 100 <= 150, sums[2] = 200 > 150 → index 1
    expect(upperBound([0, 100, 200, 300], 150)).toBe(1);
  });

  it('returns last index when target >= all values', () => {
    expect(upperBound([0, 100, 200, 300], 300)).toBe(3);
    expect(upperBound([0, 100, 200, 300], 999)).toBe(3);
  });

  it('works on a single-element array', () => {
    expect(upperBound([0], 0)).toBe(0);
    expect(upperBound([0], 50)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// createInitialWindowState — anchor-aware initial window
// ---------------------------------------------------------------------------

describe('createInitialWindowState', () => {
  const COUNT = 50;
  const OVERSCAN = VIRTUAL_WINDOW_CONFIG.overscanUp;
  const DEFAULT_HEIGHT = 300;

  describe('no anchor (first entry → scroll to bottom)', () => {
    const result = createInitialWindowState({
      count: COUNT,
      defaultHeight: DEFAULT_HEIGHT,
      initialTurnKey: null,
    });

    it('start is near the bottom (count - 2*overscan)', () => {
      expect(result.start).toBe(Math.max(0, COUNT - OVERSCAN * 2));
    });

    it('end equals count', () => {
      expect(result.end).toBe(COUNT);
    });
  });

  describe('has anchor with turnKeys (restore position via math)', () => {
    // COUNT=50, OVERSCAN=20, turnKeys: 'turn_0'..'turn_49', target: 'turn_25' (index 25)
    // start = max(0, 25-20) = 5, end = min(50, 25+40) = 50
    const TURN_KEYS = Array.from({ length: COUNT }, (_, i) => `turn_${i}`);
    const result = createInitialWindowState({
      count: COUNT,
      defaultHeight: DEFAULT_HEIGHT,
      initialTurnKey: 'turn_25',
      turnKeys: TURN_KEYS,
    });

    it('start is positioned before the target with overscan', () => {
      expect(result.start).toBe(5); // max(0, 25-20)
    });

    it('end is positioned after the target with overscan (clamped to count)', () => {
      expect(result.end).toBe(50); // min(50, 25+40) = 50
    });
  });

  describe('sparse mode: anchor with loadedStartIndex > 0', () => {
    // Scenario: totalCount=200, loaded turns [100..149] (50 items), anchor at local index 10
    // globalIndex = 100 + 10 = 110
    // start = max(0, 110-20) = 90, end = min(200, 110+40) = 150
    const TOTAL_COUNT = 200;
    const LOADED_START = 100;
    const LOADED_KEYS = Array.from({ length: 50 }, (_, i) => `turn_${LOADED_START + i}`);
    const result = createInitialWindowState({
      count: TOTAL_COUNT,
      defaultHeight: DEFAULT_HEIGHT,
      initialTurnKey: 'turn_110',
      turnKeys: LOADED_KEYS,
      loadedStartIndex: LOADED_START,
    });

    it('computes start using global index (loadedStartIndex + localIndex)', () => {
      // globalIndex=110, start = max(0, 110-20) = 90
      expect(result.start).toBe(90);
    });

    it('computes end using global index', () => {
      // end = min(200, 110+40) = 150
      expect(result.end).toBe(150);
    });
  });

  describe('sparse mode: loadedStartIndex=0 behaves like non-sparse', () => {
    const TURN_KEYS = Array.from({ length: COUNT }, (_, i) => `turn_${i}`);
    const withExplicitZero = createInitialWindowState({
      count: COUNT,
      defaultHeight: DEFAULT_HEIGHT,
      initialTurnKey: 'turn_25',
      turnKeys: TURN_KEYS,
      loadedStartIndex: 0,
    });
    const withoutParam = createInitialWindowState({
      count: COUNT,
      defaultHeight: DEFAULT_HEIGHT,
      initialTurnKey: 'turn_25',
      turnKeys: TURN_KEYS,
    });

    it('produces identical results with explicit 0 and omitted loadedStartIndex', () => {
      expect(withExplicitZero).toEqual(withoutParam);
    });

    it('start is correct', () => {
      expect(withExplicitZero.start).toBe(5); // max(0, 25-20)
    });
  });

  describe('has anchor but turnKey not found in turnKeys → fallback to bottom', () => {
    const TURN_KEYS = Array.from({ length: COUNT }, (_, i) => `turn_${i}`);
    const result = createInitialWindowState({
      count: COUNT,
      defaultHeight: DEFAULT_HEIGHT,
      initialTurnKey: 'turn_unknown',
      turnKeys: TURN_KEYS,
    });

    it('falls back to bottom (start near count - 2*overscan)', () => {
      expect(result.start).toBe(Math.max(0, COUNT - OVERSCAN * 2));
    });

    it('end equals count', () => {
      expect(result.end).toBe(COUNT);
    });
  });

  describe('has anchor without turnKeys (legacy: render all for DOM positioning)', () => {
    const result = createInitialWindowState({
      count: COUNT,
      defaultHeight: DEFAULT_HEIGHT,
      initialTurnKey: 'turn_25',
    });

    it('renders all items so the target turn is available for positioning', () => {
      expect(result.start).toBe(0);
      expect(result.end).toBe(COUNT);
    });
  });

  describe('empty list', () => {
    const result = createInitialWindowState({
      count: 0,
      defaultHeight: DEFAULT_HEIGHT,
      initialTurnKey: null,
    });

    it('returns empty window', () => {
      expect(result.start).toBe(0);
      expect(result.end).toBe(0);
    });
  });

  describe('small list (count < 2*overscan)', () => {
    const result = createInitialWindowState({
      count: 5,
      defaultHeight: DEFAULT_HEIGHT,
      initialTurnKey: null,
    });

    it('start is clamped to 0', () => {
      expect(result.start).toBe(0);
    });

    it('renders all items', () => {
      expect(result.end).toBe(5);
    });
  });
});

// ---------------------------------------------------------------------------
// In-memory measurement cache — simulated channel-switch scenarios
// ---------------------------------------------------------------------------

describe('anchor restore flow (channel switch) — in-memory cache', () => {
  type TabAnchor = { turnKey: string; offsetFromTop: number };
  let cache: Map<string, TabAnchor | null>;

  beforeEach(() => {
    cache = new Map();
  });

  /**
   * Simulate the tab-switch flow:
   *   1. Save cachedAnchor for oldViewKey to in-memory cache
   *   2. Load anchor for newViewKey from in-memory cache
   *   3. Compute initial window state
   */
  function simulateChannelSwitch(
    oldViewKey: string,
    newViewKey: string,
    cachedAnchor: TabAnchor | null,
    totalCount: number,
    defaultHeight: number,
  ) {
    // Step 1: save old anchor to cache. null means "restore this view to bottom".
    cache.set(oldViewKey, cachedAnchor);

    // Step 2: load new anchor from cache
    const newAnchor = cache.get(newViewKey) ?? null;

    // Step 3: compute initial window
    const winState = createInitialWindowState({
      count: totalCount,
      defaultHeight,
      initialTurnKey: newAnchor?.turnKey ?? null,
    });

    return { newAnchor, winState };
  }

  it('first entry (no anchor) → initial window targets bottom', () => {
    const winState = createInitialWindowState({
      count: 50,
      defaultHeight: 300,
      initialTurnKey: null,
    });
    expect(winState.end).toBe(50);
    expect(winState.start).toBeGreaterThan(0);
  });

  it('second entry (has anchor) → initial window renders all items for restoration', () => {
    const anchor: TabAnchor = { turnKey: 'turn_20', offsetFromTop: 50 };
    cache.set('session-1', anchor);

    const loaded = cache.get('session-1') ?? null;
    expect(loaded).toEqual(anchor);

    const winState = createInitialWindowState({
      count: 50,
      defaultHeight: 300,
      initialTurnKey: loaded!.turnKey,
    });
    expect(winState.start).toBe(0);
    expect(winState.end).toBe(50);
  });

  it('channel switch → old anchor saved, new anchor loaded', () => {
    // Pre-populate: channel B has a cached anchor
    const anchorB: TabAnchor = { turnKey: 'turn_30', offsetFromTop: 100 };
    cache.set('channel-B', anchorB);

    // Currently on channel A with a cached anchor
    const cachedA: TabAnchor = { turnKey: 'turn_10', offsetFromTop: 75 };

    // Switch from A → B
    const { newAnchor, winState } = simulateChannelSwitch(
      'channel-A',
      'channel-B',
      cachedA,
      50,
      300,
    );

    // Old anchor (A) should be cached
    expect(cache.get('channel-A')).toEqual(cachedA);

    // New anchor (B) should be loaded
    expect(newAnchor).toEqual(anchorB);

    // Window should render items around anchor for restoration
    expect(winState.start).toBe(0);
    expect(winState.end).toBe(50);
  });

  it('switch back → previously saved anchor is restored', () => {
    const anchorA: TabAnchor = { turnKey: 'turn_10', offsetFromTop: 75 };
    const anchorB: TabAnchor = { turnKey: 'turn_30', offsetFromTop: 100 };

    // Step 1: Switch from A to B (save A's anchor)
    simulateChannelSwitch('channel-A', 'channel-B', anchorA, 50, 300);

    // Step 2: Switch from B back to A (save B's anchor, load A's)
    const { newAnchor, winState } = simulateChannelSwitch(
      'channel-B',
      'channel-A',
      anchorB,
      50,
      300,
    );

    // A's anchor should be restored
    expect(newAnchor).toEqual(anchorA);
    expect(winState.start).toBe(0);
    expect(winState.end).toBe(50);

    // B's anchor should also be saved
    expect(cache.get('channel-B')).toEqual(anchorB);
  });

  it('position then switch without scrolling → cachedAnchor preserved', () => {
    const positionedAnchor: TabAnchor = { turnKey: 'turn_25', offsetFromTop: 60 };

    // Anchor is set from scroll handler
    cache.set('channel-A', positionedAnchor);

    // Switch away from A without scrolling
    simulateChannelSwitch('channel-A', 'channel-B', positionedAnchor, 50, 300);

    // The anchor for A should be preserved
    expect(cache.get('channel-A')).toEqual(positionedAnchor);

    // Switch back to A
    const { newAnchor } = simulateChannelSwitch('channel-B', 'channel-A', null, 50, 300);
    expect(newAnchor).toEqual(positionedAnchor);
  });

  it('at-bottom view saves null anchor as an explicit bottom restore state', () => {
    // User scrolls to bottom → cachedAnchor becomes null
    // Switch from A to B with null cachedAnchor
    simulateChannelSwitch('channel-A', 'channel-B', null, 50, 300);

    // Bottom is an explicit state, not "no cache entry".
    expect(cache.get('channel-A')).toBeNull();
  });
});
