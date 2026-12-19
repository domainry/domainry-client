import type { ModelTransport } from '@/models/modelTransport';
import type { WorkspaceModel } from '@/models/WorkspaceModel';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getFileStat: vi.fn(),
  openFileIntent: vi.fn(),
  resolveArtifactFilePath: vi.fn((item: { filePath: string }) => item.filePath),
  resolveArtifactSourceWorkspace: vi.fn(),
  showErrorToast: vi.fn(),
}));

vi.mock('@/components/AppViewModel', () => ({
  appViewModel: { showErrorToast: mocks.showErrorToast },
}));

vi.mock('@/components/MobileHtmlPreview/mobileHtmlPreviewService', () => ({
  mobileHtmlPreviewService: { show: vi.fn() },
}));

vi.mock('@/services/IPCService', () => ({
  ipcService: {
    file: {
      getFileStat: mocks.getFileStat,
      openPath: vi.fn(),
      readFileBuffer: vi.fn(),
    },
  },
}));

vi.mock('@/services/ServiceBridge', () => ({
  isWebMode: () => false,
}));

vi.mock('@/services/editor/openFileIntent', () => ({
  openFileIntent: mocks.openFileIntent,
}));

vi.mock('@/utils/imagePreviewUrl', () => ({
  buildFilePreviewUrl: vi.fn(),
}));

vi.mock('./artifactUtils', () => ({
  createArtifactFileUrl: (filePath: string) => `file://${filePath}`,
  getArtifactFileExt: (filePath: string) => filePath.split('.').pop()?.toLowerCase() ?? '',
  getArtifactFileName: (filePath: string) => filePath.split('/').pop() ?? filePath,
  resolveArtifactFilePath: mocks.resolveArtifactFilePath,
  resolveArtifactSourceWorkspace: mocks.resolveArtifactSourceWorkspace,
}));

import { openArtifact } from './artifactOpen';

describe('openArtifact', () => {
  beforeEach(() => {
    mocks.getFileStat.mockReset();
    mocks.getFileStat.mockResolvedValue({
      mtime: 0,
      size: 0,
      isFile: true,
      isDirectory: false,
    });
    mocks.openFileIntent.mockReset();
    mocks.resolveArtifactFilePath.mockReset();
    mocks.resolveArtifactFilePath.mockImplementation(item => item.filePath);
    mocks.resolveArtifactSourceWorkspace.mockReset();
    mocks.resolveArtifactSourceWorkspace.mockImplementation(
      (_item, _fullPath, fallbackWorkspace) => fallbackWorkspace,
    );
    mocks.showErrorToast.mockReset();
  });

  it('keeps standalone Markdown rendering bound to the source workspace transport', async () => {
    const transport = {
      file: {
        getFileStat: vi.fn().mockResolvedValue({
          mtime: 0,
          size: 0,
          isFile: true,
          isDirectory: false,
        }),
        readFile: vi.fn(),
      },
    } as unknown as ModelTransport;
    const workspace = {
      id: 'workspace-cloud',
      key: 'cloud:42:workspace-cloud',
      projectId: 42,
      path: '/workspace/cloud-project',
      transport,
    } as WorkspaceModel;

    await openArtifact({
      item: {
        filePath: '/workspace/cloud-project/README.md',
        taskSessionId: '',
      },
      fallbackWorkspace: workspace,
    });

    expect(mocks.openFileIntent).toHaveBeenCalledWith({
      workspaceId: 'manager-standalone',
      filePath: '/workspace/cloud-project/README.md',
      delegateSystemOpen: true,
      markdownSourceContext: {
        sourceId: 'cloud:42:workspace-cloud',
        projectId: 42,
        workingDir: '/workspace/cloud-project',
        transport,
      },
    });
  });

  it('uses the resolved task owner instead of a conflicting fallback workspace', async () => {
    const getFileStat = vi.fn().mockResolvedValue({
      mtime: 0,
      size: 0,
      isFile: true,
      isDirectory: false,
    });
    const ownerTransport = {
      file: { getFileStat, readFile: vi.fn() },
    } as unknown as ModelTransport;
    const ownerWorkspace = {
      id: 'workspace-worker',
      key: 'ssh:42:worker',
      projectId: 42,
      path: '/workspace/worker',
      transport: ownerTransport,
    } as WorkspaceModel;
    const fallbackWorkspace = {
      key: 'local:7:fallback',
      projectId: 7,
      path: '/workspace/fallback',
      transport: { file: { readFile: vi.fn() } },
    } as unknown as WorkspaceModel;
    mocks.resolveArtifactSourceWorkspace.mockReturnValue(ownerWorkspace);

    await openArtifact({
      item: {
        filePath: '/workspace/worker/README.md',
        taskSessionId: 'worker-session',
      },
      fallbackWorkspace,
    });

    expect(mocks.resolveArtifactSourceWorkspace).toHaveBeenCalledWith(
      {
        filePath: '/workspace/worker/README.md',
        taskSessionId: 'worker-session',
      },
      '/workspace/worker/README.md',
      fallbackWorkspace,
    );
    expect(getFileStat).toHaveBeenCalledWith(
      42,
      '/workspace/worker/README.md',
      'workspace-worker',
    );
    expect(mocks.openFileIntent).toHaveBeenCalledWith(
      expect.objectContaining({
        markdownSourceContext: {
          sourceId: 'ssh:42:worker',
          projectId: 42,
          workingDir: '/workspace/worker',
          transport: ownerTransport,
        },
      }),
    );
  });

  it('opens the owning project workspace with its file tree collapsed when requested', async () => {
    const getFileStat = vi.fn().mockResolvedValue({
      mtime: 0,
      size: 0,
      isFile: true,
      isDirectory: false,
    });
    const workspace = {
      id: 'workspace-cloud',
      key: 'cloud:42:workspace-cloud',
      projectId: 42,
      path: '/workspace/cloud-project',
      runtime: { source: 'cloud' },
      transport: { file: { getFileStat, readFile: vi.fn() } },
    } as unknown as WorkspaceModel;
    mocks.resolveArtifactSourceWorkspace.mockReturnValue(workspace);

    await openArtifact({
      item: {
        filePath: '/workspace/cloud-project/README.md',
        taskSessionId: 'worker-session',
      },
      fallbackWorkspace: workspace,
      openInProjectWorkspace: true,
    });

    expect(mocks.openFileIntent).toHaveBeenCalledWith({
      workspaceId: 'workspace-cloud',
      servicesKey: 'cloud:42:workspace-cloud',
      projectId: 42,
      projectSource: 'cloud',
      filePath: '/workspace/cloud-project/README.md',
      fileTreeVisible: false,
      delegateSystemOpen: true,
    });
  });

  it('shows an error instead of opening a missing Markdown artifact', async () => {
    const getFileStat = vi.fn().mockResolvedValue(null);
    const workspace = {
      id: 'workspace-manager',
      key: 'local:0:workspace-manager',
      projectId: 0,
      path: '/workspace/manager',
      transport: { file: { getFileStat, readFile: vi.fn() } },
    } as unknown as WorkspaceModel;
    mocks.resolveArtifactSourceWorkspace.mockReturnValue(workspace);

    await openArtifact({
      item: {
        filePath: '/workspace/manager/missing.md',
        taskSessionId: 'manager-session',
      },
    });

    expect(getFileStat).toHaveBeenCalledWith(
      0,
      '/workspace/manager/missing.md',
      'workspace-manager',
    );
    expect(mocks.showErrorToast).toHaveBeenCalledWith(
      'File unavailable',
      expect.objectContaining({
        message: '/workspace/manager/missing.md',
      }),
    );
    expect(mocks.openFileIntent).not.toHaveBeenCalled();
  });

  it('does not resolve or attach Markdown source context for non-Markdown artifacts', async () => {
    await openArtifact({
      item: {
        filePath: '/workspace/project/report.pdf',
        taskSessionId: 'worker-session',
      },
    });

    expect(mocks.resolveArtifactSourceWorkspace).not.toHaveBeenCalled();
    expect(mocks.openFileIntent).toHaveBeenCalledWith({
      workspaceId: 'manager-standalone',
      filePath: '/workspace/project/report.pdf',
      delegateSystemOpen: true,
    });
  });

  it('resolves a relative Manager artifact with its current task session id', async () => {
    mocks.resolveArtifactFilePath.mockReturnValue(
      '/Users/me/.verdent/verdent-projects/new-project/plan.md',
    );

    await openArtifact({
      item: {
        filePath: 'new-project/plan.md',
        taskSessionId: 'manager-session',
      },
    });

    expect(mocks.resolveArtifactFilePath).toHaveBeenCalledWith({
      filePath: 'new-project/plan.md',
      taskSessionId: 'manager-session',
    });
    expect(mocks.openFileIntent).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId: 'manager-standalone',
        filePath: '/Users/me/.verdent/verdent-projects/new-project/plan.md',
      }),
    );
  });
});
