import { describe, expect, it, vi } from 'vitest';

import { openNewTaskFromCurrentRoute, resolveNewTaskProjectPayload } from './newTaskRoute';
import { PENDING_PROJECT_ID } from './projectTaskPending';
import type { MainRoute } from './types';

describe('resolveNewTaskProjectPayload', () => {
  it('preserves the current cloud project and workspace from a project task', () => {
    expect(
      resolveNewTaskProjectPayload({
        kind: 'project-task',
        projectId: 42,
        workspaceId: 'workspace-1',
        projectSource: 'cloud',
        taskId: 'task-1',
      }),
    ).toEqual({
      projectId: 42,
      workspaceId: 'workspace-1',
      projectSource: 'cloud',
    });
  });

  it('keeps the new task project unselected for a pending project task', () => {
    expect(
      resolveNewTaskProjectPayload({
        kind: 'project-task',
        projectId: PENDING_PROJECT_ID,
        taskId: 'pending:task-1',
      }),
    ).toEqual({});
  });

  it('keeps the new task project unselected outside a project task', () => {
    expect(resolveNewTaskProjectPayload({ kind: 'new-task' })).toEqual({});
    expect(resolveNewTaskProjectPayload({ kind: 'manager-session', id: 'manager-1' })).toEqual({});
  });
});

describe('openNewTaskFromCurrentRoute', () => {
  function createModel(activeMainRoute: MainRoute) {
    return {
      activeMainRoute,
      openMain: vi.fn(),
    };
  }

  it('opens a new task with the current project context', () => {
    const model = createModel({
      kind: 'project-task',
      projectId: 0,
      workspaceId: 'workspace-1',
      projectSource: 'cloud',
      taskId: 'task-1',
    });

    openNewTaskFromCurrentRoute(model);

    expect(model.openMain).toHaveBeenCalledWith('new-task', {
      projectId: 0,
      workspaceId: 'workspace-1',
      projectSource: 'cloud',
    });
  });

  it('opens an unselected new task outside a project task', () => {
    const model = createModel({ kind: 'manager-session', id: 'manager-1' });

    openNewTaskFromCurrentRoute(model);

    expect(model.openMain).toHaveBeenCalledWith('new-task', {});
  });
});
