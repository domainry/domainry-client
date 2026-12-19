import { describe, expect, it } from 'vitest';
import { VirtualWindowEngine } from './VirtualWindowEngine';
import { ITEM_GAP } from './virtualWindowCore';

function makeKeys(n: number): string[] {
  return Array.from({ length: n }, (_, i) => `turn-${i}`);
}

function makeKeyRange(start: number, end: number): string[] {
  return Array.from({ length: Math.max(0, end - start) }, (_, i) => `turn-${start + i}`);
}

function saveCurrentRuntimeAnchor(
  engine: VirtualWindowEngine,
  _keys: string[],
  _loadedStartIndex = 0,
) {
  return engine.captureCommittedSnapshot();
}

describe('VirtualWindowEngine', () => {
  // --- 1. setItems atomicity ---
  describe('setItems atomicity', () => {
    it('updates sums + window in one pass', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(5);
      engine.setItems(5, keys);

      const snap = engine.getSnapshot();
      // window covers items; totalHeight = 5 * (100 + ITEM_GAP)
      expect(snap.totalHeight).toBe(5 * (100 + ITEM_GAP));
      expect(snap.windowEnd).toBeGreaterThan(0);
    });

    it('is consistent when called multiple times', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setItems(3, makeKeys(3));
      const snap1 = engine.getSnapshot();

      engine.setItems(5, makeKeys(5));
      const snap2 = engine.getSnapshot();

      expect(snap2.totalHeight).toBe(5 * (100 + ITEM_GAP));
      expect(snap2.totalHeight).toBeGreaterThan(snap1.totalHeight);
    });
  });

  // --- 1b. setItems idempotency ---
  describe('setItems idempotency', () => {
    it('identical setItems calls report no structure change', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(5);
      engine.setItems(5, keys);

      const fact = engine.setItems(5, keys);
      expect(fact.structureChanged).toBe(false);
    });

    it('changing count reports structure change', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setItems(5, makeKeys(5));

      const fact = engine.setItems(6, makeKeys(6));
      expect(fact.structureChanged).toBe(true);
    });

    it('changing loadedRange reports structure change', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(10);
      engine.setItems(20, keys, 0, 10);

      const fact = engine.setItems(20, keys, 5, 15);
      expect(fact.structureChanged).toBe(true);
    });

    it('repeated identical calls with sparse window stay idempotent', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(10);
      engine.setItems(20, keys, 5, 15);

      const fact = engine.setItems(20, keys, 5, 15);
      expect(fact.structureChanged).toBe(false);
    });
  });

  // --- 1c. setItems structure facts ---
  describe('setItems structure facts', () => {
    it('prepend reports anchor delta for element anchor', () => {
      const engine = new VirtualWindowEngine(100);
      const itemH = 100 + ITEM_GAP; // effective height per item
      const keys = makeKeys(20);
      engine.setViewport(600, 0, 0);
      engine.setItems(20, keys);
      engine.scrollToBottom();

      // Scroll to mid-page to get element anchor (not bottom)
      engine.handleScroll(10 * itemH, 600, 0);

      // Now simulate prepend: totalCount increases, loadedStart shifts.
      const prependKeys = ['p-0', 'p-1', 'p-2', 'p-3', 'p-4', ...keys];
      const fact = engine.setItems(25, prependKeys, 0, 25);
      expect(fact.structureChanged).toBe(true);
      expect(fact.anchorPreserved).toBe(true);
      expect(fact.anchorDelta).toBe(5 * itemH);
      expect(fact.isPinnedToBottom).toBe(false);
    });

    it('append-only reports zero anchor delta for element anchor', () => {
      const engine = new VirtualWindowEngine(100);
      const itemH = 100 + ITEM_GAP;
      engine.setViewport(600, 0, 0);
      engine.setItems(20, makeKeys(20));
      engine.scrollToBottom();

      // Scroll to mid-page to get element anchor
      engine.handleScroll(10 * itemH, 600, 0);

      // Append: add items at the end only
      const fact = engine.setItems(25, makeKeys(25));

      expect(fact.structureChanged).toBe(true);
      expect(fact.anchorPreserved).toBe(true);
      expect(fact.anchorDelta).toBe(0);
    });

    it('prepend reports exact anchor delta', () => {
      const engine = new VirtualWindowEngine(100);
      const itemH = 100 + ITEM_GAP;
      engine.setViewport(600, 0, 0);
      engine.setItems(10, makeKeys(10));
      engine.scrollToBottom();

      // Scroll to index 5
      const scrollPos = 5 * itemH;
      engine.handleScroll(scrollPos, 600, 0);

      // Prepend 3 items: the anchor's prefixSum shifts by 3 * itemH
      const prependKeys = ['p-0', 'p-1', 'p-2', ...makeKeys(10)];
      const fact = engine.setItems(13, prependKeys, 0, 13);
      expect(fact.anchorDelta).toBe(3 * itemH);
    });

    it('setItems updates structure without owning scroll intent policy', () => {
      const engine = new VirtualWindowEngine(100);
      const itemH = 100 + ITEM_GAP;
      engine.setViewport(600, 0, 0);
      engine.setItems(10, makeKeys(10));
      engine.scrollToBottom();
      engine.handleScroll(5 * itemH, 600, 0);

      const prependKeys = ['p-0', 'p-1', 'p-2', ...makeKeys(10)];
      const fact = engine.setItems(13, prependKeys, 0, 13);

      expect(fact.anchorDelta).toBe(3 * itemH);
      expect(engine.getSnapshot().totalHeight).toBe(13 * itemH);
    });

  });

  // --- 2. setItemHeight / setItemHeights -> snapshot change ---
  describe('setItemHeight / setItemHeights', () => {
    it('setItemHeight updates snapshot', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(3);
      engine.setItems(3, keys);

      const snapBefore = engine.getSnapshot();
      engine.setItemHeight('turn-0', 200);
      const snapAfter = engine.getSnapshot();

      // totalHeight should increase by 100 (200 - 100)
      expect(snapAfter.totalHeight).toBe(snapBefore.totalHeight + 100);
    });

    it('setItemHeight with same value returns null and keeps snapshot stable', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setItems(3, makeKeys(3));
      engine.setItemHeight('turn-0', 200);

      const snapBefore = engine.getSnapshot();

      // Same height again — should be no-op
      const intent = engine.setItemHeight('turn-0', 200);
      expect(intent).toBeNull();
      expect(engine.getSnapshot()).toBe(snapBefore);
    });

    it('setItemHeights batch updates', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(3);
      engine.setItems(3, keys);

      const snapBefore = engine.getSnapshot();
      engine.setItemHeights([
        { key: 'turn-0', height: 200 },
        { key: 'turn-1', height: 150 },
      ]);
      const snapAfter = engine.getSnapshot();

      // Delta: (200-100) + (150-100) = 150
      expect(snapAfter.totalHeight).toBe(snapBefore.totalHeight + 150);
    });

    it('expands the bottom window when collapsed rows no longer fill the viewport', () => {
      const engine = new VirtualWindowEngine(300);
      const keys = makeKeys(55);
      engine.setViewport(900, 0, 0);
      engine.setItems(55, keys);
      engine.scrollToBottom();

      const before = engine.getSnapshot();
      engine.setItemHeights(
        keys
          .slice(before.windowStart, before.windowEnd)
          .map(key => ({ key, height: 20 })),
      );
      const after = engine.getSnapshot();

      expect(after.windowStart).toBeLessThan(before.windowStart);
      expect(after.windowEnd).toBe(before.windowEnd);
    });

    it('counts turn spacing only through the measured item height', () => {
      const engine = new VirtualWindowEngine(100, 0);
      engine.setItems(2, makeKeys(2));

      expect(engine.getSnapshot().totalHeight).toBe(200);
    });

    it('setItemHeight rounds to integer', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setItems(2, makeKeys(2));

      engine.setItemHeight('turn-0', 150.7);
      const snap = engine.getSnapshot();
      // 151 + 100 + 2 * ITEM_GAP
      expect(snap.totalHeight).toBe(151 + 100 + 2 * ITEM_GAP);
    });

    it('setItemHeight ignores height <= 0', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setItems(2, makeKeys(2));
      const snapBefore = engine.getSnapshot();

      engine.setItemHeight('turn-0', 0);
      engine.setItemHeight('turn-0', -10);
      expect(engine.getSnapshot()).toBe(snapBefore);
    });
  });

  // --- 3. handleScroll -> anchor + window shift ---
  describe('handleScroll', () => {
    it('updates window when scrolled beyond lazy shift threshold', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(100);
      engine.setItems(100, keys);
      engine.scrollToBottom();

      // Scroll to top area — well outside the current window
      engine.handleScroll(0, 600, 0);
      const snap2 = engine.getSnapshot();

      // After scrolling to top, windowStart should be 0
      expect(snap2.windowStart).toBe(0);
    });

    it('lazy shift: skips recalc when within margin', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(100);
      engine.setItems(100, keys);
      engine.scrollToBottom();

      // Scroll to a middle position to establish a window
      engine.handleScroll(3000, 600, 0);
      const snap1 = engine.getSnapshot();

      // Tiny scroll within the same window — should not recalc
      engine.handleScroll(3001, 600, 0);
      const snap2 = engine.getSnapshot();
      expect(snap2.windowStart).toBe(snap1.windowStart);
      expect(snap2.windowEnd).toBe(snap1.windowEnd);
    });

    it('leaving real bottom inside trailing content clears bottom anchor', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(20);
      engine.switchView({
        totalCount: 20,
        keys,
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
        trailingHeight: 1000,
        snapshot: null,
      });

      const totalItemsHeight = engine.getTotalHeight();
      const realBottomScrollTop = totalItemsHeight + 1000 - 600;
      engine.handleScroll(realBottomScrollTop - 180, 600, 0);

      expect(engine.getAnchor()).toEqual({
        type: 'element',
        index: 19,
        offset: realBottomScrollTop - 180 - (19 * (100 + ITEM_GAP)),
      });
      expect(engine.isPinnedToBottom()).toBe(false);
    });

    it('keeps the render window stable while viewport remains inside current window pixels', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(100);
      engine.switchView({
        totalCount: 100,
        keys,
        loadedStart: 0,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
        trailingHeight: 500,
        snapshot: null,
      });
      const bottomWindow = engine.getSnapshot();

      const realBottomScrollTop = engine.getTotalHeight() + 500 - 600;
      engine.handleScroll(realBottomScrollTop - 180, 600, 0);

      expect(engine.isPinnedToBottom()).toBe(false);
      expect(engine.getSnapshot().windowStart).toBe(bottomWindow.windowStart);
      expect(engine.getSnapshot().windowEnd).toBe(bottomWindow.windowEnd);
    });

    it('uses scroll direction to bias the next render window forward', () => {
      const engine = new VirtualWindowEngine(100);
      const itemH = 100 + ITEM_GAP;
      const keys = makeKeys(200);
      engine.setViewport(600, 0, 0);
      engine.setItems(200, keys);

      engine.handleScroll(80 * itemH, 600, 0);
      const stable = engine.getSnapshot();

      engine.handleScroll(100 * itemH, 600, 0, 'down');
      const down = engine.getSnapshot();

      expect(down.windowStart).toBeGreaterThan(stable.windowStart);
      expect(down.windowEnd).toBeGreaterThan(stable.windowEnd);
      expect(down.windowEnd - down.windowStart).toBe(stable.windowEnd - stable.windowStart);
    });
  });

  describe('estimateWindowForScrollTop', () => {
    it('estimates a future window without mutating the current anchor or snapshot', () => {
      const engine = new VirtualWindowEngine(100);
      const itemHeight = 100 + ITEM_GAP;
      engine.setViewport(600, 0, 0);
      engine.setItems(200, makeKeys(200));
      engine.handleScroll(20 * itemHeight, 600, 0);

      const snapshotBefore = engine.getSnapshot();
      const anchorBefore = engine.getAnchor();

      const predicted = engine.estimateWindowForScrollTop(80 * itemHeight);

      expect(predicted.start).toBeLessThanOrEqual(80);
      expect(predicted.end).toBeGreaterThan(80);
      expect(engine.getSnapshot()).toBe(snapshotBefore);
      expect(engine.getAnchor()).toEqual(anchorBefore);
    });

    it('can estimate a direction-biased future window without mutating state', () => {
      const engine = new VirtualWindowEngine(100);
      const itemHeight = 100 + ITEM_GAP;
      engine.setViewport(600, 0, 0);
      engine.setItems(200, makeKeys(200));
      engine.handleScroll(20 * itemHeight, 600, 0);

      const snapshotBefore = engine.getSnapshot();
      const stable = engine.estimateWindowForScrollTop(80 * itemHeight);
      const down = engine.estimateWindowForScrollTop(80 * itemHeight, 'down');

      expect(down.start).toBeGreaterThan(stable.start);
      expect(down.end).toBeGreaterThan(stable.end);
      expect(down.end - down.start).toBe(stable.end - stable.start);
      expect(engine.getSnapshot()).toBe(snapshotBefore);
    });

    it('uses global indexes when estimating inside a sparse loaded range', () => {
      const engine = new VirtualWindowEngine(100);
      const itemHeight = 100 + ITEM_GAP;
      engine.setViewport(600, 0, 0);
      engine.setItems(200, makeKeys(40), 80, 120);

      const predicted = engine.estimateWindowForScrollTop(100 * itemHeight);

      expect(predicted.start).toBeGreaterThanOrEqual(80);
      expect(predicted.start).toBeLessThanOrEqual(100);
      expect(predicted.end).toBeGreaterThan(100);
    });
  });

  // --- 4. scrollToBottom / resolveIndexLocateIntent ---
  describe('scrollToBottom / resolveIndexLocateIntent', () => {
    it('scrollToBottom sets scroll command to end', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setItems(50, makeKeys(50));
      engine.handleScroll(0, 600, 0);

      const target = engine.scrollToBottom()?.command;
      expect(target).not.toBeNull();
      expect(target!.scrollTop).toBeGreaterThan(0);

      const snap = engine.getSnapshot();
      expect(snap.windowEnd).toBe(50);
    });

    it('resolveIndexLocateIntent sets scroll command correctly', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setItems(50, makeKeys(50));
      engine.handleScroll(0, 600, 0);

      const target = engine.resolveIndexLocateIntent(10)?.command;
      expect(target).not.toBeNull();
      // Scroll command should be at prefix sum of index 10
      expect(target!.scrollTop).toBe(10 * (100 + ITEM_GAP));
    });

    it('resolveIndexLocateIntent with offset', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setItems(50, makeKeys(50));
      engine.handleScroll(0, 600, 0);

      const target = engine.resolveIndexLocateIntent(10, 50)?.command;
      expect(target).not.toBeNull();
      expect(target!.scrollTop).toBe(10 * (100 + ITEM_GAP) - 50);
    });

    it('resolveIndexLocateWindow previews the target window without changing the anchor', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setViewport(600, 0, 0);
      engine.setItems(50, makeKeys(50));
      engine.handleScroll(0, 600, 0);
      const beforeAnchor = engine.getAnchor();
      const beforeSnapshot = engine.getSnapshot();

      const window = engine.resolveIndexLocateWindow(10, 50);

      expect(window).not.toBeNull();
      expect(window!.start).toBeLessThanOrEqual(10);
      expect(window!.end).toBeGreaterThan(10);
      expect(engine.getAnchor()).toEqual(beforeAnchor);
      expect(engine.getSnapshot()).toEqual(beforeSnapshot);
    });

    it('resolveIndexLocateIntent ignores out-of-range', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setItems(5, makeKeys(5));
      expect(engine.resolveIndexLocateIntent(-1)).toBeNull();
      expect(engine.resolveIndexLocateIntent(5)).toBeNull();
    });
  });

  // --- 5. saveSnapshot / restoreSnapshot round-trip ---
  describe('saveSnapshot / restoreSnapshot', () => {
    it('round-trips at bottom anchor', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setItems(10, makeKeys(10));
      engine.setItemHeight('turn-3', 200);

      const saved = engine.saveSnapshot();
      expect(saved.position).toEqual({ kind: 'bottom' });
      expect(saved.measuredHeights.get('turn-3')).toBe(200);

      // Create a fresh engine and restore
      const engine2 = new VirtualWindowEngine(100);
      engine2.setItems(10, makeKeys(10));
      engine2.restoreSnapshot(saved);

      const snap = engine2.getSnapshot();
      // Should have the measured height restored
      expect(snap.totalHeight).toBe(engine.getSnapshot().totalHeight);
    });

    it('round-trips at element anchor', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(50);
      engine.setItems(50, keys);
      engine.scrollToBottom();
      engine.handleScroll(1500, 600, 0);

      // handleScroll should set an element anchor (not bottom)
      const saved = saveCurrentRuntimeAnchor(engine, keys);
      expect(saved.position.kind).toBe('anchor');
      if (saved.position.kind === 'anchor') {
        expect(saved.position.turnKey).toMatch(/^turn-/);
      }

      // Restore into a fresh engine
      const engine2 = new VirtualWindowEngine(100);
      engine2.setItems(50, keys);
      const resolution = engine2.restoreSnapshot(saved);
      expect(resolution.kind).toBe('restored');
      const target = resolution.kind === 'restored' ? resolution.intent?.command : null;
      expect(target).not.toBeNull();
    });

    it('saveSnapshot serializes a supplied turn anchor', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(50);
      engine.setItems(50, keys);

      const saved = engine.saveSnapshot({
        kind: 'anchor',
        turnKey: 'turn-22',
        globalIndex: 22,
        offsetFromTop: 40,
      });

      const engine2 = new VirtualWindowEngine(100);
      engine2.setItems(50, keys);
      const resolution = engine2.restoreSnapshot(saved);
      const target = resolution.kind === 'restored' ? resolution.intent?.command : null;

      expect(saved.position.kind).toBe('anchor');
      if (saved.position.kind !== 'anchor') throw new Error('expected anchor position');
      expect(saved.position.turnKey).toBe('turn-22');
      expect(target).toMatchObject({
        kind: 'absolute',
        scrollTop: 22 * (100 + ITEM_GAP) - saved.position.offsetFromTop,
      });
    });

    it('saveSnapshot includes anchor globalIndex', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(20);
      engine.setViewport(600, 0, 0);
      engine.setItems(100, keys, 40, 60);
      engine.handleScroll(45 * (100 + ITEM_GAP), 600, 0);

      const saved = engine.saveSnapshot({
        kind: 'anchor',
        turnKey: 'turn-5',
        globalIndex: 45,
        offsetFromTop: 0,
      });

      expect(saved.position).toMatchObject({
        kind: 'anchor',
        turnKey: 'turn-5',
        globalIndex: 45,
      });
    });

    it('saveSnapshot stores the supplied anchor without clamping to the loaded slice edge', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setViewport(600, 0, 0);
      engine.setItems(100, makeKeyRange(40, 60), 40, 60);

      const saved = engine.saveSnapshot({
        kind: 'anchor',
        turnKey: 'turn-30',
        globalIndex: 30,
        offsetFromTop: 0,
      });

      expect(saved.position).toMatchObject({ kind: 'anchor', globalIndex: 30 });
    });

    it('switchView with snapshot anchor in loaded slice restores', () => {
      const engine = new VirtualWindowEngine(100);
      const resolution = engine.switchView({
        totalCount: 20,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
        snapshot: {
          measuredHeights: new Map(),
          position: {
            kind: 'anchor',
            turnKey: 'turn-10',
            globalIndex: 10,
            offsetFromTop: 0,
          },
        },
      });

      expect(resolution.kind).toBe('restored');
    });

    it('switchView restores from snapshot anchor and offset', () => {
      const engine = new VirtualWindowEngine(100);
      const resolution = engine.switchView({
        totalCount: 20,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
        snapshot: {
          measuredHeights: new Map(),
          position: {
            kind: 'anchor',
            turnKey: 'turn-10',
            globalIndex: 10,
            offsetFromTop: 42,
          },
        },
      });

      const target = resolution.kind === 'restored' ? resolution.intent?.command : null;
      expect(target).toMatchObject({
        kind: 'absolute',
        scrollTop: 10 * (100 + ITEM_GAP) - 42,
      });
    });

    it('switchView restores when anchor globalIndex drifts but turnKey remains loaded', () => {
      const engine = new VirtualWindowEngine(100);
      const resolution = engine.switchView({
        totalCount: 20,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
        snapshot: {
          measuredHeights: new Map(),
          position: {
            kind: 'anchor',
            turnKey: 'turn-9',
            globalIndex: 10,
            offsetFromTop: 0,
          },
        },
      });

      expect(resolution.kind).toBe('restored');
      expect(engine.getAnchor()).toEqual({ type: 'element', index: 9, offset: -0 });
    });

    it('switchView with snapshot anchor outside loaded slice defers', () => {
      const engine = new VirtualWindowEngine(100);
      const resolution = engine.switchView({
        totalCount: 100,
        keys: makeKeyRange(80, 100),
        loadedStart: 80,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
        snapshot: {
          measuredHeights: new Map(),
          position: {
            kind: 'anchor',
            turnKey: 'turn-10',
            globalIndex: 10,
            offsetFromTop: 0,
          },
        },
      });

      expect(resolution.kind).toBe('deferred');
    });

    it('switchView with mismatched anchor key defers', () => {
      const engine = new VirtualWindowEngine(100);
      const resolution = engine.switchView({
        totalCount: 20,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
        snapshot: {
          measuredHeights: new Map(),
          position: {
            kind: 'anchor',
            turnKey: 'missing-turn',
            globalIndex: 10,
            offsetFromTop: 0,
          },
        },
      });

      expect(resolution.kind).toBe('deferred');
    });

    it('switchView with null snapshot returns bottom', () => {
      const engine = new VirtualWindowEngine(100);
      const resolution = engine.switchView({
        totalCount: 20,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
        snapshot: null,
      });

      expect(resolution.kind).toBe('bottom');
    });

    it('restoreSnapshot defers when anchor is not loaded', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setViewport(600, 0, 0);
      engine.setItems(100, makeKeyRange(80, 100), 80, 100);

      const resolution = engine.restoreSnapshot({
        measuredHeights: new Map(),
        position: {
          kind: 'anchor',
          turnKey: 'turn-10',
          globalIndex: 10,
          offsetFromTop: 0,
        },
      });

      expect(resolution.kind).toBe('deferred');
    });

    it('restoreSnapshot restores when anchor globalIndex drifts but turnKey remains loaded', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setViewport(600, 0, 0);
      engine.setItems(20, makeKeys(20));

      const resolution = engine.restoreSnapshot({
        measuredHeights: new Map(),
        position: {
          kind: 'anchor',
          turnKey: 'turn-9',
          globalIndex: 10,
          offsetFromTop: 0,
        },
      });

      expect(resolution.kind).toBe('restored');
      expect(engine.getAnchor()).toEqual({ type: 'element', index: 9, offset: -0 });
    });

    it('restoreSnapshot returns bottom for an explicit bottom position', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setViewport(600, 0, 0);
      engine.setItems(20, makeKeys(20));

      const resolution = engine.restoreSnapshot({
        measuredHeights: new Map(),
        position: { kind: 'bottom' },
      });

      expect(resolution.kind).toBe('bottom');
    });

  });

  // --- 6. getSnapshot reference stability ---
  describe('getSnapshot reference stability', () => {
    it('returns same reference when nothing changes', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setItems(5, makeKeys(5));

      const snap1 = engine.getSnapshot();
      const snap2 = engine.getSnapshot();
      expect(snap1).toBe(snap2); // same reference
    });

    it('returns new reference when snapshot changes', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setItems(5, makeKeys(5));
      const snap1 = engine.getSnapshot();

      engine.setItemHeight('turn-0', 500);
      const snap2 = engine.getSnapshot();
      expect(snap1).not.toBe(snap2);
    });
  });

  // --- 7. setItemHeights recalcWindow + scroll command compensation ---
  describe('setItemHeights recalcWindow + scroll command', () => {
    it('updates totalHeight but keeps window stable after height changes', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(50);
      engine.setItems(50, keys);
      engine.handleScroll(0, 600, 0);
      const snapBefore = engine.getSnapshot();

      // Resize several items — totalHeight changes but window stays stable
      engine.setItemHeights([
        { key: 'turn-0', height: 300 },
        { key: 'turn-1', height: 300 },
      ]);
      const snapAfter = engine.getSnapshot();

      // totalHeight must reflect the new sizes
      expect(snapAfter.totalHeight).toBe(snapBefore.totalHeight + (300 - 100) * 2);
      // Window boundaries must NOT change — measurement doesn't drive window
      expect(snapAfter.windowStart).toBe(snapBefore.windowStart);
      expect(snapAfter.windowEnd).toBe(snapBefore.windowEnd);
    });

    it('setItemHeights produces a bottom-stick command for bottom anchor', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(20);
      engine.setItems(20, keys);
      engine.scrollToBottom();
      // Scroll to bottom position to keep bottom anchor
      engine.handleScroll(20 * (100 + ITEM_GAP) - 600, 600, 0);
      // Scroll to bottom to ensure bottom anchor
      engine.scrollToBottom();

      // Now simulate ResizeObserver measuring new heights
      const target = engine.setItemHeights([
        { key: 'turn-18', height: 300 },
        { key: 'turn-19', height: 250 },
      ])?.command;
      expect(target).not.toBeNull();
      // Scroll command should pin to the new bottom
      const expectedTotal = 18 * (100 + ITEM_GAP) + (300 + ITEM_GAP) + (250 + ITEM_GAP);
      expect(target!.scrollTop).toBe(Math.max(0, expectedTotal - 600));
    });

    it('setItemHeights compensates scrollTop for element anchor', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(50);
      engine.setItems(50, keys);
      engine.scrollToBottom();
      // Scroll to a mid-page position to get element anchor
      engine.handleScroll(1500, 600, 0);

      // Items BEFORE the anchor resize
      const target = engine.setItemHeights([
        { key: 'turn-0', height: 300 },
        { key: 'turn-1', height: 300 },
      ])?.command;
      // Delta = (300 - 100) + (300 - 100) = 400 above the anchor.
      expect(target).not.toBeNull();
      expect(target!.kind).toBe('delta');
      if (target?.kind === 'delta') {
        expect(target.deltaScrollTop).toBe(400);
        expect(target.reason).toBe('height-compensate');
      }
    });

    it('setItemHeights with compensate false updates totalHeight without scroll intent', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(50);
      engine.setItems(50, keys);
      engine.scrollToBottom();
      engine.handleScroll(1500, 600, 0);
      const snapBefore = engine.getSnapshot();

      const intent = engine.setItemHeights(
        [
          { key: 'turn-0', height: 300 },
          { key: 'turn-1', height: 300 },
        ],
        { compensate: false },
      );
      const snapAfter = engine.getSnapshot();

      expect(intent).toBeNull();
      expect(snapAfter.totalHeight).toBe(snapBefore.totalHeight + 400);
    });

    it('setItemHeight also produces a scroll command (single item)', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(20);
      engine.setItems(20, keys);
      engine.scrollToBottom();
      const target = engine.setItemHeight('turn-19', 400)?.command;
      expect(target).not.toBeNull();
    });

    it('normalizes anchor across multiple items when the anchor item shrinks sharply', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(20);
      engine.setItems(20, keys);
      engine.scrollToBottom();

      engine.setItemHeight('turn-5', 400);

      engine.handleScroll(5 * (100 + ITEM_GAP) + 350, 600, 0);
      engine.setItemHeight('turn-5', 10);

      const saved = saveCurrentRuntimeAnchor(engine, keys);
      expect(saved.position).toMatchObject({ kind: 'anchor', turnKey: 'turn-8' });
    });
  });

  describe('handleViewportMetricsChanged', () => {
    it('non-bottom resize updates viewport and window without absolute scroll intent', () => {
      const engine = new VirtualWindowEngine(100);
      const itemH = 100 + ITEM_GAP;
      const keys = makeKeys(100);
      engine.setViewport(600, 0, 0);
      engine.setItems(100, keys);
      engine.scrollToBottom();
      engine.handleScroll(40 * itemH, 600, 0);

      const intent = engine.handleViewportMetricsChanged({
        scrollTop: 40 * itemH,
        viewportHeight: 500,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      const snap = engine.getSnapshot();

      expect(intent).toBeNull();
      expect(engine.getViewportHeight()).toBe(500);
      expect(snap.windowStart).toBeLessThanOrEqual(40);
      expect(snap.windowEnd).toBeGreaterThan(40);
    });

    it('bottom resize keeps bottom-stick intent with updated viewport metrics', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(20);
      engine.setViewport(600, 0, 0);
      engine.setItems(20, keys);
      engine.scrollToBottom();

      const intent = engine.handleViewportMetricsChanged({
        scrollTop: Math.max(0, engine.getTotalHeight() - 600),
        viewportHeight: 500,
        scrollMargin: 0,
        bottomMargin: 24,
      })?.command;

      expect(intent).not.toBeNull();
      expect(intent!.kind).toBe('absolute');
      if (intent?.kind === 'absolute') {
        expect(intent.reason).toBe('bottom-stick');
        expect(intent.scrollTop).toBe(Math.max(0, engine.getTotalHeight() + 24 - 500));
      }
    });
  });

  // --- 8. bottomMargin affects bottom scroll command ---
  describe('bottomMargin', () => {
    it('setViewport with bottomMargin affects bottom scroll command', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(20);
      engine.setViewport(600, 0, 24);
      const fact = engine.setItems(20, keys);
      const totalHeight = 20 * (100 + ITEM_GAP);
      expect(fact.isPinnedToBottom).toBe(true);
      expect(fact.bottomScrollTop).toBe(Math.max(0, totalHeight + 0 + 24 - 600));
    });

    it('setItemHeight with bottomMargin compensates correctly', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(20);
      engine.setViewport(600, 0, 24);
      engine.setItems(20, keys);
      engine.scrollToBottom();

      const target = engine.setItemHeight('turn-19', 400)?.command;
      expect(target).not.toBeNull();
      const totalHeight = 19 * (100 + ITEM_GAP) + (400 + ITEM_GAP);
      expect(target!.kind).toBe('absolute');
      if (target?.kind === 'absolute') {
        expect(target.scrollTop).toBe(Math.max(0, totalHeight + 0 + 24 - 600));
      }
    });

    it('setItemHeights with bottomMargin compensates correctly', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(20);
      engine.setViewport(600, 0, 24);
      engine.setItems(20, keys);
      engine.scrollToBottom();

      const target = engine.setItemHeights([
        { key: 'turn-18', height: 300 },
        { key: 'turn-19', height: 250 },
      ])?.command;
      expect(target).not.toBeNull();
      const totalHeight = 18 * (100 + ITEM_GAP) + (300 + ITEM_GAP) + (250 + ITEM_GAP);
      expect(target!.kind).toBe('absolute');
      if (target?.kind === 'absolute') {
        expect(target.scrollTop).toBe(Math.max(0, totalHeight + 0 + 24 - 600));
      }
    });

    it('switchView with bottomMargin sets correct scroll command', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(20);
      const resolution = engine.switchView({
        totalCount: 20,
        keys,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 24,
      });

      const target = resolution.kind === 'bottom' ? resolution.intent?.command : null;
      expect(target).not.toBeNull();
      const totalHeight = 20 * (100 + ITEM_GAP);
      expect(target!.scrollTop).toBe(Math.max(0, totalHeight + 0 + 24 - 600));
    });

    it('bottomMargin 0 preserves existing behavior', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(20);
      engine.setViewport(600, 0, 0);
      const fact = engine.setItems(20, keys);
      const totalHeight = 20 * (100 + ITEM_GAP);
      expect(fact.bottomScrollTop).toBe(Math.max(0, totalHeight - 600));
    });

    it('scrollMargin + bottomMargin combined', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(20);
      engine.setViewport(600, 50, 24);
      const fact = engine.setItems(20, keys);
      const totalHeight = 20 * (100 + ITEM_GAP);
      expect(fact.bottomScrollTop).toBe(Math.max(0, totalHeight + 50 + 24 - 600));
    });
  });

  // --- 9. Edge cases ---
  describe('edge cases', () => {
    it('totalCount = 0', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setItems(0, []);

      const snap = engine.getSnapshot();
      expect(snap.windowStart).toBe(0);
      expect(snap.windowEnd).toBe(0);
      expect(snap.totalHeight).toBe(0);
    });

    it('count 0 -> N', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setItems(0, []);

      const snap0 = engine.getSnapshot();
      expect(snap0.totalHeight).toBe(0);

      engine.setItems(10, makeKeys(10));
      const snap1 = engine.getSnapshot();
      expect(snap1.totalHeight).toBe(10 * (100 + ITEM_GAP));
      expect(snap1.windowEnd).toBeGreaterThan(0);
    });

    it('count N -> 0', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setItems(10, makeKeys(10));

      engine.setItems(0, []);
      const snap = engine.getSnapshot();
      expect(snap.windowStart).toBe(0);
      expect(snap.windowEnd).toBe(0);
      expect(snap.totalHeight).toBe(0);
    });

    it('scrollToBottom returns a fresh intent directly', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setItems(10, makeKeys(10));
      engine.handleScroll(0, 600, 0);
      const intent = engine.scrollToBottom();
      expect(intent).not.toBeNull();
    });

    it('sparse window: items outside loaded range use defaultHeight', () => {
      const engine = new VirtualWindowEngine(100);
      // 20 total items, but only items 5-15 are loaded
      const keys = makeKeys(10); // 10 loaded keys
      engine.setItems(20, keys, 5, 15);

      // Set a measured height for one loaded item
      engine.setItemHeight('turn-3', 200);

      const snap = engine.getSnapshot();
      // Total: 19 items at 100 + 1 item at 200 + 20 * ITEM_GAP
      expect(snap.totalHeight).toBe(19 * 100 + 200 + 20 * ITEM_GAP);
    });
  });

  // --- 10. Sparse anchor clamp and remap ---
  describe('sparse anchor clamp and remap', () => {
    it('dense→sparse: remap fail preserves element anchor inside loaded window', () => {
      const engine = new VirtualWindowEngine(100);
      const itemH = 100 + ITEM_GAP;
      const denseKeys = makeKeys(89);
      engine.setViewport(600, 0, 0);
      engine.setItems(89, denseKeys);
      engine.scrollToBottom();
      engine.handleScroll(40 * itemH, 600, 0);

      // Switch to sparse: the old anchorKey won't be in new keys → remap fails
      const sparseKeys = Array.from({ length: 92 }, (_, i) => `sparse-${i}`);
      engine.setItems(1473, sparseKeys, 1381, 1473);

      const snap = engine.getSnapshot();
      expect(snap.windowEnd).toBeLessThanOrEqual(1473);
      const anchor = engine.getAnchor();
      expect(anchor).not.toEqual({ type: 'bottom' });
      expect(anchor.type === 'element' ? anchor.index : -1).toBeGreaterThanOrEqual(1381);
      expect(anchor.type === 'element' ? anchor.index : 1473).toBeLessThan(1473);
    });

    it('sparse→dense shrink: out-of-range element anchor clamps instead of falling to bottom', () => {
      const engine = new VirtualWindowEngine(100);
      const itemH = 100 + ITEM_GAP;
      const sparseKeys = Array.from({ length: 93 }, (_, i) => `sparse-${i}`);
      engine.setViewport(600, 0, 0);
      engine.setItems(1474, sparseKeys, 1381, 1474);
      engine.scrollToBottom();
      engine.handleScroll(1450 * itemH, 600, 0);

      // Shrink to dense
      const denseKeys = makeKeys(1435);
      engine.setItems(1435, denseKeys, 0, 1435);

      const snap = engine.getSnapshot();
      expect(snap.windowEnd).toBeLessThanOrEqual(1435);
      expect(snap.windowStart).toBeGreaterThanOrEqual(0);
      expect(engine.getAnchor()).not.toEqual({ type: 'bottom' });
    });

    it('setItems remap success: anchor.index = newLoadedStart + newLocalIdx', () => {
      const engine = new VirtualWindowEngine(100);
      const itemH = 100 + ITEM_GAP;
      const keys1 = makeKeys(20);
      engine.setViewport(600, 0, 0);
      engine.setItems(20, keys1);
      engine.scrollToBottom();
      engine.handleScroll(10 * itemH, 600, 0);

      // New sparse data that still contains the same key (turn-10)
      const keys2 = Array.from({ length: 20 }, (_, i) => `turn-${i + 5}`);
      engine.setItems(30, keys2, 5, 25);

      const snap = engine.getSnapshot();
      expect(snap.windowStart).toBeLessThanOrEqual(10);
      expect(snap.windowEnd).toBeGreaterThan(10);
    });
  });

  // --- 11. returned scroll intents ---
  describe('returned scroll intents', () => {
    it('returns command with totalHeight', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setItems(10, makeKeys(10));
      const intent = engine.scrollToBottom();
      expect(intent).not.toBeNull();
      expect(intent!.command.kind).toBe('absolute');
      expect(intent!.totalHeight).toBe(10 * (100 + ITEM_GAP));
    });

    it('synthesizes intent for jump navigations (switchView)', () => {
      const engine = new VirtualWindowEngine(100);
      const resolution = engine.switchView({
        totalCount: 20,
        keys: makeKeys(20),
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      const intent = resolution.kind === 'bottom' ? resolution.intent : null;
      expect(intent).not.toBeNull();
      expect(intent!.command.kind).toBe('absolute');
      // switchView with bottom anchor produces bottom-stick
      expect(intent!.command.reason).toBe('bottom-stick');
    });

    it('non-deferred commands do not synthesize', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setViewport(600, 0, 0);
      engine.setItems(20, makeKeys(20));
      engine.scrollToBottom();

      // Height change compensation produces a direct command, not synthesized
      const intent = engine.setItemHeight('turn-19', 400);
      expect(intent).not.toBeNull();
      expect(intent!.command.reason).toBe('bottom-stick');
    });

    it('synthesizes intent when allowSynthetic is set (no explicit command)', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setViewport(600, 0, 0);
      engine.setItems(10, makeKeys(10));
      // scrollToBottom sets allowSynthetic + produces command
      const intent = engine.scrollToBottom();
      expect(intent).not.toBeNull();
      expect(intent!.command.kind).toBe('absolute');
    });
  });

  // --- 12. computeOffsetTop / getTotalHeight ---
  describe('computeOffsetTop / getTotalHeight', () => {
    it('computeOffsetTop returns prefix sum at window start', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setItems(10, makeKeys(10));

      expect(engine.computeOffsetTop(0)).toBe(0);
      expect(engine.computeOffsetTop(5)).toBe(5 * (100 + ITEM_GAP));
    });

    it('getTotalHeight returns total content height', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setItems(10, makeKeys(10));

      expect(engine.getTotalHeight()).toBe(10 * (100 + ITEM_GAP));
    });
  });

  // --- 13. setTrailingHeight ---
  describe('setTrailingHeight', () => {
    it('initial trailingHeight defaults to 0', () => {
      const engine = new VirtualWindowEngine(100);
      expect(engine.getTrailingHeight()).toBe(0);
    });

    it('rounds + clamps to non-negative integer', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setTrailingHeight(48.4);
      expect(engine.getTrailingHeight()).toBe(48);
      engine.setTrailingHeight(-10);
      expect(engine.getTrailingHeight()).toBe(0);
      engine.setTrailingHeight(120.6);
      expect(engine.getTrailingHeight()).toBe(121);
    });

    it('returns null when value is unchanged (rounded equality)', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setTrailingHeight(48);
      const intent = engine.setTrailingHeight(48.4); // rounds to same 48
      expect(intent).toBeNull();
    });

    it('returns null when not pinned to bottom', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setItems(10, makeKeys(10));
      engine.setViewport(300, 0, 0);
      // Drive anchor off bottom
      engine.handleScroll(0, 300, 0);
      expect(engine.isPinnedToBottom()).toBe(false);

      const intent = engine.setTrailingHeight(120);
      expect(intent).toBeNull();
    });

    it('emits bottom-stick scroll intent when pinned to bottom', () => {
      const engine = new VirtualWindowEngine(100);
      engine.setItems(10, makeKeys(10));
      engine.setViewport(300, 0, 0);
      // Pin to bottom by scrolling there
      const totalH = engine.getTotalHeight();
      engine.handleScroll(Math.max(0, totalH - 300), 300, 0);
      expect(engine.isPinnedToBottom()).toBe(true);

      const intent = engine.setTrailingHeight(80);
      expect(intent).not.toBeNull();
      expect(intent!.command.kind).toBe('absolute');
      expect(intent!.command.reason).toBe('bottom-stick');
      // Bottom now lives 80px lower in DOM coordinates.
      expect((intent!.command as { kind: 'absolute'; scrollTop: number }).scrollTop).toBe(
        Math.max(0, totalH + 80 - 300),
      );
    });

    it('subsequent setItemHeights when pinned uses updated trailingHeight', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(5);
      engine.setItems(5, keys);
      engine.setViewport(300, 0, 0);
      engine.handleScroll(Math.max(0, engine.getTotalHeight() - 300), 300, 0);
      engine.setTrailingHeight(60);

      // Trigger height compensation while pinned.
      const intent = engine.setItemHeights([{ key: keys[0], height: 200 }]);
      expect(intent).not.toBeNull();
      const totalH = engine.getTotalHeight();
      // Bottom math should include the 60px trailing.
      expect((intent!.command as { kind: 'absolute'; scrollTop: number }).scrollTop).toBe(
        Math.max(0, totalH + 60 - 300),
      );
    });

    it('reports whether a measured height batch would change the cache', () => {
      const engine = new VirtualWindowEngine(100);
      const keys = makeKeys(3);
      engine.setItems(3, keys);

      expect(engine.wouldChangeItemHeights([{ key: keys[0], height: 160 }])).toBe(true);
      engine.setItemHeights([{ key: keys[0], height: 160 }], { compensate: false });
      expect(engine.wouldChangeItemHeights([{ key: keys[0], height: 160 }])).toBe(false);
      expect(engine.wouldChangeItemHeights([{ key: keys[1], height: 0 }])).toBe(false);
    });
  });
});
