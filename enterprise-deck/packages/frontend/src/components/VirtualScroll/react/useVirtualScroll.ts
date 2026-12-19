import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from 'react';

import {
  DomAdapter,
  type LocateSettleResult,
  RangeRequestLifecycle,
  ViewportCoordinator,
  type VirtualRangeRequest,
  type VirtualRangeRequestResult,
} from '..';
import {
  type LocateIndexOptions,
  type ViewSnapshot,
  VirtualWindowEngine,
} from '../engine/VirtualWindowEngine';
import { VIRTUAL_WINDOW_CONFIG, type VirtualScrollDirection } from '../engine/virtualWindowCore';
import { resolvePrefetchRequest } from '../range/prefetch/resolvePrefetchRequest';
import type { InitialNavigationIntent, InitialNavigationTransaction } from '../types';
import { useItemMeasurementObserver } from './useItemMeasurementObserver';
import { useScrollInputScheduler } from './useScrollInputScheduler';
import { useViewportResizeObserver } from './useViewportResizeObserver';
import { useVirtualScrollEffects } from './useVirtualScrollEffects';
import { useVirtualScrollSnapshotCache } from './useVirtualScrollSnapshotCache';

const GAP_REQUEST_DELAY_MS = 0;
const PREFETCH_REQUEST_DELAY_MS = 50;

function debugVirtualScroll(event: string, payload: Record<string, unknown>): void {
  if (process.env.NODE_ENV !== 'development') return;
  console.debug('[VirtualScroll manager probe]', {
    event,
    ...payload,
  });
}

export interface ScrollViewport {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
}

export type { VirtualRangeRequest, VirtualRangeRequestResult };

export interface ActiveLocateIntent {
  key: number;
  index: number;
  messageId: number;
  onSettled?: (result: Extract<LocateSettleResult, { status: 'settled' }>) => void;
  onFailed?: (result: Extract<LocateSettleResult, { status: 'failed' }>) => void;
}

export interface UseVirtualScrollOptions {
  scrollerId: string;
  totalCount: number;
  turnKeys: string[];
  defaultHeight?: number;
  viewKey: string;
  loadedStartIndex?: number;
  loadedEndIndex?: number;
  /**
   * Height of any DOM placed after the items spacer that still scrolls inside
   * the same scroller (e.g. trailingContent + tail spacer). Defaults to 0.
   * The host component is responsible for measuring and passing it in; the
   * hook will keep the engine's bottom math aligned with the real DOM bottom.
   */
  trailingHeight?: number;
  dataLocateRequest?: {
    key: number;
    index: number;
    scroll?: LocateIndexOptions;
  };
  initialNavigation?: InitialNavigationIntent;
  activeLocateIntent?: ActiveLocateIntent;
  onRangeRequested?: (
    request: VirtualRangeRequest,
  ) => Promise<VirtualRangeRequestResult | void> | VirtualRangeRequestResult | void;
  onApproachingTop?: (fetchFrom: number) => void;
  onApproachingBottom?: () => void;
  onViewportScroll?: (viewport: ScrollViewport) => void;
  onPinnedStateChange?: (pinned: boolean) => void;
  onViewportStateChange?: (state: import('../types').ViewportPublicState) => void;
}

export interface UseVirtualScrollReturn {
  windowStart: number;
  windowEnd: number;
  isSettled: boolean;
  scrollToBottom: () => void;
  locateToIndex: (index: number, offsetOrOptions?: number | LocateIndexOptions) => void;
  requestOccurrenceCorrection: (scrollTop: number) => void;
  scrollToBottomIfPinned: () => void;
  viewportRef: (el: HTMLElement | null) => void;
  spacerRef: (el: HTMLElement | null) => void;
  contentWrapperRef: (el: HTMLElement | null) => void;
  measureRef: (key: string, el: HTMLElement | null) => void;
}

export function useVirtualScroll(options: UseVirtualScrollOptions): UseVirtualScrollReturn {
  const {
    scrollerId,
    totalCount,
    turnKeys,
    defaultHeight,
    viewKey,
    loadedStartIndex = 0,
    loadedEndIndex = totalCount,
    trailingHeight = 0,
    dataLocateRequest,
    initialNavigation,
    activeLocateIntent,
    onRangeRequested,
    onApproachingTop,
    onApproachingBottom,
    onViewportScroll,
    onPinnedStateChange,
    onViewportStateChange,
  } = options;

  // --- Engine instance (created once) ---
  const engineRef = useRef<VirtualWindowEngine | null>(null);
  if (engineRef.current === null) {
    // Turn spacing is rendered as padding inside each measured item, so the
    // virtual prefix sums must not add a second external gap.
    engineRef.current = new VirtualWindowEngine(defaultHeight, 0);
  }
  const engine = engineRef.current;

  // --- Viewport coordinator (owns final renderWindow + phase state machine) ---
  const coordinatorRef = useRef<ViewportCoordinator | null>(null);
  if (coordinatorRef.current === null) {
    coordinatorRef.current = new ViewportCoordinator(engine);
  }
  const coordinator = coordinatorRef.current;

  // --- DOM Adapter (single place for DOM writes) ---
  const domAdapterRef = useRef<DomAdapter | null>(null);
  if (domAdapterRef.current === null) {
    domAdapterRef.current = new DomAdapter();
  }
  const domAdapter = domAdapterRef.current;

  // --- Stable refs for callbacks ---
  const onRangeRequestedRef = useRef(onRangeRequested);
  const onApproachingTopRef = useRef(onApproachingTop);
  const onApproachingBottomRef = useRef(onApproachingBottom);
  onRangeRequestedRef.current = onRangeRequested;
  onApproachingTopRef.current = onApproachingTop;
  onApproachingBottomRef.current = onApproachingBottom;
  const activeLocateIntentRef = useRef(activeLocateIntent);
  activeLocateIntentRef.current = activeLocateIntent;

  const programmaticScrollGuardRef = useRef(false);
  const guardRafRef = useRef<number | null>(null);
  const rangeRequestLifecycleRef = useRef<RangeRequestLifecycle | null>(null);
  if (rangeRequestLifecycleRef.current === null) {
    rangeRequestLifecycleRef.current = new RangeRequestLifecycle();
  }
  const rangeRequestLifecycle = rangeRequestLifecycleRef.current;
  const previousLoadedRangeRef = useRef({ viewKey, loadedStartIndex, loadedEndIndex });
  const latestScrollTopRef = useRef(0);
  const latestScrollDeltaPxRef = useRef(0);
  const latestScrollDirectionRef = useRef<VirtualScrollDirection>('none');
  const latestPredictedWindowRef = useRef<{ start: number; end: number } | undefined>(undefined);
  const scrollerIdRef = useRef(scrollerId);
  scrollerIdRef.current = scrollerId;
  const viewKeyRef = useRef(viewKey);
  viewKeyRef.current = viewKey;
  const initialNavigationSequenceRef = useRef(0);

  const clearRangeFetchState = useCallback(() => {
    rangeRequestLifecycle.reset();
  }, [rangeRequestLifecycle]);

  const clearProgrammaticScrollGuard = useCallback(() => {
    programmaticScrollGuardRef.current = false;
    if (guardRafRef.current !== null) {
      cancelAnimationFrame(guardRafRef.current);
      guardRafRef.current = null;
    }
  }, []);

  const activateProgrammaticScrollGuard = useCallback(
    (frames: number) => {
      if (frames <= 0) {
        clearProgrammaticScrollGuard();
        return;
      }
      programmaticScrollGuardRef.current = true;
      if (guardRafRef.current !== null) {
        cancelAnimationFrame(guardRafRef.current);
        guardRafRef.current = null;
      }

      const releaseAfterFrames = (remaining: number) => {
        guardRafRef.current = requestAnimationFrame(() => {
          if (remaining <= 1) {
            guardRafRef.current = null;
            programmaticScrollGuardRef.current = false;
            return;
          }
          releaseAfterFrames(remaining - 1);
        });
      };

      releaseAfterFrames(frames);
    },
    [clearProgrammaticScrollGuard],
  );

  const scheduleRangeRequest = useCallback(
    (request: VirtualRangeRequest, options?: { delayMs?: number }): boolean => {
      const requestRange = onRangeRequestedRef.current;
      if (!requestRange) return false;

      const total = latestFetchStateRef.current.totalCount;
      const normalized: VirtualRangeRequest = {
        ...request,
        start: Math.max(0, Math.min(request.start, total)),
        end: Math.max(0, Math.min(request.end, total)),
      };
      if (normalized.start >= normalized.end) return true;
      debugVirtualScroll('range-request-schedule', {
        viewKey: viewKeyRef.current,
        request: normalized,
        delayMs: options?.delayMs,
      });

      rangeRequestLifecycle.schedule(
        normalized,
        (requestToDispatch, token) => {
          debugVirtualScroll('range-request-dispatch', {
            viewKey: viewKeyRef.current,
            token,
            request: requestToDispatch,
          });
          Promise.resolve(onRangeRequestedRef.current?.(requestToDispatch))
            .then(result => {
              const completedResult =
                result ?? { status: 'not-covered' as const, reason: 'missing-range-handler-result' };
              debugVirtualScroll('range-request-complete', {
                viewKey: viewKeyRef.current,
                token,
                request: requestToDispatch,
                result: completedResult,
              });
              rangeRequestLifecycle.complete(token, completedResult);
              coordinator.dispatch({
                type: 'range-request-completed',
                request: requestToDispatch,
                result: completedResult,
              });
            })
            .catch(error => {
              debugVirtualScroll('range-request-failed', {
                viewKey: viewKeyRef.current,
                token,
                request: requestToDispatch,
                error: error instanceof Error ? error.message : String(error),
              });
              const result = { status: 'failed' as const, error };
              rangeRequestLifecycle.complete(token, result);
              coordinator.dispatch({
                type: 'range-request-completed',
                request: requestToDispatch,
                result,
              });
            });
        },
        options?.delayMs,
      );
      return true;
    },
    [coordinator, rangeRequestLifecycle],
  );

  const evaluateFetchTriggers = useCallback(
    () => {
      const snapshot = coordinator.getSnapshot();
      const phase = snapshot.phase;
      if (phase !== 'interactive' && phase !== 'awaiting-data') return;

      const {
        loadedStartIndex: currentLoadedStartIndex,
        loadedEndIndex: currentLoadedEndIndex,
        totalCount: currentTotalCount,
      } = latestFetchStateRef.current;

      const decisionInput = {
        renderWindow: snapshot.renderWindow,
        loadedRange: { start: currentLoadedStartIndex, end: currentLoadedEndIndex },
        totalCount: currentTotalCount,
        viewportHeight: engine.getViewportHeight(),
        distanceToLoadedStartPx: engine.getPixelDistanceToLoadedStart(),
        scrollDirection: latestScrollDirectionRef.current,
        scrollDeltaPx: latestScrollDeltaPxRef.current,
        predictedWindow: latestPredictedWindowRef.current,
        gapRequest: snapshot.rangeRequest,
        config: VIRTUAL_WINDOW_CONFIG,
      };
      const decision = resolvePrefetchRequest(decisionInput);

      if (decision.kind === 'none') return;
      const scheduled = scheduleRangeRequest(decision.request, {
        delayMs: decision.immediate ? GAP_REQUEST_DELAY_MS : PREFETCH_REQUEST_DELAY_MS,
      });
      if (scheduled) return;

      if (decision.kind === 'prefetch-before') {
        onApproachingTopRef.current?.(decision.request.start);
      } else if (decision.kind === 'prefetch-after') {
        onApproachingBottomRef.current?.();
      }
    },
    [coordinator, engine, scheduleRangeRequest],
  );

  // --- scrollMargin / bottomMargin ---
  const viewportElRef = useRef<HTMLElement | null>(null);
  const scrollMarginRef = useRef(0);
  const bottomMarginRef = useRef(0);
  // Tracked trailing height — last value forwarded to the engine. Used by
  // switchView dispatch to seed the engine without an extra round-trip.
  const trailingHeightRef = useRef(trailingHeight);
  const {
    measureRef,
    clearObservedElements,
    disconnectMeasurementObserver,
  } = useItemMeasurementObserver(coordinatorRef);

  const measureScrollMargin = useCallback(() => {
    const viewport = viewportElRef.current;
    const scroller = document.getElementById(scrollerIdRef.current);
    if (!viewport || !scroller) return;
    const viewportRect = viewport.getBoundingClientRect();
    const scrollerRect = scroller.getBoundingClientRect();
    scrollMarginRef.current = viewportRect.top - scrollerRect.top + scroller.scrollTop;

    const containerEl = viewport.parentElement;
    if (containerEl) {
      bottomMarginRef.current = parseFloat(getComputedStyle(containerEl).paddingBottom) || 0;
    }
  }, []);

  const { getSnapshotForView, saveSnapshotForView } = useVirtualScrollSnapshotCache({
    engine,
  });
  const snapshotRevisionRef = useRef(0);

  // --- useSyncExternalStore on coordinator ---
  const coordinatorSnapshot = useSyncExternalStore(
    coordinator.subscribe.bind(coordinator),
    coordinator.getSnapshot.bind(coordinator),
  );

  const latestFetchStateRef = useRef({
    loadedStartIndex,
    loadedEndIndex,
    totalCount,
    windowStart: coordinatorSnapshot.renderWindow.start,
    windowEnd: coordinatorSnapshot.renderWindow.end,
  });
  latestFetchStateRef.current = {
    loadedStartIndex,
    loadedEndIndex,
    totalCount,
    windowStart: coordinatorSnapshot.renderWindow.start,
    windowEnd: coordinatorSnapshot.renderWindow.end,
  };

  useEffect(() => {
    rangeRequestLifecycle.reset();
  }, [rangeRequestLifecycle, viewKey]);

  useEffect(() => {
    const previous = previousLoadedRangeRef.current;
    previousLoadedRangeRef.current = { viewKey, loadedStartIndex, loadedEndIndex };
    if (previous.viewKey !== viewKey) return;
    if (
      previous.loadedStartIndex === loadedStartIndex &&
      previous.loadedEndIndex === loadedEndIndex
    ) {
      return;
    }
    clearRangeFetchState();
  }, [clearRangeFetchState, loadedEndIndex, loadedStartIndex, viewKey]);

  useEffect(() => {
    rangeRequestLifecycle.completeIfCovered(loadedStartIndex, loadedEndIndex);
  }, [rangeRequestLifecycle, loadedStartIndex, loadedEndIndex]);

  // --- viewportRef ---
  const viewportRef = useCallback(
    (el: HTMLElement | null) => {
      viewportElRef.current = el;
      if (el) measureScrollMargin();
    },
    [measureScrollMargin],
  );

  // --- contentWrapperRef (routes to DomAdapter) ---
  const contentWrapperRef = useCallback(
    (el: HTMLElement | null) => {
      domAdapter.setContentWrapper(el);
      if (el) {
        // Sync transform on initial attach
        const renderWindowStart = coordinator.getSnapshot().renderWindow.start;
        const offsetTop = engine.computeOffsetTop(renderWindowStart);
        domAdapter.syncTransform(offsetTop);
      }
    },
    [coordinator, domAdapter, engine],
  );

  // --- spacerRef (routes to DomAdapter) ---
  const spacerRef = useCallback(
    (el: HTMLElement | null) => {
      domAdapter.setSpacerElement(el);
      if (el) {
        domAdapter.syncSpacerHeight(coordinator.getSnapshot().totalHeight);
      }
    },
    [coordinator, domAdapter],
  );

  useViewportResizeObserver({
    scrollerId,
    coordinator,
    measureScrollMargin,
    scrollMarginRef,
    bottomMarginRef,
  });

  // --- viewKey switch (tab switch) ---
  const prevViewKeyRef = useRef<string | null>(null);
  const initialScrollAppliedRef = useRef(false);
  const turnKeysRef = useRef(turnKeys);
  turnKeysRef.current = turnKeys;
  useLayoutEffect(() => {
    const prevKey = prevViewKeyRef.current;
    const nextKey = viewKey;
    const scroller = document.getElementById(scrollerIdRef.current);

    const dispatchSwitchView = (
      snapshot: ViewSnapshot | null,
      navigation?: InitialNavigationTransaction,
    ) => {
      measureScrollMargin();
      coordinator.dispatch({
        type: 'switch-view',
        initialNavigation: navigation,
        totalCount,
        keys: turnKeysRef.current,
        loadedStart: loadedStartIndex,
        loadedEnd: loadedEndIndex,
        viewportHeight: scroller?.clientHeight ?? 0,
        scrollMargin: scrollMarginRef.current,
        bottomMargin: bottomMarginRef.current,
        trailingHeight: navigation ? 0 : trailingHeightRef.current,
        snapshot,
      });
    };

    if (prevKey === nextKey) {
      if (!initialScrollAppliedRef.current) {
        if (totalCount > 0) {
          dispatchSwitchView(getSnapshotForView(nextKey));
          initialScrollAppliedRef.current = true;
        }
      } else {
        coordinator.dispatch({
          type: 'current-view-data-changed',
          totalCount,
          keys: turnKeysRef.current,
          loadedStart: loadedStartIndex,
          loadedEnd: loadedEndIndex,
        });
      }
      return;
    }

    prevViewKeyRef.current = nextKey;
    initialScrollAppliedRef.current = false;

    // Clear observed elements — DOM will be rebuilt by React
    clearObservedElements();

    const cached = getSnapshotForView(nextKey);
    const navigation =
      initialNavigation?.viewKey === nextKey
        ? {
            token: `${nextKey}:${++initialNavigationSequenceRef.current}`,
            mode: initialNavigation.mode,
          }
        : undefined;
    if (navigation) {
      trailingHeightRef.current = 0;
      debugVirtualScroll('navigation-start', {
        token: navigation.token,
        viewKey: nextKey,
        mode: navigation.mode,
      });
    }
    dispatchSwitchView(cached, navigation);

    if (navigation || cached || totalCount > 0) {
      initialScrollAppliedRef.current = true;
    }
  }, [
    viewKey,
    totalCount,
    loadedStartIndex,
    loadedEndIndex,
    initialNavigation,
    coordinator,
    clearObservedElements,
    getSnapshotForView,
    measureScrollMargin,
  ]);

  const consumedDataLocateSignatureRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!dataLocateRequest || totalCount <= 0) return;
    if (!initialScrollAppliedRef.current) return;
    if (
      coordinatorSnapshot.initialNavigationActive &&
      initialNavigation?.mode !== 'locate'
    ) {
      return;
    }
    const offset = dataLocateRequest.scroll?.offset;
    const signature = `${dataLocateRequest.key}:${dataLocateRequest.index}:${offset ?? 0}`;
    if (consumedDataLocateSignatureRef.current === signature) return;
    consumedDataLocateSignatureRef.current = signature;
    coordinator.dispatch({
      type: 'request-locate-index',
      key: dataLocateRequest.key,
      index: dataLocateRequest.index,
      offset,
    });
  }, [
    coordinator,
    coordinatorSnapshot.initialNavigationActive,
    dataLocateRequest,
    initialNavigation?.mode,
    totalCount,
  ]);

  const wasCoordinatorInitialNavigationActiveRef = useRef(false);
  useLayoutEffect(() => {
    const wasActive = wasCoordinatorInitialNavigationActiveRef.current;
    const isActive = coordinatorSnapshot.initialNavigationActive;
    wasCoordinatorInitialNavigationActiveRef.current = isActive;
    if (wasActive && !isActive) {
      debugVirtualScroll('navigation-complete', { viewKey });
    }
  }, [coordinatorSnapshot.initialNavigationActive, viewKey]);

  useLayoutEffect(() => {
    onViewportStateChange?.(coordinatorSnapshot.viewportState);
  }, [coordinatorSnapshot.viewportState, onViewportStateChange]);

  const consumedLocateSettleResultRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    const result = coordinatorSnapshot.locateSettleResult;
    const intent = activeLocateIntentRef.current;
    if (!result || !intent || result.key !== intent.key) return;
    const signature =
      result.status === 'settled'
        ? `${result.key}:settled`
        : `${result.key}:failed:${result.reason}`;
    if (consumedLocateSettleResultRef.current === signature) return;
    consumedLocateSettleResultRef.current = signature;
    if (result.status === 'settled') {
      intent.onSettled?.(result);
    } else {
      intent.onFailed?.(result);
    }
  }, [coordinatorSnapshot.locateSettleResult]);

  const scrollToBottom = useCallback(() => {
    if (coordinatorSnapshot.initialNavigationActive) return;
    coordinator.dispatch({ type: 'request-scroll-to-bottom' });
  }, [coordinator, coordinatorSnapshot.initialNavigationActive]);

  const locateToIndex = useCallback(
    (index: number, offsetOrOptions: number | LocateIndexOptions = 0) => {
      if (coordinatorSnapshot.initialNavigationActive) return;
      const request = typeof offsetOrOptions === 'number' ? { offset: offsetOrOptions } : offsetOrOptions;
      coordinator.dispatch({ type: 'request-locate-index', index, ...request });
    },
    [coordinator, coordinatorSnapshot.initialNavigationActive],
  );
  const requestOccurrenceCorrection = useCallback(
    (scrollTop: number) => {
      coordinator.dispatch({ type: 'request-occurrence-correction', scrollTop });
    },
    [coordinator],
  );
  const scrollToBottomIfPinned = useCallback(() => {
    if (coordinatorSnapshot.initialNavigationActive) return;
    if (!engine.isPinnedToBottom()) return;
    const scroller = document.getElementById(scrollerIdRef.current);
    if (scroller) {
      const bottomDistance = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop;
      if (bottomDistance <= 1) return;
    }
    coordinator.dispatch({ type: 'request-scroll-to-bottom' });
  }, [coordinator, coordinatorSnapshot.initialNavigationActive, engine]);
  const handleViewportScroll = useCallback(
    (viewport: ScrollViewport) => {
      onViewportScroll?.(viewport);
    },
    [onViewportScroll],
  );

  // Spacer height sync — independent channel, must execute BEFORE dom-commit
  // to ensure scrollHeight is correct before scrollTop is written.
  useLayoutEffect(() => {
    domAdapter.syncSpacerHeight(coordinatorSnapshot.totalHeight);
  }, [domAdapter, coordinatorSnapshot.totalHeight]);

  // --- trailingHeight propagation ---
  // Forward trailingHeight changes into the engine via the coordinator. The
  // engine includes this value in bottom-distance math so isPinnedToBottom
  // matches the real DOM bottom even when DOM placed after the items spacer
  // (e.g. inline message queue, h-48 sibling) is present.
  useLayoutEffect(() => {
    const rounded = Math.max(0, Math.round(trailingHeight));
    if (trailingHeightRef.current === rounded) return;
    trailingHeightRef.current = rounded;
    coordinator.dispatch({
      type: 'set-trailing-height',
      height: rounded,
    });
  }, [coordinator, trailingHeight]);

  useVirtualScrollEffects({
    coordinatorSnapshot,
    domAdapter,
    engine,
    coordinator,
    scrollerIdRef,
    scrollMarginRef,
    activateProgrammaticScrollGuard,
  });

  // --- Scroll input scheduler ---
  useScrollInputScheduler({
    scrollerId,
    coordinator,
    engine,
    measureScrollMargin,
    scrollMarginRef,
    programmaticScrollGuardRef,
    clearProgrammaticScrollGuard,
    evaluateFetchTriggers,
    latestScrollTopRef,
    latestScrollDeltaPxRef,
    latestScrollDirectionRef,
    latestPredictedWindowRef,
    onViewportScroll: handleViewportScroll,
    onPinnedStateChange,
  });

  useEffect(() => clearProgrammaticScrollGuard, [clearProgrammaticScrollGuard]);

  useEffect(() => {
    evaluateFetchTriggers();
  }, [
    evaluateFetchTriggers,
    coordinatorSnapshot.renderWindow.start,
    coordinatorSnapshot.renderWindow.end,
    coordinatorSnapshot.rangeRequest,
    loadedStartIndex,
    loadedEndIndex,
    totalCount,
  ]);

  useLayoutEffect(() => {
    const snapshotViewKey = viewKey;
    const snapshotRevision = ++snapshotRevisionRef.current;
    return () => {
      saveSnapshotForView(snapshotViewKey, snapshotRevision);
    };
  }, [saveSnapshotForView, viewKey]);

  // --- Unmount: cleanup ---
  useEffect(() => {
    return () => {
      disconnectMeasurementObserver();
      rangeRequestLifecycle.reset();
    };
  }, [disconnectMeasurementObserver, rangeRequestLifecycle]);

  return {
    windowStart: coordinatorSnapshot.renderWindow.start,
    windowEnd: coordinatorSnapshot.renderWindow.end,
    isSettled: coordinatorSnapshot.phase === 'interactive',
    scrollToBottom,
    locateToIndex,
    requestOccurrenceCorrection,
    scrollToBottomIfPinned,
    viewportRef,
    spacerRef,
    contentWrapperRef,
    measureRef,
  };
}
