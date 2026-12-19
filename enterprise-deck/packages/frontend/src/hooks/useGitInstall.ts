import debug from 'debug';
import { useCallback, useEffect, useRef, useState } from 'react';

import { ipcService } from '../services/IPCService';

import { toastController } from '../components/Toast/ToastController';
import { useMemoizedFn } from '../utils/useMemoizedFn';
import { logGitInstall } from './logGitInstall';

const log = debug('verdent:git-install');

export interface DiagnosticResult {
  gitInstalled: boolean;
  gitVersion: string | null;
}

export type GitInstallState =
  | 'idle'
  | 'diagnosing'
  | 'waiting-user'
  | 'checking'
  | 'installing'
  | 'failed';

export type InstallPhase =
  | 'none'
  | 'installing-git-xcode'
  | 'installing-git-winget'
  | 'verifying-installation';

export interface InstallFailureInfo {
  title: string;
  description: string;
  manualUrl: string;
}

export interface UseGitInstallOptions {
  onSuccess?: () => void;
  showSuccessToast?: boolean;
}

export interface UseGitInstallReturn {
  installState: GitInstallState;
  installPhase: InstallPhase;
  failureInfo: InstallFailureInfo | null;
  runDiagnostics: () => Promise<void>;
  startPolling: () => void;
  stopPolling: () => void;
  checkGitAndClose: () => Promise<boolean>;
  handleInstall: () => Promise<void>;
  handleCancel: () => void;
  handleRefresh: () => Promise<boolean>;
  handleViewMore: () => void;
  handleRetry: () => void;
  handleManualInstall: () => void;
}

type Platform = 'darwin' | 'win32' | 'linux';

function getManualInstallUrl(platform: Platform): string {
  switch (platform) {
    case 'darwin':
      return 'https://git-scm.com/download/mac';
    case 'win32':
      return 'https://git-scm.com/download/win';
    case 'linux':
      return 'https://git-scm.com/download/linux';
    default:
      return 'https://git-scm.com/downloads';
  }
}

export function useGitInstall(options: UseGitInstallOptions = {}): UseGitInstallReturn {
  const { onSuccess, showSuccessToast = true } = options;

  const [installState, setInstallState] = useState<GitInstallState>('idle');
  const [installPhase, setInstallPhase] = useState<InstallPhase>('none');
  const [failureInfo, setFailureInfo] = useState<InstallFailureInfo | null>(null);
  const pollingRef = useRef<NodeJS.Timeout | null>(null);
  const isPollingInFlightRef = useRef<boolean>(false);
  const platformRef = useRef<Platform>('darwin');
  const installStartTimeRef = useRef<number | null>(null);

  const stopPolling = useCallback(() => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
  }, []);

  const checkGitAndClose = useCallback(async () => {
    const version = await ipcService.gitInstall.getGitVersion();
    if (version) {
      stopPolling();
      if (installStartTimeRef.current) {
        const durationMs = Date.now() - installStartTimeRef.current;
        logGitInstall({ page: 'home', target: 'git_installing', duration: durationMs * 1000 });
        installStartTimeRef.current = null;
      }
      logGitInstall({ page: 'home', target: 'git_installed', installRes: 'success' });
      if (showSuccessToast) {
        toastController.success({
          title: `Git installed: v${version}`,
        });
      }
      setInstallState('idle');
      setInstallPhase('none');
      setFailureInfo(null);
      onSuccess?.();
      return true;
    }
    return false;
  }, [stopPolling, onSuccess, showSuccessToast]);

  const startPolling = useCallback(() => {
    stopPolling();
    pollingRef.current = setInterval(async () => {
      if (isPollingInFlightRef.current) {
        return;
      }
      isPollingInFlightRef.current = true;
      try {
        await checkGitAndClose();
      } finally {
        isPollingInFlightRef.current = false;
      }
    }, 3000);
  }, [stopPolling, checkGitAndClose]);

  const showFailure = useCallback((platform: Platform, errorMessage?: string) => {
    if (installStartTimeRef.current) {
      const duration = Date.now() - installStartTimeRef.current;
      logGitInstall({ page: 'home', target: 'git_installing', duration });
      installStartTimeRef.current = null;
    }
    logGitInstall({
      page: 'home',
      target: 'git_installed',
      installRes: 'fail',
      errorMessage: errorMessage || 'Installation failed',
    });

    const manualUrl = getManualInstallUrl(platform);

    setFailureInfo({
      title: 'Installation Unsuccessful',
      description: `This may be due to a network or system issue. You can try again, or manually install Git from: ${manualUrl}`,
      manualUrl,
    });
    setInstallState('failed');
    setInstallPhase('none');
  }, []);

  const runDiagnostics = useMemoizedFn(async () => {
    setInstallState('diagnosing');
    setFailureInfo(null);
    try {
      const [result, platform] = await Promise.all([
        ipcService.gitInstall.runDiagnostics(),
        ipcService.gitInstall.getPlatform(),
      ]);
      platformRef.current = platform;

      if (result.gitInstalled) {
        if (showSuccessToast) {
          toastController.success({
            title: result.gitVersion
              ? `Git is already installed (v${result.gitVersion})`
              : 'Git is already installed',
          });
        }
        onSuccess?.();
        return;
      }

      setInstallState('idle');
    } catch {
      setInstallState('idle');
    }
  });

  const executeMacInstall = useCallback(async (): Promise<boolean> => {
    setInstallPhase('installing-git-xcode');
    log('Installing Git via xcode-select...');
    const xcodeResult = await ipcService.gitInstall.executeInstallCommand('xcode-select');
    log('xcode-select result:', xcodeResult);
    if (xcodeResult.success) {
      setInstallPhase('verifying-installation');
    }
    return xcodeResult.success;
  }, []);

  const executeWindowsInstall = useCallback(async (): Promise<boolean> => {
    setInstallPhase('installing-git-winget');
    log('Executing Windows install via winget');
    const result = await ipcService.gitInstall.executeInstallCommand('winget');
    log('Windows install result:', result);
    if (!result.success && result.error) {
      toastController.error({
        title: 'Git installation failed',
        description: result.error,
      });
    }
    if (result.success) {
      setInstallPhase('verifying-installation');
    }
    return result.success;
  }, []);

  // Linux install (not supported yet - requires sudo/TTY which is not available in IPC context)
  // const executeLinuxInstall = useCallback(async (): Promise<boolean> => {
  //   setInstallPhase('installing-git-apt');
  //   log('Executing Linux install via apt');
  //   const aptResult = await ipcService.gitInstall.executeInstallCommand('apt');
  //   log('apt install result:', aptResult);
  //   if (aptResult.success) {
  //     setInstallPhase('verifying-installation');
  //     return true;
  //   }
  //
  //   setInstallPhase('installing-git-dnf');
  //   log('apt failed, trying dnf...');
  //   const dnfResult = await ipcService.gitInstall.executeInstallCommand('dnf');
  //   log('dnf install result:', dnfResult);
  //   if (!dnfResult.success && dnfResult.error) {
  //     toastController.error({
  //       title: 'Git installation failed',
  //       description: dnfResult.error,
  //     });
  //   }
  //   if (dnfResult.success) {
  //     setInstallPhase('verifying-installation');
  //   }
  //   return dnfResult.success;
  // }, []);

  const handleInstall = useCallback(async () => {
    installStartTimeRef.current = Date.now();
    setInstallState('installing');
    setFailureInfo(null);

    const platform = platformRef.current;

    try {
      let commandStarted = false;

      switch (platform) {
        case 'darwin':
          commandStarted = await executeMacInstall();
          break;
        case 'win32':
          commandStarted = await executeWindowsInstall();
          break;
        // Linux install (not supported yet)
        // case 'linux':
        //   commandStarted = await executeLinuxInstall();
        //   break;
        default:
          commandStarted = false;
      }

      if (commandStarted) {
        setInstallState('waiting-user');
        startPolling();
      } else {
        showFailure(platform);
      }
    } catch {
      showFailure(platform);
    }
  }, [executeMacInstall, executeWindowsInstall, startPolling, showFailure]);

  const handleCancel = useCallback(() => {
    stopPolling();
    setInstallState('idle');
    setInstallPhase('none');
    setFailureInfo(null);
  }, [stopPolling]);

  const handleRefresh = useCallback(async () => {
    setInstallState('checking');
    stopPolling();
    setFailureInfo(null);

    const found = await checkGitAndClose();
    if (!found) {
      setInstallState('idle');
    }
    return found;
  }, [stopPolling, checkGitAndClose]);

  const handleViewMore = useCallback(() => {
    const url = getManualInstallUrl(platformRef.current);
    ipcService.file.openExternal(url);
  }, []);

  const handleRetry = useCallback(() => {
    setFailureInfo(null);
    setInstallState('idle');
    handleInstall();
  }, [handleInstall]);

  const handleManualInstall = useCallback(() => {
    const url = getManualInstallUrl(platformRef.current);
    ipcService.file.openExternal(url);
    setFailureInfo(null);
    setInstallState('idle');
  }, []);

  useEffect(() => {
    return () => stopPolling();
  }, [stopPolling]);

  return {
    installState,
    installPhase,
    failureInfo,
    runDiagnostics,
    startPolling,
    stopPolling,
    checkGitAndClose,
    handleInstall,
    handleCancel,
    handleRefresh,
    handleViewMore,
    handleRetry,
    handleManualInstall,
  };
}
