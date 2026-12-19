import { t } from '@lingui/core/macro';
import { TerminalIcon } from '@verdent/design/icons';
import { ShortcutTooltipContent, Tooltip } from '@verdent/design/v2';
import type { CSSProperties } from 'react';
import { appController } from '../../../models/AppController';

interface TerminalToggleButtonProps {
  open: boolean;
  onToggle: () => void;
}

export function TerminalToggleButton({ open, onToggle }: TerminalToggleButtonProps) {
  const label = t`Terminal`;
  const shortcut = appController.shortcut.formatPrimary('workbench.terminal.toggle');

  return (
    <Tooltip
      content={<ShortcutTooltipContent label={label} shortcut={shortcut} />}
      placement='bottom'
    >
      <button
        type='button'
        aria-label={shortcut ? `${label} (${shortcut})` : label}
        className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-[8px] transition-colors ${open ? 'bg-background-deck-leftbutton-v2 text-black-clear-85-v2' : 'text-black-clear-65-v2 hover:bg-background-deck-leftbutton-v2 hover:text-black-clear-85-v2'}`}
        style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
        onClick={onToggle}
      >
        <TerminalIcon size={16} />
      </button>
    </Tooltip>
  );
}
