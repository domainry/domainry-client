import { describe, expect, it } from 'vitest';

import {
  isDetailKindAvailableForMainRoute,
  isDetailPanelAvailableForMainRoute,
  resolveMainRouteCatalog,
} from './detailRouteAvailability';
import type { DetailRouteKind, MainRoute } from './types';

describe('detail route availability', () => {
  it.each<DetailRouteKind>([
    'extension-deploy',
    'extension-database',
    'extension-analytics',
  ])('rejects %s for Manager', kind => {
    expect(
      isDetailKindAvailableForMainRoute(kind, {
        kind: 'manager-session',
        id: 'manager-session',
      }),
    ).toBe(false);
  });

  it('keeps Published available for Project routes with legacy source data', () => {
    const route: MainRoute = {
      kind: 'project-task',
      projectId: 38,
      taskId: 'session-1',
    };

    expect(isDetailKindAvailableForMainRoute('extension-deploy', route)).toBe(true);
  });

  it('keeps Published available for an unpublished Project workspace', () => {
    expect(
      isDetailKindAvailableForMainRoute(
        'extension-deploy',
        { kind: 'new-task' },
        'projects',
      ),
    ).toBe(true);
  });

  it('rejects Published for a Manager fallback new-task route', () => {
    expect(
      isDetailKindAvailableForMainRoute(
        'extension-deploy',
        { kind: 'new-task' },
        'managers',
      ),
    ).toBe(false);
  });

  it('keeps the retired Manager Pulse unavailable in every catalog', () => {
    expect(
      isDetailKindAvailableForMainRoute(
        'extension-pulse',
        { kind: 'new-task' },
        'managers',
      ),
    ).toBe(false);
    expect(
      isDetailKindAvailableForMainRoute(
        'extension-pulse',
        { kind: 'new-task' },
        'projects',
      ),
    ).toBe(false);
  });

  it.each<MainRoute>([
    { kind: 'skills' },
    { kind: 'integration' },
    { kind: 'websites' },
    { kind: 'automations' },
    { kind: 'im-channel-empty' },
    { kind: 'channel-setup', channelType: 'slack' },
  ])('hides detail extensions on utility route $kind', route => {
    expect(isDetailPanelAvailableForMainRoute(route)).toBe(false);
    expect(isDetailKindAvailableForMainRoute('extension-browser', route)).toBe(false);
  });

  it('uses concrete session routes instead of a lagging sidebar selection', () => {
    expect(
      resolveMainRouteCatalog(
        { kind: 'manager-session', id: 'manager-session' },
        'projects',
      ),
    ).toBe('managers');
    expect(
      resolveMainRouteCatalog(
        { kind: 'project-task', projectId: 38, taskId: 'task-1' },
        'managers',
      ),
    ).toBe('projects');
  });

  it('rejects Published without an active route', () => {
    expect(isDetailKindAvailableForMainRoute('extension-deploy', null, 'projects')).toBe(false);
  });

  it('keeps unrelated Manager detail routes available', () => {
    expect(
      isDetailKindAvailableForMainRoute('extension-editor', {
        kind: 'manager-session',
        id: 'manager-session',
      }),
    ).toBe(true);
  });
});
