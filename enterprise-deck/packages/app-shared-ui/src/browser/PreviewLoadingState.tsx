import { type CSSProperties, useEffect, useRef } from 'react';
import './PreviewLoadingState.css';

interface PreviewLoadingStateProps {
  state?: 'loading' | 'building' | 'error';
  message?: string;
}

function styleIndex(n: number) {
  return { '--i': n } as CSSProperties;
}

function SkeletonCycle() {
  return (
    <>
      <div className='flex items-center gap-[8px]'>
        <div className='skeleton-box h-[50px] w-[60px] rounded-[8px]' style={styleIndex(0)} />
        <div className='skeleton-box h-[50px] w-[58px] rounded-[8px]' style={styleIndex(1)} />
        <div className='skeleton-box h-[50px] w-[58px] rounded-[8px]' style={styleIndex(2)} />
      </div>
      <div className='flex flex-col gap-[10px] px-[2px]'>
        <div className='skeleton-bar h-[8px] w-[148px] rounded-[4px]' style={styleIndex(0)} />
        <div className='skeleton-bar h-[8px] w-[78px] rounded-[4px]' style={styleIndex(1)} />
      </div>
      <div>
        <div className='skeleton-box h-[72px] w-[92px] rounded-[8px]' style={styleIndex(0)} />
      </div>
      <div className='flex flex-col gap-[10px] px-[2px]'>
        <div className='skeleton-bar h-[8px] w-[113px] rounded-[4px]' style={styleIndex(0)} />
        <div className='skeleton-bar h-[8px] w-[78px] rounded-[4px]' style={styleIndex(1)} />
      </div>
      <div className='flex items-center gap-[8px]'>
        <div className='skeleton-box h-[50px] w-[60px] rounded-[8px]' style={styleIndex(0)} />
        <div className='skeleton-box h-[50px] w-[58px] rounded-[8px]' style={styleIndex(1)} />
      </div>
      <div className='flex flex-col gap-[10px] px-[2px]'>
        <div className='skeleton-bar h-[8px] w-[148px] rounded-[4px]' style={styleIndex(0)} />
        <div className='skeleton-bar h-[8px] w-[78px] rounded-[4px]' style={styleIndex(1)} />
      </div>
    </>
  );
}

export function PreviewLoadingState({
  state = 'loading',
  message,
}: PreviewLoadingStateProps) {
  const clipRef = useRef<HTMLDivElement>(null);
  const cycleRef = useRef<HTMLDivElement>(null);
  const isError = state === 'error';
  const displayMessage =
    message ??
    (state === 'building' ? 'Building your app...' : isError ? 'Preview failed' : undefined);

  useEffect(() => {
    const el = clipRef.current;
    if (!el || isError) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const gap = 10;
    const speed = 42;
    let raf = 0;
    let last = 0;
    const step = (now: number) => {
      if (last) {
        el.scrollTop += (speed * (now - last)) / 1000;
        const period = (cycleRef.current?.offsetHeight ?? 0) + gap;
        if (period > 0 && el.scrollTop >= period) el.scrollTop -= period;
      }
      last = now;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [isError]);

  return (
    <div
      className='verdent-preview-skeleton flex w-full items-center justify-center p-6'
      data-state={state}
    >
      <div className='flex w-[220px] flex-col items-center'>
        <div className='relative h-[170px] w-[220px]'>
          <div
            className='absolute left-0 top-0 h-[170px] w-[220px] rounded-[16px]'
            style={{ backgroundColor: 'var(--skeleton-card)' }}
          />
          <div
            className='absolute left-[6px] top-[6px] flex h-[158px] w-[208px] flex-col overflow-hidden rounded-[10px] pt-[8px]'
            style={{ backgroundColor: 'var(--skeleton-inner)' }}
          >
            <div className='flex flex-col gap-[8px]'>
              <div className='flex items-center gap-[4px] px-[8px]'>
                <div
                  className='h-[8px] w-[8px] rounded-full'
                  style={{ backgroundColor: 'var(--skeleton-dot)' }}
                />
                <div
                  className='h-[8px] w-[8px] rounded-full'
                  style={{ backgroundColor: 'var(--skeleton-dot)' }}
                />
                <div
                  className='h-[8px] w-[8px] rounded-full'
                  style={{ backgroundColor: 'var(--skeleton-dot)' }}
                />
              </div>
              <div
                ref={clipRef}
                className='skeleton-clip relative h-[134px] w-[208px] overflow-hidden'
              >
                <div className='flex flex-col gap-[10px] pl-[8px]'>
                  <div ref={cycleRef} className='flex flex-col gap-[10px]'>
                    <SkeletonCycle />
                  </div>
                  <div className='flex flex-col gap-[10px]'>
                    <SkeletonCycle />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        {displayMessage ? (
          <p
            className='mt-[16px] max-w-[220px] text-center text-[14px] leading-[150%]'
            style={{
              color: 'var(--skeleton-text)',
              fontFamily: '"SF Pro", -apple-system, BlinkMacSystemFont, sans-serif',
            }}
          >
            {displayMessage}
          </p>
        ) : null}
      </div>
    </div>
  );
}
