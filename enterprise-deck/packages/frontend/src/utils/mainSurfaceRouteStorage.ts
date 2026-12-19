export const MAIN_SURFACE_ROUTE_STATE_STORAGE_KEY =
  'verdent.workbench.mainSurfaceRouteState';

export const LEGACY_ACTIVE_ROUTE_STORAGE_KEY = 'verdent.workbench.activeRoute';
export const LEGACY_MANAGER_ID_STORAGE_KEY =
  'verdent:last-opened-manager-session-id';
export const LEGACY_PROJECT_ID_STORAGE_KEY = 'verdent:last-opened-project-id';
export const LEGACY_TASK_ID_STORAGE_KEY = 'verdent:last-opened-task-id';

export function clearLegacyMainSurfaceRouteStorage(): void {
  localStorage.removeItem(LEGACY_ACTIVE_ROUTE_STORAGE_KEY);
  localStorage.removeItem(LEGACY_MANAGER_ID_STORAGE_KEY);
  localStorage.removeItem(LEGACY_PROJECT_ID_STORAGE_KEY);
  localStorage.removeItem(LEGACY_TASK_ID_STORAGE_KEY);
}

export function clearMainSurfaceRouteStorage(): void {
  try {
    localStorage.removeItem(MAIN_SURFACE_ROUTE_STATE_STORAGE_KEY);
    clearLegacyMainSurfaceRouteStorage();
  } catch {
    // Ignore unavailable localStorage.
  }
}
