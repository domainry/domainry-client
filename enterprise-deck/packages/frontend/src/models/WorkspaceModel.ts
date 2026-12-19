import { t } from '@lingui/core/macro';
import type { AttachedImage } from '@verdent/app-shared-ui';
import type {
  SessionDataWithSidebarSnapshot,
  WorkspaceWithSessionsData,
} from '@verdent/main/types';
import type {
  GitBranchesResult,
  GitBranchRefType,
  TurnBoundaryId,
  UserMessageBlock,
} from '@verdent/shared';
import { makeAutoObservable, observable } from 'mobx';
import { ChatboxData } from '../components/Chatbox/ChatboxData';
import { resolveLatestProjectPreview } from '../services/editor/projectPreviewTarget';
import { ipcEvent, ipcService } from '../services/IPCService';
import { logTransportTrace } from '../services/transportDebug';
import { loadActiveSessionId, saveActiveSessionId } from '../utils/WorkspaceStateStorage';
import { appController } from './AppController';
import { GitModel } from './GitModel';
import { MultiRepoModel } from './MultiRepoModel';
import {
  type ModelEventSource,
  type ModelSourceOptions,
  type ModelTransport,
  type SessionModelOptions,
} from './modelTransport';
import { isSnapshotData, type ProjectDataUpdateOptions } from './projectDataAuthority';
import { createWorkspaceRuntime, type WorkspaceRuntime } from './projectRuntime';
import { SessionLayoutModel } from './SessionLayoutModel';
import { SessionModel } from './SessionModel';
import { TerminalGroupModel } from './TerminalGroupModel';
import {
  WorkspaceProjectSidebarProjection,
  type WorkspaceProjectSidebarReader,
} from './WorkspaceProjectSidebarProjection';
import { isNestedLongRunChildSession } from './workspaceSessionHierarchy';

const RECENT_HISTORY_CACHE_LIMIT = 20;

interface SelectSessionOptions {
  loadHistory?: boolean;
  loadQueue?: boolean;
  subscribeStream?: boolean;
}

export class WorkspaceModel {
  id: string;

  sessions: SessionModel[] = [];
  private readonly projectSidebarProjection = new WorkspaceProjectSidebarProjection();

  get latestPreview() {
    const candidates = this.sessions
      .filter(session => !session.archived)
      .flatMap(session => {
        const snapshot = session.latestProjectPreviewCandidate;
        return snapshot ? [{ ...snapshot, workspacePath: this.path }] : [];
    });
    return resolveLatestProjectPreview(candidates);
  }
  private recentHistorySessionIds: string[] = [];
  private activeSessionHydrated = false;

  layout = new SessionLayoutModel({
    availableDetailViewTabs: ['diff', 'raw', 'editor', 'vibe'],
  });

  terminalGroup: TerminalGroupModel;

  terminalInitialized = false;
  private terminalInitPromise: Promise<void> | null = null;

  pathAvailable = true;

  branchInfo: GitBranchesResult = { branches: [], detached: false };

  /** @deprecated Use multiRepoModel.activeGitModel instead */
  private _gitModel: GitModel | undefined = undefined;
  private _multiRepoModel: MultiRepoModel | undefined = undefined;

  // new task draft cache (in-memory, observable ref for assignment only)
  newTaskDraft: ChatboxData | undefined = undefined;

  get currentBranch() {
    return this.branchInfo.branches.find(branch => branch.isCurrent);
  }

  get defaultAgentFactoryAgentId() {
    return this.workspaceData.defaultAgentFactoryAgentId ?? null;
  }

  get defaultAgentFactoryAgentName() {
    return this.workspaceData.defaultAgentFactoryAgentName ?? null;
  }

  get defaultAgentFactoryAvatarUrl() {
    return this.workspaceData.defaultAgentFactoryAvatarUrl ?? null;
  }

  get currentBranchDisplayName() {
    if (this.branchInfo.detached && this.branchInfo.head) {
      return this.branchInfo.head.shortHash;
    }
    return this.currentBranch?.name;
  }

  get hasDifferentBranch() {
    if (this.type === 'base') return true;
    return this.currentBranch?.name !== this.name;
  }

  get orderedSessions() {
    return [...this.sessions]
      .filter(s => !s.archived)
      .sort((a, b) => {
        if (a.pinned !== b.pinned) {
          return a.pinned ? -1 : 1;
        }
        if (a.pinned && b.pinned) {
          const aPinnedAt = a.pinnedAt ? new Date(a.pinnedAt).getTime() : 0;
          const bPinnedAt = b.pinnedAt ? new Date(b.pinnedAt).getTime() : 0;
          return bPinnedAt - aPinnedAt;
        }
        return (
          new Date(b.runStartedAt || b.createdAt).getTime() -
          new Date(a.runStartedAt || a.createdAt).getTime()
        );
      });
  }

  get orderedSessionsWithLongRunChildren() {
    const orderedSessions = this.orderedSessions;
    const result: SessionModel[] = [];
    const addedSessionIds = new Set<string>();
    for (const session of this.topLevelSessions) {
      result.push(session);
      addedSessionIds.add(session.id);

      const children = this.childSessionsByOrchestrator.get(session.id) ?? [];
      for (const child of children) {
        result.push(child);
        addedSessionIds.add(child.id);
      }
    }

    for (const session of orderedSessions) {
      if (!addedSessionIds.has(session.id)) {
        result.push(session);
      }
    }

    return result;
  }

  get topLevelSessions(): SessionModel[] {
    return this.orderedSessions.filter(
      session => !isNestedLongRunChildSession(session, this.sessions),
    );
  }

  get childSessionsByOrchestrator(): Map<string, SessionModel[]> {
    const childMap = new Map<string, SessionModel[]>();
    for (const session of this.orderedSessions) {
      if (!session.orchestratorSessionId) continue;
      const children = childMap.get(session.orchestratorSessionId) ?? [];
      children.push(session);
      childMap.set(session.orchestratorSessionId, children);
    }
    return childMap;
  }

  /** Non-archived, non-IM-channel, non-child manager session candidates. */
  get managerSessions() {
    return this.orderedSessions.filter(s => !s.gatewayChannelId && !s.orchestratorSessionId && !s.parentSessionId);
  }

  /** Count of non-archived, non-IM-channel manager sessions. */
  get managerSessionCount() {
    return this.managerSessions.length;
  }

  /** First manager session excluding `excludeId`, or undefined if none left. */
  getFirstManagerSession(excludeId?: string) {
    return this.managerSessions.find(s => s.id !== excludeId);
  }

  get archivedSessions() {
    return [...this.sessions]
      .filter(s => s.archived)
      .sort(
        (a, b) =>
          new Date(b.runStartedAt || b.createdAt).getTime() -
          new Date(a.runStartedAt || a.createdAt).getTime(),
      );
  }

  get unreadSessionCount() {
    return this.sessions.reduce((count, session) => count + (session.unread ? 1 : 0), 0);
  }

  get projectSidebar(): WorkspaceProjectSidebarReader {
    return this.projectSidebarProjection;
  }

  get runningSessionCount() {
    return this.sessions.reduce(
      (count, session) => count + (session.status === 'running' ? 1 : 0),
      0,
    );
  }

  activeSessionId: string | undefined = undefined;

  get activeSession() {
    return this.sessions.find(session => session.id === this.activeSessionId);
  }

  get projectId() {
    return this.workspaceData.projectId;
  }

  get transport(): ModelTransport {
    return this.runtime.transport;
  }

  get eventSource(): ModelEventSource {
    return this.runtime.eventSource;
  }

  get key() {
    return this.runtime.workspaceKey;
  }

  /** @deprecated Use multiRepoModel.activeGitModel instead */
  get gitModel(): GitModel {
    return (this._gitModel ??= new GitModel(this.projectId, this.path, this.runtime.transport));
  }

  get multiRepoModel(): MultiRepoModel {
    return (this._multiRepoModel ??= new MultiRepoModel(
      this.projectId,
      this.path,
      this.runtime.transport,
    ));
  }

  get name() {
    if (this.type === 'base') return 'Base';
    return this.workspaceData.name;
  }

  get type() {
    return this.workspaceData.type;
  }

  get path() {
    return this.workspaceData.path;
  }

  get archived() {
    return this.workspaceData.archived;
  }

  get isVirtual() {
    return this.workspaceData.isVirtual;
  }

  get createdAt() {
    return this.workspaceData.createdAt;
  }

  setArchived = (archived: boolean) => {
    this.workspaceData = { ...this.workspaceData, archived };
  };

  setVirtual = (isVirtual: boolean) => {
    this.workspaceData = { ...this.workspaceData, isVirtual };
  };

  private branchWatchCleanup: (() => void) | null = null;

  readonly runtime: WorkspaceRuntime;

  private sessionOptions(): SessionModelOptions {
    return {
      sourceKind: this.runtime.source,
      transport: this.runtime.transport,
      historyCache: this.runtime.historyCache,
      historyCacheScope: {
        projectId: this.runtime.projectId,
        workspaceId: this.runtime.workspaceId,
      },
      onMetadataChange: sessionId => this.projectSidebarProjection.refresh(sessionId),
    };
  }

  constructor(
    private workspaceData: WorkspaceWithSessionsData,
    runtimeOrOptions: WorkspaceRuntime | ModelSourceOptions = {},
  ) {
    this.runtime =
      'workspaceKey' in runtimeOrOptions
        ? runtimeOrOptions
        : createWorkspaceRuntime(
            workspaceData.projectId,
            workspaceData.id,
            workspaceData.path,
            runtimeOrOptions,
          );
    logTransportTrace('WorkspaceModel.constructor', {
      source: this.runtime.source,
      projectId: workspaceData.projectId,
      workspaceId: workspaceData.id,
      workingDir: workspaceData.path,
      transport: this.runtime.transport,
    });
    makeAutoObservable<
      this,
      | '_gitModel'
      | '_multiRepoModel'
      | 'runtime'
      | 'projectSidebarProjection'
    >(this, {
      sessions: observable.ref,
      activeSessionId: observable.ref,
      layout: false,
      terminalGroup: false,
      _gitModel: false,
      _multiRepoModel: false,
      projectSidebar: false,
      projectSidebarProjection: false,
      pathAvailable: observable.ref,
      branchInfo: observable.ref,
      newTaskDraft: observable.ref,
      terminalInitialized: observable,
      runtime: false,
    });
    this.id = workspaceData.id;
    this.layout.workspaceId = workspaceData.id;
    this.layout.workspaceKey = this.key;
    this.layout.projectRef = { source: this.runtime.source, projectId: workspaceData.projectId };
    this.sessions = workspaceData.sessions.map(
      session => new SessionModel(session, this.sessionOptions()),
    );
    this.projectSidebarProjection.reset(this.sessions);
    this.terminalGroup = new TerminalGroupModel(
      String(this.id),
      workspaceData.projectId,
      () => this.path,
    );
    const activeSessionId = loadActiveSessionId(
      this.key,
      this.sessions.map(s => s.id),
    );
    if (activeSessionId) {
      this.activeSessionId = activeSessionId;
      this.rememberHistorySession(activeSessionId);
    }
  }

  private rememberHistorySession(sessionId: string, options?: { keepActive?: boolean }) {
    const nextSessionIds = [
      sessionId,
      ...this.recentHistorySessionIds.filter(id => id !== sessionId),
    ];
    const activeSessionId = this.activeSessionId;
    if (options?.keepActive && activeSessionId && activeSessionId !== sessionId) {
      const activeSessionIndex = nextSessionIds.indexOf(activeSessionId);
      if (activeSessionIndex >= 0) {
        nextSessionIds.splice(1, 0, ...nextSessionIds.splice(activeSessionIndex, 1));
      }
    }
    this.recentHistorySessionIds = nextSessionIds;
    this.trimRecentHistoryCache();
  }

  private forgetHistorySession(sessionId: string) {
    this.recentHistorySessionIds = this.recentHistorySessionIds.filter(id => id !== sessionId);
  }

  private trimRecentHistoryCache() {
    const validSessionIds = new Set(this.sessions.map(session => session.id));
    const nextIds: string[] = [];
    for (const sessionId of this.recentHistorySessionIds) {
      if (!validSessionIds.has(sessionId)) continue;
      if (nextIds.includes(sessionId)) continue;
      nextIds.push(sessionId);
    }

    const overflowIds = nextIds.splice(RECENT_HISTORY_CACHE_LIMIT);
    this.recentHistorySessionIds = nextIds;
    for (const sessionId of overflowIds) {
      this.findSessionById(sessionId)?.releaseHistory();
    }
  }

  async init() {
    // Terminal is disabled in web mode

    if (this.terminalInitialized) {
      return;
    }
    if (this.terminalInitPromise) {
      return this.terminalInitPromise;
    }
    this.terminalInitPromise = (async () => {
      await this.terminalGroup.initTerminals();
      if (!this.terminalGroup.empty && appController.panelVisibility.terminal) {
        this.layout.setTerminalVisible(true);
      }
      this.terminalInitialized = true;
    })().finally(() => {
      this.terminalInitPromise = null;
    });
    return this.terminalInitPromise;
  }

  async checkPathExists() {
    const { exists } = await ipcService.workspaces.checkPathExists(this.id);
    this.pathAvailable = exists;
  }

  updateData(data: Partial<WorkspaceWithSessionsData>, options: ProjectDataUpdateOptions = {}) {
    const { sessions: incomingSessions, ...rest } = data;
    this.workspaceData = { ...this.workspaceData, ...rest };
    if (incomingSessions) {
      const nextSessions: SessionModel[] = [];
      const existingSessionsById = new Map(this.sessions.map(session => [session.id, session]));
      const incomingSessionIds = new Set(incomingSessions.map(session => session.id));
      this.projectSidebarProjection.batch(() => {
        for (const sessionData of incomingSessions) {
          const existing = existingSessionsById.get(sessionData.id);
          if (existing) {
            existing.updateSessionData(sessionData);
            nextSessions.push(existing);
          } else {
            nextSessions.push(new SessionModel(sessionData, this.sessionOptions()));
          }
        }
        if (isSnapshotData(options)) {
          for (const existing of this.sessions) {
            if (!incomingSessionIds.has(existing.id)) {
              nextSessions.push(existing);
            }
          }
        }
        this.sessions = nextSessions;
        this.projectSidebarProjection.reconcile(this.sessions);
      });
      this.trimRecentHistoryCache();
      if (
        !isSnapshotData(options) &&
        this.activeSessionId &&
        !this.sessions.some(session => session.id === this.activeSessionId)
      ) {
        const nextSessionId = this.sessions[0]?.id;
        if (nextSessionId) {
          this.selectSession(nextSessionId);
        } else {
          this.deselectSession();
        }
      }
    }
  }

  async updatePath(path: string) {
    const updatedWorkspace = await ipcService.workspaces.updatePath(this.id, path);
    this.workspaceData = { ...this.workspaceData, path: updatedWorkspace.path };
    await this.checkPathExists();
  }

  async rename(name: string) {
    const updatedWorkspace = await ipcService.workspaces.rename(this.id, name);
    this.workspaceData = { ...this.workspaceData, name: updatedWorkspace.name };
  }

  async updateDefaultAgent(agent: {
    id: number | null;
    name?: string | null;
    avatarUrl?: string | null;
  }) {
    const updatedWorkspace = await ipcService.workspaces.updateDefaultAgent(this.id, {
      agentFactoryAgentId: agent.id,
      agentFactoryAgentName: agent.name ?? null,
      agentFactoryAvatarUrl: agent.avatarUrl ?? null,
    });
    this.updateData(updatedWorkspace);
  }

  async checkoutBranch(branchName: string, refType?: GitBranchRefType) {
    await this.runtime.transport.git.checkoutBranch(
      this.workspaceData.projectId,
      this.path,
      branchName,
      refType,
    );
  }

  async createBranch(branchName: string, startPoint?: string) {
    await this.runtime.transport.git.createBranch(
      this.workspaceData.projectId,
      this.path,
      branchName,
      startPoint,
    );
    await this.updateBranches();
  }

  async updateBranches() {
    const result = await this.runtime.transport.git.listBranches(
      this.workspaceData.projectId,
      this.path,
      {
        includeRemote: true,
      },
    );
    this.branchInfo = result;
  }

  async startBranchWatching() {
    try {
      await this.runtime.transport.git.watchBranch(this.workspaceData.projectId, this.path);

      this.branchWatchCleanup = ipcEvent.on(
        'git:branch-changed',
        (_event, projectId, workingDir) => {
          if (projectId === this.workspaceData.projectId && workingDir === this.path) {
            void this.updateBranches();
          }
        },
      );
    } catch (error) {
      console.error('[WorkspaceModel] Failed to start branch watching:', error);
    }
  }

  async stopBranchWatching() {
    const disposeBranchListener = () => {
      if (this.branchWatchCleanup) {
        this.branchWatchCleanup();
        this.branchWatchCleanup = null;
      }
    };

    try {
      await this.runtime.transport.git.stopWatchBranch(this.workspaceData.projectId, this.path);
    } catch (error) {
      console.error('[WorkspaceModel] Failed to stop branch watching:', error);
    } finally {
      disposeBranchListener();
    }
  }

  async createSession(options?: {
    cloudCli?: { agent?: string; options?: { model?: string; effort?: string; approvalMode?: string; readOnly: boolean } };
    name?: string;
    mode?: 'normal' | 'plan' | 'manager' | 'longrun';
    parentSessionId?: string;
    multiModelKey?: string;
    initialStatus?: 'running' | 'completed';
    gatewayChannelId?: string | null;
    resourceBucketId?: string | null;
    baseCommitHash?: string;
    agentFactoryAgent?: {
      id: number | null;
      name?: string | null;
      avatarUrl?: string | null;
    };
  }) {
      void ipcService.appConfig.refreshModelCatalogIfStale();
    const projectIdentity =
      this.workspaceData.projectId > 0
        ? { projectId: this.workspaceData.projectId }
        : { projectPath: this.getProjectPathForSessionCreate() };
    const sessionData = await this.runtime.transport.sessions.create({
      ...projectIdentity,
      ...(options?.cloudCli ? { cloudCli: options.cloudCli } : {}),
      workingDirMode: this.workspaceData.type,
      agentType: 'verdent',
      name: options?.name ?? t`New task`,
      workspaceId: this.id,
      agentFactoryAgentId: options?.agentFactoryAgent
        ? options.agentFactoryAgent.id
        : (this.workspaceData.defaultAgentFactoryAgentId ?? null),
      agentFactoryAgentName: options?.agentFactoryAgent
        ? (options.agentFactoryAgent.name ?? null)
        : (this.workspaceData.defaultAgentFactoryAgentName ?? null),
      agentFactoryAvatarUrl: options?.agentFactoryAgent
        ? (options.agentFactoryAgent.avatarUrl ?? null)
        : (this.workspaceData.defaultAgentFactoryAvatarUrl ?? null),
      ...(options?.mode === 'longrun' && { isLongRun: true }),
      ...(options?.parentSessionId && { parentSessionId: options.parentSessionId }),
      ...(options?.multiModelKey && { multiModelKey: options.multiModelKey }),
      ...(options?.initialStatus && { initialStatus: options.initialStatus }),
      ...(options?.gatewayChannelId && { gatewayChannelId: options.gatewayChannelId }),
      ...(options?.resourceBucketId && { resourceBucketId: options.resourceBucketId }),
      ...(options?.baseCommitHash && { baseCommitHash: options.baseCommitHash }),
    });
    const sessionModel = this.addSession(sessionData);
    return sessionModel;
  }

  private getProjectPathForSessionCreate() {
    const project = appController.projects.find(item => item.id === this.workspaceData.projectId);
    if (!project) {
      throw new Error('Project not found');
    }
    return project.path;
  }

  selectSession = (sessionId: string | undefined, options?: SelectSessionOptions) => {
    if (!sessionId) {
      this.deselectSession();
      return;
    }
    const newSession = this.findSessionById(sessionId);
    if (!newSession) return;

    const sameSession = this.activeSessionId === sessionId;
    const shouldLoadHistory = options?.loadHistory !== false;
    if (
      sameSession &&
      this.activeSessionHydrated &&
      (!shouldLoadHistory || newSession.hasUsableHistoryCache)
    ) {
      return;
    }

    if (!sameSession) {
      const oldSession = this.activeSession;
      oldSession?.pauseStream();

      this.activeSessionId = sessionId;
      this.activeSessionHydrated = false;
      saveActiveSessionId(this.key, sessionId);
    }

    this.hydrateActiveSession(newSession, options);
  };

  prefetchSessionHistory = async (sessionId: string): Promise<void> => {
    const session = this.findSessionById(sessionId);
    if (
      !session ||
      (session.id === this.activeSessionId && this.activeSessionHydrated) ||
      session.status !== 'completed' ||
      session.hasUsableHistoryCache ||
      session.loading
    ) {
      return;
    }

    this.rememberHistorySession(session.id, { keepActive: true });
    await session.loadHistory();
  };

  deselectSession = () => {
    const oldSession = this.activeSession;
    if (oldSession) {
      oldSession.pauseStream();
    }
    this.activeSessionId = undefined;
    this.activeSessionHydrated = false;
    saveActiveSessionId(this.key, undefined);
  };

  private hydrateActiveSession(session: SessionModel, options: SelectSessionOptions = {}) {
    this.rememberHistorySession(session.id);
    this.activeSessionHydrated = true;
    if (options.subscribeStream !== false) {
      session.resumeStream();
    }
    if (options.loadHistory !== false) {
      void session.reloadHistoryIfNeeded(session.status === 'running' ? { force: true } : undefined);
    }
    if (options.loadQueue !== false) {
      void session.messageQueue.load();
    }
  }

  addSession = (sessionData: SessionDataWithSidebarSnapshot) => {
    const exist = this.findSessionById(sessionData.id);
    if (exist) {
      exist.updateSessionData(sessionData);
      return exist;
    }

    const sessionModel = new SessionModel(sessionData, this.sessionOptions());
    this.sessions = [sessionModel, ...this.sessions];
    this.projectSidebarProjection.upsert(sessionModel);
    return sessionModel;
  };

  findSessionById = (sessionId: string | undefined) => {
    if (!sessionId) return undefined;
    return this.sessions.find(session => session.id === sessionId);
  };

  forkSession = async (sourceSessionId: string, forkMessageId: TurnBoundaryId) => {
    const sessionData = await this.transport.sessions.fork(sourceSessionId, forkMessageId);
    const sessionModel = this.addSession(sessionData);
    this.selectSession(sessionModel.id);
    return sessionModel;
  };

  removeSessionFromModel = (sessionId: string) => {
    const session = this.findSessionById(sessionId);
    if (session) {
      this.forgetHistorySession(sessionId);
      session.destroy();
    }
    this.sessions = this.sessions.filter(sessionModel => sessionModel.id !== sessionId);
    this.projectSidebarProjection.remove(sessionId);
    if (this.activeSessionId === sessionId) {
      this.deselectSession();
    }
  };

  destroy = () => {
    for (const session of this.sessions) {
      session.destroy();
    }
    this.layout?.destroy?.();
    this._multiRepoModel?.destroy();
    this._multiRepoModel = undefined;
    this._gitModel?.destroy();
    this._gitModel = undefined;
  };

  setNewTaskContent = (draft: UserMessageBlock[], images: AttachedImage[]) => {
    if (!this.newTaskDraft) {
      this.newTaskDraft = new ChatboxData({ ignorePersistedManualSelection: true });
    }
    this.newTaskDraft.cacheDraft(draft, images);
  };
}
