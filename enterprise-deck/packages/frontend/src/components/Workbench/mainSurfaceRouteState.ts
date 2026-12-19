import type { ProjectSourceKind } from '../../models/projectSource';
import {
  clearLegacyMainSurfaceRouteStorage,
  LEGACY_ACTIVE_ROUTE_STORAGE_KEY,
  LEGACY_MANAGER_ID_STORAGE_KEY,
  LEGACY_PROJECT_ID_STORAGE_KEY,
  LEGACY_TASK_ID_STORAGE_KEY,
  MAIN_SURFACE_ROUTE_STATE_STORAGE_KEY,
} from '../../utils/mainSurfaceRouteStorage';
import type { MainRouteOf } from './types';

type ManagerRoute = MainRouteOf<'manager-session'>;
export type ProjectsSurfaceRoute =
  | { kind: 'new-task'; projectId?: undefined }
  | (MainRouteOf<'new-task'> & { projectId: number; projectSource: ProjectSourceKind })
  | (MainRouteOf<'project-task'> & { projectSource: ProjectSourceKind });

export interface LegacyProjectsRouteCandidate {
  projectId: number;
  taskId: string | null;
}

interface MainSurfaceRouteState {
  version: 2;
  managers: ManagerRoute | null;
  projects: ProjectsSurfaceRoute | null;
}

function readObject(key: string): Record<string, unknown> | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null');
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

function readManagerRoute(value: Record<string, unknown> | null): ManagerRoute | null {
  if (value?.kind !== 'manager-session' || typeof value.id !== 'string' || !value.id) {
    return null;
  }
  return value as unknown as ManagerRoute;
}

function readProjectsRoute(value: unknown): ProjectsSurfaceRoute | null {
  if (!value || typeof value !== 'object') return null;
  const route = value as Record<string, unknown>;
  if (route.kind === 'new-task' && route.projectId === undefined) {
    return { kind: 'new-task' };
  }
  if (
    (route.kind !== 'new-task' && route.kind !== 'project-task') ||
    (route.projectSource !== 'local' && route.projectSource !== 'cloud') ||
    typeof route.projectId !== 'number' ||
    !Number.isFinite(route.projectId) ||
    (route.kind === 'project-task' &&
      (typeof route.taskId !== 'string' || !route.taskId))
  ) {
    return null;
  }
  return route as unknown as ProjectsSurfaceRoute;
}

function readLegacyCandidate(
  legacyRoute: Record<string, unknown> | null,
): LegacyProjectsRouteCandidate | null {
  if (
    (legacyRoute?.kind === 'new-task' || legacyRoute?.kind === 'project-task') &&
    typeof legacyRoute.projectId === 'number' &&
    legacyRoute.projectSource !== 'local' &&
    legacyRoute.projectSource !== 'cloud'
  ) {
    return {
      projectId: legacyRoute.projectId,
      taskId:
        legacyRoute.kind === 'project-task' && typeof legacyRoute.taskId === 'string'
          ? legacyRoute.taskId
          : null,
    };
  }
  const projectId = Number(localStorage.getItem(LEGACY_PROJECT_ID_STORAGE_KEY));
  if (!Number.isFinite(projectId) || projectId <= 0) return null;
  return { projectId, taskId: localStorage.getItem(LEGACY_TASK_ID_STORAGE_KEY) };
}

export function qualifyProjectsSurfaceRoute(
  route: MainRouteOf<'new-task'> | MainRouteOf<'project-task'>,
): ProjectsSurfaceRoute {
  if (route.kind === 'new-task' && route.projectId === undefined) return { kind: 'new-task' };
  return { ...route, projectSource: route.projectSource ?? 'local' } as ProjectsSurfaceRoute;
}

export function loadMainSurfaceRouteState(): {
  state: MainSurfaceRouteState;
  legacyProjectsCandidate: LegacyProjectsRouteCandidate | null;
} {
  const saved = readObject(MAIN_SURFACE_ROUTE_STATE_STORAGE_KEY);
  const legacy = readObject(LEGACY_ACTIVE_ROUTE_STORAGE_KEY);
  const versioned = saved?.version === 2;
  const legacyManagerId = localStorage.getItem(LEGACY_MANAGER_ID_STORAGE_KEY);
  const projects = versioned
    ? readProjectsRoute(saved?.projects)
    : legacy?.projectSource === 'local' || legacy?.projectSource === 'cloud'
      ? readProjectsRoute(legacy)
      : null;
  return {
    state: {
      version: 2,
      managers: versioned
        ? readManagerRoute(saved?.managers as Record<string, unknown> | null)
        : (readManagerRoute(legacy) ??
          (legacyManagerId ? { kind: 'manager-session', id: legacyManagerId } : null)),
      projects,
    },
    legacyProjectsCandidate: projects ? null : readLegacyCandidate(legacy),
  };
}

export function saveMainSurfaceRouteState(
  state: MainSurfaceRouteState,
  preserveLegacyProjects = false,
): void {
  try {
    localStorage.setItem(MAIN_SURFACE_ROUTE_STATE_STORAGE_KEY, JSON.stringify(state));
    if (preserveLegacyProjects) return;
    clearLegacyMainSurfaceRouteStorage();
  } catch {
    // Ignore unavailable localStorage.
  }
}
