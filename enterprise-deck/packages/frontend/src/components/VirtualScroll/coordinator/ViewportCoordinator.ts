import {
  type RestoreResolution,
  type ScrollCommand,
  type ScrollIntent,
  type StructureChangeFact,
  type ViewSnapshot,
  VirtualWindowEngine,
} from '../engine/VirtualWindowEngine';
import type { VirtualScrollDirection } from '../engine/virtualWindowCore';
import { VIRTUAL_WINDOW_CONFIG } from '../engine/virtualWindowCore';
import { resolveCommitFlow } from './commit-flow/resolveCommitFlow';
import {
  buildDomCommitPayload,
  buildWindowShiftPayload,
} from './effects/buildDomCommitPayload';
import {
  enqueueCoordinatorEffect,
  shiftCoordinatorEffect,
} from './effects/effectQueue';
import {
  type LocateTransactionPhase,
  resolveLocateMeasurementPolicy,
} from './locate-transaction/resolveLocateMeasurementPolicy';
import { resolveLocateWindowAvailability } from './locate-window/resolveLocateWindowAvailability';
import { resolveNextPendingInput } from './pending-inputs/resolveNextPendingInput';
import type { HeightEntry } from './pending-inputs/types';
import { isValidPhaseTransition } from './phaseMachine';
import { resolveStructureCompensation } from './structure-compensation/resolveStructureCompensation';
import type {
  CoordinatorEffect,
  CoordinatorPhase,
  CoordinatorSnapshot,
  DomCommitPayload,
  LocateSettleResult,
  PendingFlow,
  RenderWindow,
  ViewportTransaction,
} from './types';
import { resolveWindowAvailability } from './window-availability/resolveWindowAvailability';
import { resolveWindowCommit } from './window-commit/resolveWindowCommit';

const NO_EFFECT: CoordinatorEffect = { kind: 'none' };

function debugVirtualScrollCoordinator(event: string, payload: Record<string, unknown>): void {
  if (process.env.NODE_ENV !== 'development') return;
  console.debug('[VirtualScroll manager probe]', {
    event,
    ...payload,
  });
}

interface PendingDataGap {
  requestedWindow: RenderWindow;
  lastValidWindow: RenderWindow;
  intendedScrollTop: number;
}

interface InitialNavigationState {
  token: string;
  mode: 'locate' | 'resume';
  fallbackSnapshot: ViewSnapshot | null;
  postCommitSettle: boolean;
}

type LocateTransaction =
  | { phase: 'idle' }
  | {
      phase: 'awaiting-data';
      key?: number;
      index: number;
      offset: number;
      requestedWindow: RenderWindow;
    }
  | { phase: 'committing'; key?: number; index: number; offset: number }
  | { phase: 'settling'; key?: number; index: number; offset: number };

interface PendingDrainOptions {
  heightCompensation?: boolean;
}

type LoadedWindowResolution =
  | { kind: 'covered'; window: RenderWindow }
  | { kind: 'partial'; requestedWindow: RenderWindow; window: RenderWindow }
  | {
      kind: 'gap';
      requestedWindow: RenderWindow;
      lastValidWindow: RenderWindow;
      window: RenderWindow;
      usesInitialFallback: boolean;
    };

/**
 * Viewport Coordinator — owns the scroll transaction lifecycle.
 *
 * State machine (CoordinatorPhase):
 *   idle → awaiting-data → awaiting-position-commit → interactive
 *                                                   ↘ (jump-settle flow)
 *                                                     awaiting-settle-measure
 *                                                     → awaiting-settle-commit
 *                                                     → interactive
 *
 * Effects emitted to hook:
 *   - none: no action needed
 *   - dom-commit: apply render window + scroll position to DOM
 *   - measure-visible-items: measure heights of visible items (settle phase)
 *
 * Transactions (input):
 *   - switch-view: full view reset (jump-settle)
 *   - request-scroll-to-bottom: jump to bottom (jump-settle)
 *   - request-locate-index: locate to specific index (locate-settle)
 *   - current-view-data-changed: items updated
 *   - viewport-metrics-changed: viewport resize/layout reconcile
 *   - item-heights-measured: heights reported
 *   - user-scroll: user scrolled
 *   - commit-applied: DOM commit acknowledged
 *   - settle-measured: settle measurement results
 *
 * Key invariants:
 *   - user-scroll is only processed in 'interactive' phase
 *   - empty render windows are never committed (fallback to lastValidWindow)
 */
export class ViewportCoordinator {
  private engine: VirtualWindowEngine;
  private _phase: CoordinatorPhase = 'idle';
  private lastValidWindow: RenderWindow = { start: 0, end: 0 };
  private _effect: CoordinatorEffect = NO_EFFECT;
  private effectQueue: CoordinatorEffect[] = [];
  private pendingHeightEntries: Array<{ key: string; height: number }> = [];
  private pendingTrailingHeight: number | null = null;
  private pendingViewDataChange: {
    totalCount: number;
    keys: string[];
    loadedStart: number;
    loadedEnd: number;
  } | null = null;
  private pendingViewportMetrics: {
    scrollTop: number;
    viewportHeight: number;
    scrollMargin: number;
    bottomMargin: number;
  } | null = null;
  private pendingDataGap: PendingDataGap | null = null;
  private locateTransaction: LocateTransaction = { phase: 'idle' };
  private locateSettleResult: LocateSettleResult | null = null;
  private measurementEpoch = 0;
  private effectIdSequence = 0;
  private resolvingDataGapFromDataChange = false;
  private pendingFlow: PendingFlow = { kind: 'none' };
  private _snapshotRef: CoordinatorSnapshot;
  private listeners: Set<() => void> = new Set();

  private totalCount = 0;
  // Track loaded range for render window intersection
  private loadedStart = 0;
  private loadedEnd = 0;

  // Track last committed render window start to detect transform shifts
  // in the same coordinate system that React actually renders.
  private lastCommittedRenderWindowStart = 0;
  private latestUserScrollTop: number | null = null;
  private latestDomMetrics = { scrollTop: 0, scrollHeight: 0, clientHeight: 0 };
  private initialNavigation: InitialNavigationState | null = null;

  constructor(engine: VirtualWindowEngine) {
    this.engine = engine;
    this._snapshotRef = this.buildSnapshot();
  }

  get phase(): CoordinatorPhase {
    return this._phase;
  }

  get renderWindow(): RenderWindow {
    return this.lastValidWindow;
  }

  /**
   * Dispatch a viewport transaction. This is the single entry point for
   * all state changes in the virtual scroll system.
   */
  dispatch(tx: ViewportTransaction): void {
    switch (tx.type) {
      case 'switch-view':
        this.handleSwitchView(tx);
        break;
      case 'user-scroll':
        this.handleUserScroll(tx);
        break;
      case 'user-scroll-intent':
        this.handleUserScrollIntent(tx);
        break;
      case 'request-scroll-to-bottom':
        this.handleRequestScrollToBottom();
        break;
      case 'request-locate-index':
        this.handleLocateIndex(tx);
        break;
      case 'request-occurrence-correction':
        this.handleOccurrenceCorrection(tx);
        break;
      case 'current-view-data-changed':
        this.handleCurrentViewDataChanged(tx);
        break;
      case 'viewport-metrics-changed':
        this.handleViewportMetricsChanged(tx);
        break;
      case 'item-heights-measured':
        this.handleItemHeightsMeasured(tx);
        break;
      case 'set-trailing-height':
        this.handleSetTrailingHeight(tx);
        break;
      case 'commit-applied':
        this.handleCommitApplied(tx);
        break;
      case 'commit-failed':
        this.handleCommitFailed(tx);
        break;
      case 'settle-measured':
        this.handleSettleMeasured(tx);
        break;
      case 'settle-failed':
        this.handleSettleFailed(tx);
        break;
      case 'range-request-completed':
        this.handleRangeRequestCompleted(tx);
        break;
    }
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): CoordinatorSnapshot {
    return this._snapshotRef;
  }

  /**
   * Reset coordinator state. Called externally if needed for exceptional cases.
   */
  reset(): void {
    this.lastValidWindow = { start: 0, end: 0 };
    this._phase = 'idle';
    this._effect = NO_EFFECT;
    this.effectQueue = [];
    this.pendingFlow = { kind: 'none' };
    this.pendingHeightEntries = [];
    this.pendingTrailingHeight = null;
    this.pendingDataGap = null;
    this.locateTransaction = { phase: 'idle' };
    this.locateSettleResult = null;
    this.measurementEpoch += 1;
    this.pendingViewportMetrics = null;
    this.resolvingDataGapFromDataChange = false;
    this.latestUserScrollTop = null;
    this.initialNavigation = null;
    this.lastCommittedRenderWindowStart = 0;
    this.totalCount = 0;
    this.emitIfChanged();
  }

  // --- Phase transition guard ---

  private transitionPhase(to: CoordinatorPhase): void {
    if (process.env.NODE_ENV !== 'production') {
      if (!isValidPhaseTransition(this._phase, to)) {
        console.warn(`[ViewportCoordinator] invalid phase transition: ${this._phase} → ${to}`);
      }
    }
    this._phase = to;
  }

  private isInitialNavigationActive(): boolean {
    return this.initialNavigation !== null;
  }

  private suppressInitialNavigationIntent(intent: ScrollIntent | null): ScrollIntent | null {
    return this.isInitialNavigationActive() ? null : intent;
  }

  private shouldCompensateHeightChanges(compensate: boolean): boolean {
    return !this.isInitialNavigationActive() && compensate;
  }

  private applyViewportFacts(data: {
    viewportHeight: number;
    scrollMargin: number;
    bottomMargin: number;
  }): void {
    this.engine.setViewport(data.viewportHeight, data.scrollMargin, data.bottomMargin);
    this.syncFromEngine(null);
  }

  private createEffectId = (): number => {
    this.effectIdSequence += 1;
    return this.effectIdSequence;
  };

  private activeEffectMatches(effectId: number): boolean {
    return this._effect.kind !== 'none' && this._effect.id === effectId;
  }

  private finalizeInitialNavigation(): void {
    this.initialNavigation = null;
  }

  private completeInitialNavigation(): void {
    this.pendingFlow = { kind: 'none' };
    this.pendingDataGap = null;
    this._effect = NO_EFFECT;
    this.effectQueue = [];
    this.finalizeInitialNavigation();
    this.transitionPhase('interactive');
    this.emitIfChanged();
  }

  // --- Transaction handlers ---

  private handleSwitchView(tx: ViewportTransaction & { type: 'switch-view' }): void {
    this.resetPendingCommitState();
    this.initialNavigation = tx.initialNavigation
      ? {
          ...tx.initialNavigation,
          fallbackSnapshot: tx.snapshot,
          postCommitSettle: false,
        }
      : null;
    this.measurementEpoch += 1;
    this.lastValidWindow = { start: 0, end: 0 };
    this.totalCount = tx.totalCount;
    this.loadedStart = tx.loadedStart;
    this.loadedEnd = tx.loadedEnd;

    // Delegate to engine for atomic view switch
    const initialLocate = this.initialNavigation?.mode === 'locate';
    const resolution = this.engine.switchView({
      totalCount: tx.totalCount,
      keys: tx.keys,
      loadedStart: tx.loadedStart,
      loadedEnd: tx.loadedEnd,
      viewportHeight: tx.viewportHeight,
      scrollMargin: tx.scrollMargin,
      bottomMargin: tx.bottomMargin,
      trailingHeight: tx.trailingHeight,
      snapshot: initialLocate ? null : tx.snapshot,
    });

    if (initialLocate) {
      this.pendingFlow = { kind: 'none' };
      this.transitionPhase('awaiting-data');
      this.emitIfChanged();
      return;
    }

    if (this.isInitialNavigationActive() && tx.snapshot !== null) {
      this.handleRestoreResolution(resolution, tx.snapshot);
      return;
    }

    if (this.isInitialNavigationActive()) {
      if (tx.totalCount <= 0) {
        this.pendingFlow = { kind: 'none' };
        this.transitionPhase('awaiting-data');
        this.emitIfChanged();
      } else {
        this.startInitialBottomSettle();
      }
      return;
    }

    this.handleRestoreResolution(resolution, tx.snapshot ?? null);
  }

  private handleUserScroll(tx: ViewportTransaction & { type: 'user-scroll' }): void {
    this.latestDomMetrics = {
      scrollTop: tx.scrollTop,
      scrollHeight: tx.scrollHeight ?? this.latestDomMetrics.scrollHeight,
      clientHeight: tx.clientHeight ?? tx.viewportHeight,
    };
    // User scroll updates remain valid while waiting for sparse data: the user
    // may scroll back into the loaded range before the requested slice arrives.
    this.cancelLocateForUserScroll();
    if (
      this._phase === 'awaiting-position-commit' &&
      this.pendingFlow.kind === 'none'
    ) {
      this._effect = NO_EFFECT;
      this.effectQueue = [];
      this.transitionPhase('interactive');
    }

    if (this._phase !== 'interactive' && this._phase !== 'awaiting-data') {
      return;
    }

    this.latestUserScrollTop = tx.scrollTop;
    this.syncUserScrollWindow(tx.scrollTop, tx.viewportHeight, tx.scrollMargin, tx.direction);
  }

  private handleUserScrollIntent(
    tx: ViewportTransaction & { type: 'user-scroll-intent' },
  ): void {
    this.latestUserScrollTop = tx.scrollTop;
    this.cancelLocateForUserScroll();
    if (this.isInitialNavigationActive()) {
      this.completeInitialNavigation();
    }
    if (this.pendingDataGap) {
      this.pendingDataGap = {
        ...this.pendingDataGap,
        intendedScrollTop: tx.scrollTop,
      };
      if (this._phase === 'interactive') {
        this.transitionPhase('awaiting-data');
      }
      this.emitIfChanged();
      return;
    }

    if (this._phase === 'awaiting-position-commit' && this.pendingFlow.kind === 'none') {
      this._effect = NO_EFFECT;
      this.effectQueue = [];
      this.transitionPhase('interactive');
    }

    if (this._phase !== 'interactive' && this._phase !== 'awaiting-data') {
      this.emitIfChanged();
      return;
    }

    this.syncUserScrollWindow(tx.scrollTop, tx.viewportHeight, tx.scrollMargin, tx.direction);
  }

  private handleRequestScrollToBottom(): void {
    debugVirtualScrollCoordinator('request-scroll-to-bottom', {
      phase: this._phase,
      initialNavigationActive: this.isInitialNavigationActive(),
      pendingFlow: this.pendingFlow,
    });
    this.startScrollToBottomSettle();
  }

  private startScrollToBottomSettle(): void {
    if (this._phase !== 'awaiting-position-commit') {
      this.transitionPhase('awaiting-position-commit');
    }
    this.resetPendingCommitState();
    this.pendingFlow = { kind: 'jump-settle' };
    const intent = this.engine.scrollToBottom();
    this.syncFromEngine(intent);
  }

  private handleLocateIndex(tx: ViewportTransaction & { type: 'request-locate-index' }): void {
    this.locateSettleResult = null;
    this.measurementEpoch += 1;
    if (this._phase !== 'awaiting-position-commit') {
      this.transitionPhase('awaiting-position-commit');
    }
    this.resetPendingCommitState();
    this.pendingFlow = { kind: 'locate-settle' };
    const desiredWindow = this.engine.resolveIndexLocateWindow(tx.index, tx.offset);
    this.syncLocateWindow(tx.index, tx.offset ?? 0, desiredWindow, tx.key);
  }

  private handleOccurrenceCorrection(
    tx: ViewportTransaction & { type: 'request-occurrence-correction' },
  ): void {
    if (this.pendingFlow.kind !== 'none') return;
    if (this._phase !== 'interactive' && this._phase !== 'awaiting-position-commit') return;

    if (this._phase === 'interactive') {
      this.transitionPhase('awaiting-position-commit');
    }
    this.enqueueCommitPayload({
      kind: 'scroll',
      scrollTop: Math.max(0, tx.scrollTop),
      offsetTop: this.engine.computeOffsetTop(this.lastValidWindow.start),
      guardFrames: 2,
      reason: 'occurrence-correction',
    });
    this.emitIfChanged();
  }

  private handleCurrentViewDataChanged(
    tx: ViewportTransaction & { type: 'current-view-data-changed' },
  ): void {
    if (this._phase !== 'interactive' && this._phase !== 'awaiting-data') {
      this.pendingViewDataChange = {
        totalCount: tx.totalCount,
        keys: tx.keys,
        loadedStart: tx.loadedStart,
        loadedEnd: tx.loadedEnd,
      };
      return;
    }

    this.applyViewDataChange(tx);
  }

  private applyViewDataChange(data: {
    totalCount: number;
    keys: string[];
    loadedStart: number;
    loadedEnd: number;
  }): void {
    this.totalCount = data.totalCount;
    this.loadedStart = data.loadedStart;
    this.loadedEnd = data.loadedEnd;

    if (this.isLocateTransactionActive()) {
      this.applyLocateViewDataChange(data);
      return;
    }

    if (this.initialNavigation?.mode === 'locate') {
      this.engine.setItems(data.totalCount, data.keys, data.loadedStart, data.loadedEnd);
      this.emitIfChanged();
      return;
    }

    if (
      this.initialNavigation?.mode === 'resume' &&
      this.initialNavigation.fallbackSnapshot === null &&
      this.pendingFlow.kind === 'none'
    ) {
      this.engine.setItems(data.totalCount, data.keys, data.loadedStart, data.loadedEnd);
      if (data.totalCount > 0) {
        this.startInitialBottomSettle();
      } else {
        this.emitIfChanged();
      }
      return;
    }

    const wasAwaitingDataGap = this.pendingDataGap !== null;
    const wasAwaitingInitialBottom =
      this.isInitialNavigationActive() &&
      this.pendingFlow.kind === 'jump-settle' &&
      wasAwaitingDataGap;
    const structureFact = this.engine.setItems(
      data.totalCount,
      data.keys,
      data.loadedStart,
      data.loadedEnd,
    );

    if (wasAwaitingInitialBottom) {
      this.startInitialBottomSettle();
      return;
    }

    if (
      this.pendingFlow.kind !== 'restore-pending' &&
      this.pendingFlow.kind !== 'restore-settle'
    ) {
      this.resolvingDataGapFromDataChange = wasAwaitingDataGap;
      try {
        this.syncFromEngine(
          this.suppressInitialNavigationIntent(
            this.resolveStructureScrollIntent(structureFact),
          ),
        );
      } finally {
        this.resolvingDataGapFromDataChange = false;
      }
      return;
    }

    const pending = this.pendingFlow;
    const resolvedAnchorIndex = this.resolvePendingAnchorIndex(
      data.keys,
      data.loadedStart,
      pending.anchorGlobalIndex,
      pending.anchorTurnKey,
    );
    if (resolvedAnchorIndex !== null) {
      const resolution = this.engine.restoreSnapshot(pending.snapshot);
      this.handleRestoreResolution(resolution, pending.snapshot);
      return;
    }

    if (pending.anchorGlobalIndex < data.loadedStart || pending.anchorGlobalIndex >= data.loadedEnd) {
      this.emitIfChanged();
      return;
    }

    this.finishRestoreFallbackToBottom();
  }

  private handleViewportMetricsChanged(
    tx: ViewportTransaction & { type: 'viewport-metrics-changed' },
  ): void {
    if (this.isInitialNavigationActive()) {
      if (
        this._phase === 'awaiting-position-commit' ||
        this._phase === 'awaiting-settle-commit' ||
        this._phase === 'awaiting-settle-measure'
      ) {
        this.pendingViewportMetrics = {
          scrollTop: tx.scrollTop,
          viewportHeight: tx.viewportHeight,
          scrollMargin: tx.scrollMargin,
          bottomMargin: tx.bottomMargin,
        };
        this.emitIfChanged();
        return;
      }
      this.applyViewportFacts(tx);
      return;
    }

    if (
      this._phase === 'awaiting-position-commit' ||
      this._phase === 'awaiting-settle-commit' ||
      this._phase === 'awaiting-settle-measure' ||
      this._effect.kind !== 'none'
    ) {
      this.pendingViewportMetrics = {
        scrollTop: tx.scrollTop,
        viewportHeight: tx.viewportHeight,
        scrollMargin: tx.scrollMargin,
        bottomMargin: tx.bottomMargin,
      };
      this.emitIfChanged();
      return;
    }

    this.applyViewportMetricsChange(tx);
  }

  private applyViewportMetricsChange(data: {
    scrollTop: number;
    viewportHeight: number;
    scrollMargin: number;
    bottomMargin: number;
  }): void {
    const intent = this.engine.handleViewportMetricsChanged(data);
    this.pendingFlow = { kind: 'layout-reconcile' };
    this.syncFromEngine(intent);

    if (this.pendingDataGap) {
      this.emitIfChanged();
      return;
    }

    if (this._effect.kind !== 'none') {
      if (this._phase === 'interactive' || this._phase === 'awaiting-data') {
        this.transitionPhase('awaiting-position-commit');
      }
    } else {
      const anchor = this.engine.getAnchor();
      const anchorIndex =
        anchor.type === 'element' ? anchor.index : this.engine.getSnapshot().windowEnd;
      this._effect = {
        kind: 'measure-visible-items',
        id: this.createEffectId(),
        anchorIndex,
        reason: 'layout-reconcile',
      };
      if (this._phase === 'interactive' || this._phase === 'awaiting-data') {
        this.transitionPhase('awaiting-settle-measure');
      }
    }

    this.emitIfChanged();
  }

  private resolvePendingAnchorIndex(
    keys: string[],
    loadedStart: number,
    anchorGlobalIndex: number,
    anchorTurnKey: string,
  ): number | null {
    const localIndex = anchorGlobalIndex - loadedStart;
    if (keys[localIndex] === anchorTurnKey) {
      return anchorGlobalIndex;
    }

    const driftedLocalIndex = keys.indexOf(anchorTurnKey);
    if (driftedLocalIndex !== -1) {
      return loadedStart + driftedLocalIndex;
    }

    return null;
  }

  private handleItemHeightsMeasured(
    tx: ViewportTransaction & { type: 'item-heights-measured' },
  ): void {
    if (
      this._phase === 'awaiting-position-commit' ||
      this._phase === 'awaiting-settle-commit' ||
      this._phase === 'awaiting-settle-measure'
    ) {
      this.pendingHeightEntries.push(...tx.entries);
      return;
    }

    if (this.isInitialNavigationActive()) {
      this.applyHeightEntries(tx.entries, false);
      return;
    }

    const { current, stale } = this.partitionHeightEntriesByMeasurementEpoch(tx.entries);
    if (stale.length > 0) {
      this.engine.setItemHeights(stale, {
        compensate: false,
      });
    }
    if (current.length === 0) {
      this.syncFromEngine(null);
      return;
    }

    const policy = this.resolveCurrentLocateMeasurementPolicy();
    const intent = this.engine.setItemHeights(current, {
      compensate: this.shouldCompensateHeightChanges(policy.compensateHeightChanges),
    });
    this.syncFromEngine(intent);
  }

  private handleSetTrailingHeight(
    tx: ViewportTransaction & { type: 'set-trailing-height' },
  ): void {
    // Trailing height is "last write wins" — only the latest value matters.
    // During non-interactive phases, buffer the latest value and apply on flush.
    if (
      this._phase === 'awaiting-position-commit' ||
      this._phase === 'awaiting-settle-commit' ||
      this._phase === 'awaiting-settle-measure'
    ) {
      this.pendingTrailingHeight = tx.height;
      return;
    }

    const intent = this.engine.setTrailingHeight(tx.height);
    this.syncFromEngine(this.suppressInitialNavigationIntent(intent));
  }

  private handleCommitApplied(tx: ViewportTransaction & { type: 'commit-applied' }): void {
    if (!this.activeEffectMatches(tx.effectId)) return;
    this.latestDomMetrics = {
      scrollTop: tx.scrollTop,
      scrollHeight: tx.scrollHeight,
      clientHeight: tx.clientHeight,
    };
    const appliedEffect = this._effect;
    const appliedInitialScrollCommit =
      this.isInitialNavigationActive() &&
      appliedEffect.kind === 'dom-commit' &&
      appliedEffect.payload.kind === 'scroll';
    const appliedInitialFinalCommit =
      appliedInitialScrollCommit &&
      (this.pendingFlow.kind === 'restore-settle' ||
        this.pendingFlow.kind === 'jump-settle' ||
        this.pendingFlow.kind === 'locate-settle');

    if (appliedInitialFinalCommit) {
      this.engine.updateScrollAnchor(tx.scrollTop, tx.viewportHeight, tx.scrollMargin);
      const navigation = this.initialNavigation;
      if (!navigation) return;
      navigation.postCommitSettle = true;
      this._effect = {
        kind: 'measure-visible-items',
        id: this.createEffectId(),
        anchorIndex: this.engine.getSnapshot().windowEnd,
        reason:
          this.pendingFlow.kind === 'locate-settle' ? 'locate-settle' : 'jump-settle',
      };
      this.transitionPhase('awaiting-settle-measure');
      this.emitIfChanged();
      return;
    }
    const wasLocateSettle = this.pendingFlow.kind === 'locate-settle';
    const anchor = this.engine.getAnchor();
    const anchorIndex =
      anchor.type === 'element' ? anchor.index : this.engine.getSnapshot().windowEnd;
    const flowDecision = resolveCommitFlow({
      event: 'commit-applied',
      pendingFlow: this.pendingFlow,
      phase: this._phase,
      anchorIndex,
      measuredEntries: [],
    });

    if (flowDecision.kind === 'measure-visible-items') {
      if (this.locateTransaction.phase === 'committing') {
        this.locateTransaction = {
          phase: 'settling',
          key: this.locateTransaction.key,
          index: this.locateTransaction.index,
          offset: this.locateTransaction.offset,
        };
      }
      this._effect = {
        kind: 'measure-visible-items',
        id: this.createEffectId(),
        anchorIndex: flowDecision.anchorIndex,
        reason: flowDecision.reason,
      };
      this.transitionPhase('awaiting-settle-measure');
    } else {
      const shifted = shiftCoordinatorEffect(this.effectQueue);
      this._effect = shifted.activeEffect;
      this.effectQueue = shifted.queuedEffects;

      if (this._phase === 'awaiting-settle-commit' && this._effect.kind === 'none') {
        this.pendingFlow = { kind: 'none' };
        if (wasLocateSettle) {
          this.finishLocateSettle();
        }
        this.transitionPhase('interactive');
      } else if (this._phase === 'awaiting-position-commit' && this._effect.kind === 'none') {
        this.transitionPhase('interactive');
      } else if (this._phase === 'awaiting-data' && this._effect.kind === 'none') {
        this.transitionPhase('interactive');
      }
    }

    if (this.isInitialNavigationActive()) {
      this.drainPendingInputs({ heightCompensation: false });
    } else {
      this.drainPendingInputs({ heightCompensation: !wasLocateSettle });
    }
    this.emitIfChanged();
  }

  private handleCommitFailed(tx: ViewportTransaction & { type: 'commit-failed' }): void {
    if (!this.activeEffectMatches(tx.effectId)) return;
    this.failLocateSettle('commit-failed');
    if (this.recoverInitialLocateFailure()) return;
    this.finalizeInitialNavigation();
    this.pendingFlow = { kind: 'none' };
    this.locateTransaction = { phase: 'idle' };
    this._effect = NO_EFFECT;
    this.effectQueue = [];
    this.transitionPhase('interactive');
    this.drainPendingInputs({
      heightCompensation: !this.isInitialNavigationActive(),
    });
    this.emitIfChanged();
  }

  private handleSettleMeasured(tx: ViewportTransaction & { type: 'settle-measured' }): void {
    if (!this.activeEffectMatches(tx.effectId)) return;
    if (
      this.initialNavigation?.postCommitSettle === true &&
      this._phase === 'awaiting-settle-measure'
    ) {
      const layoutChanged =
        this.engine.wouldChangeItemHeights(tx.entries) ||
        this.pendingViewDataChange !== null ||
        this.pendingViewportMetrics !== null ||
        this.pendingHeightEntries.length > 0 ||
        this.pendingTrailingHeight !== null;
      if (layoutChanged) {
        this.pendingHeightEntries.push(...tx.entries);
        this.restartInitialNavigationSettle();
        return;
      }
      if (this.pendingFlow.kind === 'locate-settle') this.finishLocateSettle();
      this.completeInitialNavigation();
      return;
    }
    const settlingFlowKind = this.pendingFlow.kind;
    const isLocateSettle = settlingFlowKind === 'locate-settle';
    if (isLocateSettle && this.locateTransaction.phase === 'committing') {
      this._effect = NO_EFFECT;
      if (this.isInitialNavigationActive()) {
        this.applyInitialNavigationLayoutFacts(tx.entries);
      } else {
        this.engine.setItemHeights(tx.entries, {
          compensate: false,
        });
      }
      const { index, offset } = this.locateTransaction;
      this.commitPremeasuredLocate(index, offset);
      return;
    }

    const flowDecision = resolveCommitFlow({
      event: 'settle-measured',
      pendingFlow: this.pendingFlow,
      phase: this._phase,
      anchorIndex: 0,
      measuredEntries: tx.entries,
    });

    if (flowDecision.kind === 'none' || flowDecision.kind === 'measure-visible-items') {
      return;
    }

    this._effect = NO_EFFECT;

    if (
      this.isInitialNavigationActive() &&
      (settlingFlowKind === 'restore-settle' || settlingFlowKind === 'jump-settle')
    ) {
      const measuredEntries =
        flowDecision.kind === 'apply-measurements' ? flowDecision.entries : [];
      this.applyInitialNavigationLayoutFacts(measuredEntries);
      this.transitionPhase('awaiting-position-commit');
      const intent =
        settlingFlowKind === 'restore-settle'
          ? this.engine.resolveRestoredAnchorIntent()
          : this.engine.scrollToBottom();
      this.syncFromEngine(intent);
      if (this._effect.kind === 'none') {
        this.pendingFlow = { kind: 'none' };
        this.transitionPhase('interactive');
      }
      return;
    }

    if (flowDecision.kind === 'finish-flow') {
      this.transitionPhase('interactive');
      this.pendingFlow = { kind: 'none' };
      this.finalizeSettleMeasured({
        isLocateSettle,
        heightCompensation: this.shouldCompensatePendingHeightAfterSettle(settlingFlowKind),
      });
      return;
    }

    if (isLocateSettle && this.locateTransaction.phase === 'settling') {
      const heightsChanged = this.engine.wouldChangeItemHeights(flowDecision.entries);
      this.engine.setItemHeights(flowDecision.entries, {
        compensate: false,
      });
      if (heightsChanged) {
        const { index, offset } = this.locateTransaction;
        this.commitPremeasuredLocate(index, offset, 'awaiting-settle-commit');
        if (this._effect.kind === 'none') {
          this.pendingFlow = { kind: 'none' };
          this.transitionPhase('interactive');
          this.finalizeSettleMeasured({
            isLocateSettle,
            heightCompensation: false,
            finishLocateBeforeDrain: true,
          });
        } else {
          this.emitIfChanged();
        }
        return;
      }
    }

    const intent = this.engine.setItemHeights(flowDecision.entries, {
      compensate: flowDecision.compensate,
    });
    this.syncFromEngine(intent);

    if (this._effect.kind === 'none') {
      this.pendingFlow = { kind: 'none' };
      this.transitionPhase('interactive');
      this.finalizeSettleMeasured({
        isLocateSettle,
        heightCompensation: this.shouldCompensatePendingHeightAfterSettle(settlingFlowKind),
      });
    } else {
      this.transitionPhase('awaiting-settle-commit');
      this.emitIfChanged();
    }
  }

  private finalizeSettleMeasured(options: {
    isLocateSettle: boolean;
    heightCompensation: boolean;
    finishLocateBeforeDrain?: boolean;
  }): void {
    if (options.finishLocateBeforeDrain) {
      this.finishMeasuredLocateSettle(options.isLocateSettle);
    }
    this.drainPendingInputs({
      heightCompensation: options.heightCompensation,
    });
    if (!options.finishLocateBeforeDrain) {
      this.finishMeasuredLocateSettle(options.isLocateSettle);
    }
    this.emitIfChanged();
  }

  private shouldCompensatePendingHeightAfterSettle(flowKind: PendingFlow['kind']): boolean {
    return flowKind !== 'restore-settle' && flowKind !== 'locate-settle';
  }

  private finishMeasuredLocateSettle(isLocateSettle: boolean): void {
    if (isLocateSettle && this._effect.kind === 'none' && this._phase === 'interactive') {
      this.finishLocateSettle();
    }
  }

  private handleSettleFailed(tx: ViewportTransaction & { type: 'settle-failed' }): void {
    if (!this.activeEffectMatches(tx.effectId)) return;
    this.failLocateSettle('settle-failed');
    if (this.recoverInitialLocateFailure()) return;
    if (this.isInitialNavigationActive()) {
      this.startInitialBottomSettle();
      return;
    }
    this.pendingFlow = { kind: 'none' };
    this.locateTransaction = { phase: 'idle' };
    this._effect = NO_EFFECT;
    this.transitionPhase('interactive');
    this.drainPendingInputs({
      heightCompensation: !this.isInitialNavigationActive(),
    });
    this.emitIfChanged();
  }

  private handleRangeRequestCompleted(
    tx: ViewportTransaction & { type: 'range-request-completed' },
  ): void {
    if (!this.isInitialNavigationActive() || tx.request.reason !== 'gap') return;
    if (tx.result.status === 'covered') return;

    if (tx.result.status === 'aborted') {
      this.finalizeInitialNavigation();
      this.pendingFlow = { kind: 'none' };
      this.pendingDataGap = null;
      this._effect = NO_EFFECT;
      this.effectQueue = [];
      this.transitionPhase('interactive');
      this.emitIfChanged();
      return;
    }

    if (this.pendingFlow.kind === 'restore-pending') {
      this.startInitialBottomSettle();
      return;
    }

    this.finalizeInitialNavigation();
    this.pendingFlow = { kind: 'none' };
    this.pendingDataGap = null;
    this._effect = NO_EFFECT;
    this.effectQueue = [];
    this.transitionPhase('interactive');
    this.emitIfChanged();
  }

  private restartInitialNavigationSettle(): void {
    const navigation = this.initialNavigation;
    if (!navigation) return;
    navigation.postCommitSettle = false;
    this._effect = NO_EFFECT;
    this.effectQueue = [];
    this.applyInitialNavigationLayoutFacts([]);
    if (
      navigation.fallbackSnapshot?.position.kind === 'anchor'
    ) {
      const resolution = this.engine.restoreSnapshot(navigation.fallbackSnapshot);
      this.handleRestoreResolution(resolution, navigation.fallbackSnapshot);
      return;
    }
    this.startInitialBottomSettle();
  }

  // --- Internal sync ---

  /**
   * Called when the engine emits a change notification.
   * Syncs the coordinator's render window and produces commit payloads.
   */
  private syncLocateWindow(
    index: number,
    offset: number,
    desiredWindow: RenderWindow | null,
    key?: number,
  ): void {
    if (!desiredWindow) {
      this.failLocateSettle('target-unavailable', key);
      if (this.recoverInitialLocateFailure()) return;
      this.locateTransaction = { phase: 'idle' };
      this.pendingFlow = { kind: 'none' };
      this.transitionPhase('interactive');
      this.emitIfChanged();
      return;
    }

    const availability = resolveLocateWindowAvailability({
      targetIndex: index,
      desiredWindow,
      loadedRange: {
        start: this.loadedStart,
        end: this.loadedEnd,
      },
      totalCount: this.totalCount,
    });

    if (availability.kind === 'invalid') {
      this.failLocateSettle('target-unavailable', key);
      if (this.recoverInitialLocateFailure()) return;
      this.locateTransaction = { phase: 'idle' };
      this.pendingFlow = { kind: 'none' };
      this.transitionPhase('interactive');
      this.emitIfChanged();
      return;
    }

    if (availability.kind === 'gap') {
      this.pendingDataGap = null;
      this.locateTransaction = {
        phase: 'awaiting-data',
        key,
        index,
        offset,
        requestedWindow: availability.rangeRequest,
      };
      this._effect = NO_EFFECT;
      this.effectQueue = [];
      if (this._phase !== 'awaiting-data') {
        this.transitionPhase('awaiting-data');
      }
      this.emitIfChanged();
      return;
    }

    this.lastValidWindow = availability.renderWindow;
    this.lastCommittedRenderWindowStart = availability.renderWindow.start;
    this.locateTransaction = { phase: 'committing', key, index, offset };

    this._effect = {
      kind: 'measure-visible-items',
      id: this.createEffectId(),
      anchorIndex: index,
      reason: 'locate-premeasure',
    };
    this.transitionPhase('awaiting-settle-measure');
    this.emitIfChanged();
  }

  private commitPremeasuredLocate(
    index: number,
    offset: number,
    nextPhase: 'awaiting-position-commit' | 'awaiting-settle-commit' = 'awaiting-position-commit',
  ): void {
    const intent = this.engine.resolveIndexLocateIntent(index, offset);
    if (!intent) {
      this.failLocateSettle('target-unavailable');
      if (this.recoverInitialLocateFailure()) return;
      this.locateTransaction = { phase: 'idle' };
      this.pendingFlow = { kind: 'none' };
      this.transitionPhase('interactive');
      this.emitIfChanged();
      return;
    }
    this.enqueueCommitPayload(this.buildCommitPayload(intent, this.lastValidWindow));
    if (this._phase !== nextPhase) {
      this.transitionPhase(nextPhase);
    }
    this.emitIfChanged();
  }

  private resolvePendingLocateGap(): void {
    const pending = this.locateTransaction;
    if (pending.phase !== 'awaiting-data') {
      this.emitIfChanged();
      return;
    }

    const desiredWindow = this.engine.resolveIndexLocateWindow(pending.index, pending.offset);
    this.syncLocateWindow(pending.index, pending.offset, desiredWindow, pending.key);
  }

  private applyLocateViewDataChange(data: {
    totalCount: number;
    keys: string[];
    loadedStart: number;
    loadedEnd: number;
  }): void {
    const active = this.locateTransaction;
    this.engine.setItems(data.totalCount, data.keys, data.loadedStart, data.loadedEnd);
    if (active.phase === 'awaiting-data') {
      this.resolvePendingLocateGap();
      return;
    }
    this.emitIfChanged();
  }

  private isLocateTransactionActive(): boolean {
    return this.locateTransaction.phase !== 'idle';
  }

  private cancelLocateForUserScroll(): void {
    if (!this.isLocateTransactionActive() && this.pendingFlow.kind !== 'locate-settle') {
      return;
    }

    this.failLocateSettle('cancelled');
    this.locateTransaction = { phase: 'idle' };
    if (this.pendingFlow.kind !== 'locate-settle') {
      return;
    }

    this.pendingFlow = { kind: 'none' };
    this._effect = NO_EFFECT;
    this.effectQueue = [];
    if (
      this._phase === 'awaiting-data' ||
      this._phase === 'awaiting-position-commit' ||
      this._phase === 'awaiting-settle-measure' ||
      this._phase === 'awaiting-settle-commit'
    ) {
      this.transitionPhase('interactive');
    }
  }

  private finishLocateSettle(): void {
    const active = this.locateTransaction;
    if (active.phase !== 'idle' && active.key !== undefined) {
      this.locateSettleResult = { key: active.key, status: 'settled' };
    }
    this.locateTransaction = { phase: 'idle' };
  }

  private failLocateSettle(
    reason: Extract<LocateSettleResult, { status: 'failed' }>['reason'],
    key = this.locateTransaction.phase === 'idle' ? undefined : this.locateTransaction.key,
  ): void {
    if (key === undefined) return;
    this.locateSettleResult = { key, status: 'failed', reason };
  }

  private recoverInitialLocateFailure(): boolean {
    const navigation = this.initialNavigation;
    if (navigation?.mode !== 'locate') return false;

    this.locateTransaction = { phase: 'idle' };
    this.pendingFlow = { kind: 'none' };
    this.pendingDataGap = null;
    this._effect = NO_EFFECT;
    this.effectQueue = [];
    this.initialNavigation = {
      ...navigation,
      mode: 'resume',
    };

    if (navigation.fallbackSnapshot) {
      const resolution = this.engine.restoreSnapshot(navigation.fallbackSnapshot);
      this.handleRestoreResolution(resolution, navigation.fallbackSnapshot);
    } else if (this.totalCount > 0) {
      this.startInitialBottomSettle();
    } else {
      this.transitionPhase('awaiting-data');
      this.emitIfChanged();
    }
    return true;
  }

  private resolveCurrentLocateMeasurementPolicy() {
    return resolveLocateMeasurementPolicy({
      phase: this.locateTransaction.phase as LocateTransactionPhase,
    });
  }

  private syncFromEngine(intent: ScrollIntent | null): void {
    const engineSnap = this.engine.getSnapshot();

    // Compute render window (intersect with loaded range)
    const result = this.computeRenderWindow(
      engineSnap.windowStart,
      engineSnap.windowEnd,
      this.loadedStart,
      this.loadedEnd,
    );

    // Check for scroll intent from engine
    this.produceCommitPayload(intent, result);
  }

  private resolveStructureScrollIntent(fact: StructureChangeFact): ScrollIntent | null {
    const decision = resolveStructureCompensation({ fact });

    if (decision.kind === 'none') return null;
    return this.buildScrollIntentFromCommand(decision.command, fact.totalHeight);
  }

  private buildScrollIntentFromCommand(
    command: ScrollCommand,
    totalHeight: number,
  ): ScrollIntent {
    return { command, totalHeight };
  }

  private syncUserScrollWindow(
    scrollTop: number,
    viewportHeight: number,
    scrollMargin: number,
    direction: VirtualScrollDirection = 'none',
  ): void {
    const visibleRange = this.engine.updateScrollAnchor(scrollTop, viewportHeight, scrollMargin);

    if (!this.engine.shouldShiftWindowForVisibleRange(visibleRange)) {
      this.syncFromEngine(null);
      return;
    }

    const desiredWindow = this.engine.estimateWindowFromCurrentAnchor(direction);
    const desiredResolution = this.computeRenderWindow(
      desiredWindow.start,
      desiredWindow.end,
      this.loadedStart,
      this.loadedEnd,
    );

    if (this.shouldHoldUserWindowCandidate(desiredResolution, visibleRange, direction)) {
      this.emitIfChanged();
      return;
    }

    this.engine.commitWindow(desiredWindow);
    this.syncFromEngine(null);
  }

  private handleRestoreResolution(
    resolution: RestoreResolution,
    snapshot: ViewSnapshot | null = null,
  ): void {
    if (resolution.kind === 'deferred') {
      debugVirtualScrollCoordinator('restore-deferred', {
        phase: this._phase,
        initialNavigationActive: this.isInitialNavigationActive(),
        anchorTurnKey: resolution.anchorTurnKey,
        anchorGlobalIndex: resolution.anchorGlobalIndex,
        loadedStart: this.loadedStart,
        loadedEnd: this.loadedEnd,
        totalCount: this.totalCount,
      });
      if (!this.isRestoreAnchorInBounds(resolution.anchorGlobalIndex)) {
        this.finishRestoreFallbackToBottom();
        return;
      }

      this.pendingFlow = {
        kind: 'restore-pending',
        snapshot: resolution.snapshot,
        anchorTurnKey: resolution.anchorTurnKey,
        anchorGlobalIndex: resolution.anchorGlobalIndex,
      };
      if (this._phase !== 'awaiting-data') {
        this.transitionPhase('awaiting-data');
      }
      this.emitIfChanged();
      return;
    }

    if (
      this.isInitialNavigationActive() &&
      resolution.kind === 'restored' &&
      snapshot?.position.kind === 'anchor'
    ) {
      this.startInitialRestoreSettle(snapshot);
      return;
    }

    if (resolution.kind === 'bottom' && !resolution.intent) {
      this.finishRestoreFallbackToBottom();
      return;
    }

    this.pendingFlow =
      resolution.kind === 'restored' && snapshot?.position.kind === 'anchor'
        ? {
            kind: 'restore-settle',
            snapshot,
            anchorTurnKey: snapshot.position.turnKey,
            anchorGlobalIndex: snapshot.position.globalIndex,
          }
        : { kind: 'jump-settle' };
    this.transitionPhase('awaiting-position-commit');
    this.syncFromEngine(resolution.intent);
  }

  private startInitialRestoreSettle(snapshot: ViewSnapshot): void {
    if (snapshot.position.kind === 'bottom') {
      this.startScrollToBottomSettle();
      return;
    }
    const anchor = snapshot.position;

    const engineSnapshot = this.engine.getSnapshot();
    const resolution = this.computeRenderWindow(
      engineSnapshot.windowStart,
      engineSnapshot.windowEnd,
      this.loadedStart,
      this.loadedEnd,
    );

    if (resolution.kind === 'gap') {
      this.handleRestoreResolution(
        {
          kind: 'deferred',
          snapshot,
          anchorTurnKey: anchor.turnKey,
          anchorGlobalIndex: anchor.globalIndex,
        },
        snapshot,
      );
      return;
    }

    this.pendingDataGap = null;
    this.pendingFlow = {
      kind: 'restore-settle',
      snapshot,
      anchorTurnKey: anchor.turnKey,
      anchorGlobalIndex: anchor.globalIndex,
    };
    this.lastValidWindow = resolution.window;
    this.lastCommittedRenderWindowStart = resolution.window.start;
    this._effect = {
      kind: 'measure-visible-items',
      id: this.createEffectId(),
      anchorIndex: anchor.globalIndex,
      reason: 'jump-settle',
    };
    this.transitionPhase('awaiting-settle-measure');
    this.emitIfChanged();
  }

  private startInitialBottomSettle(): void {
    this.engine.scrollToBottom();
    const engineSnapshot = this.engine.getSnapshot();
    const resolution = this.computeRenderWindow(
      engineSnapshot.windowStart,
      engineSnapshot.windowEnd,
      this.loadedStart,
      this.loadedEnd,
    );

    this.pendingFlow = { kind: 'jump-settle' };
    if (resolution.kind === 'gap') {
      this.pendingDataGap = {
        requestedWindow: resolution.requestedWindow,
        lastValidWindow: resolution.lastValidWindow,
        intendedScrollTop: this.getIntendedScrollTop(),
      };
      if (this._phase !== 'awaiting-data') {
        this.transitionPhase('awaiting-data');
      }
      this.emitIfChanged();
      return;
    }

    this.pendingDataGap = null;
    this.lastValidWindow = resolution.window;
    this.lastCommittedRenderWindowStart = resolution.window.start;
    this._effect = {
      kind: 'measure-visible-items',
      id: this.createEffectId(),
      anchorIndex: engineSnapshot.windowEnd,
      reason: 'jump-settle',
    };
    this.transitionPhase('awaiting-settle-measure');
    this.emitIfChanged();
  }

  private finishRestoreFallbackToBottom(): void {
    if (this.isInitialNavigationActive()) {
      this.startInitialBottomSettle();
      return;
    }

    this.engine.scrollToBottom();
    this.pendingFlow = { kind: 'none' };
    this.pendingDataGap = null;
    this._effect = NO_EFFECT;
    this.effectQueue = [];
    this.finalizeInitialNavigation();
    if (
      this._phase === 'idle' ||
      this._phase === 'awaiting-data' ||
      this._phase === 'awaiting-position-commit' ||
      this._phase === 'awaiting-settle-measure' ||
      this._phase === 'awaiting-settle-commit'
    ) {
      this.transitionPhase('interactive');
    }
    this.drainPendingInputs({ heightCompensation: false });
    this.emitIfChanged();
  }

  private isRestoreAnchorInBounds(anchorGlobalIndex: number): boolean {
    return anchorGlobalIndex >= 0 && anchorGlobalIndex < this.totalCount;
  }

  /**
   * Try to produce a DomCommitPayload from the engine's pending scroll intent.
   */
  private produceCommitPayload(
    intent: ScrollIntent | null,
    resolution: LoadedWindowResolution,
  ): void {
    if (
      resolution.kind === 'gap' ||
      (resolution.kind === 'partial' && this.shouldFreezePartialWindow())
    ) {
      const requestedWindow =
        resolution.kind === 'partial' ? resolution.requestedWindow : resolution.requestedWindow;
      const initialFallbackWindow =
        resolution.kind === 'gap' && resolution.usesInitialFallback ? resolution.window : null;
      const lastValidWindow = initialFallbackWindow ?? this.lastValidWindow;
      const pendingGap = this.pendingDataGap;
      const enteredNewGap =
        !pendingGap ||
        pendingGap.requestedWindow.start !== requestedWindow.start ||
        pendingGap.requestedWindow.end !== requestedWindow.end ||
        pendingGap.lastValidWindow.start !== lastValidWindow.start ||
        pendingGap.lastValidWindow.end !== lastValidWindow.end;
      if (enteredNewGap) {
        this.pendingDataGap = {
          requestedWindow,
          lastValidWindow,
          intendedScrollTop: this.getIntendedScrollTop(),
        };
      } else {
        this.pendingDataGap = {
          ...pendingGap,
          intendedScrollTop: this.getIntendedScrollTop(),
        };
      }
      if (this.isInitialNavigationActive()) {
        this.transitionPhase('awaiting-data');
        this.emitIfChanged();
        return;
      }
      if (initialFallbackWindow && enteredNewGap) {
        this.lastValidWindow = initialFallbackWindow;
        this.enqueueCommitPayload(this.buildDataGapInitialFallbackPayload(initialFallbackWindow));
        this.lastCommittedRenderWindowStart = initialFallbackWindow.start;
        if (this._phase === 'interactive') {
          this.transitionPhase('awaiting-position-commit');
        }
        this.emitIfChanged();
        return;
      }
      if (
        enteredNewGap &&
        this._phase === 'interactive' &&
        this._effect.kind === 'none' &&
        this.lastValidWindow.end > this.lastValidWindow.start
      ) {
        this.enqueueCommitPayload(this.buildFrozenDataGapPayload(requestedWindow));
      }
      if (this._phase === 'interactive' || this._phase === 'awaiting-position-commit') {
        this.transitionPhase('awaiting-data');
      }
      this.emitIfChanged();
      return;
    }

    const resolvedDataGap = this.pendingDataGap;
    this.pendingDataGap = null;
    const renderWindow = resolution.window;
    this.lastValidWindow = renderWindow;
    if (
      resolvedDataGap &&
      this.resolvingDataGapFromDataChange &&
      !this.isInitialNavigationActive()
    ) {
      this.enqueueCommitPayload(this.buildDataGapReplayPayload(resolvedDataGap, renderWindow));
      this.lastCommittedRenderWindowStart = renderWindow.start;

      if (this._phase === 'awaiting-data' || this._phase === 'interactive') {
        this.transitionPhase('awaiting-position-commit');
      }
    } else if (intent) {
      this.enqueueCommitPayload(this.buildCommitPayload(intent, renderWindow));
      this.lastCommittedRenderWindowStart = renderWindow.start;

      // If we were awaiting data and now have a valid window, transition
      if (this._phase === 'awaiting-data') {
        this.transitionPhase('awaiting-position-commit');
      }
    } else {
      // No scroll intent — produce transform-sync payload when render window shifted
      // (e.g. user-scroll triggered a lazy window shift without a scroll command)
      if (
        !this.isInitialNavigationActive() &&
        renderWindow.start !== this.lastCommittedRenderWindowStart
      ) {
        this.enqueueCommitPayload(
          buildWindowShiftPayload({
            renderWindow,
            computeOffsetTop: windowStart => this.engine.computeOffsetTop(windowStart),
          }),
        );
        this.lastCommittedRenderWindowStart = renderWindow.start;
      }

      if (this._phase === 'awaiting-data') {
        this.transitionPhase(
          this._effect.kind !== 'none' ? 'awaiting-position-commit' : 'interactive',
        );
      }
    }

    this.emitIfChanged();
  }

  /**
   * Compute the final render window by intersecting the engine's raw window
   * with the loaded data range.
   */
  private computeRenderWindow(
    rawStart: number,
    rawEnd: number,
    loadedStart: number,
    loadedEnd: number,
  ): LoadedWindowResolution {
    const availability = resolveWindowAvailability({
      desiredWindow: { start: rawStart, end: rawEnd },
      loadedRange: { start: loadedStart, end: loadedEnd },
      committedWindow:
        this.lastValidWindow.end > this.lastValidWindow.start ? this.lastValidWindow : null,
      totalCount: Math.max(this.totalCount, rawEnd, loadedEnd),
    });

    if (availability.kind === 'gap') {
      const fallbackWindow = availability.fallbackWindow ?? this.lastValidWindow;
      return {
        kind: 'gap',
        requestedWindow: availability.rangeRequest,
        lastValidWindow: fallbackWindow,
        window: fallbackWindow,
        usesInitialFallback:
          availability.fallbackWindow !== null &&
          this.lastValidWindow.end <= this.lastValidWindow.start,
      };
    }

    if (availability.kind === 'partial') {
      return {
        kind: 'partial',
        requestedWindow: availability.desiredWindow,
        window: availability.renderWindow,
      };
    }

    return { kind: 'covered', window: availability.renderWindow };
  }

  private shouldFreezePartialWindow(): boolean {
    if (this.pendingFlow.kind !== 'none') return false;
    if (this.engine.isPinnedToBottom()) return false;
    return this._phase === 'interactive' || this._phase === 'awaiting-data';
  }

  private shouldHoldUserWindowCandidate(
    resolution: LoadedWindowResolution,
    visibleRange: RenderWindow,
    direction: VirtualScrollDirection,
  ): boolean {
    if (resolution.kind !== 'covered') return false;
    if (this.pendingFlow.kind !== 'none') return false;
    if (this._effect.kind !== 'none') return false;
    if (this._phase !== 'interactive' && this._phase !== 'awaiting-data') return false;
    if (this.pendingDataGap) return false;

    const decision = resolveWindowCommit({
      committedWindow: this.lastValidWindow,
      visibleRange,
      direction,
      reason: 'user-scroll',
    });

    return decision.kind === 'hold';
  }

  private buildFrozenDataGapPayload(requestedWindow: RenderWindow): DomCommitPayload {
    const renderWindow = this.lastValidWindow;
    const offsetTop = this.engine.computeOffsetTop(renderWindow.start);
    const requestedBeforeLoaded = requestedWindow.start < renderWindow.start;
    const scrollTop = requestedBeforeLoaded
      ? this.engine.computeOffsetTop(renderWindow.start)
      : Math.max(0, this.engine.computeOffsetTop(renderWindow.end) - this.engine.getViewportHeight());

    return {
      kind: 'scroll',
      scrollTop,
      offsetTop,
      guardFrames: 2,
      reason: 'data-gap-freeze',
    };
  }

  private buildDataGapReplayPayload(
    gap: PendingDataGap,
    renderWindow: RenderWindow,
  ): DomCommitPayload {
    return {
      kind: 'scroll',
      scrollTop: Math.max(0, gap.intendedScrollTop),
      offsetTop: this.engine.computeOffsetTop(renderWindow.start),
      guardFrames: 1,
      reason: 'data-gap-replay',
    };
  }

  private buildDataGapInitialFallbackPayload(renderWindow: RenderWindow): DomCommitPayload {
    return {
      kind: 'scroll',
      scrollTop: this.engine.computeOffsetTop(renderWindow.start),
      offsetTop: this.engine.computeOffsetTop(renderWindow.start),
      guardFrames: 1,
      reason: 'data-gap-initial-fallback',
    };
  }

  private getIntendedScrollTop(): number {
    if (this.latestUserScrollTop !== null) return this.latestUserScrollTop;

    const anchor = this.engine.getAnchor();
    if (anchor.type === 'bottom') {
      return Math.max(
        0,
        this.engine.getTotalHeight() +
          this.engine.getTrailingHeight() -
          this.engine.getViewportHeight(),
      );
    }
    return Math.max(0, this.engine.computeOffsetTop(anchor.index) + anchor.offset);
  }

  /**
   * Build a DomCommitPayload from an engine ScrollIntent.
   */
  private buildCommitPayload(intent: ScrollIntent, renderWindow: RenderWindow): DomCommitPayload {
    return buildDomCommitPayload({
      intent,
      renderWindow,
      computeOffsetTop: windowStart => this.engine.computeOffsetTop(windowStart),
    });
  }

  /**
   * Enqueue a dom-commit effect. window-shift payloads are idempotent — only
   * the final offsetTop matters — so adjacent pending window-shifts are merged
   * into the latest one. Never merge across scroll commits; their relative order
   * must be preserved because scroll compensation depends on prior DOM state.
   */
  private enqueueCommitPayload(payload: DomCommitPayload): void {
    const nextQueue = enqueueCoordinatorEffect({
      activeEffect: this._effect,
      queuedEffects: this.effectQueue,
      payload,
      createEffectId: this.createEffectId,
    });
    this._effect = nextQueue.activeEffect;
    this.effectQueue = nextQueue.queuedEffects;
  }

  private resetPendingCommitState(): void {
    this._effect = NO_EFFECT;
    this.effectQueue = [];
    this.pendingFlow = { kind: 'none' };
    this.pendingViewportMetrics = null;
    this.pendingDataGap = null;
    this.locateTransaction = { phase: 'idle' };
    this.lastCommittedRenderWindowStart = 0;
  }

  private drainPendingInputs(options?: PendingDrainOptions): void {
    while (this.canDrainNextPendingInput()) {
      const decision = resolveNextPendingInput(
        {
          viewData: this.pendingViewDataChange,
          viewportMetrics: this.pendingViewportMetrics,
          heightEntries: this.pendingHeightEntries,
          trailingHeight: this.pendingTrailingHeight,
        },
        {
          phase: this._phase,
          hasEffect: this._effect.kind !== 'none',
          flowKind: this.pendingFlow.kind,
          heightCompensationOverride: options?.heightCompensation,
        },
      );

      if (decision.kind === 'none') return;

      switch (decision.kind) {
        case 'view-data':
          this.pendingViewDataChange = null;
          this.applyViewDataChange(decision.value);
          break;
        case 'viewport-metrics':
          this.pendingViewportMetrics = null;
          if (this.isInitialNavigationActive()) {
            this.applyViewportFacts(decision.value);
          } else {
            this.applyViewportMetricsChange(decision.value);
          }
          break;
        case 'height-entries':
          this.pendingHeightEntries = [];
          this.applyHeightEntries(
            decision.value,
            this.shouldCompensateHeightChanges(decision.compensate),
          );
          break;
        case 'trailing-height':
          this.pendingTrailingHeight = null;
          this.applyTrailingHeight(decision.value);
          break;
      }
    }
  }

  private canDrainNextPendingInput(): boolean {
    return this._phase === 'interactive' && this._effect.kind === 'none';
  }

  private applyHeightEntries(entries: HeightEntry[], compensate: boolean): void {
    const { current, stale } = this.partitionHeightEntriesByMeasurementEpoch(entries);
    if (stale.length > 0) {
      this.engine.setItemHeights(stale, {
        compensate: false,
      });
    }

    const intent = current.length > 0 ? this.engine.setItemHeights(current, {
      compensate: compensate && this.resolveCurrentLocateMeasurementPolicy().compensateHeightChanges,
    }) : null;
    if (current.length > 0) {
    }
    this.syncFromEngine(intent);
  }

  private applyInitialNavigationLayoutFacts(entries: HeightEntry[]): void {
    if (this.pendingViewDataChange) {
      const viewData = this.pendingViewDataChange;
      this.pendingViewDataChange = null;
      this.totalCount = viewData.totalCount;
      this.loadedStart = viewData.loadedStart;
      this.loadedEnd = viewData.loadedEnd;
      this.engine.setItems(
        viewData.totalCount,
        viewData.keys,
        viewData.loadedStart,
        viewData.loadedEnd,
      );
    }
    if (this.pendingViewportMetrics) {
      const viewport = this.pendingViewportMetrics;
      this.pendingViewportMetrics = null;
      this.engine.setViewport(
        viewport.viewportHeight,
        viewport.scrollMargin,
        viewport.bottomMargin,
      );
    }
    if (this.pendingTrailingHeight !== null) {
      const trailingHeight = this.pendingTrailingHeight;
      this.pendingTrailingHeight = null;
      this.engine.setTrailingHeight(trailingHeight);
    }

    const measuredEntries = [...this.pendingHeightEntries, ...entries];
    this.pendingHeightEntries = [];
    this.engine.setItemHeights(measuredEntries, { compensate: false });
  }

  private partitionHeightEntriesByMeasurementEpoch(entries: HeightEntry[]): {
    current: HeightEntry[];
    stale: HeightEntry[];
  } {
    const current: HeightEntry[] = [];
    const stale: HeightEntry[] = [];
    for (const entry of entries) {
      if (
        entry.measurementEpoch !== undefined &&
        entry.measurementEpoch < this.measurementEpoch
      ) {
        stale.push(entry);
      } else {
        current.push(entry);
      }
    }
    return { current, stale };
  }

  private applyTrailingHeight(height: number): void {
    const intent = this.engine.setTrailingHeight(height);
    this.syncFromEngine(this.suppressInitialNavigationIntent(intent));
  }

  private buildSnapshot(): CoordinatorSnapshot {
    const restorePendingRange =
      this.pendingFlow.kind === 'restore-pending'
        ? {
            start: Math.max(0, this.pendingFlow.anchorGlobalIndex - VIRTUAL_WINDOW_CONFIG.prefetchUp),
            end: Math.min(
              this.totalCount,
              this.pendingFlow.anchorGlobalIndex + VIRTUAL_WINDOW_CONFIG.prefetchDown + 1,
            ),
            reason: 'gap' as const,
            anchorKey: this.pendingFlow.anchorTurnKey,
          }
        : null;

    const tailDataCovered = this.totalCount === 0 || this.loadedEnd >= this.totalCount;
    const geometryAtBottom =
      this.latestDomMetrics.scrollHeight -
        this.latestDomMetrics.clientHeight -
        this.latestDomMetrics.scrollTop <=
      2;
    const isAtRealBottom = tailDataCovered && geometryAtBottom;
    return {
      renderWindow: this.lastValidWindow,
      phase: this._phase,
      effect: this._effect,
      totalHeight: this.engine.getTotalHeight(),
      rangeRequest: this.locateTransaction.phase === 'awaiting-data'
        ? {
            start: this.locateTransaction.requestedWindow.start,
            end: this.locateTransaction.requestedWindow.end,
            reason: 'gap',
          }
        : this.pendingDataGap
        ? {
            start: this.pendingDataGap.requestedWindow.start,
            end: this.pendingDataGap.requestedWindow.end,
            reason: 'gap',
          }
        : restorePendingRange,
      locateSettleResult: this.locateSettleResult,
      measurementEpoch: this.measurementEpoch,
      initialNavigationActive: this.isInitialNavigationActive(),
      viewportState: {
        phase: this.isInitialNavigationActive() ? 'restoring' : 'interactive',
        positionMode: this.engine.isPinnedToBottom() ? 'bottom' : 'anchor',
        tailDataCovered,
        geometryAtBottom,
        isAtRealBottom,
        canScrollToBottom: !this.isInitialNavigationActive() && !isAtRealBottom,
      },
    };
  }

  private emitIfChanged(): void {
    const next = this.buildSnapshot();
    const prev = this._snapshotRef;

    const sameRangeRequest =
      prev.rangeRequest === next.rangeRequest ||
      (!!prev.rangeRequest &&
        !!next.rangeRequest &&
        prev.rangeRequest.start === next.rangeRequest.start &&
        prev.rangeRequest.end === next.rangeRequest.end &&
        prev.rangeRequest.reason === next.rangeRequest.reason &&
        prev.rangeRequest.anchorKey === next.rangeRequest.anchorKey);
    const sameLocateSettleResult =
      prev.locateSettleResult === next.locateSettleResult ||
      (!!prev.locateSettleResult &&
        !!next.locateSettleResult &&
        prev.locateSettleResult.key === next.locateSettleResult.key &&
        prev.locateSettleResult.status === next.locateSettleResult.status &&
        (prev.locateSettleResult.status === 'settled'
          ? next.locateSettleResult.status === 'settled'
          : next.locateSettleResult.status === 'failed' &&
            prev.locateSettleResult.reason === next.locateSettleResult.reason));
    if (
      prev.renderWindow.start === next.renderWindow.start &&
      prev.renderWindow.end === next.renderWindow.end &&
      prev.phase === next.phase &&
      prev.effect === next.effect &&
      prev.totalHeight === next.totalHeight &&
      prev.measurementEpoch === next.measurementEpoch &&
      prev.initialNavigationActive === next.initialNavigationActive &&
      prev.viewportState.phase === next.viewportState.phase &&
      prev.viewportState.positionMode === next.viewportState.positionMode &&
      prev.viewportState.tailDataCovered === next.viewportState.tailDataCovered &&
      prev.viewportState.geometryAtBottom === next.viewportState.geometryAtBottom &&
      prev.viewportState.isAtRealBottom === next.viewportState.isAtRealBottom &&
      prev.viewportState.canScrollToBottom === next.viewportState.canScrollToBottom &&
      sameRangeRequest &&
      sameLocateSettleResult
    ) {
      return;
    }

    this._snapshotRef = next;
    this.notify();
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}
