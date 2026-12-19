import type { FeedScrollIntentSource } from '@/components/FeedScroll/feedScrollIntent';
import type { ViewSnapshot } from './engine/VirtualWindowEngine';
import type { VirtualScrollDirection } from './engine/virtualWindowCore';

// --- Coordinator Phase ---

export type CoordinatorPhase =
  | 'idle'
  | 'awaiting-data'
  | 'awaiting-position-commit'
  | 'awaiting-settle-measure'
  | 'awaiting-settle-commit'
  | 'interactive';

export type PendingFlow =
  | { kind: 'none' }
  | { kind: 'jump-settle' }
  | { kind: 'locate-settle' }
  | { kind: 'layout-reconcile' }
  | {
      kind: 'restore-pending';
      snapshot: ViewSnapshot;
      anchorTurnKey: string;
      anchorGlobalIndex: number;
    }
  | {
      kind: 'restore-settle';
      snapshot: ViewSnapshot;
      anchorTurnKey: string;
      anchorGlobalIndex: number;
    };

// --- Render Window ---

export interface RenderWindow {
  start: number;
  end: number;
}

export type VirtualRangeRequestReason = 'gap' | 'prefetch-before' | 'prefetch-after';

export interface VirtualRangeRequest {
  start: number;
  end: number;
  reason: VirtualRangeRequestReason;
  anchorKey?: string;
}

export type VirtualRangeRequestResult =
  | { status: 'covered' }
  | { status: 'not-covered'; reason: string }
  | { status: 'aborted' }
  | { status: 'failed'; error?: unknown };

export type LocateSettleResult =
  | { key: number; status: 'settled' }
  | {
      key: number;
      status: 'failed';
      reason: 'cancelled' | 'commit-failed' | 'settle-failed' | 'target-unavailable';
    };

export type UserScrollIntentSource = FeedScrollIntentSource;

export interface InitialNavigationIntent {
  viewKey: string;
  mode: 'locate' | 'resume';
}

export interface InitialNavigationTransaction {
  token: string;
  mode: InitialNavigationIntent['mode'];
}

// --- Viewport Transactions ---

export type ViewportTransaction =
  | SwitchViewTransaction
  | UserScrollTransaction
  | UserScrollIntentTransaction
  | RequestScrollToBottomTransaction
  | RequestLocateIndexTransaction
  | RequestOccurrenceCorrectionTransaction
  | CurrentViewDataChangedTransaction
  | ViewportMetricsChangedTransaction
  | ItemHeightsMeasuredTransaction
  | SetTrailingHeightTransaction
  | SettleMeasuredTransaction
  | RangeRequestCompletedTransaction
  | CommitAppliedTransaction
  | CommitFailedTransaction
  | SettleFailedTransaction;

export interface SwitchViewTransaction {
  type: 'switch-view';
  initialNavigation?: InitialNavigationTransaction;
  snapshot: ViewSnapshot | null;
  totalCount: number;
  keys: string[];
  loadedStart: number;
  loadedEnd: number;
  viewportHeight: number;
  scrollMargin: number;
  bottomMargin: number;
  trailingHeight?: number;
}

export interface UserScrollTransaction {
  type: 'user-scroll';
  scrollTop: number;
  scrollHeight?: number;
  clientHeight?: number;
  viewportHeight: number;
  scrollMargin: number;
  direction?: VirtualScrollDirection;
}

export interface UserScrollIntentTransaction {
  type: 'user-scroll-intent';
  scrollTop: number;
  viewportHeight: number;
  scrollMargin: number;
  direction?: VirtualScrollDirection;
  source: UserScrollIntentSource;
}

export interface RequestScrollToBottomTransaction {
  type: 'request-scroll-to-bottom';
}

export interface RequestLocateIndexTransaction {
  type: 'request-locate-index';
  key?: number;
  index: number;
  offset?: number;
}

export interface RequestOccurrenceCorrectionTransaction {
  type: 'request-occurrence-correction';
  scrollTop: number;
}

export interface CurrentViewDataChangedTransaction {
  type: 'current-view-data-changed';
  totalCount: number;
  loadedStart: number;
  loadedEnd: number;
  keys: string[];
}

export interface ViewportMetricsChangedTransaction {
  type: 'viewport-metrics-changed';
  scrollTop: number;
  viewportHeight: number;
  scrollMargin: number;
  bottomMargin: number;
}

export interface ItemHeightsMeasuredTransaction {
  type: 'item-heights-measured';
  entries: Array<{ key: string; height: number; measurementEpoch?: number }>;
}

export interface SetTrailingHeightTransaction {
  type: 'set-trailing-height';
  height: number;
}

export interface SettleMeasuredTransaction {
  type: 'settle-measured';
  effectId: number;
  entries: Array<{ key: string; height: number; measurementEpoch?: number }>;
}

export interface RangeRequestCompletedTransaction {
  type: 'range-request-completed';
  request: VirtualRangeRequest;
  result: VirtualRangeRequestResult;
}

export interface CommitAppliedTransaction {
  type: 'commit-applied';
  effectId: number;
  scrollTop: number;
  viewportHeight: number;
  scrollMargin: number;
  scrollHeight: number;
  clientHeight: number;
}

export interface CommitFailedTransaction {
  type: 'commit-failed';
  effectId: number;
}

export interface SettleFailedTransaction {
  type: 'settle-failed';
  effectId: number;
}

// --- DOM Commit Payload ---

export interface ScrollDomCommitPayload {
  kind: 'scroll';
  /** Absolute scrollTop to set (mutually exclusive with deltaScrollTop) */
  scrollTop?: number;
  /** Delta to add to current scrollTop (mutually exclusive with scrollTop) */
  deltaScrollTop?: number;
  /** Pixel offset for content wrapper transform translate3d Y */
  offsetTop: number;
  /** Number of animation frames to guard programmatic scroll */
  guardFrames: number;
  /** Reason for the scroll command */
  reason: string;
}

export interface WindowShiftDomCommitPayload {
  kind: 'window-shift';
  /** Pixel offset for content wrapper transform translate3d Y */
  offsetTop: number;
}

export type DomCommitPayload = ScrollDomCommitPayload | WindowShiftDomCommitPayload;

export type CoordinatorEffect =
  | { kind: 'none' }
  | { kind: 'dom-commit'; id: number; payload: DomCommitPayload }
  | {
      kind: 'measure-visible-items';
      id: number;
      anchorIndex: number;
      reason: 'jump-settle' | 'locate-premeasure' | 'locate-settle' | 'layout-reconcile';
    };

// --- Coordinator Snapshot (for useSyncExternalStore) ---

export interface CoordinatorSnapshot {
  renderWindow: RenderWindow;
  phase: CoordinatorPhase;
  effect: CoordinatorEffect;
  /** Engine's total content height — used for spacer sync outside commit cycles */
  totalHeight: number;
  /** Data range required by the current virtual window when loaded data is sparse. */
  rangeRequest: VirtualRangeRequest | null;
  /**
   * One-shot locate lifecycle signal. Generic VirtualScroll owns the settle
   * timing; hosts decide what a completed or cancelled locate means.
  */
  locateSettleResult: LocateSettleResult | null;
  /** Epoch assigned to item DOM measurements for stale-measurement filtering. */
  measurementEpoch: number;
  /** Whether initial navigation still owns scroll writes for this view. */
  initialNavigationActive: boolean;
  viewportState: ViewportPublicState;
}

export interface ViewportPublicState {
  phase: 'restoring' | 'interactive';
  positionMode: 'anchor' | 'bottom';
  tailDataCovered: boolean;
  geometryAtBottom: boolean;
  isAtRealBottom: boolean;
  canScrollToBottom: boolean;
}
