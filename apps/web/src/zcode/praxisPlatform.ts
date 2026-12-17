import { ZCODE_PRODUCT_DOCS_URL } from '../productDocs.js';
import type { IPlatformService } from '@zcode/shared';
import { isDesktopShell } from '../console_auth.js';

const noop = () => {};
const emptySubscription = () => noop;

export function createPraxisPlatform(createTempTextAttachment: IPlatformService['createTempTextAttachment']): IPlatformService {
  const desktop = isDesktopShell();
  return {
    canSelectFilePath: false,
    canOpenLocalFiles: false,
    selectDirectory: async () => null,
    selectFile: async () => null,
    selectFiles: async () => [],
    getPathForFile: () => null,
    createTempTextAttachment,
    onRemoteConnectionLog: emptySubscription,
    onRemoteSessionClosed: emptySubscription,
    onRemoteSessionReconnected: emptySubscription,
    activateOrSetWorkspace: async () => ({ activated: false }),
    connectRemote: async () => ({ success: false, error: '由企业控制面统一管理远端工作区' }),
    cancelPendingRemoteConnection: async () => {},
    startWebRemoteControl: async () => {
      throw new Error('Web 远控由企业控制面托管');
    },
    stopWebRemoteControl: async () => {},
    getWebRemoteControlStatus: async () => ({ status: 'idle' }),
    onWebRemoteControlStatusChanged: emptySubscription,
    disposeRemoteSession: async () => {},
    isDockerAvailable: async () => false,
    listWSLDistros: async () => [],
    listDockerContainers: async () => [],
    listSSHConfigAliases: async () => [],
    loadMcpFromUserDirectory: async () => ({ servers: [] }),
    saveMcpToUserDirectory: async () => ({ success: false, error: 'managed_by_control_plane' }),
    migrateLegacyCommonMcp: async () => ({
      servers: {},
      totalCount: 0,
      importedCount: 0,
      skippedCount: 0,
    }),
    openExternal: (url: string) => {
      if (url === ZCODE_PRODUCT_DOCS_URL) window.dispatchEvent(new Event('praxis-help'));
      else window.open(url, '_blank', 'noopener,noreferrer');
    },
    openFeedback: async () => {},
    openCommunity: async () => {},
    canOpenCommunity: async () => false,
    openInFileManager: async () => ({ success: false, error: 'remote_only' }),
    openExternalFile: async () => ({ success: false, error: 'remote_only' }),
    registerOAuthState: noop,
    onOAuthCallback: emptySubscription,
    onPaymentCallback: emptySubscription,
    onShareImport: emptySubscription,
    notifyRendererReady: noop,
    reportTelemetryEvent: async () => {},
    reportArmsCustomEvent: async () => {},
    showTaskNotification: noop,
    syncWindowTabs: noop,
    syncWindowUnreadCount: noop,
    syncActiveTaskSession: noop,
    onFocusTab: emptySubscription,
    onNewTab: emptySubscription,
    onCloseActiveContextRequest: emptySubscription,
    onOpenBrowserUrl: emptySubscription,
    onNewTask: emptySubscription,
    onOpenWorkspace: emptySubscription,
    onWindowFullscreenChanged: emptySubscription,
    onTaskNotificationClick: emptySubscription,
    exportLogs: async () => ({ success: false, error: 'remote_only' }),
    captureWindowScreenshot: async () => null,
    clearEmbeddedBrowserData: async () => ({ success: false, error: 'remote_only' }),
    onUpdateReady: emptySubscription,
    onUpdateCheckResult: emptySubscription,
    onUpdateStateChanged: emptySubscription,
    getUpdateState: async () => ({ kind: 'idle', enabled: false }),
    downloadUpdate: async () => {},
    cancelUpdateDownload: async () => {},
    getDesktopSessionActivity: async () => ({ runningAgentSessionCount: 0 }),
    getDesktopZoomLevel: async () => ({ zoomLevel: 0 }),
    onDesktopZoomLevelChanged: emptySubscription,
    onPostUpdateReleaseNotes: emptySubscription,
    acknowledgePostUpdateReleaseNotes: async () => {},
    skipUpdateVersion: async () => {},
    quitAndInstallUpdate: async () => {},
    getInstalledEditors: async () => [],
    getFileApplications: async () => [],
    openFileWithApplication: async () => ({ success: false, error: 'not_supported' }),
    openInEditor: async () => ({ success: false, error: 'remote_only' }),
    executeDesktopCommand: async (command: string) => {
      if (command === 'showAbout') window.dispatchEvent(new Event('praxis-about'));
    },
    setApplicationLocale: async () => {},
    setTitleBarTheme: async (theme: 'system' | 'light' | 'dark') => {
      if (!desktop) return;
      try {
        const { getCurrentWindow } = await import('@tauri-apps/api/window');
        await getCurrentWindow().setTheme(theme === 'system' ? null : theme);
      } catch {
        // Ignore outside Tauri
      }
    },
    getDesktopWindowChromeState: async () => ({
      isMaximized: false,
      macOSMajorVersion: 26,
      supportsNativeRoundedCorners: desktop,
    }),
    onDesktopWindowChromeStateChanged: emptySubscription,
    getWindowControlsOverlayMetrics: () => ({ leftPaddingPx: desktop ? 96 : 0 }),
    onWindowControlsOverlayChanged: emptySubscription,
    getDeviceId: () => 'domainry-praxis-client',
  } as unknown as IPlatformService;
}
