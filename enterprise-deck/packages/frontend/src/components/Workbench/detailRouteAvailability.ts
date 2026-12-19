import type { DetailRouteKind, MainRoute } from './types';

const DISABLED_DETAIL_KINDS: ReadonlySet<DetailRouteKind> = new Set(['extension-pulse']);

export type SidebarCatalog = 'managers' | 'projects';

export function isDetailPanelAvailableForMainRoute(route: MainRoute | null): boolean {
  return (
    route === null ||
    route.kind === 'manager-session' ||
    route.kind === 'project-task' ||
    route.kind === 'new-task'
  );
}

/**
 * Manager sessions and Project tasks are authoritative. `new-task` is shared
 * by both catalogs, so its extension context follows the selected sidebar.
 */
export function resolveMainRouteCatalog(
  route: MainRoute | null,
  sidebarCatalog: SidebarCatalog,
): SidebarCatalog {
  if (route?.kind === 'manager-session') return 'managers';
  if (route?.kind === 'project-task') return 'projects';
  return sidebarCatalog;
}

export function isDetailKindAvailableForMainRoute(
  kind: DetailRouteKind,
  route: MainRoute | null,
  sidebarCatalog: SidebarCatalog = 'managers',
): boolean {
  if (!isDetailPanelAvailableForMainRoute(route)) return false;
  if (DISABLED_DETAIL_KINDS.has(kind)) return false;

  return true;
}
