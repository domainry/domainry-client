import { describe, expect, it } from 'vitest';

import type { ProjectModel } from '../../../models/ProjectModel';
import { resolveCloudProjectWorkspace } from './cloudProjectWorkspace';

describe('resolveCloudProjectWorkspace', () => {
  it('prefers an explicit workspace, then the active and first workspace', () => {
    const first = { id: 'first' };
    const active = { id: 'active' };
    const project = {
      workspaces: [first, active],
      activeWorkspace: active,
    } as ProjectModel;

    expect(resolveCloudProjectWorkspace(project, 'first')).toBe(first);
    expect(resolveCloudProjectWorkspace(project)).toBe(active);
    expect(
      resolveCloudProjectWorkspace({ ...project, activeWorkspace: undefined } as ProjectModel),
    ).toBe(first);
  });
});
