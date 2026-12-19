import { cn } from '@verdent/design';
import { ArrowLeftIcon, ArrowRightIcon } from '@verdent/design/icons';
import type { ComponentPropsWithoutRef, CSSProperties } from 'react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

type HorizontalFade = 'none' | 'start' | 'end' | 'both';

const FADE_SIZE = 64;
const SCROLL_DISTANCE_RATIO = 0.75;
const MIN_SCROLL_DISTANCE = 160;

function getMaskImage(fade: HorizontalFade): string | undefined {
  switch (fade) {
    case 'start':
      return `linear-gradient(to right, transparent 0, black ${FADE_SIZE}px, black 100%)`;
    case 'end':
      return `linear-gradient(to right, black 0, black calc(100% - ${FADE_SIZE}px), transparent 100%)`;
    case 'both':
      return `linear-gradient(to right, transparent 0, black ${FADE_SIZE}px, black calc(100% - ${FADE_SIZE}px), transparent 100%)`;
    default:
      return undefined;
  }
}

export function HorizontalFadeScroll({
  children,
  className,
  onScroll,
  style,
  ...props
}: ComponentPropsWithoutRef<'div'>) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [fade, setFade] = useState<HorizontalFade>('none');

  const updateFade = useCallback(() => {
    const element = scrollRef.current;
    if (!element) return;

    const maxScrollLeft = Math.max(0, element.scrollWidth - element.clientWidth);
    const hasStartOverflow = element.scrollLeft > 1;
    const hasEndOverflow = element.scrollLeft < maxScrollLeft - 1;
    const nextFade = hasStartOverflow
      ? hasEndOverflow
        ? 'both'
        : 'start'
      : hasEndOverflow
        ? 'end'
        : 'none';

    setFade(currentFade => (currentFade === nextFade ? currentFade : nextFade));
  }, []);

  useLayoutEffect(updateFade, [children, updateFade]);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateFade);
    observer.observe(element);
    return () => observer.disconnect();
  }, [updateFade]);

  const maskImage = getMaskImage(fade);
  const maskStyle: CSSProperties = maskImage
    ? { WebkitMaskImage: maskImage, maskImage }
    : {};
  const hasStartOverflow = fade === 'start' || fade === 'both';
  const hasEndOverflow = fade === 'end' || fade === 'both';

  const handleArrowScroll = useCallback((direction: 'backward' | 'forward') => {
    const element = scrollRef.current;
    if (!element) return;

    const distance = Math.max(
      MIN_SCROLL_DISTANCE,
      element.clientWidth * SCROLL_DISTANCE_RATIO,
    );
    element.scrollBy({
      left: direction === 'backward' ? -distance : distance,
      behavior: 'smooth',
    });
  }, []);

  return (
    <div className='relative min-w-0 flex-1'>
      <div
        {...props}
        ref={scrollRef}
        data-horizontal-scroll-fade={fade}
        className={cn(
          'scrollbar-none min-w-0 touch-pan-x overflow-x-auto overscroll-x-contain',
          className,
        )}
        style={{ ...style, ...maskStyle }}
        onScroll={event => {
          updateFade();
          onScroll?.(event);
        }}
      >
        {children}
      </div>
      {hasStartOverflow ? (
        <button
          type='button'
          aria-label='Scroll categories left'
          onClick={() => handleArrowScroll('backward')}
          className='absolute top-1/2 left-0 z-[1] flex size-6 -translate-y-1/2 items-center justify-center rounded-full border-[0.5px] border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 text-black-clear-55-v2 shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)] backdrop-blur-[15px] transition-[background-color,color] hover:bg-black-clear-4-v2 hover:text-black-clear-85-v2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black-clear-45-v2'
        >
          <ArrowLeftIcon size={12} aria-hidden='true' />
        </button>
      ) : null}
      {hasEndOverflow ? (
        <button
          type='button'
          aria-label='Scroll categories right'
          onClick={() => handleArrowScroll('forward')}
          className='absolute top-1/2 right-0 z-[1] flex size-6 -translate-y-1/2 items-center justify-center rounded-full border-[0.5px] border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 text-black-clear-55-v2 shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)] backdrop-blur-[15px] transition-[background-color,color] hover:bg-black-clear-4-v2 hover:text-black-clear-85-v2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black-clear-45-v2'
        >
          <ArrowRightIcon size={12} aria-hidden='true' />
        </button>
      ) : null}
    </div>
  );
}
