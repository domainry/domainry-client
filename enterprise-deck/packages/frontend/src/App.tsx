import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { registerSkillImportAdapter } from '@verdent/app-shared-ui/skill-import';
import { Spinner, VerdentDesignProvider } from '@verdent/design';
import { MessageProvider } from '@verdent/design/v2';
import clsx from 'clsx';
import { reaction } from 'mobx';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo, useRef } from 'react';
import { appViewModel } from './components/AppViewModel';
import { ContextMenuPortal } from './components/ContextMenuPortal';
import { EnterpriseLoginPage } from './components/EnterpriseLoginPage';
import { registerAllTabDescriptors } from './components/FileEditor/registry';
import { logManagerStartupStage } from './components/HomePage/managerStartupTelemetry';
import { LowDiskSpaceDialog } from './components/LowDiskSpaceDialog';
import { AddGitAuthorModal } from './components/Modals/AddGitAuthorModal';
import { DevUpdateGuideModal } from './components/Modals/DevUpdateGuideModal';
import { InstallGitModal } from './components/Modals/InstallGitModal';
import { PortalHost } from './components/PortalHost';
import { CreateProjectModal } from './components/ProjectAdd/CreateProjectModal';

import { ProjectSettingsModalHost } from './components/ProjectPage/ProjectSettingsModalHost';
import { RemotePrompt } from './components/RemotePrompt';
import { GlobalSettingsModalHost } from './components/SettingsPage/GlobalSettingsModalHost';
import { ToastProvider, toastController } from './components/Toast';
import { UpdateNotification } from './components/UpdateNotification';
import { logVersionUpdateTipClick } from './components/UpdateNotification/logVersionUpdateTip';
import { useUpdateNotificationState } from './components/UpdateNotification/useUpdateNotificationState';
import { UploadProgressBar } from './components/UploadProgressBar';
import { getGlobalWorkbenchModel, Workbench } from './components/Workbench';
import { AnimationProvider } from './contexts/AnimationContext';
import { useProductCapabilities } from './contexts/ProductCapabilitiesContext';
import { useDeckDurationTelemetry } from './hooks/useDeckDurationTelemetry';
import { appController } from './models/AppController';
import { enterpriseIdentityModel } from './models/EnterpriseIdentityModel';
import { ensureMonacoThemeModelsRegistered } from './models/theme';
import { desktopSkillImportAdapter } from './services/desktopSkillImportAdapter';
import { ipcEvent, ipcService } from './services/IPCService';
import { enterpriseSkillUpdateMessages } from './services/i18n/enterpriseSkillUpdateMessages';
import { consumePendingManagerChannelSetup } from './services/managerChannelSetupNavigation';
import { setConfigEnv } from './services/orchestratorApiConfig';
import { registerAllQuickAccessProviders } from './services/QuickAccess/providers';
import { ensureMonacoThemeServicesRegistered } from './services/theme';
import { isMac } from './utils/platform';
import { getAppWindowType, getStartupLifecycleId } from './utils/windowRuntime';

registerAllTabDescriptors();
registerAllQuickAccessProviders();
ensureMonacoThemeModelsRegistered();
ensureMonacoThemeServicesRegistered();

const NewApp = observer(() => {
  const { i18n } = useLingui();
  const { enterpriseLoginRequired, publicAutoUpdate } = useProductCapabilities();
  const enterpriseAccessGranted =
    !enterpriseLoginRequired || enterpriseIdentityModel.signedIn;
  // windowType is derived from URL query at window creation time and never changes
  // during this window's lifetime. Memoize it so useEffect deps stay referentially
  // stable across re-renders (prevents accidental re-runs and semantic ambiguity).
  const windowType = useMemo(() => getAppWindowType(), []);
  const startupLifecycleId = useMemo(() => getStartupLifecycleId(), []);
  const stopConfigEnvReactionRef = useRef<(() => void) | null>(null);
  const { clearReadyUpdate, updateReadyInfo, upgradePopupConfig } =
    useUpdateNotificationState(publicAutoUpdate);

  useDeckDurationTelemetry({
    enabled: windowType !== 'login' && !appController.loading && enterpriseAccessGranted,
    from: windowType === 'manager' ? 'manager' : 'home',
    page: windowType === 'manager' ? 'manager' : 'chat',
  });

  useEffect(
    () => registerSkillImportAdapter(desktopSkillImportAdapter),
    [],
  );

  useEffect(() => {
    if (!enterpriseLoginRequired) return;
    void enterpriseIdentityModel
      .load({ force: true, refreshSignedOut: true })
      .catch(() => undefined);
    return ipcEvent.on('enterprise:identity-changed', () => {
      void enterpriseIdentityModel.load({ force: true }).catch(() => undefined);
    });
  }, [enterpriseLoginRequired]);

  useEffect(() => {
    document.addEventListener('keydown', appController.shortcut.handleDocumentKeyDown);
    return () => {
      document.removeEventListener('keydown', appController.shortcut.handleDocumentKeyDown);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      if (windowType === 'manager') {
        logManagerStartupStage('renderer_init', 'start');
      }
      if (windowType !== 'login') {
        stopConfigEnvReactionRef.current = reaction(
          () => appController.settings.internal?.stage,
          stage => setConfigEnv(stage),
          { fireImmediately: true },
        );
      }
      await appController.init();
      if (cancelled) return;

      if (windowType === 'manager') {
        logManagerStartupStage('app_init_done', 'mark');
      }

      appController.router = getGlobalWorkbenchModel().createRouterDelegate();

      if (windowType === 'manager') {
        const pendingChannelSetup = consumePendingManagerChannelSetup();
        if (pendingChannelSetup) {
          void appController.openManagerChannelSetup(pendingChannelSetup.channelType);
        }
      }

      // Manager prewarm: stay hidden, wait for manager-window:visibility-changed to activate.
      // (Prewarm hooks were dropped during the merge; gate on the global if it is later restored.)
      const prewarmGlobal = (globalThis as { isPrewarmedWindow?: () => boolean }).isPrewarmedWindow;
      if (windowType === 'manager' && prewarmGlobal?.()) {
        const setReady = (globalThis as { setIsPrewarmedReady?: (v: boolean) => void })
          .setIsPrewarmedReady;
        setReady?.(true);
        return;
      }

      if (
        (windowType as string) === 'project' &&
        appController.activeProject &&
        (appController as unknown as { setLastWindowMode?: (mode: string) => void })
          .setLastWindowMode
      ) {
        (
          appController as unknown as { setLastWindowMode: (mode: string) => void }
        ).setLastWindowMode('project');
      }

      appViewModel.init();
      requestAnimationFrame(() => {
        if (cancelled) return;
        if (windowType === 'manager') {
          logManagerStartupStage('show_window_request', 'mark');
        }
        ipcService.client
          .showWindow()
          .then(() => {
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                if (cancelled) return;
                if (windowType === 'manager') {
                  logManagerStartupStage('interactive_ready', 'mark');
                }
                if (startupLifecycleId) {
                  ipcService.client.reportStartupInteractive(startupLifecycleId).catch(console.error);
                }
              });
            });
          })
          .catch(console.error);
      });
    };
    init();

    return () => {
      cancelled = true;
      stopConfigEnvReactionRef.current?.();
      stopConfigEnvReactionRef.current = null;

      appController.flushPendingUiStateSave();
      appController.destroy();
      appViewModel.destroy();
    };
  }, [startupLifecycleId, windowType]);

  // Flush pending UI state to main process before window unloads
  useEffect(() => {
    const handleBeforeUnload = () => {
      appController.flushPendingUiStateSave();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  useEffect(() => {
    if (windowType !== 'manager') {
      return;
    }

    const applyPendingChannelSetup = () => {
      const pendingChannelSetup = consumePendingManagerChannelSetup();
      if (pendingChannelSetup) {
        void appController.openManagerChannelSetup(pendingChannelSetup.channelType);
      }
    };

    const unsubFocus = ipcEvent.on('manager-window:enter-focus-mode', () => {

    });

    const unsubVisibility = ipcEvent.on(
      'manager-window:visibility-changed',
      (_event, isVisible) => {
        if (isVisible) {


          applyPendingChannelSetup();
        }
      },
    );

    const handleStorage = () => {
      applyPendingChannelSetup();
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      unsubFocus();
      unsubVisibility();
      window.removeEventListener('storage', handleStorage);
    };
  }, [windowType]);

  useEffect(() => ipcEvent.on('enterprise:skill-update-reminder', (_event, update) => {
    toastController.warn({
      title: i18n._(enterpriseSkillUpdateMessages.title),
      description: i18n._({
        ...enterpriseSkillUpdateMessages.description,
        values: {
          skillName: update.skillName,
          installedVersion: update.installedVersion,
          currentVersion: update.currentVersion,
          reminderNumber: update.reminderNumber,
          reminderLimit: update.reminderLimit,
        },
      }),
    });
  }), [i18n]);

  const renderContent = () => {
    if (!enterpriseAccessGranted) {
      return <EnterpriseLoginPage />;
    }
    return <Workbench />;
  };

  const loadingEnterpriseIdentity =
    enterpriseLoginRequired &&
    enterpriseIdentityModel.state === null &&
    enterpriseIdentityModel.error === null;

  if (appController.loading || loadingEnterpriseIdentity) {
    return (
      <div className='flex items-center justify-center h-screen'>
        <Spinner />
        <span className='sr-only'>
          <Trans>Loading…</Trans>
        </span>
      </div>
    );
  }

  // Native vibrancy only exists in the Electron desktop app on macOS; there the
  // root keeps only a faint tint so the sidebar glass stays translucent without
  // looking washed out.
  const hasMacVibrancy = isMac() && window.verdentEnv?.platform === 'darwin';

  return (
    <VerdentDesignProvider locale={i18n.locale}>
        <AnimationProvider enabled={appController.animationsEnabled}>
          <ToastProvider />
          <MessageProvider />
          <div
            className={clsx(
              'h-screen w-screen flex flex-col overflow-hidden',
              windowType === 'manager' && 'manager-vibrancy-root',
              !isMac()
                ? 'bg-background-deck-nav-background-v2'
                : hasMacVibrancy
                  ? 'bg-[rgba(245,245,245,0.4)] dark:bg-[rgba(22,23,24,0.3)]'
                  : 'bg-background-deck-nav-background-overlay-v2',
            )}
          >
            <div
              className={
                windowType === 'login'
                  ? 'flex min-h-0 flex-1 flex-col overflow-hidden'
                  : 'flex-1 overflow-hidden'
              }
            >
              {renderContent()}
            </div>

            {/* Update Notification (bottom-left) */}
            {publicAutoUpdate && windowType !== 'login' && updateReadyInfo && upgradePopupConfig && (
              <UpdateNotification
                popupConfig={upgradePopupConfig}
                onCancel={() => {
                  logVersionUpdateTipClick(
                    'later',
                    upgradePopupConfig.version || updateReadyInfo.latest,
                  );
                  clearReadyUpdate();
                }}
                onUpdate={() => {
                  logVersionUpdateTipClick(
                    'install',
                    upgradePopupConfig.version || updateReadyInfo.latest,
                  );
                  return ipcService.updater.installUpdate();
                }}
              />
            )}
            {/* Promotional Popup */}
            {/* <BuildSprintPopup /> */}
            {/* Upload Progress Bar (top-right, internal users only) */}
            {appController.hasInternalAccess && <UploadProgressBar />}


            <AddGitAuthorModal />
            <InstallGitModal />
            {publicAutoUpdate && <DevUpdateGuideModal />}
            <LowDiskSpaceDialog
              isOpen={
                appViewModel.lowDiskSpaceWarnings.length > 0 ||
                appViewModel.lowDiskSpaceCapacityError
              }
              onClose={() => appViewModel.hideLowDiskSpaceDialog()}
              warnings={appViewModel.lowDiskSpaceWarnings}
              capacityError={appViewModel.lowDiskSpaceCapacityError}
            />

            {/* Global Add Project Modal */}

            <CreateProjectModal />

            {/* Global Remote Prompt Component */}
            <RemotePrompt />

            {/* Free Trial Activated Modal */}


            <GlobalSettingsModalHost />
            <ProjectSettingsModalHost />

            <PortalHost />
            <ContextMenuPortal />
          </div>
        </AnimationProvider>
      </VerdentDesignProvider>
  );
});

export default NewApp;
