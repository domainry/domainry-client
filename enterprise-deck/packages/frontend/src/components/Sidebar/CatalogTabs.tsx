import { cn } from '@verdent/design/v2';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';

interface CatalogTabsProps<T extends string> {
  tabs: readonly T[];
  active: T;
  onChange: (tab: T) => void;
  labels: Record<T, React.ReactNode>;
  tooltips?: Partial<Record<T, React.ReactNode>>;
  tooltipPlacement?: 'top' | 'bottom';
  className?: string;
}

export function CatalogTabs<T extends string>({
  tabs,
  active,
  onChange,
  labels,
  tooltips,
  tooltipPlacement = 'top',
  className,
}: CatalogTabsProps<T>) {
  const activeIndex = tabs.indexOf(active);
  const containerRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef(new Map<T, HTMLDivElement>());
  const [indicator, setIndicator] = useState<{ left: number; width: number } | null>(null);

  const updateIndicator = useCallback(() => {
    const el = tabRefs.current.get(active);
    if (!el) {
      setIndicator(null);
      return;
    }
    // offsetLeft/offsetWidth are relative to the container (position: relative),
    // so the highlight tracks each tab's real content-based size and position.
    setIndicator(current => {
      const next = { left: el.offsetLeft, width: el.offsetWidth };
      if (current && current.left === next.left && current.width === next.width) {
        return current;
      }
      return next;
    });
  }, [active]);

  useLayoutEffect(() => {
    updateIndicator();

    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateIndicator);
    observer.observe(container);
    for (const el of tabRefs.current.values()) {
      observer.observe(el);
    }
    return () => observer.disconnect();
  }, [updateIndicator]);

  return (
    <div
      ref={containerRef}
      className={cn(
        'relative flex rounded-[10px] bg-background-deck-leftbutton-v2 p-[2px]',
        className,
      )}
    >
      {activeIndex >= 0 && indicator ? (
        <div
          className='pointer-events-none absolute top-[2px] bottom-[2px] left-0 rounded-[8px] bg-background-feed-user-background-v2 drop-shadow-[0px_2px_2px_rgba(0,0,0,0.1)] transition-[transform,width] duration-200 ease-out'
          style={{
            width: `${indicator.width}px`,
            transform: `translateX(${indicator.left}px)`,
          }}
        />
      ) : null}
      {tabs.map((tab, index) => {
        const tooltip = tooltips?.[tab];
        return (
          <div
            key={tab}
            ref={el => {
              if (el) {
                tabRefs.current.set(tab, el);
              } else {
                tabRefs.current.delete(tab);
              }
            }}
            className='group relative flex min-w-max flex-1'
          >
            <button
              type='button'
              className='relative z-10 flex h-[32px] min-w-0 flex-1 items-center justify-center whitespace-nowrap px-[6px] py-[2px] text-[14px] leading-[22px] text-black-clear-85-v2'
              onClick={() => onChange(tab)}
            >
              {labels[tab]}
            </button>
            {tooltip ? (
              <>
                <div
                  className={cn(
                    'pointer-events-none absolute left-1/2 z-[51] h-1.5 w-1.5 -translate-x-1/2 rotate-45 border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 opacity-0 shadow-none transition-all duration-150 ease-out delay-500 group-hover:translate-y-0 group-hover:opacity-100',
                    tooltipPlacement === 'top'
                      ? 'bottom-[calc(100%+6px)] -translate-y-1 rounded-br-[2px] border-b-[0.5px] border-r-[0.5px]'
                      : 'top-[calc(100%+6px)] translate-y-1 rounded-tl-[2px] border-l-[0.5px] border-t-[0.5px]',
                  )}
                />
                <div
                  className={cn(
                    'pointer-events-none absolute z-50 w-[min(288px,calc(200%+4px))] rounded border-[0.5px] border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 px-1.5 py-[3px] text-[11px] leading-4 text-black-clear-65-v2 opacity-0 shadow-[0_2px_4px_rgba(0,0,0,0.1)] transition-all duration-150 ease-out delay-500 group-hover:translate-y-0 group-hover:opacity-100',
                    tooltipPlacement === 'top'
                      ? 'bottom-[calc(100%+9px)] -translate-y-1'
                      : 'top-[calc(100%+9px)] translate-y-1',
                    index === 0 ? 'left-0' : 'right-0',
                  )}
                >
                  {tooltip}
                </div>
              </>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
