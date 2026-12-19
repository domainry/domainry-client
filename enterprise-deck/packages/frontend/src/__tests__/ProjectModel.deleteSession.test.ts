import type {
  ProjectSettings,
  ProjectWithWorkspacesData,
  SessionData,
  WorkspaceWithSessionsData,
} from '@verdent/main/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  deleteSession: vi.fn<() => Promise<void>>(),
  deleteWorkspace: vi.fn<(workspaceId: string, deleteBranch?: boolean) => Promise<void>>(),
  automationsList: vi.fn<() => Promise<unknown[]>>(),
  automationsDelete: vi.fn<() => Promise<void>>(),
  setVirtual: vi.fn<(workspaceId: string, isVirtual: boolean) => Promise<void>>(),
  fireWorkspaceDeleted: vi.fn<(payload: unknown) => void>(),
  closeWorkspaceContainer: vi.fn<(workspaceId: string) => void>(),
  saveActiveWorkspaceId: vi.fn<(projectId: number, workspaceId?: string) => void>(),
}));

vi.mock('../services/IPCService', () => ({
  ipcService: {
    client: {
      setSidebarVibrancy: vi.fn(),
    },
    sessions: {
      delete: mocks.deleteSession,
    },
    automations: {
      list: mocks.automationsList,
      delete: mocks.automationsDelete,
    },
    workspaces: {
      delete: mocks.deleteWorkspace,
      setVirtual: mocks.setVirtual,
    },
    projects: {
      getRemoteStatus: vi.fn(),
      reconnectRemote: vi.fn(),
      checkPathExists: vi.fn(),
    },
  },
}));

vi.mock('../services/fileExplorer/workspaceEventBus', () => ({
  workspaceEventBus: {
    fireWorkspaceDeleted: mocks.fireWorkspaceDeleted,
  },
}));

vi.mock('../services/WorkspaceContainerRegistry', () => ({
  workspaceContainerRegistry: {
    close: mocks.closeWorkspaceContainer,
  },
}));

vi.mock('../utils/WorkspaceStateStorage', () => ({
  loadActiveWorkspaceId: () => undefined,
  saveActiveWorkspaceId: mocks.saveActiveWorkspaceId,
}));

vi.mock('../models/AppController', () => ({
  appController: {
    agentModels: [],
    projectsLoading: false,
    projectByIdMap: new Map(),
    user: {
      userId: null,
    },
    managerSetupChannelType: undefined,
    managerSession: {
      project: null,
      workspace: null,
      managerSessions: [],
      initialActiveSessionId: undefined,
      session: undefined,
    },
  },
}));

vi.mock('../models/TagModel', () => ({
  TagModel: class TagModel {},
}));

vi.mock('../models/SessionModel', () => ({
  SessionModel: class SessionModel {
    isDeleting = false;
    chatboxData = { configedByUser: false };
    lastModelConfig = null;

    constructor(private readonly sessionData: SessionData) {}

    get id() {
      return this.sessionData.id;
    }

    get name() {
      return this.sessionData.name;
    }

    get status() {
      return this.sessionData.status;
    }

    get unread() {
      return this.sessionData.unread;
    }

    get parentSessionId() {
      return this.sessionData.parentSessionId;
    }

    get multiModelKey() {
      return this.sessionData.multiModelKey;
    }

    get workingDir() {
      return this.sessionData.workingDir;
    }

    get createdAt() {
      return this.sessionData.createdAt;
    }

    get runStartedAt() {
      return this.sessionData.runStartedAt;
    }

    get pinned() {
      return this.sessionData.pinned;
    }

    get pinnedAt() {
      return this.sessionData.pinnedAt;
    }

    markAsRead() {}

    async reloadHistoryIfNeeded() {}

    resumeStream() {}

    updateChatboxAgentConfigData() {}

    setMergedChildSessionId() {}

    stop() {}
  },
}));

vi.mock('../models/WorkspaceModel', async () => {
  const { SessionModel } = await import('../models/SessionModel');

  return {
    WorkspaceModel: class WorkspaceModel {
      id: string;
      sessions: InstanceType<typeof SessionModel>[];
      activeSessionId: string | undefined = undefined;
      terminalGroup = {};
      layout = { destroy: vi.fn<() => void>() };
      pathAvailable = true;
      branchInfo = { branches: [], detached: false };
      private readonly workspaceData: WorkspaceWithSessionsData;

      constructor(workspaceData: WorkspaceWithSessionsData) {
        this.workspaceData = workspaceData;
        this.id = workspaceData.id;
        this.sessions = workspaceData.sessions.map(session => new SessionModel(session));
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

      get activeSession() {
        return this.sessions.find(session => session.id === this.activeSessionId);
      }

      async init() {}

      destroy() {}

      selectSession(sessionId: string) {
        this.activeSessionId = sessionId;
      }

      deselectSession() {
        this.activeSessionId = undefined;
      }

      removeSessionFromModel(sessionId: string) {
        this.sessions = this.sessions.filter(session => session.id !== sessionId);
        if (this.activeSessionId === sessionId) {
          this.activeSessionId = this.sessions[0]?.id;
        }
      }

      setVirtual(isVirtual: boolean) {
        this.workspaceData.isVirtual = isVirtual;
      }

      async checkPathExists() {}

      async updateBranches() {}
    },
  };
});

import { ProjectModel } from '../models/ProjectModel';
import { appController } from '../models/AppController';
import { ipcService } from '../services/IPCService';

function createProjectSettings(): ProjectSettings {
  return {};
}

function createSession(
  overrides: Partial<SessionData> & Pick<SessionData, 'id' | 'workspaceId' | 'workingDir'>,
): SessionData {
  const now = new Date('2026-03-25T00:00:00.000Z');
  return {
    id: overrides.id,
    name: overrides.name ?? 'Task',
    nameManuallyEdited: false,
    status: overrides.status ?? 'completed',
    agentType: overrides.agentType ?? 'verdent',
    workingDir: overrides.workingDir,
    settings: undefined,
    workingDirMode: overrides.workingDirMode ?? 'base',
    archived: false,
    unread: false,
    pinned: false,
    pinnedAt: null,
    lastViewedAt: null,
    runStartedAt: overrides.runStartedAt ?? now,
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
    projectId: overrides.projectId ?? 1,
    workspaceId: overrides.workspaceId,
    agentSessionId: null,
    resourceBucketId: null,
    parentSessionId: overrides.parentSessionId ?? null,
    forkedBeforeMessageId: null,
    forkedBeforeTurnUserMessageId: null,
    forkSourceWorkspaceId: null,
    undoAnchor: null,
    tagIds: null,
    multiModelKey: overrides.multiModelKey ?? null,
    baseCommitHash: null,
    mergedChildSessionId: null,
  };
}

function createWorkspace(
  overrides: Partial<WorkspaceWithSessionsData> &
    Pick<WorkspaceWithSessionsData, 'id' | 'type' | 'path'>,
): WorkspaceWithSessionsData {
  const now = new Date('2026-03-25T00:00:00.000Z');
  return {
    id: overrides.id,
    name: overrides.name ?? overrides.id,
    type: overrides.type,
    path: overrides.path,
    baseBranch: overrides.baseBranch ?? null,
    projectId: overrides.projectId ?? 1,
    orderIndex: overrides.orderIndex ?? 0,
    archived: overrides.archived ?? false,
    isVirtual: overrides.isVirtual ?? false,
    createdAt: overrides.createdAt ?? now,
    sessions: overrides.sessions ?? [],
  };
}

function createProject(workspaces: WorkspaceWithSessionsData[]): ProjectWithWorkspacesData {
  const now = new Date('2026-03-25T00:00:00.000Z');
  return {
    id: 1,
    name: 'Demo project',
    path: '/repo',
    settings: createProjectSettings(),
    type: 'local',
    userId: null,
    lastOpenedAt: null,
    createdAt: now,
    updatedAt: now,
    workspaces,
  };
}

describe('ProjectModel.deleteSession', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.deleteSession.mockResolvedValue(undefined);
    mocks.deleteWorkspace.mockResolvedValue(undefined);
    mocks.automationsList.mockResolvedValue([]);
    mocks.automationsDelete.mockResolvedValue(undefined);
    mocks.setVirtual.mockResolvedValue(undefined);
    appController.managerSession.project = null;
  });

  it('only deletes managed virtual child workspaces', async () => {
    const parentSession = createSession({
      id: 'sess-parent',
      workspaceId: 'ws-base',
      workingDir: '/repo',
    });
    const sameWorkspaceFork = createSession({
      id: 'sess-base-fork',
      workspaceId: 'ws-base',
      workingDir: '/repo',
      parentSessionId: parentSession.id,
    });
    const virtualChild = createSession({
      id: 'sess-virtual-child',
      workspaceId: 'ws-virtual',
      workingDir: '/repo/.worktrees/model-a',
      workingDirMode: 'worktree',
      parentSessionId: parentSession.id,
      multiModelKey: 'gpt-4.1',
    });
    const featureWorkspaceFork = createSession({
      id: 'sess-feature-fork',
      workspaceId: 'ws-feature',
      workingDir: '/repo/.worktrees/feature',
      workingDirMode: 'worktree',
      parentSessionId: parentSession.id,
    });

    const project = new ProjectModel(
      createProject([
        createWorkspace({
          id: 'ws-base',
          type: 'base',
          path: '/repo',
          sessions: [parentSession, sameWorkspaceFork],
        }),
        createWorkspace({
          id: 'ws-virtual',
          type: 'worktree',
          path: '/repo/.worktrees/model-a',
          isVirtual: true,
          orderIndex: 1,
          sessions: [virtualChild],
        }),
        createWorkspace({
          id: 'ws-feature',
          type: 'worktree',
          path: '/repo/.worktrees/feature',
          orderIndex: 2,
          sessions: [featureWorkspaceFork],
        }),
      ]),
      { source: 'local' },
    );

    await project.deleteSession(parentSession.id);

    expect(ipcService.workspaces.delete).toHaveBeenCalledTimes(1);
    expect(ipcService.workspaces.delete).toHaveBeenCalledWith('ws-virtual', false);
    expect(project.findWorkspaceById('ws-base')).toBeDefined();
    expect(project.findWorkspaceById('ws-feature')).toBeDefined();
    expect(ipcService.sessions.delete).toHaveBeenCalledWith(parentSession.id);
  });

  it('deletes automations owned by deleted manager session', async () => {
    const managerSession = createSession({
      id: 'manager-session-1',
      workspaceId: 'ws-manager',
      workingDir: '/manager',
    });
    const project = new ProjectModel(
      createProject([
        createWorkspace({
          id: 'ws-manager',
          type: 'base',
          path: '/manager',
          sessions: [managerSession],
        }),
      ]),
      { source: 'local' },
    );
    appController.managerSession.project = project;
    mocks.automationsList.mockResolvedValueOnce([
      { job_id: 'job-owned', group_id: managerSession.id },
      { job_id: 'job-other', group_id: 'manager-session-2' },
    ]);

    await project.deleteSession(managerSession.id);

    expect(mocks.automationsList).toHaveBeenCalled();
    expect(mocks.automationsDelete).toHaveBeenCalledWith('job-owned');
    expect(mocks.automationsDelete).not.toHaveBeenCalledWith('job-other');
    expect(ipcService.sessions.delete).toHaveBeenCalledWith(managerSession.id);
  });

  it('keeps deleting manager session when automation cleanup fails', async () => {
    const managerSession = createSession({
      id: 'manager-session-1',
      workspaceId: 'ws-manager',
      workingDir: '/manager',
    });
    const project = new ProjectModel(
      createProject([
        createWorkspace({
          id: 'ws-manager',
          type: 'base',
          path: '/manager',
          sessions: [managerSession],
        }),
      ]),
      { source: 'local' },
    );
    appController.managerSession.project = project;
    mocks.automationsList.mockRejectedValueOnce(new Error('list failed'));

    await project.deleteSession(managerSession.id);

    expect(mocks.automationsList).toHaveBeenCalled();
    expect(ipcService.sessions.delete).toHaveBeenCalledWith(managerSession.id);
  });
});
