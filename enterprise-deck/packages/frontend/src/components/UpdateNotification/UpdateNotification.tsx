import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import type { UpgradePopupConfig } from '@verdent/shared';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  beginUpdateNotificationInstall,
  endUpdateNotificationInstall,
  endUpdateNotificationInstallAfterEvent,
} from '../../services/updateInstallFeedbackOwner';
import { appViewModel } from '../AppViewModel';
import { ipcEvent } from '../../services/IPCService';
import { UpgradePopupCard } from './UpgradePopupCard';
import { logVersionUpdateTipDisplay } from './logVersionUpdateTip';

interface UpdateNotificationProps {
  popupConfig: UpgradePopupConfig;
  onCancel: () => void;
  onUpdate: () => Promise<unknown>;
}

export function UpdateNotification({ popupConfig, onCancel, onUpdate }: UpdateNotificationProps) {
  useLingui();
  const loggedVersionRef = useRef<string | null>(null);
  const installingRef = useRef(false);
  const [installing, setInstalling] = useState(false);

  useLayoutEffect(() => {
    appViewModel.setUpdateNotificationVisible(true);
    return () => appViewModel.setUpdateNotificationVisible(false);
  }, []);

  const updateInstalling = (value: boolean) => {
    installingRef.current = value;
    setInstalling(value);
  };

  useEffect(() => {
    const cleanupHandoffListener = ipcEvent.on('updater:install-handoff-stalled', () => {
      if (!installingRef.current) {
        return;
      }

      updateInstalling(false);
      appViewModel.showErrorToast(
        t`Update restart did not begin`,
        new Error(t`Verdent did not restart to install the update. Please try again.`),
      );
      endUpdateNotificationInstallAfterEvent();
    });
    const cleanupErrorListener = ipcEvent.on('updater:error', (_event, error) => {
      if (!installingRef.current) {
        return;
      }

      updateInstalling(false);
      appViewModel.showErrorToast(t`Update failed`, new Error(error.message));
      endUpdateNotificationInstallAfterEvent();
    });

    return () => {
      cleanupHandoffListener();
      cleanupErrorListener();
      endUpdateNotificationInstall();
    };
  }, []);

  useEffect(() => {
    const updateVersion = popupConfig.version;
    if (!updateVersion || loggedVersionRef.current === updateVersion) {
      return;
    }

    loggedVersionRef.current = updateVersion;
    logVersionUpdateTipDisplay(updateVersion);
  }, [popupConfig.version]);

  const handleUpdate = async () => {
    if (installingRef.current) {
      return;
    }

    beginUpdateNotificationInstall();
    updateInstalling(true);
    try {
      const result = await onUpdate();
      if (result === 'cancelled') {
        endUpdateNotificationInstall();
        updateInstalling(false);
      }
    } catch (error) {
      endUpdateNotificationInstallAfterEvent();
      if (!installingRef.current) {
        return;
      }

      updateInstalling(false);
      appViewModel.showErrorToast(t`Update failed`, error);
    }
  };

  return (
    <div className='fixed bottom-4 left-4 z-50'>
      <UpgradePopupCard
        config={popupConfig}
        installing={installing}
        onLater={onCancel}
        onInstallNow={handleUpdate}
      />
    </div>
  );
}
