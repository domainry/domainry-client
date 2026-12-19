import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MarkdownReadTransport } from './markdownSourceContext';

const mocks = vi.hoisted(() => ({
  openEditor: vi.fn(() => () => true),
  openPreview: vi.fn(),
  openMarkdownPreview: vi.fn(),
  openFile: vi.fn(),
  openPath: vi.fn(),
}));

vi.mock('../../models/AppController', () => ({
  appController: {
    router: { openEditor: mocks.openEditor, openPreview: mocks.openPreview, getVisibleConversationTarget: () => null },
    getProject: (projectId: number) => ({ ref: { source: 'local', projectId }, findWorkspaceById: () => ({}) }),
    getProjectByRef: (ref: { source: string; projectId: number }) => ({ ref, findWorkspaceById: () => ({}) }),
  },
}));

vi.mock('../IPCService', () => ({
  ipcService: { file: { openPath: mocks.openPath } },
}));

vi.mock('../ServiceBridge', () => ({
  isWebMode: () => false,
}));

vi.mock('../WorkspaceContainerRegistry', () => ({
  workspaceContainerRegistry: {
    get: () => ({
      editorService: {
        openMarkdownPreview: mocks.openMarkdownPreview,
        openFile: mocks.openFile,
      },
    }),
    waitForServices: vi.fn(),
  },
}));

vi.mock('../../utils/imagePreviewUrl', () => ({
  buildFilePreviewUrl: vi.fn(),
}));

import { openFileIntent } from './openFileIntent';

describe('openFileIntent', () => {
  beforeEach(() => {
    mocks.openEditor.mockReset().mockReturnValue(() => true);
    mocks.openPreview.mockReset();
    mocks.openMarkdownPreview.mockReset();
    mocks.openFile.mockReset();
    mocks.openPath.mockReset();
  });

  it('opens a workspace Markdown file in the editable file editor', async () => {
    await openFileIntent({
      workspaceId: 'workspace-local',
      projectId: 42,
      filePath: '/workspace/project/report.md',
      delegateSystemOpen: false,
    });

    expect(mocks.openEditor).toHaveBeenCalledWith({ presentation: 'project', target: { kind: 'workspace', ref: { source: 'local', projectId: 42, workspaceId: 'workspace-local' } }, fileTreeVisible: undefined });
    expect(mocks.openFile).toHaveBeenCalledWith('/workspace/project/report.md', 'default', {
      pinned: false,
      lineNumber: undefined,
      lineNumberEnd: undefined,
    });
    expect(mocks.openMarkdownPreview).not.toHaveBeenCalled();
  });

  it('rejects a mismatched service key before changing either surface', async () => {
    await expect(openFileIntent({
      workspaceId: 'w', projectId: 42, projectSource: 'cloud',
      servicesKey: 'local:project:42:workspace:w', filePath: '/workspace/video.mp4',
    })).rejects.toThrow('does not match');
    expect(mocks.openEditor).not.toHaveBeenCalled();
    expect(mocks.openPreview).not.toHaveBeenCalled();
  });

  it.each(['video.mp4', '/workspace/audio.mp3'])(
    'opens the editor before previewing media %s', async filePath => {
      await openFileIntent({
        workspaceId: 'w', projectId: 42, projectSource: 'cloud',
        workspacePath: '/workspace', filePath,
      });
      expect(mocks.openEditor).toHaveBeenCalledOnce();
      expect(mocks.openEditor.mock.invocationCallOrder[0]).toBeLessThan(mocks.openPreview.mock.invocationCallOrder[0]);
      expect(mocks.openFile).not.toHaveBeenCalled();
      expect(mocks.openPreview).toHaveBeenCalledWith({
        url: filePath.startsWith('/') ? `file://${filePath}` : `file:///workspace/${filePath}`,
        projectRef: { source: 'cloud', projectId: 42, workspaceId: 'w' },
      });
    },
  );

  it.each([
    '/workspace/cloud-project/README.MD',
    '/workspace/cloud-project/文档.MDX',
  ])(
    'forwards the source context for case-insensitive Markdown path %s',
    async filePath => {
      const transport: MarkdownReadTransport = { file: { readFile: vi.fn() } };

      await openFileIntent({
        workspaceId: 'manager-standalone',
        filePath,
        markdownSourceContext: {
          sourceId: 'cloud:42:workspace-cloud',
          projectId: 42,
          workingDir: '/workspace/cloud-project',
          transport,
        },
      });

      expect(mocks.openEditor).toHaveBeenCalledWith({ presentation: 'project', target: { kind: 'standalone' }, fileTreeVisible: undefined });
      expect(mocks.openMarkdownPreview).toHaveBeenCalledWith(
        {
          filePath,
          sourceContext: {
            sourceId: 'cloud:42:workspace-cloud',
            projectId: 42,
            workingDir: '/workspace/cloud-project',
            transport,
          },
        },
        'default',
        { pinned: false },
      );
      expect(mocks.openFile).not.toHaveBeenCalled();
    },
  );

  it.each(['/workspace/project/legacy.ppt', '/workspace/project/legacy.pps'])(
    'keeps legacy presentation %s inside Verdent instead of launching an external app',
    async filePath => {
      await openFileIntent({
        workspaceId: 'manager-standalone',
        filePath,
        delegateSystemOpen: true,
      });

      expect(mocks.openPath).not.toHaveBeenCalled();
      expect(mocks.openFile).toHaveBeenCalledWith(filePath, 'default', {
        pinned: false,
        lineNumber: undefined,
        lineNumberEnd: undefined,
      });
    },
  );
});
