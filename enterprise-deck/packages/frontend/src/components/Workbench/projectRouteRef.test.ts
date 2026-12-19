import { describe, expect, it } from 'vitest';

import {
  projectKeyFromMainRoute,
  projectRefFromMainRoute,
} from './projectRouteRef';
import type { MainRoute } from './types';

describe('projectRouteRef', () => {
  it('defaults project-task routes to the local source', () => {
    const route: MainRoute = { kind: 'project-task', projectId: 7, taskId: 'task-1' };

    expect(projectRefFromMainRoute(route)).toEqual({ source: 'local', projectId: 7 });
    expect(projectKeyFromMainRoute(route)).toBe('local:project:7');
  });

  it('preserves cloud source on project-task routes', () => {
    const route: MainRoute = {
      kind: 'project-task',
      projectSource: 'cloud',
      projectId: 7,
      taskId: 'task-1',
    };

    expect(projectRefFromMainRoute(route)).toEqual({ source: 'cloud', projectId: 7 });
    expect(projectKeyFromMainRoute(route)).toBe('cloud:project:7');
  });

  it('returns null for routes without project identity', () => {
    expect(projectRefFromMainRoute({ kind: 'manager-session', id: 'manager-1' })).toBeNull();
    expect(projectKeyFromMainRoute({ kind: 'skills' })).toBeNull();
  });
});
