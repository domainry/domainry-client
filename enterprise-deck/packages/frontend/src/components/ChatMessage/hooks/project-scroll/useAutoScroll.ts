import type { MutableRefObject } from 'react';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import type { FeedScrollIntentSource } from '@/components/FeedScroll/feedScrollIntent';
import { useChatMessageContext } from '../useChatMessageContext';
import { BOTTOM_PIN_THRESHOLD_PX, USER_SCROLL_INTENT_GRACE_MS } from './constants';

export type ProgrammaticScrollIntent = 'bottom' | 'restore';

export function useAutoScroll(options: {
  nodeScrollerId: string;
  initialized: boolean;
  streaming: boolean;
  initialAtBottom?: boolean;
  autoScrollThreshold?: number;
  sessionSwitchTimeRef: MutableRefObject<number>;
}): {
  programmaticScrollIntentRef: MutableRefObject<ProgrammaticScrollIntent | null>;
  scrollToBottom: () => void;
  writeScrollTop: (
    element: HTMLElement,
    scrollTop: number,
    intent: ProgrammaticScrollIntent,
  ) => void;
} {
  const { session } = useChatMessageContext();
  const scrollController = session.scrollController;
  const {
    nodeScrollerId,
    initialized,
    initialAtBottom = false,
    autoScrollThreshold = BOTTOM_PIN_THRESHOLD_PX,
    streaming,
    sessionSwitchTimeRef,
  } = options;

  const programmaticScrollIntentRef = useRef<ProgrammaticScrollIntent | null>(null);
  const releaseInternalScrollRafIdRef = useRef<number | null>(null);
  const userDetachIntentAtRef = useRef<number | null>(null);
  const lastTouchYRef = useRef<number | null>(null);

  const isDetachedFromBottom = useCallback(
    () => scrollController.isNodeLocked(nodeScrollerId),
    [nodeScrollerId, scrollController],
  );

  const detachFromBottom = useCallback(
    (scrollTop: number) => {
      scrollController.lockNodeScrollTop(nodeScrollerId, scrollTop);
    },
    [nodeScrollerId, scrollController],
  );

  const pinToBottom = useCallback(() => {
    userDetachIntentAtRef.current = null;
    scrollController.releaseNodeScrollTop(nodeScrollerId);
  }, [nodeScrollerId, scrollController]);

  const readUserDetachIntent = useCallback((consume = false) => {
    const intentAt = userDetachIntentAtRef.current;
    if (intentAt === null) return false;
    if (Date.now() - intentAt > USER_SCROLL_INTENT_GRACE_MS) {
      userDetachIntentAtRef.current = null;
      return false;
    }
    if (consume) {
      userDetachIntentAtRef.current = null;
    }
    return true;
  }, []);

  const recordUserDetachIntent = useCallback((_source: FeedScrollIntentSource) => {
    userDetachIntentAtRef.current = Date.now();
  }, []);

  const writeScrollTop = useCallback(
    (element: HTMLElement, scrollTop: number, intent: ProgrammaticScrollIntent) => {
      programmaticScrollIntentRef.current = intent;
      if (releaseInternalScrollRafIdRef.current !== null) {
        cancelAnimationFrame(releaseInternalScrollRafIdRef.current);
      }
      element.classList.remove('smooth-scroll');
      element.scrollTop = scrollTop;
      releaseInternalScrollRafIdRef.current = requestAnimationFrame(() => {
        programmaticScrollIntentRef.current = null;
        releaseInternalScrollRafIdRef.current = null;
      });
    },
    [],
  );

  const scrollToBottom = useCallback(() => {
    pinToBottom();
    const element = document.getElementById(nodeScrollerId);
    if (!element) return;
    writeScrollTop(element, element.scrollHeight, 'bottom');
  }, [nodeScrollerId, pinToBottom, writeScrollTop]);

  const syncPinnedStateFromViewport = useCallback(
    (element: HTMLElement, hasUserDetachIntent: boolean) => {
      const { scrollTop, scrollHeight, clientHeight } = element;
      const distanceFromBottom = scrollHeight - scrollTop - clientHeight;

      if (hasUserDetachIntent || distanceFromBottom > autoScrollThreshold) {
        detachFromBottom(scrollTop);
        return;
      }

      pinToBottom();
    },
    [autoScrollThreshold, detachFromBottom, pinToBottom],
  );

  // Scroll/wheel event listeners for pinned/detached state
  useEffect(() => {
    if (!initialized) return;
    const element = document.getElementById(nodeScrollerId);
    if (!element) return;

    const handleScroll = () => {
      const hasUserDetachIntent = readUserDetachIntent(true);
      if (programmaticScrollIntentRef.current !== null && !hasUserDetachIntent) return;
      if (Date.now() - sessionSwitchTimeRef.current < 300) return;
      syncPinnedStateFromViewport(element, hasUserDetachIntent);
    };

    const handleWheel = (event: WheelEvent) => {
      if (event.deltaY < 0) {
        recordUserDetachIntent('wheel');
      }
      if (Date.now() - sessionSwitchTimeRef.current < 300) {
        sessionSwitchTimeRef.current = 0;
      }
    };

    const handleTouchStart = (event: TouchEvent) => {
      lastTouchYRef.current = event.touches[0]?.clientY ?? null;
    };

    const handleTouchMove = (event: TouchEvent) => {
      const nextY = event.touches[0]?.clientY;
      const lastY = lastTouchYRef.current;
      if (nextY === undefined || lastY === null) return;
      const deltaY = nextY - lastY;
      lastTouchYRef.current = nextY;
      if (deltaY === 0) return;
      if (deltaY > 0) {
        recordUserDetachIntent('touch');
      }
      if (Date.now() - sessionSwitchTimeRef.current < 300) {
        sessionSwitchTimeRef.current = 0;
      }
    };

    const handleTouchEnd = () => {
      lastTouchYRef.current = null;
    };

    element.addEventListener('scroll', handleScroll, { passive: true });
    element.addEventListener('wheel', handleWheel, { passive: true });
    element.addEventListener('touchstart', handleTouchStart, { passive: true });
    element.addEventListener('touchmove', handleTouchMove, { passive: true });
    element.addEventListener('touchend', handleTouchEnd, { passive: true });
    element.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    return () => {
      element.removeEventListener('scroll', handleScroll);
      element.removeEventListener('wheel', handleWheel);
      element.removeEventListener('touchstart', handleTouchStart);
      element.removeEventListener('touchmove', handleTouchMove);
      element.removeEventListener('touchend', handleTouchEnd);
      element.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [
    initialized,
    nodeScrollerId,
    readUserDetachIntent,
    recordUserDetachIntent,
    sessionSwitchTimeRef,
    syncPinnedStateFromViewport,
  ]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      pinToBottom();
      if (releaseInternalScrollRafIdRef.current !== null) {
        cancelAnimationFrame(releaseInternalScrollRafIdRef.current);
        releaseInternalScrollRafIdRef.current = null;
      }
    };
  }, [pinToBottom]);

  // Initial scroll-to-bottom follows output only while the viewport remains pinned.
  useLayoutEffect(() => {
    if (!initialized) return;
    if (!initialAtBottom) return;
    if (isDetachedFromBottom()) return;
    scrollToBottom();
  }, [initialized, initialAtBottom, isDetachedFromBottom, scrollToBottom, streaming]);

  // RAF streaming auto-scroll
  useEffect(() => {
    if (!streaming || !initialized) return;
    const element = document.getElementById(nodeScrollerId);
    if (!element) return;

    let rafId: number | null = null;
    let lastScrollHeight = -1;

    const tick = () => {
      if (!isDetachedFromBottom() && !readUserDetachIntent()) {
        const nextScrollHeight = element.scrollHeight;
        if (nextScrollHeight !== lastScrollHeight) {
          lastScrollHeight = nextScrollHeight;
          const nextScrollTop = Math.max(0, nextScrollHeight - element.clientHeight);
          if (Math.abs(element.scrollTop - nextScrollTop) > 0.5) {
            writeScrollTop(element, nextScrollTop, 'bottom');
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [
    initialized,
    isDetachedFromBottom,
    nodeScrollerId,
    readUserDetachIntent,
    writeScrollTop,
    streaming,
  ]);

  return {
    programmaticScrollIntentRef,
    scrollToBottom,
    writeScrollTop,
  };
}
