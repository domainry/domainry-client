import type { ProjectWithWorkspacesData, WorkspaceWithSessionsData } from '@verdent/main/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  saveActiveWorkspaceId: vi.fn(),
  workspaceUpdates: new Map<string, unknown[]>(),
  workspaceInitializations: [] as string[],
}));

vi.mock('../components/Workbench/WorkbenchModel', () => ({
  workbenchModel: {
    explicitActiveRoute: null,
  },
}));

vi.mock('../services/fileExplorer/workspaceEventBus', () => ({
  workspaceEventBus: {
    fireWorkspaceDeleted: vi.fn(),
  },
}));

vi.mock('../services/IPCService', () => ({
  ipcService: {
    client: {
      setSidebarVibrancy: vi.fn(),
    },
    projects: {
      checkPathExists: vi.fn(),
      getRemoteStatus: vi.fn(),
      reconnectRemote: vi.fn(),
    },
    workspaces: {
      delete: vi.fn(),
      listByProject: vi.fn(),
      reorder: vi.fn(),
      setVirtual: vi.fn(),
    },
  },
}));

vi.mock('../services/WorkspaceContainerRegistry', () => ({
  workspaceContainerRegistry: {
    close: vi.fn(),
  },
}));

vi.mock('../utils/WorkspaceStateStorage', () => ({
  loadActiveWorkspaceId: vi.fn(() => undefined),
  saveActiveWorkspaceId: mocks.saveActiveWorkspaceId,
}));

vi.mock('./AppController', () => ({
  appController: {
    projects: [],
  },
}));

vi.mock('./TagModel', () => ({
  TagModel: class {},
}));

vi.mock('./WorkspaceModel', () => ({
  WorkspaceModel: class {
    id: string;
    archived: boolean;
    isVirtual: boolean;
    layout = { destroy: vi.fn(), syncPanelVisibility: vi.fn() };
    sessions = [];
    terminalGroup = { empty: true };
    type: string;
    destroy = vi.fn();

    constructor(workspaceData: WorkspaceWithSessionsData) {
      this.id = workspaceData.id;
      this.archived = workspaceData.archived;
      this.isVirtual = workspaceData.isVirtual;
      this.type = workspaceData.type;
    }

    async init() {
      mocks.workspaceInitializations.push(this.id);
    }

    async checkPathExists() {}

    async updateBranches() {}

    updateData(data: WorkspaceWithSessionsData, options?: unknown) {
      mocks.workspaceUpdates.set(this.id, [data, options]);
    }
  },
}));

import { ProjectModel } from './ProjectModel';

function createWorkspace(id: string): WorkspaceWithSessionsData {
  const now = new Date('2026-05-27T00:00:00.000Z');
  return {
    id,
    projectId: 1,
    name: id,
    path: `/demo/${id}`,
    type: 'base',
    archived: false,
    isVirtual: false,
    createdAt: now,
    updatedAt: now,
    sessions: [],
  };
}

function createProject(workspaceIds: string[]): ProjectWithWorkspacesData {
  const now = new Date('2026-05-27T00:00:00.000Z');
  return {
    id: 1,
    name: 'Project',
    path: '/demo',
    type: 'local',
    userId: 'user-1',
    settings: {},
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    workspaces: workspaceIds.map(createWorkspace),
  };
}

describe('ProjectModel.updateData authority', () => {
  beforeEach(() => {
    mocks.saveActiveWorkspaceId.mockClear();
    mocks.workspaceUpdates.clear();
    mocks.workspaceInitializations.length = 0;
  });

  it('does not initialize terminals until the project becomes active', async () => {
    const project = new ProjectModel(createProject(['w1', 'w2']), { source: 'local' });

    expect(mocks.workspaceInitializations).toEqual([]);

    await project.initializeActiveWorkspace();

    expect(mocks.workspaceInitializations).toEqual(['w1']);
  });

  it('prunes omitted workspaces by default for authoritative data', () => {
    const project = new ProjectModel(createProject(['w1', 'w2']), { source: 'local' });

    project.updateData(createProject(['w2']));

    expect(project.workspaces.map(workspace => workspace.id)).toEqual(['w2']);
    expect(mocks.workspaceUpdates.get('w2')?.[1]).toEqual({});
  });

  it('preserves omitted workspaces and passes snapshot authority for snapshot data', () => {
    const project = new ProjectModel(createProject(['w1', 'w2']), { source: 'local' });

    project.updateData(createProject(['w2']), { authority: 'snapshot' });

    expect(project.workspaces.map(workspace => workspace.id)).toEqual(['w2', 'w1']);
    expect(mocks.workspaceUpdates.get('w2')?.[1]).toEqual({ authority: 'snapshot' });
  });

  it('only retries project UUID repair when explicitly requested', async () => {
    const getOrCreateProjectUuid = vi
      .fn()
      .mockRejectedValueOnce(new Error('database busy'))
      .mockResolvedValueOnce('repaired-project-uuid');
    const project = new ProjectModel(createProject([]), {
      source: 'local',
      transport: { projects: { getOrCreateProjectUuid } } as never,
    });

    await expect(project.ensureOrchestratorProjectId()).rejects.toThrow('database busy');
    await expect(project.ensureOrchestratorProjectId()).resolves.toBeNull();
    await expect(project.ensureOrchestratorProjectId({ retry: true })).resolves.toBe(
      'repaired-project-uuid',
    );

    expect(getOrCreateProjectUuid).toHaveBeenCalledTimes(2);
    expect(project.orchestratorProjectIdOrNull).toBe('repaired-project-uuid');
  });

});
