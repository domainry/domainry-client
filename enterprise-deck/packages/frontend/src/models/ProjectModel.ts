import { workspaceContainerRegistry } from '../services/WorkspaceContainerRegistry';
import type { ProjectSettings, ProjectWithWorkspacesData } from '@verdent/main/types';
import type { GitBranchRefType } from '@verdent/shared';
import { makeAutoObservable, observable, runInAction } from 'mobx';

import { workbenchModel } from '../components/Workbench/WorkbenchModel';
import { resolveLatestProjectPreview } from '../services/editor/projectPreviewTarget';
import { workspaceEventBus } from '../services/fileExplorer/workspaceEventBus';
import { ipcService } from '../services/IPCService';

import { loadActiveWorkspaceId, saveActiveWorkspaceId } from '../utils/WorkspaceStateStorage';
import { appController } from './AppController';
import type { ModelEventSource, ModelTransport, ProjectModelOptions } from './modelTransport';
import { isSnapshotData, type ProjectDataUpdateOptions } from './projectDataAuthority';
import { createProjectRuntime, type ProjectRuntime } from './projectRuntime';
import {
  type ProjectRef,
  type ProjectSourceCapabilities,
  type ProjectSourceKind,
  projectSourceCapabilities,
} from './projectSource';
import type { SessionModel } from './SessionModel';
import { TagModel } from './TagModel';
import { WorkspaceModel } from './WorkspaceModel';

/**
 * 项目级别的内存模型，管理项目内的 session、项目本身的配置等
 */
export class ProjectModel {
  private projectUuidRepairPromise: Promise<string | null> | null = null;
  private projectUuidRepairAttempted = false;
  // 基础项目属性
  get id() {
    return this.projectData.id;
  }
  get name() {
    return this.projectData.name;
  }
  get path() {
    return this.projectData.path;
  }
  get type() {
    return this.projectData.type;
  }
  get createdAt() {
    return this.projectData.createdAt;
  }
  get lastOpenedAt() {
    return this.projectData.lastOpenedAt;
  }
  set lastOpenedAt(value: Date | null) {
    this.projectData.lastOpenedAt = value;
  }

  get runningSessionCount() {
    return this.sessions.filter(s => s.status === 'running').length;
  }

  get pendingSessionCount() {
    return this.sessions.filter(s => s.status === 'pending').length;
  }

  get unreadSessionCount() {
    return this.sessions.filter(s => s.unread).length;
  }

  get settings() {
    return this.projectData.settings;
  }

  pathAvailable = true;

  overviewVisible = false;

  settingsVisible = false;

  settingsInitialSection: 'basic' | 'rules' | 'workspace' | 'skills' = 'basic';

  get sessions() {
    return this.workspaces.flatMap(w => w.sessions).filter(s => !s.archived);
  }

  get latestPreview() {
    const candidates = this.sessions.flatMap(session => {
      const snapshot = session.latestProjectPreviewCandidate;
      const workspace = this.workspaceBySessionIdMap.get(session.id);
      return snapshot && workspace ? [{ ...snapshot, workspacePath: workspace.path }] : [];
    });
    return resolveLatestProjectPreview(candidates);
  }

  get sessionByIdMap() {
    const map = new Map<string, SessionModel>();
    for (const workspace of this.workspaces) {
      for (const session of workspace.sessions) {
        map.set(session.id, session);
      }
    }
    return map;
  }

  get workspaceBySessionIdMap() {
    const map = new Map<string, WorkspaceModel>();
    for (const workspace of this.workspaces) {
      for (const session of workspace.sessions) {
        map.set(session.id, workspace);
      }
    }
    return map;
  }

  get multiModelChildEntriesByParentId() {
    const map = new Map<string, MultiModelChildEntry[]>();
    for (const workspace of this.workspaces) {
      for (const session of workspace.sessions) {
        if (!session.parentSessionId || !session.multiModelKey) continue;
        const entries = map.get(session.parentSessionId);
        const entry: MultiModelChildEntry = { workspace, session };
        if (entries) {
          entries.push(entry);
        } else {
          map.set(session.parentSessionId, [entry]);
        }
      }
    }
    return map;
  }

  get activeWorkspace() {
    return this.workspaces.find(w => w.id === this.activeWorkspaceId);
  }

  get activeSessionId() {
    return this.activeWorkspace?.activeSession?.id;
  }

  workspaces: WorkspaceModel[] = [];

  activeWorkspaceId: string | undefined = undefined;

  // type Remote if is loading default true
  loading = true;

  /** True when adapter init failed (all retries exhausted). Prevents auto-reconnect. */

  get activeSessionTerminalGroup() {
    return this.activeWorkspace?.terminalGroup;
  }

  get activeSessionLayout() {
    return this.activeWorkspace?.layout ?? this.workspaces[0]?.layout;
  }

  get baseWorkspace() {
    return this.workspaces.find(w => w.type === 'base');
  }

  // Selected workspaces for batch operations (Cmd+Click)
  selectedWorkspaceIds: Set<string> = new Set();

  // Multi-model group tracking
  multiModelGroups: Map<string, MultiModelGroup> = new Map();
  multiModelDisplaySessionId: string | null = null;

  // Tag model for managing project tags
  tagModel: TagModel;

  get visibleWorkspaces() {
    return this.workspaces.filter(w => !w.archived);
  }

  get sourceKind(): ProjectSourceKind {
    return this.runtime.source;
  }

  /** Identity sent to ORC; Deck keeps its numeric id for local UI relations. */
  get orchestratorProjectIdOrNull(): string | null {

    return this.projectData.projectUuid?.trim() || null;
  }

  get orchestratorProjectId(): string {
    const projectUuid = this.orchestratorProjectIdOrNull;
    if (!projectUuid) {
      throw new Error(`Local project ${this.id} is missing project_uuid`);
    }
    return projectUuid;
  }

  async ensureOrchestratorProjectId(options: { retry?: boolean } = {}): Promise<string | null> {
    const existing = this.orchestratorProjectIdOrNull;
    if (existing) return existing;

    if (this.projectUuidRepairPromise) return this.projectUuidRepairPromise;
    if (this.projectUuidRepairAttempted && !options.retry) return null;
    this.projectUuidRepairAttempted = true;

    this.projectUuidRepairPromise = this.transport.projects
      .getOrCreateProjectUuid(this.id)
      .then(projectUuid => {
        const normalized = projectUuid?.trim() || null;
        if (normalized) this.updateData({ projectUuid: normalized });
        return normalized;
      })
      .finally(() => {
        this.projectUuidRepairPromise = null;
      });
    return this.projectUuidRepairPromise;
  }

  get ref(): ProjectRef {
    return { source: this.runtime.source, projectId: this.id };
  }

  get key(): string {
    return this.runtime.projectKey;
  }

  get capabilities(): ProjectSourceCapabilities {
    return projectSourceCapabilities(this.runtime.source);
  }

  get transport(): ModelTransport {
    return this.runtime.transport;
  }

  get eventSource(): ModelEventSource {
    return this.runtime.eventSource;
  }

  readonly runtime: ProjectRuntime;

  constructor(
    private projectData: ProjectWithWorkspacesData,
    options: ProjectModelOptions,
  ) {
    this.runtime = createProjectRuntime(projectData.id, options);
    this.workspaces = projectData.workspaces.map(
      workspaceData =>
        new WorkspaceModel(
          workspaceData,
          this.runtime.createWorkspaceRuntime(workspaceData.id, workspaceData.path),
        ),
    );
    this.activeWorkspaceId =
      loadActiveWorkspaceId(
        this.key,
        this.workspaces.map(w => w.id),
      ) || this.workspaces[0]?.id;
    this.tagModel = new TagModel(this.id);

    makeAutoObservable(this, {
      activeWorkspaceId: observable.ref,
      pathAvailable: observable.ref,
      overviewVisible: observable.ref,
      settingsVisible: observable.ref,
      settingsInitialSection: observable.ref,
      selectedWorkspaceIds: observable.ref,
      multiModelDisplaySessionId: observable.ref,
      runtime: false,
    });

    this.loading = false;
    if (this.activeSession) {
      this.tryRestoreMultiModelGroup(this.activeSession.id);
    }
  }

  async initializeActiveWorkspace() {
    await this.activeWorkspace?.init();
  }

  get activeSession(): SessionModel | undefined {
    if (!this.activeSessionId) return undefined;
    return this.findSessionById(this.activeSessionId);
  }

  get displaySession(): SessionModel | undefined {
    if (!this.activeSession) return undefined;
    if (this.multiModelDisplaySessionId) {
      const session = this.findSessionById(this.multiModelDisplaySessionId);
      if (session) return session;
    }
    return this.activeSession;
  }

  get displayWorkspace(): WorkspaceModel | undefined {
    if (this.multiModelDisplaySessionId) {
      const ws = this.workspaces.find(w =>
        w.sessions.some(s => s.id === this.multiModelDisplaySessionId),
      );
      if (ws) return ws;
    }
    return this.activeWorkspace;
  }

  get activeMultiModelGroup(): MultiModelGroup | undefined {
    if (!this.activeSession) return undefined;
    return this.multiModelGroups.get(this.activeSession.id);
  }

  setMultiModelDisplaySession = async (sessionId: string | null) => {
    this.multiModelDisplaySessionId = sessionId;
    if (sessionId) {
      const session = this.findSessionById(sessionId);
      if (session) {
        session.markAsRead({ manual: true });
        await session.reloadHistoryIfNeeded();
        session.resumeStream();
        if (!session.chatboxData.configedByUser && session.lastModelConfig) {
          const config = { ...session.lastModelConfig };
          if (session.multiModelKey && config.agentModel === session.multiModelKey) {
            delete (config as Record<string, unknown>).presetId;
          }
          session.updateChatboxAgentConfigData(config);
        }
      }
    }
  };

  registerMultiModelGroup = (group: MultiModelGroup) => {
    this.multiModelGroups.set(group.parentSessionId, group);
  };

  removeMultiModelGroupItem = (parentSessionId: string, sessionId: string) => {
    const group = this.multiModelGroups.get(parentSessionId);
    if (!group) return;

    const itemIndex = group.items.findIndex(i => i.sessionId === sessionId);
    if (itemIndex === -1) return;

    const [item] = group.items.splice(itemIndex, 1);

    // Stop session and clean up workspace
    const ws = this.findWorkspaceById(item.workspaceId);
    if (ws) {
      ws.findSessionById(sessionId)?.stop('multi_model_remove_item', 'remove_session');
      this.deleteWorkspace(item.workspaceId);
    }

    // Switch display if removed item was active
    if (this.multiModelDisplaySessionId === sessionId) {
      this.setMultiModelDisplaySession(group.items[0]?.sessionId ?? null);
    }

    if (group.items.length === 0) {
      this.multiModelGroups.delete(parentSessionId);
      this.multiModelDisplaySessionId = null;
    }
  };

  mergeCurrentChildToBase = async (anchorSessionId: string): Promise<void> => {
    const childSessionId = this.multiModelDisplaySessionId;
    if (!childSessionId) return;

    await ipcService.sessions.switchMergedChild(anchorSessionId, childSessionId);

    const anchorSession = this.sessions.find(s => s.id === anchorSessionId);
    anchorSession?.setMergedChildSessionId(childSessionId);
  };

  rollbackMergedChild = async (anchorSessionId: string): Promise<void> => {
    await ipcService.sessions.rollbackMergedChild(anchorSessionId);

    const anchorSession = this.sessions.find(s => s.id === anchorSessionId);
    anchorSession?.setMergedChildSessionId(null);
  };

  private tryRestoreMultiModelGroup(sessionId: string) {
    const existing = this.multiModelGroups.get(sessionId);
    if (existing) {
      this.setMultiModelDisplaySession(existing.items[0]?.sessionId ?? null);
      return;
    }

    const items: MultiModelGroupItem[] = [];
    const childEntries = this.multiModelChildEntriesByParentId.get(sessionId) ?? [];
    for (const { workspace, session } of childEntries) {
      const modelInfo = appController.agentModels?.find(m => m.key === session.multiModelKey);
      items.push({
        workspaceId: workspace.id,
        sessionId: session.id,
        modelKey: session.multiModelKey!,
        modelDisplayName: modelInfo?.label ?? session.multiModelKey!,
      });
    }

    if (items.length > 0) {
      const sourceWorkspace = this.workspaces.find(w => w.sessions.some(s => s.id === sessionId));
      this.registerMultiModelGroup({
        parentSessionId: sessionId,
        sourceWorkspaceId: sourceWorkspace?.id ?? '',
        items,
      });
      for (const item of items) {
        const ws = this.findWorkspaceById(item.workspaceId);
        if (ws) {
          if (!ws.isVirtual) {
            ipcService.workspaces.setVirtual(ws.id, true).catch(() => {});
          }
          ws.setVirtual(true);
        }
      }
      this.setMultiModelDisplaySession(items[0].sessionId);
    }
  }

  setOverviewVisible = (visible: boolean) => {
    this.overviewVisible = visible;
  };

  openSettings = (section: 'basic' | 'rules' | 'workspace' | 'skills' = 'basic') => {
    this.settingsInitialSection = section;
    this.settingsVisible = true;
  };

  closeSettings = () => {
    this.settingsVisible = false;
  };

  getSession(sessionId: string) {
    return this.findSessionById(sessionId);
  }

  findSessionById = (sessionId: string | undefined) => {
    if (!sessionId) return undefined;
    return this.sessionByIdMap.get(sessionId);
  };

  getWorkspaceRunningCount(workspaceId: string): number {
    const ws = this.findWorkspaceById(workspaceId);
    if (!ws) return 0;
    let count = ws.runningSessionCount;
    for (const session of ws.sessions) {
      const group = this.multiModelGroups.get(session.id);
      if (group) {
        const hasRunning = group.items.some(item => {
          const child = this.getSession(item.sessionId);
          return child?.status === 'running';
        });
        if (hasRunning) count++;
      }
    }
    return count;
  }

  async updateSettings(settings: Partial<ProjectSettings>) {
    await this.transport.projects.updateSettings(this.id, settings);
    this.updateData({ settings: { ...this.settings, ...settings } });
  }

  async rename(name: string) {
    if (this.name === name) return;
    await this.transport.projects.rename(this.id, name);
    this.updateData({ name });
  }

  async updatePath(path: string) {
    if (this.path === path) return;
    await this.transport.projects.updatePath(this.id, path);
    this.updateData({ path });
    await this.reloadWorkspaces();
    await this.checkPathExists();
  }

  async reloadWorkspaces() {
    const workspacesData = await this.transport.workspaces.listByProject(this.id);
    const existingIds = new Set(this.workspaces.map(w => w.id));
    const newWorkspaces: WorkspaceModel[] = [];

    for (const workspaceData of workspacesData) {
      const existing = this.workspaces.find(w => w.id === workspaceData.id);
      if (existing) {
        existing.updateData(workspaceData);
        newWorkspaces.push(existing);
      } else {
        const newWorkspace = new WorkspaceModel(
          workspaceData,
          this.runtime.createWorkspaceRuntime(workspaceData.id, workspaceData.path),
        );
        newWorkspaces.push(newWorkspace);
      }
    }

    const activeAddedWorkspace = newWorkspaces.find(
      w => !existingIds.has(w.id) && w.id === this.activeWorkspaceId,
    );
    await activeAddedWorkspace?.init();
    const nextWorkspaceIds = new Set(newWorkspaces.map(workspace => workspace.id));
    for (const existing of this.workspaces) {
      if (!nextWorkspaceIds.has(existing.id)) {
        existing.destroy();
      }
    }
    this.workspaces = newWorkspaces;

    if (this.activeWorkspaceId && !this.workspaces.some(w => w.id === this.activeWorkspaceId)) {
      this.selectWorkspace(this.workspaces[0]?.id);
    }
  }

  async checkPathExists() {
    const { exists } = await this.transport.projects.checkPathExists(this.id);
    this.pathAvailable = exists;
  }

  async createWorkspace(
    name: string,
    baseBranch: string,
    options?: {
      copyUncommittedChangesFromBase?: boolean;
      baseBranchRefType?: GitBranchRefType;
      isVirtual?: boolean;
    },
  ) {
    const workspaceData = await ipcService.workspaces.create({
      name,
      baseBranch,
      projectId: this.id,
      baseBranchRefType: options?.baseBranchRefType,
      copyUncommittedChangesFrom: options?.copyUncommittedChangesFromBase ? baseBranch : undefined,
      isVirtual: options?.isVirtual,
    });
    const newWorkspaceData = { ...workspaceData, sessions: [] };
    const newWorkspace = new WorkspaceModel(
      newWorkspaceData,
      this.runtime.createWorkspaceRuntime(newWorkspaceData.id, newWorkspaceData.path),
    );
    await newWorkspace.init();
    runInAction(() => {
      this.workspaces.push(newWorkspace);
    });
    return newWorkspace;
  }

  async createCleanWorkspace(name: string) {
    const workspaceData = await ipcService.workspaces.createClean({
      name,
      projectId: this.id,
    });
    const newWorkspaceData = { ...workspaceData, sessions: [] };
    const newWorkspace = new WorkspaceModel(
      newWorkspaceData,
      this.runtime.createWorkspaceRuntime(newWorkspaceData.id, newWorkspaceData.path),
    );
    await newWorkspace.init();
    runInAction(() => {
      this.workspaces.push(newWorkspace);
    });
    return newWorkspace;
  }

  findWorkspaceById = (id: string) => {
    return this.workspaces.find(w => w.id === id);
  };

  findWorkspaceByPath = (dir: string) => {
    return this.workspaces.find(w => w.path === dir);
  };

  selectWorkspace = (workspaceId: string | undefined) => {
    if (this.activeWorkspaceId === workspaceId) return;
    if (workspaceId && !this.workspaces.some(w => w.id === workspaceId)) return;
    this.activeWorkspaceId = workspaceId;
    saveActiveWorkspaceId(this.key, workspaceId);
    this.setOverviewVisible(false);
    const workspace = this.activeWorkspace;
    void workspace?.init();
    workspace?.checkPathExists();
    workspace?.updateBranches();
    this.activeSessionLayout?.syncPanelVisibility();
    if (this.activeSessionLayout?.terminalVisible && this.activeSessionTerminalGroup?.empty) {
      this.activeSessionTerminalGroup.createAndActiveTerminal();
    }
  };

  goToPreviousWorktree = () => {
    const workspaces = this.visibleWorkspaces;
    if (workspaces.length === 0) return;
    const currentIndex = workspaces.findIndex(w => w.id === this.activeWorkspaceId);
    const targetIndex = currentIndex <= 0 ? workspaces.length - 1 : currentIndex - 1;
    const target = workspaces[targetIndex];
    this.selectWorkspace(target.id);
  };

  goToNextWorktree = () => {
    const workspaces = this.visibleWorkspaces;
    if (workspaces.length === 0) return;
    const currentIndex = workspaces.findIndex(w => w.id === this.activeWorkspaceId);
    const targetIndex =
      currentIndex === -1 || currentIndex >= workspaces.length - 1 ? 0 : currentIndex + 1;
    const target = workspaces[targetIndex];
    this.selectWorkspace(target.id);
  };

  selectSession = (sessionId: string | undefined) => {
    const workspace = this.findWorkspaceBySessionId(sessionId);
    if (!workspace) return;
    if (sessionId) {
      workspace.selectSession(sessionId);
      this.selectWorkspace(workspace.id);
      this.tryRestoreMultiModelGroup(sessionId);
    } else {
      workspace.deselectSession();
    }
    if (!this.activeMultiModelGroup) {
      this.multiModelDisplaySessionId = null;
    }
    return this.activeSession;
  };

  archiveSession = async (sessionId: string) => {
    const workspace = this.findWorkspaceBySessionId(sessionId);
    const activeRoute = workbenchModel.explicitActiveRoute;
    const isActive = activeRoute?.kind === 'manager-session' && activeRoute.id === sessionId;

    if (isActive && workspace) {
      const next = workspace.getFirstManagerSession(sessionId);
      if (next) {
        workbenchModel.openMain('manager-session', { id: next.id });
        workspace.selectSession(next.id);
      }
    }

    const session = this.findSessionById(sessionId);
    if (session) session.archived = true;
    await this.transport.sessions.setArchived(sessionId, true);
  };

  unarchiveSession = async (sessionId: string) => {
    const session = this.findSessionById(sessionId);
    if (session) session.archived = false;
    await this.transport.sessions.setArchived(sessionId, false);
  };

  private async deleteSessionAutomations(sessionId: string) {
    const allJobs = await ipcService.automations.list();
    const jobs = allJobs.filter(job => job.group_id === sessionId);
    await Promise.all(jobs.map(job => ipcService.automations.delete(job.job_id)));
  }

  deleteSession = async (sessionId: string) => {
    const session = this.findSessionById(sessionId);
    if (!session) return;
    if (session) {
      session.isDeleting = true;
    }

    try {
      // Switch route away from the deleted session before removing it
      const activeWs = this.findWorkspaceBySessionId(sessionId);
      const activeRoute = workbenchModel.explicitActiveRoute;

      if (activeRoute?.kind === 'manager-session' && activeRoute.id === sessionId) {
        if (activeWs) {
          const next = activeWs.getFirstManagerSession(sessionId);
          if (next) {
            workbenchModel.openMain('manager-session', { id: next.id });
            activeWs.selectSession(next.id);
          }
        }
      } else if (
        activeRoute?.kind === 'project-task' &&
        activeRoute.projectId === this.id &&
        (activeRoute.projectSource ?? 'local') === this.sourceKind &&
        activeRoute.taskId === sessionId
      ) {
        workbenchModel.openMain('new-task', {
          projectId: this.id,
          projectSource: this.sourceKind,
          workspaceId: activeWs?.id,
        });
      }

      this.multiModelDisplaySessionId = null;

      const childWorkspaceIds: string[] = [];
      for (const ws of this.workspaces) {
        // Only virtual workspaces are auto-managed by the multi-model flow.
        // Regular forks can share the base workspace or live in user-managed worktrees,
        // so deleting the parent session must not remove those workspaces.
        if (!ws.isVirtual) {
          continue;
        }
        for (const s of ws.sessions) {
          if (s.parentSessionId === sessionId && s?.multiModelKey) {
            childWorkspaceIds.push(ws.id);
            break;
          }
        }
      }

      this.multiModelGroups.delete(sessionId);

      await Promise.all(
        childWorkspaceIds.map(wsId =>
          this.deleteWorkspace(wsId).catch(e =>
            console.error(`[MultiModel] Failed to delete workspace ${wsId}`, e),
          ),
        ),
      );

      if (this === appController.managerSession.project) {
        try {
          await this.deleteSessionAutomations(sessionId);
        } catch (error) {
          console.warn('[ProjectModel] Failed to delete session automations', error);
        }

        const userId = appController.user.userId;
        if (userId) {
          await ipcService.projects.removeManagerSessionWorkspace(userId, sessionId);
        }
      }

      await this.transport.sessions.delete(sessionId);
      const workspace = this.findWorkspaceByPath(session.workingDir);
      if (workspace) {
        workspace.removeSessionFromModel(sessionId);
      }
    } catch (error) {
      if (session) {
        session.isDeleting = false;
      }
      throw error;
    }
  };

  destroy = () => {
    this.workspaces.forEach(w => {
      w.destroy();
    });
  };

  deleteWorkspace = async (workspaceId: string, deleteBranch = false) => {
    // 在删除之前获取 workspace 信息，用于触发事件
    const workspace = this.workspaces.find(w => w.id === workspaceId);

    const prevVisibleIndex = this.visibleWorkspaces.findIndex(w => w.id === workspaceId);
    workspace?.destroy();
    this.workspaces = this.workspaces.filter(w => w.id !== workspaceId);
    if (this.activeWorkspaceId === workspaceId) {
      const visible = this.visibleWorkspaces;
      let nextIndex: number;
      if (prevVisibleIndex === -1) {
        nextIndex = 0;
      } else if (prevVisibleIndex < visible.length) {
        nextIndex = prevVisibleIndex;
      } else {
        nextIndex = Math.max(prevVisibleIndex - 1, 0);
      }
      this.selectWorkspace(visible[nextIndex]?.id);
    }

    // 触发 workspace 删除事件（用于清理文件浏览器缓存等）
    if (workspace) {
      workspaceEventBus.fireWorkspaceDeleted({
        projectId: this.id,
        workingDir: workspace.path,
        workspaceId: workspace.id,
      });
    }

    // 清理 workspace 的 DI 容器
    workspaceContainerRegistry.close(workspace?.key ?? workspaceId);

    // Clean up selection state
    this.deselectWorkspace(workspaceId);

    await ipcService.workspaces.delete(workspaceId, deleteBranch);
  };

  async reorderWorkspaces(newOrderIds: string[], movedWorkspaceId: string) {
    const previousOrder = this.workspaces.slice();
    const idToWorkspace = new Map(this.workspaces.map(workspace => [workspace.id, workspace]));
    const newOrderSet = new Set(newOrderIds);

    const nextOrder: WorkspaceModel[] = [];
    for (const id of newOrderIds) {
      const workspace = idToWorkspace.get(id);
      if (!workspace) return;
      nextOrder.push(workspace);
    }

    // Append workspaces not in newOrderIds (e.g. archived items), preserving relative order
    for (const workspace of previousOrder) {
      if (!newOrderSet.has(workspace.id)) {
        nextOrder.push(workspace);
      }
    }

    if (nextOrder.length !== this.workspaces.length) {
      return;
    }

    runInAction(() => {
      this.workspaces = nextOrder;
    });

    // Calculate beforeId/afterId only among visible (non-archived) workspaces
    const visibleNextOrder = nextOrder.filter(w => !w.archived);
    const visibleTargetIndex = visibleNextOrder.findIndex(w => w.id === movedWorkspaceId);
    const beforeWorkspace =
      visibleTargetIndex > 0 ? visibleNextOrder[visibleTargetIndex - 1] : undefined;
    const afterWorkspace =
      visibleTargetIndex < visibleNextOrder.length - 1
        ? visibleNextOrder[visibleTargetIndex + 1]
        : undefined;

    try {
      await ipcService.workspaces.reorder({
        projectId: this.id,
        movedId: movedWorkspaceId,
        beforeId: beforeWorkspace?.id,
        afterId: afterWorkspace?.id,
      });
    } catch (error) {
      runInAction(() => {
        this.workspaces = previousOrder;
      });
      throw error;
    }
  }

  setLoading = (loading: boolean) => {
    this.loading = loading;
  };

  toggleActiveSessionTerminal = () => {
    const layout = this.activeSessionLayout;
    if (!layout) return;
    layout.toggleTerminalVisible();
    if (layout.terminalVisible && this.activeSessionTerminalGroup?.empty) {
      this.activeSessionTerminalGroup.createAndActiveTerminal();
    }
  };

  findWorkspaceBySessionId = (sessionId: string | undefined) => {
    if (!sessionId) return undefined;
    return this.workspaceBySessionIdMap.get(sessionId);
  };

  // Archive workspace methods
  isWorkspaceArchived = (workspaceId: string) => {
    const workspace = this.findWorkspaceById(workspaceId);
    return workspace?.archived ?? false;
  };

  archiveWorkspace = async (workspaceId: string) => {
    const workspace = this.findWorkspaceById(workspaceId);
    if (!workspace || workspace.type === 'base') return;

    await ipcService.workspaces.setArchived(workspaceId, true);
    workspace.setArchived(true);

    if (this.activeWorkspaceId === workspaceId) {
      const nextVisible = this.visibleWorkspaces[0];
      if (nextVisible) {
        this.selectWorkspace(nextVisible.id);
      }
    }
  };

  unarchiveWorkspace = async (workspaceId: string) => {
    const workspace = this.findWorkspaceById(workspaceId);
    if (!workspace) return;

    await ipcService.workspaces.setArchived(workspaceId, false);
    workspace.setArchived(false);
  };

  // Multi-select methods for batch operations
  isWorkspaceSelected = (workspaceId: string) => {
    return this.selectedWorkspaceIds.has(workspaceId);
  };

  toggleWorkspaceSelection = (workspaceId: string) => {
    const workspace = this.findWorkspaceById(workspaceId);
    if (!workspace || workspace.type === 'base') return;

    const newSelectedIds = new Set(this.selectedWorkspaceIds);
    if (newSelectedIds.has(workspaceId)) {
      newSelectedIds.delete(workspaceId);
    } else {
      newSelectedIds.add(workspaceId);
    }
    this.selectedWorkspaceIds = newSelectedIds;
  };

  selectWorkspaceForBatch = (workspaceId: string) => {
    const workspace = this.findWorkspaceById(workspaceId);
    if (!workspace || workspace.type === 'base') return;

    const newSelectedIds = new Set(this.selectedWorkspaceIds);
    newSelectedIds.add(workspaceId);
    this.selectedWorkspaceIds = newSelectedIds;
  };

  deselectWorkspace = (workspaceId: string) => {
    const newSelectedIds = new Set(this.selectedWorkspaceIds);
    newSelectedIds.delete(workspaceId);
    this.selectedWorkspaceIds = newSelectedIds;
  };

  clearWorkspaceSelection = () => {
    this.selectedWorkspaceIds = new Set();
  };

  get selectedWorkspaces() {
    return this.workspaces.filter(w => this.selectedWorkspaceIds.has(w.id));
  }

  // Batch operations
  archiveSelectedWorkspaces = async () => {
    const workspacesToArchive = this.selectedWorkspaces.filter(w => w.type !== 'base');
    for (const workspace of workspacesToArchive) {
      await this.archiveWorkspace(workspace.id);
    }
    this.clearWorkspaceSelection();
  };

  unarchiveSelectedWorkspaces = async () => {
    const workspacesToUnarchive = this.selectedWorkspaces;
    for (const workspace of workspacesToUnarchive) {
      await this.unarchiveWorkspace(workspace.id);
    }
    this.clearWorkspaceSelection();
  };

  deleteSelectedWorkspaces = async (deleteBranch = false) => {
    const workspacesToDelete = this.selectedWorkspaces.filter(w => w.type !== 'base');
    for (const workspace of workspacesToDelete) {
      await this.deleteWorkspace(workspace.id, deleteBranch);
    }
    this.clearWorkspaceSelection();
  };

  updateData(data: Partial<ProjectWithWorkspacesData>, options: ProjectDataUpdateOptions = {}) {
    runInAction(() => {
      const { workspaces: incomingWorkspaces, ...rest } = data;
      this.projectData = { ...this.projectData, ...rest };
      if (incomingWorkspaces) {
        const nextWorkspaces: WorkspaceModel[] = [];
        for (const workspaceData of incomingWorkspaces) {
          const existing = this.workspaces.find(workspace => workspace.id === workspaceData.id);
          if (existing) {
            existing.updateData(workspaceData, options);
            nextWorkspaces.push(existing);
          } else {
            nextWorkspaces.push(
              new WorkspaceModel(
                workspaceData,
                this.runtime.createWorkspaceRuntime(workspaceData.id, workspaceData.path),
              ),
            );
          }
        }
        if (isSnapshotData(options)) {
          const incomingWorkspaceIds = new Set(incomingWorkspaces.map(workspace => workspace.id));
          for (const existing of this.workspaces) {
            if (!incomingWorkspaceIds.has(existing.id)) {
              nextWorkspaces.push(existing);
            }
          }
        } else {
          const nextWorkspaceIds = new Set(nextWorkspaces.map(workspace => workspace.id));
          for (const existing of this.workspaces) {
            if (!nextWorkspaceIds.has(existing.id)) {
              existing.destroy();
            }
          }
        }
        this.workspaces = nextWorkspaces;
        if (
          !isSnapshotData(options) &&
          this.activeWorkspaceId &&
          !this.workspaces.some(workspace => workspace.id === this.activeWorkspaceId)
        ) {
          this.selectWorkspace(this.workspaces[0]?.id);
        }
      }
    });
  }
}

export interface MultiModelGroupItem {
  workspaceId: string;
  sessionId: string;
  modelKey: string;
  modelDisplayName: string;
}

export interface MultiModelGroup {
  parentSessionId: string;
  sourceWorkspaceId: string;
  items: MultiModelGroupItem[];
}

interface MultiModelChildEntry {
  workspace: WorkspaceModel;
  session: SessionModel;
}
