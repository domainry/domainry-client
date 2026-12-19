import type { MainRoute } from './types';

export const MAIN_TAB_ORIGIN_ID = 'main-origin';

export type MainTabRoute = Extract<
  MainRoute,
  {
    kind: 'skills' | 'integration';
  }
>;

const MAIN_TAB_ROUTE_KINDS = new Set<MainTabRoute['kind']>(['skills', 'integration']);

export function isMainTabRoute(route: MainRoute): route is MainTabRoute {
  return MAIN_TAB_ROUTE_KINDS.has(route.kind as MainTabRoute['kind']);
}

export function getMainTabId(route: MainTabRoute): string {
  if (route.kind === 'integration' && route.projectRef) {
    return `integration:${route.projectRef.source}:${route.projectRef.projectId}`;
  }
  return route.kind;
}
