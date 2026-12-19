import {
  projectKey,
  type ProjectRef,
  type ProjectSourceKind,
} from '../../models/projectSource';
import type { MainRoute } from './types';

export function routeProjectSource(source: ProjectSourceKind | undefined): ProjectSourceKind {
  return source ?? 'local';
}

export function projectRefFromMainRoute(route: MainRoute | null): ProjectRef | null {
  if (!route) return null;
  if (route.kind !== 'project-task' && route.kind !== 'new-task') return null;
  if (typeof route.projectId !== 'number') return null;
  return {
    source: routeProjectSource(route.projectSource),
    projectId: route.projectId,
  };
}

export function projectKeyFromMainRoute(route: MainRoute | null): string | null {
  const ref = projectRefFromMainRoute(route);
  return ref ? projectKey(ref) : null;
}
