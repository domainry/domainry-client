import { t } from '@lingui/core/macro';
import { SessionStatus } from '@verdent/main/types';
import { makeAutoObservable, runInAction } from 'mobx';
import { toastController } from '@/components/Toast';
import { appController } from '../models/AppController';
import { MessageSendUnavailableError } from '../models/MessageSendUnavailableError';
import { ProjectModel } from '../models/ProjectModel';
import { topicStore } from '../models/TopicStore';
import { IPCError, ipcEvent, ipcService } from '../services/IPCService';
import { isManagerWindow } from '../utils/windowRuntime';
import { logChatDuration } from './Chatbox/logChatbox';

const MAX_IN_APP_NOTIFICATION_TITLE_LENGTH = 60;
const MAX_IN_APP_NOTIFICATION_DESCRIPTION_LENGTH = 140;

const getTaskNotificationBody = (status: string, statusCode?: string): string => {
  switch (status) {
    case 'completed':
      return t`Task completed`;
    case 'error':
      if (statusCode === 'LLM_CALLS_LIMIT_EXCEEDED' || statusCode === 'CREDITS_EXHAUSTED') {
        return t`You've run out of credits. Buy credits or enable Eco Mode to continue.`;
      }
      return t`Task failed. The agent encountered an error.`;
    case 'pending':
      return t`Waiting for your response`;
    default:
      return t`Task finished.`;
  }
};

const truncateNotificationText = (text: string, maxLength: number): string => {
  const normalized = text.trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }
  return `${normalized.slice(0, maxLength).trimEnd()}...`;
};

export type RightPanelKey = 'project' | 'task' | 'embedded';

interface SetActiveRightPanelOptions {
  persist?: boolean;
}

interface PendingProjectFeedLocateRequest {
  key: number;
  sessionId: string;
  messageId: number;
  role?: 'user' | 'assistant';
  afterLocate?: () => void;
}

export type CreateProjectLocation = 'local' | 'cloud';
export type CreateProjectModalVariant = 'single' | 'picker';
export type CreateProjectModalTelemetrySource = 'no_project_dialog';

class AppViewModel {

  createProjectModalOpen = false;
  createProjectLocation: CreateProjectLocation = 'local';
  createProjectModalVariant: CreateProjectModalVariant = 'single';
  createProjectModalTelemetrySource: CreateProjectModalTelemetrySource | null = null;
  private createProjectOnCreated: ((project: ProjectModel | null) => void) | null = null;
  addGitAuthorModalOpen = false;
  installGitModalOpen = false;
  updateGuideModalOpen = false;
  updateNotificationVisible = false;
  gitInstallGuideOpen = false;
  activeRightPanel: RightPanelKey | null = null;
  topologyExpanded = false;
  lowDiskSpaceWarnings: {
    path: string;
    label: 'app' | 'workspace';
    usagePercent: number;
    freeBytes: number;
  }[] = [];
  lowDiskSpaceCapacityError = false;
  private lowDiskSpaceDismissedAt = 0;
  pendingGitContext: {
    projectId: number;
    workingDir: string;
    commitMessage?: string;
    onConfigured?: () => void;
  } | null = null;
  isFullScreen = false;
  pendingProjectFeedLocate: PendingProjectFeedLocateRequest | null = null;
  private visibleTaskSessionId: string | null = null;
  private pendingProjectFeedLocateKey = 0;
  disposers: (() => void)[] = [];

  constructor() {
    makeAutoObservable(this, { disposers: false });
  }

  init() {

    this.listenToFullScreenEvents();
    this.listenToTaskVisibilityChange();
    this.listenToSessionStatusChange();
    this.getFullScreen();
  }

  destroy() {
    this.disposers.forEach(disposer => disposer());
    this.disposers = [];
  }

  showLowDiskSpaceDialog(
    warnings: {
      path: string;
      label: 'app' | 'workspace';
      usagePercent: number;
      freeBytes: number;
    }[],
    force = false,
    capacityError = false,
  ) {
    const hoursSinceDismiss = (Date.now() - this.lowDiskSpaceDismissedAt) / (1000 * 60 * 60);
    if (!force && this.lowDiskSpaceDismissedAt > 0 && hoursSinceDismiss < 24) return;
    this.lowDiskSpaceWarnings = warnings;
    this.lowDiskSpaceCapacityError = capacityError;
  }

  hideLowDiskSpaceDialog() {
    this.lowDiskSpaceDismissedAt = Date.now();
    this.lowDiskSpaceWarnings = [];
    this.lowDiskSpaceCapacityError = false;
  }

  hideAddGitAuthorModal() {
    this.addGitAuthorModalOpen = false;
    this.pendingGitContext = null;
  }

  showAddGitAuthorModal(
    projectId: number,
    workingDir: string,
    commitMessage?: string,
    onConfigured?: () => void,
  ) {
    this.pendingGitContext = { projectId, workingDir, commitMessage, onConfigured };
    this.addGitAuthorModalOpen = true;
  }

  hideInstallGitModal() {
    this.installGitModalOpen = false;
  }

  showInstallGitModal() {
    this.installGitModalOpen = true;
  }

  hideUpdateGuideModal() {
    this.updateGuideModalOpen = false;
  }

  showUpdateGuideModal() {
    this.updateGuideModalOpen = true;
  }

  setUpdateNotificationVisible(visible: boolean) {
    this.updateNotificationVisible = visible;
  }

  hideGitInstallGuide() {
    this.gitInstallGuideOpen = false;
  }

  showGitInstallGuide() {
    this.gitInstallGuideOpen = true;
  }

  get rightPanelVisible() {
    return this.activeRightPanel !== null;
  }

  get homeProjectsPanelVisible() {
    return this.activeRightPanel === 'project';
  }

  get embeddedPanelVisible() {
    return this.activeRightPanel === 'embedded';
  }

  get homeTaskPanelVisible() {
    return this.activeRightPanel === 'task';
  }

  toggleRightPanel(key: RightPanelKey) {
    if (this.activeRightPanel === key) {
      this.setActiveRightPanel(null);
      return;
    }

    this.setActiveRightPanel(key);
  }

  toggleHomeProjectsPanel() {
    this.toggleRightPanel('project');
  }

  toggleHomeTaskPanel() {
    this.toggleRightPanel('task');
  }

  setHomeProjectsPanelVisible(visible: boolean) {
    this.setActiveRightPanel(visible ? 'project' : null);
  }

  setActiveRightPanel(key: RightPanelKey | null, options?: SetActiveRightPanelOptions) {
    const persist = options?.persist ?? true;
    const embeddedPane = appController.managerSession.embeddedSessionPane;
    const shouldCloseEmbedded = this.activeRightPanel === 'embedded' && key !== 'embedded';

    if (key === 'embedded' && !embeddedPane.resolvedSession) {
      return;
    }

    if (shouldCloseEmbedded) {
      embeddedPane.close();
    }

    if (key !== null) {
      topicStore.closeReplyPanel();
      topicStore.closeSearch();
    }

    this.activeRightPanel = key;
    if (persist) {
      appController.saveActiveRightPanel(key);
    }
  }

  setTopologyExpanded(expanded: boolean) {
    this.topologyExpanded = expanded;
  }

  requestProjectFeedLocate(input: Omit<PendingProjectFeedLocateRequest, 'key'>) {
    this.pendingProjectFeedLocate = {
      key: ++this.pendingProjectFeedLocateKey,
      ...input,
    };
  }

  consumeProjectFeedLocate(key: number) {
    if (this.pendingProjectFeedLocate?.key !== key) return;
    this.pendingProjectFeedLocate = null;
  }

  // Error toast method
  showErrorToast(title: string, error: Error | IPCError | unknown) {
    if (error instanceof MessageSendUnavailableError) {
      return;
    }
    toastController.error({ title, error });
  }

  // Add project modal actions

  // Create-web-project modal actions (web mode "New project" entry)

  openCreateProject = (
    location: CreateProjectLocation,
    onCreated?: (project: ProjectModel | null) => void,
  ) => {
    this.createProjectModalVariant = 'single';
    this.createProjectModalTelemetrySource = null;
    this.createProjectLocation = location;
    this.createProjectOnCreated = onCreated ?? null;
    this.createProjectModalOpen = true;
  };

  openCreateProjectPicker = (
    location: CreateProjectLocation,
    onCreated?: (project: ProjectModel | null) => void,
    telemetrySource?: CreateProjectModalTelemetrySource,
  ) => {
    this.createProjectModalVariant = 'picker';
    this.createProjectModalTelemetrySource = telemetrySource ?? null;
    this.createProjectLocation = location;
    this.createProjectOnCreated = onCreated ?? null;
    this.createProjectModalOpen = true;
  };

  closeCreateProject = () => {
    if (!this.createProjectModalOpen) return;
    this.createProjectModalOpen = false;
    this.createProjectModalTelemetrySource = null;
    const callback = this.createProjectOnCreated;
    this.createProjectOnCreated = null;
    callback?.(null);
  };

  notifyCreateProjectCreated = (project: ProjectModel) => {
    this.createProjectModalOpen = false;
    this.createProjectModalTelemetrySource = null;
    const callback = this.createProjectOnCreated;
    this.createProjectOnCreated = null;
    callback?.(project);
  };

  private listenToTaskVisibilityChange() {
    const handleTaskVisibleChanged = (sessionId: string | null) => {
      this.visibleTaskSessionId = sessionId;
    };
    appController.events.on('task:visible-changed', handleTaskVisibleChanged);
    this.disposers.push(() => {
      appController.events.off('task:visible-changed', handleTaskVisibleChanged);
    });
  }

  private listenToFullScreenEvents() {
    // 监听全屏状态变化事件
    const offFullScreen = ipcEvent.on(
      'client:fullscreen-change',
      (_event, isFullScreen: boolean) => {
        runInAction(() => {
          this.isFullScreen = isFullScreen;
        });
      },
    );
    this.disposers.push(offFullScreen);
  }

  private listenToSessionStatusChange() {
    const offStatusChange = ipcEvent.on(
      'session:status-changed',
      (
        _event,
        projectId: number,
        sessionId: string,
        status: SessionStatus,
        statusCode?: string,
        silent?: boolean,
        notificationTitle?: string,
        notificationBody?: string,
        notificationChannelId?: string,
      ) => {
        if (!['completed', 'pending', 'error'].includes(status)) return;

        let project = appController.getProject(projectId);
        let session = project?.getSession(sessionId);
        let isManagerProject = false;
        if (!project || !session) {
          const mgr = appController.managerSession;
          if (mgr.project?.id === projectId) {
            const managerSession = mgr.project.getSession(sessionId);
            if (managerSession) {
              project = mgr.project;
              session = managerSession;
              isManagerProject = true;
            }
          }
        }

        if (project && session) {
          const lastTurn = session.lastTurn;
          const userMessageType = lastTurn?.userMessageType;
          const controlAction = lastTurn?.controlAction;
          const userMessageTimestamp = lastTurn?.userMessageTimestamp;
          const turnSnapshot = session.getTurnTelemetrySnapshot(userMessageTimestamp);

          const workspace = project.findWorkspaceBySessionId(sessionId);
          logChatDuration({
            session,
            workspace,
            project,
            userMessageType,
            controlAction,
            userMessageTimestamp,
            status,
            statusCode,
            message: turnSnapshot?.message,
            promptSourceOverride: turnSnapshot?.promptSource,
            conversationIdOverride: turnSnapshot?.conversationId,
            fromOverride: turnSnapshot?.from,
            pageOverride: turnSnapshot?.page,
            hasSteerOverride: turnSnapshot?.hasSteer,
            autoRoutingCandidates: turnSnapshot?.autoRoutingCandidates,
            planModeSourceOverride: turnSnapshot?.planModeSource,
          });

          if (status !== 'pending') {
            session.clearTelemetryRun();
            // Terminal status: only this turn's snapshot is released; other
            // turns (queued/concurrent) keep theirs until they finish.
            if (userMessageTimestamp !== undefined) {
              session.clearTurnTelemetrySnapshot(userMessageTimestamp);
            }
          }
        }

        // In-app notification
        if (!appController.settings) return;
        const notificationEnabled = appController.settings.notificationInAppEnabled;
        if (!notificationEnabled) return;
        if (silent) return;
        if (statusCode === 'stop') return;
        if (!document.hasFocus()) return;
        if (status === 'pending' && isManagerWindow()) return;

        const getSeverity = () => {
          if (status === 'completed') return 'success';
          if (status === 'pending') return 'action';
          if (status === 'error') return 'error';
          return 'info';
        };

        const titleForToast = (title: string) =>
          truncateNotificationText(title, MAX_IN_APP_NOTIFICATION_TITLE_LENGTH);
        const descriptionForToast = (description: string) =>
          truncateNotificationText(description, MAX_IN_APP_NOTIFICATION_DESCRIPTION_LENGTH);

        // Manager session: project is filtered out of projectByIdMap
        if (isManagerProject || !project || !session) {
          const isManager = appController.managerSession.project?.id === projectId;
          if (isManager && notificationTitle) {
            const selectedChannel = appController.managerSession.selectedGatewayChannelId;
            if (selectedChannel) {
              if (selectedChannel === notificationChannelId) return;
            } else {
              if (this.getCurrentVisibleSessionId() === sessionId) return;
            }
            toastController.createToast(getSeverity(), {
              title: titleForToast(notificationTitle),
              description: descriptionForToast(
                notificationBody || getTaskNotificationBody(status, statusCode),
              ),
              timeout: 5000,
              onClick: close => {
                (
                  appController as unknown as { setLastWindowMode?: (mode: string) => void }
                ).setLastWindowMode?.('manager');
                // Navigate to the manager session the notification came from.
                // selectGatewayChannel alone only switches the IM channel and
                // does nothing for a plain manager session (no channelId), so
                // the toast click appeared to be a no-op. openManagerSession
                // switches the active manager session and routes to it,
                // handling both channel-bound and plain sessions.
                if (appController.router?.openManagerSession) {
                  appController.router.openManagerSession(sessionId, notificationChannelId ?? null);
                } else {
                  appController.managerSession.selectGatewayChannel(notificationChannelId ?? null);
                }
                close();
              },
            });
          }
          return;
        }

        const currentVisibleSessionId = this.getCurrentVisibleSessionId();
        if (currentVisibleSessionId === sessionId) return;

        toastController.createToast(getSeverity(), {
          title: titleForToast(session.name),
          description: descriptionForToast(getTaskNotificationBody(status, statusCode)),
          timeout: 5000,
          onClick: close => {
            const workspaceId = project.findWorkspaceBySessionId(sessionId)?.id;
            appController.router?.openTask(projectId, sessionId, workspaceId);
            session.markAsRead({ manual: true });
            close();
          },
        });
      },
    );
    this.disposers.push(offStatusChange);
  }

  private getCurrentVisibleSessionId(): string | null {
    if (isManagerWindow()) {
      if (appController.managerSession.embeddedSessionPane.visible) {
        return appController.managerSession.embeddedSessionPane.selectedSessionId;
      }
      const routerSessionId = appController.router?.getVisibleSessionId() ?? null;
      if (routerSessionId != null) {
        return routerSessionId;
      }
      return this.visibleTaskSessionId ?? appController.managerSession.session?.id ?? null;
    }
    return this.visibleTaskSessionId ?? appController.activeProject?.activeSession?.id ?? null;
  }

  private async getFullScreen() {
    const isFullScreen = await ipcService.client.getFullScreen();
    runInAction(() => {
      this.isFullScreen = isFullScreen;
    });
  }
}

/**
 * deprecated
 */
export const appViewModel = new AppViewModel();

topicStore.registerOnOpenReplyPanel(() => {
  appViewModel.setActiveRightPanel(null, { persist: false });
});
