import { describe, expect, it } from 'vitest';

import { resolveDetailRouteScopeKey } from './detailRouteScope';

describe('detail route scope', () => {
  it('isolates the shared new-task route by sidebar catalog', () => {
    expect(resolveDetailRouteScopeKey({ kind: 'new-task' }, 'managers')).toBe(
      'new-task:managers',
    );
    expect(resolveDetailRouteScopeKey({ kind: 'new-task' }, 'projects')).toBe(
      'new-task:projects',
    );
  });

  it('does not let a stale Project selection redefine a Manager new-task scope', () => {
    expect(
      resolveDetailRouteScopeKey({ kind: 'new-task', projectId: 38 }, 'managers'),
    ).toBe('new-task:managers');
  });

  it('keeps selected Project new-task state in the Project bucket', () => {
    expect(
      resolveDetailRouteScopeKey(
        { kind: 'new-task', projectId: 38, projectSource: 'cloud' },
        'projects',
      ),
    ).toBe('cloud:project:38');
  });

  it('treats concrete Manager and Project routes as authoritative', () => {
    expect(
      resolveDetailRouteScopeKey(
        { kind: 'manager-session', id: 'manager-1' },
        'projects',
      ),
    ).toBe('manager-session:manager-1');
    expect(
      resolveDetailRouteScopeKey(
        { kind: 'project-task', projectId: 38, taskId: 'task-1' },
        'managers',
      ),
    ).toBe('local:project:38');
  });
});
