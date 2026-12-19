import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ClosureIcon, MinimizeIcon, NotSelectedIcon, ReduceIcon } from '@verdent/design/icons';
import { IconButton } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';
import { ipcService } from '../../services/IPCService';

export const WindowsControls = observer(() => {
  useLingui();
  const [isMaximized, setIsMaximized] = useState(false);
  const controlButtonClassName =
    '!size-8 rounded-[8px] text-black-clear-65-v2 data-[hover=true]:bg-background-deck-leftbutton-v2 data-[hover=true]:text-black-clear-85-v2';

  useEffect(() => {
    ipcService.client.isMaximized().then(setIsMaximized);
  }, []);

  const handleMinimize = () => {
    ipcService.client.minimizeWindow();
  };

  const handleMaximize = async () => {
    await ipcService.client.maximizeWindow();
    const maximized = await ipcService.client.isMaximized();
    setIsMaximized(maximized);
  };

  const handleClose = () => {
    ipcService.client.closeWindow();
  };

  return (
    <div
      className='flex h-8 flex-none items-center gap-1'
      style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
    >
      <IconButton
        icon={<ReduceIcon size={16} />}
        onPress={handleMinimize}
        size='md'
        className={controlButtonClassName}
        title={t`Minimize`}
        aria-label={t`Minimize`}
      />
      <IconButton
        icon={isMaximized ? <MinimizeIcon size={16} /> : <NotSelectedIcon size={16} />}
        onPress={handleMaximize}
        size='md'
        className={controlButtonClassName}
        title={isMaximized ? t`Restore` : t`Maximize`}
        aria-label={isMaximized ? t`Restore` : t`Maximize`}
      />
      <IconButton
        icon={<ClosureIcon size={16} />}
        onPress={handleClose}
        size='md'
        className={controlButtonClassName}
        title={t`Close`}
        aria-label={t`Close`}
      />
    </div>
  );
});

WindowsControls.displayName = 'WindowsControls';
