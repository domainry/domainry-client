import type { VersionInfo } from '@verdent/main/types';
import type { UpgradePopupConfig } from '@verdent/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ipcEvent, ipcService } from '../../services/IPCService';

function createFallbackPopupConfig(version: string): UpgradePopupConfig {
  return {
    type: 'minor',
    version,
    title: {
      en: 'New update available',
      'zh-CN': '新版本已上线',
      'zh-TW': '新版本已上線',
      ja: '新しいアップデートが利用可能です',
      ko: '새 업데이트를 사용할 수 있습니다',
      es: 'Hay una nueva actualización disponible',
      pt: 'Há uma nova atualização disponível',
      fr: 'Une nouvelle mise à jour est disponible',
      de: 'Ein neues Update ist verfügbar',
      it: 'È disponibile un nuovo aggiornamento',
      tr: 'Yeni bir güncelleme mevcut',
    },
  };
}

export function useUpdateNotificationState(enabled = true) {
  const [updateReadyInfo, setUpdateReadyInfo] = useState<VersionInfo | null>(null);
  const [upgradePopupConfig, setUpgradePopupConfig] = useState<UpgradePopupConfig | null>(null);
  const configRequestIdRef = useRef(0);

  const clearReadyUpdate = useCallback(() => {
    configRequestIdRef.current += 1;
    setUpdateReadyInfo(null);
    setUpgradePopupConfig(null);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    // A newly available version invalidates any previously downloaded package.
    // Hide its notification until the replacement package is fully downloaded.
    const cleanupAvailableListener = ipcEvent.on('updater:update-available', clearReadyUpdate);
    const cleanupResetListener = ipcEvent.on('updater:state-reset', clearReadyUpdate);
    const cleanupDownloadedListener = ipcEvent.on('updater:update-downloaded', (_event, info) => {
      const configRequestId = configRequestIdRef.current + 1;
      configRequestIdRef.current = configRequestId;
      setUpgradePopupConfig(null);
      setUpdateReadyInfo(info);

      const fallback = createFallbackPopupConfig(info.latest);
      ipcService.updater
        .getUpgradePopupConfig()
        .then(config => {
          if (configRequestIdRef.current !== configRequestId) return;
          setUpgradePopupConfig(config ?? fallback);
        })
        .catch(error => {
          if (configRequestIdRef.current !== configRequestId) return;
          console.warn('[App] Failed to load upgrade popup config:', error);
          setUpgradePopupConfig(fallback);
        });
    });

    return () => {
      configRequestIdRef.current += 1;
      cleanupAvailableListener();
      cleanupResetListener();
      cleanupDownloadedListener();
    };
  }, [clearReadyUpdate, enabled]);

  return {
    clearReadyUpdate,
    updateReadyInfo,
    upgradePopupConfig,
  };
}
