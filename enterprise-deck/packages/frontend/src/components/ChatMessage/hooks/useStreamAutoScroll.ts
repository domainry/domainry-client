import { useCallback, useEffect, useRef } from 'react';
import { useChatMessageContext } from './useChatMessageContext';

export const useStreamAutoScroll = (options: {
  nodeScrollerId: string;
  switchKey?: string;
  initialized: boolean;
  streaming: boolean;
  initialAtBottom?: boolean;
  autoScrollThreshold?: number;
}) => {
  const { session } = useChatMessageContext();
  const scrollController = session.scrollController;
  const {
    nodeScrollerId,
    switchKey = session.id,
    initialized,
    autoScrollThreshold = 16,
    streaming,
  } = options;

  const lastSwitchKeyRef = useRef<string>('');
  const internalScrollRef = useRef(false);
  const releaseInternalScrollRafIdRef = useRef<number | null>(null);
  const scrollStateRafIdRef = useRef<number | null>(null);

  const setScrollTop = (element: HTMLElement, scrollTop: number, smooth: boolean) => {
    internalScrollRef.current = true;
    if (releaseInternalScrollRafIdRef.current !== null) {
      cancelAnimationFrame(releaseInternalScrollRafIdRef.current);
    }
    if (smooth) {
      element.classList.add('smooth-scroll');
    } else {
      element.classList.remove('smooth-scroll');
    }
    element.scrollTop = scrollTop;
    releaseInternalScrollRafIdRef.current = requestAnimationFrame(() => {
      internalScrollRef.current = false;
      releaseInternalScrollRafIdRef.current = null;
    });
  };

  const syncLockState = useCallback(
    (element: HTMLElement) => {
      const { scrollTop, scrollHeight, clientHeight } = element;
      const distanceFromBottom = scrollHeight - scrollTop - clientHeight;

      if (distanceFromBottom > autoScrollThreshold) {
        scrollController.lockNodeScrollTop(nodeScrollerId, scrollTop);
        return;
      }

      scrollController.releaseNodeScrollTop(nodeScrollerId);
    },
    [autoScrollThreshold, nodeScrollerId, scrollController],
  );

  // Release scroll lock on view switch
  useEffect(() => {
    if (lastSwitchKeyRef.current !== switchKey) {
      lastSwitchKeyRef.current = switchKey;
      scrollController.releaseNodeScrollTop(nodeScrollerId);
    }
  }, [nodeScrollerId, scrollController, switchKey]);

  // Clean up RAF and lock state on unmount
  useEffect(() => {
    return () => {
      scrollController.releaseNodeScrollTop(nodeScrollerId);
      if (releaseInternalScrollRafIdRef.current !== null) {
        cancelAnimationFrame(releaseInternalScrollRafIdRef.current);
        releaseInternalScrollRafIdRef.current = null;
      }
      if (scrollStateRafIdRef.current !== null) {
        cancelAnimationFrame(scrollStateRafIdRef.current);
        scrollStateRafIdRef.current = null;
      }
    };
  }, [nodeScrollerId, scrollController]);

  // Lock/unlock on wheel and scroll events
  useEffect(() => {
    if (!initialized) return;
    const element = document.getElementById(nodeScrollerId);
    if (!element) return;

    const handleScroll = () => {
      if (internalScrollRef.current) return;
      if (scrollStateRafIdRef.current !== null) return;
      scrollStateRafIdRef.current = requestAnimationFrame(() => {
        scrollStateRafIdRef.current = null;
        if (internalScrollRef.current) return;
        syncLockState(element);
      });
    };

    const handleWheel = () => {
      if (internalScrollRef.current) return;
      syncLockState(element);
    };

    element.addEventListener('scroll', handleScroll, { passive: true });
    element.addEventListener('wheel', handleWheel, { passive: true });

    return () => {
      if (scrollStateRafIdRef.current !== null) {
        cancelAnimationFrame(scrollStateRafIdRef.current);
        scrollStateRafIdRef.current = null;
      }
      element.removeEventListener('scroll', handleScroll);
      element.removeEventListener('wheel', handleWheel);
    };
  }, [initialized, nodeScrollerId, syncLockState]);

  // Restore scroll position when locked position changes
  useEffect(() => {
    if (!initialized) return;
    const element = document.getElementById(nodeScrollerId);
    if (!element) return;

    const lockedTop = scrollController.getLockedScrollTop(nodeScrollerId);
    if (lockedTop !== undefined) {
      setScrollTop(element, lockedTop, false);
    }
  }, [initialized, nodeScrollerId, scrollController]);

    // During streaming: scroll-to-bottom is handled by the active feed scroller.
  useEffect(() => {
    if (!streaming) return;
    // Scroll-to-bottom is handled by the active feed scroller.
  }, [streaming, nodeScrollerId, scrollController, autoScrollThreshold, initialized]);
};
