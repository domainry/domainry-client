import { t } from '@lingui/core/macro';
import { useEffect, useRef, useState } from 'react';

import { toastController } from '@/components/Toast';
import {
  endUpdateNotificationInstallAfterEvent,
  isUpdateNotificationInstallInProgress,
} from '../../services/updateInstallFeedbackOwner';
import { ipcEvent, ipcService } from '../../services/IPCService';

export type DesktopUpdateState =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'installing'
  | 'error';

export interface DesktopDownloadProgress {
  bytesPerSecond: number;
  percent: number;
  transferred: number;
  total: number;
}


export function useDesktopUpdater(enabled = true) {
  const [currentVersion, setCurrentVersion] = useState<string | null>(null);
  const [updateState, setUpdateState] = useState<DesktopUpdateState>('idle');
  const [downloadProgress, setDownloadProgress] =
    useState<DesktopDownloadProgress | null>(null);
  const [latestVersion, setLatestVersion] = useState<string | null>(null);

  const userInitiatedCheckRef = useRef(false);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearResetTimer = () => {
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
  };


  const scheduleResetToIdle = () => {
    clearResetTimer();
    resetTimerRef.current = setTimeout(() => setUpdateState('idle'), 3000);
  };

  useEffect(() => {
    ipcService.client
      .getVersion()
      .then(setCurrentVersion)
      .catch(error => {
        console.warn('Failed to get current version:', error);
        setCurrentVersion('');
      });

    if (!enabled) return;

    ipcService.updater
      .getCurrentUpdateState()
      .then(currentState => {
        setUpdateState(currentState.state);
        setDownloadProgress(currentState.downloadProgress ?? null);
        setLatestVersion(currentState.latestVersion ?? null);
      })
      .catch(error => {
        console.warn('Failed to get current update state:', error);
      });

    const cleanupFns: Array<() => void> = [];

    cleanupFns.push(
      ipcEvent.on('updater:checking-for-update', () => {
        setUpdateState('checking');
      }),
      ipcEvent.on('updater:update-available', (_event, info) => {
        setUpdateState('available');
        setLatestVersion(info.latest);
      }),
      ipcEvent.on('updater:update-not-available', () => {
        setUpdateState('idle');
        if (!userInitiatedCheckRef.current) {
          return;
        }

        userInitiatedCheckRef.current = false;
        ipcService.client.getVersion().then(version => {
          toastController.info({
            title: t`No updates available`,
            description: `${t`Verdent is up to date. You are currently using the latest version`} ${version}.`,
            timeout: 5000,
          });
        });
      }),
      ipcEvent.on('updater:download-progress', (_event, progress) => {
        setUpdateState('downloading');
        setDownloadProgress(progress);
      }),
      ipcEvent.on('updater:differential-download', (_event, info) => {
        setUpdateState('downloading');
        setDownloadProgress(info.progress);
      }),
      ipcEvent.on('updater:update-downloaded', (_event, info) => {
        setUpdateState('downloaded');
        setDownloadProgress(null);
        setLatestVersion(info.latest);
      }),
      ipcEvent.on('updater:install-handoff-stalled', () => {
        setUpdateState('downloaded');
        if (isUpdateNotificationInstallInProgress()) {
          endUpdateNotificationInstallAfterEvent();
          return;
        }

        toastController.error({
          title: t`Update restart did not begin`,
          description: t`Verdent did not restart to install the update. Please try again.`,
          timeout: 5000,
        });
      }),
      ipcEvent.on('updater:error', (_event, error) => {
        setUpdateState('error');
        if (isUpdateNotificationInstallInProgress()) {
          endUpdateNotificationInstallAfterEvent();
          scheduleResetToIdle();
          return;
        }

        toastController.error({
          title: t`Update failed`,
          description: error.message || t`An error occurred during update`,
          timeout: 5000,
        });
        scheduleResetToIdle();
      }),
      ipcEvent.on('updater:download-cancelled', () => {
        setUpdateState('idle');
        setDownloadProgress(null);
        toastController.info({
          title: t`Download cancelled`,
          description: t`Update download has been cancelled.`,
          timeout: 3000,
        });
      }),
      ipcEvent.on('updater:download-stalled', (_event, info) => {
        setUpdateState('idle');
        setDownloadProgress(null);
        toastController.error({
          title: t`Download stalled`,
          description: info.reason || t`Download stopped due to no activity. Please try again.`,
          timeout: 5000,
        });
      }),
    );

    return () => {
      cleanupFns.forEach(cleanup => cleanup());
      clearResetTimer();
    };
  }, [enabled]);

  const checkForUpdates = async () => {
    clearResetTimer();
    setUpdateState('checking');
    userInitiatedCheckRef.current = true;

    try {
      const versionInfo = await ipcService.updater.checkForUpdates();
      if (versionInfo.hasUpdate) {
        setUpdateState('available');
        setLatestVersion(versionInfo.latest);
        userInitiatedCheckRef.current = false;
      }
    } catch (error) {
      console.error('Failed to check for updates:', error);
      setUpdateState('error');
      userInitiatedCheckRef.current = false;
      scheduleResetToIdle();
    }
  };

  const downloadUpdate = async () => {
    try {
      await ipcService.updater.downloadUpdate();
    } catch (error) {
      console.error('Failed to download update:', error);
      setUpdateState('error');
      scheduleResetToIdle();
    }
  };

  const installUpdate = async () => {
    clearResetTimer();
    setUpdateState('installing');

    try {
      const result = await ipcService.updater.installUpdate();
      if (result === 'cancelled') {
        setUpdateState('downloaded');
      }
    } catch (error) {
      console.error('Failed to install update:', error);
      setUpdateState('error');
      scheduleResetToIdle();
    }
  };

  const cancelDownload = async () => {
    try {
      await ipcService.updater.cancelDownload();
    } catch (error) {
      console.error('Failed to cancel download:', error);
      toastController.error({
        title: t`Cancel failed`,
        description: t`Failed to cancel the download. Please try again.`,
        timeout: 3000,
      });
    }
  };

  return {
    currentVersion,
    updateState,
    downloadProgress,
    latestVersion,
    checkForUpdates,
    downloadUpdate,
    installUpdate,
    cancelDownload,
  };
}

export type DesktopUpdaterController = ReturnType<typeof useDesktopUpdater>;
