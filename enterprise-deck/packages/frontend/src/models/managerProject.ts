export interface ManagerProjectCandidate {
  id: number;
  name?: string | null;
  path?: string | null;
}

const MANAGER_PROJECT_NAME = 'Manager';
const MANAGER_WORKSPACE_PATH_MARKER = '/.verdent/workspace';

function isManagerWorkspacePath(projectPath?: string | null): boolean {
  if (!projectPath) return false;
  const normalized = projectPath.replace(/\\/g, '/').replace(/\/+$/, '');
  return (
    normalized.endsWith(MANAGER_WORKSPACE_PATH_MARKER) ||
    normalized.includes(`${MANAGER_WORKSPACE_PATH_MARKER}/`)
  );
}

export function isManagerProjectCandidate(
  project: ManagerProjectCandidate,
  managerProjectId?: number | null,
): boolean {
  if (managerProjectId != null && project.id === managerProjectId) {
    return true;
  }
  return project.name === MANAGER_PROJECT_NAME && isManagerWorkspacePath(project.path);
}
