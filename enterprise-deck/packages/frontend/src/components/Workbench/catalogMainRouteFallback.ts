import type { SidebarCatalog } from './detailRouteAvailability';
import type { MainRoute } from './types';

export function resolveCatalogMainRouteFallback(
  sidebarCatalog: SidebarCatalog,
  managerRoute: MainRoute | null,
): MainRoute {
  if (sidebarCatalog === 'projects') return { kind: 'new-task' };
  return managerRoute ?? { kind: 'new-task' };
}
