import { ScrollShadow } from '@verdent/design';
import { forwardRef, PropsWithChildren, useImperativeHandle, useRef, WheelEvent } from 'react';

interface HorizontalScrollProps extends PropsWithChildren {
  className?: string;
  showScrollShadow?: boolean;
  /**
   * 垂直滚轮转成水平滚动时的倍率
   * 一般触控板 delta 比较小，可以略微放大
   */
  verticalToHorizontalFactor?: number;
}

export const HorizontalScroll = forwardRef<HTMLDivElement | null, HorizontalScrollProps>(
  (
    { children, className = '', showScrollShadow = false, verticalToHorizontalFactor = 1 },
    ref,
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    useImperativeHandle(ref, () => containerRef.current as HTMLDivElement, []);

    const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
      const container = containerRef.current;
      if (!container) return;

      const { deltaX, deltaY } = e;

      const hasHorizontalScroll = container.scrollWidth > container.clientWidth;
      if (!hasHorizontalScroll) return;

      const isAtStart = container.scrollLeft <= 0;
      const isAtEnd = container.scrollLeft >= container.scrollWidth - container.clientWidth - 1;

      if (Math.abs(deltaY) > Math.abs(deltaX)) {
        const scrollAmount = deltaY * verticalToHorizontalFactor;

        if ((scrollAmount < 0 && isAtStart) || (scrollAmount > 0 && isAtEnd)) {
          return;
        }

        container.scrollLeft += scrollAmount;
      } else if (deltaX !== 0) {
        if ((deltaX < 0 && isAtStart) || (deltaX > 0 && isAtEnd)) {
          return;
        }
        container.scrollLeft += deltaX;
      }
    };

    return (
      <ScrollShadow
        orientation='horizontal'
        hideScrollBar
        isEnabled={showScrollShadow}
        size={24}
        ref={containerRef}
        onWheel={handleWheel}
        className={[
          'relative',
          'overflow-x-auto',
          'overflow-y-hidden',
          'whitespace-nowrap',
          className,
        ].join(' ')}
      >
        {children}
      </ScrollShadow>
    );
  },
);
