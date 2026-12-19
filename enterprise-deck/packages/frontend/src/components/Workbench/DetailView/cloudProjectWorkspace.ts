import type { ProjectModel } from '../../../models/ProjectModel';

export function resolveCloudProjectWorkspace(project: ProjectModel, workspaceId?: string) {
  return (
    (workspaceId ? project.workspaces.find(item => item.id === workspaceId) : undefined) ??
    project.activeWorkspace ??
    project.workspaces[0]
  );
}
