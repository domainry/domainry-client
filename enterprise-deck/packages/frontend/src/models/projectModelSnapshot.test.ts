import type { ProjectWithWorkspacesData } from '@verdent/main/types';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./ProjectModel', () => ({
  ProjectModel: class {
    readonly id: number;
    readonly key: string;
    readonly sourceKind: 'local' | 'cloud';
    readonly updateData = vi.fn();

    constructor(data: { id: number }, options: { source: 'local' | 'cloud' }) {
      this.id = data.id;
      this.sourceKind = options.source;
      this.key = `${this.sourceKind}:project:${this.id}`;
    }
  },
}));

import { ProjectModel } from './ProjectModel';
import { reconcileProjectModelSnapshot } from './projectModelSnapshot';

function projectData(id: number): ProjectWithWorkspacesData {
  return { id } as ProjectWithWorkspacesData;
}

describe('reconcileProjectModelSnapshot', () => {
  it('replaces a model whose source identity does not match the snapshot owner', () => {
    const localModel = new ProjectModel(projectData(42), { source: 'local' });

    const result = reconcileProjectModelSnapshot(
      [localModel],
      [projectData(7)],
      { authority: 'snapshot', modelOptions: { source: 'cloud' } },
    );

    expect(result.models).toHaveLength(1);
    expect(result.models[0]).not.toBe(localModel);
    expect(result.models[0].id).toBe(7);
    expect(result.models[0].sourceKind).toBe('cloud');
    expect(result.removed).toEqual([localModel]);
  });
});
