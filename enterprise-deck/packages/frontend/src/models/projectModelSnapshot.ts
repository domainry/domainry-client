import type { ProjectWithWorkspacesData } from '@verdent/main/types';

import type { ProjectModelOptions } from './modelTransport';
import { ProjectModel } from './ProjectModel';
import type { ProjectDataAuthority } from './projectDataAuthority';
import { projectKey } from './projectSource';

interface ReconcileProjectModelSnapshotOptions {
  authority: ProjectDataAuthority;
  modelOptions: ProjectModelOptions;
}

interface ReconciledProjectModelSnapshot {
  models: ProjectModel[];
  removed: ProjectModel[];
}

/**
 * Reconciles one physical project-model collection without assigning source
 * semantics to that collection. ProjectModel.ref is the identity authority.
 */
export function reconcileProjectModelSnapshot(
  existingModels: ProjectModel[],
  freshData: ProjectWithWorkspacesData[],
  options: ReconcileProjectModelSnapshotOptions,
): ReconciledProjectModelSnapshot {
  const source = options.modelOptions.source;
  const existingByKey = new Map(existingModels.map(project => [project.key, project]));
  const freshIds = new Set(freshData.map(project => project.id));

  const models = freshData.map(data => {
    const key = projectKey({ source, projectId: data.id });
    const existing = existingByKey.get(key);
    if (!existing) return new ProjectModel(data, options.modelOptions);
    existing.updateData(data, { authority: options.authority });
    return existing;
  });

  if (options.authority === 'snapshot') {
    for (const existing of existingModels) {
      if (existing.sourceKind === source && !freshIds.has(existing.id)) models.push(existing);
    }
  }

  const retained = new Set(models);
  return {
    models,
    removed: existingModels.filter(project => !retained.has(project)),
  };
}
