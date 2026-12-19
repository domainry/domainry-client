import { isManagerProjectCandidate } from '../../models/managerProject';

export interface SaasIntegrationProjectSource {
  id: number;
  name?: string | null;
  path?: string | null;
  workspaces: readonly unknown[];
}

export interface SelectableProject {
  projectId: number;
  projectLabel: string;
}

export function getSelectableIntegrationProjects(
  projects: readonly SaasIntegrationProjectSource[],
  managerProjectId?: number | null,
): SelectableProject[] {
  const seen = new Set<string>();
  return projects.flatMap(project => {
    if (isManagerProjectCandidate(project, managerProjectId)) {
      return [];
    }

    const key = String(project.path || project.name || project.id);
    if (seen.has(key) || project.workspaces.length === 0) {
      return [];
    }
    seen.add(key);
    return [
      {
        projectId: project.id,
        projectLabel: String(project.name || project.path || project.id),
      },
    ];
  });
}
