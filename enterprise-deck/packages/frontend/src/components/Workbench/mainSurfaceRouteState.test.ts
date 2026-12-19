import { beforeEach, describe, expect, it } from 'vitest';
import { clearMainSurfaceRouteStorage } from '../../utils/mainSurfaceRouteStorage';
import {
  loadMainSurfaceRouteState,
  saveMainSurfaceRouteState,
} from './mainSurfaceRouteState';

describe('mainSurfaceRouteState', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('preserves source-qualified routes independently for both catalogs', () => {
    localStorage.setItem('verdent.workbench.activeRoute', '{}');
    localStorage.setItem('verdent:last-opened-manager-session-id', 'old-manager');
    localStorage.setItem('verdent:last-opened-project-id', '1');
    localStorage.setItem('verdent:last-opened-task-id', 'old-task');
    saveMainSurfaceRouteState({
      version: 2,
      managers: { kind: 'manager-session', id: 'manager-1' },
      projects: {
        kind: 'project-task',
        projectId: 42,
        projectSource: 'cloud',
        taskId: 'task-1',
        workspaceId: 'workspace-1',
      },
    });

    expect(loadMainSurfaceRouteState()).toEqual({
      state: {
        version: 2,
        managers: { kind: 'manager-session', id: 'manager-1' },
        projects: {
          kind: 'project-task',
          projectId: 42,
          projectSource: 'cloud',
          taskId: 'task-1',
          workspaceId: 'workspace-1',
        },
      },
      legacyProjectsCandidate: null,
    });
    expect(localStorage.getItem('verdent.workbench.activeRoute')).toBeNull();
    expect(localStorage.getItem('verdent:last-opened-manager-session-id')).toBeNull();
    expect(localStorage.getItem('verdent:last-opened-project-id')).toBeNull();
    expect(localStorage.getItem('verdent:last-opened-task-id')).toBeNull();
  });

  it('keeps an unqualified legacy project route unresolved while persisting Managers', () => {
    localStorage.setItem(
      'verdent.workbench.activeRoute',
      JSON.stringify({ kind: 'project-task', projectId: 42, taskId: 'task-1' }),
    );

    saveMainSurfaceRouteState(
      {
        version: 2,
        managers: { kind: 'manager-session', id: 'manager-1' },
        projects: null,
      },
      true,
    );

    expect(loadMainSurfaceRouteState()).toEqual({
      state: {
        version: 2,
        managers: { kind: 'manager-session', id: 'manager-1' },
        projects: null,
      },
      legacyProjectsCandidate: { projectId: 42, taskId: 'task-1' },
    });
  });

  it('does not let stale legacy keys override a valid versioned Projects route', () => {
    localStorage.setItem('verdent:last-opened-project-id', '7');
    localStorage.setItem('verdent:last-opened-task-id', 'legacy-task');
    localStorage.setItem(
      'verdent.workbench.mainSurfaceRouteState',
      JSON.stringify({
        version: 2,
        managers: null,
        projects: {
          kind: 'project-task',
          projectId: 42,
          projectSource: 'cloud',
          taskId: 'current-task',
        },
      }),
    );

    expect(loadMainSurfaceRouteState()).toMatchObject({
      state: {
        projects: {
          kind: 'project-task',
          projectId: 42,
          projectSource: 'cloud',
          taskId: 'current-task',
        },
      },
      legacyProjectsCandidate: null,
    });
  });

  it('clears both versioned and legacy route state', () => {
    localStorage.setItem('verdent.workbench.mainSurfaceRouteState', '{}');
    localStorage.setItem('verdent.workbench.activeRoute', '{}');
    localStorage.setItem('verdent:last-opened-manager-session-id', 'manager-1');
    localStorage.setItem('verdent:last-opened-project-id', '7');
    localStorage.setItem('verdent:last-opened-task-id', 'task-7');

    clearMainSurfaceRouteStorage();

    expect(localStorage.length).toBe(0);
  });
});
