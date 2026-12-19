import { useEffect, type MutableRefObject } from 'react';

import type { ViewportCoordinator } from '../coordinator/ViewportCoordinator';
import type { VirtualWindowEngine } from '../engine/VirtualWindowEngine';
import type { VirtualScrollDirection, WindowState } from '../engine/virtualWindowCore';
import type { UserScrollIntentSource } from '../types';
import type { ScrollViewport } from './useVirtualScroll';

interface PendingScrollSample {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
  direction: VirtualScrollDirection;
}

interface PendingIntentSample {
  scrollTop: number;
  clientHeight: number;
  direction: VirtualScrollDirection;
  source: UserScrollIntentSource;
}

interface UseScrollInputSchedulerParams {
  scrollerId: string;
  coordinator: ViewportCoordinator;
  engine: VirtualWindowEngine;
  measureScrollMargin: () => void;
  scrollMarginRef: MutableRefObject<number>;
  programmaticScrollGuardRef: MutableRefObject<boolean>;
  clearProgrammaticScrollGuard: () => void;
  evaluateFetchTriggers: () => void;
  latestScrollTopRef: MutableRefObject<number>;
  latestScrollDeltaPxRef: MutableRefObject<number>;
  latestScrollDirectionRef: MutableRefObject<VirtualScrollDirection>;
  latestPredictedWindowRef: MutableRefObject<WindowState | undefined>;
  onViewportScroll?: (viewport: ScrollViewport) => void;
  onPinnedStateChange?: (pinned: boolean) => void;
  onUserScrollIntent?: (source: UserScrollIntentSource) => void;
  onScrollSample?: () => void;
}

function resolveScrollDirection(previousScrollTop: number, nextScrollTop: number): VirtualScrollDirection {
  if (nextScrollTop > previousScrollTop) return 'down';
  if (nextScrollTop < previousScrollTop) return 'up';
  return 'none';
}

function getWheelDeltaY(event: WheelEvent, viewportHeight: number) {
  if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) return event.deltaY * 40;
  if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) return event.deltaY * viewportHeight;
  return event.deltaY;
}

export function useScrollInputScheduler({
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
  onViewportScroll,
  onPinnedStateChange,
  onUserScrollIntent,
  onScrollSample,
}: UseScrollInputSchedulerParams): void {
  useEffect(() => {
    const el = document.getElementById(scrollerId);
    if (!el) return;

    measureScrollMargin();
    latestScrollTopRef.current = el.scrollTop;
    latestPredictedWindowRef.current = engine.estimateWindowForScrollTop(el.scrollTop);

    let rafId: number | null = null;
    let pendingIntent: PendingIntentSample | null = null;
    let pendingScroll: PendingScrollSample | null = null;
    let nativeScrollIntentArmed = false;

    const flush = () => {
      rafId = null;
      if (programmaticScrollGuardRef.current) {
        pendingIntent = null;
        pendingScroll = null;
        return;
      }
      const intent = pendingIntent;
      const scroll = pendingScroll;
      pendingIntent = null;
      pendingScroll = null;

      if (intent) {
        coordinator.dispatch({
          type: 'user-scroll-intent',
          scrollTop: intent.scrollTop,
          viewportHeight: intent.clientHeight,
          scrollMargin: scrollMarginRef.current,
          direction: intent.direction,
          source: intent.source,
        });
      }

      if (scroll) {
        const viewport = {
          scrollTop: scroll.scrollTop,
          scrollHeight: scroll.scrollHeight,
          clientHeight: scroll.clientHeight,
        };
        onViewportScroll?.(viewport);
        coordinator.dispatch({
          type: 'user-scroll',
          scrollTop: scroll.scrollTop,
          scrollHeight: scroll.scrollHeight,
          clientHeight: scroll.clientHeight,
          viewportHeight: scroll.clientHeight,
          scrollMargin: scrollMarginRef.current,
          direction: scroll.direction,
        });
        onScrollSample?.();
        evaluateFetchTriggers();
      } else if (intent) {
        evaluateFetchTriggers();
      }
    };

    const scheduleFlush = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(flush);
    };

    const queueUserScrollIntent = (
      source: UserScrollIntentSource,
      scrollTop = el.scrollTop,
      direction: VirtualScrollDirection = 'none',
    ) => {
      onUserScrollIntent?.(source);
      clearProgrammaticScrollGuard();
      pendingIntent = {
        scrollTop,
        clientHeight: el.clientHeight,
        direction,
        source,
      };
      scheduleFlush();
    };

    const armNativeScrollIntent = () => {
      onUserScrollIntent?.('scroll');
      clearProgrammaticScrollGuard();
      nativeScrollIntentArmed = true;
    };

    const disarmNativeScrollIntent = () => {
      nativeScrollIntentArmed = false;
    };

    const handleTouchIntent = () => {
      queueUserScrollIntent('touch');
    };

    const handleWheel = (event: WheelEvent) => {
      onUserScrollIntent?.('wheel');
      clearProgrammaticScrollGuard();
      const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
      const wheelDelta = getWheelDeltaY(event, el.clientHeight);
      const intendedScrollTop = Math.max(
        0,
        Math.min(maxScrollTop, el.scrollTop + wheelDelta),
      );
      const scrollDelta = intendedScrollTop - el.scrollTop;
      const direction = resolveScrollDirection(el.scrollTop, intendedScrollTop);
      latestScrollDeltaPxRef.current = scrollDelta;
      latestScrollDirectionRef.current = direction;
      latestPredictedWindowRef.current = engine.estimateWindowForScrollTop(
        intendedScrollTop + scrollDelta,
        direction,
      );
      pendingIntent = {
        scrollTop: intendedScrollTop,
        clientHeight: el.clientHeight,
        direction,
        source: 'wheel',
      };
      scheduleFlush();
    };

    const handleScroll = () => {
      const viewport = {
        scrollTop: el.scrollTop,
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
      };
      const hasUserScrollIntent = pendingIntent !== null || nativeScrollIntentArmed;
      const scrollDelta = viewport.scrollTop - latestScrollTopRef.current;
      const direction = resolveScrollDirection(latestScrollTopRef.current, viewport.scrollTop);
      latestScrollDeltaPxRef.current = scrollDelta;
      latestScrollDirectionRef.current = direction;
      latestScrollTopRef.current = viewport.scrollTop;
      latestPredictedWindowRef.current = engine.estimateWindowForScrollTop(
        viewport.scrollTop + scrollDelta,
        direction,
      );
      pendingScroll = {
        ...viewport,
        direction,
      };
      if (!pendingIntent && nativeScrollIntentArmed) {
        pendingIntent = {
          scrollTop: viewport.scrollTop,
          clientHeight: viewport.clientHeight,
          direction,
          source: 'scroll',
        };
      } else if (pendingIntent?.source === 'scroll' && nativeScrollIntentArmed) {
        pendingIntent = {
          scrollTop: viewport.scrollTop,
          clientHeight: viewport.clientHeight,
          direction,
          source: 'scroll',
        };
      }
      if (!hasUserScrollIntent) {
        onViewportScroll?.(viewport);
        return;
      }
      scheduleFlush();
    };

    el.addEventListener('scroll', handleScroll, { passive: true });
    el.addEventListener('wheel', handleWheel, { passive: true });
    el.addEventListener('pointerdown', armNativeScrollIntent, { passive: true });
    el.addEventListener('pointerup', disarmNativeScrollIntent, { passive: true });
    el.addEventListener('pointercancel', disarmNativeScrollIntent, { passive: true });
    el.addEventListener('touchmove', handleTouchIntent, { passive: true });
    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      el.removeEventListener('scroll', handleScroll);
      el.removeEventListener('wheel', handleWheel);
      el.removeEventListener('pointerdown', armNativeScrollIntent);
      el.removeEventListener('pointerup', disarmNativeScrollIntent);
      el.removeEventListener('pointercancel', disarmNativeScrollIntent);
      el.removeEventListener('touchmove', handleTouchIntent);
    };
  }, [
    scrollerId,
    clearProgrammaticScrollGuard,
    coordinator,
    engine,
    evaluateFetchTriggers,
    latestPredictedWindowRef,
    latestScrollDeltaPxRef,
    latestScrollDirectionRef,
    latestScrollTopRef,
    measureScrollMargin,
    onPinnedStateChange,
    onScrollSample,
    onUserScrollIntent,
    onViewportScroll,
    programmaticScrollGuardRef,
    scrollMarginRef,
  ]);
}
