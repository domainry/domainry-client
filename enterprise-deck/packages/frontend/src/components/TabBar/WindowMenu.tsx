import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { VerdentLogoIcon } from '@verdent/design/icons';
import { Popover, PopoverTrigger } from '@verdent/design/v2';
import { ChevronDown } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { ipcService } from '../../services/IPCService';
import { isWindows } from '../../utils/platform';
import {
  MenuDivider,
  MenuItem,
  MenuPopoverContent,
} from '../common/PopoverMenu';

export const WindowMenu = observer(() => {
  useLingui();
  const [isOpen, setIsOpen] = useState(false);

  const handleAction = (key: string) => {
    setIsOpen(false);
    switch (key) {
      case 'about':
        ipcService.client.showAbout();
        break;
      case 'settings':
        ipcService.client.openSettings();
        break;
      case 'reload':
        ipcService.client.reloadWindow();
        break;
      case 'devtools':
        ipcService.client.toggleDevTools();
        break;
    }
  };

  return (
    <Popover
      placement='bottom-start'
      offset={4}
      triggerScaleOnOpen={false}
      isOpen={isOpen}
      onOpenChange={setIsOpen}
    >
      <PopoverTrigger>
        <button
          className='ml-1.5 flex h-8 items-center gap-0.5 rounded-[8px] px-1.5 transition-colors hover:bg-background-deck-leftbutton-v2 active:scale-[0.97] group'
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
          aria-label={t`Application menu`}
        >
          <VerdentLogoIcon className='w-5 h-5' />
          <ChevronDown size={12} strokeWidth={2} />
        </button>
      </PopoverTrigger>
      <MenuPopoverContent>
        <div className='flex h-[24px] items-center px-[6px] text-[11px] leading-none text-black-clear-35-v2'>
          <Trans>Verdent</Trans>
        </div>
        <MenuItem
          label={<Trans>About Verdent</Trans>}
          onClick={() => handleAction('about')}
        />
        <MenuItem
          label={<Trans>Settings</Trans>}
          endContent={
            isWindows() ? undefined : (
              <span className='text-[11px] text-black-clear-35-v2'>⌘,</span>
            )
          }
          onClick={() => handleAction('settings')}
        />
        <MenuDivider />
        <div className='flex h-[24px] items-center px-[6px] text-[11px] leading-none text-black-clear-35-v2'>
          <Trans>View</Trans>
        </div>
        <MenuItem label={<Trans>Reload</Trans>} onClick={() => handleAction('reload')} />
        <MenuItem
          label={<Trans>Developer Tools</Trans>}
          endContent={
            isWindows() ? undefined : (
              <span className='text-[11px] text-black-clear-35-v2'>⌘⌥I</span>
            )
          }
          onClick={() => handleAction('devtools')}
        />
      </MenuPopoverContent>
    </Popover>
  );
});

WindowMenu.displayName = 'WindowMenu';
