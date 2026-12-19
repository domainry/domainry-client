import { describe, expect, it, vi } from 'vitest';

vi.mock('../services/IPCService', () => ({
  ipcService: {},
  ipcEvent: { on: vi.fn() },
}));

import type {
  ModelTransport,
  SessionHistoryCache,
} from './modelTransport';
import { createProjectRuntime } from './projectRuntime';

describe('project runtime', () => {
  it('rejects a retired Cloud source before accessing local transport', () => {
    expect(() => createProjectRuntime(32, { source: 'cloud' })).toThrow('no longer supported');
  });
  it('owns the source boundary and passes one transport to workspace runtimes', () => {
    const transport = {
      file: {},
      git: {},
      sessions: {},
      messages: {},
      disk: {},
    } as ModelTransport;
    const eventSource = { on: vi.fn() };
    const historyCache = {
      read: vi.fn(async () => null),
      write: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined),
    } satisfies SessionHistoryCache;

    const projectRuntime = createProjectRuntime(32, {
      source: 'local',
      transport,
      eventSource,
      historyCache,
    });
    const workspaceRuntime = projectRuntime.createWorkspaceRuntime(
      'workspace-1',
      '/workspace/verdent-deck',
    );

    expect(projectRuntime.projectKey).toBe('local:project:32');
    expect(workspaceRuntime.workspaceKey).toBe('local:project:32:workspace:workspace-1');
    expect(workspaceRuntime.source).toBe('local');
    expect(workspaceRuntime.transport).toBe(transport);
    expect(projectRuntime.eventSource).toBe(eventSource);
    expect(workspaceRuntime.eventSource).toBe(eventSource);
    expect(projectRuntime.historyCache).toBe(historyCache);
    expect(workspaceRuntime.historyCache).toBe(historyCache);
  });
});
