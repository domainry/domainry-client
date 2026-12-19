import { defaultConfig } from '@verdent/core/services/Configuration/defaultConfig';
import type {
  AgentModel,
  AppConfig,
  AppConfigPatch,
  AvailableCliAgent,
  ByokCatalogState,
  ByokProviderConfig,
  ByokSaveProviderInput,
  ManagerPersonalizationUpdatedPayload,
  ProjectWithWorkspacesData,
  SessionData,
} from '@verdent/main/types';
import type {
  AgentStreamEvent,
  QueuedMessage,
  TeamApiKeyProvider,
  UserMessageBody,
} from '@verdent/shared';
import { isAutoModelKey } from '@verdent/shared';
import { messageSerializer } from '@verdent/shared/functions';
import EventEmitter from 'eventemitter3';
import { computed, makeAutoObservable, observable, reaction, runInAction, toJS, when } from 'mobx';
import { toastController } from '@/components/Toast';
import type { ModelSettingsTabInput } from '@/utils/modelSettingsTab';
import { appViewModel, type RightPanelKey } from '../components/AppViewModel';
import type { ChatboxController } from '../components/Chatbox/ChatboxController';
import {
  getPromptSourceForMessage,
  type InputSendSource,
  logFirstTokenFeSend,
  logInputSend,
  type PromptSource,
} from '../components/Chatbox/logChatbox';
import {
  type ConfigurableChannelType,
  isConfigurableChannelType,
} from '../components/HomePage/channelSetupMeta';
import type { ManagerCatalogDefaults } from '../components/HomePage/managerModelOptions';
import { measureManagerStartupStage } from '../components/HomePage/managerStartupTelemetry';
import { initAppChannel } from '../components/SettingsPage/InternalSection';
import { ipcEvent, ipcService } from '../services/IPCService';
import { mcpCacheService } from '../services/MCPCacheService';
import { requestManagerChannelSetup } from '../services/managerChannelSetupNavigation';
import { themeRegistry } from '../themes';
import { logger } from '../utils/logger';
import { hasStoredSelection, saveModelSelection } from '../utils/modelSelectionStorage';
import {
  getGatewayConversationAccountId,
  getGatewayConversationId,
  parseGatewayHeader,
} from '../utils/parseGatewayHeader';
import { safeGetStorage, safeRemoveStorage, safeSetStorage } from '../utils/storage';
import { isManagerWindow } from '../utils/windowRuntime';
import { ActivityModel } from './ActivityModel';
import { DraftProjectModel } from './DraftProjectModel';
import { GatewayModel } from './GatewayModel';
import { KnowledgeAgentModel } from './KnowledgeAgentModel';
import { LocalProfileModel } from './LocalProfileModel';
import type { TaskBatch } from './ManagerSessionModel';
import { ManagerSessionModel } from './ManagerSessionModel';
import { ManagerTaskProjectionModel } from './ManagerTaskProjectionModel';
import type { ProjectModelOptions } from './modelTransport';
import { personalizationStore } from './PersonalizationStore';
import { PresetModel, type SystemPresetOverride } from './PresetModel';
import { ProjectCollectionModel } from './ProjectCollectionModel';
import { ProjectModel } from './ProjectModel';
import type { ProjectDataAuthority, ProjectDataUpdateOptions } from './projectDataAuthority';
import { reconcileProjectModelSnapshot } from './projectModelSnapshot';
import type { ProjectRef, ProjectSourceKind, SessionRef } from './projectSource';
import { quickActionsModel } from './QuickActionsModel';
import type { SessionModel } from './SessionModel';
import { ShortcutController } from './shortcuts/ShortcutController';
import { TerminalGroupModel } from './TerminalGroupModel';
import {
  isCurrentUserScopedRequest,
  type UserScopedRequestSnapshot,
} from './userScopedRequestGuard';
import type {
  EditorNavigationGuard,
  EditorNavigationRequest,
  PreviewNavigationRequest,
} from './workbenchNavigation';

export type LoadSettingsOptions = {
  deferred?: boolean;
};

export type SystemPresetOverrides = Record<string, SystemPresetOverride>;

function getPendingPairingConversationId(pending: {
  sessionType?: string;
  sender: { id: string };
  target: { id: string };
}): string {
  if (pending.sessionType === 'bot_dm') {
    return pending.sender.id;
  }
  return pending.target.id || pending.sender.id;
}

function isKnowledgeBaseProjectData(project: ProjectWithWorkspacesData): boolean {
  return project.settings?.projectKind === 'knowledge_base';
}

function isKnowledgeAgentProjectData(project: ProjectWithWorkspacesData): boolean {
  return project.settings?.projectKind === 'knowledge_agent';
}

export interface OpenSettingsOptions {
  target?: string;
  search?: string;
  modelsTab?: ModelSettingsTabInput;
  modelsAction?: 'add-api-key';
  archiveTab?: 'managers' | 'projects';
  archiveDetail?: { workspaceKey: string; sessionId?: string };
  skillsTab?: 'recommended' | 'installed';
  addToChatController?: ChatboxController | null;
  sessionId?: string;
}

export type VisibleConversationTarget =
  | { kind: 'worker'; projectRef?: ProjectRef; sessionId?: string }
  | { kind: 'manager'; sessionId?: string };

export interface OpenProjectSettingsOptions {
  projectRef?: ProjectRef;
  section?: 'basic' | 'rules' | 'workspace' | 'skills';
  skillsTab?: 'recommended' | 'installed';
  addToChatController?: ChatboxController | null;
}

export interface RouterDelegate {
  onSubagentEditorsClosed(servicesKey: string): void;
  openEditor(request: EditorNavigationRequest): EditorNavigationGuard;
  openPreview(request: PreviewNavigationRequest): void | Promise<void>;
  openTask(
    projectId: number,
    sessionId: string,
    workspaceId?: string,
    projectSource?: ProjectSourceKind,
  ): void;
  openNewTask(projectId: number, workspaceId: string, projectSource?: ProjectSourceKind): void;
  openManagerSession?(sessionId: string, channelId?: string | null): void;
  openPendingPairing?(channel: PendingPairingRouteTarget): void;
  openWebsiteManagement?(): void;
  openIntegration?(
    projectRef?: ProjectRef,
    catalogTab?: 'recommended' | 'installed',
  ): void;
  openKnowledge?(deepLink: string, title?: string): void;
  getVisibleSessionId(): string | null;
  getVisibleConversationTarget(): VisibleConversationTarget;
}

export interface PendingPairingRouteTarget {
  id: string;
  channelType: string;
  sender: { id: string };
  target: { id: string };
}

export interface AppEvents {
  'settings:open': (options?: OpenSettingsOptions) => void;
  'settings:close': () => void;
  'project-settings:open': (options: OpenProjectSettingsOptions & { projectRef: ProjectRef }) => void;
  'project-settings:close': () => void;
  'automations:refresh': () => void;
  'task:visible-changed': (sessionId: string | null) => void;
}

interface AppPersistantState {
  homePageSelectedTab: 'projects' | 'tasks';
  activeProjectRef?: ProjectRef | null;
  activeProjectId: number | null;
  sidebarCollapsed: boolean;
  managerFocusMode: boolean;
  activeRightPanel?: Exclude<RightPanelKey, 'embedded'> | null;
  panelVisibility: {
    agent: boolean;
    leftPanel: boolean;
    detailPanel: boolean;
    terminal: boolean;
  };
  panelWidths?: {
    sidebar: number;
    chatbox: number;
    detailPanel: number;
    leftPanel: number;
    containerWidth: number;
  };
  terminalHeight?: number;
  savedAt?: number;
}

interface HistoryResetRefreshState {
  promise: Promise<void>;
  pending: boolean;
}

/** Renderer view of `SessionBeforeSendPayload` (core emits `inputSendSource`/`page` as plain strings). */
interface BeforeSendTelemetryPayload {
  projectId: number;
  sessionId: string;
  startTimestamp: number;
  mainSendTimestamp: number;
  promptSource?: PromptSource;
  message?: UserMessageBody;
  isGatewayTurn?: boolean;
  inputSendSource?: string;
  from?: string;
  page?: string;
  conversationId?: string;
  autoRoutingCandidates?: string[];
}

const STORAGE_KEY = 'app-persistant-state';
const MODEL_SELECTOR_REFRESH_THROTTLE_MS = 30_000;


const createDefaultReviewerConfig = () => ({
  defaultModels: [] as string[],
  userModels: [] as string[],
  multiModel: true,
  useDefault: true,
});

const normalizeArray = <T>(value: T[] | null | undefined): T[] => {
  return Array.isArray(value) ? value : [];
};

const mergeTeamApiKeyProvider = (
  providers: TeamApiKeyProvider[],
  updated: TeamApiKeyProvider,
): TeamApiKeyProvider[] => {
  const exists = providers.some(
    provider => provider.teamId === updated.teamId && provider.configId === updated.configId,
  );
  const merged = exists
    ? providers.map(provider =>
        provider.teamId === updated.teamId && provider.configId === updated.configId
          ? updated
          : provider,
      )
    : [...providers, updated];
  return merged;
};

const shallowEqualArrays = <T>(prev: T[] | null | undefined, next: T[]): boolean => {
  if (!prev) return next.length === 0;
  if (prev.length !== next.length) return false;
  return JSON.stringify(prev) === JSON.stringify(next);
};

const normalizeReviewerConfig = (
  config: Partial<ReturnType<typeof createDefaultReviewerConfig>> | null | undefined,
) => {
  const defaults = createDefaultReviewerConfig();
  return {
    defaultModels: normalizeArray(config?.defaultModels),
    userModels: normalizeArray(config?.userModels),
    multiModel: typeof config?.multiModel === 'boolean' ? config.multiModel : defaults.multiModel,
    useDefault: typeof config?.useDefault === 'boolean' ? config.useDefault : defaults.useDefault,
  };
};

const normalizeByokCatalogState = (
  state: Partial<ByokCatalogState> | null | undefined,
): ByokCatalogState => {
  return {
    hasByok: state?.hasByok === true,
    providers: normalizeArray(state?.providers),
  };
};

const defaultPersistantState: AppPersistantState = {
  homePageSelectedTab: 'projects',
  activeProjectId: null,
  sidebarCollapsed: false,
  managerFocusMode: false,
  panelVisibility: {
    agent: true,
    leftPanel: false,
    detailPanel: false,
    terminal: false,
  },
};

class AppController {

  projects: ProjectModel[] = [];

  /**
   * Desktop-only raw Cloud snapshot used for cache/status bookkeeping.
   * Interactive identity lives on ProjectModel; do not resolve projects from this array.
   */

  loading = true;
  projectsLoading = true;
  projectsLoadError: unknown = null;

  authErrorMessage?: string;

  user = new LocalProfileModel();

  activity = new ActivityModel();

  shortcut = new ShortcutController();

  presetModel = new PresetModel();

  draftProject = new DraftProjectModel(currentModelKey =>
    this.user.getConfiguredModelOptions(currentModelKey),
  );

  managerSession = new ManagerSessionModel(this);
  knowledgeAgent = new KnowledgeAgentModel();
  managerTaskProjection = new ManagerTaskProjectionModel(this.managerSession);
  readonly projectCollection = new ProjectCollectionModel({
    projectGroups: () => [this.projects],
    systemProjects: () => (this.knowledgeAgent.project ? [this.knowledgeAgent.project] : []),
    managerProject: () => this.managerSession.project,
    managerSession: () => this.managerSession.session,
  });

  get managerProject(): ProjectModel | null {
    return this.managerSession.project;
  }

  gateway = new GatewayModel();

  isGitInstalled: boolean | null = null;

  // init 时读取配置，main 侧会有 defaultConfig 兜底
  settings: AppConfig = { ...defaultConfig };

  events = new EventEmitter<AppEvents>();

  router: RouterDelegate | null = null;

  homePageSelectedTab: 'projects' | 'tasks' = 'projects';
  // 外部请求切换 Manager 侧栏 catalog tab（managers/projects）的信号。
  // SidebarView 持有真实的 tab state，监听此 observable 后切换，并由其负责复位。
  requestedSidebarCatalogTab: 'managers' | 'projects' | null = null;
  homeConversationStarted = false;
  managerFocusMode = false;
  managerSetupChannelType: ConfigurableChannelType | null = null;
  managerSetupSessionId: string | null = null;

  sidebarCollapsed = false;

  panelVisibility = {
    agent: true,
    leftPanel: true,
    detailPanel: false,
    terminal: false,
  };

  panelWidths: AppPersistantState['panelWidths'] = undefined;

  terminalHeight: number | undefined = undefined;

  private _persistedActiveRightPanel: Exclude<RightPanelKey, 'embedded'> | null | undefined =
    undefined;

  private activeProjectRef: ProjectRef | null = null;
  private primaryProjectModelOptions: ProjectModelOptions = { source: 'local' };

  private unsubscribeFunctions: (() => void)[] = [];
  private historyResetRefreshes = new Map<string, HistoryResetRefreshState>();

  /**
   * `session:before-send` payloads that arrived before the session model was
   * added to the frontend store (NewTask merged IPC race). Keyed by
   * `${projectId}:${sessionId}`; replayed via
   * {@link flushPendingBeforeSendTelemetry} once the session exists.
   */
  private pendingBeforeSendTelemetry = new Map<string, BeforeSendTelemetryPayload[]>();

  private initPromise: Promise<void> | null = null;
  private deferredStartupServicesStarted = false;
  private deferredStartupServicesUserId: string | null = null;
  private userScopedDataGeneration = 0;

  private agentModelsRefreshPromise: Promise<void> | null = null;
  private lastAgentModelsRefreshAt = 0;
  private modelCatalogContextVersion = 0;

  get activeMessages() {
    return this.activeProject?.activeSession?.chatTurns || [];
  }

  get activeManagerMessages() {
    return this.managerSession.session?.chatTurns || [];
  }

  get allSessions() {
    return this.projects.flatMap(project => project.sessions);
  }

  get projectByIdMap() {
    const map = new Map<number, ProjectModel>();
    for (const project of this.projects) {
      map.set(project.id, project);
    }
    if (this.knowledgeAgent.project) {
      map.set(this.knowledgeAgent.project.id, this.knowledgeAgent.project);
    }
    return map;
  }

  get projectByPathMap() {
    const map = new Map<string, ProjectModel>();
    for (const project of this.projects) {
      map.set(project.path, project);
    }
    return map;
  }

  get projectByNameMap() {
    const map = new Map<string, ProjectModel>();
    for (const project of this.projects) {
      map.set(project.name, project);
    }
    return map;
  }

  get sessionByIdMap() {
    const map = new Map<string, SessionModel>();
    for (const project of this.projects) {
      for (const [sessionId, session] of project.sessionByIdMap.entries()) {
        map.set(sessionId, session);
      }
    }
    for (const [sessionId, session] of this.knowledgeAgent.project?.sessionByIdMap ?? []) {
      map.set(sessionId, session);
    }
    return map;
  }

  get sessionsByOrchestratorId(): ReadonlyMap<string, readonly SessionModel[]> {
    const sessionsByOrchestratorId = new Map<string, SessionModel[]>();
    for (const project of this.projects) {
      for (const session of project.sessions) {
        const orchestratorSessionId = session.orchestratorSessionId;
        if (!orchestratorSessionId) continue;
        const sessions = sessionsByOrchestratorId.get(orchestratorSessionId) ?? [];
        sessions.push(session);
        sessionsByOrchestratorId.set(orchestratorSessionId, sessions);
      }
    }
    return sessionsByOrchestratorId;
  }

  get latestSessionActivityByProjectId(): ReadonlyMap<number, number> {
    const latestActivityByProjectId = new Map<number, number>();
    for (const project of this.projects) {
      for (const session of project.sessions) {
        if (session.projectId == null) continue;
        const activityTime = new Date(session.runStartedAt || session.createdAt).getTime();
        const previousActivityTime = latestActivityByProjectId.get(session.projectId) ?? 0;
        if (activityTime > previousActivityTime) {
          latestActivityByProjectId.set(session.projectId, activityTime);
        }
      }
    }
    return latestActivityByProjectId;
  }

  get managerTaskBatches(): TaskBatch[] {
    return this.managerTaskProjection.batches;
  }

  get activeProject() {
    return this.activeProjectRef ? (this.getProjectByRef(this.activeProjectRef) ?? null) : null;
  }

  /**
   * Terminal group used when no project is selected (e.g. New Task before a
   * project is chosen). Backed by a project-less terminal that the backend
   * spawns in the user's home directory.
   */
  homeTerminalGroup = new TerminalGroupModel('__home__', undefined, () => '');

  agentModels: AgentModel[] = [];
  managerModelsCatalog: AgentModel[] | null = null;
  managerCatalogDefaults: ManagerCatalogDefaults | null = null;
  availableCliAgents: AvailableCliAgent[] = [];

  byokProviders: ByokProviderConfig[] = [];

  hasByok = false;

  byokCatalog: ByokCatalogState['providers'] = [];

  byokCatalogRefreshCompleted = false;

  teamApiKeyProviders: TeamApiKeyProvider[] = [];

  reviewerConfig: {
    defaultModels: string[];
    userModels: string[];
    multiModel: boolean;
    useDefault: boolean;
  } = createDefaultReviewerConfig();

  reviewRules = '';

  builtinSubagentStatus: Record<string, boolean> = {};

  get isReviewerEnabled(): boolean {
    return !(this.builtinSubagentStatus?.['Reviewer'] ?? false);
  }

  get isPlannerEnabled(): boolean {
    return !(this.builtinSubagentStatus?.['Multi-Model Planner'] ?? false);
  }

  /** Whether the current agent runtime is configured as ts-agent.
   * After py-agent removal, all local sessions run on ts-agent; remote
   * projects run on remote tRPC. We keep this getter for back-compat with
   * `isTsAgentMode` callsites; it always returns true.
   */
  get isTsAgentMode(): boolean {
    return true;
  }

  get hasInternalAccess(): boolean {
    return false;
  }


  get agentPanelPosition(): 'agentLeft' | 'agentRight' {
    return this.settings?.agentPanelPosition ?? 'agentLeft';
  }

  get featureFlags() {
    const abParams = this.settings?.ab_params ?? {};
    const internal = this.settings?.internal ?? {};
    return {
      // rawTab: internal setting takes precedence over ab_params
      rawTab: internal.rawTab ?? abParams.rawTab === true,
      fullHeaderDrag: abParams.fullHeaderDrag === true,
      vibeTab: abParams.vibeTab === true,
      handoff: abParams.handoff === true,
      archivedWorkspace: abParams.archivedWorkspace === true,
      multiModel: abParams.multiModel === true,
    };
  }


  animationsEnabled = this.getDefaultAnimationsSetting();

  constructor() {
    const persistedState = safeGetStorage<AppPersistantState>(STORAGE_KEY, defaultPersistantState);
    this.homePageSelectedTab = persistedState.homePageSelectedTab;
    this.activeProjectRef =
      persistedState.activeProjectRef ??
      (persistedState.activeProjectId
        ? { source: 'local', projectId: persistedState.activeProjectId }
        : null);
    this.sidebarCollapsed = persistedState.sidebarCollapsed;
    this.managerFocusMode = persistedState.managerFocusMode ?? false;
    this.panelVisibility = persistedState.panelVisibility ?? defaultPersistantState.panelVisibility;
    this.panelWidths = persistedState.panelWidths;
    this.terminalHeight = persistedState.terminalHeight;
    this._persistedActiveRightPanel = persistedState.activeRightPanel;

    makeAutoObservable(this, {
      projects: observable.ref,
      projectCollection: false,
      loading: observable,
      projectsLoading: observable,
      projectsLoadError: observable.ref,
      authErrorMessage: observable,
      homePageSelectedTab: observable,
      requestedSidebarCatalogTab: observable,
      homeConversationStarted: observable,
      managerFocusMode: observable,
      managerSetupChannelType: observable.ref,
      managerSetupSessionId: observable.ref,
      sidebarCollapsed: observable,
      panelVisibility: observable,
      panelWidths: observable,
      // @ts-expect-error mobx private access is not supported
      unsubscribeFunctions: false,
      pendingBeforeSendTelemetry: false,
      activeProjectRef: observable.ref,
      primaryProjectModelOptions: false,
      homeTerminalGroup: false,
      _persistedActiveRightPanel: false,
      initPromise: false,
      deferredStartupServicesStarted: false,
      deferredStartupServicesUserId: false,
      userScopedDataGeneration: false,
      managerSessionUserIdReactionDisposer: false,
      managerTaskProjection: false,
      settings: observable,
      agentModels: observable,
      hasByok: observable,
      byokProviders: observable.ref,
      byokCatalog: observable.ref,
      byokCatalogRefreshCompleted: observable,
      teamApiKeyProviders: observable.ref,
      reviewerConfig: observable,
      reviewRules: observable,
      builtinSubagentStatus: observable,

      isReviewerEnabled: computed,
      isPlannerEnabled: computed,
      isTsAgentMode: computed,
      hasInternalAccess: computed,
      animationsEnabled: observable,
      isGitInstalled: observable,
      activity: observable.ref,
    });

    this.unsubscribeFunctions.push(
      reaction(
        () => {
          if (!this.activeProjectRef) return null;
          const project = this.getProjectByRef(this.activeProjectRef);
          return project && this.projects.includes(project) ? project : null;
        },
        (project, prevProject) => {
          if (project && project !== prevProject) {
            this.notifyProjectOpened(project.id);
          } else if (!project && prevProject) {
          }
        },
      ),
    );
  }

  setHomePageSelectedTab = (tab: 'projects' | 'tasks') => {
    this.homePageSelectedTab = tab;
    this.savePersistantState();
  };

  // 请求 SidebarView 切换 catalog tab（由 SidebarView 监听并复位）。
  requestSidebarCatalogTab = (tab: 'managers' | 'projects') => {
    this.requestedSidebarCatalogTab = tab;
  };

  clearRequestedSidebarCatalogTab = () => {
    this.requestedSidebarCatalogTab = null;
  };

  getInitialActiveRightPanel(): RightPanelKey | null {
    const persistedPanel = this._persistedActiveRightPanel;
    if (persistedPanel !== undefined) {
      return persistedPanel;
    }
    return 'project';
  }

  saveActiveRightPanel = (key: RightPanelKey | null) => {
    if (key === 'embedded') {
      return;
    }

    this._persistedActiveRightPanel = key;
    this.savePersistantState();
  };

  setHomeConversationStarted = (value: boolean) => {
    this.homeConversationStarted = value;
  };

  private openManagerChannelSetupLocal = (
    channelType: ConfigurableChannelType,
    managerSessionId?: string,
  ) => {
    if (channelType !== 'line') {
      this.gateway.clearChannelError(channelType);
    }
    this.managerSetupChannelType = channelType;
    this.managerSetupSessionId = managerSessionId ?? null;
    this.homeConversationStarted = true;
  };

  openManagerChannelSetup = async (
    channelType: ConfigurableChannelType,
    managerSessionId?: string,
  ) => {
    await requestManagerChannelSetup({
      channelType,
      isManagerWindow: isManagerWindow(),
      openLocalChannelSetup: () => this.openManagerChannelSetupLocal(channelType, managerSessionId),
      openManagerWindow: () => ipcService.client.openManagerWindow(),
    });
  };

  closeManagerChannelSetup = () => {
    this.managerSetupChannelType = null;
    this.managerSetupSessionId = null;
  };

  setManagerFocusMode = (value: boolean) => {
    this.managerFocusMode = value;
    this.savePersistantState();
  };

  /** Re-read panel layout state from localStorage (for prewarmed windows that may have stale in-memory state) */
  refreshPanelStateFromStorage = () => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      // localStorage is empty (e.g. Chromium didn't flush to disk before restart).
      // Keep the in-memory state which was already restored from the main process file.
      return;
    }
    const persisted = safeGetStorage<AppPersistantState>(STORAGE_KEY, defaultPersistantState);
    this.panelVisibility = persisted.panelVisibility ?? defaultPersistantState.panelVisibility;
    this.panelWidths = persisted.panelWidths;
    this.terminalHeight = persisted.terminalHeight;
  };

  toggleManagerFocusMode = () => {
    this.managerFocusMode = !this.managerFocusMode;
    this.savePersistantState();
  };

  toggleSidebar = () => {
    this.sidebarCollapsed = !this.sidebarCollapsed;
    this.savePersistantState();
  };

  setSidebarCollapsed = (collapsed: boolean) => {
    this.sidebarCollapsed = collapsed;
    this.savePersistantState();
  };

  setPanelVisibility = (panel: keyof typeof this.panelVisibility, visible: boolean) => {
    this.panelVisibility[panel] = visible;
    this.savePersistantState();
  };

  togglePanelVisibility = (panel: keyof typeof this.panelVisibility) => {
    this.panelVisibility[panel] = !this.panelVisibility[panel];
    this.savePersistantState();
  };

  savePanelWidths = (widths: AppPersistantState['panelWidths']) => {
    this.panelWidths = widths;
    this.savePersistantState();
  };

  clearPanelWidths = () => {
    this.panelWidths = undefined;
    this.savePersistantState();
  };

  saveTerminalHeight = (height: number) => {
    this.terminalHeight = height;
    this.savePersistantState();
  };

  async refreshAfterHistoryReset(projectId: number, sessionId: string): Promise<void> {
    const refreshKey = `${projectId}:${sessionId}`;
    const existingRefresh = this.historyResetRefreshes.get(refreshKey);
    if (existingRefresh) {
      existingRefresh.pending = true;
      await existingRefresh.promise;
      return;
    }

    const refreshState: HistoryResetRefreshState = {
      pending: false,
      promise: Promise.resolve(),
    };

    refreshState.promise = (async () => {
      do {
        refreshState.pending = false;
        await this.runHistoryResetRefresh(projectId, sessionId);
      } while (refreshState.pending);
    })().finally(() => {
      this.historyResetRefreshes.delete(refreshKey);
    });

    this.historyResetRefreshes.set(refreshKey, refreshState);
    await refreshState.promise;
  }

  private async runHistoryResetRefresh(projectId: number, sessionId: string): Promise<void> {
    this.getProject(projectId)
      ?.findWorkspaceBySessionId(sessionId)
      ?.layout.closeSubagentEditorTabsForSession(sessionId);

    const handledByManager = await this.managerSession.refreshAfterHistoryReset(sessionId);
    if (handledByManager) return;

    const sessionModel = this.findSessionByProjectAndId(projectId, sessionId);
    if (!sessionModel) return;

    sessionModel.invalidatePersistentHistory();
    await sessionModel.reloadHistoryIfNeeded({ force: true });
  }

  private savePersistantState() {
    const activeProjectId =
      this.activeProjectRef?.projectId ?? null;
    const state: AppPersistantState = {
      homePageSelectedTab: this.homePageSelectedTab,
      activeProjectRef: this.activeProjectRef,
      activeProjectId,
      sidebarCollapsed: this.sidebarCollapsed,
      panelVisibility: toJS(this.panelVisibility),
      panelWidths: toJS(this.panelWidths),
      terminalHeight: this.terminalHeight,
      savedAt: Date.now(),
      managerFocusMode: this.managerFocusMode,
      activeRightPanel: this._persistedActiveRightPanel,
    };
    safeSetStorage<AppPersistantState>(STORAGE_KEY, state);
  }

  /** No-op kept for call-site compatibility (App.tsx / App.web.tsx beforeunload). */
  flushPendingUiStateSave = () => {};

  async init() {
    // Desktop bootstrap. Cloud/Web entrypoints compose neutral controller
    // capabilities directly so product lifecycle stays outside this shared model.
    // Reentrancy guard: if a previous init() is still in flight (e.g. triggered by
    // StrictMode double-mount or HMR remount), return the same promise instead of
    // spawning a second init() that could race with the first one and corrupt state
    // (notably managerSession.project staying null after init(#1) wins the race).
    if (this.initPromise) {
      return this.initPromise;
    }
    this.initPromise = this.runDesktopInit();
    try {
      await this.initPromise;
    } finally {
      // Only clear when we're the owning promise; destroy() also clears it.
      if (this.initPromise) {
        this.initPromise = null;
      }
    }
  }

  startEventListeners(): void {
    this.authErrorMessage = undefined;
    this.listenEvents();
  }

  private async runDesktopInit() {
    const initStart = performance.now();
    this.startEventListeners();
    this.listenDesktopAuthLifecycleEvents();
    this.setLoading(true);
    try {
      if (isManagerWindow()) {
        await measureManagerStartupStage('user_init', () => this.user.init());
      } else {
        await this.user.init();
      }
      logger.info(
        `[AppController] user.init done in ${Math.round(performance.now() - initStart)}ms`,
      );

      this.initializeSystemPresets();
      await this.loadBusinessData();
    } finally {
      this.setLoading(false);
    }
  }

  async initializeUser(): Promise<void> {
    this.setLoading(true);
    try {
      await this.user.init();
    } finally {
      this.setLoading(false);
    }
  }

  initializeSystemPresets(overrides?: SystemPresetOverrides): void {
    if (overrides) {
      this.presetModel.setSystemPresetOverrides(overrides);
    }
    this.presetModel.initSystemPresets();
  }

  startShellServices(): void {
    // Everything else is fire-and-forget

    const initialPanel = this.getInitialActiveRightPanel();
    appViewModel.activeRightPanel = initialPanel;
    this.saveActiveRightPanel(initialPanel);
    this.addToWindow();

  }

  startDeferredStartupServices(): void {
    const userId = this.user.isReady ? this.user.userId : null;
    if (userId && this.deferredStartupServicesUserId !== userId) {
      this.deferredStartupServicesUserId = userId;


      this.gateway.refresh().catch(() => {});
      void this.refreshAgentModels().catch(error => {
        console.warn('[AppController] background refreshAgentModels failed:', error);
      });
      void this.initManagerSession().catch(e =>
        console.warn('[AppController] background initManagerSession failed:', e),
      );
      void this.initializeMCPCache();
      void this.loadDeferredSettings();
      void this.refreshByokCatalog();
      void personalizationStore.init().catch(e => {
        console.warn('[AppController] personalization init failed:', e);
      });
    }

    if (this.deferredStartupServicesStarted) return;
    this.deferredStartupServicesStarted = true;

    void this.checkGitInstalled();
    void this.migrateModelSelection();
    void quickActionsModel.loadOnStartup();
  }

  private async loadBusinessData() {
    const t0 = performance.now();

    // Desktop-only bootstrap. Cloud/Web composes neutral controller capabilities
    // from its product entrypoint.
    // Step 3: business-data init. Tolerant parallel init — individual
    // 401s / network errors shouldn't abort the whole boot.
    const coreInitTasks = [
      isManagerWindow()
        ? measureManagerStartupStage('load_settings', () => this.loadSettings())
        : this.loadSettings(),
      isManagerWindow()
        ? measureManagerStartupStage('personalization_init', () => personalizationStore.init())
        : personalizationStore.init(),
      isManagerWindow()
        ? measureManagerStartupStage('check_git_installed', () => this.checkGitInstalled())
        : this.checkGitInstalled(),
    ];
    const results = await Promise.allSettled(coreInitTasks);
    for (const r of results) {
      if (r.status === 'rejected') {
        console.warn('[AppController] init step failed:', r.reason);
      }
    }
    logger.info(`[AppController] parallel init done in ${Math.round(performance.now() - t0)}ms`);

    const t1 = performance.now();
    await this.initManagerSession();
    logger.info(
      `[AppController] initManagerSession done in ${Math.round(performance.now() - t1)}ms`,
    );

    if (isManagerWindow()) {
      await measureManagerStartupStage('get_all_projects', () => this.getAllProjects());
    } else {
      await this.getAllProjects();
    }

    // fetchActivityInfo: fire-and-forget, don't block window display

    const initialPanel = this.getInitialActiveRightPanel();
    appViewModel.activeRightPanel = initialPanel;
    this.saveActiveRightPanel(initialPanel);

    this.gateway.refresh().catch(() => {});

    this.addToWindow();

    // MCP cache & model migration: fire-and-forget, don't block startup
    void this.initializeMCPCache();
    void this.migrateModelSelection();
    void this.loadDeferredSettings();

    // Fetch BYOK gate status asynchronously to avoid blocking startup
    void this.refreshByokCatalog();
    void quickActionsModel.loadOnStartup();


  }

  private async migrateModelSelection(): Promise<void> {
    const migrationDoneKey = 'verdent:model-migration-done';
    const migrationDone = safeGetStorage<boolean>(migrationDoneKey, false);
    if (migrationDone) {
      return;
    }
    const existing = hasStoredSelection();
    if (existing) {
      safeSetStorage<boolean>(migrationDoneKey, true);
      return;
    }

    try {
      const legacyConfig = await ipcService.appConfig.getLegacyModelMigration();
      if (legacyConfig?.modelKey) {
        saveModelSelection({
          type: 'single',
          id: legacyConfig.modelKey,
          thinkLevel: legacyConfig.thinkLevel ?? 0,
        });
        await ipcService.appConfig.clearLegacyModelMigration();
      }

      safeSetStorage<boolean>(migrationDoneKey, true);
    } catch {
      // Migration failed, will use default model
    }
  }

  updateSettings = async (updates: AppConfigPatch) => {
    const settings = await ipcService.appConfig.update(updates);
    this.settings = settings;
  };

  updateInternalSettings = async (internalUpdates: Partial<NonNullable<AppConfig['internal']>>) => {
    const currentInternal = toJS(this.settings.internal ?? {});

    const nextInternal = {
      ...currentInternal,
      ...internalUpdates,
    };

    const persistedSettings = await ipcService.appConfig.update({
      internal: nextInternal,
    });
    this.settings = persistedSettings;
  };

  loadSettings = async (options: LoadSettingsOptions = {}): Promise<void> => {
    const request = this.getUserScopedRequestSnapshot();
    if (!options.deferred) {
      const [settings, agentModels] = await Promise.all([
        ipcService.appConfig.get(),
        ipcService.appConfig.getCachedAgentModels(),
      ]);
      if (!this.isCurrentUserScopedRequest(request)) return;
      runInAction(() => {
        this.settings = settings;
        this.agentModels = normalizeArray(agentModels);
      });
      if (settings.editor?.theme) {
        themeRegistry.setPreference({ selectedFamily: settings.editor.theme });
      }
      await initAppChannel();
      return;
    }

    const settings = await ipcService.appConfig.get();
    if (!this.isCurrentUserScopedRequest(request)) return;
    runInAction(() => {
      this.settings = settings;
    });
    if (settings.editor?.theme) {
      themeRegistry.setPreference({ selectedFamily: settings.editor.theme });
    }

    const loadAgentModels = ipcService.appConfig
      .getCachedAgentModels()
      .then(agentModels => {
        if (!this.isCurrentUserScopedRequest(request)) return;
        runInAction(() => {
          this.agentModels = normalizeArray(agentModels);
        });
      })
      .catch(error => {
        console.warn('[AppController] failed to load deferred agent models:', error);
      });
    const initializeAppChannel = initAppChannel().catch(error => {
      console.warn('[AppController] failed to initialize deferred app channel:', error);
    });

    void loadAgentModels;
    void initializeAppChannel;
  };

  getSettings = async () => {
    await this.loadSettings();
  };

  private loadDeferredSettings = async () => {
    try {
      const [
        reviewerConfig,
        reviewRules,
        byokProviders,
        byokCatalog,
        builtinSubagentStatus,
        availableCliAgents,
      ] = await Promise.all([
        ipcService.appConfig.getReviewerConfig(),
        ipcService.appConfig.getReviewRules(),
        ipcService.byok.listProviders(),
        ipcService.byok.getCatalog(),
        ipcService.subagents.getBuiltinStatus().catch(() => ({}) as Record<string, boolean>),
        ipcService.appConfig.getAvailableCliAgents(),
      ]);
      const safeByokCatalog = normalizeByokCatalogState(byokCatalog);
      runInAction(() => {
        this.availableCliAgents = normalizeArray(availableCliAgents);
        this.hasByok = safeByokCatalog.hasByok;
        this.byokProviders = normalizeArray(byokProviders);
        this.byokCatalog = safeByokCatalog.providers;
        this.reviewerConfig = normalizeReviewerConfig(reviewerConfig);
        this.reviewRules = reviewRules;
        this.builtinSubagentStatus = builtinSubagentStatus ?? {};
      });
    } catch (error) {
      console.error('Failed to load deferred settings:', error);
    }
  };

  refreshAgentModels = async () => {
    const contextVersion = this.modelCatalogContextVersion;
    const [agentModels, availableCliAgents, modelCatalog] = await Promise.all([
      ipcService.appConfig.getAgentModels(),
      ipcService.appConfig.getAvailableCliAgents(),
      ipcService.appConfig.getLatestModelCatalogPayload(),
    ]);
    const normalizedAgentModels = normalizeArray(agentModels);
    if (contextVersion !== this.modelCatalogContextVersion) {
      return;
    }
    runInAction(() => {
      if (!shallowEqualArrays(this.agentModels, normalizedAgentModels)) {
        this.agentModels = normalizedAgentModels;
      }
      const nextCliAgents = normalizeArray(availableCliAgents);
      if (!shallowEqualArrays(this.availableCliAgents, nextCliAgents)) {
        this.availableCliAgents = nextCliAgents;
      }
    });
    this.syncModelCatalogState(modelCatalog, normalizedAgentModels);
  };

  refreshAgentModelsForSelector = async () => {
    const now = Date.now();
    if (now - this.lastAgentModelsRefreshAt < MODEL_SELECTOR_REFRESH_THROTTLE_MS) {
      return;
    }

    if (this.agentModelsRefreshPromise) {
      return;
    }

    const contextVersion = this.modelCatalogContextVersion;
    this.agentModelsRefreshPromise = (async () => {
      const [modelCatalog, agentModels] = await Promise.all([
        ipcService.appConfig.refreshModelCatalog(),
        ipcService.appConfig.getAgentModels(),
      ]);
      const normalizedAgentModels = normalizeArray(agentModels);
      if (contextVersion !== this.modelCatalogContextVersion) {
        return;
      }
      runInAction(() => {
        this.agentModels = normalizedAgentModels;
      });
      this.syncModelCatalogState(modelCatalog, normalizedAgentModels);
      // Only lock the throttle window once we actually got a non-empty list.
      // On weak network / timeout, the main process serves a default fallback
      // and refuses to overwrite the previous good cache; we use "non-empty"
      // here as the success proxy so a failed refresh does not lock the user
      // out of retrying for 30s when they reopen the selector.
      if (normalizedAgentModels.length > 0) {
        this.lastAgentModelsRefreshAt = Date.now();
      }
    })().finally(() => {
      this.agentModelsRefreshPromise = null;
    });

    return this.agentModelsRefreshPromise;
  };

  refreshManagedAgentModels = async () => {
    const contextVersion = this.modelCatalogContextVersion;
    await ipcService.appConfig.refreshModelCatalogIfStale({ force: true });
    const agentModels = await ipcService.appConfig.getAgentModels();
    if (contextVersion !== this.modelCatalogContextVersion) {
      return;
    }

    const normalizedAgentModels = normalizeArray(agentModels);
    runInAction(() => {
      this.agentModels = normalizedAgentModels;
    });
    if (normalizedAgentModels.length > 0) {
      this.lastAgentModelsRefreshAt = Date.now();
    }
  };

  refreshAgentModelsForContextChange = async () => {
    const contextVersion = ++this.modelCatalogContextVersion;
    this.lastAgentModelsRefreshAt = 0;
    runInAction(() => {
    });

    const [modelCatalog, agentModels] = await Promise.all([
      ipcService.appConfig.refreshModelCatalog(),
      ipcService.appConfig.getAgentModels(),
    ]);
    if (contextVersion !== this.modelCatalogContextVersion) {
      return;
    }

    const normalizedAgentModels = normalizeArray(agentModels);
    runInAction(() => {
      this.agentModels = normalizedAgentModels;
    });
    this.syncModelCatalogState(modelCatalog, normalizedAgentModels);
    if (normalizedAgentModels.length > 0) {
      this.lastAgentModelsRefreshAt = Date.now();
    }
  };

  private refreshAgentModelsAndPresets = async () => {
    await this.refreshAgentModels();
  };

  private syncModelCatalogState(
    modelCatalog: Awaited<ReturnType<typeof ipcService.appConfig.getLatestModelCatalogPayload>>,
    agentModels: AgentModel[],
  ) {
    runInAction(() => {
      const nextManagerModels = modelCatalog?.managerModels ?? null;
      const prev = this.managerModelsCatalog;
      const changed =
        (prev === null) !== (nextManagerModels === null) ||
        prev?.length !== nextManagerModels?.length ||
        prev?.some((model, index) => model.key !== nextManagerModels![index].key || model.label !== nextManagerModels![index].label || model.providerLabel !== nextManagerModels![index].providerLabel);
      if (changed) {
        this.managerModelsCatalog = nextManagerModels;
      }
      this.managerCatalogDefaults = modelCatalog?.managerDefaults ?? null;
    });
    this.presetModel.updateSystemPresetsFromCatalog(
      { solution: modelCatalog?.solution },
      agentModels,
    );
  }

  refreshByokProviders = async () => {
    const byokProviders = await ipcService.byok.listProviders();
    runInAction(() => {
      this.byokProviders = normalizeArray(byokProviders);
    });
  };

  refreshModelServers = async (providerId?: string) => {
    const providers = await ipcService.byok.refreshProviders(providerId);
    runInAction(() => { this.byokProviders = normalizeArray(providers); });
    await this.refreshAgentModelsAndPresets();
  };

  refreshByokCatalog = async () => {
    try {
      const catalogState = await ipcService.byok.refreshCatalog();
      const byokProviders = await ipcService.byok.listProviders();
      const safeCatalogState = normalizeByokCatalogState(catalogState);
      runInAction(() => {
        this.hasByok = safeCatalogState.hasByok;
        this.byokCatalog = safeCatalogState.providers;
        this.byokProviders = normalizeArray(byokProviders);
        this.byokCatalogRefreshCompleted = true;
      });
      await this.refreshAgentModelsAndPresets();
    } catch {
      // keep existing catalog on failure
      runInAction(() => {
        this.byokCatalogRefreshCompleted = true;
      });
    }
  };

  get shouldDeferByokSelectionValidation(): boolean {
    if (!this.user.isReady) return false;
    if (this.byokProviders.length === 0) return false;
    return !this.byokCatalogRefreshCompleted;
  }

  saveByokProvider = async (input: ByokSaveProviderInput) => {
    const providers = await ipcService.byok.saveProvider(input);
    runInAction(() => {
      this.byokProviders = normalizeArray(providers);
    });
    await this.refreshAgentModelsAndPresets();
    return providers;
  };

  deleteByokProvider = async (id: string) => {
    const providers = await ipcService.byok.deleteProvider(id);
    runInAction(() => {
      this.byokProviders = normalizeArray(providers);
    });
    await this.refreshAgentModelsAndPresets();
    return providers;
  };

  deleteByokModel = async (providerId: string, modelKey: string) => {
    try {
      const providers = await ipcService.byok.deleteModel(providerId, modelKey);
      runInAction(() => {
        this.byokProviders = normalizeArray(providers);
      });
      await this.refreshAgentModelsAndPresets();
      return providers;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const isMissingDeleteModelHandler = errorMessage.includes(
        "No handler registered for 'verdent:byok:deleteModel'",
      );

      if (!isMissingDeleteModelHandler) {
        throw error;
      }

      const provider = this.byokProviders.find(item => item.id === providerId);
      if (!provider) {
        throw new Error('BYOK provider not found');
      }

      const remainingModels = provider.models.filter(model => model.key !== modelKey);
      if (remainingModels.length === provider.models.length) {
        throw new Error('BYOK model not found');
      }

      if (remainingModels.length === 0) {
        return this.deleteByokProvider(providerId);
      }

      const config = await ipcService.appConfig.get();
      const nextByokProviders = normalizeArray(config.byokProviders).map(item => {
        if (item.id !== providerId) return item;

        const hasEnabledModels = remainingModels.some(model => model.enabled);
        return {
          ...item,
          enabled: hasEnabledModels ? item.enabled : false,
          models: remainingModels,
        };
      });

      await ipcService.appConfig.update({
        byokProviders: nextByokProviders,
      });

      await this.refreshByokProviders();
      const nextProvider = this.byokProviders.find(item => item.id === providerId);
      const rebuildModel =
        nextProvider?.models.find(model => model.enabled) ?? nextProvider?.models[0];

      if (!nextProvider || !rebuildModel) {
        await this.refreshAgentModelsAndPresets();
        return this.byokProviders;
      }

      return this.toggleByokModel(providerId, rebuildModel.key, rebuildModel.enabled);
    }
  };

  toggleByokProvider = async (id: string, enabled: boolean) => {
    const providers = await ipcService.byok.toggleProvider(id, enabled);
    runInAction(() => {
      this.byokProviders = normalizeArray(providers);
    });
    await this.refreshAgentModelsAndPresets();
    return providers;
  };

  toggleByokModel = async (providerId: string, modelKey: string, enabled: boolean) => {
    const providers = await ipcService.byok.toggleModel(providerId, modelKey, enabled);
    runInAction(() => {
      this.byokProviders = normalizeArray(providers);
    });
    await this.refreshAgentModelsAndPresets();
    return providers;
  };

  validateByokProvider = async (id: string): Promise<{ valid: boolean; error?: string }> => {
    const result = await ipcService.byok.validateProvider(id);
    await this.refreshByokCatalog();
    await this.refreshByokProviders();
    await this.refreshAgentModels();
    const valid = result?.provider?.status === 'valid';
    return { valid, error: result?.validationError };
  };

  isTeamApiKeyOwner = (teamId: string): boolean => {
    const provider = this.teamApiKeyProviders.find(p => p.teamId === teamId);
    return provider?.role === 'owner';
  };

  updateReviewerConfig = async (
    patch: Partial<{ userModels: string[]; multiModel: boolean; useDefault: boolean }>,
  ) => {
    const updated = normalizeReviewerConfig({ ...this.reviewerConfig, ...patch });
    this.reviewerConfig = updated;
    const plain = toJS(this.reviewerConfig);
    await this.updateSettings({
      reviewAgents: {
        userModels: plain.userModels,
        multiModel: plain.multiModel,
        useDefault: plain.useDefault,
      },
    });
  };

  saveReviewRules = async (content: string) => {
    this.reviewRules = content;
    await ipcService.appConfig.saveReviewRules(content);
  };

  getProject = (projectId: number) => {
    return this.projectByIdMap.get(projectId);
  };

  /** Configure the runtime of models owned by the shell's primary project collection. */
  configurePrimaryProjectRuntime(options: ProjectModelOptions): void {
    if (this.projects.length > 0) {
      throw new Error('Cannot change primary project runtime after projects are loaded');
    }
    this.primaryProjectModelOptions = { ...options };
    if (this.activeProjectRef && this.activeProjectRef.source !== options.source) {
      this.activeProjectRef = {
        source: options.source,
        projectId: this.activeProjectRef?.projectId,
      };
    }
  }

  private createPrimaryProjectModel(data: ProjectWithWorkspacesData): ProjectModel {
    return new ProjectModel(data, this.primaryProjectModelOptions);
  }

  getProjectsBySource(source: ProjectSourceKind): ProjectModel[] {
    return this.projectCollection.getProjectsBySource(source);
  }

  getProjectByRef(ref: ProjectRef): ProjectModel | undefined {
    if (ref.source !== 'local') return undefined;
    return this.projectCollection.getProject(ref);
  }

  getProjectByKey(key: string): ProjectModel | undefined {
    return this.projectCollection.getProjectByKey(key);
  }

  private findSessionByProjectAndId(
    projectId: number,
    sessionId: string,
  ): SessionModel | undefined {
    return this.projectCollection.findSession({
      source: this.primaryProjectModelOptions.source,
      projectId,
      sessionId,
    });
  }

  findSessionByRef(ref: SessionRef): SessionModel | undefined {
    return this.projectCollection.findSession(ref);
  }

  async selectProjectRef(ref: ProjectRef): Promise<void> {
    this.invalidateSessionSelection();
    if (ref.source === this.primaryProjectModelOptions.source) {
      await this.selectProject(ref.projectId);
      return;
    }
    runInAction(() => {
      this.activeProjectRef = ref;
    });
    await this.activeProject?.initializeActiveWorkspace();
    this.savePersistantState();
  }

  private sessionSelectionRevision = 0;

  invalidateSessionSelection(): void {
    this.sessionSelectionRevision += 1;
  }

  /** Commit an already loaded target without waiting for its resources. */
  activateSessionRef(ref: SessionRef, workspaceId?: string): boolean {
    const project = this.getProjectByRef(ref);
    const session = project?.findSessionById(ref.sessionId);
    const workspace = project?.findWorkspaceBySessionId(ref.sessionId);
    if (
      !project ||
      !session ||
      session.archived ||
      !workspace ||
      (workspaceId !== undefined && workspace.id !== workspaceId)
    )
      return false;

    this.invalidateSessionSelection();
    this.activateProject(project);
    project.selectSession(ref.sessionId);
    this.savePersistantState();
    const revision = this.sessionSelectionRevision;
    void workspace
      .init()
      .then(() => {
        if (
          revision !== this.sessionSelectionRevision ||
          this.activeProject !== project ||
          project.activeSessionId !== ref.sessionId
        )
          return;
        project.activeSessionLayout?.syncPanelVisibility();
        if (
          project.activeSessionLayout?.terminalVisible &&
          project.activeSessionTerminalGroup?.empty
        ) {
          project.activeSessionTerminalGroup.createAndActiveTerminal();
        }
      })
      .catch(error => {
        console.error('Failed to initialize selected workspace', error);
      });
    return true;
  }

  isSessionSelectionCurrent(revision: number): boolean {
    return this.sessionSelectionRevision === revision;
  }

  async selectSessionRef(ref: SessionRef): Promise<number | undefined> {
    const revision = ++this.sessionSelectionRevision;
    if (!this.findSessionByRef(ref) && ref.source === this.primaryProjectModelOptions.source) {
      if (this.projectsLoading || this._getAllProjectsInflight) {
        await when(() => !this.projectsLoading);
      } else {
        await this.getAllProjects();
      }
    }
    if (revision !== this.sessionSelectionRevision || !this.activateSessionRef(ref))
      return undefined;
    return this.sessionSelectionRevision;
  }

  private activateProject(project: ProjectModel): void {
    const index = this.projects.indexOf(project);
    if (index > 0) {
      this.projects = [
        project,
        ...this.projects.slice(0, index),
        ...this.projects.slice(index + 1),
      ];
    }
    this.activeProjectRef = project.ref;
  }

  private async initManagerSession() {
    const userId = this.user.userId;
    if (!userId) {
      // userId not ready yet (IPC not settled on reload / post-upgrade). Subscribe
      // to observable userId so we can init as soon as it arrives, instead of
      // silently leaving managerSession.project=null forever.
      this.ensureManagerSessionUserIdReaction();
      return;
    }
    this.managerSession.chatboxData.loadSelection();
    await this.managerSession.init(userId);
  }

  private managerSessionUserIdReactionDisposer: (() => void) | null = null;

  private ensureManagerSessionUserIdReaction() {
    if (this.managerSessionUserIdReactionDisposer) return;
    const disposer = reaction(
      () => this.user.userId,
      async (userId, _prev, r) => {
        if (!userId) return;
        r.dispose();
        this.managerSessionUserIdReactionDisposer = null;
        this.managerSession.chatboxData.loadSelection();
        await this.managerSession.init(userId);
      },
    );
    this.managerSessionUserIdReactionDisposer = disposer;
    this.unsubscribeFunctions.push(disposer);
  }

  private _getAllProjectsInflight: Promise<void> | null = null;
  private _getAllProjectsInflightScope: UserScopedRequestSnapshot | null = null;

  private getUserScopedRequestSnapshot(): UserScopedRequestSnapshot {
    return {
      generation: this.userScopedDataGeneration,
      userId: this.user.userId,
      isLoggedIn: this.user.isReady,
    };
  }

  private isCurrentUserScopedRequest(request: UserScopedRequestSnapshot): boolean {
    return isCurrentUserScopedRequest(request, this.getUserScopedRequestSnapshot());
  }

  private clearUserScopedProjectState() {
    this.userScopedDataGeneration += 1;
    this.managerSession.destroy();
    this.knowledgeAgent.destroy();
    this.projects.forEach(project => project.destroy());
    this.projects = [];
    this.activeProjectRef = null;
    this.homeConversationStarted = false;
    this.projectsLoading = true;
    this.savePersistantState();
  }

  getAllProjects = async () => {
    const requestScope = this.getUserScopedRequestSnapshot();
    if (
      this._getAllProjectsInflight &&
      this._getAllProjectsInflightScope &&
      isCurrentUserScopedRequest(this._getAllProjectsInflightScope, requestScope)
    ) {
      return this._getAllProjectsInflight;
    }
    const request = this._getAllProjectsImpl(requestScope);
    this._getAllProjectsInflight = request;
    this._getAllProjectsInflightScope = requestScope;
    try {
      await request;
    } finally {
      if (this._getAllProjectsInflight === request) {
        this._getAllProjectsInflight = null;
        this._getAllProjectsInflightScope = null;
      }
    }
  };

  private _getAllProjectsImpl = async (requestScope: UserScopedRequestSnapshot) => {
    const userId = requestScope.userId;
    const canQueryProjects = requestScope.isLoggedIn || !!userId;
    if (!canQueryProjects) {
      if (!requestScope.isLoggedIn && this.isCurrentUserScopedRequest(requestScope)) {
        runInAction(() => {
          this.projects.forEach(p => p.destroy());
          this.projects = [];
          this.projectsLoading = false;
        });
      }
      return;
    }

    if (!userId) {
      if (this.isCurrentUserScopedRequest(requestScope)) {
        runInAction(() => {
          this.projectsLoading = false;
        });
      }
      return;
    }

    try {
      const projects = await ipcService.projects.getAllWithWorkspaces(userId);
      if (!this.isCurrentUserScopedRequest(requestScope)) return;
      this.applyProjectSnapshot(projects, { authority: 'authoritative' });
    } catch (error) {
      if (this.isCurrentUserScopedRequest(requestScope)) {
        runInAction(() => {
          this.projectsLoadError = error;
        });
      }
      console.error('Failed to load projects:', error);
    } finally {
      if (!this.isCurrentUserScopedRequest(requestScope)) return;
      runInAction(() => {
        this.projectsLoading = false;
      });
    }
  };

  setProjectsLoading(loading: boolean): void {
    this.projectsLoading = loading;
  }

  applyProjectSnapshot(
    freshData: ProjectWithWorkspacesData[],
    options: ProjectDataUpdateOptions = {},
  ): void {
    const authority: ProjectDataAuthority = options.authority ?? 'authoritative';
    runInAction(() => {
      if (authority === 'authoritative') this.projectsLoadError = null;
      const managerProjectId = this.managerSession.projectId;
      const filteredData = freshData.filter(
        p =>
          p.id !== managerProjectId &&
          !isKnowledgeBaseProjectData(p) &&
          !isKnowledgeAgentProjectData(p),
      );
      const reconciled = reconcileProjectModelSnapshot(this.projects, filteredData, {
        authority,
        modelOptions: this.primaryProjectModelOptions,
      });
      reconciled.removed.forEach(project => project.destroy());
      this.projects = reconciled.models;
    });
    void this.activeProject?.initializeActiveWorkspace();
  }

  /** Clear the cloud slice on logout / user switch / cloud unavailable. */

  createProject = async (projectPath: string) => {
    const existingProject = this.projects.find(p => p.path === projectPath);
    if (existingProject) {
      existingProject.lastOpenedAt = new Date();
      // A project whose workspaces were all removed (e.g. its base workspace
      // was deleted out-of-band) is invisible in the sidebar. Re-importing the
      // same path lands here instead of recreating it, so repair it by asking
      // the backend to recreate the base workspace; the emitted
      // `workspace:created` event reloads the project's workspaces. Await the
      // repair and reload so the workspace is present on the returned model
      // before the caller selects the project.
      if (existingProject.workspaces.length === 0) {
        await ipcService.projects.ensureBaseWorkspace(existingProject.id).catch(() => {});
        await existingProject.reloadWorkspaces().catch(() => {});
        // reloadWorkspaces only repoints activeWorkspaceId when it was already
        // set; a project that never had a selectable workspace keeps it
        // undefined, so the caller (e.g. the project selector) cannot select
        // it. Activate the freshly created base workspace explicitly.
        if (!existingProject.activeWorkspace) {
          existingProject.selectWorkspace(existingProject.visibleWorkspaces[0]?.id);
        }
      }
      ipcService.projects.onProjectOpened(existingProject.id).catch(() => {});
      return existingProject;
    }

    const userId = this.user.userId;
    if (!userId) {
      throw new Error('User not logged in');
    }

    const segments = projectPath.replace(/[/\\]+$/, '').split(/[/\\]/);
    const name = segments[segments.length - 1] || 'New Project';
    const projectData = { name, path: projectPath, userId };

    try {
      const createdProject = await ipcService.projects.create(projectData);

      // The project:created IPC event (emitted by ProjectService.create) will
      // add the project to every window's list via listenEvents. Find and
      // return the model that the listener already inserted.
      const inserted = this.projects.find(p => p.id === createdProject.id);
      if (inserted) return inserted;

      // Fallback: if the event hasn't been processed yet, add manually.
      const newProjectModel = this.createPrimaryProjectModel(createdProject);
      this.projects = [newProjectModel, ...this.projects];
      return newProjectModel;
    } catch (error) {
      // Show error toast for validation errors
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      toastController.error({
        title: 'Failed to add project',
        description: errorMessage,
      });
      throw error;
    }
  };

  createOrGetProject = async (projectPath: string): Promise<ProjectModel> => {
    // Check if project already exists
    const existingProject = this.projects.find(p => p.path === projectPath);
    if (existingProject) {
      return existingProject;
    }

    // Create new project without navigation
    return await this.createProject(projectPath);
  };

  selectProject = async (projectId: number | null) => {
    const revision = ++this.sessionSelectionRevision;
    if (projectId === null) {
      this.activeProjectRef = null;
      this.homeConversationStarted = false;
      this.savePersistantState();
      return;
    }
    let projectIndex = this.projects.findIndex(p => p.id === projectId);
    if (projectIndex === -1) {
      // Wait for the startup load (or any inflight request) to finish rather
      // than issuing a duplicate fetch. The primary load already covers all
      // projects; once it settles the list will be up-to-date.
      if (this.projectsLoading || this._getAllProjectsInflight) {
        await when(() => !this.projectsLoading);
      } else {
        await this.getAllProjects();
      }
      if (!this.isSessionSelectionCurrent(revision)) return;
      projectIndex = this.projects.findIndex(p => p.id === projectId);
      if (projectIndex === -1) return;
    }
    if (
      this.activeProjectRef?.source === this.projects[projectIndex].sourceKind &&
      this.activeProjectRef?.projectId === projectId &&
      projectIndex === 0
    ) {
      const project = this.activeProject;
      await project?.initializeActiveWorkspace();
      if (!this.isSessionSelectionCurrent(revision)) return;
      project?.activeSessionLayout?.syncPanelVisibility();
      return;
    }

    this.activateProject(this.projects[projectIndex]);
    const project = this.activeProject;
    await project?.initializeActiveWorkspace();
    if (!this.isSessionSelectionCurrent(revision)) return;
    project?.activeSessionLayout?.syncPanelVisibility();
    if (
      project?.activeSessionLayout?.terminalVisible &&
      project?.activeSessionTerminalGroup?.empty
    ) {
      project.activeSessionTerminalGroup.createAndActiveTerminal();
    }
    this.savePersistantState();
  };

  addProject = async () => {
    return this.addLocalProject();
  };

  addLocalProject = async () => {

    try {
      // Open multiple folders selection dialog
      const dialogResult = await ipcService.file.openMultipleDirectoriesDialog({
        title: 'Choose a codebase folder',
        buttonLabel: 'Select Directories',
      });

      // Check if user cancelled the dialog
      if (!dialogResult.success || !dialogResult.data || dialogResult.data.length === 0) {
        return;
      }

      const selectedPaths = dialogResult.data;
      const createdProjects: ProjectModel[] = [];

      // Create projects for each selected path
      for (const path of selectedPaths) {
        try {
          const createdProject = await this.createProject(path);
          createdProjects.push(createdProject);
        } catch (error) {
          console.error(`Failed to create project for path ${path}:`, error);
          // Continue with other paths even if one fails
        }
      }

      // Select the first successfully created project
      if (createdProjects.length > 0) {
        await this.selectProject(createdProjects[0].id);
      }

      return createdProjects.length === 1 ? createdProjects[0] : createdProjects;
    } catch (error) {
      console.error('Failed to add local project:', error);
      return {
        success: false as const,
        data: undefined,
        error: `Failed to add local project: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  };

  destroy() {

    // 清理事件监听器
    this.unsubscribeFunctions.forEach(unsubscribe => {
      unsubscribe();
    });
    this.unsubscribeFunctions = [];
    this.managerSessionUserIdReactionDisposer = null;
    this.initPromise = null;
    this.deferredStartupServicesStarted = false;
    this.deferredStartupServicesUserId = null;
    this.managerSession.destroy();
  }

  deleteProject = async (projectId: number, options: { source?: ProjectSourceKind } = {}) => {
    const project = options.source
      ? this.projectCollection.getProject({ source: options.source, projectId })
      : this.getProject(projectId);
    if (!project) return;
    const source = project.sourceKind;

    await project.transport.projects.delete(projectId);
    project.destroy();
    if (this.projects.includes(project)) {
      this.projects = this.projects.filter(candidate => candidate !== project);
    } else {
    }

    if (
      this.activeProjectRef?.source === source &&
      this.activeProjectRef?.projectId === projectId
    ) {
      this.activeProjectRef = null;
      this.savePersistantState();
    }
    // 通知 automation 列表刷新（server 端已完成 integration 解绑）
    this.events.emit('automations:refresh');
  };

  openSettings = (targetOrOptions?: string | OpenSettingsOptions) => {
    if (!this.settings) return;
    const requestedOptions =
      typeof targetOrOptions === 'string' ? { target: targetOrOptions } : targetOrOptions;
    const options: OpenSettingsOptions = requestedOptions
      ? requestedOptions.target === 'skill' && !requestedOptions.skillsTab
        ? { ...requestedOptions, skillsTab: 'recommended' }
        : requestedOptions
      : { target: 'general' };
    this.events.emit('settings:open', options);
  };

  openProjectSettings = (options: OpenProjectSettingsOptions = {}) => {
    if (options.section === 'skills') {
      this.openSettings({
        target: 'skill',
        skillsTab: options.skillsTab,
        addToChatController: options.addToChatController,
      });
      return;
    }
    const projectRef =
      options.projectRef ??
      (this.activeProject
        ? {
            source: this.activeProject.sourceKind,
            projectId: this.activeProject.id,
          }
        : undefined);
    if (!projectRef) return;
    this.events.emit('project-settings:open', {
      ...options,
      projectRef,
    });
  };

  closeProjectSettings = () => {
    this.events.emit('project-settings:close');
  };

  closeSettings = () => {
    this.events.emit('settings:close');
  };

  /**
   * 监听全局事件，避免每个项目都添加监听器
   */
  private listenEvents() {
    this.unsubscribeFunctions.forEach(unsubscribe => {
      unsubscribe();
    });
    this.unsubscribeFunctions = [];

    const offUpdated = ipcEvent.on('session:updated', (_event, session: SessionData) => {
      const sessionModel = this.findSessionByProjectAndId(session.projectId, session.id);
      if (!sessionModel) return;
      sessionModel.updateSessionData(session);
    });
    this.unsubscribeFunctions.push(offUpdated);

    const offHistoryReset = ipcEvent.on('session:history-reset', (_event, projectId, sessionId) => {
      void this.refreshAfterHistoryReset(projectId, sessionId);
    });
    this.unsubscribeFunctions.push(offHistoryReset);

    const offAgentModelsUpdated = ipcEvent.on(
      'config:agent-models-updated',
      (_event, models: AgentModel[], availableCliAgents: AvailableCliAgent[]) => {
        runInAction(() => {
          const nextModels = normalizeArray(models);
          if (!shallowEqualArrays(this.agentModels, nextModels)) {
            this.agentModels = nextModels;
          }
          const nextCliAgents = normalizeArray(availableCliAgents);
          if (!shallowEqualArrays(this.availableCliAgents, nextCliAgents)) {
            this.availableCliAgents = nextCliAgents;
          }
        });
      },
    );
    this.unsubscribeFunctions.push(offAgentModelsUpdated);

    const offCheckpointUpdated = ipcEvent.on(
      'session:checkpoint-updated',
      (_event, payload, projectId, sessionId) => {
        const sessionModel = this.findSessionByProjectAndId(projectId, sessionId);
        if (!sessionModel) {
          logger.warn('[AppController] checkpoint-updated dropped: missing session model', {
            projectId,
            sessionId,
            turnUserMessageId: payload.turnUserMessageId,
            checkpointId: payload.checkpointId,
          });
          return;
        }
        logger.debug('[AppController] checkpoint-updated received', {
          projectId,
          sessionId,
          turnUserMessageId: payload.turnUserMessageId,
          messageId: payload.messageId,
          checkpointId: payload.checkpointId,
          checkpointType: payload.checkpointType,
          toolUseId: payload.toolUseId,
        });
        sessionModel.updateCheckpoint(payload);
      },
    );
    this.unsubscribeFunctions.push(offCheckpointUpdated);

    const offStatusMessageUpdated = ipcEvent.on(
      'session:status-message-updated',
      (_event, payload, projectId, sessionId) => {
        const sessionModel = this.findSessionByProjectAndId(projectId, sessionId);
        if (!sessionModel) return;
        sessionModel.updateTurnFromDBMessage(payload);
      },
    );
    this.unsubscribeFunctions.push(offStatusMessageUpdated);

    const offTurnMetadataUpdated = ipcEvent.on(
      'session:turn-metadata-updated',
      (_event, payload, projectId, sessionId) => {
        const sessionModel = this.findSessionByProjectAndId(projectId, sessionId);
        if (!sessionModel) return;
        sessionModel.updateTurnMetadataByStatusMessageId(payload.statusMessageId, payload.metadata);
      },
    );
    this.unsubscribeFunctions.push(offTurnMetadataUpdated);

    const offOutput = ipcEvent.on(
      'session:stream',
      (
        _event,
        stream: AgentStreamEvent,
        projectId: number,
        sessionId: string,
        seq: number,
        mainReceivedAt?: number,
        mainSendTimestamp?: number,
      ) => {
        const sessionModel = this.findSessionByProjectAndId(projectId, sessionId);
        if (!sessionModel) return;
        sessionModel.receiveOutput(stream, seq, mainReceivedAt, mainSendTimestamp);
      },
    );
    this.unsubscribeFunctions.push(offOutput);

    const offSessionBeforeSend = ipcEvent.on('session:before-send', (_event, payload) => {
      this.handleSessionBeforeSend(payload, 'session:before-send');
    });
    this.unsubscribeFunctions.push(offSessionBeforeSend);

    const offSessionBeforeControlSend = ipcEvent.on(
      'session:before-control-send',
      (_event, payload) => {
        this.handleSessionBeforeSend(payload, 'session:before-control-send');
      },
    );
    this.unsubscribeFunctions.push(offSessionBeforeControlSend);

    const offInternalSend = ipcEvent.on(
      'session:internal-send',
      (
        _event,
        payload: {
          sessionId: string;
          projectId: number;
          promptSource: PromptSource;
          message: UserMessageBody;
        },
      ) => {
        try {
          // Only log in the manager window to avoid duplicates across windows.
          if (!isManagerWindow()) return;
          // Resolve the actual target (orchestrator) session by id instead of
          // assuming it is the currently focused manager session. With multiple
          // manager sessions the focused one often differs from the worker-notify
          // target, which previously dropped the event-11 telemetry entirely.
          const session = this.findSessionByProjectAndId(payload.projectId, payload.sessionId);
          if (!session) return;
          logInputSend(session, payload.message, 'worker_notify', 'manager', payload.promptSource);
        } catch (error) {
          console.warn('[Telemetry] internal-send handling failed:', error);
        }
      },
    );
    this.unsubscribeFunctions.push(offInternalSend);

    const offManagerPersonalizationUpdated = ipcEvent.on(
      'manager:personalization-updated',
      (_event, payload: ManagerPersonalizationUpdatedPayload) => {
        personalizationStore.applySessionConfig(payload);
        if (this.managerSession.session?.id === payload.sessionId) {
          personalizationStore.applyConfig(payload);
        }
      },
    );
    this.unsubscribeFunctions.push(offManagerPersonalizationUpdated);

    const offTerminalCreated = ipcEvent.on(
      'terminal:created',
      async (_event, { projectId, workspaceId, terminalSessionId }) => {
        const project = this.projects.find(p => p.id === projectId);
        if (!project) return;
        const workspace = project.findWorkspaceById(workspaceId);
        if (!workspace) return;
        workspace.terminalGroup.handleTerminalCreated(terminalSessionId);
        workspace.layout.setTerminalVisible(true);
      },
    );
    this.unsubscribeFunctions.push(offTerminalCreated);

    const offTerminalExit = ipcEvent.on(
      'terminal:exit',
      async (_event, { terminalSessionId, groupId }) => {
        for (const project of this.projects) {
          const workspace = project.findWorkspaceById(groupId);
          if (workspace) {
            workspace.terminalGroup.handleTerminalExit(terminalSessionId);
            if (workspace.terminalGroup.empty) {
              workspace.layout.setTerminalVisible(false);
            }
            break;
          }
        }
      },
    );
    this.unsubscribeFunctions.push(offTerminalExit);

    const offProjectCreated = ipcEvent.on('project:created', (_event, project) => {
      if (project.id === this.managerSession.projectId) return;
      if (isKnowledgeBaseProjectData(project)) return;
      if (isKnowledgeAgentProjectData(project)) return;
      const exists = this.projects.some(p => p.id === project.id);
      if (exists) return;
      const model = this.createPrimaryProjectModel(project);
      runInAction(() => {
        this.projects = [model, ...this.projects];
      });
    });
    this.unsubscribeFunctions.push(offProjectCreated);

    const offProjectRemoved = ipcEvent.on('project:removed', (_event, projectId: number) => {
      runInAction(() => {
        this.projects = this.projects.filter(p => p.id !== projectId);
      });
      if (
        this.activeProjectRef?.source === this.primaryProjectModelOptions.source &&
        this.activeProjectRef?.projectId === projectId
      ) {
        void this.selectProject(this.projects[0]?.id ?? null);
      }
    });
    this.unsubscribeFunctions.push(offProjectRemoved);

    const offProjectUpdated = ipcEvent.on('project:updated', (_event, projectData) => {
      const project = this.projects.find(p => p.id === projectData.id);
      if (project) {
        project.updateData(projectData);
        this.projects = [...this.projects];
      }
    });
    this.unsubscribeFunctions.push(offProjectUpdated);

    const offWorkspaceCreated = ipcEvent.on('workspace:created', async (_event, workspace) => {
      const project = this.projects.find(p => p.id === workspace.projectId);
      if (!project) return;
      await project.reloadWorkspaces();
    });
    this.unsubscribeFunctions.push(offWorkspaceCreated);

    const offWorkspaceDeleted = ipcEvent.on(
      'workspace:deleted',
      async (_event, _workspaceId: string, projectId: number) => {
        const project = this.projects.find(p => p.id === projectId);
        if (!project) return;
        await project.reloadWorkspaces();
      },
    );
    this.unsubscribeFunctions.push(offWorkspaceDeleted);

    const offSessionCreated = ipcEvent.on('session:created', (_event, session: SessionData) => {
      // The manager project is kept out of `this.projects`, so gateway-created
      // manager sessions (e.g. a freshly paired IM channel) must also resolve
      // against managerProject; otherwise the new manager only shows up after a
      // manual refresh.
      const project =
        this.projects.find(p => p.id === session.projectId) ??
        (this.knowledgeAgent.project?.id === session.projectId
          ? this.knowledgeAgent.project
          : null) ??
        (this.managerProject?.id === session.projectId ? this.managerProject : null);
      if (!project) return;
      if (!session.workspaceId) return;
      const workspace = project.findWorkspaceById(session.workspaceId);
      if (!workspace) return;
      workspace.addSession(session);
      const gatewayChannelId = session.gatewayChannelId;
      if (!gatewayChannelId) return;
        const gatewayChannelParts = gatewayChannelId.split(':');
      const matchingPending = this.gateway.pendingPairingChannels.find(
        pending =>
          this.gateway.isPendingPairingApproved(pending.id) &&
          gatewayChannelId.startsWith(`${pending.channelType}:`) &&
          getGatewayConversationAccountId(gatewayChannelId) === pending.accountId &&
          (gatewayChannelParts.includes(pending.sender.id) ||
            gatewayChannelParts.includes(pending.target.id)),
      );
      if (!matchingPending) return;
      if (!isConfigurableChannelType(matchingPending.channelType)) return;
      const matchingChannelType = matchingPending.channelType;
      const matchingPairingId = getPendingPairingConversationId(matchingPending);
      void this.managerSession
        .waitAndOpenGatewayChannelByPairingId(matchingChannelType, matchingPairingId, {
          sessionId: session.id,
          accountId: matchingPending.accountId,
          attempts: 1,
          requireSession: true,
        })
        .then(opened => {
          if (opened) {
            this.gateway.completePendingPairing(matchingChannelType, matchingPairingId);
          }
        });
    });
    this.unsubscribeFunctions.push(offSessionCreated);

    const offSessionRemoved = ipcEvent.on('session:removed', (_event, sessionId: string) => {
      for (const project of this.projects) {
        for (const workspace of project.workspaces) {
          const session = workspace.findSessionById(sessionId);
          if (session) {
            workspace.removeSessionFromModel(sessionId);
            return;
          }
        }
      }
    });
    this.unsubscribeFunctions.push(offSessionRemoved);

    const offSessionActive = ipcEvent.on(
      'session:active',
      async (_event, projectId: number, sessionId: string) => {
        await this.selectSessionRef({
          source: this.primaryProjectModelOptions.source,
          projectId,
          sessionId,
        });
      },
    );
    this.unsubscribeFunctions.push(offSessionActive);

    const offQueueUpdated = ipcEvent.on(
      'messageQueue:updated',
      (_event, sessionId: string, queue: QueuedMessage[]) => {
        const sessionModel = this.findSessionModel(sessionId);
        if (sessionModel) {
          sessionModel.messageQueue.setMessages(queue);
        }
      },
    );
    this.unsubscribeFunctions.push(offQueueUpdated);

    const offQueueSending = ipcEvent.on(
      'messageQueue:sending',
      (_event, sessionId: string, messageId: string) => {
        const sessionModel = this.findSessionModel(sessionId);
        if (sessionModel) {
          const message = sessionModel.messageQueue.messages.find(m => m.id === messageId);
          if (message?.runtimePayload?.type === 'gateway') {
            this.managerSession.recordRunningGatewayChannelAttribution(
              sessionId,
              message.runtimePayload.conversationId,
              { source: 'messageQueue:sending' },
            );
          }
          const queue = sessionModel.messageQueue.messages.map(m =>
            m.id === messageId ? { ...m, status: 'sending' as const } : m,
          );
          sessionModel.messageQueue.setMessages(queue);
        }
      },
    );
    this.unsubscribeFunctions.push(offQueueSending);

    const offQueueSent = ipcEvent.on(
      'messageQueue:sent',
      (_event, sessionId: string, messageId: string, success: boolean) => {
        const sessionModel = this.findSessionModel(sessionId);
        if (sessionModel) {
          const message = sessionModel.messageQueue.messages.find(m => m.id === messageId);
          // Transitional guard: queue 11 is normally logged by the
          // `session:before-send` fallback (core marks queue sends with
          // telemetry.source 'queue_auto'). Only log here if that path missed.
          if (
            success &&
            message &&
            !message.manager &&
            !message.runtimePayload &&
            !sessionModel.hasLoggedTurnInputSendForSource('queue_auto')
          ) {
            sessionModel.logQueuedInputSend(message.message, 'queue_auto');
          }
          if (success) {
            const queue = sessionModel.messageQueue.messages.filter(m => m.id !== messageId);
            sessionModel.messageQueue.setMessages(queue);
          } else {
            const queue = sessionModel.messageQueue.messages.map(m =>
              m.id === messageId ? { ...m, status: 'failed' as const } : m,
            );
            sessionModel.messageQueue.setMessages(queue);
          }
        }
      },
    );
    this.unsubscribeFunctions.push(offQueueSent);

    const offGatewayStates = ipcEvent.on('gateway:channel-states-updated', (_event, states) => {
      void this.gateway.syncFromEvent(states).then(() => {
        const newlyPaired = this.gateway.consumeNewlyPairedForAutoSelect();
        for (const { channelType, channelId, accountId } of newlyPaired) {
          void this.managerSession
            .waitAndOpenGatewayChannelByPairingId(channelType, channelId, {
              requireSession: true,
              accountId,
            })
            .then(opened => {
              if (opened) {
                this.gateway.completePendingPairing(channelType, channelId);
              }
            });
        }
      });
    });
    this.unsubscribeFunctions.push(offGatewayStates);

    const offPairingCode = ipcEvent.on('gateway:pairing-code', (_event, data) => {
      const pending = this.gateway.addPendingPairing({
        channelType: data.channelType,
        accountId: data.accountId,
        sessionType: data.sessionType,
        code: data.code,
        sender: data.sender ?? { id: 'unknown' },
        target: data.target ?? { id: 'unknown' },
        messagePreview: data.messagePreview ?? '',
      });
      if (isManagerWindow()) {
        this.router?.openPendingPairing?.(pending);
      }
    });
    this.unsubscribeFunctions.push(offPairingCode);

    const offSubagentsUpdate = ipcEvent.on('subagents:update', () => {
      ipcService.subagents
        .getBuiltinStatus()
        .then(status => {
          runInAction(() => {
            this.builtinSubagentStatus = status ?? {};
          });
        })
        .catch(() => {});
    });
    this.unsubscribeFunctions.push(offSubagentsUpdate);
  }

  private listenDesktopAuthLifecycleEvents(): void {
  }

  private handleSessionBeforeSend = (
    payload: BeforeSendTelemetryPayload,
    eventName: 'session:before-send' | 'session:before-control-send',
  ) => {
    try {
      const startTimestamp = Number(payload.startTimestamp);
      const mainSendTimestamp = Number(payload.mainSendTimestamp);
      if (!Number.isFinite(startTimestamp) || !Number.isFinite(mainSendTimestamp)) return;
      const sessionModel = this.findSessionByProjectAndId(payload.projectId, payload.sessionId);
      if (!sessionModel) {
        // NewTask merged IPC: main emits before-send before the session is
        // added to the frontend store. Cache and replay on flush.
        if (eventName === 'session:before-send') {
          const key = `${payload.projectId}:${payload.sessionId}`;
          const pending = this.pendingBeforeSendTelemetry.get(key) ?? [];
          pending.push(payload);
          this.pendingBeforeSendTelemetry.set(key, pending);
        }
        return;
      }

      const gatewayConversationId = this.getGatewayConversationIdFromBeforeSendPayload(payload);
      if (eventName === 'session:before-send' && gatewayConversationId) {
        this.managerSession.recordRunningGatewayChannelAttribution(
          payload.sessionId,
          gatewayConversationId,
          { source: eventName, now: startTimestamp },
        );
      }

      let snapshot = sessionModel.getTurnTelemetrySnapshot(startTimestamp);
      if (!snapshot && eventName === 'session:before-send' && payload.message) {
        // Sends that bypass SessionModel.sendMessage (gateway, manager
        // dispatch, queue auto-consume, NewTask merged IPC): freeze a
        // fallback snapshot from the payload and log the missing 11 here.
        // `before-control-send` never logs 11 — control turns have no
        // inputbox_send semantics.
        snapshot = this.beginFallbackTurnSnapshot(
          sessionModel,
          payload,
          startTimestamp,
          gatewayConversationId,
        );
        logInputSend(
          sessionModel,
          snapshot.message,
          snapshot.source,
          snapshot.page,
          snapshot.promptSource,
          undefined,
          undefined,
          snapshot.conversationId,
          snapshot.from,
          snapshot.autoRoutingCandidates,
        );
        sessionModel.markTurnInputSendLogged(startTimestamp);
      }

      if (
        snapshot &&
        eventName === 'session:before-send' &&
        isAutoModelKey(snapshot.message.agentModel) &&
        !snapshot.loggedInputSend
      ) {
        sessionModel.lateFillTurnAutoRoutingCandidates(
          startTimestamp,
          payload.autoRoutingCandidates,
        );
        logInputSend(
          sessionModel,
          snapshot.message,
          snapshot.source,
          snapshot.page,
          snapshot.promptSource,
          undefined,
          undefined,
          snapshot.conversationId,
          snapshot.from,
          payload.autoRoutingCandidates,
        );
        sessionModel.markTurnInputSendLogged(startTimestamp);
      }

      logFirstTokenFeSend({
        session: sessionModel,
        startTimestamp,
        mainSendTimestamp,
        message: snapshot?.message ?? payload.message,
        promptSourceOverride: snapshot?.promptSource ?? payload.promptSource,
        conversationIdOverride: snapshot?.conversationId ?? gatewayConversationId ?? payload.conversationId,
        fromOverride: snapshot?.from ?? payload.from,
        pageOverride: snapshot?.page ?? payload.page,
        autoRoutingCandidates: snapshot?.autoRoutingCandidates ?? payload.autoRoutingCandidates,
        planModeSourceOverride: snapshot?.planModeSource,
      });
    } catch (error) {
      console.warn(`[Telemetry] ${eventName} handling failed:`, error);
    }
  };

  private getGatewayConversationIdFromBeforeSendPayload(
    payload: BeforeSendTelemetryPayload,
  ): string | null {
    if (payload.message) {
      const header = parseGatewayHeader(messageSerializer.userMessageToText(payload.message));
      if (header) return getGatewayConversationId(header);
    }
    return payload.isGatewayTurn ? payload.conversationId?.trim() || null : null;
  }

  /**
   * Build the frozen turn snapshot for a send that did not pass through
   * `SessionModel.sendMessage`. The source/page/promptSource attribution
   * (gateway / manager-dispatch / payload telemetry) is decided once here so
   * 11 and the whole 21 family agree for the turn.
   */
  private beginFallbackTurnSnapshot(
    sessionModel: SessionModel,
    payload: BeforeSendTelemetryPayload,
    startTimestamp: number,
    gatewayConversationId: string | null,
  ) {
    const telemetryContext = sessionModel.getCurrentTelemetryContext();
    const isManagerOwnedTaskSession = !!sessionModel.orchestratorSessionId;
    let source: InputSendSource;
    let from: string;
    let page: string;
    let promptSource: PromptSource;
    if (payload.isGatewayTurn) {
      source = 'channel_send';
      from = payload.from ?? telemetryContext.from;
      page = 'manager';
      promptSource = getPromptSourceForMessage(sessionModel, payload.message);
    } else if (payload.promptSource === 'manager' && isManagerOwnedTaskSession) {
      source = 'manager_send';
      from = payload.from ?? telemetryContext.from;
      page = payload.page ?? telemetryContext.page;
      promptSource = 'manager';
    } else {
      source = (payload.inputSendSource as InputSendSource | undefined) ?? 'button';
      from = payload.from ?? telemetryContext.from;
      page = payload.page ?? telemetryContext.page;
      promptSource = payload.promptSource ?? 'user';
    }
    return sessionModel.beginTurnTelemetrySnapshot({
      startTimestamp,
      sessionId: sessionModel.id,
      message: payload.message!,
      source,
      from,
      page,
      promptSource,
      conversationId: gatewayConversationId ?? payload.conversationId ?? '',
      conversationIdSource: gatewayConversationId ? 'gateway' : 'runtime',
      autoRoutingCandidates: payload.autoRoutingCandidates,
    });
  }

  /**
   * Replay `session:before-send` payloads that arrived before the session
   * model existed (NewTask merged IPC). Callers invoke this right after the
   * real session is added to the store (`swapToReal` / `ws.addSession`).
   */
  flushPendingBeforeSendTelemetry(projectId: number, sessionId: string) {
    const key = `${projectId}:${sessionId}`;
    const pending = this.pendingBeforeSendTelemetry.get(key);
    if (!pending) return;
    this.pendingBeforeSendTelemetry.delete(key);
    for (const payload of pending) {
      this.handleSessionBeforeSend(payload, 'session:before-send');
    }
  }

  private findSessionModel(sessionId: string): SessionModel | undefined {
    const session = this.sessionByIdMap.get(sessionId);
    if (session) return session;
    if (this.managerSession.session?.id === sessionId) {
      return this.managerSession.session;
    }
    return undefined;
  }

  private setLoading(loading: boolean) {
    this.loading = loading;
  }

  private async notifyProjectOpened(projectId: number) {
    if (isManagerWindow()) return;
    try {
      await ipcService.projects.onProjectOpened(projectId);
    } catch (error) {
      console.error('Failed to notify main process about project opened:', error);
    }
  }

  // 初始化MCP缓存服务
  private async initializeMCPCache(): Promise<void> {
    try {
      await mcpCacheService.initializeOnStartup();
    } catch (error) {
      console.error('Failed to initialize MCP cache service:', error);
    }
  }

  private async checkGitInstalled(): Promise<void> {
    try {
      const result = await ipcService.gitInstall.runDiagnostics();
      runInAction(() => {
        this.isGitInstalled = result.gitInstalled;
      });
    } catch {
      runInAction(() => {
        this.isGitInstalled = false;
      });
    }
  }

  private getDefaultAnimationsSetting(): boolean {
    return true;
  }

  private addToWindow() {
    if (process.env.NODE_ENV === 'development' || this.settings.internal) {
      (window as unknown as { appController: AppController }).appController = this;
    }
  }
}

export const appController = new AppController();

export function clearAppPersistentState() {
  safeRemoveStorage(STORAGE_KEY);
}

if (process.env.NODE_ENV === 'development') {
  localStorage.debug = 'verdent:*';
}
