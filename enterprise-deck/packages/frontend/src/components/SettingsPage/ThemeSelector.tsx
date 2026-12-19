import { Trans } from '@lingui/react/macro';
import { cn } from '@verdent/design';
import { DarkModeIcon, LightModeIcon, SystemIcon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';

import { type ThemeMode, useTheme } from '../ThemeContext';

interface ThemeSelectorProps {
  onModeChange?: (mode: ThemeMode) => void;
}

const THEME_OPTIONS: { mode: ThemeMode; icon: ReactNode; label: ReactNode }[] = [
  { mode: 'light', icon: <LightModeIcon size={20} />, label: <Trans>Light mode</Trans> },
  { mode: 'dark', icon: <DarkModeIcon size={20} />, label: <Trans>Dark mode</Trans> },
  { mode: 'system', icon: <SystemIcon size={20} />, label: <Trans>System</Trans> },
];

export const ThemeSelector = observer(({ onModeChange }: ThemeSelectorProps) => {
  const { mode, setMode } = useTheme();

  const handleModeChange = (nextMode: ThemeMode) => {
    setMode(nextMode);
    onModeChange?.(nextMode);
  };

  return (
    <div className='grid w-[372px] max-w-full grid-cols-3 gap-3'>
      {THEME_OPTIONS.map(option => (
        <button
          key={option.mode}
          type='button'
          data-testid={`settings-theme-option-${option.mode}`}
          onClick={() => handleModeChange(option.mode)}
          className={cn(
            'flex flex-1 flex-col items-center justify-center gap-1.5 rounded-[8px] border py-2.5',
            mode === option.mode
              ? // 1.2px keeps a true 1px visual weight: Chromium floors border widths to
                // whole device pixels, so plain 1px collapses to a hairline at 90% zoom
                'border-[1.2px] border-status-success-success-v2 bg-status-success-success-clear-6-v2 text-black-clear-85-v2'
              : 'border-black-clear-8-v2 text-black-clear-65-v2 hover:bg-black-clear-4-v2',
          )}
        >
          {option.icon}
          <span className='text-[12px] leading-[18px]'>{option.label}</span>
        </button>
      ))}
    </div>
  );
});
