import type { ProjectSourceKind } from '@/models/projectSource';

export type ProjectRuntimeLocation = 'cloud' | 'local';

interface ProjectTitleContext {
  name: string;
  sourceKind: ProjectSourceKind;
  type: string;
}

interface WorkspaceTitleContext {
  name: string;
  type: string;
}

export function getProjectRuntimeLocation(
  project: Pick<ProjectTitleContext, 'sourceKind' | 'type'>,
): ProjectRuntimeLocation {

  return 'local';
}

export function getProjectTitle(
  project: Pick<ProjectTitleContext, 'name'>,
  workspace: WorkspaceTitleContext | undefined,
): string {
  if (!workspace || workspace.type === 'base') return project.name;
  return `${project.name} · ${workspace.name}`;
}
