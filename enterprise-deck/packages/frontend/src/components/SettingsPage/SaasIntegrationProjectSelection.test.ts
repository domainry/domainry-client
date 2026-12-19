import { describe, expect, it } from 'vitest';

import {
  getSelectableIntegrationProjects,
  type SaasIntegrationProjectSource,
} from './SaasIntegrationProjectSelection';
import { isManagerProjectCandidate } from '../../models/managerProject';

function project(
  overrides: Partial<SaasIntegrationProjectSource> & { id: number },
): SaasIntegrationProjectSource {
  return {
    id: overrides.id,
    name: overrides.name ?? `project-${overrides.id}`,
    path: overrides.path ?? `/repos/project-${overrides.id}`,
    workspaces: overrides.workspaces ?? [{}],
  };
}

describe('SaasIntegrationProjectSelection', () => {
  it('filters the known manager project by id', () => {
    expect(isManagerProjectCandidate(project({ id: 1, name: 'agent' }), 1)).toBe(true);
  });

  it('filters the manager workspace path before manager id is available', () => {
    expect(
      isManagerProjectCandidate(
        project({
          id: 2,
          name: 'Manager',
          path: '/Users/me/.verdent/workspace/749334138278166528',
        }),
        null,
      ),
    ).toBe(true);
  });

  it('keeps a normal project that is also named Manager', () => {
    expect(
      isManagerProjectCandidate(
        project({
          id: 3,
          name: 'Manager',
          path: '/repos/Manager',
        }),
        null,
      ),
    ).toBe(false);
  });

  it('returns selectable projects without manager, duplicate paths, or empty workspaces', () => {
    const selectable = getSelectableIntegrationProjects(
      [
        project({ id: 1, name: 'agent', path: '/repos/agent' }),
        project({ id: 2, name: 'Manager', path: '/Users/me/.verdent/workspace/749334138278166528' }),
        project({ id: 3, name: 'agent-copy', path: '/repos/agent' }),
        project({ id: 4, name: 'empty', path: '/repos/empty', workspaces: [] }),
        project({ id: 5, name: 'test', path: '/repos/test' }),
      ],
      null,
    );

    expect(selectable).toEqual([
      { projectId: 1, projectLabel: 'agent' },
      { projectId: 5, projectLabel: 'test' },
    ]);
  });
});
