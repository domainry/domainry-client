import type { MainRoute } from './types';

export type ResolvedManagerRoute = Extract<MainRoute, { kind: 'manager-session' }>;
export type ResolvedDefaultManagerMainRoute =
  | ResolvedManagerRoute
  | Extract<MainRoute, { kind: 'new-task' }>;

export interface ManagerRouteResolutionState {
  workspaceReady: boolean;
  sessionIds: readonly string[];
  initialActiveSessionId?: string | null;
  selectedSessionId?: string | null;
  recentSessionId?: string | null;
}

export function resolveDefaultManagerRouteFromState(
  state: ManagerRouteResolutionState,
): ResolvedManagerRoute | null {
  if (!state.workspaceReady) {
    return null;
  }

  const availableSessionIds = new Set(state.sessionIds);
  const candidates = [
    state.initialActiveSessionId,
    state.selectedSessionId,
    state.recentSessionId,
  ];

  for (const candidate of candidates) {
    if (candidate && availableSessionIds.has(candidate)) {
      return { kind: 'manager-session', id: candidate };
    }
  }

  return null;
}

export function resolveDefaultManagerMainRouteFromState(
  state: ManagerRouteResolutionState,
): ResolvedDefaultManagerMainRoute {
  return resolveDefaultManagerRouteFromState(state) ?? { kind: 'new-task' };
}
