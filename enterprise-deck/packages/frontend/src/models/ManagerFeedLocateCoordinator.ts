import type { ChatTurnData } from '@verdent/shared';
import { runInAction } from 'mobx';
import { ipcService } from '../services/IPCService';
import {
  ManagerCurrentViewLoadOwner,
  type ManagerCurrentViewLoadOwnerToken,
} from './ManagerCurrentViewLoadOwner';
import { resolveManagerFeedLocateIndex } from './managerFeedLocateWindow';
import {
  applyViewHistorySnapshot,
  createViewSliceBoundary,
  type ViewHistoryState,
  type ViewSliceMode,
  type ViewSliceRequestBoundary,
} from './managerHistoryWindowUtils';
import type { SessionModel } from './SessionModel';
import { topicStore } from './TopicStore';
import { projectVisibleWindow, type VisibleTurnWindow } from './visibleTurnWindow';

const MANAGER_VISIBLE_RANGE_FETCH_MAX_ROUNDS = 8;
const MANAGER_VISIBLE_RANGE_FETCH_EDGE_MIN_LIMIT = 50;
const MANAGER_VISIBLE_RANGE_FETCH_REPLACE_MIN_LIMIT = 60;
const MANAGER_VISIBLE_RANGE_FETCH_REPLACE_LIMIT = 200;

type CurrentViewSliceFetchPlan =
  | { mode: 'prepend'; limit: number }
  | { mode: 'append'; limit: number }
  | { mode: 'replace'; globalIndex: number; limit: number };

interface CurrentViewAroundMessageSnapshot {
  anchorIndex: number;
  visibleWindow: VisibleTurnWindow;
}

export type ManagerFeedLocateTransactionPhase =
  | 'requested'
  | 'window-committed'
  | 'completed'
  | 'failed';
export type ManagerFeedLocateFailureReason =
  | 'target-not-loaded'
  | 'target-not-rendered'
  | 'search-range-not-rendered'
  | 'target-not-visible'
  | 'superseded';

export type ManagerFeedLocateSurface = 'main' | 'embedded';
export type ManagerFeedLocateSurfaceHint =
  | 'turn'
  | 'user-bubble'
  | 'assistant-block'
  | 'task-card';
export type ManagerFeedLocateHistoryStrategy = 'current-or-around' | 'around-message';

export interface ManagerFeedLocateTransactionHighlight {
  source: 'route' | 'reply' | 'search';
  surfaceHint?: ManagerFeedLocateSurfaceHint;
  assistantMessageId?: string;
  surfaceMessageId?: number;
}

export interface ManagerFeedLocateTransactionSearchMatch {
  messageId: number;
  role: 'user' | 'assistant';
  query: string;
  occurrenceIndex: number;
}

interface ManagerFeedLocateTransactionBase {
  key: number;
  surface: ManagerFeedLocateSurface;
  sessionId: string;
  channelId: string | null;
  targetMessageId: number;
  surfaceHint?: ManagerFeedLocateSurfaceHint;
  historyStrategy?: ManagerFeedLocateHistoryStrategy;
  highlight?: ManagerFeedLocateTransactionHighlight;
  searchMatch?: ManagerFeedLocateTransactionSearchMatch;
  afterLocate?: () => void;
  onComplete?: (result: { key: number; status: 'completed' }) => void;
  onFailed?: (result: {
    key: number;
    status: 'failed';
    reason: ManagerFeedLocateFailureReason;
  }) => void;
}

export interface ManagerFeedLocateTransaction extends ManagerFeedLocateTransactionBase {
  index: number | null;
  phase: ManagerFeedLocateTransactionPhase;
}

export interface ManagerFeedLocateTransactionInput extends ManagerFeedLocateTransactionBase {}

export type ViewSliceFetchResult =
  | { status: 'covered' }
  | { status: 'not-covered'; reason: string }
  | { status: 'aborted' }
  | { status: 'failed'; error?: unknown };

export interface ViewSliceFetchOptions {
  owner?: { kind: 'locate'; key: number };
  allowLocateOwner?: boolean;
  anchorMessageId?: number | null;
}

export interface ManagerFeedLocateCoordinatorHost {
  getFeedLocateTransaction(): ManagerFeedLocateTransaction | null;
  setFeedLocateTransaction(transaction: ManagerFeedLocateTransaction | null): void;
  createFeedLocateTransactionKey(): number;
  getActiveMainLocateContext(): { sessionId: string | undefined; channelId: string | null };
  getEmbeddedLocateSession(): SessionModel | undefined;
  getGatewaySourceSession(): SessionModel | undefined;
  getSelectedGatewayChannelId(): string | null;
  getSelectedChannelIndependentSession(): SessionModel | undefined;
  getCurrentViewVisibleWindow(): VisibleTurnWindow;
  getCurrentViewHistoryState(channelId: string | null): ViewHistoryState | undefined;
  setCurrentViewHistoryState(channelId: string | null, state: ViewHistoryState): void;
  setCurrentViewLoading(channelId: string | null, isLoading: boolean): void;
  shouldHideCurrentViewTurn(turn: ChatTurnData): boolean;
  projectMainChatTurnsFromState(
    state: ViewHistoryState,
    session: SessionModel,
  ): ChatTurnData[];
  getMainHistorySessionId(): string | null;
  incrementMainHistoryLoadGeneration(): number;
  getMainHistoryLoadGeneration(): number;
  abortPendingCurrentViewFetch(): void;
  beginPendingCurrentViewFetch(controller: AbortController): void;
  isPendingCurrentViewFetch(controller: AbortController): boolean;
  clearPendingCurrentViewFetch(controller: AbortController): void;
}

interface LoadHistoryAroundCurrentViewMessageOptions {
  locateTransaction?: ManagerFeedLocateTransactionInput;
}

export function planCurrentViewSliceFetch(
  currentVisibleWindow: Pick<VisibleTurnWindow, 'loadedStartIndex' | 'loadedEndIndex'>,
  clampedFrom: number,
  clampedTo: number,
): CurrentViewSliceFetchPlan {
  const windowSize = clampedTo - clampedFrom;
  const isDisjointJump =
    clampedFrom > currentVisibleWindow.loadedEndIndex ||
    clampedTo < currentVisibleWindow.loadedStartIndex;

  if (isDisjointJump) {
    return {
      mode: 'replace',
      globalIndex: Math.floor((clampedFrom + clampedTo) / 2),
      limit: Math.min(
        MANAGER_VISIBLE_RANGE_FETCH_REPLACE_LIMIT,
        Math.max(MANAGER_VISIBLE_RANGE_FETCH_REPLACE_MIN_LIMIT, windowSize * 2),
      ),
    };
  }

  const visibleMissingBefore = Math.max(0, currentVisibleWindow.loadedStartIndex - clampedFrom);
  if (visibleMissingBefore > 0) {
    return {
      mode: 'prepend',
      limit: Math.max(MANAGER_VISIBLE_RANGE_FETCH_EDGE_MIN_LIMIT, visibleMissingBefore * 2),
    };
  }

  const visibleMissingAfter = Math.max(0, clampedTo - currentVisibleWindow.loadedEndIndex);
  if (visibleMissingAfter > 0) {
    return {
      mode: 'append',
      limit: Math.max(MANAGER_VISIBLE_RANGE_FETCH_EDGE_MIN_LIMIT, visibleMissingAfter * 2),
    };
  }

  return {
    mode: 'replace',
    globalIndex: Math.floor((clampedFrom + clampedTo) / 2),
    limit: Math.max(MANAGER_VISIBLE_RANGE_FETCH_REPLACE_MIN_LIMIT, windowSize),
  };
}

export class ManagerFeedLocateCoordinator {
  private activeResolutionKey: number | null = null;
  private activeResolutionPromise: Promise<void> | null = null;
  private readonly currentViewLoadOwner = new ManagerCurrentViewLoadOwner();

  constructor(private readonly host: ManagerFeedLocateCoordinatorHost) {}

  startTransaction(
    input: Omit<ManagerFeedLocateTransactionInput, 'key'>,
  ): ManagerFeedLocateTransaction {
    const previous = this.host.getFeedLocateTransaction();
    if (previous) {
      previous.onFailed?.({
        key: previous.key,
        status: 'failed',
        reason: 'superseded',
      });
    }
    const transaction: ManagerFeedLocateTransaction = {
      key: this.host.createFeedLocateTransactionKey(),
      ...input,
      index: null,
      phase: 'requested',
    };
    this.claimLocateOwner(transaction);
    this.host.setFeedLocateTransaction(transaction);
    return transaction;
  }

  commitTransaction(input: ManagerFeedLocateTransactionInput & { index: number }): ManagerFeedLocateTransaction {
    const transaction: ManagerFeedLocateTransaction = {
      ...input,
      phase: 'window-committed',
    };
    this.host.setFeedLocateTransaction(transaction);
    return transaction;
  }

  completeTransaction(key: number): void {
    const transaction = this.host.getFeedLocateTransaction();
    if (transaction?.key !== key) return;
    this.host.setFeedLocateTransaction(null);
    transaction.onComplete?.({ key, status: 'completed' });
    transaction.afterLocate?.();
  }

  failTransaction(
    key: number,
    reason: ManagerFeedLocateFailureReason = 'target-not-loaded',
  ): void {
    const transaction = this.host.getFeedLocateTransaction();
    if (transaction?.key !== key) return;
    this.host.setFeedLocateTransaction(null);
    this.currentViewLoadOwner.releaseLocate(key);
    transaction.onFailed?.({ key, status: 'failed', reason });
  }

  releaseCurrentViewLocateOwner(): void {
    this.currentViewLoadOwner.releaseLocate();
  }

  resolveRequestedMainTransaction(
    key: number,
    context?: { sessionId: string; channelId: string | null },
  ): Promise<void> {
    if (!this.canResolveMainTransaction(key, context)) {
      return Promise.resolve();
    }
    return this.runResolution(key, () =>
      this.resolveRequestedMainTransactionOnce(key, context),
    );
  }

  resolveRequestedEmbeddedTransaction(key: number): Promise<void> {
    if (!this.canResolveEmbeddedTransaction(key)) {
      return Promise.resolve();
    }
    return this.runResolution(key, () => this.resolveRequestedEmbeddedTransactionOnce(key));
  }

  async fetchCurrentViewSlice(
    from: number,
    to: number,
    options?: ViewSliceFetchOptions,
  ): Promise<ViewSliceFetchResult> {
    const owner = this.resolveFetchOwner(options);
    if (!owner) return { status: 'aborted' };
    if (options?.anchorMessageId != null) {
      const snapshot = await this.loadHistoryAroundCurrentViewMessage(options.anchorMessageId);
      return snapshot
        ? { status: 'covered' }
        : { status: 'not-covered', reason: 'anchor-not-found' };
    }
    const channelId = this.host.getSelectedGatewayChannelId();

    if (channelId) {
      const independentSession = this.host.getSelectedChannelIndependentSession();
      if (independentSession) {
        await independentSession.fetchSlice(from, to);
        return { status: 'covered' };
      }
    }

    const session = this.host.getGatewaySourceSession();
    if (!session) return { status: 'not-covered', reason: 'missing-session' };

    const requestSessionId = session.id;
    if (!channelId && this.host.getMainHistorySessionId() !== requestSessionId) {
      return { status: 'not-covered', reason: 'main-history-owner-mismatch' };
    }

    const state = this.host.getCurrentViewHistoryState(channelId);
    if (!state || state.totalTurnCount === 0) {
      return { status: 'not-covered', reason: 'empty-state' };
    }

    const visibleWindow = this.getVisibleWindow(state);
    const clampedFrom = Math.max(0, from);
    const clampedTo = Math.min(to, visibleWindow.totalTurnCount);
    if (clampedFrom >= clampedTo) return { status: 'covered' };

    if (
      clampedFrom >= visibleWindow.loadedStartIndex &&
      clampedTo <= visibleWindow.loadedEndIndex
    ) {
      return { status: 'covered' };
    }

    const abortController = new AbortController();
    this.host.beginPendingCurrentViewFetch(abortController);
    this.host.setCurrentViewLoading(channelId, true);

    try {
      const filterOptions = channelId ? { channelId } : { excludeChannels: true as const };

      for (let round = 0; round < MANAGER_VISIBLE_RANGE_FETCH_MAX_ROUNDS; round++) {
        const currentState = this.host.getCurrentViewHistoryState(channelId);
        if (!currentState) return { status: 'not-covered', reason: 'state-disposed' };
        if (!channelId && this.host.getMainHistorySessionId() !== requestSessionId) {
          return { status: 'aborted' };
        }
        if (this.host.getGatewaySourceSession()?.id !== requestSessionId) {
          return { status: 'aborted' };
        }

        const currentVisibleWindow = this.getVisibleWindow(currentState);
        if (
          clampedFrom >= currentVisibleWindow.loadedStartIndex &&
          clampedTo <= currentVisibleWindow.loadedEndIndex
        ) {
          return { status: 'covered' };
        }

        const rawLoadedStart = currentState.loadedStartIndex;
        const rawLoadedEnd = rawLoadedStart + currentState.turns.length;
        const fetchPlan = planCurrentViewSliceFetch(currentVisibleWindow, clampedFrom, clampedTo);

        if (fetchPlan.mode === 'replace') {
          const boundary = createViewSliceBoundary(currentState);
          const snapshot = await ipcService.sessions.getHistoryWindow(session.id, {
            cursor: { type: 'offset', globalIndex: fetchPlan.globalIndex },
            limit: fetchPlan.limit,
            ...filterOptions,
          });
          if (!this.isCurrentViewLoadOwner(owner)) return { status: 'aborted' };
          if (abortController.signal.aborted) return { status: 'aborted' };
          if (!this.applyCurrentViewSliceSnapshot(channelId, snapshot, 'replace', boundary)) {
            return { status: 'not-covered', reason: 'replace-boundary-mismatch' };
          }
        } else if (fetchPlan.mode === 'prepend') {
          const oldestTurn = currentState.turns[0];
          if (!oldestTurn?.userMessageId || !currentState.hasMore) {
            return { status: 'not-covered', reason: 'no-before-boundary' };
          }
          const boundary = createViewSliceBoundary(currentState);
          const snapshot = await ipcService.sessions.getHistoryWindow(session.id, {
            cursor: { type: 'before', userMessageId: oldestTurn.userMessageId },
            limit: fetchPlan.limit,
            ...filterOptions,
          });
          if (!this.isCurrentViewLoadOwner(owner)) return { status: 'aborted' };
          if (abortController.signal.aborted) return { status: 'aborted' };
          if (!this.applyCurrentViewSliceSnapshot(channelId, snapshot, 'prepend', boundary)) {
            return { status: 'not-covered', reason: 'prepend-boundary-mismatch' };
          }
        } else {
          const newestTurn = currentState.turns[currentState.turns.length - 1];
          if (
            !newestTurn?.userMessageId ||
            !currentState.hasMoreAfter ||
            rawLoadedEnd >= currentState.totalTurnCount
          ) {
            return { status: 'not-covered', reason: 'no-after-boundary' };
          }
          const boundary = createViewSliceBoundary(currentState);
          const snapshot = await ipcService.sessions.getHistoryWindow(session.id, {
            cursor: { type: 'after', userMessageId: newestTurn.userMessageId },
            limit: fetchPlan.limit,
            ...filterOptions,
          });
          if (!this.isCurrentViewLoadOwner(owner)) return { status: 'aborted' };
          if (abortController.signal.aborted) return { status: 'aborted' };
          if (!this.applyCurrentViewSliceSnapshot(channelId, snapshot, 'append', boundary)) {
            return { status: 'not-covered', reason: 'append-boundary-mismatch' };
          }
        }
      }
      return { status: 'not-covered', reason: 'max-rounds-exceeded' };
    } catch (error) {
      if (abortController.signal.aborted) return { status: 'aborted' };
      return { status: 'failed', error };
    } finally {
      if (this.host.isPendingCurrentViewFetch(abortController)) {
        this.host.clearPendingCurrentViewFetch(abortController);
        this.host.setCurrentViewLoading(channelId, false);
      }
    }
  }

  async loadHistoryAroundCurrentViewMessage(
    messageId: number,
    options?: LoadHistoryAroundCurrentViewMessageOptions,
  ): Promise<CurrentViewAroundMessageSnapshot | null> {
    const session = this.host.getGatewaySourceSession();
    if (!session) return null;
    const channelId = this.host.getSelectedGatewayChannelId();
    const requestSessionId = session.id;
    const mainHistoryLoadGeneration = !channelId
      ? this.host.incrementMainHistoryLoadGeneration()
      : null;
    this.host.abortPendingCurrentViewFetch();

    const snapshot = await ipcService.sessions.getHistoryWindow(requestSessionId, {
      cursor: { type: 'around', messageId },
      limit: 60,
      ...(channelId ? { channelId } : { excludeChannels: true }),
    });
    if (this.host.getGatewaySourceSession()?.id !== requestSessionId) return null;
    if (!channelId && mainHistoryLoadGeneration !== this.host.getMainHistoryLoadGeneration()) {
      return null;
    }
    if (channelId !== this.host.getSelectedGatewayChannelId()) return null;
    if (
      options?.locateTransaction &&
      this.host.getFeedLocateTransaction()?.key !== options.locateTransaction.key
    ) {
      return null;
    }
    if (
      options?.locateTransaction &&
      !this.currentViewLoadOwner.isCurrent({
        kind: 'locate',
        key: options.locateTransaction.key,
      })
    ) {
      return null;
    }
    if (snapshot.anchorIndex === -1) return null;

    const loadedStartIndex = snapshot.loadedStartIndex ?? 0;
    const visibleWindow = projectVisibleWindow(
      {
        turns: snapshot.turns,
        loadedStartIndex,
        totalTurnCount: snapshot.totalTurnCount ?? snapshot.turns.length,
      },
      turn => this.host.shouldHideCurrentViewTurn(turn),
    );
    const locateTransaction = options?.locateTransaction;
    const preflightLocateIndex = locateTransaction
      ? resolveManagerFeedLocateIndex(visibleWindow, locateTransaction.targetMessageId)
      : null;
    if (locateTransaction && preflightLocateIndex === null) return null;

    const nextHistoryState: ViewHistoryState = {
      turns: snapshot.turns,
      hasMore: snapshot.hasMoreBefore,
      hasMoreAfter: snapshot.hasMoreAfter,
      isLoading: false,
      hasLoaded: true,
      totalTurnCount: snapshot.totalTurnCount ?? snapshot.turns.length,
      loadedStartIndex,
    };
    const committedVisibleWindow = projectVisibleWindow(
      {
        turns: channelId
          ? nextHistoryState.turns
          : this.host.projectMainChatTurnsFromState(nextHistoryState, session),
        loadedStartIndex: nextHistoryState.loadedStartIndex,
        totalTurnCount: nextHistoryState.totalTurnCount,
      },
      turn => this.host.shouldHideCurrentViewTurn(turn),
    );
    const committedLocateIndex = locateTransaction
      ? resolveManagerFeedLocateIndex(committedVisibleWindow, locateTransaction.targetMessageId)
      : null;
    if (locateTransaction && committedLocateIndex === null) return null;

    runInAction(() => {
      this.host.setCurrentViewHistoryState(channelId, nextHistoryState);
      if (
        locateTransaction &&
        committedLocateIndex !== null &&
        this.host.getFeedLocateTransaction()?.key === locateTransaction.key
      ) {
        this.commitTransaction({
          ...locateTransaction,
          index: committedLocateIndex,
        });
      }
    });
    return {
      anchorIndex: snapshot.anchorIndex,
      visibleWindow: committedVisibleWindow,
    };
  }

  private async resolveRequestedMainTransactionOnce(
    key: number,
    context?: { sessionId: string; channelId: string | null },
  ): Promise<void> {
    const transaction = this.host.getFeedLocateTransaction();
    if (!this.canResolveMainTransaction(key, context)) return;
    if (!transaction) return;

    topicStore.setActiveTab('chat');
    const currentIndex =
      transaction.historyStrategy !== 'around-message'
        ? resolveManagerFeedLocateIndex(
            this.host.getCurrentViewVisibleWindow(),
            transaction.targetMessageId,
          )
        : null;
    if (currentIndex !== null) {
      if (this.host.getFeedLocateTransaction()?.key === key) {
        this.commitResolvedTransaction(transaction, currentIndex);
      }
      return;
    }

    const { index: _index, phase: _phase, ...locateTransaction } = transaction;
    const result = await this.loadHistoryAroundCurrentViewMessage(transaction.targetMessageId, {
      locateTransaction,
    });
    if (result === null && this.host.getFeedLocateTransaction()?.key === key) {
      this.failTransaction(key);
    }
  }

  private async resolveRequestedEmbeddedTransactionOnce(key: number): Promise<void> {
    const transaction = this.host.getFeedLocateTransaction();
    if (!this.canResolveEmbeddedTransaction(key)) return;
    if (!transaction) return;

    const session = this.host.getEmbeddedLocateSession();
    if (!session || session.id !== transaction.sessionId) return;

    try {
      const localTurnIndex = await session.loadAroundMessage(transaction.targetMessageId);
      if (localTurnIndex === null) {
        if (this.host.getFeedLocateTransaction()?.key === key) {
          this.failTransaction(key);
        }
        return;
      }
      if (this.host.getFeedLocateTransaction()?.key !== key) return;
      this.commitResolvedTransaction(transaction, localTurnIndex);
    } catch {
      if (this.host.getFeedLocateTransaction()?.key === key) {
        this.failTransaction(key);
      }
    }
  }

  private canResolveMainTransaction(
    key: number,
    context?: { sessionId: string; channelId: string | null },
  ): boolean {
    const transaction = this.host.getFeedLocateTransaction();
    const activeContext = context ?? this.host.getActiveMainLocateContext();
    if (!transaction || transaction.key !== key) return false;
    if (transaction.phase !== 'requested' || transaction.surface !== 'main') return false;
    if (activeContext.sessionId !== transaction.sessionId) return false;
    return (activeContext.channelId ?? null) === (transaction.channelId ?? null);
  }

  private canResolveEmbeddedTransaction(key: number): boolean {
    const transaction = this.host.getFeedLocateTransaction();
    if (!transaction || transaction.key !== key) return false;
    if (transaction.phase !== 'requested' || transaction.surface !== 'embedded') return false;
    return this.host.getEmbeddedLocateSession()?.id === transaction.sessionId;
  }

  private runResolution(key: number, resolve: () => Promise<void>): Promise<void> {
    if (this.activeResolutionKey === key) {
      return this.activeResolutionPromise ?? Promise.resolve();
    }
    if (this.activeResolutionKey !== null) {
      return Promise.resolve();
    }
    this.activeResolutionKey = key;
    const promise = resolve().finally(() => {
      if (this.activeResolutionKey === key) {
        this.activeResolutionKey = null;
        this.activeResolutionPromise = null;
        this.drainRequestedTransaction();
      }
    });
    this.activeResolutionPromise = promise;
    return promise;
  }

  private drainRequestedTransaction(): void {
    const transaction = this.host.getFeedLocateTransaction();
    if (!transaction || transaction.phase !== 'requested') return;

    if (transaction.surface === 'main') {
      const context = this.host.getActiveMainLocateContext();
      if (context.sessionId === undefined) return;
      const activeContext = {
        sessionId: context.sessionId,
        channelId: context.channelId,
      };
      if (!this.canResolveMainTransaction(transaction.key, activeContext)) return;
      void this.resolveRequestedMainTransaction(transaction.key, activeContext);
      return;
    }

    if (!this.canResolveEmbeddedTransaction(transaction.key)) return;
    void this.resolveRequestedEmbeddedTransaction(transaction.key);
  }

  private claimLocateOwner(transaction: ManagerFeedLocateTransaction): void {
    this.host.abortPendingCurrentViewFetch();
    if (transaction.surface === 'main') {
      this.currentViewLoadOwner.claimLocate(transaction.key);
    }
    if (transaction.surface === 'main' && (transaction.channelId ?? null) === null) {
      this.host.incrementMainHistoryLoadGeneration();
    }
  }

  private resolveFetchOwner(
    options?: ViewSliceFetchOptions,
  ): ManagerCurrentViewLoadOwnerToken | null {
    if (options?.owner?.kind === 'locate') {
      const owner = { kind: 'locate' as const, key: options.owner.key };
      return this.currentViewLoadOwner.isCurrent(owner) ? owner : null;
    }
    if (options?.allowLocateOwner) {
      const locateOwner = this.currentViewLoadOwner.currentLocate();
      if (locateOwner) return locateOwner;
    }
    return this.currentViewLoadOwner.claimOrdinary();
  }

  private isCurrentViewLoadOwner(
    owner: ManagerCurrentViewLoadOwnerToken,
  ): boolean {
    return this.currentViewLoadOwner.isCurrent(owner);
  }

  private commitResolvedTransaction(
    transaction: ManagerFeedLocateTransaction,
    index: number,
  ): ManagerFeedLocateTransaction {
    const { index: _index, phase: _phase, ...input } = transaction;
    return this.commitTransaction({
      ...input,
      index,
    });
  }

  private getVisibleWindow(state: ViewHistoryState): VisibleTurnWindow {
    return projectVisibleWindow(
      {
        turns: state.turns,
        loadedStartIndex: state.loadedStartIndex,
        totalTurnCount: state.totalTurnCount,
      },
      turn => this.host.shouldHideCurrentViewTurn(turn),
    );
  }

  private applyCurrentViewSliceSnapshot(
    channelId: string | null,
    snapshot: Awaited<ReturnType<typeof ipcService.sessions.getHistoryWindow>>,
    mode: ViewSliceMode,
    boundary: ViewSliceRequestBoundary,
  ): boolean {
    return runInAction(() => {
      const state = this.host.getCurrentViewHistoryState(channelId);
      if (!state) return false;

      const nextState = applyViewHistorySnapshot(state, boundary, snapshot, mode);
      if (!nextState) return false;

      this.host.setCurrentViewHistoryState(channelId, nextState);
      return true;
    });
  }
}
