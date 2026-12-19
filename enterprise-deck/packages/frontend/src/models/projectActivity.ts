import type { ProjectModel } from './ProjectModel';
import type { SessionModel } from './SessionModel';

export function toActivityTimestamp(value: Date | string | number | null | undefined): number {
  if (!value) return 0;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  return new Date(value).getTime() || 0;
}

export function getSessionLatestActivityTime(session: SessionModel): number {
  return (
    toActivityTimestamp(session.runStartedAt) ||
    toActivityTimestamp(session.updatedAt) ||
    toActivityTimestamp(session.createdAt)
  );
}

export function getProjectLatestActivityTime(project: ProjectModel): number {
  return project.visibleWorkspaces.reduce((projectLatest, workspace) => {
    if (workspace.isVirtual) return projectLatest;
    const workspaceLatest =
      workspace.sessions.length > 0
        ? workspace.sessions.reduce(
            (latest, session) => Math.max(latest, getSessionLatestActivityTime(session)),
            0,
          )
        : toActivityTimestamp(workspace.createdAt);
    return Math.max(projectLatest, workspaceLatest);
  }, 0);
}

export function sortProjectsByLatestActivity(projects: readonly ProjectModel[]): ProjectModel[] {
  return projects
    .map(project => ({ project, activityTime: getProjectLatestActivityTime(project) }))
    .sort((left, right) => right.activityTime - left.activityTime)
    .map(item => item.project);
}
