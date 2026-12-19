import { Trans } from '@lingui/react/macro';
import { LoadingIcon } from '@verdent/design/icons';
import { Button } from '@verdent/design/v2';
import { useEffect, useState } from 'react';

import { ipcService } from '../../services/IPCService';

// How long to wait before offering the user a way to restart the app when
// session creation appears stuck. Tuned long enough to avoid offering restart
// during normal startup but short enough to give users a self-recovery option
// when init / createSession is permanently stuck.
const SESSION_LOADING_RESTART_TIMEOUT_MS = 30_000;

/**
 * Placeholder shown when project + workspace are ready but session is still
 * being created. After SESSION_LOADING_RESTART_TIMEOUT_MS the user is offered
 * a "Restart app" button as a self-recovery escape hatch.
 *
 * Mounted only inside the matching manager conversation branch — when session
 * arrives the parent unmounts this component so the timer is auto-cleared.
 */
export function ManagerSessionLoadingFallback() {
  const [showRestart, setShowRestart] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setShowRestart(true);
    }, SESSION_LOADING_RESTART_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className='flex-1 flex flex-col items-center justify-center gap-2'>
      <LoadingIcon size={24} className='animate-spin text-black-clear-65-v2' />
      <span className='text-[12px] leading-[18px] text-black-clear-65-v2'>
        {showRestart ? (
          <Trans>Failed to load the service. Please try restarting it.</Trans>
        ) : (
          <Trans>Getting everything ready for you…</Trans>
        )}
      </span>
      {showRestart && (
        <Button
          variant='secondary'
          size='sm'
          className='mt-2'
          onClick={() => ipcService.client.reloadApp()}
        >
          <Trans>Restart app</Trans>
        </Button>
      )}
    </div>
  );
}
