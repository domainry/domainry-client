import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { cn, Tooltip } from '@verdent/design';
import {
  BrowserDesktopViewportIcon,
  BrowserMobileViewportIcon,
} from '@verdent/design/icons';
import type { BrowserViewport } from './types';

const VIEWPORT_ICONS = {
  desktop: BrowserDesktopViewportIcon,
  mobile: BrowserMobileViewportIcon,
};

function getViewportLabel(id: BrowserViewport): string {
  switch (id) {
    case 'desktop':
      return t`Desktop`;
    case 'mobile':
      return t`Mobile`;
  }
}

interface BrowserViewportSwitcherProps {
  value: BrowserViewport;
  options: BrowserViewport[];
  onChange: (next: BrowserViewport) => void;
  tooltipPlacement?: 'top' | 'bottom';
}

export function BrowserViewportSwitcher({
  value,
  options,
  onChange,
  tooltipPlacement = 'bottom',
}: BrowserViewportSwitcherProps) {
  useLingui();
  const selectedValue = options.includes(value) ? value : options[0];
  const selectedIndex = Math.max(0, options.indexOf(selectedValue));

  return (
    <div
      className='relative flex h-8 shrink-0 items-center justify-center gap-[2px] rounded-[8px] bg-black-clear-4-v2 px-[2px]'
      role='group'
      aria-label={t`Device viewport`}
    >
      <div
        aria-hidden='true'
        className='pointer-events-none absolute inset-y-[2px] left-[2px] w-7 rounded-[6px] bg-background-feed-user-background-v2 drop-shadow-[0px_2px_2px_rgba(0,0,0,0.1)] transition-transform duration-200 ease-out motion-reduce:transition-none'
        style={{ transform: `translateX(${selectedIndex * 30}px)` }}
      />
      {options.map(id => {
        const Icon = VIEWPORT_ICONS[id];
        const isSelected = selectedValue === id;
        return (
          <Tooltip
            key={id}
            content={getViewportLabel(id)}
            closeDelay={0}
            placement={tooltipPlacement}
          >
            <button
              type='button'
              className={cn(
                'relative z-10 flex size-7 items-center justify-center rounded-[6px] text-black-clear-65-v2 transition-colors',
                'focus-visible:outline-none',
                isSelected
                  ? 'text-black-clear-85-v2'
                  : 'hover:bg-black-clear-4-v2 focus-visible:bg-black-clear-4-v2',
              )}
              aria-pressed={isSelected}
              aria-label={getViewportLabel(id)}
              onClick={() => {
                if (id !== value) onChange(id);
              }}
            >
              <Icon size={16} />
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}
