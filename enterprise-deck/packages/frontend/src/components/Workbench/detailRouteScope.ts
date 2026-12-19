import type { SidebarCatalog } from './detailRouteAvailability';
import { projectKeyFromMainRoute } from './projectRouteRef';
import type { MainRoute } from './types';

/**
 * Detail state is isolated by business context. In particular, the shared
 * `new-task` route must not let Manager tabs restore inside Projects or vice
 * versa.
 */
export function resolveDetailRouteScopeKey(
  route: MainRoute | null,
  sidebarCatalog: SidebarCatalog,
): string {
  if (route?.kind === 'manager-session') return `manager-session:${route.id}`;

  if (route?.kind === 'new-task' && sidebarCatalog === 'managers') {
    return 'new-task:managers';
  }

  const projectRouteKey = projectKeyFromMainRoute(route);
  if (projectRouteKey) return projectRouteKey;

  if (route?.kind === 'new-task') return 'new-task:projects';
  return `default:${sidebarCatalog}`;
}
