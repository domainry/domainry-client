import { describe, expect, it } from 'vitest';

import {
  resolveTerminalScopeKey,
  serializeTerminalOpenState,
} from './terminalScope';
import type { MainRoute } from './types';

describe('resolveTerminalScopeKey', () => {
  it('returns a project-scoped key for a created project-task route', () => {
    const route: MainRoute = { kind: 'project-task', projectId: 42, taskId: 'task-1' };
    expect(resolveTerminalScopeKey(route)).toBe('local:project:42');
  });

  it('treats projectId 0 as a valid project scope', () => {
    const route: MainRoute = { kind: 'project-task', projectId: 0, taskId: 'task-1' };
    expect(resolveTerminalScopeKey(route)).toBe('local:project:0');
  });

  it('separates local and cloud project scopes', () => {
    const localRoute: MainRoute = { kind: 'project-task', projectId: 42, taskId: 'task-1' };
    const cloudRoute: MainRoute = {
      kind: 'project-task',
      projectSource: 'cloud',
      projectId: 42,
      taskId: 'task-1',
    };
    expect(resolveTerminalScopeKey(localRoute)).toBe('local:project:42');
    expect(resolveTerminalScopeKey(cloudRoute)).toBe('cloud:project:42');
  });

  it('returns null for a pending project (projectId -1) so it falls back to the global toggle', () => {
    const route: MainRoute = { kind: 'project-task', projectId: -1, taskId: 'pending:x' };
    expect(resolveTerminalScopeKey(route)).toBeNull();
  });

  it('returns a manager-scoped key for a manager-session route', () => {
    const route: MainRoute = { kind: 'manager-session', id: 'session-a' };
    expect(resolveTerminalScopeKey(route)).toBe('manager:session-a');
  });

  it('keeps project and manager scopes in separate namespaces', () => {
    const projectKey = resolveTerminalScopeKey({
      kind: 'project-task',
      projectId: 7,
      taskId: 't',
    });
    const managerKey = resolveTerminalScopeKey({ kind: 'manager-session', id: '7' });
    expect(projectKey).toBe('local:project:7');
    expect(managerKey).toBe('manager:7');
    expect(projectKey).not.toBe(managerKey);
  });

  it('returns null for non chat routes', () => {
    expect(resolveTerminalScopeKey({ kind: 'skills' })).toBeNull();
    expect(resolveTerminalScopeKey({ kind: 'new-task' })).toBeNull();
  });
});

describe('serializeTerminalOpenState', () => {
  it('serializes the Map into a plain record', () => {
    const state = new Map<string, boolean>([
      ['project:1', true],
      ['manager:abc', false],
    ]);
    expect(serializeTerminalOpenState(state)).toEqual({
      'project:1': true,
      'manager:abc': false,
    });
  });

  it('produces an empty object for an empty Map', () => {
    expect(serializeTerminalOpenState(new Map())).toEqual({});
  });

  it('round-trips through JSON back into an equivalent Map', () => {
    const state = new Map<string, boolean>([
      ['project:7', true],
      ['manager:x', false],
    ]);
    const raw = JSON.stringify(serializeTerminalOpenState(state));
    const parsed = JSON.parse(raw) as Record<string, boolean>;
    const restored = new Map<string, boolean>(Object.entries(parsed));
    expect(restored).toEqual(state);
  });
});
