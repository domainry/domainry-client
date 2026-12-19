import { useEffect, useRef, type RefObject } from 'react';

import type { ViewportCoordinator } from '../coordinator/ViewportCoordinator';

interface UseViewportResizeObserverOptions {
  scrollerId: string;
  coordinator: ViewportCoordinator;
  measureScrollMargin: () => void;
  scrollMarginRef: RefObject<number>;
  bottomMarginRef: RefObject<number>;
}

export function useViewportResizeObserver({
  scrollerId,
  coordinator,
  measureScrollMargin,
  scrollMarginRef,
  bottomMarginRef,
}: UseViewportResizeObserverOptions): void {
  const viewportSizeRef = useRef<{ width: number; height: number } | null>(null);

  useEffect(() => {
    const scroller = document.getElementById(scrollerId);
    if (!scroller) return;

    viewportSizeRef.current = {
      width: scroller.clientWidth,
      height: scroller.clientHeight,
    };

    const viewportResizeObserver = new ResizeObserver(() => {
      const nextSize = {
        width: scroller.clientWidth,
        height: scroller.clientHeight,
      };
      const previousSize = viewportSizeRef.current;
      viewportSizeRef.current = nextSize;

      if (
        previousSize &&
        previousSize.width === nextSize.width &&
        previousSize.height === nextSize.height
      ) {
        return;
      }
      if (!previousSize) return;

      measureScrollMargin();
      coordinator.dispatch({
        type: 'viewport-metrics-changed',
        scrollTop: scroller.scrollTop,
        viewportHeight: scroller.clientHeight,
        scrollMargin: scrollMarginRef.current ?? 0,
        bottomMargin: bottomMarginRef.current ?? 0,
      });
    });

    viewportResizeObserver.observe(scroller);
    return () => {
      viewportResizeObserver.disconnect();
    };
  }, [bottomMarginRef, coordinator, measureScrollMargin, scrollerId, scrollMarginRef]);
}
