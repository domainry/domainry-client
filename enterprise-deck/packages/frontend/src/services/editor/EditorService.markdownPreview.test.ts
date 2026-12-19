import { describe, expect, it, vi } from 'vitest';
import type { MarkdownReadTransport } from './markdownSourceContext';

vi.mock('@/components/Workbench/WorkbenchModel', () => ({
  getGlobalWorkbenchModel: () => undefined,
  workbenchModel: {},
}));

vi.mock('../BridgeService', () => ({
  bridgeService: { getPathForFile: vi.fn() },
}));

vi.mock('../transportDebug', () => ({
  logTransportTrace: vi.fn(),
}));

import { EditorService } from './EditorService';

describe('EditorService.openMarkdownPreview', () => {
  it('loads Markdown content with the source project context in a standalone editor', async () => {
    const readFile = vi.fn().mockResolvedValue('# Cloud README\n\nPreview body.');
    const sourceTransport: MarkdownReadTransport = { file: { readFile } };
    const editorService = new EditorService({
      workspaceId: 'manager-standalone',
      workingDir: '/',
      projectId: 0,
    });

    const input = await editorService.openMarkdownPreview({
      filePath: '/workspace/cloud-project/README.md',
      sourceContext: {
        sourceId: 'cloud:42:workspace-cloud',
        projectId: 42,
        workingDir: '/workspace/cloud-project',
        transport: sourceTransport,
      },
    });
    await input.resolve();

    expect(input.projectId).toBe(42);
    expect(input.sourceId).toBe('cloud:42:workspace-cloud');
    expect(input.workingDir).toBe('/workspace/cloud-project');
    expect(input.filePath).toBe('README.md');
    expect(input.model?.markdown).toBe('# Cloud README\n\nPreview body.');
    expect(readFile).toHaveBeenCalledWith(42, '/workspace/cloud-project/README.md');
  });

  it('keeps same-path Markdown from different sources in separate tabs and transports', async () => {
    const cloudReadFile = vi.fn().mockResolvedValue('# Cloud content');
    const sshReadFile = vi.fn().mockResolvedValue('# SSH content');
    const editorService = new EditorService({
      workspaceId: 'manager-standalone',
      workingDir: '/',
      projectId: 0,
    });

    const cloudInput = await editorService.openMarkdownPreview({
      filePath: '/workspace/shared/README.md',
      sourceContext: {
        sourceId: 'cloud:42:workspace',
        projectId: 42,
        workingDir: '/workspace/shared',
        transport: { file: { readFile: cloudReadFile } },
      },
    });
    const sshInput = await editorService.openMarkdownPreview({
      filePath: '/workspace/shared/README.md',
      sourceContext: {
        sourceId: 'ssh:42:workspace',
        projectId: 42,
        workingDir: '/workspace/shared',
        transport: { file: { readFile: sshReadFile } },
      },
    });

    expect(sshInput).not.toBe(cloudInput);
    expect(editorService.getGroup('default')?.tabs).toHaveLength(2);
    await cloudInput.resolve();
    await sshInput.resolve();
    expect(cloudInput.model?.markdown).toBe('# Cloud content');
    expect(sshInput.model?.markdown).toBe('# SSH content');
    expect(cloudReadFile).toHaveBeenCalledOnce();
    expect(sshReadFile).toHaveBeenCalledOnce();
  });

  it('deduplicates repeated Markdown opens from the same source', async () => {
    const firstReadFile = vi.fn().mockResolvedValue('# First content');
    const secondReadFile = vi.fn().mockResolvedValue('# Second content');
    const editorService = new EditorService({
      workspaceId: 'manager-standalone',
      workingDir: '/',
      projectId: 0,
    });

    const firstInput = await editorService.openMarkdownPreview({
      filePath: '/workspace/cloud/README.md',
      sourceContext: {
        sourceId: 'cloud:42:workspace',
        projectId: 42,
        workingDir: '/workspace/cloud',
        transport: { file: { readFile: firstReadFile } },
      },
    });
    const repeatedInput = await editorService.openMarkdownPreview({
      filePath: '/workspace/cloud/README.md',
      sourceContext: {
        sourceId: 'cloud:42:workspace',
        projectId: 42,
        workingDir: '/workspace/cloud',
        transport: { file: { readFile: secondReadFile } },
      },
    });

    expect(repeatedInput).toBe(firstInput);
    expect(editorService.getGroup('default')?.tabs).toHaveLength(1);
    await repeatedInput.resolve();
    expect(repeatedInput.model?.markdown).toBe('# First content');
    expect(firstReadFile).toHaveBeenCalledOnce();
    expect(secondReadFile).not.toHaveBeenCalled();
  });
});
