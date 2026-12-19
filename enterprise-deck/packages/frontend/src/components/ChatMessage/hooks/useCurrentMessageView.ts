import type { ChatTurnData } from '@verdent/shared';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { VirtualRangeRequestResult } from '@/components/VirtualScroll';
import type { ViewSliceFetchOptions } from '@/models/ManagerSessionModel';
import { useChatMessageContext } from './useChatMessageContext';

interface ViewRenderState {
  viewId: string;
  chatTurns: ChatTurnData[];
  hasMoreHistory: boolean;
  isLoadingHistory: boolean;
  loadMoreHistory: () => Promise<void>;
  requestTurnRange: (
    from: number,
    to: number,
    options?: ViewSliceFetchOptions,
  ) => Promise<VirtualRangeRequestResult | void>;
  totalTurnCount: number;
  loadedStartIndex: number;
  loadedEndIndex: number;
}

interface CurrentMessageViewState extends Omit<ViewRenderState, 'loadMoreHistory'> {
  requestedViewId: string;
  ready: boolean;
  loadMoreHistory: () => Promise<void>;
  requestTurnRange: (
    from: number,
    to: number,
    options?: ViewSliceFetchOptions,
  ) => Promise<VirtualRangeRequestResult | void>;
}

function buildViewId(sessionId: string, managerMode: boolean) {
  return managerMode ? `${sessionId}:manager` : `${sessionId}:session`;
}

export function useCurrentMessageView(): CurrentMessageViewState {
  const { session, managerMode, managerSession } = useChatMessageContext();
  const isManagerMode = !!managerMode;
  const managerViewSession = isManagerMode ? managerSession?.currentViewSession : undefined;
  const managerViewIsOwnedChannelSession =
    !!managerViewSession?.gatewayChannelId &&
    managerViewSession.orchestratorSessionId === session.id;
  const managerViewMatchesSession =
    !isManagerMode ||
    !managerSession ||
    !managerViewSession ||
    managerViewSession.id === session.id ||
    managerViewIsOwnedChannelSession;
  const activeSession = managerViewMatchesSession ? (managerViewSession ?? session) : session;
  const requestedViewId =
    isManagerMode && managerSession && managerViewMatchesSession
      ? managerSession.currentViewId
      : buildViewId(activeSession.id, isManagerMode);

  const renderedStateRef = useRef<ViewRenderState | null>(null);
  const shouldHoldForManagerOwnerMismatch =
    isManagerMode && !!managerSession && !managerViewMatchesSession;

  // 检查当前 view 是否已有缓存数据可用
  // 非 manager 模式下使用 hasUsableHistoryCache 而不是 chatTurns.length。
  // 否则 forked / remote-ssh 等"加载完仍为空"的 session 会让 bootstrap effect
  // 反复触发 loadHistory；失败的加载则不能冒充可渲染缓存。
  const checkCacheAvailable = useCallback(
    (): boolean =>
      isManagerMode && managerSession
        ? managerViewMatchesSession && managerSession.currentViewHasLoaded
        : activeSession.hasUsableHistoryCache,
    [
      activeSession.hasUsableHistoryCache,
      isManagerMode,
      managerSession,
      managerSession?.currentViewHasLoaded,
      managerViewMatchesSession,
    ],
  );

  // 智能初始状态：mount 时如果已有缓存，直接以 requestedViewId 作为 displayedViewId，
  // 让首帧 ready=true 并保留正确的 scroll 位置。
  const [displayedViewId, setDisplayedViewId] = useState<string>(() =>
    checkCacheAvailable() ? requestedViewId : '',
  );
  const [pendingFallback, setPendingFallback] = useState<ViewRenderState | null>(null);

  // 视图切换的 render 阶段同步解析：当 requestedViewId 变化且缓存命中时，
  // 直接在本次 render 中切换 viewId，让首帧就 ready=true。
  const prevSyncCheckViewIdRef = useRef(requestedViewId);
  if (prevSyncCheckViewIdRef.current !== requestedViewId) {
    prevSyncCheckViewIdRef.current = requestedViewId;

    if (checkCacheAvailable()) {
      setDisplayedViewId(requestedViewId);
    }
  }

  useLayoutEffect(() => {
    if (isManagerMode || shouldHoldForManagerOwnerMismatch) return;
    if (!checkCacheAvailable()) return;
    activeSession.resumeStream();
  }, [
    activeSession,
    checkCacheAvailable,
    isManagerMode,
    shouldHoldForManagerOwnerMismatch,
  ]);

  const requestedLoadMoreHistory = useMemo(
    () => () =>
      shouldHoldForManagerOwnerMismatch
        ? Promise.resolve()
        : isManagerMode && managerSession
        ? managerSession.loadMoreCurrentViewHistory()
        : activeSession.loadMoreHistory(),
    [activeSession, isManagerMode, managerSession, shouldHoldForManagerOwnerMismatch],
  );

  const requestedTurnRange = useMemo(
    () => (from: number, to: number, options?: ViewSliceFetchOptions) =>
      shouldHoldForManagerOwnerMismatch
        ? Promise.resolve({ status: 'not-covered' as const, reason: 'manager-owner-mismatch' })
        : isManagerMode && managerSession
        ? managerSession.fetchCurrentViewSlice(from, to, options)
        : activeSession.fetchSlice(from, to),
    [activeSession, isManagerMode, managerSession, shouldHoldForManagerOwnerMismatch],
  );

  const visibleWindow = isManagerMode && managerSession && !shouldHoldForManagerOwnerMismatch
    ? managerSession.currentViewVisibleWindow
    : undefined;

  const requestedLiveState = useMemo<ViewRenderState>(
    () => ({
      viewId: requestedViewId,
      chatTurns:
        shouldHoldForManagerOwnerMismatch
          ? []
          : visibleWindow
          ? visibleWindow.turns
          : activeSession.chatTurns,
      hasMoreHistory:
        shouldHoldForManagerOwnerMismatch
          ? false
          : isManagerMode && managerSession
          ? managerSession.channelHasMore
          : activeSession.hasMoreHistory,
      isLoadingHistory:
        shouldHoldForManagerOwnerMismatch
          ? false
          : isManagerMode && managerSession
          ? managerSession.channelIsLoading
          : activeSession.isLoadingHistory,
      loadMoreHistory: requestedLoadMoreHistory,
      requestTurnRange: requestedTurnRange,
      totalTurnCount:
        shouldHoldForManagerOwnerMismatch
          ? 0
          : visibleWindow
          ? visibleWindow.totalTurnCount
          : activeSession.totalTurnCount,
      loadedStartIndex:
        shouldHoldForManagerOwnerMismatch
          ? 0
          : visibleWindow
          ? visibleWindow.loadedStartIndex
          : activeSession.loadedStartIndex,
      loadedEndIndex:
        shouldHoldForManagerOwnerMismatch
          ? 0
          : visibleWindow
          ? visibleWindow.loadedEndIndex
          : activeSession.loadedEndIndex,
    }),
    [
      requestedLoadMoreHistory,
      requestedTurnRange,
      requestedViewId,
      activeSession.chatTurns,
      activeSession.hasMoreHistory,
      activeSession.isLoadingHistory,
      activeSession.totalTurnCount,
      activeSession.loadedStartIndex,
      activeSession.loadedEndIndex,
      isManagerMode,
      managerSession,
      managerSession?.channelHasMore,
      managerSession?.channelIsLoading,
      shouldHoldForManagerOwnerMismatch,
      visibleWindow,
    ],
  );

  const currentRenderState =
    displayedViewId === requestedViewId || !pendingFallback ? requestedLiveState : pendingFallback;

  useLayoutEffect(() => {
    if (displayedViewId === requestedViewId) {
      return;
    }

    let cancelled = false;

    const bootstrapView = async () => {
      if (shouldHoldForManagerOwnerMismatch) return;

      const previousRendered = renderedStateRef.current;
      renderedStateRef.current = currentRenderState;
      if (previousRendered && previousRendered.viewId !== requestedViewId) {
        setPendingFallback(previousRendered);
      }

      const loading =
        isManagerMode && managerSession ? managerSession.channelIsLoading : activeSession.loading;
      if (!loading) {
        if (!checkCacheAvailable()) {
          if (isManagerMode && managerSession) {
            await managerSession.loadCurrentViewHistory();
          } else {
            const initialized = await activeSession.initialize();
            if (!initialized && !checkCacheAvailable()) return;
          }
        }
      } else {
        return;
      }

      if (cancelled) return;

      setDisplayedViewId(requestedViewId);
      setPendingFallback(null);
    };

    void bootstrapView();

    return () => {
      cancelled = true;
    };
  }, [
    displayedViewId,
    requestedViewId,
    activeSession,
    activeSession.loading,
    isManagerMode,
    managerSession,
    managerSession?.channelIsLoading,
    shouldHoldForManagerOwnerMismatch,
    currentRenderState,
    checkCacheAvailable,
  ]);

  const ready = !shouldHoldForManagerOwnerMismatch && displayedViewId === requestedViewId;

  return {
    ...currentRenderState,
    requestedViewId,
    ready,
  };
}
