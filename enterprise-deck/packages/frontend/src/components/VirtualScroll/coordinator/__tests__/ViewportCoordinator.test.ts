import { describe, expect, it, vi } from 'vitest';

import { VirtualWindowEngine } from '../../engine/VirtualWindowEngine';
import { ITEM_GAP } from '../../engine/virtualWindowCore';
import type {
  DomCommitPayload,
  ScrollDomCommitPayload,
  WindowShiftDomCommitPayload,
} from '../../types';
import { ViewportCoordinator } from '../ViewportCoordinator';

function makeKeys(n: number): string[] {
  return Array.from({ length: n }, (_, i) => `turn-${i}`);
}

function makeKeyRange(start: number, end: number): string[] {
  return Array.from({ length: Math.max(0, end - start) }, (_, i) => `turn-${start + i}`);
}

function settleInitialJump(coordinator: ViewportCoordinator): void {
  dispatchCommitApplied(coordinator);
  dispatchSettleMeasured(coordinator, []);
}

function getDomCommitPayload(coordinator: ViewportCoordinator): DomCommitPayload | null {
  const { effect } = coordinator.getSnapshot();
  return effect.kind === 'dom-commit' ? effect.payload : null;
}

function expectScrollCommit(coordinator: ViewportCoordinator): ScrollDomCommitPayload {
  const payload = getDomCommitPayload(coordinator);
  expect(payload).not.toBeNull();
  expect(payload!.kind).toBe('scroll');
  return payload as ScrollDomCommitPayload;
}

function expectWindowShiftCommit(coordinator: ViewportCoordinator): WindowShiftDomCommitPayload {
  const payload = getDomCommitPayload(coordinator);
  expect(payload).not.toBeNull();
  expect(payload!.kind).toBe('window-shift');
  return payload as WindowShiftDomCommitPayload;
}

function expectMeasureEffect(
  coordinator: ViewportCoordinator,
  reason: 'jump-settle' | 'locate-premeasure' | 'locate-settle' | 'layout-reconcile',
): void {
  const effect = coordinator.getSnapshot().effect;
  expect(effect.kind).toBe('measure-visible-items');
  if (effect.kind !== 'measure-visible-items') {
    throw new Error('expected measure-visible-items effect');
  }
  expect(effect.reason).toBe(reason);
}

function getActiveEffectId(coordinator: ViewportCoordinator): number {
  const { effect } = coordinator.getSnapshot();
  if (effect.kind === 'none') {
    return -1;
  }
  return effect.id;
}

function dispatchCommitApplied(coordinator: ViewportCoordinator): void {
  coordinator.dispatch({
    type: 'commit-applied',
    effectId: getActiveEffectId(coordinator),
    scrollTop: 0,
    viewportHeight: 600,
    scrollMargin: 0,
    scrollHeight: 600,
    clientHeight: 600,
  });
}

function dispatchCommitFailed(coordinator: ViewportCoordinator): void {
  coordinator.dispatch({ type: 'commit-failed', effectId: getActiveEffectId(coordinator) });
}

function dispatchSettleFailed(coordinator: ViewportCoordinator): void {
  coordinator.dispatch({ type: 'settle-failed', effectId: getActiveEffectId(coordinator) });
}

function dispatchSettleMeasured(
  coordinator: ViewportCoordinator,
  entries: Array<{ key: string; height: number }> = [],
): void {
  coordinator.dispatch({
    type: 'settle-measured',
    effectId: getActiveEffectId(coordinator),
    entries,
  });
}

function commitLocatePremeasure(
  coordinator: ViewportCoordinator,
  entries: Array<{ key: string; height: number }> = [],
): ScrollDomCommitPayload {
  expect(coordinator.phase).toBe('awaiting-settle-measure');
  expectMeasureEffect(coordinator, 'locate-premeasure');
  dispatchSettleMeasured(coordinator, entries);
  expect(coordinator.phase).toBe('awaiting-position-commit');
  return expectScrollCommit(coordinator);
}

type ViewportCoordinatorInternals = {
  syncFromEngine(intent: null): void;
  enqueueCommitPayload(payload: DomCommitPayload): void;
  _phase:
    | 'idle'
    | 'awaiting-data'
    | 'awaiting-position-commit'
    | 'awaiting-settle-measure'
    | 'awaiting-settle-commit'
    | 'interactive';
  lastValidWindow: { start: number; end: number };
  _effect:
    | { kind: 'none' }
    | { kind: 'dom-commit'; id: number; payload: DomCommitPayload }
    | {
        kind: 'measure-visible-items';
        id: number;
        anchorIndex: number;
        reason: 'jump-settle' | 'locate-premeasure' | 'locate-settle' | 'layout-reconcile';
      };
  loadedStart: number;
  loadedEnd: number;
  lastCommittedRenderWindowStart: number;
};

describe('ViewportCoordinator', () => {
  describe('phase state machine', () => {
    it('starts in idle phase', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      expect(coordinator.phase).toBe('idle');
    });

    it('switch-view transitions to awaiting-position-commit', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 10,
        keys: makeKeys(10),
        loadedStart: 0,
        loadedEnd: 10,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      expect(coordinator.phase).toBe('awaiting-position-commit');
    });

    it('switch-view can defer initial scroll ownership to locate', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        initialNavigation: { token: 'nav-1', mode: 'locate' },
        snapshot: null,
        totalCount: 100,
        keys: makeKeys(100),
        loadedStart: 0,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      expect(coordinator.phase).toBe('awaiting-data');
      expect(coordinator.getSnapshot().effect.kind).toBe('none');

      coordinator.dispatch({
        type: 'request-locate-index',
        key: 1,
        index: 10,
        offset: 24,
      });
      expectMeasureEffect(coordinator, 'locate-premeasure');

      dispatchSettleMeasured(coordinator, []);
      expect(expectScrollCommit(coordinator).reason).toBe('jump');

      dispatchCommitApplied(coordinator);
      dispatchSettleMeasured(coordinator);
      expect(coordinator.phase).toBe('interactive');
      expect(coordinator.getSnapshot().effect.kind).toBe('none');
      expect(coordinator.getSnapshot().initialNavigationActive).toBe(false);
    });

    it('switch-view commit-applied transitions to jump-settle measurement', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 10,
        keys: makeKeys(10),
        loadedStart: 0,
        loadedEnd: 10,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      dispatchCommitApplied(coordinator);
      expect(coordinator.phase).toBe('awaiting-settle-measure');
      expect(coordinator.getSnapshot().effect.kind).toBe('measure-visible-items');
    });

    it('switch-view completes jump-settle with empty measurements', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 10,
        keys: makeKeys(10),
        loadedStart: 0,
        loadedEnd: 10,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      dispatchCommitApplied(coordinator);
      dispatchSettleMeasured(coordinator, []);
      expect(coordinator.phase).toBe('interactive');
      expect((coordinator.getSnapshot().effect.kind === 'dom-commit' ? coordinator.getSnapshot().effect.payload : null)).toBeNull();
    });

    it('commit-failed in awaiting-position-commit returns to interactive', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 10,
        keys: makeKeys(10),
        loadedStart: 0,
        loadedEnd: 10,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      dispatchCommitFailed(coordinator);

      expect(coordinator.phase).toBe('interactive');
      expect(coordinator.getSnapshot().effect.kind).toBe('none');
    });

    it('settle-failed in awaiting-settle-measure returns to interactive', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 10,
        keys: makeKeys(10),
        loadedStart: 0,
        loadedEnd: 10,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      dispatchCommitApplied(coordinator);

      dispatchSettleFailed(coordinator);

      expect(coordinator.phase).toBe('interactive');
      expect(coordinator.getSnapshot().effect.kind).toBe('none');
    });

    it('request-locate-index transitions through locate-settle measurement', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 20,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      dispatchCommitApplied(coordinator);
      dispatchSettleMeasured(coordinator, []);

      coordinator.dispatch({ type: 'request-locate-index', key: 101, index: 10, offset: 50 });
      expect(commitLocatePremeasure(coordinator).reason).toBe('jump');

      dispatchCommitApplied(coordinator);
      expect(coordinator.phase).toBe('awaiting-settle-measure');
      const effect = coordinator.getSnapshot().effect;
      expect(effect.kind).toBe('measure-visible-items');
      if (effect.kind !== 'measure-visible-items') {
        throw new Error('expected measure-visible-items effect');
      }
      expect(effect.reason).toBe('locate-settle');
      expect(effect.anchorIndex).toBe(10);

      dispatchSettleMeasured(coordinator, []);
      expect(coordinator.phase).toBe('interactive');
      expect(coordinator.getSnapshot().locateSettleResult).toEqual({
        key: 101,
        status: 'settled',
      });
    });

    it('request-locate-index settles measurements without height compensation', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 20,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({ type: 'request-locate-index', key: 102, index: 10, offset: 50 });
      expect(commitLocatePremeasure(coordinator).reason).toBe('jump');
      coordinator.dispatch({
        type: 'item-heights-measured',
        entries: [{ key: 'turn-1', height: 260 }],
      });

      dispatchCommitApplied(coordinator);
      const effect = coordinator.getSnapshot().effect;
      expect(effect.kind).toBe('measure-visible-items');
      if (effect.kind !== 'measure-visible-items') {
        throw new Error('expected measure-visible-items effect');
      }
      expect(effect.reason).toBe('locate-settle');
      expect(effect.anchorIndex).toBe(10);

      dispatchSettleMeasured(coordinator, [{ key: 'turn-0', height: 300 }]);
      expect(coordinator.phase).toBe('awaiting-settle-commit');
      expect(coordinator.getSnapshot().locateSettleResult).toBeNull();
      expect(expectScrollCommit(coordinator).reason).toBe('jump');

      dispatchCommitApplied(coordinator);
      expect(coordinator.phase).toBe('interactive');
      expect(coordinator.getSnapshot().effect.kind).toBe('none');
      expect(coordinator.getSnapshot().locateSettleResult).toEqual({
        key: 102,
        status: 'settled',
      });
    });

    it('marks keyed locate as cancelled when user scrolls during active locate', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 20,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({ type: 'request-locate-index', key: 103, index: 10, offset: 50 });
      expect(commitLocatePremeasure(coordinator).reason).toBe('jump');

      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 200,
        viewportHeight: 600,
        scrollMargin: 0,
        direction: 'down',
      });

      expect(coordinator.phase).toBe('interactive');
      expect(coordinator.getSnapshot().locateSettleResult).toEqual({
        key: 103,
        status: 'failed',
        reason: 'cancelled',
      });
    });

    it('restores ordinary height compensation after locate settles', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 20,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({ type: 'request-locate-index', index: 10, offset: 50 });
      commitLocatePremeasure(coordinator);
      dispatchCommitApplied(coordinator);
      dispatchSettleMeasured(coordinator, []);
      expect(coordinator.phase).toBe('interactive');
      expect(coordinator.getSnapshot().effect.kind).toBe('none');

      coordinator.dispatch({
        type: 'item-heights-measured',
        entries: [{ key: 'turn-1', height: 260 }],
      });

      expect(expectScrollCommit(coordinator).reason).toBe('height-compensate');
    });

    it('does not compensate stale item measurements from before locate epoch', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 20,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);
      const staleEpoch = coordinator.getSnapshot().measurementEpoch;

      coordinator.dispatch({ type: 'request-locate-index', index: 10, offset: 50 });
      commitLocatePremeasure(coordinator);
      dispatchCommitApplied(coordinator);
      dispatchSettleMeasured(coordinator, []);
      expect(coordinator.phase).toBe('interactive');
      expect(coordinator.getSnapshot().measurementEpoch).toBeGreaterThan(staleEpoch);

      coordinator.dispatch({
        type: 'item-heights-measured',
        entries: [{ key: 'turn-1', height: 260, measurementEpoch: staleEpoch }],
      });

      expect(coordinator.getSnapshot().effect.kind).toBe('none');

      coordinator.dispatch({
        type: 'item-heights-measured',
        entries: [
          {
            key: 'turn-2',
            height: 260,
            measurementEpoch: coordinator.getSnapshot().measurementEpoch,
          },
        ],
      });

      expect(expectScrollCommit(coordinator).reason).toBe('height-compensate');
    });

    it('cancels locate settle completely when the user scrolls', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const itemH = 100 + ITEM_GAP;

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: makeKeys(100),
        loadedStart: 0,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({ type: 'request-locate-index', index: 50, offset: 0 });
      expect(commitLocatePremeasure(coordinator).reason).toBe('jump');
      dispatchCommitApplied(coordinator);
      expectMeasureEffect(coordinator, 'locate-settle');

      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 50 * itemH,
        viewportHeight: 600,
        scrollMargin: 0,
      });
      expect(coordinator.phase).toBe('interactive');
      expect(coordinator.getSnapshot().effect.kind).toBe('none');

      coordinator.dispatch({
        type: 'item-heights-measured',
        entries: [{ key: 'turn-1', height: 260 }],
      });

      expect(expectScrollCommit(coordinator).reason).toBe('height-compensate');
    });

    it('does not emit prepend compensation for data changes buffered during locate settle', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: makeKeys(100),
        loadedStart: 0,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({ type: 'request-locate-index', index: 50, offset: 0 });
      expect(commitLocatePremeasure(coordinator).reason).toBe('jump');
      dispatchCommitApplied(coordinator);
      expect(coordinator.getSnapshot().effect.kind).toBe('measure-visible-items');

      coordinator.dispatch({
        type: 'current-view-data-changed',
        totalCount: 100,
        keys: Array.from({ length: 60 }, (_, index) => `turn-${20 + index}`),
        loadedStart: 20,
        loadedEnd: 80,
      });
      dispatchSettleMeasured(coordinator, []);

      expect(coordinator.phase).toBe('interactive');
      expect(coordinator.getSnapshot().effect.kind).toBe('none');
    });

    it('applies locate after view data without normal data-gap replay', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: Array.from({ length: 20 }, (_, index) => `turn-${80 + index}`),
        loadedStart: 80,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({
        type: 'current-view-data-changed',
        totalCount: 100,
        keys: makeKeys(100),
        loadedStart: 0,
        loadedEnd: 100,
      });
      expect(coordinator.getSnapshot().effect.kind).toBe('dom-commit');

      coordinator.dispatch({ type: 'request-locate-index', key: 1, index: 50, offset: 120 });

      const payload = commitLocatePremeasure(coordinator);
      expect(payload.reason).toBe('jump');
      expect(coordinator.getSnapshot().rangeRequest).toBeNull();
    });

    it('request-occurrence-correction commits an absolute scroll through the effect queue', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 20,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({ type: 'request-occurrence-correction', scrollTop: 320 });

      expect(coordinator.phase).toBe('awaiting-position-commit');
      const payload = expectScrollCommit(coordinator);
      expect(payload.reason).toBe('occurrence-correction');
      expect(payload.scrollTop).toBe(320);
    });

    it('initial restore measures before committing the restored position once', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const snapshot = {
        measuredHeights: new Map<string, number>(),
        position: {
          kind: 'anchor' as const,
          turnKey: 'turn-10',
          globalIndex: 10,
          offsetFromTop: 0,
        },
      };

      coordinator.dispatch({
        type: 'switch-view',
        initialNavigation: { token: 'nav-1', mode: 'resume' },
        snapshot,
        totalCount: 20,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      expect(coordinator.phase).toBe('awaiting-settle-measure');
      expectMeasureEffect(coordinator, 'jump-settle');
      expect(getDomCommitPayload(coordinator)).toBeNull();

      dispatchSettleMeasured(coordinator, [{ key: 'turn-0', height: 300 }]);
      expect(coordinator.phase).toBe('awaiting-position-commit');
      expect(expectScrollCommit(coordinator).reason).toBe('jump');

      coordinator.dispatch({
        type: 'commit-applied',
        effectId: getActiveEffectId(coordinator),
        scrollTop: 750,
        viewportHeight: 600,
        scrollMargin: 0,
        scrollHeight: 1350,
        clientHeight: 600,
      });
      dispatchSettleMeasured(coordinator);
      expect(coordinator.phase).toBe('interactive');
      expect(coordinator.getSnapshot().effect.kind).toBe('none');
      expect(engine.getAnchor()).toEqual({ type: 'element', index: 4, offset: 38 });
    });

    it('publishes real bottom only when the data tail and DOM geometry are both covered', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: makeKeyRange(80, 100),
        loadedStart: 80,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      expect(coordinator.getSnapshot().viewportState).toMatchObject({
        tailDataCovered: true,
        geometryAtBottom: true,
        isAtRealBottom: true,
        canScrollToBottom: false,
      });

      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 9000,
        scrollHeight: 10000,
        clientHeight: 600,
        viewportHeight: 600,
        scrollMargin: 0,
      });
      expect(coordinator.getSnapshot().viewportState).toMatchObject({
        geometryAtBottom: false,
        isAtRealBottom: false,
        canScrollToBottom: true,
      });
    });

    it('falls back from a failed anchor range and releases after a failed bottom range', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        initialNavigation: { token: 'nav-1', mode: 'resume' },
        snapshot: {
          measuredHeights: new Map(),
          position: {
            kind: 'anchor',
            turnKey: 'turn-10',
            globalIndex: 10,
            offsetFromTop: 0,
          },
        },
        totalCount: 100,
        keys: makeKeyRange(40, 60),
        loadedStart: 40,
        loadedEnd: 60,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      const anchorRequest = coordinator.getSnapshot().rangeRequest;
      if (!anchorRequest) throw new Error('expected anchor range request');
      coordinator.dispatch({
        type: 'range-request-completed',
        request: anchorRequest,
        result: { status: 'not-covered', reason: 'missing-anchor' },
      });
      expect(coordinator.getSnapshot().initialNavigationActive).toBe(true);
      expect(coordinator.getSnapshot().rangeRequest).not.toBeNull();

      const bottomRequest = coordinator.getSnapshot().rangeRequest;
      if (!bottomRequest) throw new Error('expected bottom range request');
      coordinator.dispatch({
        type: 'range-request-completed',
        request: bottomRequest,
        result: { status: 'failed' },
      });

      expect(coordinator.phase).toBe('interactive');
      expect(coordinator.getSnapshot().initialNavigationActive).toBe(false);
      expect(coordinator.getSnapshot().rangeRequest).toBeNull();
    });

    it('does not complete initial navigation until the post-commit measurement is stable', () => {
      const engine = new VirtualWindowEngine(20);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        initialNavigation: { token: 'nav-verify', mode: 'resume' },
        snapshot: null,
        totalCount: 20,
        keys: makeKeyRange(0, 20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      dispatchSettleMeasured(coordinator, []);
      dispatchCommitApplied(coordinator);

      expect(coordinator.phase).toBe('awaiting-settle-measure');
      expect(coordinator.getSnapshot().initialNavigationActive).toBe(true);

      dispatchSettleMeasured(coordinator);

      expect(coordinator.phase).toBe('interactive');
      expect(coordinator.getSnapshot().initialNavigationActive).toBe(false);
    });

    it('switch-view with deferred restore waits for data without bottom jump', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: {
          measuredHeights: new Map(),
          position: {
            kind: 'anchor',
            turnKey: 'turn-10',
            globalIndex: 10,
            offsetFromTop: 0,
          },
        },
        totalCount: 100,
        keys: makeKeyRange(80, 100),
        loadedStart: 80,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      expect(coordinator.phase).toBe('awaiting-data');
      expect(coordinator.getSnapshot().effect.kind).toBe('none');
      expect(coordinator.getSnapshot().rangeRequest).toEqual({
        start: 0,
        end: 31,
        reason: 'gap',
        anchorKey: 'turn-10',
      });
    });

    it('switch-view does not fall back to bottom when deferred restore anchor is out of range', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: {
          measuredHeights: new Map(),
          position: {
            kind: 'anchor',
            turnKey: 'turn-150',
            globalIndex: 150,
            offsetFromTop: 0,
          },
        },
        totalCount: 100,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      expect(coordinator.phase).toBe('interactive');
      expect(coordinator.getSnapshot().rangeRequest).toBeNull();
      expect(coordinator.getSnapshot().effect.kind).toBe('none');
      expect(engine.getAnchor()).toEqual({ type: 'bottom' });
    });

    it('current-view-data-changed keeps deferred restore pending when anchor is not covered', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: {
          measuredHeights: new Map(),
          position: {
            kind: 'anchor',
            turnKey: 'turn-10',
            globalIndex: 10,
            offsetFromTop: 0,
          },
        },
        totalCount: 100,
        keys: makeKeyRange(80, 100),
        loadedStart: 80,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      coordinator.dispatch({
        type: 'current-view-data-changed',
        totalCount: 100,
        keys: makeKeyRange(40, 60),
        loadedStart: 40,
        loadedEnd: 60,
      });

      expect(coordinator.phase).toBe('awaiting-data');
      expect(coordinator.getSnapshot().effect.kind).toBe('none');
      expect(coordinator.getSnapshot().rangeRequest).toEqual({
        start: 0,
        end: 31,
        reason: 'gap',
        anchorKey: 'turn-10',
      });
    });

    it('current-view-data-changed restores when deferred anchor becomes covered', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: {
          measuredHeights: new Map(),
          position: {
            kind: 'anchor',
            turnKey: 'turn-10',
            globalIndex: 10,
            offsetFromTop: 0,
          },
        },
        totalCount: 100,
        keys: makeKeyRange(80, 100),
        loadedStart: 80,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      coordinator.dispatch({
        type: 'current-view-data-changed',
        totalCount: 100,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
      });

      expect(coordinator.phase).toBe('awaiting-position-commit');
      expect(coordinator.getSnapshot().effect.kind).toBe('dom-commit');
    });

    it('current-view-data-changed restores deferred anchor when key drifts within slice', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: {
          measuredHeights: new Map(),
          position: {
            kind: 'anchor',
            turnKey: 'turn-9',
            globalIndex: 10,
            offsetFromTop: 0,
          },
        },
        totalCount: 100,
        keys: makeKeyRange(80, 100),
        loadedStart: 80,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      coordinator.dispatch({
        type: 'current-view-data-changed',
        totalCount: 100,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
      });

      expect(coordinator.phase).toBe('awaiting-position-commit');
      expect(coordinator.getSnapshot().effect.kind).toBe('dom-commit');
      expect(engine.getAnchor()).toEqual({ type: 'element', index: 9, offset: -0 });
    });

    it('current-view-data-changed finishes deferred restore without bottom when anchor key mismatches', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: {
          measuredHeights: new Map(),
          position: {
            kind: 'anchor',
            turnKey: 'missing-turn',
            globalIndex: 10,
            offsetFromTop: 0,
          },
        },
        totalCount: 100,
        keys: makeKeys(20),
        loadedStart: 80,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      coordinator.dispatch({
        type: 'current-view-data-changed',
        totalCount: 100,
        keys: makeKeyRange(80, 100),
        loadedStart: 0,
        loadedEnd: 20,
      });

      expect(coordinator.phase).toBe('interactive');
      expect(coordinator.getSnapshot().rangeRequest).toBeNull();
      expect(coordinator.getSnapshot().effect.kind).toBe('none');
      expect(engine.getAnchor()).toEqual({ type: 'bottom' });
    });

    it('initial deferred restore falls back through one final bottom commit', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const snapshot = {
        measuredHeights: new Map<string, number>(),
        position: {
          kind: 'anchor' as const,
          turnKey: 'missing-turn',
          globalIndex: 10,
          offsetFromTop: 0,
        },
      };

      coordinator.dispatch({
        type: 'switch-view',
        initialNavigation: { token: 'nav-1', mode: 'resume' },
        snapshot,
        totalCount: 100,
        keys: makeKeyRange(80, 100),
        loadedStart: 80,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      expect(coordinator.phase).toBe('awaiting-data');
      expect(coordinator.getSnapshot().effect.kind).toBe('none');
      expect(coordinator.getSnapshot().rangeRequest).toEqual({
        start: 0,
        end: 31,
        reason: 'gap',
        anchorKey: 'missing-turn',
      });

      coordinator.dispatch({
        type: 'current-view-data-changed',
        totalCount: 100,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
      });
      expect(coordinator.phase).toBe('awaiting-data');
      expect(coordinator.getSnapshot().effect.kind).toBe('none');

      coordinator.dispatch({
        type: 'current-view-data-changed',
        totalCount: 100,
        keys: makeKeyRange(80, 100),
        loadedStart: 80,
        loadedEnd: 100,
      });
      expect(coordinator.phase).toBe('awaiting-settle-measure');
      expectMeasureEffect(coordinator, 'jump-settle');

      dispatchSettleMeasured(coordinator, [{ key: 'turn-99', height: 120 }]);
      expect(coordinator.phase).toBe('awaiting-position-commit');
      expect(expectScrollCommit(coordinator).reason).toBe('bottom-stick');

      dispatchCommitApplied(coordinator);
      dispatchSettleMeasured(coordinator);
      expect(coordinator.phase).toBe('interactive');
      expect(coordinator.getSnapshot().effect.kind).toBe('none');
    });

    it('deferred restore settles back to interactive after commit-applied flow', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: {
          measuredHeights: new Map(),
          position: {
            kind: 'anchor',
            turnKey: 'turn-10',
            globalIndex: 10,
            offsetFromTop: 0,
          },
        },
        totalCount: 100,
        keys: makeKeyRange(80, 100),
        loadedStart: 80,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      coordinator.dispatch({
        type: 'current-view-data-changed',
        totalCount: 100,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
      });

      dispatchCommitApplied(coordinator);
      expect(coordinator.phase).toBe('awaiting-settle-measure');

      dispatchSettleMeasured(coordinator, []);
      expect(coordinator.phase).toBe('interactive');
      expect(coordinator.getSnapshot().effect.kind).toBe('none');
    });

    it('switch-view with immediately restorable snapshot still uses jump-settle', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: {
          measuredHeights: new Map(),
          position: {
            kind: 'anchor',
            turnKey: 'turn-10',
            globalIndex: 10,
            offsetFromTop: 0,
          },
        },
        totalCount: 20,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      expect(coordinator.phase).toBe('awaiting-position-commit');
      dispatchCommitApplied(coordinator);
      expect(coordinator.phase).toBe('awaiting-settle-measure');
    });

    it('request-scroll-to-bottom transitions through jump-settle measurement', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 20,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);
      expect(coordinator.phase).toBe('interactive');

      coordinator.dispatch({ type: 'request-scroll-to-bottom' });
      expect(coordinator.phase).toBe('awaiting-position-commit');
      expect((coordinator.getSnapshot().effect.kind === 'dom-commit' ? coordinator.getSnapshot().effect.payload : null)).not.toBeNull();

      dispatchCommitApplied(coordinator);
      expect(coordinator.phase).toBe('awaiting-settle-measure');
      expect(coordinator.getSnapshot().effect.kind).toBe('measure-visible-items');

      dispatchSettleMeasured(coordinator, []);
      expect(coordinator.phase).toBe('interactive');
    });

    it('request-scroll-to-bottom emits a settle commit when measurement changes heights', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 20,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({ type: 'request-scroll-to-bottom' });
      expect(coordinator.phase).toBe('awaiting-position-commit');
      expect(expectScrollCommit(coordinator).reason).toBe('bottom-stick');

      dispatchCommitApplied(coordinator);
      expect(coordinator.phase).toBe('awaiting-settle-measure');
      const measureEffect = coordinator.getSnapshot().effect;
      expect(measureEffect.kind).toBe('measure-visible-items');
      if (measureEffect.kind !== 'measure-visible-items') {
        throw new Error('expected measure-visible-items effect');
      }
      expect(measureEffect.reason).toBe('jump-settle');
      expect(measureEffect.anchorIndex).toBe(engine.getSnapshot().windowEnd);

      dispatchSettleMeasured(coordinator, [{ key: 'turn-19', height: 300 }]);
      expect(coordinator.phase).toBe('awaiting-settle-commit');
      expect(expectScrollCommit(coordinator).reason).toBe('bottom-stick');

      dispatchCommitApplied(coordinator);
      expect(coordinator.phase).toBe('interactive');
      expect(getDomCommitPayload(coordinator)).toBeNull();
    });

    it('user-scroll is ignored when not in interactive phase', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 20,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      // Still in awaiting-position-commit, user-scroll should be ignored
      const snapBefore = coordinator.getSnapshot();
      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 500,
        viewportHeight: 600,
        scrollMargin: 0,
      });
      const snapAfter = coordinator.getSnapshot();

      // renderWindow should not change from user-scroll in awaiting-position-commit
      expect(snapAfter.renderWindow).toEqual(snapBefore.renderWindow);
    });

    it('user-scroll updates window in interactive phase', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: makeKeys(100),
        loadedStart: 0,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      dispatchCommitApplied(coordinator);
      dispatchSettleMeasured(coordinator, []);

      expect(coordinator.phase).toBe('interactive');

      // Now user-scroll should work
      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 0,
        viewportHeight: 600,
        scrollMargin: 0,
      });

      const snap = coordinator.getSnapshot();
      expect(snap.renderWindow.start).toBe(0);
    });

    it('switch-view renders an initial loaded fallback while requesting an uncovered sparse window', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: makeKeys(10),
        loadedStart: 0,
        loadedEnd: 10,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      expect(coordinator.phase).toBe('awaiting-position-commit');
      expect(coordinator.renderWindow).toEqual({ start: 0, end: 10 });
      expect(coordinator.getSnapshot().rangeRequest).toEqual({
        start: 75,
        end: 100,
        reason: 'gap',
      });
      const payload = expectScrollCommit(coordinator);
      expect(payload.reason).toBe('data-gap-initial-fallback');
      expect(payload.scrollTop).toBe(0);
    });

    it('leaves awaiting-data when a valid render window returns without scroll intent', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const internals = coordinator as unknown as ViewportCoordinatorInternals;
      const baseSnapshot = engine.getSnapshot();

      internals._phase = 'awaiting-data';
      internals.loadedStart = 80;
      internals.loadedEnd = 100;
      internals.lastValidWindow = { start: 80, end: 100 };
      internals.lastCommittedRenderWindowStart = 80;
      engine.switchView({
        totalCount: 100,
        keys: makeKeys(20),
        loadedStart: 80,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
        snapshot: null,
      });
      engine.handleScroll(80 * (100 + ITEM_GAP), 600, 0);

      vi.spyOn(engine, 'getSnapshot').mockReturnValue({
        ...baseSnapshot,
        windowStart: 80,
        windowEnd: 95,
      });
      internals.syncFromEngine(null);

      expect(coordinator.phase).toBe('interactive');
      expect(coordinator.renderWindow).toEqual({ start: 80, end: 95 });
      expect((coordinator.getSnapshot().effect.kind === 'dom-commit' ? coordinator.getSnapshot().effect.payload : null)).toBeNull();
    });

    it('does not leave awaiting-data while the intersection is still empty', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const internals = coordinator as unknown as ViewportCoordinatorInternals;
      const baseSnapshot = engine.getSnapshot();

      internals._phase = 'awaiting-data';
      internals.loadedStart = 90;
      internals.loadedEnd = 100;
      internals.lastValidWindow = { start: 90, end: 100 };
      internals.lastCommittedRenderWindowStart = 90;

      vi.spyOn(engine, 'getSnapshot').mockReturnValue({
        ...baseSnapshot,
        windowStart: 0,
        windowEnd: 10,
      });

      internals.syncFromEngine(null);

      expect(coordinator.phase).toBe('awaiting-data');
      expect(coordinator.renderWindow).toEqual({ start: 90, end: 100 });
      expect((coordinator.getSnapshot().effect.kind === 'dom-commit' ? coordinator.getSnapshot().effect.payload : null)).toBeNull();
    });

    it('keeps the last visible window committed while awaiting data after fast overscroll', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const baseSnapshot = engine.getSnapshot();
      const internals = coordinator as unknown as ViewportCoordinatorInternals;

      internals._phase = 'interactive';
      internals.loadedStart = 80;
      internals.loadedEnd = 100;
      internals.lastValidWindow = { start: 85, end: 100 };
      internals.lastCommittedRenderWindowStart = 85;

      vi.spyOn(engine, 'getSnapshot').mockReturnValue({
        ...baseSnapshot,
        windowStart: 40,
        windowEnd: 60,
      });
      vi.spyOn(engine, 'computeOffsetTop').mockImplementation(windowStart => windowStart * (100 + ITEM_GAP));
      vi.spyOn(engine, 'getViewportHeight').mockReturnValue(600);
      vi.spyOn(engine, 'getTotalHeight').mockReturnValue(200 * (100 + ITEM_GAP));

      internals.syncFromEngine(null);

      expect(coordinator.phase).toBe('awaiting-data');
      expect(coordinator.renderWindow).toEqual({ start: 85, end: 100 });
      expect(coordinator.getSnapshot().rangeRequest).toEqual({
        start: 40,
        end: 60,
        reason: 'gap',
      });
      const payload = expectScrollCommit(coordinator);
      expect(payload.reason).toBe('data-gap-freeze');
    });

    it('does not overwrite a committed window with an empty gap while waiting for sparse data', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: makeKeys(20),
        loadedStart: 80,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);
      expect(coordinator.phase).toBe('interactive');
      expect(coordinator.renderWindow.end).toBeGreaterThan(coordinator.renderWindow.start);
      const committedWindow = coordinator.renderWindow;

      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 40 * (100 + ITEM_GAP),
        viewportHeight: 600,
        scrollMargin: 0,
      });

      expect(coordinator.phase).toBe('awaiting-data');
      expect(coordinator.renderWindow).toEqual(committedWindow);
      expect(coordinator.getSnapshot().rangeRequest).toEqual({
        start: 20,
        end: 55,
        reason: 'gap',
      });
      expect(expectScrollCommit(coordinator).reason).toBe('data-gap-freeze');
    });

    it('commits once when sparse data arrives for a frozen data gap', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: makeKeys(20),
        loadedStart: 80,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 40 * (100 + ITEM_GAP),
        viewportHeight: 600,
        scrollMargin: 0,
      });
      expect(coordinator.phase).toBe('awaiting-data');
      expect(expectScrollCommit(coordinator).reason).toBe('data-gap-freeze');
      dispatchCommitApplied(coordinator);

      coordinator.dispatch({
        type: 'current-view-data-changed',
        totalCount: 100,
        keys: makeKeys(100),
        loadedStart: 0,
        loadedEnd: 100,
      });

      expect(coordinator.phase).toBe('awaiting-position-commit');
      expect(coordinator.getSnapshot().rangeRequest).toBeNull();
      const replayPayload = expectScrollCommit(coordinator);
      expect(replayPayload.reason).toBe('data-gap-replay');
      expect(replayPayload.scrollTop).toBe(40 * (100 + ITEM_GAP));
    });

    it('uses data-gap replay for adjacent backward sparse prepend updates', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const targetScrollTop = 70 * (100 + ITEM_GAP);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: makeKeys(20),
        loadedStart: 80,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: targetScrollTop,
        viewportHeight: 600,
        scrollMargin: 0,
      });
      expect(coordinator.phase).toBe('awaiting-data');
      expect(expectScrollCommit(coordinator).reason).toBe('data-gap-freeze');
      dispatchCommitApplied(coordinator);

      coordinator.dispatch({
        type: 'current-view-data-changed',
        totalCount: 100,
        keys: makeKeys(50),
        loadedStart: 50,
        loadedEnd: 100,
      });

      expect(coordinator.getSnapshot().rangeRequest).toBeNull();
      const replayPayload = expectScrollCommit(coordinator);
      expect(replayPayload.reason).toBe('data-gap-replay');
      expect(replayPayload.reason).not.toBe('structure-compensate');
      expect(replayPayload.scrollTop).toBe(targetScrollTop);
    });

    it('cancels a pending normal data gap when locate takes scroll ownership', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: makeKeys(30),
        loadedStart: 70,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 40 * (100 + ITEM_GAP),
        viewportHeight: 600,
        scrollMargin: 0,
      });
      expect(expectScrollCommit(coordinator).reason).toBe('data-gap-freeze');
      dispatchCommitApplied(coordinator);

      coordinator.dispatch({ type: 'request-locate-index', index: 95, offset: 0 });
      expect(coordinator.getSnapshot().rangeRequest).toBeNull();
      const locatePayload = commitLocatePremeasure(coordinator);
      expect(locatePayload.reason).toBe('jump');
      dispatchCommitApplied(coordinator);
      dispatchSettleMeasured(coordinator, []);

      coordinator.dispatch({
        type: 'current-view-data-changed',
        totalCount: 100,
        keys: makeKeys(100),
        loadedStart: 0,
        loadedEnd: 100,
      });

      const payload = getDomCommitPayload(coordinator);
      expect(payload?.kind === 'scroll' ? payload.reason : null).not.toBe('data-gap-replay');
    });

    it('locate waits for sparse data without freezing the current viewport', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: makeKeys(20),
        loadedStart: 80,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      const committedWindow = coordinator.renderWindow;
      coordinator.dispatch({ type: 'request-locate-index', index: 50, offset: 0 });

      expect(coordinator.phase).toBe('awaiting-data');
      expect(coordinator.renderWindow).toEqual(committedWindow);
      expect(coordinator.getSnapshot().effect.kind).toBe('none');
      const rangeRequest = coordinator.getSnapshot().rangeRequest;
      expect(rangeRequest?.reason).toBe('gap');
      expect(rangeRequest?.start).toBeLessThanOrEqual(50);
      expect(rangeRequest?.end).toBeGreaterThan(50);
    });

    it('locate commits one jump when the target sparse range arrives', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: makeKeys(20),
        loadedStart: 80,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);
      coordinator.dispatch({ type: 'request-locate-index', index: 50, offset: 0 });
      expect(coordinator.getSnapshot().effect.kind).toBe('none');

      coordinator.dispatch({
        type: 'current-view-data-changed',
        totalCount: 100,
        keys: makeKeys(100),
        loadedStart: 0,
        loadedEnd: 100,
      });

      expect(coordinator.getSnapshot().rangeRequest).toBeNull();
      const payload = commitLocatePremeasure(coordinator);
      expect(payload.reason).toBe('jump');
    });

    it('cancels a pending locate gap when the user scrolls', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: makeKeys(20),
        loadedStart: 80,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);
      coordinator.dispatch({ type: 'request-locate-index', index: 50, offset: 0 });
      const locateRange = coordinator.getSnapshot().rangeRequest;

      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 95 * (100 + ITEM_GAP),
        viewportHeight: 600,
        scrollMargin: 0,
      });

      expect(coordinator.phase).toBe('awaiting-data');
      expect(coordinator.getSnapshot().rangeRequest).not.toEqual(locateRange);
      expect(coordinator.getSnapshot().effect.kind).toBe('dom-commit');
    });

    it('does not commit a superseded locate gap when the old range arrives', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: makeKeys(20),
        loadedStart: 80,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);
      coordinator.dispatch({ type: 'request-locate-index', index: 50, offset: 0 });
      coordinator.dispatch({ type: 'request-locate-index', index: 20, offset: 0 });

      coordinator.dispatch({
        type: 'current-view-data-changed',
        totalCount: 100,
        keys: makeKeys(30),
        loadedStart: 40,
        loadedEnd: 70,
      });

      expect(coordinator.phase).toBe('awaiting-data');
      expect(coordinator.getSnapshot().effect.kind).toBe('none');
      const rangeRequest = coordinator.getSnapshot().rangeRequest;
      expect(rangeRequest?.start).toBeLessThanOrEqual(20);
      expect(rangeRequest?.end).toBeGreaterThan(20);
    });

    it('does not let programmatic data-gap freeze replace user scroll intent', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: makeKeys(20),
        loadedStart: 80,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      const userTarget = 40 * (100 + ITEM_GAP);
      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: userTarget,
        viewportHeight: 600,
        scrollMargin: 0,
      });
      const freezePayload = expectScrollCommit(coordinator);
      expect(freezePayload.reason).toBe('data-gap-freeze');
      dispatchCommitApplied(coordinator);

      coordinator.dispatch({
        type: 'item-heights-measured',
        entries: [{ key: 'turn-90', height: 120 }],
      });
      expect(coordinator.getSnapshot().effect.kind).toBe('none');

      coordinator.dispatch({
        type: 'current-view-data-changed',
        totalCount: 100,
        keys: makeKeys(100),
        loadedStart: 0,
        loadedEnd: 100,
      });

      const replayPayload = expectScrollCommit(coordinator);
      expect(replayPayload.reason).toBe('data-gap-replay');
      expect(replayPayload.scrollTop).toBe(userTarget);
    });

    it('keeps wheel intent moving while a sparse data gap is frozen', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: makeKeys(20),
        loadedStart: 80,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 40 * (100 + ITEM_GAP),
        viewportHeight: 600,
        scrollMargin: 0,
      });
      expect(expectScrollCommit(coordinator).reason).toBe('data-gap-freeze');
      dispatchCommitApplied(coordinator);

      coordinator.dispatch({
        type: 'user-scroll-intent',
        scrollTop: 0,
        viewportHeight: 600,
        scrollMargin: 0,
        source: 'wheel',
      });

      coordinator.dispatch({
        type: 'current-view-data-changed',
        totalCount: 100,
        keys: makeKeys(100),
        loadedStart: 0,
        loadedEnd: 100,
      });

      const replayPayload = expectScrollCommit(coordinator);
      expect(replayPayload.reason).toBe('data-gap-replay');
      expect(replayPayload.scrollTop).toBe(0);
    });

    it('accepts user scroll back into the loaded range while awaiting sparse data', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: makeKeys(20),
        loadedStart: 80,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 40 * (100 + ITEM_GAP),
        viewportHeight: 600,
        scrollMargin: 0,
      });
      expect(coordinator.phase).toBe('awaiting-data');
      expect(expectScrollCommit(coordinator).reason).toBe('data-gap-freeze');

      dispatchCommitApplied(coordinator);
      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 99 * (100 + ITEM_GAP),
        viewportHeight: 600,
        scrollMargin: 0,
      });

      expect(coordinator.getSnapshot().rangeRequest).toBeNull();
      expect(coordinator.phase).toBe('interactive');
      expect(engine.isPinnedToBottom()).toBe(true);
    });
  });

  describe('renderWindow intersection', () => {
    it('viewport resize for non-bottom anchor reconciles layout without height compensation', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const itemH = 100 + ITEM_GAP;

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: makeKeys(100),
        loadedStart: 0,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 40 * itemH,
        viewportHeight: 600,
        scrollMargin: 0,
      });
      if (coordinator.getSnapshot().effect.kind === 'dom-commit') {
        expectWindowShiftCommit(coordinator);
        dispatchCommitApplied(coordinator);
      }

      coordinator.dispatch({
        type: 'viewport-metrics-changed',
        scrollTop: 40 * itemH,
        viewportHeight: 520,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      const firstEffect = coordinator.getSnapshot().effect;
      if (firstEffect.kind === 'dom-commit') {
        expect((firstEffect.payload as DomCommitPayload).kind).toBe('window-shift');
        dispatchCommitApplied(coordinator);
      }

      const measureEffect = coordinator.getSnapshot().effect;
      expect(measureEffect.kind).toBe('measure-visible-items');
      if (measureEffect.kind !== 'measure-visible-items') {
        throw new Error('expected measure-visible-items effect');
      }
      expect(measureEffect.reason).toBe('layout-reconcile');

      dispatchSettleMeasured(coordinator, [{ key: 'turn-0', height: 300 }]);

      expect(coordinator.phase).toBe('interactive');
      expect(coordinator.getSnapshot().effect.kind).toBe('none');
    });

    it('viewport resize while pinned to bottom keeps bottom-stick', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 20,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({
        type: 'viewport-metrics-changed',
        scrollTop: Math.max(0, engine.getTotalHeight() - 600),
        viewportHeight: 500,
        scrollMargin: 0,
        bottomMargin: 24,
      });

      expect(coordinator.phase).toBe('awaiting-position-commit');
      expect(expectScrollCommit(coordinator).reason).toBe('bottom-stick');

      dispatchCommitApplied(coordinator);
      const measureEffect = coordinator.getSnapshot().effect;
      expect(measureEffect.kind).toBe('measure-visible-items');
      if (measureEffect.kind !== 'measure-visible-items') {
        throw new Error('expected measure-visible-items effect');
      }
      expect(measureEffect.reason).toBe('layout-reconcile');
    });

    it('viewport resize does not replace an explicit scroll-to-index jump intent', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: makeKeys(100),
        loadedStart: 0,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({ type: 'request-locate-index', index: 50, offset: 20 });
      expect(commitLocatePremeasure(coordinator).reason).toBe('jump');

      coordinator.dispatch({
        type: 'viewport-metrics-changed',
        scrollTop: 0,
        viewportHeight: 520,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      expect(coordinator.phase).toBe('awaiting-position-commit');
      expect(expectScrollCommit(coordinator).reason).toBe('jump');
    });

    it('drains pending viewport metrics before ordinary height measurements and stops at the next effect', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const itemH = 100 + ITEM_GAP;

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: makeKeys(100),
        loadedStart: 0,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({ type: 'request-locate-index', index: 50, offset: 0 });
      expect(commitLocatePremeasure(coordinator).reason).toBe('jump');

      coordinator.dispatch({
        type: 'viewport-metrics-changed',
        scrollTop: 50 * itemH,
        viewportHeight: 520,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      coordinator.dispatch({
        type: 'item-heights-measured',
        entries: [{ key: 'turn-0', height: 300 }],
      });

      dispatchCommitApplied(coordinator);
      const jumpMeasure = coordinator.getSnapshot().effect;
      expect(jumpMeasure.kind).toBe('measure-visible-items');
      if (jumpMeasure.kind !== 'measure-visible-items') {
        throw new Error('expected jump settle measurement');
      }
      expect(jumpMeasure.reason).toBe('locate-settle');

      dispatchSettleMeasured(coordinator, []);
      const resizeEffect = coordinator.getSnapshot().effect;
      if (resizeEffect.kind === 'dom-commit') {
        expect(resizeEffect.payload.kind).toBe('window-shift');
        dispatchCommitApplied(coordinator);
      }

      const resizeMeasure = coordinator.getSnapshot().effect;
      expect(resizeMeasure.kind).toBe('measure-visible-items');
      if (resizeMeasure.kind !== 'measure-visible-items') {
        throw new Error('expected layout reconcile measurement');
      }
      expect(resizeMeasure.reason).toBe('layout-reconcile');

      dispatchSettleMeasured(coordinator, []);
      expect(coordinator.getSnapshot().effect.kind).toBe('none');
    });

    it('viewport resize across sparse data keeps the committed window while requesting the gap', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const itemH = 100 + ITEM_GAP;

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: makeKeys(20),
        loadedStart: 80,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);
      const committedWindow = coordinator.renderWindow;
      expect(committedWindow.end).toBeGreaterThan(committedWindow.start);

      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 85 * itemH,
        viewportHeight: 600,
        scrollMargin: 0,
      });
      if (coordinator.getSnapshot().effect.kind === 'dom-commit') {
        dispatchCommitApplied(coordinator);
      }

      coordinator.dispatch({
        type: 'viewport-metrics-changed',
        scrollTop: 40 * itemH,
        viewportHeight: 520,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      expect(coordinator.phase).toBe('awaiting-data');
      expect(coordinator.renderWindow).toEqual(committedWindow);
      expect(coordinator.getSnapshot().rangeRequest).toEqual({
        start: 20,
        end: 55,
        reason: 'gap',
      });
    });

    it('returns intersection of engine window and loaded range', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 50,
        keys: makeKeys(50),
        loadedStart: 0,
        loadedEnd: 50,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      const rw = coordinator.renderWindow;
      // Window should be within [0, 50]
      expect(rw.start).toBeGreaterThanOrEqual(0);
      expect(rw.end).toBeLessThanOrEqual(50);
      expect(rw.end).toBeGreaterThan(rw.start);
    });

    it('clamps to loaded range for sparse data', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      // sparse: totalCount=100 but only loaded [80, 100]
      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: makeKeys(20),
        loadedStart: 80,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      const rw = coordinator.renderWindow;
      expect(rw.start).toBeGreaterThanOrEqual(80);
      expect(rw.end).toBeLessThanOrEqual(100);
    });

    it('falls back to lastValidWindow on empty intersection', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      // First establish a valid window
      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 50,
        keys: makeKeys(50),
        loadedStart: 0,
        loadedEnd: 50,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      dispatchCommitApplied(coordinator);
      dispatchSettleMeasured(coordinator, []);
      const validWindow = coordinator.renderWindow;
      expect(validWindow.end).toBeGreaterThan(validWindow.start);

      // Now cause an empty intersection by changing loaded range
      coordinator.dispatch({
        type: 'current-view-data-changed',
        totalCount: 50,
        keys: makeKeys(5),
        loadedStart: 0,
        loadedEnd: 5,
      });

      // If the engine's window doesn't overlap [0,5], fallback should apply
      // The coordinator should not produce a window with start >= end
      const rw = coordinator.renderWindow;
      expect(rw.end).toBeGreaterThanOrEqual(rw.start);
    });
  });


    it('queues current-view-data-changed during awaiting-position-commit until interactive', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 20,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      const firstEffect = coordinator.getSnapshot().effect;
      coordinator.dispatch({
        type: 'current-view-data-changed',
        totalCount: 30,
        keys: makeKeys(30),
        loadedStart: 0,
        loadedEnd: 30,
      });

      expect(coordinator.phase).toBe('awaiting-position-commit');
      expect(coordinator.getSnapshot().effect).toBe(firstEffect);
      expect(coordinator.getSnapshot().totalHeight).toBe(20 * (100 + ITEM_GAP));

      dispatchCommitApplied(coordinator);
      dispatchSettleMeasured(coordinator, []);

      expect(coordinator.phase).toBe('interactive');
      expect(coordinator.getSnapshot().totalHeight).toBe(30 * (100 + ITEM_GAP));
    });

  describe('dom-commit effect', () => {
    it('produces dom-commit effect on switch-view', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 20,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      const payload = expectScrollCommit(coordinator);
      expect(coordinator.getSnapshot().totalHeight).toBe(20 * (100 + ITEM_GAP));
      expect(payload.scrollTop).toBeDefined();
      expect(payload.offsetTop).toBeGreaterThanOrEqual(0);
    });

    it('dom-commit effect is cleared after commit-applied', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 10,
        keys: makeKeys(10),
        loadedStart: 0,
        loadedEnd: 10,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      expect(getDomCommitPayload(coordinator)).not.toBeNull();
      settleInitialJump(coordinator);
      expect(getDomCommitPayload(coordinator)).toBeNull();
    });

    it('produces compensation payload for height changes with bottom anchor', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 20,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      // Height measurement produces compensation
      coordinator.dispatch({
        type: 'item-heights-measured',
        entries: [{ key: 'turn-19', height: 400 }],
      });

      expect(expectScrollCommit(coordinator).reason).toBe('bottom-stick');
    });

    it('preserves the visible anchor across an interactive prepend', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const itemH = 100 + ITEM_GAP;
      const keys = makeKeys(30);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 30,
        keys,
        loadedStart: 0,
        loadedEnd: 30,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 10 * itemH,
        viewportHeight: 600,
        scrollMargin: 0,
      });
      dispatchCommitApplied(coordinator);

      coordinator.dispatch({
        type: 'current-view-data-changed',
        totalCount: 35,
        keys: ['p-0', 'p-1', 'p-2', 'p-3', 'p-4', ...keys],
        loadedStart: 0,
        loadedEnd: 35,
      });

      const payload = expectScrollCommit(coordinator);
      expect(payload.reason).toBe('structure-compensate');
      expect(payload.deltaScrollTop).toBe(5 * itemH);
    });

    it('produces window-shift payload when user-scroll triggers lazy window shift', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const itemH = 100 + ITEM_GAP;

      // Setup: switch-view with many items
      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 200,
        keys: makeKeys(200),
        loadedStart: 0,
        loadedEnd: 200,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);
      expect(getDomCommitPayload(coordinator)).toBeNull();

      // Scroll far enough to trigger a window shift (past margin of 5 items from window edge)
      const farScrollTop = 80 * itemH;
      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: farScrollTop,
        viewportHeight: 600,
        scrollMargin: 0,
      });

      // Should produce a transform-only payload.
      const payload = expectWindowShiftCommit(coordinator);
      // offsetTop should equal the prefix sum at the new windowStart
      const snap = coordinator.getSnapshot();
      expect(payload.offsetTop).toBe(snap.renderWindow.start * itemH);
    });

    it('holds adjacent user-scroll window shifts while the committed window still safely covers visible rows', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const itemH = 100 + ITEM_GAP;

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 200,
        keys: makeKeys(200),
        loadedStart: 0,
        loadedEnd: 200,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 82 * itemH,
        viewportHeight: 600,
        scrollMargin: 0,
      });
      expectWindowShiftCommit(coordinator);
      const committedWindow = coordinator.renderWindow;
      dispatchCommitApplied(coordinator);

      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 79 * itemH,
        viewportHeight: 600,
        scrollMargin: 0,
        direction: 'down',
      });

      expect(getDomCommitPayload(coordinator)).toBeNull();
      expect(coordinator.renderWindow).toEqual(committedWindow);
    });

    it('commits a held user-scroll window once visible rows approach the committed edge', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const itemH = 100 + ITEM_GAP;

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 200,
        keys: makeKeys(200),
        loadedStart: 0,
        loadedEnd: 200,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 80 * itemH,
        viewportHeight: 600,
        scrollMargin: 0,
      });
      expectWindowShiftCommit(coordinator);
      const committedWindow = coordinator.renderWindow;
      dispatchCommitApplied(coordinator);

      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 90 * itemH,
        viewportHeight: 600,
        scrollMargin: 0,
        direction: 'down',
      });

      expectWindowShiftCommit(coordinator);
      expect(coordinator.renderWindow).not.toEqual(committedWindow);
    });

    it('coalesces pending window-shift payloads to the latest transform', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const itemH = 100 + ITEM_GAP;

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 200,
        keys: makeKeys(200),
        loadedStart: 0,
        loadedEnd: 200,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 80 * itemH,
        viewportHeight: 600,
        scrollMargin: 0,
      });
      const firstPayload = expectWindowShiftCommit(coordinator);

      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 120 * itemH,
        viewportHeight: 600,
        scrollMargin: 0,
      });
      const latestPayload = expectWindowShiftCommit(coordinator);

      expect(latestPayload.offsetTop).not.toBe(firstPayload.offsetTop);
      expect(latestPayload.offsetTop).toBe(coordinator.renderWindow.start * itemH);

      dispatchCommitApplied(coordinator);
      expect(coordinator.getSnapshot().effect.kind).toBe('none');
    });

    it('does not coalesce window-shift across queued scroll commits', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const internals = coordinator as unknown as ViewportCoordinatorInternals & {
        effectQueue: Array<{ kind: 'dom-commit'; id: number; payload: DomCommitPayload }>;
      };

      internals._effect = {
        kind: 'dom-commit',
        id: 1,
        payload: { kind: 'window-shift', offsetTop: 100 },
      };
      internals.effectQueue = [{
        kind: 'dom-commit',
        id: 2,
        payload: {
          kind: 'scroll',
          deltaScrollTop: 40,
          offsetTop: 120,
          guardFrames: 0,
          reason: 'height-compensate',
        },
      }];

      internals.enqueueCommitPayload({ kind: 'window-shift', offsetTop: 200 });

      coordinator.dispatch({
        type: 'commit-applied',
        effectId: 1,
        scrollTop: 0,
        viewportHeight: 600,
        scrollMargin: 0,
        scrollHeight: 600,
        clientHeight: 600,
      });
      expect(expectScrollCommit(coordinator).reason).toBe('height-compensate');

      coordinator.dispatch({
        type: 'commit-applied',
        effectId: 2,
        scrollTop: 0,
        viewportHeight: 600,
        scrollMargin: 0,
        scrollHeight: 600,
        clientHeight: 600,
      });
      expect(expectWindowShiftCommit(coordinator).offsetTop).toBe(200);
    });

    it('window-shift payload should not trigger programmatic scroll guard activation', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const itemH = 100 + ITEM_GAP;

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 200,
        keys: makeKeys(200),
        loadedStart: 0,
        loadedEnd: 200,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      // Trigger a window-shift via user-scroll far enough to shift the window
      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 80 * itemH,
        viewportHeight: 600,
        scrollMargin: 0,
      });

      const payload = expectWindowShiftCommit(coordinator);

      // window-shift payloads must NOT have guardFrames — the hook layer uses
      // `payload.kind === 'scroll' && payload.guardFrames > 0` to activate the guard,
      // so a window-shift will never activate it.
      expect(payload.kind).toBe('window-shift');
      expect('guardFrames' in payload).toBe(false);
      expect('scrollTop' in payload).toBe(false);
      expect('deltaScrollTop' in payload).toBe(false);

      // Contrast: a scroll-kind commit from scrollToBottom DOES have guardFrames
      dispatchCommitApplied(coordinator);
      coordinator.dispatch({ type: 'request-scroll-to-bottom' });
      const scrollPayload = expectScrollCommit(coordinator);
      expect(scrollPayload.kind).toBe('scroll');
      expect(scrollPayload.guardFrames).toBeGreaterThan(0);
    });

    it('does not produce window-shift payload when scroll stays within current window', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const itemH = 100 + ITEM_GAP;

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 200,
        keys: makeKeys(200),
        loadedStart: 0,
        loadedEnd: 200,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      // First scroll to mid-page — this will shift the window
      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 80 * itemH,
        viewportHeight: 600,
        scrollMargin: 0,
      });
      expect((coordinator.getSnapshot().effect.kind === 'dom-commit' ? coordinator.getSnapshot().effect.payload : null)).not.toBeNull();

      // Clear the payload
      settleInitialJump(coordinator);
      expect((coordinator.getSnapshot().effect.kind === 'dom-commit' ? coordinator.getSnapshot().effect.payload : null)).toBeNull();

      // Second scroll by a tiny amount — stays within the window, no shift
      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 80 * itemH + 50,
        viewportHeight: 600,
        scrollMargin: 0,
      });

      // No payload since window didn't shift
      expect((coordinator.getSnapshot().effect.kind === 'dom-commit' ? coordinator.getSnapshot().effect.payload : null)).toBeNull();
    });

    it('freezes scroll when only the raw window shifts into a partial sparse gap', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const internals = coordinator as unknown as ViewportCoordinatorInternals;
      const baseSnapshot = engine.getSnapshot();

      internals._phase = 'interactive';
      internals.loadedStart = 80;
      internals.loadedEnd = 100;
      internals.lastValidWindow = { start: 80, end: 100 };
      internals.lastCommittedRenderWindowStart = 80;

      vi.spyOn(engine, 'getSnapshot').mockReturnValue({
        ...baseSnapshot,
        windowStart: 70,
        windowEnd: 95,
      });
      vi.spyOn(engine, 'isPinnedToBottom').mockReturnValue(false);
      const offsetSpy = vi.spyOn(engine, 'computeOffsetTop').mockImplementation(
        index => index * (100 + ITEM_GAP),
      );

      internals.syncFromEngine(null);

      // The raw engine window moved upward into a partial sparse gap. Keep the
      // committed window frozen instead of rendering a clipped partial window.
      expect(coordinator.renderWindow).toEqual({ start: 80, end: 100 });
      const payload = expectScrollCommit(coordinator);
      expect(payload.reason).toBe('data-gap-freeze');
      expect(payload.scrollTop).toBe(80 * (100 + ITEM_GAP));
      expect(offsetSpy).toHaveBeenCalled();
    });

    it('queues a later commit payload instead of overwriting the pending one', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const itemH = 100 + ITEM_GAP;

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 200,
        keys: makeKeys(200),
        loadedStart: 0,
        loadedEnd: 200,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 80 * itemH,
        viewportHeight: 600,
        scrollMargin: 0,
      });

      expectWindowShiftCommit(coordinator);

      coordinator.dispatch({
        type: 'item-heights-measured',
        entries: [{ key: 'turn-0', height: 300 }],
      });

      expectWindowShiftCommit(coordinator);
      dispatchCommitApplied(coordinator);
      expect(expectScrollCommit(coordinator).reason).toBe('height-compensate');
    });

    it('defers height measurements until pending position commit applies', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const itemH = 100 + ITEM_GAP;

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 200,
        keys: makeKeys(200),
        loadedStart: 0,
        loadedEnd: 200,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 80 * itemH,
        viewportHeight: 600,
        scrollMargin: 0,
      });
      expectWindowShiftCommit(coordinator);

      coordinator.dispatch({
        type: 'item-heights-measured',
        entries: [{ key: 'turn-0', height: 300 }],
      });

      expectWindowShiftCommit(coordinator);
      dispatchCommitApplied(coordinator);
      const payload = expectScrollCommit(coordinator);
      expect(payload.deltaScrollTop).toBe(200); // 300 - 100
      expect(payload.reason).toBe('height-compensate');
    });

    it('scroll-to-bottom replaces pending commits instead of replaying stale ones first', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const itemH = 100 + ITEM_GAP;

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 200,
        keys: makeKeys(200),
        loadedStart: 0,
        loadedEnd: 200,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 80 * itemH,
        viewportHeight: 600,
        scrollMargin: 0,
      });
      expectWindowShiftCommit(coordinator);

      coordinator.dispatch({
        type: 'item-heights-measured',
        entries: [{ key: 'turn-0', height: 300 }],
      });
      expectWindowShiftCommit(coordinator);

      coordinator.dispatch({ type: 'request-scroll-to-bottom' });

      expect(coordinator.phase).toBe('awaiting-position-commit');
      expect(expectScrollCommit(coordinator).reason).toBe('bottom-stick');
      dispatchCommitApplied(coordinator);
      expect(coordinator.phase).toBe('awaiting-settle-measure');
      expect(coordinator.getSnapshot().effect.kind).toBe('measure-visible-items');
    });

    it('jump-settle commit-applied preserves queued effects until settle completes', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const internals = coordinator as unknown as ViewportCoordinatorInternals & {
        effectQueue: Array<{ kind: 'dom-commit'; id: number; payload: DomCommitPayload }>;
      };

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 20,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      internals.effectQueue = [{
        kind: 'dom-commit',
        id: 100,
        payload: { kind: 'scroll', reason: 'queued-after-jump', offsetTop: 0, guardFrames: 0 },
      }];

      dispatchCommitApplied(coordinator);

      expect(coordinator.phase).toBe('awaiting-settle-measure');
      expect(coordinator.getSnapshot().effect.kind).toBe('measure-visible-items');

      dispatchSettleMeasured(coordinator, [{ key: 'turn-0', height: 300 }]);
      dispatchCommitApplied(coordinator);

      expect(expectScrollCommit(coordinator).reason).toBe('queued-after-jump');
    });

    it('produces delta compensation for element anchor height changes', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const itemH = 100 + ITEM_GAP;

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 50,
        keys: makeKeys(50),
        loadedStart: 0,
        loadedEnd: 50,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      // Scroll to mid-page to get element anchor
      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 15 * itemH,
        viewportHeight: 600,
        scrollMargin: 0,
      });
      if ((coordinator.getSnapshot().effect.kind === 'dom-commit' ? coordinator.getSnapshot().effect.payload : null)) {
        dispatchCommitApplied(coordinator);
      }

      // Items before anchor resize
      coordinator.dispatch({
        type: 'item-heights-measured',
        entries: [
          { key: 'turn-0', height: 300 },
          { key: 'turn-1', height: 300 },
        ],
      });

      const payload = expectScrollCommit(coordinator);
      expect(payload.deltaScrollTop).toBe(400); // (300-100) + (300-100)
      expect(payload.reason).toBe('height-compensate');
    });
  });

  describe('full transaction cycle', () => {
    it('switch-view → commit-applied → user-scroll → heights-measured', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const itemH = 100 + ITEM_GAP;

      // 1. Switch view
      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: makeKeys(100),
        loadedStart: 0,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      expect(coordinator.phase).toBe('awaiting-position-commit');
      expect((coordinator.getSnapshot().effect.kind === 'dom-commit' ? coordinator.getSnapshot().effect.payload : null)).not.toBeNull();

      // 2. Commit applied
      settleInitialJump(coordinator);
      expect(coordinator.phase).toBe('interactive');
      expect((coordinator.getSnapshot().effect.kind === 'dom-commit' ? coordinator.getSnapshot().effect.payload : null)).toBeNull();

      // 3. User scrolls
      coordinator.dispatch({
        type: 'user-scroll',
        scrollTop: 20 * itemH,
        viewportHeight: 600,
        scrollMargin: 0,
      });
      expect(coordinator.phase).toBe('interactive');

      // 4. Heights measured
      coordinator.dispatch({
        type: 'item-heights-measured',
        entries: [{ key: 'turn-15', height: 500 }],
      });

      // Should still be interactive
      expect(coordinator.phase).toBe('interactive');
    });

    it('current-view-data-changed updates render window', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 20,
        keys: makeKeys(20),
        loadedStart: 0,
        loadedEnd: 20,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      const rwBefore = coordinator.renderWindow;

      // Data expands
      coordinator.dispatch({
        type: 'current-view-data-changed',
        totalCount: 30,
        keys: makeKeys(30),
        loadedStart: 0,
        loadedEnd: 30,
      });

      // totalHeight should increase
      const snap = coordinator.getSnapshot();
      expect(snap.totalHeight).toBe(30 * (100 + ITEM_GAP));
    });

    it('preserves a located element anchor across sparse data changes', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 100,
        keys: makeKeys(100),
        loadedStart: 0,
        loadedEnd: 100,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      coordinator.dispatch({ type: 'request-locate-index', index: 50, offset: 120 });
      expect(commitLocatePremeasure(coordinator).reason).toBe('jump');
      dispatchCommitApplied(coordinator);
      dispatchSettleMeasured(coordinator, []);
      expect(coordinator.phase).toBe('interactive');
      expect(engine.getAnchor()).not.toEqual({ type: 'bottom' });

      coordinator.dispatch({
        type: 'current-view-data-changed',
        totalCount: 100,
        keys: Array.from({ length: 60 }, (_, i) => `sparse-${i}`),
        loadedStart: 20,
        loadedEnd: 80,
      });

      const anchor = engine.getAnchor();
      expect(anchor).not.toEqual({ type: 'bottom' });
      expect(anchor.type === 'element' ? anchor.index : -1).toBe(50);

      const payload = getDomCommitPayload(coordinator);
      if (payload?.kind === 'scroll') {
        expect(payload.reason).not.toBe('bottom-stick');
      }
    });
  });

  describe('subscribe / getSnapshot', () => {
    it('notifies listeners on state change', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const listener = vi.fn();
      coordinator.subscribe(listener);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 10,
        keys: makeKeys(10),
        loadedStart: 0,
        loadedEnd: 10,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      expect(listener).toHaveBeenCalled();
    });

    it('unsubscribe stops notifications', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      const listener = vi.fn();
      const unsub = coordinator.subscribe(listener);
      unsub();

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 10,
        keys: makeKeys(10),
        loadedStart: 0,
        loadedEnd: 10,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      expect(listener).not.toHaveBeenCalled();
    });

    it('snapshot reference changes on state change', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      const snap1 = coordinator.getSnapshot();

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 10,
        keys: makeKeys(10),
        loadedStart: 0,
        loadedEnd: 10,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });

      const snap2 = coordinator.getSnapshot();
      expect(snap1).not.toBe(snap2);
    });
  });

  describe('reset', () => {
    it('resets to idle with empty window', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 10,
        keys: makeKeys(10),
        loadedStart: 0,
        loadedEnd: 10,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);

      expect(coordinator.phase).toBe('interactive');
      expect(coordinator.renderWindow.end).toBeGreaterThan(0);

      coordinator.reset();
      expect(coordinator.phase).toBe('idle');
      expect(coordinator.renderWindow).toEqual({ start: 0, end: 0 });
      expect((coordinator.getSnapshot().effect.kind === 'dom-commit' ? coordinator.getSnapshot().effect.payload : null)).toBeNull();
    });
  });

  describe('set-trailing-height transaction', () => {
    function bringToInteractive(coordinator: ViewportCoordinator) {
      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 10,
        keys: makeKeys(10),
        loadedStart: 0,
        loadedEnd: 10,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);
      expect(coordinator.phase).toBe('interactive');
    }

    it('forwards trailingHeight to engine while interactive (off-bottom: no commit)', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      bringToInteractive(coordinator);

      // Drive anchor off bottom so trailing change does not produce a commit.
      coordinator.dispatch({ type: 'user-scroll', scrollTop: 0 });

      coordinator.dispatch({ type: 'set-trailing-height', height: 80 });
      expect(engine.getTrailingHeight()).toBe(80);
    });

    it('forwards trailingHeight to engine when pinned to bottom (emits scroll commit)', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      bringToInteractive(coordinator);

      coordinator.dispatch({ type: 'set-trailing-height', height: 80 });
      expect(engine.getTrailingHeight()).toBe(80);

      const payload = expectScrollCommit(coordinator);
      expect(payload.reason).toBe('bottom-stick');
    });

    it('buffers latest trailingHeight during awaiting-position-commit, applies on commit', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      bringToInteractive(coordinator);

      // Trigger a jump to a non-bottom position so we enter awaiting-position-commit.
      coordinator.dispatch({ type: 'request-locate-index', index: 5 });
      expectMeasureEffect(coordinator, 'locate-premeasure');
      dispatchSettleMeasured(coordinator, []);
      expect(coordinator.phase).toBe('awaiting-position-commit');

      coordinator.dispatch({ type: 'set-trailing-height', height: 50 });
      // Engine not updated yet because we are buffered.
      expect(engine.getTrailingHeight()).toBe(0);

      // Latest write wins.
      coordinator.dispatch({ type: 'set-trailing-height', height: 90 });
      expect(engine.getTrailingHeight()).toBe(0);

      // Once commit + settle finish, trailingHeight is flushed.
      dispatchCommitApplied(coordinator);
      dispatchSettleMeasured(coordinator, []);
      expect(engine.getTrailingHeight()).toBe(90);
    });

    it('reset clears pending trailingHeight', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);
      bringToInteractive(coordinator);

      coordinator.dispatch({ type: 'request-locate-index', index: 5 });
      coordinator.dispatch({ type: 'set-trailing-height', height: 75 });

      coordinator.reset();
      // After reset, even if we go back to interactive, the buffered value is
      // gone — no surprise apply.
      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 10,
        keys: makeKeys(10),
        loadedStart: 0,
        loadedEnd: 10,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
      });
      settleInitialJump(coordinator);
      expect(engine.getTrailingHeight()).toBe(0);
    });

    it('switch-view can seed trailingHeight atomically', () => {
      const engine = new VirtualWindowEngine(100);
      const coordinator = new ViewportCoordinator(engine);

      coordinator.dispatch({
        type: 'switch-view',
        snapshot: null,
        totalCount: 10,
        keys: makeKeys(10),
        loadedStart: 0,
        loadedEnd: 10,
        viewportHeight: 600,
        scrollMargin: 0,
        bottomMargin: 0,
        trailingHeight: 64,
      });
      settleInitialJump(coordinator);
      expect(engine.getTrailingHeight()).toBe(64);
    });
  });
});
