import { cn } from '@verdent/design';
import type { CSSProperties, ReactNode } from 'react';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { useDeferredMeasurement } from '@/components/common/useDeferredMeasurement';

interface ScrollableTabStripProps {
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  style?: CSSProperties;
  activeItemId?: string | null;
  deferMeasurement?: boolean;
}

function getWheelScrollDistance(
  event: WheelEvent,
  viewportWidth: number,
): number {
  const dominantDelta =
    Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
  if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) return dominantDelta * 16;
  if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) return dominantDelta * viewportWidth;
  return dominantDelta;
}

/**
 * Keeps tab items at their intrinsic width and fades overflowing content at the trailing edge.
 * Actions such as More belong in children so they scroll together with the tabs.
 */
export function ScrollableTabStrip({
  children,
  className,
  contentClassName,
  style,
  activeItemId,
  deferMeasurement = false,
}: ScrollableTabStripProps) {
  const viewportRef = useRef<HTMLDivElement>(null);

  const ensureActiveItemVisible = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport || !activeItemId) return;
    const activeItem = Array.from(
      viewport.querySelectorAll<HTMLElement>('[data-tab-scroll-item-id]'),
    ).find(item => item.dataset.tabScrollItemId === activeItemId);
    if (!activeItem) return;

    const itemLeft = activeItem.offsetLeft;
    const itemRight = itemLeft + activeItem.offsetWidth;
    const visibleLeft = viewport.scrollLeft;
    const visibleRight = visibleLeft + viewport.clientWidth - 32;
    if (itemLeft < visibleLeft) {
      viewport.scrollLeft = itemLeft;
    } else if (itemRight > visibleRight) {
      viewport.scrollLeft = Math.min(
        viewport.scrollWidth - viewport.clientWidth,
        itemRight - viewport.clientWidth + 32,
      );
    }
  }, [activeItemId]);

  const scheduleEnsureActiveItemVisible = useDeferredMeasurement({
    defer: deferMeasurement,
    measure: ensureActiveItemVisible,
  });

  useLayoutEffect(() => {
    if (deferMeasurement) return;
    ensureActiveItemVisible();
  }, [deferMeasurement, ensureActiveItemVisible]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(scheduleEnsureActiveItemVisible);
    observer.observe(viewport);
    const content = viewport.firstElementChild;
    if (content) observer.observe(content);
    return () => observer.disconnect();
  }, [scheduleEnsureActiveItemVisible]);

  useEffect(() => {
    if (deferMeasurement) return;
    scheduleEnsureActiveItemVisible();
  }, [deferMeasurement, scheduleEnsureActiveItemVisible]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const handleWheel = (event: WheelEvent) => {
      const maxScrollLeft = viewport.scrollWidth - viewport.clientWidth;
      if (maxScrollLeft <= 0) return;

      const distance = getWheelScrollDistance(event, viewport.clientWidth);
      if (distance === 0) return;

      const nextScrollLeft = Math.min(
        maxScrollLeft,
        Math.max(0, viewport.scrollLeft + distance),
      );
      if (nextScrollLeft === viewport.scrollLeft) return;

      event.preventDefault();
      viewport.scrollLeft = nextScrollLeft;
    };

    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', handleWheel);
  }, []);

  return (
    <div className={cn('relative min-w-0', className)} style={style}>
      <div
        ref={viewportRef}
        role='tablist'
        data-tab-scroll-viewport='true'
        className='scrollbar-none min-w-0 overflow-x-auto overscroll-x-contain'
      >
        <div className={cn('flex w-max items-center', contentClassName)}>{children}</div>
      </div>
      <div
        aria-hidden='true'
        data-tab-scroll-fade='true'
        className='pointer-events-none absolute top-1/2 right-0 z-10 h-8 w-8 -translate-y-1/2 bg-gradient-to-l from-background-manager-background-v2 to-transparent'
      />
    </div>
  );
}
