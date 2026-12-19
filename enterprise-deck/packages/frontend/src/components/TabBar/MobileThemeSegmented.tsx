import { MonitorIcon, MoonIcon, SunIcon, type LucideIcon } from 'lucide-react';
import { observer } from 'mobx-react-lite';

import { type ThemeMode, useTheme } from '../ThemeContext';

interface SegmentItem {
  mode: ThemeMode;
  Icon: LucideIcon;
}

const SEGMENTS: SegmentItem[] = [
  { mode: 'light', Icon: SunIcon },
  { mode: 'dark', Icon: MoonIcon },
  { mode: 'system', Icon: MonitorIcon },
];

// Icon-only segmented control aligned with Figma mobile design:
// background black/clear-4 container with 2px padding, the active
// segment uses white surface + soft drop shadow.
export const MobileThemeSegmented = observer(() => {
  const { mode, setMode } = useTheme();

  return (
    <div
      className='flex w-full items-center justify-between rounded-[6px] bg-black/[0.04] p-[2px] dark:bg-white/[0.06]'
      role='radiogroup'
    >
      {SEGMENTS.map(({ mode: segMode, Icon }) => {
        const active = mode === segMode;
        return (
          <button
            key={segMode}
            type='button'
            role='radio'
            aria-checked={active}
            onClick={() => setMode(segMode)}
            className={`flex h-9 flex-1 items-center justify-center rounded-[4px] transition-colors ${
              active
                ? 'bg-white text-clear-900 shadow-[0_2px_4px_rgba(0,0,0,0.1)] dark:bg-clear-100'
                : 'text-clear-600 hover:text-clear-800'
            }`}
          >
            <Icon size={16} className='shrink-0' />
          </button>
        );
      })}
    </div>
  );
});
